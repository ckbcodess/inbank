"use client";

/**
 * Business transaction receipt. The receipt body is shared with personal banking; what is business's is where
 * it links (everything stays under /business), what "repeat" means (the beneficiary payment), where a payment is on
 * its approval path (which step it waits on), and the two failures only a company has: a record that failed inside a bulk batch, and a trade
 * request returned by bank operations. Every state is one row above the receipt, never a block inside it
 * (designer, 2026-12-06): amber when there is something to do, quiet when it only informs.
 */

import { use, useEffect } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Clock, Undo2 } from "@/components/ui/icons";
import { ReceiptActionRow, TransactionReceipt } from "@/components/transactions/TransactionReceipt";
import { approvalStatusLabel, currentStep, findApprovalByReference, transactionHref, TRADE_VERSIONS } from "@/lib/corporate/approvals";
import { businessRepeatHref } from "@/lib/corporate/repeat-payment";
import { businessTransactions, inHistory } from "@/lib/corporate/accounts";
import type { Transaction } from "@/lib/mock-data";
import type { TransactionState } from "@/lib/states";

const BUSINESS_STATES: readonly TransactionState[] = ["returned", "failed-bulk", "failed-trade"] as const;

/** One row above the receipt: what happened, why, and the one thing to do about it. */
function renderBusinessActionRow(state: TransactionState, txn: Transaction) {
  const repeat = businessRepeatHref(txn);
  const icon = <AlertCircle size={18} aria-hidden="true" />;

  if (state === "awaiting-approval") {
    const approval = findApprovalByReference(txn.reference);
    const step = approval ? currentStep(approval) : undefined;
    if (!approval || !step) return undefined;
    return (
      <ReceiptActionRow
        tone="neutral"
        icon={<Clock size={18} aria-hidden="true" />}
        title="Pending Approval"
        detail="Nothing has left the account yet."
      />
    );
  }

  if (state === "returned") {
    const approval = findApprovalByReference(txn.reference);
    const returned = approval ? [...approval.trail].reverse().find((e) => e.action === "returned") : undefined;
    const comment = returned?.comment ?? txn.failureReason;
    return (
      <ReceiptActionRow
        icon={<Undo2 size={18} aria-hidden="true" />}
        title={returned ? `Returned by ${returned.by}` : "Returned"}
        detail={comment ? `“${comment}”` : undefined}
        action={repeat ? { label: "Edit and resubmit", href: repeat } : undefined}
      />
    );
  }

  if (state === "failed-single" || state === "failed-bulk") {
    return (
      <ReceiptActionRow
        icon={icon}
        title="Failed. Nothing was debited."
        detail={txn.failureReason}
        action={repeat ? { label: "Edit and pay again", href: repeat } : undefined}
      />
    );
  }

  if (state === "failed-trade") {
    return (
      <ReceiptActionRow
        icon={icon}
        title="Returned by bank operations"
        detail={txn.failureReason}
        action={{ label: `Resubmit as v${TRADE_VERSIONS.length + 1}`, href: `/business/trade/${txn.tradeId ?? "trade-0417"}` }}
      />
    );
  }

  return undefined;
}

export default function BusinessTransactionDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  // However the person got here (a link, "View Request" after submitting), a payment still waiting on an Authoriser opens its approval page.
  const waiting = businessTransactions().find((t) => t.id === id && (t.state === "awaiting-approval" || !inHistory(t)));
  const href = waiting ? transactionHref(waiting, "transactions") : undefined;
  const toApproval = href && !href.startsWith("/business/transactions/") ? href : undefined;
  useEffect(() => {
    if (toApproval) router.replace(toApproval);
  }, [toApproval, router]);
  if (toApproval) return null;
  // Money that went out is a payment, as on its approval page; money that came in keeps the plain title.
  const outgoing = businessTransactions().find((t) => t.id === id)?.direction !== "credit";
  return (
    <TransactionReceipt
      id={id}
      layout="review"
      title={outgoing ? "Payment" : undefined}
      list={{ href: "/business/transactions", label: "Transactions" }}
      success={{ href: "/business/payments", label: "Send & Pay" }}
      repeatHref={businessRepeatHref}
      extraStates={BUSINESS_STATES}
      renderActionRow={renderBusinessActionRow}
      statusLabel={(t) => (t.state === "awaiting-approval" ? approvalStatusLabel(t.reference) : undefined)}
    />
  );
}
