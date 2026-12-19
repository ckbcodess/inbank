"use client";

/**
 * Transaction receipt — one body for personal and business banking. Each app passes where Back goes, where
 * "repeat" goes and how any app-specific failure is shown, so the receipt itself links to neither app.
 *
 * Transaction Details — distilled minimal view.
 *
 * Implements:
 * - Unified PageHeader with back navigation, clear transaction title, metadata subtitle,
 *   standard TransactionStatusBadge, and top action controls (Share, Receipt, Repeat).
 * - Distilled single-surface financial card with clear amount hierarchy, tabular figures,
 *   and inline foreign exchange conversion.
 * - Clean structured definition list for transaction attributes without cards-inside-cards nesting.
 * - Preserved Section 13.2 state recovery affordances and interactive StateSwitcher simulator.
 * - Strict Zero-Bold Rule and semantic design token compliance.
 */

import { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { GCBLogo } from "@/components/ui/GCBLogo";
import {
  AlertCircle,
  Check,
  ChevronRight,
  Clock,
  Copy,
  FileDown,
  RefreshCw,
  RotateCcw,
  Share,
  ShieldQuestion,
} from "@/components/ui/icons";
import PageHeader from "@/components/layout/PageHeader";
import PaymentDetailsReview, { ReviewGroup, ReviewRow } from "@/components/corporate/approvals/PaymentDetailsReview";
import { useContextualBack } from "@/lib/contextual-back";
import { Button } from "@/components/ui/button";
import { SimpleTooltip } from "@/components/ui/tooltip";
import { toast } from "sonner";
import { getTransactionType } from "@/lib/transaction-type";
import { ShareReceiptDialog, type ReceiptFormat } from "@/components/transactions/ShareReceiptDialog";
import { RoundAction } from "@/components/ui/round-action";
import { TotalRow } from "@/components/ui/total-row";
import { TransactionStatusBadge, transactionStatusLabel } from "@/components/StatusBadge";
import { StateSwitcher } from "@/components/states/StateSwitcher";
import { TRANSACTION_STATE_LABEL, type TransactionState } from "@/lib/states";
import { findTransaction, findAccount, formatDate, formatMoney, type Transaction } from "@/lib/mock-data";
import { cn } from "@/lib/utils";

/** The states every receipt can be in. An app adds the ones only it has (a business also has batch and trade failures). */
const COMMON_STATES: readonly TransactionState[] = [
  "pending",
  "completed",
  "failed-single",
  "reversed",
  "disputed",
  "awaiting-approval",
] as const;

export interface TransactionReceiptProps {
  id: string;
  /** The transaction list: where Back and "not found" return to. */
  list: { href: string; label: string };
  /** Where Back returns to when the receipt was opened from a payment's success screen. */
  success: { href: string; label: string };
  /** The "pay again" destination for this transaction, or null when the app can't repeat it. */
  repeatHref: (t: Transaction) => string | null;
  /** States this app has beyond the common ones. */
  extraStates?: readonly TransactionState[];
  /**
   * An app's own version of the row above the receipt for a state (a business payment's approval step, a returned
   * trade). Return undefined to use the common row, or null for none.
   */
  renderActionRow?: (state: TransactionState, txn: Transaction) => React.ReactNode | undefined;
  /** A more exact status name than the state alone gives (business: Pending Approval). */
  statusLabel?: (t: Transaction) => string | undefined;
  /** The page title. Business says "Payment" for money that went out, to match its approval page. */
  title?: string;
  /**
   * "review" draws the receipt as business's payment approval page does (an amount and reference tile over Recipient,
   * Payment and From groups), so a payment looks the same before and after it is approved. Personal keeps the ticket.
   */
  layout?: "ticket" | "review";
  /** Quick actions only this app has, after Share, Save as PDF and Repeat (personal: Report Issue). */
  renderActions?: (txn: Transaction) => React.ReactNode;
}

function getTransactionMethodLabel(t: Transaction): string {
  if (t.paymentMethod === "papss") return "PAPSS Transfer";
  if (t.paymentMethod === "airtime") return "Airtime Purchase";
  if (t.paymentMethod === "data") return "Internet Purchase";
  if (t.paymentMethod === "wallet-to-bank") return "Wallet to Bank Transfer";
  if (t.paymentMethod === "gip") return "GhIPSS Instant Pay (GIP)";
  if (t.paymentMethod === "ach") return "Direct Credit (ACH)";
  if (t.paymentMethod === "ach-nrt") return "Near Real Time (NRT)";
  if (t.paymentMethod === "rtgs") return "RTGS Transfer";
  if (t.paymentMethod === "momo") return "Mobile Money Transfer";
  if (t.paymentMethod === "own-account") return "Transfer Between Accounts";
  if (t.paymentMethod === "qr") return "Scan & Pay";
  if (t.paymentMethod === "cardless") return "ATM Cash-out Code";
  if (t.paymentMethod === "card") return "Card Payment";
  if (t.paymentMethod === "bill") return "Bill Payment";
  if (t.channel === "Mobile App") return "GCB Mobile Transfer";
  return "GCB Transfer";
}

/** "14:05" -> "2:05 PM". Payments made in the app save their time; older history gets a steady stand-in per transaction. */
function receiptTime(t: Transaction): string {
  let hh: number;
  let mm: number;
  if (t.time && /^\d{1,2}:\d{2}$/.test(t.time)) {
    [hh, mm] = t.time.split(":").map(Number);
  } else {
    let h = 0;
    for (const c of t.id) h = (h * 31 + c.charCodeAt(0)) % 1440;
    hh = 8 + Math.floor((h % 600) / 60);
    mm = h % 60;
  }
  const hour12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${hour12}:${String(mm).padStart(2, "0")} ${hh >= 12 ? "PM" : "AM"}`;
}

export function TransactionReceipt({
  id,
  list,
  success,
  repeatHref,
  extraStates = [],
  renderActionRow,
  renderActions,
  statusLabel,
  title = "Transaction Details",
  layout = "ticket",
}: TransactionReceiptProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromSuccess = searchParams.get("from") === "success";
  const back = fromSuccess ? success : list;
  // Back returns to the page the receipt was opened from. The list (or Overview) is only the fallback for a direct visit.
  const { handleBack } = useContextualBack(back.href);
  const txn = findTransaction(id);
  const [state, setState] = useState<TransactionState>(txn?.state ?? "completed");
  const [copied, setCopied] = useState(false);
  const [shareFormat, setShareFormat] = useState<ReceiptFormat | null>(null);

  const fromAccount = useMemo(() => {
    return txn ? findAccount(txn.accountId) : undefined;
  }, [txn]);

  if (!txn) {
    return (
      <div className="mx-auto flex max-w-[480px] flex-col items-center justify-center gap-3 py-12 text-center">
        <h1 className="text-figure text-foreground">Transaction not found</h1>
        <p className="text-body text-muted-foreground">
          The transaction record you requested could not be located.
        </p>
        <Button onClick={() => router.push(back.href)} variant="outline" className="mt-2">
          Back to {back.label}
        </Button>
      </div>
    );
  }

  const methodLabel = getTransactionMethodLabel(txn);

  // Formatted date and time
  const dateObj = new Date(txn.date);
  const formattedDate = !isNaN(dateObj.getTime())
    ? dateObj.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" })
    : txn.date;
  const formattedTime = receiptTime(txn);

  // Financial calculations
  const feeAmount = txn.fee ?? 0;
  const isForeign = txn.currency !== "GHS";
  const exchangeRate = isForeign ? 10.0 : 1;
  const isCredit = txn.direction === "credit";
  const totalDebit = isForeign
    ? txn.amount * exchangeRate + feeAmount
    : txn.amount + feeAmount;

  const handleCopyReference = async () => {
    try {
      await navigator.clipboard.writeText(txn.reference);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback
    }
  };

  // The receipt as text. Masked leaves out every money figure (amount, fee, total, exchange rate).
  const receiptText = (masked: boolean) => {
    const to = txn.counterparty || txn.description;
    const lines = [
      "GCB Bank receipt",
      `Status: ${statusLabel?.(txn) ?? transactionStatusLabel(state)}`,
      `Type: ${getTransactionType(txn)}`,
      `${isCredit ? "From" : "To"}: ${to}`,
      `Date: ${formattedDate}`,
      `Time: ${formattedTime}`,
      `Reference: ${txn.reference}`,
      masked
        ? "Amounts are hidden on this receipt."
        : `${isCredit ? "Amount credited" : "Amount debited"}: ${formatMoney(txn.amount, txn.currency)}${feeAmount > 0 ? ` (fee ${formatMoney(feeAmount, "GHS")}, total ${formatMoney(totalDebit, "GHS")})` : ""}`,
    ];
    return lines.join("\n");
  };

  // Save as PDF: the receipt on a clean page of its own, handed to the browser's print dialog ("Save as PDF").
  const saveReceiptPdf = (masked: boolean) => {
    const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const rows: [string, string][] = [
      ["Status", statusLabel?.(txn) ?? transactionStatusLabel(state)],
      ["Transaction type", getTransactionType(txn)],
      [isCredit ? "From" : "To", txn.counterparty || txn.description],
      ["Date", formattedDate],
      ["Time", formattedTime],
      ["Reference", txn.reference],
      ...(masked
        ? ([] as [string, string][])
        : ([
            ["Processing fee", feeAmount > 0 ? formatMoney(feeAmount, "GHS") : "GHS 0.00"],
            [isCredit ? "Total credited" : "Total debited", formatMoney(totalDebit, "GHS")],
          ] as [string, string][])),
    ];
    const amount = masked ? "Amount hidden" : formatMoney(txn.amount, txn.currency);
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>GCB-receipt-${esc(txn.reference)}</title>
<style>
  body { font-family: "Open Sans", Arial, sans-serif; color: #2e2e2e; margin: 48px auto; max-width: 520px; }
  h1 { font-size: 15px; font-weight: 500; margin: 0 0 4px; }
  .status { font-size: 12px; color: #6b6b6b; margin-bottom: 28px; }
  .amount { font-size: 34px; margin: 0 0 28px; letter-spacing: -0.02em; }
  .row { display: flex; justify-content: space-between; gap: 24px; padding: 11px 0; border-top: 1px dashed #cfcfcf; font-size: 13px; }
  .row span:first-child { color: #6b6b6b; }
  .note { margin-top: 24px; font-size: 11px; color: #8a8a8a; }
</style></head><body>
<h1>GCB Bank receipt</h1>
<div class="status">${esc(methodLabel)}</div>
<p class="amount">${esc(amount)}</p>
${rows.map(([k, v]) => `<div class="row"><span>${esc(k)}</span><span>${esc(v)}</span></div>`).join("")}
${masked ? '<p class="note">Amounts are hidden on this receipt.</p>' : ""}
</body></html>`;
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
    document.body.appendChild(frame);
    const doc = frame.contentDocument;
    if (!doc || !frame.contentWindow) {
      frame.remove();
      toast.error("Could not prepare the PDF");
      return;
    }
    doc.open();
    doc.write(html);
    doc.close();
    const win = frame.contentWindow;
    win.onafterprint = () => frame.remove();
    // Give the page a beat to lay out before the print dialog opens.
    setTimeout(() => win.print(), 150);
  };

  const shareReceipt = async (masked: boolean, format: ReceiptFormat) => {
    if (format === "pdf") {
      saveReceiptPdf(masked);
      return;
    }
    const text = receiptText(masked);
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: `${methodLabel} - ${txn.reference}`, text });
        return;
      } catch {
        // cancelled, or not allowed: fall through to copying
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      toast.success(masked ? "Receipt copied with amounts hidden" : "Receipt copied", { description: "Paste it into any chat or email." });
    } catch {
      toast.error("Could not copy the receipt");
    }
  };

  const repeatTo = repeatHref(txn);
  const handleRepeat = () => {
    if (repeatTo) router.push(repeatTo);
  };

  if (layout === "review") {
    const last4 = (n: string) => n.replace(/\s/g, "").slice(-4);
    const counterpartyLine = txn.counterpartyBank
      ? `${txn.counterpartyBank} · •••• ${last4(txn.counterpartyAccount)}`
      : txn.counterpartyAccount;
    return (
      <div className="mx-auto flex w-full max-w-[960px] flex-col gap-10">
        <PageHeader
          title={title}
          badge={<TransactionStatusBadge state={state} label={statusLabel?.(txn)} />}
          actions={
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => setShareFormat("text")}>
                <Share size={16} aria-hidden="true" />
                Share
              </Button>
              <Button variant="outline" onClick={() => setShareFormat("pdf")}>
                <FileDown size={16} aria-hidden="true" />
                Save as PDF
              </Button>
              {!isCredit && repeatTo && (
                <Button variant="outline" onClick={handleRepeat}>
                  <RefreshCw size={16} aria-hidden="true" />
                  Repeat
                </Button>
              )}
              {renderActions?.(txn)}
            </div>
          }
          backTo={fromSuccess ? back : { ...back, onClick: handleBack }}
        />

        <StateRow state={state} txn={txn} repeatTo={repeatTo} renderActionRow={renderActionRow} />

        <PaymentDetailsReview
          amount={
            <div className="flex flex-col gap-2">
              <span className="text-body text-muted-foreground">Amount</span>
              <span className="tabular text-display leading-none tracking-[var(--ls-heading)] text-foreground">
                {formatMoney(txn.amount, txn.currency, true)}
              </span>
              {isForeign && (
                <span className="tabular text-caption text-muted-foreground">
                  ≈ {formatMoney(txn.amount * exchangeRate, "GHS", true)} (1 {txn.currency} = {exchangeRate.toFixed(2)} GHS)
                </span>
              )}
            </div>
          }
          reference={
            <div className="flex flex-col gap-1">
              <span className="text-caption text-muted-foreground">Reference</span>
              <button
                type="button"
                aria-label="Copy reference"
                className="cursor-pointer whitespace-nowrap text-body text-foreground underline underline-offset-4 transition-colors duration-hover hover:text-muted-foreground"
                onClick={async () => {
                  await handleCopyReference();
                  toast.success("Reference copied");
                }}
              >
                {txn.reference}
              </button>
            </div>
          }
          recipient={
            <ReviewGroup title={isCredit ? "Sender" : "Recipient"}>
              <ReviewRow label="Name" value={txn.counterparty || txn.description} />
              {counterpartyLine && <ReviewRow label="Account" value={counterpartyLine} />}
            </ReviewGroup>
          }
          payment={
            <ReviewGroup title="Payment">
              {txn.paymentMethod !== "loan" && <ReviewRow label="For" value={txn.description} />}
              {txn.category && <ReviewRow label="Category" value={txn.category} />}
              <ReviewRow label="Date" value={`${formatDate(txn.date)}, ${formattedTime}`} />
              <ReviewRow label="Fee" value={formatMoney(feeAmount, "GHS", true)} />
              <ReviewRow label={isCredit ? "Total Credited" : "Total Debited"} value={formatMoney(totalDebit, "GHS", true)} />
            </ReviewGroup>
          }
          notes={null}
          from={
            fromAccount ? (
              <ReviewGroup title={isCredit ? "To" : "From"}>
                <ReviewRow label="Account" value={`${fromAccount.name} · •••• ${last4(fromAccount.number)}`} />
              </ReviewGroup>
            ) : null
          }
        />

        <ShareReceiptDialog format={shareFormat} onClose={() => setShareFormat(null)} onShare={shareReceipt} />
        <StateSwitcher
          section="13.2"
          states={[...COMMON_STATES, ...extraStates]}
          value={state}
          onChange={setState}
          labels={TRANSACTION_STATE_LABEL}
        />
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col gap-6">
      {/* Page Header with Back, Title, Status, and Action Controls */}
      <PageHeader
        title={title}
        backTo={fromSuccess ? back : { ...back, onClick: handleBack }}
      />

      {/* What the state of this transaction means, as one row above the receipt; the receipt itself is the record. */}
      <StateRow state={state} txn={txn} repeatTo={repeatTo} renderActionRow={renderActionRow} />

      {/* Official GCB Digital Transaction Receipt */}
      <div className="relative mx-auto flex w-full max-w-xl flex-col gap-6 rounded-2xl border border-border/80 bg-card p-5 sm:p-6 overflow-hidden shadow-xs">
        {/* Large faint outline eagle, centred behind the receipt and cropped by its edges */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.1] select-none">
          <GCBLogo
            outline
            outlineWeight={0.75}
            showWordmark={false}
            className="w-[170%] translate-x-[22px] translate-y-[-13px] text-muted-foreground"
            viewBox="-4.55 -5.46 54 47.5"
          />
        </div>

        <section className="relative z-10 flex flex-col items-center gap-2 pt-2 text-center">
          <div className="mb-2 flex items-center justify-center">
            <GCBLogo className="h-7 w-auto text-foreground" />
          </div>
          <span className="text-h4 font-medium text-foreground">{getTransactionType(txn)}</span>
          <span
            className={cn(
              "tabular text-display tracking-[var(--ls-heading)] text-foreground",
            )}
          >
            {formatMoney(txn.amount, txn.currency, true)}
          </span>
          <span className="tabular text-body text-muted-foreground">
            {formatDate(txn.date)}, {formattedTime}
          </span>
          {isForeign && (
            <p className="tabular text-body text-muted-foreground">
              ≈ {formatMoney(txn.amount * exchangeRate, "GHS", true)} (1 {txn.currency} = {exchangeRate.toFixed(2)} GHS)
            </p>
          )}
        </section>

        <section className="flex flex-col gap-2">
          {/* Grouped: the payment itself, who it went from and to, what it was for, and the money. Whitespace separates the groups. */}
          <div className="flex flex-col">
            {[
              [
                { label: "Status", value: <TransactionStatusBadge state={state} label={statusLabel?.(txn)} /> },
                {
                  label: "Reference",
                  value: (
                    <span className="flex items-center gap-2">
                      <span>{txn.reference}</span>
                      <SimpleTooltip content={copied ? "Copied" : "Copy reference"}>
                        <button
                          type="button"
                          onClick={handleCopyReference}
                          className="cursor-pointer rounded-lg p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                          aria-label="Copy reference"
                        >
                          {copied ? <Check size={13} className="text-success-text" /> : <Copy size={13} />}
                        </button>
                      </SimpleTooltip>
                    </span>
                  ),
                },
              ],
              [
                {
                  label: "From Account",
                  value: fromAccount ? (
                    <>
                      {fromAccount.name}{" "}
                      <span className="tabular text-muted-foreground">(∗∗∗{fromAccount.number.replace(/\s+/g, "").slice(-4)})</span>
                    </>
                  ) : (
                    "Operating Account"
                  ),
                },
                { label: isCredit ? "Sender" : "Recipient", value: txn.counterparty || txn.description },
                ...(txn.counterpartyAccount ? [{ label: "Recipient Account", value: txn.counterpartyAccount }] : []),
              ],
              [
                ...(txn.category ? [{ label: "Category", value: txn.category }] : []),
                ...(txn.paymentMethod === "loan" ? [] : [{ label: "Narration", value: txn.description }]),
              ],
              [
                { label: "Amount", value: formatMoney(txn.amount, txn.currency, true) },
                { label: "Fee", value: feeAmount > 0 ? formatMoney(feeAmount, "GHS", true) : "GHS 0.00" },
                { label: isCredit ? "Total Credited" : "Total Debited", value: formatMoney(totalDebit, "GHS", true), strong: true },
              ],
            ].map((group, gi) => (
              <dl key={gi} className="flex flex-col gap-2 py-4 first:pt-2 last:pb-0">
                {group.map((row) =>
                  "strong" in row && row.strong ? (
                    <TotalRow key={row.label} label={row.label} value={row.value} definition />
                  ) : (
                    <div key={row.label} className="flex items-baseline justify-between gap-5">
                      <dt className="shrink-0 text-body text-muted-foreground">{row.label}</dt>
                      <dd className="tabular min-w-0 text-right text-body text-foreground">{row.value}</dd>
                    </div>
                  )
                )}
              </dl>
            ))}
          </div>
        </section>

        {/* What to do with the receipt, beneath it: the shared round quick actions */}
        <div className="flex flex-wrap justify-center gap-2">
          <RoundAction icon={Share} label="Share" onClick={() => setShareFormat("text")} />
          <RoundAction icon={FileDown} label="Save as PDF" onClick={() => setShareFormat("pdf")} />
          {!isCredit && repeatTo && <RoundAction icon={RefreshCw} label="Repeat" onClick={handleRepeat} />}
          {renderActions?.(txn)}
        </div>

      <ShareReceiptDialog format={shareFormat} onClose={() => setShareFormat(null)} onShare={shareReceipt} />

      {/* Registers this screen's states in the Dev Mode menu; draws nothing. */}
      <StateSwitcher
        section="13.2"
        states={[...COMMON_STATES, ...extraStates]}
        value={state}
        onChange={setState}
        labels={TRANSACTION_STATE_LABEL}
      />
    </div>
  </div>
);
}

