"use client";

/**
 * Business Invest → open a Term Deposit. Retail's steps (account → period → amount → what happens at maturity → review →
 * code) with business's rule on top: an initiator's deposit is submitted for approval, and nothing leaves the account
 * until an Authoriser releases it. A Super Admin within their limit and a sole proprietor open theirs with the code.
 * Rates, minimum and maturity choices come from `lib/term-deposits.ts`, the same table retail prices from.
 */

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ReceiptText } from "@/components/ui/icons";
import PageHeader from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { StepSwipe, useStepSwipeDirection } from "@/components/ui/step-swipe";
import { InlineError } from "@/components/ui/inline-error";
import { Field } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ReviewSummary } from "@/components/ui/review-summary";
import { TermsAgreement, TermsHint } from "@/components/ui/terms-agreement";
import { TrueEmptyState } from "@/components/states/ListStates";
import TransactionOtpModal from "@/components/payments/TransactionOtpModal";
import { PaymentSuccessScreen } from "@/components/payments/PaymentSuccessScreen";
import { AmountInput, FromAccountSelector, InsufficientFundsAlert, ProceedButton } from "@/components/payments/flows/shared";
import { DepositInstructionField } from "@/components/invest/term-deposit-parts";
import { TERM_DEPOSITS } from "@/components/corporate/invest/TermDepositsPage";
import { businessAccounts } from "@/lib/corporate/accounts";
import { describePath, approvalPath, paymentLimitFor } from "@/lib/corporate/controls";
import { opensDirectly, openBusinessDeposit } from "@/lib/corporate/deposits";
import { canInitiate, paysWithoutApproval } from "@/lib/corporate/roles";
import { formatDate, formatMoney } from "@/lib/mock-data";
import { sumMoney } from "@/lib/money";
import { depositTerms } from "@/lib/terms";
import { useSession } from "@/lib/session-store";
import { addDays, MOCK_TODAY } from "@/lib/treasury";
import { depositInstructionLabel, interestFor, MIN_DEPOSIT, rateFor, TENURES, type DepositInstruction } from "@/lib/term-deposits";

const asNumber = (v: string) => Number(String(v).replace(/[^0-9.]/g, "")) || 0;
const money = (n: number) => formatMoney(n, "GHS", true);

