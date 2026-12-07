"use client";

/**
 * Send a Payment (was Pay a Supplier; renamed 2026-12-06) — the business payment an initiator prepares, or a sole proprietor sends directly.
 * An initiator prepares a payment within their limit and submits it down its approval path (review if the amount
 * needs it, then authorise); a sole proprietor's payment goes straight out after the code. Someone who can also
 * authorise (a Super Admin) releases their own payment with the code, when their limit and today's room allow
 * (RTM FR-COR-07); otherwise it goes for approval like anyone's.
 * One bank transfer to one supplier, in four quiet steps: where it comes from, who it goes to (the name is looked
 * up from the account number, never typed), how much and what for, then a review that says plainly what leaves
 * the account, what it costs and whether an approver sees it first.
 *
 * Reuses the shared field widgets (`flows/shared`) and the shared one-time-code gate (`TransactionOtpModal`); the
 * screen, the copy and every link are business's own. The form offers the company's approved suppliers
 * (`lib/corporate/beneficiaries.ts`) and takes a new one by bank and account number, which can be saved from here.
 */

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2 } from "@/components/ui/icons";
import PageHeader from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import TransactionOtpModal from "@/components/payments/TransactionOtpModal";
import {
  AccountVerificationStatus,
  AmountInput,
  BANKS,
  BankSelect,
  CollapsedDetailsBadge,
  FromAccountSelector,
  InsufficientFundsAlert,
  NarrationInput,
  PAYMENT_METHODS,
  PaymentMethodSelect,
  ProceedButton,
  resolveAccountName,
} from "@/components/payments/flows/shared";
import { businessAccounts } from "@/lib/corporate/accounts";
import {
  approvesOwnSuppliers,
  findSupplier,
  listSuppliers,
  saveSupplier,
  supplierWith,
  type Supplier,
} from "@/lib/corporate/beneficiaries";
import { Checkbox } from "@/components/ui/checkbox";
import { authoriseOwn, releasesOnSubmit, sendSupplierPayment, submitSupplierPayment } from "@/lib/corporate/payments";
import { approvalPath, dailyRoomLeft, describePath, paymentLimitFor } from "@/lib/corporate/controls";
import { can, canInitiate, paysWithoutApproval } from "@/lib/corporate/roles";
import { findTransaction, formatMoney } from "@/lib/mock-data";
import { roundMoney } from "@/lib/money";
import { useSession } from "@/lib/session-store";

import { ReviewSummary } from "@/components/ui/review-summary";

type Step = "details" | "review" | "submitted";

/** "Absa Bank Ghana" on a ledger line is "Absa Bank Ghana Limited" in the bank list. */
function bankFromLedger(name: string | undefined): string {
  if (!name) return "";
  const first = name.toLowerCase().split(" ")[0];
  return BANKS.find((b) => b.toLowerCase().startsWith(first)) ?? "";
}

function digits(value: string) {
  return value.replace(/[^0-9]/g, "");
}