function StateRow({
  state,
  txn,
  repeatTo,
  renderActionRow,
}: {
  state: TransactionState;
  txn: Transaction;
  repeatTo: string | null;
  renderActionRow?: (state: TransactionState, txn: Transaction) => React.ReactNode | undefined;
}) {
  const own = renderActionRow?.(state, txn);
  if (own !== undefined) return own;
  switch (state) {
    case "pending":
      return (
        <ReceiptActionRow
          tone="neutral"
          icon={<Clock size={18} aria-hidden="true" />}
          title="Processing"
          detail={`Expected to settle by ${formatDate(txn.valueDate)}, end of day.`}
        />
      );
    case "failed-single":
      return (
        <ReceiptActionRow
          icon={<AlertCircle size={18} aria-hidden="true" />}
          title="Failed. Nothing was debited."
          detail={txn.failureReason ?? "The receiving bank rejected this payment."}
          action={repeatTo ? { label: "Edit and pay again", href: repeatTo } : undefined}
        />
      );
    case "reversed":
      return (
        <ReceiptActionRow
          tone="neutral"
          icon={<RotateCcw size={18} aria-hidden="true" />}
          title="Reversed"
          detail={`Completed, then reversed with reference ${txn.reversalReference ?? "—"}.`}
        />
      );
    case "disputed":
      return (
        <ReceiptActionRow
          tone="neutral"
          icon={<ShieldQuestion size={18} aria-hidden="true" />}
          title="Disputed"
          detail="We're looking into it and will tell you the outcome."
        />
      );
    case "awaiting-approval":
      return (
        <ReceiptActionRow
          tone="neutral"
          icon={<Clock size={18} aria-hidden="true" />}
          title="Pending Approval"
          detail="Nothing has left the account yet."
        />
      );
    default:
      return null;
  }
}