export default function NewDepositFlow() {
  const router = useRouter();
  const params = useSearchParams();
  const actor = useSession((s) => s.actor);
  const accounts = useMemo(() => businessAccounts().filter((a) => a.status === "Active" && a.currency === "GHS"), []);
  const [screen, setScreen] = useState<"form" | "review" | "success">("form");
  const swipeDirection = useStepSwipeDirection(screen, ["form", "review", "success"]);
  const [picked, setPicked] = useState(params.get("from") ?? "");
  const [tenure, setTenure] = useState<number | null>(() => {
    const days = Number(params.get("days"));
    return TENURES.some((t) => t.days === days) ? days : null;
  });
  const [amount, setAmount] = useState("");
  const [instruction, setInstruction] = useState<DepositInstruction>("close");
  const [authOpen, setAuthOpen] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [result, setResult] = useState<{ transactionId: string; released: boolean } | null>(null);

  const fromId = accounts.some((a) => a.id === picked) ? picked : (accounts[0]?.id ?? "");
  const from = accounts.find((a) => a.id === fromId);
  const back = { href: TERM_DEPOSITS, label: "Term Deposits" };

  if (actor && !canInitiate(actor)) {
    return (
      <StepSwipe stepKey={screen} direction={swipeDirection} className="mx-auto flex w-full max-w-[560px] flex-col gap-6">
        <PageHeader title="New Term Deposit" backTo={back} />
        <p className="text-body leading-relaxed text-muted-foreground">Term deposits are opened by initiators. You authorise them in Tasks.</p>
      </StepSwipe>
    );
  }
  if (accounts.length === 0) {
    return (
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-6">
        <PageHeader title="New Term Deposit" backTo={back} />
        <TrueEmptyState title="No account to deposit from" description="A term deposit is paid for in cedis from an active account." />
      </div>
    );
  }

  const num = asNumber(amount);
  const rate = tenure ? rateFor(tenure) : 0;
  const interest = tenure ? interestFor(num, rate, tenure) : 0;
  const maturity = tenure ? addDays(MOCK_TODAY, tenure) : "";
  const limit = actor && !paysWithoutApproval(actor.role) ? paymentLimitFor(actor) : undefined;
  const tooSmall = num > 0 && num < MIN_DEPOSIT;
  const overBalance = Boolean(from) && num > (from?.available ?? 0);
  const overLimit = limit !== undefined && num > limit;
  const valid = Boolean(from && tenure) && num >= MIN_DEPOSIT && !overBalance && !overLimit;
  const atMaturity = instruction === "rollover-all" ? 0 : instruction === "rollover" ? interest : sumMoney([num, interest]);
  const direct = opensDirectly(actor, num, from?.id);

  function confirm() {
    if (!actor || !from || !tenure) return;
    const { transactionId, released } = openBusinessDeposit({ accountId: from.id, principal: num, tenureDays: tenure, instruction }, actor);
    setResult({ transactionId, released });
    setScreen("success");
  }

  if (screen === "success" && result) {
    return (
      <PaymentSuccessScreen
        title={result.released ? "Term deposit opened" : "Submitted for approval"}
        message={
          result.released
            ? `Your ${money(num)} term deposit is open. It matures on ${formatDate(maturity)}.`
            : `Your ${money(num)} term deposit is waiting for ${describePath(approvalPath(actor?.name))}. Nothing leaves ${from?.name ?? "the account"} until it is approved.`
        }
        transactionId={result.transactionId}
        customActionCards={[
          { id: "view", label: result.released ? "View Receipt" : "View Request", icon: ReceiptText, onClick: () => router.push(`/business/transactions/${result.transactionId}?from=success`) },
        ]}
        showSaveBeneficiary={false}
        onPrimaryAction={() => router.push(TERM_DEPOSITS)}
        primaryActionLabel="Back to Term Deposits"
        onSecondaryAction={() => {
          setScreen("form");
          setTenure(null);
          setAmount("");
          setInstruction("close");
          setAccepted(false);
          setResult(null);
        }}
        secondaryActionLabel="Open another"
      />
    );
  }

  if (screen === "review" && tenure) {
    return (
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-6">
        <PageHeader title="Review and Confirm" backTo={{ href: "/business/invest/new", label: "New Term Deposit", onClick: () => setScreen("form") }} />
        <ReviewSummary
          details={[
            ["From", from ? `${from.name} · ${from.number}` : ""],
            ["Deposit period", `${tenure} days`],
            ["Interest rate", `${rate}%`],
            ["Interest earned", money(interest)],
            ...(instruction === "close" ? [["You get back at maturity", money(atMaturity)]] : []),
            ["Matures", formatDate(maturity)],
            ["When it matures", depositInstructionLabel(instruction)],
          ].map(([label, value]) => ({ label, value }))}
          total={money(num)}
          totalLabel={direct ? "You Deposit" : "Total Once Approved"}
        />
        {!direct && <p className="px-3 text-center text-caption text-muted-foreground">Nothing leaves the account until an Authoriser approves it.</p>}
        <TermsAgreement checked={accepted} onCheckedChange={setAccepted} subject="term deposits" terms={depositTerms(tenure)} />
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="xl" className="flex-1" onClick={() => setScreen("form")}>
            Back to Edit
          </Button>
          <Button size="xl" type="button" className="flex-1" disabled={!accepted} onClick={() => setAuthOpen(true)}>
            {direct ? "Open Term Deposit" : "Submit for Approval"}
          </Button>
        </div>
        {!accepted && <TermsHint className="-mt-2 text-center" />}
        <TransactionOtpModal
          open={authOpen}
          onOpenChange={setAuthOpen}
          title="Confirm With Your Code"
          onSuccess={() => {
            setAuthOpen(false);
            confirm();
          }}
        />
      </div>
    );
  }

  return (
    <StepSwipe stepKey={screen} direction={swipeDirection} className="mx-auto flex w-full max-w-[560px] flex-col gap-6">
      <PageHeader title="New Term Deposit" backTo={back} />
      <div className="flex flex-col gap-5 animate-in fade-in duration-fast">
        <FromAccountSelector accounts={accounts} value={fromId} onChange={setPicked} />

        <Field label="Deposit Period">
          <Select value={tenure ? String(tenure) : ""} onValueChange={(v) => v && setTenure(Number(v))}>
            <SelectTrigger aria-label="Deposit period">
              <SelectValue placeholder="Select deposit period" />
            </SelectTrigger>
            <SelectContent>
              {TENURES.map((t) => (
                <SelectItem key={t.days} value={String(t.days)} label={`${t.days} days · ${t.rate}%`}>
                  <span className="flex w-full items-center justify-between gap-4">
                    <span className="flex flex-col">
                      <span>{`${t.days} days`}</span>
                      <span className="text-caption text-muted-foreground">{`Matures ${formatDate(addDays(MOCK_TODAY, t.days))}`}</span>
                    </span>
                    <span className="tabular text-foreground">{`${t.rate}%`}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        {tenure && (
          <AmountInput
            value={amount}
            onChange={setAmount}
            label="Amount"
            helper={`Minimum ${money(MIN_DEPOSIT)}.`}
            hasError={tooSmall || overBalance || overLimit}
            error={
              overBalance ? (
                <InsufficientFundsAlert />
              ) : overLimit && limit !== undefined ? (
                <span>
                  Your limit for one payment is <span className="tabular">{money(limit)}</span>. Your bank sets limits and can change them.
                </span>
              ) : tooSmall ? (
                <InlineError message={`The minimum is ${money(MIN_DEPOSIT)}.`} className="text-left" />
              ) : undefined
            }
          />
        )}

        {tenure && valid && (
          <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-top-2 duration-fast">
            <DepositInstructionField value={instruction} onChange={setInstruction} />
            <dl className="flex flex-col gap-2 px-1 text-body">
              {(
                [
                  ["Interest rate", `${rate}%`],
                  ["You will receive", instruction === "rollover-all" ? "Nothing paid out" : money(atMaturity)],
                  ["Maturity date", formatDate(maturity)],
                ] as Array<[string, string]>
              ).map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-5">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="tabular text-right text-foreground">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        <ProceedButton disabled={!valid} onClick={() => setScreen("review")} />
      </div>
    </StepSwipe>
  );
}
