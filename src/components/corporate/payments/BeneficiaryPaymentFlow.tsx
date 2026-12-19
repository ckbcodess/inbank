"use client";

/**
 * To Bank opens on "Select a bank to send to", as in personal banking: the saved beneficiaries, then Between My Accounts,
 * Other GCB Accounts and Other Local Banks (no Outside Ghana: PAPSS Payments is its own tile), and each answer is this form fitted
 * to it. To Wallet has no such step.
 * To Bank and To Wallet (two tiles and two pages on the Send & Pay chooser, as in personal banking; one component, told apart by `rail`. Was Single Transfer, dissolved 2026-12-09) — the business payment an initiator prepares, or a sole proprietor sends directly.
 * An initiator prepares a payment within their limit and submits it down its approval path (review if the amount
 * needs it, then authorise); a sole proprietor's payment goes straight out after the code. Someone who can also
 * authorise (a Super Admin) releases their own payment with the code, when their limit and today's room allow
 * (RTM FR-COR-07); otherwise it goes for approval like anyone's.
 * One payment to one recipient: where it comes from, who it goes to (a GCB account, another bank over GIP, ACH or
 * ACH NRT, or a mobile money wallet; the name is looked up, never typed), how much and what for, then a review that
 * says plainly what leaves the account, what it costs and whether an approver sees it first.
 *
 * It reads like personal banking's Send & Pay: the same fields (`flows/shared`), saved recipients behind
 * "Select beneficiary" (the company's approved beneficiaries and its own other accounts), and the shared one-time-code
 * gate. The screen, the copy and every link are business's own.
 */

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowLeftRight, Bell, Landmark, ReceiptText, Undo2 } from "@/components/ui/icons";
import { ActionTile } from "@/components/ui/action-tile";
import { Badge } from "@/components/ui/badge";
import { GCBLogo } from "@/components/ui/GCBLogo";
import { InlineError } from "@/components/ui/inline-error";
import { RailBeneficiaryStrip } from "@/components/payments/flows/beneficiaries";
import PageHeader from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { StepSwipe, useStepSwipeDirection } from "@/components/ui/step-swipe";
import { Field } from "@/components/ui/field";
import TransactionOtpModal from "@/components/payments/TransactionOtpModal";
import { PaymentSuccessScreen } from "@/components/payments/PaymentSuccessScreen";
import {
  AmountInput,
  BANKS,
  CollapsedDetailsBadge,
  formatGhPhone,
  FromAccountSelector,
  InsufficientFundsAlert,
  NarrationInput,
  NETWORKS,
  operatorBadgeIcon,
  PAYMENT_METHODS,
  PaymentMethodSelect,
  ProceedButton,
} from "@/components/payments/flows/shared";
import { SavedRecipientLink, SavedRecipientsProvider, type SavedRecipient } from "@/components/payments/flows/SavedRecipients";
import RecipientFields, { useRecipient } from "./RecipientFields";
import { isPapssBank } from "./papss-saved";
import { businessAccounts } from "@/lib/corporate/accounts";
import {
  approvesOwnBeneficiaries,
  findBeneficiary,
  GCB_BANK,
  listBeneficiaries,
  removeBeneficiary,
  saveBeneficiary,
  beneficiaryWith,
} from "@/lib/corporate/beneficiaries";
import { destinationOf, routeFor, type Destination, type Beneficiary } from "@/lib/corporate/beneficiaries";
import { settleTaskFor } from "@/lib/corporate/tasks";
import { authoriseOwn, releasesOnSubmit, sendBeneficiaryPayment, submitBeneficiaryPayment } from "@/lib/corporate/payments";
import { approvalPath, dailyRoomLeft, describePath, paymentLimitFor } from "@/lib/corporate/controls";
import { can, canInitiate, paysWithoutApproval } from "@/lib/corporate/roles";
import { BANK_RAILS, feeFor } from "@/lib/corporate/bulk";
import { listedBank, sortCodeText } from "@/lib/bank-codes-mock";
import { findTransaction, formatMoney } from "@/lib/mock-data";
import { roundMoney } from "@/lib/money";
import { useSession } from "@/lib/session-store";

