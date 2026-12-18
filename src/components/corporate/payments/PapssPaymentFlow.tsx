"use client";

/**
 * PAPSS Payments — a company pays an account at a bank in another African country through the Pan-African Payment and
 * Settlement System, in the recipient's currency. The same fields as personal banking's PAPSS Payments (country, bank,
 * account number with its name looked up, what they get or what you send, the purpose), without scheduling: a company
 * repeats a payment with a standing order. It goes down the same approval path as To Bank. The review states the
 * recipient's amount, the rate and the total GHS debit, as every cross-border payment does.
 */

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, ReceiptText } from "@/components/ui/icons";
import PageHeader from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { StepSwipe, useStepSwipeDirection } from "@/components/ui/step-swipe";
import { Field } from "@/components/ui/field";
import { ReviewSummary } from "@/components/ui/review-summary";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import TransactionOtpModal from "@/components/payments/TransactionOtpModal";
import { PaymentSuccessScreen } from "@/components/payments/PaymentSuccessScreen";
import { PAPSS_BANKS_BY_COUNTRY, PAPSS_COUNTRIES, PAPSS_PURPOSES } from "@/components/payments/flows/PapssPaymentFlow";
import {
  BankSelect,
  DualAmountFields,
  FromAccountSelector,
  InsufficientFundsAlert,
  LookupInput,
  NarrationInput,
  ProceedButton,
  RATES,
  resolveAccountName,
} from "@/components/payments/flows/shared";
import { SavedRecipientLink, SavedRecipientsProvider, type SavedRecipient } from "@/components/payments/flows/SavedRecipients";
import { businessAccounts } from "@/lib/corporate/accounts";
import {
  approvesOwnBeneficiaries,
  listBeneficiaries,
  removeBeneficiary,
  saveBeneficiary,
} from "@/lib/corporate/beneficiaries";
import { approvalPath, dailyRoomLeft, describePath, paymentLimitFor } from "@/lib/corporate/controls";
import { authoriseOwn, releasesOnSubmit, sendBeneficiaryPayment, submitBeneficiaryPayment } from "@/lib/corporate/payments";
import { can, canInitiate, paysWithoutApproval } from "@/lib/corporate/roles";
import { formatMoney } from "@/lib/mock-data";
import { roundMoney, sumMoney } from "@/lib/money";
import { useSession } from "@/lib/session-store";
import { isPapssBank, papssBankName, papssCountryOf } from "./papss-saved";

type Step = "details" | "review" | "submitted";

/** The PAPSS fee, the same one personal banking charges. */
const PAPSS_FEE = 25;
const digits = (v: string) => v.replace(/\D/g, "");
const num = (v: string) => Number(v.replace(/[^0-9.]/g, "")) || 0;

/** The company's approved PAPSS beneficiaries, read fresh so a newly saved one is listed at once. */
function savedPapssPeople(): SavedRecipient[] {
  return listBeneficiaries()
    .filter((s) => s.status === "approved" && isPapssBank(s.bank))
    .map((s) => ({
      id: s.id,
      name: s.name,
      bank: s.bank,
      acct: s.account,
      initials: s.name
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() ?? "")
        .join(""),
    }));
}

