"use client";

/**
 * Insure → a plan → Apply. One flow for all four plans, from the bancassurance Figma's Purchase rows:
 *
 *   quote → beneficiaries (and a trustee if one is under 18) → review → one-time code → outcome
 *
 * The quote is where the plans differ:
 *  - WealthMaster and Child Education (savings): pick the premium or the benefit you want, and the term; the other
 *    figure follows.
 *  - Ultimate Protection: pick the term, then the sum assured from four, each showing what it costs.
 *  - HomeCall (funeral): pick a cover level, and add the people you want covered, each at their own level.
 *
 * Figma has a Calculate button and a separate From Account screen. Here the premium is simply there as soon as the
 * inputs are valid, and the account sits at the top of the form. Nothing is taken today: the review says exactly when
 * the first premium is deducted. Figma authorises with a PIN; here it is the one-time code every payment uses.
 */

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useInsureBase } from "@/lib/route-prefix";
import { Plus, ShieldCheck, X } from "@/components/ui/icons";
import PageHeader from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { StepSwipe, useStepSwipeDirection } from "@/components/ui/step-swipe";
import { Modal } from "@/components/ui/dialog";
import { TermsAgreement, TermsHint } from "@/components/ui/terms-agreement";
import { insuranceTerms } from "@/lib/terms";
import { Field } from "@/components/ui/field";
import { InlineError } from "@/components/ui/inline-error";
import { Input } from "@/components/ui/input";
import { ListCard } from "@/components/ui/list-card";
import { ReviewSummary } from "@/components/ui/review-summary";
import { StepBar } from "@/components/ui/step-bar";
import { SectionHeading } from "@/components/ui/section-heading";
import { RadioGroup } from "@/components/ui/radio-group";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormPageSkeleton } from "@/components/states/PageSkeletons";
import { TrueEmptyState } from "@/components/states/ListStates";
import TransactionOtpModal from "@/components/payments/TransactionOtpModal";
import { PaymentSuccessScreen } from "@/components/payments/PaymentSuccessScreen";
import { AmountInput, FromAccountSelector, ProceedButton } from "@/components/payments/flows/shared";
import { OutcomeFailure } from "@/components/invest/term-deposit-parts";
import { BeneficiaryEditor, beneficiariesReady } from "@/components/insure/BeneficiaryEditor";
import { perPeriod } from "@/components/insure/parts";
import { formatDate, formatMoney } from "@/lib/mock-data";
import { sumMoney } from "@/lib/money";
import { useSession } from "@/lib/session-store";
import { useCustomerAccounts } from "@/lib/use-customer-accounts";
import { useTreasuryAccounts } from "@/lib/treasury";
import {
  COVER_TIERS,
  DEDUCTION_WINDOWS,
  FREQUENCIES,
  HOLDER_AGES,
  INCREMENTS,
  MEMBER_RULES,
  MIN_MONTHLY_PREMIUM,
  NON_MEDICAL_LIMIT,
  PROTECTION_BENEFIT_AGE,
  PROTECTION_SUMS,
  PROVIDER,
  findPlan,
  findTier,
  type CoverTierId,
  type DeductionWindow,
  type Frequency,
  type MemberRelationship,
  type PlanId,
} from "@/lib/insurance-plans";
import {
  ageOn,
  bankRecordOf,
  firstDeductionLabel,
  funeralMonthly,
  maturityOf,
  memberMonthly,
  monthLabel,
  perPayment,
  protectionAnnual,
  savingsAnnualFor,
  savingsSumAssured,
  startMonths,
  toAnnual,
  useInsurance,
  useInsuranceHydrated,
  useMyInsurance,
  type BeneficiaryShare,
  type CoveredMember,
  type Policy,
} from "@/lib/insurance";

type Screen = "quote" | "beneficiaries" | "review" | "success" | "failed";
type Basis = "monthly" | "yearly" | "sum";