import { ReviewSummary, type ReviewRow } from "@/components/ui/review-summary";

type Step = "details" | "review" | "submitted";
type BankCategory = "own" | "gcb" | "other";

/** "Absa Bank Ghana" on a ledger line is "Absa Bank Ghana Limited" in the bank list. */
function bankFromLedger(name: string | undefined): string {
  if (!name) return "";
  if (NETWORKS.includes(name)) return name;
  const listed = listedBank(name);
  if (BANKS.includes(listed)) return listed;
  const first = name.toLowerCase().split(" ")[0];
  return BANKS.find((b) => b.toLowerCase().startsWith(first)) ?? "";
}

function digits(value: string) {
  return value.replace(/[^0-9]/g, "");
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

function asSaved(list: Beneficiary[]): (SavedRecipient & { initials: string })[] {
  return list.map((s) => ({ id: s.id, name: s.name, bank: s.bank, acct: s.account, initials: initials(s.name) }));
}

export default function BeneficiaryPaymentFlow({ rail: payRail }: { rail: "bank" | "wallet" }) {
  const wallet = payRail === "wallet";
  // To Wallet pays mobile money wallets only; To Bank pays a GCB account or an account at another bank.
  const here = `/business/payments/${payRail}`;
  const search = useSearchParams();
  const router = useRouter();
  const actor = useSession((s) => s.actor);
  const soleTrader = actor ? paysWithoutApproval(actor.role) : false;
  // The initiator's limit for one payment (BRL-06). A sole proprietor has none.
  const limit = soleTrader ? undefined : paymentLimitFor(actor);

  const accounts = useMemo(() => businessAccounts().filter((a) => a.status === "Active"), []);
  const beneficiaries = useMemo(() => listBeneficiaries().filter((s) => s.status === "approved"), []);
  // `?beneficiary=` arrives from Beneficiaries; only an approved one fills the form.
  const picked = useMemo(() => {
    const found = findBeneficiary(search.get("beneficiary") ?? "");
    return found?.status === "approved" ? found : undefined;
  }, [search]);
  // The beneficiary saved from the success screen, so switching it off there can take it back.
  const [savedId, setSavedId] = useState<string | null>(null);

  // `?duplicate=` opens on a copy of an earlier payment; `?from=` on the account it was started from.
  const copy = useMemo(() => {
    const id = search.get("duplicate");
    return id ? findTransaction(id) : undefined;
  }, [search]);
  const fromParam = search.get("from");
  const isFailedRetry = Boolean(copy && copy.state.startsWith("failed-"));
  const isReturnedRetry = Boolean(copy && copy.state === "returned");
  const isResolving = isFailedRetry || isReturnedRetry;

  // A saved beneficiary or a repeated payment arrives already named.
  const initialRecipient = useMemo(() => {
    if (picked) return { bank: picked.bank, account: picked.account, name: picked.name, method: picked.method, sortCode: picked.sortCode };
    const bank = bankFromLedger(copy?.counterpartyBank);
    if (!copy || !bank) return undefined;
    // An older ACH payment doesn't say which branch it went to; the form then asks for the sort code.
    const method = BANK_RAILS.find((r) => r === copy.paymentMethod);
    return { bank, account: digits(copy.counterpartyAccount), name: copy.counterparty, method, sortCode: copy.sortCode };
  }, [picked, copy]);

  const [step, setStep] = useState<Step>("details");
  const swipeDirection = useStepSwipeDirection(step, ["details", "review", "submitted"]);
  const [fromId, setFromId] = useState(
    () => (copy && accounts.some((a) => a.id === copy.accountId) ? copy.accountId : accounts.find((a) => a.id === fromParam)?.id ?? accounts[0]?.id ?? ""),
  );
  const recipient = useRecipient(initialRecipient, wallet ? "momo" : copy ? "bank" : "gcb");
  const [amount, setAmount] = useState(copy ? String(copy.amount) : "");
  const [reference, setReference] = useState(copy?.description ?? "");
  // Keep recipient fields open when retrying a failed payment so the person can fix account/name errors right away.
  const [collapsed, setCollapsed] = useState(Boolean(initialRecipient) && !isFailedRetry);
  // The answer to "Select a bank to send to". A saved beneficiary or a repeated payment arrives with it already answered.
  const [category, setCategory] = useState<BankCategory | null>(() => {
    if (!initialRecipient || wallet) return null;
    if (destinationOf(initialRecipient.bank) !== "gcb") return "other";
    return accounts.some((a) => digits(a.number) === initialRecipient.account) ? "own" : "gcb";
  });
  const title = wallet
    ? "To Wallet"
    : category === "own"
      ? "Between My Accounts"
      : category === "gcb"
        ? "Other GCB Accounts"
        : category === "other"
          ? "Other Local Banks"
          : "To Bank";
  const kinds: Destination[] = wallet ? ["momo"] : category === "other" ? ["bank"] : ["gcb"];
  const [otpOpen, setOtpOpen] = useState(false);
  const [submitted, setSubmitted] = useState<{ transactionId: string; reference: string; released: boolean; saveable: boolean } | null>(null);

  const fromAccount = accounts.find((a) => a.id === fromId);
  const { kind, bank, account } = recipient;
  const own = category === "own";

  // The company's approved beneficiaries that fit this page: wallets on To Wallet; on To Bank, those at GCB or at other banks.
  // PAPSS beneficiaries (saved with their country) are paid from the PAPSS page, not here.
  const bankBeneficiaries = useMemo(
    () => asSaved(beneficiaries.filter((s) => destinationOf(s.bank) !== "momo" && !isPapssBank(s.bank))),
    [beneficiaries],
  );
  const saved = useMemo(
    () =>
      wallet
        ? asSaved(beneficiaries.filter((s) => destinationOf(s.bank) === "momo"))
        : bankBeneficiaries.filter((s) => (category === "other" ? destinationOf(s.bank) === "bank" : destinationOf(s.bank) === "gcb")),
    [beneficiaries, bankBeneficiaries, wallet, category],
  );
  // Between My Accounts: the company's other cedi accounts.
  const ownTargets = useMemo(() => accounts.filter((a) => a.id !== fromId && a.currency === "GHS"), [accounts, fromId]);

  /** A saved beneficiary picked on the chooser or in the form: the form opens on them, under the answer that fits. */
  function pickSaved(item: SavedRecipient) {
    setCategory(wallet ? null : destinationOf(item.bank) === "gcb" ? "gcb" : "other");
    // Paid the way they were saved.
    const b = findBeneficiary(item.id);
    recipient.fill({ bank: item.bank, account: item.acct, name: item.name, method: b?.method, sortCode: b?.sortCode });
    setCollapsed(true);
  }
  function choose(next: BankCategory) {
    recipient.reset();
    if (next === "other") recipient.setKind("bank");
    setCollapsed(false);
    setCategory(next);
  }

  const ownAccount = kind === "gcb" ? accounts.find((a) => digits(a.number) === account) : undefined;
  const sameAccount = Boolean(ownAccount && ownAccount.id === fromId);
  const beneficiaryName = sameAccount || !recipient.name ? "" : (ownAccount?.name ?? recipient.name);
  const verified = Boolean(beneficiaryName);
  const shownAccount = kind === "momo" ? formatGhPhone(account) : account;

  const numAmount = Number(amount.replace(/[^0-9.]/g, "")) || 0;
  // GCB and mobile money have one way to travel; another bank asks which.
  const rail = recipient.method;
  const method = kind === "bank" ? rail : kind;
  const railOption = PAYMENT_METHODS.find((m) => m.id === rail) ?? PAYMENT_METHODS[0];
  const fee = feeFor(method);
  const total = roundMoney(numAmount + fee);
  const overBalance = total > (fromAccount?.available ?? 0);
  const overLimit = limit !== undefined && numAmount > limit;
  const valid = Boolean(fromAccount) && verified && numAmount > 0 && !overBalance && !overLimit;
  const path = approvalPath(actor?.name);
  // Leaves when the code is entered: a sole proprietor always; a Super Admin within their limit and today's room.
  const ownRelease = releasesOnSubmit(actor, numAmount, fromAccount?.id);
  const direct = soleTrader || ownRelease;
  // A Super Admin whose payment still goes for approval, because today's room on the account is too small.
  const heldByDailyLimit = !direct && can(actor, "straight-through") && !overLimit;
  const canSave = verified && !ownAccount && !beneficiaryWith(bank, account);

  // The same rows, in the same order, as personal banking's review.
  function reviewRows(): ReviewRow[] {
    const sentAs = kind === "bank" ? railOption.name : kind === "momo" ? "Mobile Money" : "GCB Transfer";
    return [
      { label: "From", value: fromAccount ? `${fromAccount.name} (•••• ${digits(fromAccount.number).slice(-4)})` : "" },
      { label: "To", value: beneficiaryName },
      { label: kind === "momo" ? "Mobile Number" : "Account Number", value: shownAccount, tabular: true },
      { label: kind === "momo" ? "Network" : "Bank", value: bank },
      ...(kind === "bank" && recipient.sortCode ? [{ label: "Branch Code", value: sortCodeText(bank, recipient.sortCode), tabular: true }] : []),
      { label: "Payment Method", value: sentAs },
      ...(reference ? [{ label: "Narration", value: reference }] : []),
      { label: direct ? "Arrives" : "Arrives Once Approved", value: kind === "bank" ? railOption.speed : "Instantly" },
    ];
  }

  function confirm() {
    if (!fromAccount) return;
    const saveable = canSave;
    const request = {
      fromAccountId: fromAccount.id,
      beneficiaryName,
      beneficiaryBank: bank,
      beneficiaryAccount: account,
      amount: numAmount,
      fee,
      method,
      sortCode: recipient.sortCode || undefined,
      reference,
    };
    if (soleTrader) {
      const { transaction } = sendBeneficiaryPayment(request);
      setSubmitted({ transactionId: transaction.id, reference: transaction.reference, released: true, saveable });
    } else if (ownRelease && actor) {
      const { transaction, approval } = submitBeneficiaryPayment(request, actor.name);
      authoriseOwn(approval.id, actor.name);
      setSubmitted({ transactionId: transaction.id, reference: transaction.reference, released: true, saveable });
    } else {
      const { transaction } = submitBeneficiaryPayment(request, actor?.name ?? "An initiator");
      setSubmitted({ transactionId: transaction.id, reference: transaction.reference, released: false, saveable });
    }
    // Paying again from a returned or failed payment closes that task, so the count falls with it.
    if (copy) settleTaskFor(copy);
    setStep("submitted");
  }

  // Viewers and authorisers don't start payments (BRL-04); the nav doesn't offer this page.
  if (actor && !canInitiate(actor)) {
    return (
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-6">
        <PageHeader title={title} backTo={{ href: "/business/overview", label: "Home" }} />
        <p className="text-body leading-relaxed text-muted-foreground">
          Payments are prepared by initiators. You authorise them in Tasks.
        </p>
      </div>
    );
  }

  if (step === "submitted" && submitted && fromAccount) {
    const sent = formatMoney(numAmount, "GHS", true);
    const open = () => router.push(`/business/transactions/${submitted.transactionId}?from=success`);
    return (
      <PaymentSuccessScreen
        title={submitted.released ? "Payment on its way" : "Submitted for approval"}
        message={
          submitted.released
            ? `${sent} to ${beneficiaryName} from ${fromAccount.name}.`
            : `${sent} to ${beneficiaryName} is waiting for ${describePath(path)}.`
        }
        beneficiaryName={beneficiaryName}
        transactionId={submitted.transactionId}
        // As in personal banking, saving is offered once the payment is done. It can need an Authoriser's approval first.
        showSaveBeneficiary={submitted.saveable}
        saveBeneficiaryLabel={approvesOwnBeneficiaries(actor) ? "Save to Beneficiaries?" : "Save to Beneficiaries, once an Authoriser approves it"}
        saveBeneficiaryToast={{
          saved: approvesOwnBeneficiaries(actor)
            ? `${beneficiaryName} has been added to your beneficiaries`
            : `${beneficiaryName} will be added once an Authoriser approves it`,
          removed: `${beneficiaryName} has been removed from your beneficiaries`,
        }}
        onSaveBeneficiaryChange={(saved) => {
          if (saved && actor) setSavedId(saveBeneficiary(actor, { name: beneficiaryName, bank, account, ...routeFor(bank, rail, recipient.sortCode) }).id);
          else if (savedId) {
            removeBeneficiary(savedId);
            setSavedId(null);
          }
        }}
        customActionCards={[
          { id: "feedback", label: "Share Feedback", icon: Bell },
          // Nothing has been paid while it waits, so it is the payment that opens, not a receipt.
          submitted.released
            ? { id: "receipt", label: "View Receipt", icon: ReceiptText, onClick: open }
            : { id: "view", label: "View Payment", icon: ReceiptText, onClick: open },
        ]}
        onSecondaryAction={() => {
          setSubmitted(null);
          recipient.reset();
          setAmount("");
          setReference("");
          setSavedId(null);
          setCollapsed(false);
          setStep("details");
        }}
        secondaryActionLabel="Send another"
        onPrimaryAction={() => router.push("/business/overview")}
        primaryActionLabel="Back to Home"
      />
    );
  }

  if (step === "review" && fromAccount) {
    // Only what the total's label and the button don't already say.
    const note = ownRelease
      ? "You are also authorising this payment."
      : heldByDailyLimit
        ? `${fromAccount.name} can release only ${formatMoney(dailyRoomLeft(fromAccount.id), "GHS", true)} more today.`
        : null;
    return (
      <StepSwipe stepKey={step} direction={swipeDirection} className="mx-auto flex w-full max-w-[560px] flex-col gap-5">
        <PageHeader
          title="Review Payment"
          backTo={{ href: here, label: "Edit Payment", onClick: () => setStep("details") }}
        />

        <ReviewSummary
          details={reviewRows()}
          breakdown={[
            { label: "Transfer Amount", value: formatMoney(numAmount, "GHS", true), tabular: true },
            ...(fee > 0 ? [{ label: "Fee", value: formatMoney(fee, "GHS", true), tabular: true }] : []),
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

  // "Select a bank to send to": saved beneficiaries first, then the three kinds of bank account.
  if (!wallet && !category) {
    return (
      <StepSwipe stepKey={step} direction={swipeDirection} className="mx-auto flex w-full max-w-2xl flex-col gap-6">
        <PageHeader title="Select a bank to send to" backTo={{ href: "/business/payments", label: "Send & Pay" }} />
        <RailBeneficiaryStrip items={bankBeneficiaries} onSelect={pickSaved} />
        <div className="flex flex-col gap-3">
          <ActionTile icon={ArrowLeftRight} title="Between My Accounts" onClick={() => choose("own")} className="p-4" />
          <ActionTile leading={<GCBLogo className="h-6 w-auto" />} title="Other GCB Accounts" onClick={() => choose("gcb")} className="p-4" />
          <ActionTile icon={Landmark} title="Other Local Banks" onClick={() => choose("other")} className="p-4" />
        </div>
      </StepSwipe>
    );
  }

  return (
    <StepSwipe stepKey={step} direction={swipeDirection} className="mx-auto flex w-full max-w-[560px] flex-col gap-8">
      <PageHeader
        title={title}
        badge={
          isFailedRetry ? (
            <Badge variant="destructive">Failed payment</Badge>
          ) : isReturnedRetry ? (
            <Badge variant="warning">Returned</Badge>
          ) : undefined
        }
        backTo={
          isFailedRetry && copy
            ? { href: `/business/tasks/failed/${copy.id}`, label: "Failed Payment" }
            : isReturnedRetry
              ? { href: "/business/tasks", label: "Tasks" }
              : wallet
                ? { href: "/business/payments", label: "Send & Pay" }
                : { href: here, label: "Select a Bank", onClick: () => { recipient.reset(); setCollapsed(false); setCategory(null); } }
        }
      />

      {isResolving && copy && (
        <div
          className={
            isFailedRetry
              ? "flex items-start gap-3 rounded-xl border border-destructive/25 bg-destructive/5 p-4"
              : "flex items-start gap-3 rounded-xl border border-warning/25 bg-warning/5 p-4"
          }
          role="status"
        >
          {isFailedRetry ? (
            <AlertCircle size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-destructive" />
          ) : (
            <Undo2 size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-warning-text" />
          )}
          <div className="flex flex-col gap-1">
            <p className="text-body font-medium text-foreground">
              {isFailedRetry
                ? `Fixing failed payment · ${copy.reference}`
                : `Returned for changes · ${copy.reference}`}
            </p>
            <p className="text-body leading-relaxed text-muted-foreground">
              {copy.failureReason ??
                (isFailedRetry
                  ? "Nothing was debited from the failed attempt. Update the details below, then review and send."
                  : "Update the details requested by the authoriser, then review and resubmit.")}
            </p>
          </div>
        </div>
      )}

      {accounts.length === 0 ? (
        <p className="text-body text-muted-foreground">There is no active account to pay from. Contact your bank if this looks wrong.</p>
      ) : (
        <div className="flex flex-col gap-5">
          <FromAccountSelector accounts={accounts} value={fromId} onChange={setFromId} />

          {/* Another bank asks how the money travels before naming the beneficiary (designer, 2026-12-10). */}
          {kind === "bank" && (
            <Field label="Payment Method">
              <PaymentMethodSelect value={rail} onChange={recipient.setMethod} />
            </Field>
          )}

          {own ? (
            <div className="flex flex-col gap-2">
              <FromAccountSelector
                label="To Account"
                placeholder="Select account"
                accounts={ownTargets}
                value={ownAccount && ownAccount.id !== fromId ? ownAccount.id : ""}
                showBalance={false}
                onChange={(id) => {
                  const a = ownTargets.find((x) => x.id === id);
                  if (a) recipient.fill({ bank: GCB_BANK, account: digits(a.number), name: a.name });
                }}
              />
              <InlineError message={sameAccount ? "This is the account you are paying from. Choose another one." : undefined} />
            </div>
          ) : (
          <SavedRecipientsProvider
            items={saved}
            onSelect={pickSaved}
          >
            <Field
              label={wallet ? "Wallet Details" : "Beneficiary Details"}
              action={!(verified && collapsed) && <SavedRecipientLink provider={bank} value={account} />}
              error={sameAccount ? "This is the account you are paying from. Choose another one." : recipient.error}
            >
              {verified && collapsed ? (
                <CollapsedDetailsBadge
                  title={beneficiaryName}
                  subtitle={`${ownAccount ? "Your account" : bank}${kind === "bank" && recipient.sortCode ? ` · ${recipient.sortCode}` : ""} · ${shownAccount}`}
                  icon={operatorBadgeIcon(bank)}
                  provider={bank}
                  nameCheck={ownAccount ? undefined : { confirmed: true, by: bank }}
                  onChange={() => {
                    // Change starts the recipient over: the bank stays, the account does not.
                    recipient.setAccount("");
                    setCollapsed(false);
                  }}
                />
              ) : (
                <RecipientFields recipient={recipient} kinds={kinds} />
              )}
            </Field>
          </SavedRecipientsProvider>
          )}

          {verified && (
            <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-top-2 duration-fast ease-out">
              <AmountInput
                value={amount}
                onChange={setAmount}
                label="Amount"
                onFocus={() => setCollapsed(true)}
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

              <NarrationInput
                value={reference}
                onChange={setReference}
                label="Narration"
                placeholder="For example, Invoice 4471"
              />

              <ProceedButton disabled={!valid} onClick={() => setStep("review")} label="Review Payment" />
            </div>
          )}
        </div>
      )}
    </StepSwipe>
  );
}