export default function PapssPaymentFlow() {
  const router = useRouter();
  const actor = useSession((s) => s.actor);
  const soleTrader = actor ? paysWithoutApproval(actor.role) : false;
  const limit = soleTrader ? undefined : paymentLimitFor(actor);
  const accounts = useMemo(() => businessAccounts().filter((a) => a.status === "Active" && a.currency === "GHS"), []);

  const [step, setStep] = useState<Step>("details");
  const swipeDirection = useStepSwipeDirection(step, ["details", "review", "submitted"]);
  // The saved beneficiary this payment was picked from or saved as, so switching it off on the success screen can take it back.
  const [savedId, setSavedId] = useState<string | null>(null);
  const [fromId, setFromId] = useState(() => accounts[0]?.id ?? "");
  const [country, setCountry] = useState("Nigeria");
  const [bank, setBank] = useState("");
  const [account, setAccount] = useState("");
  const [name, setName] = useState("");
  const [resolving, setResolving] = useState(false);
  const [foreign, setForeign] = useState("");
  const [ghs, setGhs] = useState("");
  const [purpose, setPurpose] = useState("");
  const [reference, setReference] = useState("");
  const [otpOpen, setOtpOpen] = useState(false);
  const [submitted, setSubmitted] = useState<{ transactionId: string; released: boolean } | null>(null);

  const currency = PAPSS_COUNTRIES.find((c) => c.name === country)?.currency ?? "NGN";
  const rate = RATES[currency] ?? 0.0098;
  const fromAccount = accounts.find((a) => a.id === fromId);
  const verified = Boolean(name);
  const sent = ghs ? roundMoney(num(ghs)) : roundMoney(num(foreign) * rate);
  const theyGet = foreign ? num(foreign) : rate > 0 ? roundMoney(num(ghs) / rate) : 0;
  const total = sumMoney([sent, PAPSS_FEE]);
  const overBalance = total > (fromAccount?.available ?? 0);
  const overLimit = limit !== undefined && sent > limit;
  const valid = Boolean(fromAccount) && verified && sent > 0 && Boolean(purpose) && !overBalance && !overLimit;
  const ownRelease = releasesOnSubmit(actor, sent, fromAccount?.id);
  const direct = soleTrader || ownRelease;
  const heldByDailyLimit = !direct && can(actor, "straight-through") && !overLimit;

  const savedPeople = savedPapssPeople();
  const alreadySaved = savedPeople.some((s) => s.acct === account.trim() && papssBankName(s.bank) === bank);

  /** A saved beneficiary picked from the form fills the country, bank and account, with the name already known. */
  function pickSaved(item: SavedRecipient) {
    const pickedCountry = papssCountryOf(item.bank);
    if (pickedCountry) setCountry(pickedCountry);
    setBank(papssBankName(item.bank));
    setAccount(item.acct);
    setName(item.name);
    setForeign("");
    setGhs("");
    setSavedId(item.id);
  }

  function verify() {
    if (resolving || account.trim().length < 6 || !bank) return;
    setResolving(true);
    setTimeout(() => {
      setName(resolveAccountName(account, ""));
      setResolving(false);
    }, 250);
  }

  function confirm() {
    if (!fromAccount) return;
    const request = {
      fromAccountId: fromAccount.id,
      beneficiaryName: name,
      beneficiaryBank: `${bank} (${country})`,
      beneficiaryAccount: account.trim(),
      amount: sent,
      fee: PAPSS_FEE,
      method: "papss",
      reference: reference.trim() || purpose,
    };
    if (soleTrader) {
      const { transaction } = sendBeneficiaryPayment(request);
      setSubmitted({ transactionId: transaction.id, released: true });
    } else {
      const { transaction, approval } = submitBeneficiaryPayment(request, actor?.name ?? "An initiator");
      if (ownRelease && actor) authoriseOwn(approval.id, actor.name);
      setSubmitted({ transactionId: transaction.id, released: ownRelease });
    }
    setStep("submitted");
  }

  if (actor && !canInitiate(actor)) {
    return (
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-6">
        <PageHeader title="PAPSS Payments" backTo={{ href: "/business/overview", label: "Home" }} />
        <p className="text-body leading-relaxed text-muted-foreground">Payments are prepared by initiators. You authorise them in Tasks.</p>
      </div>
    );
  }

  if (step === "submitted" && submitted && fromAccount) {
    const open = () => router.push(`/business/transactions/${submitted.transactionId}?from=success`);
    const what = `${formatMoney(theyGet, currency, true)} to ${name}`;
    return (
      <PaymentSuccessScreen
        title={submitted.released ? "Payment on its way" : "Submitted for approval"}
        message={submitted.released ? `${what} from ${fromAccount.name}.` : `${what} is waiting for ${describePath(approvalPath(actor?.name))}.`}
        beneficiaryName={name}
        transactionId={submitted.transactionId}
        showSaveBeneficiary={!alreadySaved}
        saveBeneficiaryLabel={approvesOwnBeneficiaries(actor) ? "Save to Beneficiaries?" : "Save to Beneficiaries, once an Authoriser approves it"}
        saveBeneficiaryToast={{
          saved: approvesOwnBeneficiaries(actor)
            ? `${name} has been added to your beneficiaries`
            : `${name} will be added once an Authoriser approves it`,
          removed: `${name} has been removed from your beneficiaries`,
        }}
        onSaveBeneficiaryChange={(saved) => {
          if (saved && actor) setSavedId(saveBeneficiary(actor, { name, bank: `${bank} (${country})`, account: account.trim() }).id);
          else if (savedId) {
            removeBeneficiary(savedId);
            setSavedId(null);
          }
        }}
        customActionCards={[
          { id: "feedback", label: "Share Feedback", icon: Bell },
          submitted.released
            ? { id: "receipt", label: "View Receipt", icon: ReceiptText, onClick: open }
            : { id: "view", label: "View Payment", icon: ReceiptText, onClick: open },
        ]}
        onSecondaryAction={() => {
          setSubmitted(null);
          setBank("");
          setAccount("");
          setName("");
          setForeign("");
          setGhs("");
          setPurpose("");
          setReference("");
          setSavedId(null);
          setStep("details");
        }}
        secondaryActionLabel="Send another"
        onPrimaryAction={() => router.push("/business/overview")}
        primaryActionLabel="Back to Home"
      />
    );
  }

  if (step === "review" && fromAccount) {
    const note = ownRelease
      ? "You are also authorising this payment."
      : heldByDailyLimit
        ? `${fromAccount.name} can release only ${formatMoney(dailyRoomLeft(fromAccount.id), "GHS", true)} more today.`
        : null;
    return (
      <StepSwipe stepKey={step} direction={swipeDirection} className="mx-auto flex w-full max-w-[560px] flex-col gap-5">
        <PageHeader title="Review Payment" backTo={{ href: "/business/payments/papss", label: "Edit Payment", onClick: () => setStep("details") }} />
        <ReviewSummary
          details={[
            { label: "From", value: `${fromAccount.name} (•••• ${digits(fromAccount.number).slice(-4)})` },
            { label: "To", value: name },
            { label: "Account Number", value: account.trim(), tabular: true },
            { label: "Bank", value: `${bank} · ${country}` },
            { label: "Purpose", value: purpose },
            ...(reference ? [{ label: "Narration", value: reference }] : []),
            { label: "Rate", value: `1 ${currency} = GHS ${rate}`, tabular: true },
            { label: direct ? "Arrives" : "Arrives Once Approved", value: "Same day" },
          ]}
          breakdown={[
            { label: "Recipient Gets", value: formatMoney(theyGet, currency, true), tabular: true },
            { label: "You Send", value: formatMoney(sent, "GHS", true), tabular: true },
            { label: "Fee", value: formatMoney(PAPSS_FEE, "GHS", true), tabular: true },
          ]}
          total={formatMoney(total, "GHS", true)}
          totalLabel={direct ? "Total Debit" : "Total Once Approved"}
        />
        {note && <p className="px-3 text-center text-caption text-muted-foreground">{note}</p>}
        <div className="flex w-full items-center gap-3 pt-1">
          <Button size="xl" variant="outline" className="flex-1" onClick={() => setStep("details")}>
            Back
          </Button>
          <Button size="xl" className="flex-1" onClick={() => setOtpOpen(true)}>
            {direct ? "Send Payment" : "Submit for Approval"}
          </Button>
        </div>
        <TransactionOtpModal
          open={otpOpen}
          onOpenChange={setOtpOpen}
          title="Confirm With Your Code"
          onSuccess={() => {
            setOtpOpen(false);
            confirm();
          }}
        />
      </StepSwipe>
    );
  }

  const banks = PAPSS_BANKS_BY_COUNTRY[country] ?? [];

  return (
    <StepSwipe stepKey={step} direction={swipeDirection} className="mx-auto flex w-full max-w-[560px] flex-col gap-8">
      <PageHeader title="PAPSS Payments" backTo={{ href: "/business/payments", label: "Send & Pay" }} />

      {accounts.length === 0 ? (
        <p className="text-body text-muted-foreground">There is no active account to pay from. Contact your bank if this looks wrong.</p>
      ) : (
        <div className="flex flex-col gap-5">
          <FromAccountSelector accounts={accounts} value={fromId} onChange={setFromId} />

          <SavedRecipientsProvider items={savedPeople} onSelect={pickSaved}>
          <Field label="PAPSS Beneficiary Details" action={<SavedRecipientLink provider={bank} value={account} />}>
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-2 gap-2">
                <Select
                  value={country}
                  onValueChange={(v) => {
                    if (!v || v === country) return;
                    setCountry(v);
                    setBank("");
                    setAccount("");
                    setName("");
                    setForeign("");
                    setGhs("");
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select African country" />
                  </SelectTrigger>
                  <SelectContent>
                    {PAPSS_COUNTRIES.map((c) => (
                      <SelectItem key={c.name} value={c.name}>
                        {c.name} ({c.currency})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <BankSelect
                  value={bank}
                  onChange={(v) => {
                    if (v === bank) return;
                    setBank(v);
                    setAccount("");
                    setName("");
                  }}
                  options={banks}
                  placeholder="Select receiving bank"
                />
              </div>
              <LookupInput
                value={account}
                inputMode="text"
                onChange={(v) => {
                  setAccount(v);
                  setName("");
                }}
                placeholder="Enter account number"
                canVerify={account.trim().length >= 6 && Boolean(bank)}
                verified={verified}
                resolving={resolving}
                verifiedName={name}
                onVerify={verify}
              />
            </div>
          </Field>
          </SavedRecipientsProvider>

          {verified && (
            <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-top-2 duration-fast ease-out">
              <div className="flex flex-col gap-2">
                <DualAmountFields
                  split
                  foreign={foreign}
                  ghs={ghs}
                  rate={rate}
                  foreignCurrency={currency}
                  sendCurrency="GHS"
                  onChange={({ foreign: f, ghs: g }) => {
                    setForeign(f);
                    setGhs(g);
                  }}
                  hasError={overBalance}
                />
                <div className="px-1 text-caption font-medium text-muted-foreground">
                  <span className="tabular">
                    Rate: 1 {currency} = GHS {rate}
                  </span>
                </div>
                {overBalance && <InsufficientFundsAlert />}
                {overLimit && limit !== undefined && (
                  <p className="text-caption text-muted-foreground">
                    Your limit for one payment is <span className="tabular">{formatMoney(limit, "GHS", true)}</span>. Your bank sets limits and can
                    change them.
                  </p>
                )}
              </div>

              <Field label="Purpose of Payment">
                <Select value={purpose} onValueChange={(v) => v && setPurpose(v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select purpose of payment" />
                  </SelectTrigger>
                  <SelectContent>
                    {PAPSS_PURPOSES.map((p) => (
                      <SelectItem key={p} value={p}>
                        {p}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <NarrationInput value={reference} onChange={setReference} label="Narration" placeholder="For example, Invoice 4471" />

              <ProceedButton disabled={!valid} onClick={() => setStep("review")} label="Review Payment" />
            </div>
          )}
        </div>
      )}
    </StepSwipe>
  );
}
