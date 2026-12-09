"use client";

/**
 * Single Transfer (was Send a Payment, before that Pay a Supplier; renamed 2026-12-09) — the business payment an initiator prepares, or a sole proprietor sends directly.
 * An initiator prepares a payment within their limit and submits it down its approval path (review if the amount
 * needs it, then authorise); a sole proprietor's payment goes straight out after the code. Someone who can also
 * authorise (a Super Admin) releases their own payment with the code, when their limit and today's room allow
 * (RTM FR-COR-07); otherwise it goes for approval like anyone's.
 * One payment to one recipient: where it comes from, who it goes to (a GCB account, another bank over GIP, ACH or
 * ACH NRT, or a mobile money wallet; the name is looked up, never typed), how much and what for, then a review that
 * says plainly what leaves the account, what it costs and whether an approver sees it first.
 *
 * It reads like personal banking's Send & Pay: the same fields (`flows/shared`), saved recipients behind
 * "Select beneficiary" (the company's approved suppliers and its own other accounts), and the shared one-time-code
 * gate. The screen, the copy and every link are business's own.
 */

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Bell, ReceiptText } from "@/components/ui/icons";
import PageHeader from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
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
import { businessAccounts } from "@/lib/corporate/accounts";
import {
  approvesOwnSuppliers,
  findSupplier,
  GCB_BANK,
  listSuppliers,
  saveSupplier,
  supplierWith,
} from "@/lib/corporate/beneficiaries";
import { Checkbox } from "@/components/ui/checkbox";
import { settleTaskFor } from "@/lib/corporate/tasks";
import { authoriseOwn, releasesOnSubmit, sendSupplierPayment, submitSupplierPayment } from "@/lib/corporate/payments";
import { approvalPath, dailyRoomLeft, describePath, paymentLimitFor } from "@/lib/corporate/controls";
import { can, canInitiate, paysWithoutApproval } from "@/lib/corporate/roles";
import { BANK_RAILS, feeFor } from "@/lib/corporate/bulk";
import { findTransaction, formatMoney } from "@/lib/mock-data";
import { roundMoney } from "@/lib/money";
import { useSession } from "@/lib/session-store";

import { ReviewSummary, type ReviewRow } from "@/components/ui/review-summary";

type Step = "details" | "review" | "submitted";