const BASES: readonly { value: Basis; label: string }[] = [
  { value: "monthly", label: "Monthly Premium" },
  { value: "yearly", label: "Yearly Premium" },
  { value: "sum", label: "Sum Assured" },
];
const MEMBER_KINDS = Object.keys(MEMBER_RULES) as MemberRelationship[];
const GENDERS = [
  { value: "Female", label: "Female" },
  { value: "Male", label: "Male" },
] as const;
/** Age used to price a customer the bank has no date of birth for. */
const DEFAULT_AGE = 35;
const asNumber = (v: string) => Number(String(v).replace(/[^0-9.]/g, "")) || 0;
const money = (n: number) => formatMoney(n, "GHS", true);
const reveal = "flex flex-col gap-5 animate-in fade-in slide-in-from-top-2 duration-fast";
const years = (min: number, max: number) => Array.from({ length: max - min + 1 }, (_, i) => min + i);

/** One label/value line in the live result under the quote. */
function ResultRows({ rows }: { rows: Array<[string, string]> }) {
  return (
    <dl className="flex flex-col gap-2 px-1 text-body">
      {rows.map(([label, value], i) => (
        <div key={`${i}-${label}`} className="flex items-baseline justify-between gap-5">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="tabular text-right text-foreground">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ── HomeCall: adding someone to the cover ─────────────────────────────────── */

/** The cover-member form in a modal. Its buttons sit in the footer, so they stay put while the fields scroll. */
function MemberModal({ open, onOpenChange, onAdd }: { open: boolean; onOpenChange: (open: boolean) => void; onAdd: (m: CoveredMember) => void }) {
  const [relationship, setRelationship] = useState<MemberRelationship | "">("");
  const [fullName, setFullName] = useState("");
  const [nameTouched, setNameTouched] = useState(false);
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState<"Female" | "Male" | "">("");
  const [tier, setTier] = useState<CoverTierId | "">("");

  // A fresh form each time it opens
  useEffect(() => {
    if (!open) return;
    setRelationship("");
    setFullName("");
    setNameTouched(false);
    setDob("");
    setGender("");
    setTier("");
  }, [open]);

  const rule = relationship ? MEMBER_RULES[relationship] : undefined;
  const age = dob ? ageOn(dob) : null;
  const ageError =
    rule && age !== null
      ? dob > new Date().toISOString().slice(0, 10) || age < 0
        ? "That date is in the future."
        : age < rule.min || age > rule.max
          ? `Must be ${rule.min} to ${rule.max} years old to be covered.`
          : null
      : null;
  const nameOk = fullName.trim().split(/\s+/).filter(Boolean).length >= 2;
  const ready = Boolean(relationship) && nameOk && dob !== "" && !ageError && gender !== "" && tier !== "";

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Add to This Cover"
      size="md"
      footer={
        <>
          <Button type="button" variant="outline" className="flex-1" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            className="flex-1"
            disabled={!ready}
            onClick={() =>
              relationship &&
              gender &&
              tier &&
              onAdd({ id: `cm-${Date.now()}`, relationship, fullName: fullName.trim(), dateOfBirth: dob, gender, tier })
            }
          >
            Add to Cover
          </Button>
        </>
      }
    >
    <div className="flex flex-col gap-5">
      <Field label="Relationship">
        <Select value={relationship} onValueChange={(v) => v && setRelationship(v as MemberRelationship)}>
          <SelectTrigger aria-label="Relationship">
            <SelectValue placeholder="Select relationship" />
          </SelectTrigger>
          <SelectContent>
            {MEMBER_KINDS.map((k) => (
              <SelectItem key={k} value={k}>
                {k}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      {relationship && (
        <div className={reveal}>
          <Field label="Full Name" htmlFor="member-name" error={nameTouched && !nameOk && "Enter their first and last name."}>
            <Input id="member-name" value={fullName} onChange={(e) => setFullName(e.target.value)} onBlur={() => setNameTouched(true)} aria-invalid={nameTouched && !nameOk} autoComplete="off" placeholder="As on their ID" />
          </Field>
          <Field label="Date of Birth" htmlFor="member-dob" error={ageError}>
            <Input id="member-dob" type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
          </Field>
          <Field label="Gender">
            <RadioGroup<"Female" | "Male" | ""> aria-label="Gender" options={GENDERS} value={gender} onChange={setGender} />
          </Field>
          <Field label="Their Cover">
            <Select value={tier} onValueChange={(v) => v && setTier(v as CoverTierId)}>
              <SelectTrigger aria-label="Their cover">
                <SelectValue placeholder="Select cover" />
              </SelectTrigger>
              <SelectContent>
                {COVER_TIERS.map((t) => (
                  <SelectItem key={t.id} value={t.id} label={`${t.label} · ${money(t.benefit)}`}>
                    <span className="flex w-full items-baseline justify-between gap-4">
                      <span>{`${t.label} · ${money(t.benefit)}`}</span>
                      <span className="tabular text-muted-foreground">{`${money(memberMonthly(t.id, relationship))} a month`}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
      )}
    </div>
    </Modal>
  );
}

/* ── The flow ─────────────────────────────────────────────────────────────── */

export function BuyPlanFlow({ planId }: { planId: PlanId }) {
  const router = useRouter();
  const plan = findPlan(planId);
  const hydrated = useInsuranceHydrated();
  const actor = useSession((s) => s.actor);
  const { ownerId, profile, people } = useMyInsurance();
  const buy = useInsurance((s) => s.buy);
  const failRequests = useInsurance((s) => s.failRequests);
  const accounts = useTreasuryAccounts();
  const { defaultId } = useCustomerAccounts();

  const [screen, setScreen] = useState<Screen>("quote");
  const swipeDirection = useStepSwipeDirection(screen, ["quote", "beneficiaries", "review", "success", "failed"]);
  const [pickedFrom, setPickedFrom] = useState("");
  // Savings
  const [basis, setBasis] = useState<Basis>("monthly");
  const [amount, setAmount] = useState("");
  const [sumFrequency, setSumFrequency] = useState<Frequency>("monthly");
  // Savings and protection
  const [term, setTerm] = useState<number | null>(null);
  const [protectionSum, setProtectionSum] = useState<number | null>(null);
  // Funeral
  const [tier, setTier] = useState<CoverTierId | null>(null);
  const [members, setMembers] = useState<CoveredMember[]>([]);
  const [addingMember, setAddingMember] = useState(false);
  // Everyone
  const [frequency, setFrequency] = useState<Frequency>("monthly");
  const [increment, setIncrement] = useState(0);
  const [startMonth, setStartMonth] = useState("");
  const [window, setWindow] = useState<DeductionWindow | "">("");
  const [accepted, setAccepted] = useState(false);
  const [beneficiaries, setBeneficiaries] = useState<BeneficiaryShare[]>([]);
  const [trusteeId, setTrusteeId] = useState<string | undefined>();
  const [authOpen, setAuthOpen] = useState(false);
  const [bought, setBought] = useState<Policy | null>(null);

  const fromId = useMemo(() => {
    if (pickedFrom && accounts.some((a) => a.id === pickedFrom)) return pickedFrom;
    return accounts.find((a) => a.id === defaultId)?.id ?? accounts[0]?.id ?? "";
  }, [pickedFrom, accounts, defaultId]);
  const from = accounts.find((a) => a.id === fromId);

  const insureBase = useInsureBase();
  const record = bankRecordOf(actor?.id);
  const age = record ? ageOn(record.dateOfBirth) : DEFAULT_AGE;
  const planHref = `${insureBase}/plans/${planId}`;
  const back = { href: planHref, label: plan?.name ?? "Plan" };

  if (!plan || !plan.kind) return null;
  if (!hydrated) return <FormPageSkeleton fields={4} />;

  if (!profile) {
    const next = `${insureBase}/plans/${planId}/buy`;
    return (
      <StepSwipe stepKey={screen} direction={swipeDirection} className="mx-auto flex w-full max-w-[560px] flex-col gap-6">
        <PageHeader title={plan.name} backTo={back} />
        <TrueEmptyState
          icon={<ShieldCheck size={22} strokeWidth={1.8} />}
          title="Create your insurance profile first"
          description="We will bring you back here when it is done."
          action={
            <Button nativeButton={false} render={<Link href={`${insureBase}/profile?next=${encodeURIComponent(next)}&label=${encodeURIComponent(plan.name)}`} />}>
              Create Profile
            </Button>
          }
        />
      </StepSwipe>
    );
  }

  if (accounts.length === 0) {
    return (
      <StepSwipe stepKey={screen} direction={swipeDirection} className="mx-auto flex w-full max-w-[560px] flex-col gap-6">
        <PageHeader title={plan.name} backTo={back} />
        <TrueEmptyState
          title="You need an account to pay premiums from"
          description="Premiums are deducted in cedis from an active current or savings account."
        />
      </StepSwipe>
    );
  }

  /* ── The quote ──────────────────────────────────────────────────────── */
  const kind = plan.kind;
  const termRange = plan.term ?? { min: 1, max: 1 };
  // Protection must end by the benefit age, so longer terms drop off for older customers.
  const termChoices = years(termRange.min, kind === "protection" ? Math.min(termRange.max, PROTECTION_BENEFIT_AGE - age) : termRange.max);
  const holderTooOld = kind === "funeral" && record && (age < HOLDER_AGES.min || age > HOLDER_AGES.max);
  const noTerms = kind === "protection" && termChoices.length === 0;

  let annual = 0;
  let sumAssured = 0;
  let payFrequency: Frequency = frequency;
  let amountError: string | null = null;

  if (kind === "savings") {
    const n = asNumber(amount);
    payFrequency = basis === "monthly" ? "monthly" : basis === "yearly" ? "annually" : sumFrequency;
    if (term && n > 0) {
      if (basis === "sum") {
        sumAssured = n;
        annual = savingsAnnualFor(n, term, increment);
      } else {
        annual = basis === "monthly" ? toAnnual(n, "monthly") : n;
        sumAssured = savingsSumAssured(annual, term, increment);
      }
      if (annual < MIN_MONTHLY_PREMIUM * 12) {
        amountError =
          basis === "sum"
            ? `That works out under the ${money(MIN_MONTHLY_PREMIUM)} monthly minimum. Choose a bigger sum or a shorter term.`
            : `The minimum premium is ${money(MIN_MONTHLY_PREMIUM)} a month (${money(MIN_MONTHLY_PREMIUM * 12)} a year).`;
      }
    }
  } else if (kind === "protection") {
    if (term && protectionSum) {
      sumAssured = protectionSum;
      annual = protectionAnnual(protectionSum, age, term);
    }
  } else if (tier) {
    annual = toAnnual(funeralMonthly(tier, members), "monthly");
    sumAssured = sumMoney([findTier(tier).benefit, ...members.map((m) => findTier(m.tier).benefit)]);
  }

  const premium = perPayment(annual, payFrequency);
  const coverChosen = kind === "funeral" ? Boolean(tier) : kind === "protection" ? Boolean(term && protectionSum) : Boolean(term && asNumber(amount) > 0);
  const priced = coverChosen && annual > 0 && !amountError && !holderTooOld;
  const scheduled = Boolean(startMonth && window);
  const quoteReady = priced && scheduled && Boolean(from) && !addingMember;
  const needsMedical = sumAssured > NON_MEDICAL_LIMIT;
  const monthly = payFrequency === "monthly";
  const premiumLabel = monthly ? "Premium a month" : "Premium a year";
  const firstDeduction = scheduled && window ? firstDeductionLabel(startMonth, window) : "";

  function reset() {
    setScreen("quote");
    setAmount("");
    setTerm(null);
    setProtectionSum(null);
    setTier(null);
    setMembers([]);
    setStartMonth("");
    setWindow("");
    setAccepted(false);
    setBeneficiaries([]);
    setTrusteeId(undefined);
    setBought(null);
  }

  function authorised() {
    if (!from || !window) return;
    if (failRequests) {
      setScreen("failed");
      return;
    }
    const policy = buy({
      ownerId,
      planId,
      premium,
      frequency: payFrequency,
      // Only the savings plans use it (it grows what they pay); it is not asked for, or kept, on the others
      increment: kind === "savings" ? increment : 0,
      sumAssured,
      termYears: kind === "funeral" ? undefined : (term ?? undefined),
      tier: tier ?? undefined,
      members,
      startMonth,
      window,
      accountId: from.id,
      beneficiaries,
      trusteeId: beneficiaries.length ? trusteeId : undefined,
    });
    setBought(policy);
    setScreen("success");
  }

  /* ── Outcomes ───────────────────────────────────────────────────────── */
  if (screen === "success" && bought) {
    const pending = bought.status === "pending-medical";
    return (
      <PaymentSuccessScreen
        title={pending ? "Application received" : "Policy purchased"}
        message={
          pending
            ? `A ${PROVIDER} representative will call you to arrange a medical assessment. Nothing is deducted until your cover is confirmed.`
            : `Your ${plan.name} is in place. Your first premium is deducted between ${firstDeduction}.`
        }
        receiptRows={[
          ["Policy Number", bought.number],
          ["Plan", plan.name],
          ["Premium", perPeriod(bought.premium, bought.frequency)],
          ["Sum Assured", money(bought.sumAssured)],
          ["Provider", PROVIDER],
        ]}
        showSaveBeneficiary={false}
        customActionCards={[]}
        onPrimaryAction={() => router.push(`${insureBase}/policies/${bought.id}`)}
        primaryActionLabel="View Policy"
        onSecondaryAction={() => router.push(insureBase)}
        secondaryActionLabel="Back to Insure"
      />
    );
  }
  if (screen === "failed") {
    return (
      <OutcomeFailure
        title="Your policy was not set up"
        message="Nothing was taken from your account and no policy was created. Check the details and try again."
        onRetry={() => setScreen("review")}
        onLeave={() => {
          reset();
          router.push(planHref);
        }}
        leaveLabel={`Back to ${plan.name}`}
      />
    );
  }

  /* ── Beneficiaries ──────────────────────────────────────────────────── */
  if (screen === "beneficiaries") {
    return (
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-6">
        <PageHeader title="Beneficiaries" backTo={{ ...back, label: plan.name, onClick: () => setScreen("quote") }} actions={<StepBar current={2} total={3} compact />} />
        <div className="flex flex-col gap-5">
          <BeneficiaryEditor
            ownerId={ownerId}
            people={people}
            value={beneficiaries}
            onChange={setBeneficiaries}
            trusteeId={trusteeId}
            onTrusteeChange={setTrusteeId}
          />
          <ProceedButton disabled={!beneficiariesReady(beneficiaries, people, trusteeId)} onClick={() => setScreen("review")} />
        </div>
      </div>
    );
  }

  /* ── Review ─────────────────────────────────────────────────────────── */
  if (screen === "review" && window) {
    const personName = (id: string) => people.find((p) => p.id === id)?.fullName ?? "";
    const details = [
      { label: "Plan", value: plan.name },
      ...(kind === "funeral" && tier
        ? [{ label: "Your cover", value: `${findTier(tier).label} · ${money(findTier(tier).benefit)}` }]
        : [{ label: "Policy term", value: `${term} years`, tabular: true }]),
      ...members.map((m) => ({
        label: `${m.relationship}`,
        value: `${m.fullName} · ${findTier(m.tier).label} · ${money(memberMonthly(m.tier, m.relationship))} a month`,
      })),
      { label: kind === "funeral" ? "Total benefit" : "Sum assured", value: money(sumAssured), tabular: true },
      ...(kind === "savings" ? [{ label: "Yearly increase", value: INCREMENTS.find((i) => i.value === increment)?.label ?? "None" }] : []),
      { label: "Paid from", value: from ? `${from.name} · ${from.number}` : "" },
      { label: "First deduction", value: firstDeduction, tabular: true },
      ...beneficiaries.map((b) => ({ label: "Beneficiary", value: `${personName(b.personId)} · ${b.share}%`, tabular: true })),
      ...(trusteeId && beneficiaries.length ? [{ label: "Trustee", value: personName(trusteeId) }] : []),
    ];
    return (
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-6">
        <PageHeader title="Review and Confirm" backTo={{ ...back, label: "Beneficiaries", onClick: () => setScreen("beneficiaries") }} actions={<StepBar current={3} total={3} compact />} />
        <div className="flex flex-col gap-5">
          <ReviewSummary details={details} total={money(premium)} totalLabel={premiumLabel} />
          <p className="px-1 text-body leading-relaxed text-muted-foreground">
            {needsMedical
              ? `Above ${money(NON_MEDICAL_LIMIT)}, ${PROVIDER} needs a medical first and will call you. Nothing is deducted until you are covered.`
              : monthly
                ? `Nothing is taken today. Your first premium of ${money(premium)} is taken between ${firstDeduction}, then every month.`
                : `Nothing is taken today. Your first premium of ${money(premium)} is taken between ${firstDeduction}, then every year.`}
          </p>
          <TermsAgreement checked={accepted} onCheckedChange={setAccepted} subject={`the ${plan.name}, provided by ${PROVIDER}`} terms={insuranceTerms(PROVIDER)} />
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="xl" className="flex-1" onClick={() => setScreen("quote")}>
              Back to Edit
            </Button>
            <Button size="xl" type="button" className="flex-1" disabled={!accepted} onClick={() => setAuthOpen(true)}>
              Confirm
            </Button>
          </div>
          {!accepted && <TermsHint className="-mt-2 text-center" />}
        </div>
        <TransactionOtpModal
          open={authOpen}
          onOpenChange={setAuthOpen}
          onSuccess={() => {
            setAuthOpen(false);
            authorised();
          }}
        />
      </div>
    );
  }

  /* ── Quote form ─────────────────────────────────────────────────────── */
  const resultRows: Array<[string, string]> = priced
    ? [
        ...(kind === "funeral" && tier
          ? ([
              ["You", `${money(memberMonthly(tier))} a month`],
              ...members.map((m) => [m.fullName, `${money(memberMonthly(m.tier, m.relationship))} a month`] as [string, string]),
            ] as Array<[string, string]>)
          : []),
        [premiumLabel, money(premium)],
        [kind === "funeral" ? "Total benefit" : "Sum assured", money(sumAssured)],
      ]
    : [];

  return (
    <StepSwipe stepKey={screen} direction={swipeDirection} className="mx-auto flex w-full max-w-[560px] flex-col gap-6">
      <PageHeader title={plan.name} backTo={back} actions={<StepBar current={1} total={3} compact />} />
      <div className="flex flex-col gap-5 animate-in fade-in duration-fast">
        <div className="flex flex-col gap-2">
          <FromAccountSelector accounts={accounts} value={fromId} onChange={setPickedFrom} label="Pay Premiums From" />
        </div>

        {holderTooOld && (
          <InlineError message={`HomeCall covers policyholders aged ${HOLDER_AGES.min} to ${HOLDER_AGES.max}. You can still be added to a relative’s cover.`} className="text-left" />
        )}
        {noTerms && <InlineError message={`This plan has to end by age ${PROTECTION_BENEFIT_AGE}, which leaves no term we can offer you.`} className="text-left" />}

        {/* What the plan covers */}
        {kind === "savings" && (
          <>
            <Field label="Calculate By">
              <Select
                value={basis}
                onValueChange={(v) => {
                  if (!v) return;
                  setBasis(v as Basis);
                  setAmount("");
                }}
              >
                <SelectTrigger aria-label="Calculate by">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {BASES.map((b) => (
                    <SelectItem key={b.value} value={b.value} label={b.label}>
                      {b.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Policy Term">
              <Select value={term ? String(term) : ""} onValueChange={(v) => v && setTerm(Number(v))}>
                <SelectTrigger aria-label="Policy term">
                  <SelectValue placeholder="Select term" />
                </SelectTrigger>
                <SelectContent>
                  {termChoices.map((y) => (
                    <SelectItem key={y} value={String(y)}>
                      {`${y} years`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            {term && (
              <div className={reveal}>
                <AmountInput
                  value={amount}
                  onChange={setAmount}
                  label={BASES.find((b) => b.value === basis)?.label}
                  helper={
                    basis === "monthly"
                      ? `Minimum ${money(MIN_MONTHLY_PREMIUM)} a month.`
                      : basis === "yearly"
                        ? `Minimum ${money(MIN_MONTHLY_PREMIUM * 12)} a year.`
                        : undefined
                  }
                  hasError={Boolean(amountError)}
                  error={amountError ? <InlineError message={amountError} className="text-left" /> : undefined}
                />
                {basis === "sum" && (
                  <Field label="Payment Frequency">
                    <RadioGroup aria-label="Payment frequency" options={FREQUENCIES} value={sumFrequency} onChange={setSumFrequency} />
                  </Field>
                )}
              </div>
            )}
          </>
        )}

        {kind === "protection" && !noTerms && (
          <>
            <Field label="Policy Term">
              <Select value={term ? String(term) : ""} onValueChange={(v) => v && setTerm(Number(v))}>
                <SelectTrigger aria-label="Policy term">
                  <SelectValue placeholder="Select term" />
                </SelectTrigger>
                <SelectContent>
                  {termChoices.map((y) => (
                    <SelectItem key={y} value={String(y)}>
                      {`${y} years`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            {term && (
              <div className={reveal}>
                <Field label="Sum Assured">
                  <Select value={protectionSum !== null ? String(protectionSum) : ""} onValueChange={(v) => v && setProtectionSum(Number(v))}>
                    <SelectTrigger aria-label="Sum assured">
                      <SelectValue placeholder="Select sum assured" />
                    </SelectTrigger>
                    <SelectContent>
                      {PROTECTION_SUMS.map((s) => (
                        <SelectItem key={s} value={String(s)} label={money(s)}>
                          <span className="flex w-full items-baseline justify-between gap-4">
                            <span className="tabular">{money(s)}</span>
                            <span className="tabular text-muted-foreground">{`${money(perPayment(protectionAnnual(s, age, term), "monthly"))} a month`}</span>
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Payment Frequency">
                  <RadioGroup aria-label="Payment frequency" options={FREQUENCIES} value={frequency} onChange={setFrequency} />
                </Field>
              </div>
            )}
          </>
        )}

        {kind === "funeral" && !holderTooOld && (
          <>
            <Field label="Your Cover">
              <Select value={tier} onValueChange={(v) => v && setTier(v as CoverTierId)}>
                <SelectTrigger aria-label="Your cover">
                  <SelectValue placeholder="Select cover" />
                </SelectTrigger>
                <SelectContent>
                  {COVER_TIERS.map((t) => (
                    <SelectItem key={t.id} value={t.id} label={`${t.label} · ${money(t.benefit)}`}>
                      <span className="flex w-full items-baseline justify-between gap-4">
                        <span>{`${t.label} · ${money(t.benefit)}`}</span>
                        <span className="tabular text-muted-foreground">{`${money(t.monthly)} a month`}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            {tier && (
              <Field label="Payment Frequency">
                <RadioGroup aria-label="Payment frequency" options={FREQUENCIES} value={frequency} onChange={setFrequency} />
              </Field>
            )}
          </>
        )}

        {/* When it is paid */}
        {coverChosen && !amountError && (
          <div className={reveal}>
            {kind === "savings" && (
              <Field label="Yearly Increase">
                <SegmentedControl
                  aria-label="Yearly increase"
                  options={INCREMENTS.map((i) => ({ value: String(i.value), label: i.label }))}
                  value={String(increment)}
                  onChange={(v) => setIncrement(Number(v))}
                  fullWidth
                />
              </Field>
            )}
            <Field label="First Deduction Month">
              <Select value={startMonth} onValueChange={(v) => v && setStartMonth(v)}>
                <SelectTrigger aria-label="First deduction month">
                  <SelectValue placeholder="Select month">{startMonth ? monthLabel(startMonth) : undefined}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {startMonths().map((m) => (
                    <SelectItem key={m} value={m} label={monthLabel(m)}>
                      {monthLabel(m)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Deduction Date">
              <RadioGroup<DeductionWindow | "">
                aria-label="Deduction date"
                options={DEDUCTION_WINDOWS.map((w) => ({ value: w.value, label: w.label }))}
                value={window}
                onChange={setWindow}
              />
            </Field>
          </div>
        )}

        {/* HomeCall: who else is on the cover, after the payment choices, because it is optional and changes the total below */}
        {kind === "funeral" && !holderTooOld && tier && (
        <section className={reveal}>
          <SectionHeading title="People on This Cover" />
          {members.length > 0 && (
            <ListCard fluidHover={false}>
              {members.map((m) => (
                <li key={m.id} className="flex items-center gap-3 rounded-xl px-2 py-2 sm:px-3">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-body text-foreground" translate="no">
                      {m.fullName}
                    </span>
                    <span className="truncate text-caption text-muted-foreground">{`${m.relationship} · ${findTier(m.tier).label} · ${money(findTier(m.tier).benefit)}`}</span>
                  </span>
                  <span className="tabular shrink-0 text-body text-foreground">{`${money(memberMonthly(m.tier, m.relationship))} a month`}</span>
                  <button
                    type="button"
                    onClick={() => setMembers(members.filter((x) => x.id !== m.id))}
                    aria-label={`Remove ${m.fullName}`}
                    className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ListCard>
          )}
          <Button type="button" variant="outline" size="xl" className="w-full" onClick={() => setAddingMember(true)}>
            <Plus size={16} aria-hidden="true" />
            {members.length === 0 ? "Add Someone to This Cover" : "Add Another Person"}
          </Button>
          <MemberModal
            open={addingMember}
            onOpenChange={setAddingMember}
            onAdd={(m) => {
              setMembers([...members, m]);
              setAddingMember(false);
            }}
          />
        </section>
        )}

        {/* What it comes to */}
        {priced && scheduled && (
          <div className={reveal}>
            <ResultRows
              rows={[
                ...resultRows,
                ["First deduction", firstDeduction],
                ...(term && kind !== "funeral" ? ([["Matures", formatDate(maturityOf({ startMonth, termYears: term }) ?? "")]] as Array<[string, string]>) : []),
              ]}
            />
            {needsMedical && (
              <p className="px-1 text-body leading-relaxed text-muted-foreground">
                {`Above ${money(NON_MEDICAL_LIMIT)} needs a medical. You can still apply, and a ${PROVIDER} representative will call you.`}
              </p>
            )}
          </div>
        )}

        <ProceedButton disabled={!quoteReady} onClick={() => setScreen("beneficiaries")} />
      </div>
    </StepSwipe>
  );
}