export default function SupplierPaymentFlow() {
  const search = useSearchParams();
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

  const [step, setStep] = useState<Step>("details");
  const [fromId, setFromId] = useState(
    () => (copy && accounts.some((a) => a.id === copy.accountId) ? copy.accountId : accounts.find((a) => a.id === fromParam)?.id ?? accounts[0]?.id ?? ""),
  );
  const [bank, setBank] = useState(() => picked?.bank ?? bankFromLedger(copy?.counterpartyBank));
  const [account, setAccount] = useState(() => picked?.account ?? digits(copy?.counterpartyAccount ?? ""));
  const [knownName, setKnownName] = useState(picked?.name ?? copy?.counterparty ?? "");
  const [amount, setAmount] = useState(copy ? String(copy.amount) : "");
  const [method, setMethod] = useState("gip");
  const [reference, setReference] = useState(copy?.description ?? "");
  const [collapsed, setCollapsed] = useState(false);
  const [otpOpen, setOtpOpen] = useState(false);
  const [submitted, setSubmitted] = useState<{ transactionId: string; reference: string; released: boolean } | null>(null);

  const fromAccount = accounts.find((a) => a.id === fromId);
  const supplierName = bank && account.length >= 8 ? resolveAccountName(account, knownName) : "";
  const verified = Boolean(supplierName);
  const numAmount = Number(amount.replace(/[^0-9.]/g, "")) || 0;
  const methodOption = PAYMENT_METHODS.find((m) => m.id === method) ?? PAYMENT_METHODS[0];
  const fee = methodOption.fee;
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

  function pick(supplier: Supplier) {
    setBank(supplier.bank);
    setAccount(supplier.account);
    setKnownName(supplier.name);
    setCollapsed(false);
  }

  function summaryRows(): Array<[string, string]> {
    return [
      ["From", fromAccount ? `${fromAccount.name} (•••• ${fromAccount.number.replace(/\s/g, "").slice(-4)})` : ""],
      ["To", supplierName],
      ["Supplier's bank", `${bank} · ${account}`],
      ["Sent by", `${methodOption.name} · ${methodOption.speed.toLowerCase()}`],
      ...(reference ? ([["Invoice or reference", reference]] as Array<[string, string]>) : []),
    ];
  }

  function confirm() {
    if (!fromAccount) return;
    if (save && actor && !supplierWith(bank, account)) saveSupplier(actor, { name: supplierName, bank, account });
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
    setStep("submitted");
  }

  // Viewers and authorisers don't start payments (BRL-04); the nav doesn't offer this page.
  if (actor && !canInitiate(actor)) {
    return (
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-6">
        <PageHeader title="Send a Payment" backTo={{ href: "/business/overview", label: "Home" }} />
        <p className="text-body leading-relaxed text-muted-foreground">
          Payments are prepared by initiators. You authorise them in Tasks.
        </p>
      </div>
    );
  }

  if (step === "submitted" && submitted && fromAccount) {
    return (
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-6 pt-6">
        <div className="flex flex-col items-start gap-3">
          <CheckCircle2 size={24} className="text-success-text" aria-hidden="true" />
          <div className="flex flex-col gap-1">
            <h1 className="text-h1 font-medium tracking-[var(--ls-heading)] text-foreground">
              {submitted.released ? "Payment on its way" : "Submitted for approval"}
            </h1>
            <p className="text-body leading-relaxed text-muted-foreground">
              {submitted.released ? (
                <>
                  <span className="tabular">{formatMoney(numAmount, "GHS", true)}</span> to {supplierName} has left{" "}
                  {fromAccount.name}. You will see it settle in Transactions.
                </>
              ) : (
                <>
                  <span className="tabular">{formatMoney(numAmount, "GHS", true)}</span> to {supplierName} goes to {describePath(path)}.
                  Nothing leaves {fromAccount.name} until it is authorised. You can follow it in Transactions.
                </>
              )}
            </p>
            <p className="tabular text-caption text-muted-foreground">Reference {submitted.reference}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button nativeButton={false} render={<Link href={`/business/transactions/${submitted.transactionId}?from=success`} />}>
            View Payment
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setSubmitted(null);
              setBank("");
              setAccount("");
              setKnownName("");
              setAmount("");
              setReference("");
              setSave(false);
              setCollapsed(false);
              setStep("details");
            }}
          >
            Send Another Payment
          </Button>
          <Button variant="ghost" nativeButton={false} render={<Link href="/business/payments" />}>
            Back to Send &amp; Pay
          </Button>
        </div>
      </div>
    );
  }

  if (step === "review" && fromAccount) {
    return (
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-8">
        <PageHeader
          title="Review Payment"
          backTo={{ href: "/business/payments/supplier", label: "Edit Payment", onClick: () => setStep("details") }}
        />

        <ReviewSummary
          details={summaryRows().map(([label, value]) => ({ label, value }))}
          breakdown={[
            { label: "Amount", value: formatMoney(numAmount, "GHS", true), tabular: true },
            { label: "Fee", value: formatMoney(fee, "GHS", true), tabular: true },
          ]}
          total={formatMoney(total, "GHS", true)}
          totalLabel={direct ? "Total Debit" : "Total Once Approved"}
        />

        {ownRelease ? (
          <p className="text-body leading-relaxed text-muted-foreground">
            You can authorise this yourself. It leaves when you enter the code, and the approval history records that you did both.
          </p>
        ) : heldByDailyLimit ? (
          <p className="text-body leading-relaxed text-muted-foreground">
            {fromAccount.name} can release <span className="tabular">{formatMoney(dailyRoomLeft(fromAccount.id), "GHS", true)}</span> more
            today, so this goes to {describePath(path)} and can be authorised when there is room. Nothing is debited until then.
          </p>
        ) : (
          !direct && (
            <p className="text-body leading-relaxed text-muted-foreground">
              {`This goes to ${describePath(path)}. The Authoriser can return it to you with a comment. Nothing is sent, and nothing is debited, until it is authorised.`}
            </p>
          )
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => setOtpOpen(true)}>{direct ? "Send Payment" : "Submit for Approval"}</Button>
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
            confirm();
          }}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-8">
      <PageHeader title="Send a Payment" backTo={{ href: "/business/payments", label: "Send & Pay" }} />

      {accounts.length === 0 ? (
        <p className="text-body text-muted-foreground">There is no active account to pay from. Contact your bank if this looks wrong.</p>
      ) : (
        <div className="flex flex-col gap-5">
          <FromAccountSelector accounts={accounts} value={fromId} onChange={setFromId} />

          <Field label="Supplier">
            {verified && collapsed ? (
              <CollapsedDetailsBadge
                title={supplierName}
                subtitle={`${bank} · ${account}`}
                nameCheck={{ confirmed: true, by: bank }}
                onChange={() => setCollapsed(false)}
              />
            ) : (
              <div className="flex flex-col gap-3">
                {suppliers.length > 0 && !verified && (
                  <div className="flex flex-col gap-1">
                    <span className="text-caption text-muted-foreground">Saved suppliers</span>
                    <ul className="custom-scrollbar scroll-fade flex max-h-48 flex-col overflow-y-auto px-2 -mx-2">
                      {suppliers.map((s) => (
                        <li key={s.id}>
                          <button
                            type="button"
                            onClick={() => pick(s)}
                            className="-mx-2 flex w-[calc(100%+16px)] cursor-pointer items-center justify-between gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-muted/60"
                          >
                            <span className="truncate text-body text-foreground">{s.name}</span>
                            <span className="shrink-0 text-caption text-muted-foreground">{s.bank}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <BankSelect value={bank} onChange={setBank} />
                <Input
                  inputMode="numeric"
                  value={account}
                  onChange={(e) => {
                    setAccount(digits(e.target.value));
                    setKnownName("");
                  }}
                  placeholder="Supplier's account number"
                  className="numorainput tabular"
                />
                <AccountVerificationStatus resolving={false} name={verified ? supplierName : null} />
              </div>
            )}
          </Field>

          {verified && !supplierWith(bank, account) && (
            <label className="flex cursor-pointer items-center gap-3 text-body text-foreground">
              <Checkbox checked={save} onCheckedChange={(c) => setSave(c === true)} />
              {approvesOwnSuppliers(actor) ? "Save to suppliers" : "Save to suppliers, once an Authoriser approves it"}
            </label>
          )}

          {verified && (
            <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-top-2 duration-200 ease-out">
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

              <Field label="How It Is Sent">
                <PaymentMethodSelect value={method} onChange={setMethod} />
              </Field>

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