/**
 * The state of a transaction, as one row above the receipt (designer, 2026-12-06): what happened in a few words, the
 * reason or detail under it, and the one action as an underlined link. Amber when the person has something to do
 * (failed, sent back); quiet when it only informs (processing, waiting for approval, reversed, under dispute). It sits
 * outside the receipt because the receipt is the record. Same look as the business home's Tasks strip.
 */
export function ReceiptActionRow({
  icon,
  title,
  detail,
  action,
  tone = "attention",
}: {
  tone?: "attention" | "neutral";
  icon: React.ReactNode;
  title: string;
  detail?: string;
  action?: { label: string; href: string };
}) {
  return (
    <section
      aria-label={tone === "attention" ? "Needs you" : "Status"}
      className={cn(
        "mx-auto flex w-full max-w-xl items-center gap-3 rounded-xl p-3 sm:p-4",
        tone === "attention" ? "bg-warning/10" : "bg-[var(--tile)]",
      )}
    >
      <span className={cn("shrink-0", tone === "attention" ? "text-warning-text" : "text-muted-foreground")}>{icon}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-body font-medium text-foreground">{title}</span>
        {detail && <span className="text-caption text-muted-foreground">{detail}</span>}
      </div>
      {action && (
        <Link
          href={action.href}
          className="-my-2 flex shrink-0 items-center gap-1 py-2 text-body font-medium text-foreground underline underline-offset-4"
        >
          {action.label}
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
      )}
    </section>
  );
}

