"use client";

/**
 * Bills — a company pays a utility, tax or service from one of its accounts: the account, the biller, the reference the
 * biller asks for (meter, account or invoice number), the amount, then a review. The same biller list and picker as
 * personal banking's Bills; the payment goes down the same approval path as To Bank (an initiator submits it, a sole
 * proprietor or a Super Admin within their limit releases it with the code). Bills carry no fee.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, ReceiptText } from "@/components/ui/icons";
import PageHeader from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { StepSwipe, useStepSwipeDirection } from "@/components/ui/step-swipe";
import { Field } from "@/components/ui/field";
import { InlineError } from "@/components/ui/inline-error";
import { Input } from "@/components/ui/input";
import { ReviewSummary } from "@/components/ui/review-summary";
import TransactionOtpModal from "@/components/payments/TransactionOtpModal";
import { PaymentSuccessScreen } from "@/components/payments/PaymentSuccessScreen";
import { BillerPicker } from "@/components/payments/flows/BillerPicker";
import {
  AmountInput,
  FromAccountSelector,
  InsufficientFundsAlert,
  LookupInput,
  NarrationInput,
  ProceedButton,
  resolveAccountName,
} from "@/components/payments/flows/shared";
import { businessAccounts } from "@/lib/corporate/accounts";
import { approvalPath, dailyRoomLeft, describePath, paymentLimitFor } from "@/lib/corporate/controls";
import { authoriseOwn, releasesOnSubmit, sendBeneficiaryPayment, submitBeneficiaryPayment } from "@/lib/corporate/payments";
import { can, canInitiate, paysWithoutApproval } from "@/lib/corporate/roles";
import { billerRule } from "@/lib/biller-rules";
import { BILLERS, formatMoney, type Biller } from "@/lib/mock-data";
import { useSession } from "@/lib/session-store";

type Step = "details" | "review" | "submitted";

const digits = (v: string) => v.replace(/\D/g, "");

export default function BillsPaymentFlow() {
  const router = useRouter();
  const actor = useSession((s) => s.actor);
  const soleTrader = actor ? paysWithoutApproval(actor.role) : false;
  const limit = soleTrader ? undefined : paymentLimitFor(actor);
  const accounts = useMemo(() => businessAccounts().filter((a) => a.status === "Active"), []);

  const [step, setStep] = useState<Step>("details");
  const swipeDirection = useStepSwipeDirection(step, ["details", "review", "submitted"]);
  const [fromId, setFromId] = useState(() => accounts[0]?.id ?? "");
  const [biller, setBiller] = useState<Biller | undefined>();
  const [ref, setRef] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [otpOpen, setOtpOpen] = useState(false);
  const [submitted, setSubmitted] = useState<{ transactionId: string; released: boolean } | null>(null);

  // The name-check, as personal banking does it: a biller that says who owns a reference is looked up on Search, never
  // as the reference is typed. The amount waits until the name is confirmed.
  const [verifiedRef, setVerifiedRef] = useState<string | null>(null);
  const [verifiedName, setVerifiedName] = useState("");
  const [searching, setSearching] = useState(false);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
  }, []);

  const refValue = ref.trim();
  const needsCheck = Boolean(biller && billerRule(biller.id)?.verify);
  const isVerified = needsCheck ? Boolean(verifiedRef === refValue && verifiedName) : refValue.length >= 4;

  const fromAccount = accounts.find((a) => a.id === fromId);
  const numAmount = Number(amount.replace(/[^0-9.]/g, "")) || 0;
  const overBalance = numAmount > (fromAccount?.available ?? 0);
  const overLimit = limit !== undefined && numAmount > limit;
  const valid = Boolean(fromAccount && biller) && refValue.length >= 4 && isVerified && numAmount > 0 && !overBalance && !overLimit;
  const ownRelease = releasesOnSubmit(actor, numAmount, fromAccount?.id);
  const direct = soleTrader || ownRelease;
  const heldByDailyLimit = !direct && can(actor, "straight-through") && !overLimit;

  function stopSearch() {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    setSearching(false);
  }

  /** Search: the biller says whose the reference is. Only on request, never while typing. */
  function startVerify() {
    stopSearch();
    setSearching(true);
    searchTimer.current = setTimeout(() => {
      setVerifiedRef(refValue);
      setVerifiedName(resolveAccountName(refValue) || actor?.name || "");
      setSearching(false);
    }, 600);
  }

  function changeRef(next: string) {
    setRef(next);
    stopSearch();
    if (verifiedRef !== null && verifiedRef !== next.trim()) {
      setVerifiedRef(null);
      setVerifiedName("");
    }
  }

  function chooseBiller(next: Biller) {
    setBiller(next);
    setVerifiedRef(null);
    setVerifiedName("");
    stopSearch();
  }

  function confirm() {
    if (!fromAccount || !biller) return;
    const request = {
      fromAccountId: fromAccount.id,
      beneficiaryName: biller.name,
      beneficiaryBank: biller.name,
      beneficiaryAccount: ref.trim(),
      amount: numAmount,
      fee: 0,
      method: "bill",
      reference: note.trim() || `${biller.name} · ${ref.trim()}`,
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
        <PageHeader title="Bills" backTo={{ href: "/business/overview", label: "Home" }} />
        <p className="text-body leading-relaxed text-muted-foreground">Payments are prepared by initiators. You authorise them in Tasks.</p>
      </div>
    );
  }

  if (step === "submitted" && submitted && fromAccount && biller) {
    const open = () => router.push(`/business/transactions/${submitted.transactionId}?from=success`);
    const sent = formatMoney(numAmount, "GHS", true);
    return (
      <PaymentSuccessScreen
        title={submitted.released ? "Payment on its way" : "Submitted for approval"}
        message={
          submitted.released
            ? `${sent} to ${biller.name} from ${fromAccount.name}.`
            : `${sent} to ${biller.name} is waiting for ${describePath(approvalPath(actor?.name))}.`
        }
        beneficiaryName={biller.name}
        transactionId={submitted.transactionId}
        showSaveBeneficiary={false}
        customActionCards={[
          { id: "feedback", label: "Share Feedback", icon: Bell },
          submitted.released
            ? { id: "receipt", label: "View Receipt", icon: ReceiptText, onClick: open }
            : { id: "view", label: "View Payment", icon: ReceiptText, onClick: open },
        ]}
        onSecondaryAction={() => {
          setSubmitted(null);
          setBiller(undefined);
          setRef("");
          setAmount("");
          setNote("");
          setStep("details");
        }}
        secondaryActionLabel="Pay another bill"
        onPrimaryAction={() => router.push("/business/overview")}
        primaryActionLabel="Back to Home"
      />
    );
  }

  if (step === "review" && fromAccount && biller) {
    const footnote = ownRelease
      ? "You are also authorising this payment."
      : heldByDailyLimit
        ? `${fromAccount.name} can release only ${formatMoney(dailyRoomLeft(fromAccount.id), "GHS", true)} more today.`
        : null;
    return (
      <StepSwipe stepKey={step} direction={swipeDirection} className="mx-auto flex w-full max-w-[560px] flex-col gap-5">
        <PageHeader title="Review Payment" backTo={{ href: "/business/payments/bills", label: "Edit Payment", onClick: () => setStep("details") }} />
        <ReviewSummary
          details={[
            { label: "From", value: `${fromAccount.name} (•••• ${digits(fromAccount.number).slice(-4)})` },
            { label: "To", value: biller.name },
            { label: biller.reference, value: refValue, tabular: true },
            ...(needsCheck ? [{ label: "Account Name", value: verifiedName }] : []),
            ...(note ? [{ label: "Reference", value: note }] : []),
            { label: direct ? "Arrives" : "Arrives Once Approved", value: "Instantly" },
          ]}
          total={formatMoney(numAmount, "GHS", true)}
          totalLabel={direct ? "Total Debit" : "Total Once Approved"}
        />
        {footnote && <p className="px-3 text-center text-caption text-muted-foreground">{footnote}</p>}
        <div className="flex w-full items-center gap-3 pt-1">
          <Button size="xl" variant="outline" className="flex-1" onClick={() => setStep("details")}>
            Back
          </Button>
          <Button size="xl" className="flex-1" onClick={() => setOtpOpen(true)}>
            {direct ? "Pay Bill" : "Submit for Approval"}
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

  return (
    <StepSwipe stepKey={step} direction={swipeDirection} className="mx-auto flex w-full max-w-[560px] flex-col gap-8">
      <PageHeader title="Bills" backTo={{ href: "/business/payments", label: "Send & Pay" }} />

      {accounts.length === 0 ? (
        <p className="text-body text-muted-foreground">There is no active account to pay from. Contact your bank if this looks wrong.</p>
      ) : (
        <div className="flex flex-col gap-5">
          <FromAccountSelector accounts={accounts} value={fromId} onChange={setFromId} />

          <Field label="Biller">
            <BillerPicker billers={BILLERS} value={biller} onChange={chooseBiller} />
          </Field>

          {biller && (
            <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-top-2 duration-fast ease-out">
              <Field label={biller.reference}>
                {needsCheck ? (
                  <LookupInput
                    value={ref}
                    inputMode="text"
                    onChange={changeRef}
                    placeholder={`Enter ${biller.reference.toLowerCase()}`}
                    canVerify={refValue.length >= 4}
                    verified={isVerified}
                    resolving={searching}
                    verifiedName={isVerified ? verifiedName : null}
                    onVerify={startVerify}
                  />
                ) : (
                  <Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder={`Enter ${biller.reference.toLowerCase()}`} className="tabular" />
                )}
              </Field>

              {isVerified && (
                <>
                  <AmountInput
                    value={amount}
                    onChange={setAmount}
                    label="Amount"
                    error={
                      overBalance ? (
                        <InsufficientFundsAlert />
                      ) : overLimit && limit !== undefined ? (
                        <InlineError
                          message={`Exceeds your limit of ${formatMoney(limit, "GHS", true)}.`}
                          className="text-left"
                        />
                      ) : undefined
                    }
                  />

                  <NarrationInput value={note} onChange={setNote} label="Reference" placeholder="For example, October electricity" />

                  <ProceedButton disabled={!valid} onClick={() => setStep("review")} label="Review Payment" />
                </>
              )}
            </div>
          )}
        </div>
      )}
    </StepSwipe>
  );
}
