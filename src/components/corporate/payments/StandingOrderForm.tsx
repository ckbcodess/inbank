"use client";

/**
 * New business scheduled payment — a payment to one beneficiary that repeats on a schedule (rent, a retainer, a lease).
 * Same shape as Single Transfer: where it comes from, who it goes to (the name is looked up from the account
 * number), how much and how often, then a review that says what runs and when, and a one-time code to start it.
 * It can be paused or cancelled from its own page at any time, with no more steps than it took to set up.
 */

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import PageHeader from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { StepSwipe, useStepSwipeDirection } from "@/components/ui/step-swipe";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import TransactionOtpModal from "@/components/payments/TransactionOtpModal";
import { PaymentSuccessScreen } from "@/components/payments/PaymentSuccessScreen";
import {
  AccountVerificationStatus,
  AmountInput,
  BankSelect,
  FromAccountSelector,
  InsufficientFundsAlert,
  NarrationInput,
  PaymentMethodSelect,
  ProceedButton,
  SortCodeSelect,
  getPaymentMethodName,
  resolveAccountName,
} from "@/components/payments/flows/shared";
import { businessAccounts } from "@/lib/corporate/accounts";
import { destinationOf } from "@/lib/corporate/beneficiaries";
import { feeFor } from "@/lib/corporate/bulk";
import { needsBranch, routeSortCode, sortCodeText } from "@/lib/bank-codes-mock";
import { roundMoney } from "@/lib/money";
import { formatDate, formatMoney, saveStandingInstruction, type InstructionFrequency, type StandingInstruction } from "@/lib/mock-data";
import { FREQUENCY_OPTIONS, cadencePhrase, todayIso } from "@/lib/standing-display";

import { ReviewSummary } from "@/components/ui/review-summary";

type Step = "details" | "review" | "done";

const digits = (v: string) => v.replace(/[^0-9]/g, "");

const PURPOSES: Array<{ id: NonNullable<StandingInstruction["purpose"]>; label: string }> = [
  { id: "utility", label: "Utility bill" },
  { id: "rent", label: "Rent" },
  { id: "other", label: "Miscellaneous" },
];

