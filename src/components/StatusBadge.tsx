/**
 * Status rendering for transaction / trade / approval states.
 *
 * Section 13.5 requires "Returned for Clarification" to read as visually
 * distinct from "Rejected" — the former is warning-toned and recoverable, the
 * latter is destructive and terminal. That distinction is encoded here so it
 * cannot drift between screens.
 */

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { TransactionState } from "@/lib/states";

type Variant = "default" | "secondary" | "destructive" | "success" | "warning" | "outline";

/**
 * One name per state, everywhere (designer, 2026-12-06): Pending Review, Pending Approval, Processing, Completed,
 * Returned, Failed, Reversed, Disputed. "Pending" alone is never used, so it can't be mistaken for an approval step.
 * A business payment waiting at the review step reads Pending Review; the app passes that in as `label`, since only
 * it knows the step.
 */
const TRANSACTION_STATUS: Record<TransactionState, { label: string; variant: Variant }> = {
  pending: { label: "Processing", variant: "warning" },
  completed: { label: "Completed", variant: "success" },
  "failed-single": { label: "Failed", variant: "destructive" },
  "failed-bulk": { label: "Failed", variant: "destructive" },
  "failed-trade": { label: "Returned", variant: "warning" },
  reversed: { label: "Reversed", variant: "secondary" },
  disputed: { label: "Disputed", variant: "warning" },
  "awaiting-approval": { label: "Pending Approval", variant: "outline" },
  returned: { label: "Returned", variant: "warning" },
};

/** The plain word for a state ("Completed"), for text that isn't a badge. */
export function transactionStatusLabel(state: TransactionState): string {
  return TRANSACTION_STATUS[state].label;
}

export function TransactionStatusBadge({ state, label }: { state: TransactionState; label?: string }) {
  const status = TRANSACTION_STATUS[state];
  return <Badge variant={status.variant}>{label ?? status.label}</Badge>;
}

const STATUS_TEXT_CLASS: Record<Variant, string> = {
  default: "text-foreground",
  secondary: "text-muted-foreground",
  outline: "text-muted-foreground",
  success: "text-success-text",
  warning: "text-warning-text",
  destructive: "text-destructive-text",
};

/** The same status as plain coloured text, for a dense list where a pill would crowd the amount beside it. */
export function TransactionStatusText({ state, className }: { state: TransactionState; className?: string }) {
  const { label, variant } = TRANSACTION_STATUS[state];
  return <span className={cn("text-caption", STATUS_TEXT_CLASS[variant], className)}>{label}</span>;
}

/** Generic status pill for trade/approval lifecycle labels. */
export function StatusBadge({ label, variant = "secondary" }: { label: string; variant?: Variant }) {
  return <Badge variant={variant}>{label}</Badge>;
}