/** "Absa Bank Ghana" on a ledger line is "Absa Bank Ghana Limited" in the bank list. */
function bankFromLedger(name: string | undefined): string {
  if (!name) return "";
  if (NETWORKS.includes(name)) return name;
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

export default function SupplierPaymentFlow() {
  const search = useSearchParams();
  const router = useRouter();
  const actor = useSession((s) => s.actor);
  const soleTrader = actor ? paysWithoutApproval(actor.role) : false;
  // The initiator's limit for one payment (BRL-06). A sole proprietor has none.
  const limit = soleTrader ? undefined : paymentLimitFor(actor);

  const accounts = useMemo(() => businessAccounts().filter((a) => a.status === "Active"), []);
  const suppliers = useMemo(() => listSuppliers().filter((s) => s.status === "approved"), []);
  // `?supplier=` arrives from Beneficiaries; only an approved one fills the form.
  const picked = useMemo(() => {
    const found = findSupplier(search.get("supplier") ?? "");
    return found?.status === "approved" ? found : undefined;
  }, [search]);
  const [save, setSave] = useState(false);

  // `?duplicate=` opens on a copy of an earlier payment; `?from=` on the account it was started from.
  const copy = useMemo(() => {
    const id = search.get("duplicate");
    return id ? findTransaction(id) : undefined;
  }, [search]);
  const fromParam = search.get("from");

  // A saved supplier or a repeated payment arrives already named.
  const initialRecipient = useMemo(() => {
    if (picked) return { bank: picked.bank, account: picked.account, name: picked.name };
    const bank = bankFromLedger(copy?.counterpartyBank);
    if (!copy || !bank) return undefined;
    return { bank, account: digits(copy.counterpartyAccount), name: copy.counterparty };
  }, [picked, copy]);

  const [step, setStep] = useState<Step>("details");
  const [fromId, setFromId] = useState(
    () => (copy && accounts.some((a) => a.id === copy.accountId) ? copy.accountId : accounts.find((a) => a.id === fromParam)?.id ?? accounts[0]?.id ?? ""),
  );
  const recipient = useRecipient(initialRecipient, copy ? "bank" : "gcb");
  const [amount, setAmount] = useState(copy ? String(copy.amount) : "");
  const [rail, setRail] = useState<string>(() => BANK_RAILS.find((r) => r === copy?.paymentMethod) ?? "gip");
  const [reference, setReference] = useState(copy?.description ?? "");
  const [collapsed, setCollapsed] = useState(Boolean(initialRecipient));
  const [otpOpen, setOtpOpen] = useState(false);
  const [submitted, setSubmitted] = useState<{ transactionId: string; reference: string; released: boolean } | null>(null);

  const fromAccount = accounts.find((a) => a.id === fromId);
  const { kind, bank, account } = recipient;

  // The company's own accounts, other than the one paying, then its approved suppliers.
  const saved = useMemo<SavedRecipient[]>(
    () => [
      ...accounts
        .filter((a) => a.id !== fromId && a.currency === "GHS")
        .map((a) => ({ id: a.id, name: a.name, bank: GCB_BANK, acct: digits(a.number), subtitle: "Your account", initials: initials(a.name) })),
      ...suppliers.map((s) => ({ id: s.id, name: s.name, bank: s.bank, acct: s.account, initials: initials(s.name) })),
    ],
    [accounts, suppliers, fromId],
  );

  const ownAccount = kind === "gcb" ? accounts.find((a) => digits(a.number) === account) : undefined;
  const sameAccount = Boolean(ownAccount && ownAccount.id === fromId);
  const supplierName = sameAccount || !recipient.name ? "" : (ownAccount?.name ?? recipient.name);
  const verified = Boolean(supplierName);
  const shownAccount = kind === "momo" ? formatGhPhone(account) : account;

  const numAmount = Number(amount.replace(/[^0-9.]/g, "")) || 0;
  // GCB and mobile money have one way to travel; another bank asks which.
  const method = kind === "bank" ? rail : kind;
  const railOption = PAYMENT_METHODS.find((m) => m.id === rail) ?? PAYMENT_METHODS[0];
  const fee = feeFor(method);
  const total = roundMoney(numAmount + fee);
  const overBalance = total > (fromAccount?.available ?? 0);
  const overLimit = limit !== undefined && numAmount > limit;
  const valid = Boolean(fromAccount) && verified && numAmount > 0 && !overBalance && !overLimit;
  const path = approvalPath();
  // Leaves when the code is entered: a sole proprietor always; a Super Admin within their limit and today's room.
  const ownRelease = releasesOnSubmit(actor, numAmount, fromAccount?.id);
  const direct = soleTrader || ownRelease;
  // A Super Admin whose payment still goes for approval, because today's room on the account is too small.
  const heldByDailyLimit = !direct && can(actor, "straight-through") && !overLimit;
  const canSave = verified && !ownAccount && !supplierWith(bank, account);

  // The same rows, in the same order, as personal banking's review.
  function reviewRows(): ReviewRow[] {
    const sentAs = kind === "bank" ? railOption.name : kind === "momo" ? "Mobile Money" : "GCB Transfer";
    return [
      { label: "From", value: fromAccount ? `${fromAccount.name} (•••• ${digits(fromAccount.number).slice(-4)})` : "" },
      { label: "To", value: supplierName },
      { label: kind === "momo" ? "Mobile Number" : "Account Number", value: shownAccount, tabular: true },
      { label: kind === "momo" ? "Network" : "Bank", value: bank },
      { label: "Payment Method", value: sentAs },
      ...(reference ? [{ label: "Reference", value: reference }] : []),
      { label: direct ? "Arrives" : "Arrives Once Approved", value: kind === "bank" ? railOption.speed : "Instantly" },
    ];
  }

  function confirm() {
    if (!fromAccount) return;
    if (save && actor && canSave) saveSupplier(actor, { name: supplierName, bank, account });
    const request = {
      fromAccountId: fromAccount.id,
      supplierName,
      supplierBank: bank,
      supplierAccount: account,
      amount: numAmount,
      fee,
      method,
      reference,
    };
    if (soleTrader) {
      const { transaction } = sendSupplierPayment(request);
      setSubmitted({ transactionId: transaction.id, reference: transaction.reference, released: true });
    } else if (ownRelease && actor) {
      const { transaction, approval } = submitSupplierPayment(request, actor.name);
      authoriseOwn(approval.id, actor.name);
      setSubmitted({ transactionId: transaction.id, reference: transaction.reference, released: true });
    } else {
      const { transaction } = submitSupplierPayment(request, actor?.name ?? "An initiator");
      setSubmitted({ transactionId: transaction.id, reference: transaction.reference, released: false });
    }
    // Paying again from a returned or failed payment closes that task, so the count falls with it.
    if (copy) settleTaskFor(copy);
    setStep("submitted");
  }

  // Viewers and authorisers don't start payments (BRL-04); the nav doesn't offer this page.
  if (actor && !canInitiate(actor)) {
    return (
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-6">
        <PageHeader title="Single Transfer" backTo={{ href: "/business/overview", label: "Home" }} />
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
            ? `${sent} to ${supplierName} from ${fromAccount.name}.`
            : `${sent} to ${supplierName} is waiting for ${describePath(path)}.`
        }
        beneficiaryName={supplierName}
        transactionId={submitted.transactionId}
        // Saving a supplier is asked on the form, because it can need an Authoriser's approval.
        showSaveBeneficiary={false}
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
          setSave(false);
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
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-5">
        <PageHeader
          title="Review Payment"
          backTo={{ href: "/business/payments/supplier", label: "Edit Payment", onClick: () => setStep("details") }}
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
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-8">
      <PageHeader title="Single Transfer" backTo={{ href: "/business/payments", label: "Send & Pay" }} />

      {accounts.length === 0 ? (
        <p className="text-body text-muted-foreground">There is no active account to pay from. Contact your bank if this looks wrong.</p>
      ) : (
        <div className="flex flex-col gap-5">
          <FromAccountSelector accounts={accounts} value={fromId} onChange={setFromId} />

          <SavedRecipientsProvider
            items={saved}
            onSelect={(item) => {
              recipient.fill({ bank: item.bank, account: item.acct, name: item.name });
              setCollapsed(true);
            }}
          >
            <Field
              label="Beneficiary Details"
              action={!(verified && collapsed) && <SavedRecipientLink provider={bank} value={account} />}
              error={sameAccount ? "This is the account you are paying from. Choose another one." : recipient.error}
            >
              {verified && collapsed ? (
                <CollapsedDetailsBadge
                  title={supplierName}
                  subtitle={`${ownAccount ? "Your account" : bank} · ${shownAccount}`}
                  icon={operatorBadgeIcon(bank)}
                  provider={bank}
                  nameCheck={ownAccount ? undefined : { confirmed: true, by: bank }}
                  onChange={() => setCollapsed(false)}
                />
              ) : (
                <RecipientFields recipient={recipient} />
              )}
            </Field>
          </SavedRecipientsProvider>

          {canSave && (
            <label className="flex cursor-pointer items-center gap-3 text-body text-foreground">
              <Checkbox checked={save} onCheckedChange={(c) => setSave(c === true)} />
              {approvesOwnSuppliers(actor) ? "Save to suppliers" : "Save to suppliers, once an Authoriser approves it"}
            </label>
          )}

          {verified && (
            <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-top-2 duration-200 ease-out">
              {kind === "bank" && (
                <Field label="Payment Method">
                  <PaymentMethodSelect value={rail} onChange={setRail} only={BANK_RAILS} />
                </Field>
              )}

              <AmountInput
                value={amount}
                onChange={setAmount}
                label="Amount"
                onFocus={() => setCollapsed(true)}
                error={
                  overBalance ? (
                    <InsufficientFundsAlert />
                  ) : overLimit && limit !== undefined ? (
                    <span>
                      Your limit for one payment is <span className="tabular">{formatMoney(limit, "GHS", true)}</span>. Your bank sets
                      limits and can change them.
                    </span>
                  ) : undefined
                }
              />

              <NarrationInput
                value={reference}
                onChange={setReference}
                label="Invoice or Reference"
                placeholder="For example, Invoice 4471"
              />

              <ProceedButton disabled={!valid} onClick={() => setStep("review")} label="Review Payment" />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