export default function StandingOrderForm() {
  const accounts = useMemo(() => businessAccounts().filter((a) => a.status === "Active"), []);
  // `?from=` opens on the account the person was looking at.
  const router = useRouter();
  const fromParam = useSearchParams().get("from");
  const tomorrow = useMemo(() => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10), []);

  const [step, setStep] = useState<Step>("details");
  const swipeDirection = useStepSwipeDirection(step, ["details", "review", "done"]);
  const [fromId, setFromId] = useState(accounts.find((a) => a.id === fromParam)?.id ?? accounts[0]?.id ?? "");
  const [bank, setBank] = useState("");
  const [method, setMethod] = useState("gip");
  const [branchCode, setBranchCode] = useState("");
  const [account, setAccount] = useState("");
  const [amount, setAmount] = useState("");
  const [frequency, setFrequency] = useState<InstructionFrequency>("Monthly");
  const [intervalDays, setIntervalDays] = useState("30");
  const [startDate, setStartDate] = useState(tomorrow);
  const [endDate, setEndDate] = useState("");
  const [purpose, setPurpose] = useState<NonNullable<StandingInstruction["purpose"]>>("other");
  const [name, setName] = useState("");
  const [narration, setNarration] = useState("");
  const [otpOpen, setOtpOpen] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);

  const fromAccount = accounts.find((a) => a.id === fromId);
  // Another bank also needs a method, and a branch when that method goes to one. GCB needs neither.
  const toOtherBank = Boolean(bank) && destinationOf(bank) === "bank";
  const sortCode = toOtherBank ? routeSortCode(bank, method, branchCode) : "";
  const missingBranch = toOtherBank && needsBranch(method) && !sortCode;
  const beneficiaryName = bank && !missingBranch && account.length >= 8 ? resolveAccountName(account) : "";
  const numAmount = Number(amount.replace(/[^0-9.]/g, "")) || 0;
  const fee = feeFor(toOtherBank ? method : "gcb");
  const total = roundMoney(numAmount + fee);
  const overBalance = total > (fromAccount?.available ?? 0);
  const days = Math.max(1, Number(intervalDays) || 1);

  const startError = startDate && startDate < todayIso() ? "The first payment cannot be in the past." : null;
  const endError = endDate && endDate < startDate ? "The last payment cannot be before the first." : null;
  const valid = Boolean(fromAccount) && Boolean(beneficiaryName) && numAmount > 0 && !overBalance && Boolean(startDate) && !startError && !endError;

  const preview = { frequency, intervalDays: frequency === "Custom" ? days : undefined };

  function save() {
    if (!fromAccount) return;
    const created = saveStandingInstruction({
      beneficiary: narration ? `${beneficiaryName} — ${narration}` : beneficiaryName,
      accountId: fromAccount.id,
      amount: numAmount,
      currency: "GHS",
      frequency,
      intervalDays: frequency === "Custom" ? days : undefined,
      nextRun: startDate,
      startDate,
      endDate: endDate || undefined,
      status: "Active",
      shortName: name.trim() || undefined,
      purpose,
      transactionType: "To Bank",
      narration: narration || undefined,
      bank: bank || undefined,
      ...(toOtherBank ? { paymentMethod: method, sortCode } : {}),
    });
    setSavedId(created.id);
    setStep("done");
  }

  if (step === "done" && savedId) {
    // The standard success screen, set as the personal scheduled payment's is: nothing has been paid yet, so no receipt.
    return (
      <PaymentSuccessScreen
        title="Scheduled payment set up"
        message={`${formatMoney(numAmount, "GHS", true)} will go to ${beneficiaryName} ${cadencePhrase(preview).toLowerCase()}, starting ${formatDate(startDate)}. You can pause or cancel it anytime.`}
        transactionId={savedId}
        beneficiaryName={beneficiaryName}
        onSecondaryAction={() => router.push("/business/payments/standing")}
        secondaryActionLabel="Back to Scheduled Payments"
        onPrimaryAction={() => router.push(`/business/payments/standing/${savedId}`)}
        primaryActionLabel="View Scheduled Payment"
        showSaveBeneficiary={false}
        hideSchedule
        hideReceipt
      />
    );
  }

  if (step === "review" && fromAccount) {
    const rows: Array<[string, string]> = [
      ["From", fromAccount.name],
      ["To", beneficiaryName],
      ["Beneficiary's bank", `${bank} · ${account}`],
      ...(sortCode ? ([["Branch code", sortCodeText(bank, sortCode)]] as Array<[string, string]>) : []),
      ...(toOtherBank ? ([["Payment method", getPaymentMethodName(method)]] as Array<[string, string]>) : []),
      ["Purpose", PURPOSES.find((p) => p.id === purpose)?.label ?? "Miscellaneous"],
      ["How often", cadencePhrase(preview)],
      ["First payment", formatDate(startDate)],
      ["Last payment", endDate ? formatDate(endDate) : "Until you cancel it"],
      ...(name.trim() ? ([["Name", name.trim()]] as Array<[string, string]>) : []),
      ...(narration ? ([["Narration", narration]] as Array<[string, string]>) : []),
    ];
    return (
      <StepSwipe stepKey={step} direction={swipeDirection} className="mx-auto flex w-full max-w-[560px] flex-col gap-8">
        <PageHeader
          title="Review Scheduled Payment"
          backTo={{ href: "/business/payments/standing/new", label: "Edit Scheduled Payment", onClick: () => setStep("details") }}
        />
        <ReviewSummary
          details={rows.map(([label, value]) => ({ label, value }))}
          breakdown={[
            { label: "Amount", value: formatMoney(numAmount, "GHS", true), tabular: true },
            { label: "Fee", value: fee === 0 ? "Free" : formatMoney(fee, "GHS", true), tabular: true },
          ]}
          total={formatMoney(total, "GHS", true)}
          totalLabel="Each payment"
        />
        <p className="text-body leading-relaxed text-muted-foreground">
          Each payment goes out on its date without asking again, and you can pause or cancel the order from its page whenever you like.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => setOtpOpen(true)}>Set Up Scheduled Payment</Button>
          <Button variant="ghost" onClick={() => setStep("details")}>
            Edit
          </Button>
        </div>
        <TransactionOtpModal
          open={otpOpen}
          onOpenChange={setOtpOpen}
          title="Confirm With Your Code"
          onSuccess={() => {
            setOtpOpen(false);
            save();
          }}
        />
      </StepSwipe>
    );
  }

  return (
    <StepSwipe stepKey={step} direction={swipeDirection} className="mx-auto flex w-full max-w-[560px] flex-col gap-8">
      <PageHeader title="New Scheduled Payment" backTo={{ href: "/business/payments/standing", label: "Scheduled Payments" }} />

      {accounts.length === 0 ? (
        <p className="text-body text-muted-foreground">There is no active account to pay from. Contact your bank if this looks wrong.</p>
      ) : (
        <div className="flex flex-col gap-5">
          <FromAccountSelector accounts={accounts} value={fromId} onChange={setFromId} />

          <Field label="Beneficiary">
            <div className="flex flex-col gap-3">
              <BankSelect
                value={bank}
                onChange={(next) => {
                  if (next === bank) return;
                  // The branch and the number belong to the bank they were given for.
                  setBank(next);
                  setBranchCode("");
                  setAccount("");
                }}
                showCodes={!needsBranch(method)}
              />
              {toOtherBank && <PaymentMethodSelect value={method} onChange={setMethod} />}
              {toOtherBank && needsBranch(method) && <SortCodeSelect bank={bank} value={branchCode} onChange={setBranchCode} />}
              <Input
                inputMode="numeric"
                value={account}
                onChange={(e) => setAccount(digits(e.target.value))}
                placeholder="Beneficiary's account number"
                className="numorainput tabular"
              />
              <AccountVerificationStatus resolving={false} name={beneficiaryName || null} />
            </div>
          </Field>

          {beneficiaryName && (
            <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-top-2 duration-fast ease-out">
              <AmountInput value={amount} onChange={setAmount} label="Amount" error={overBalance ? <InsufficientFundsAlert /> : undefined} />

              <Field label="How Often">
                <Select value={frequency} onValueChange={(v) => v && setFrequency(v as InstructionFrequency)}>
                  <SelectTrigger>
                    <span className="truncate text-body text-foreground">
                      {FREQUENCY_OPTIONS.find((f) => f.id === frequency)?.label}
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    {FREQUENCY_OPTIONS.map((f) => (
                      <SelectItem key={f.id} value={f.id} label={f.label}>
                        {f.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              {frequency === "Custom" && (
                <Field label="Number of Days Between Payments" htmlFor="interval">
                  <Input id="interval" inputMode="numeric" value={intervalDays} onChange={(e) => setIntervalDays(digits(e.target.value))} className="tabular" />
                </Field>
              )}

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <Field label="First Payment" htmlFor="start" error={startError}>
                  <Input id="start" type="date" min={todayIso()} value={startDate} onChange={(e) => setStartDate(e.target.value)} aria-invalid={Boolean(startError)} />
                </Field>
                <Field label="Last Payment" htmlFor="end" optional error={endError}>
                  <Input id="end" type="date" min={startDate} value={endDate} onChange={(e) => setEndDate(e.target.value)} aria-invalid={Boolean(endError)} />
                </Field>
              </div>

              <Field label="Purpose">
                <Select value={purpose} onValueChange={(v) => v && setPurpose(v as typeof purpose)}>
                  <SelectTrigger>
                    <span className="truncate text-body text-foreground">{PURPOSES.find((p) => p.id === purpose)?.label}</span>
                  </SelectTrigger>
                  <SelectContent>
                    {PURPOSES.map((p) => (
                      <SelectItem key={p.id} value={p.id} label={p.label}>
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field label="Name" htmlFor="name" optional>
                <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Office rent" />
              </Field>

              <NarrationInput value={narration} onChange={setNarration} label="Narration" placeholder="Shown on each payment" />

              <ProceedButton disabled={!valid} onClick={() => setStep("review")} label="Review Scheduled Payment" />
            </div>
          )}
        </div>
      )}
    </StepSwipe>
  );
}
