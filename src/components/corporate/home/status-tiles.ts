import { CheckCircle2, ClipboardList, Clock, Undo2, XCircle } from "@/components/ui/icons";
import type { RequestStatus } from "@/lib/corporate/tasks";

/**
 * The four status cards (designer, 2026-12-09), the same on the home and on Tasks: Total, Approved, Pending and
 * Rejected, each with its icon and colour. Approved is green, Pending orange, Returned amber, Rejected red, Total blue.
 */
export type StatusKey = "all" | RequestStatus;

export const STATUS_TILES: readonly {
  key: StatusKey;
  label: string;
  icon: typeof ClipboardList;
  badgeClass: string;
  activeColor: string;
}[] = [
  { key: "all", label: "Total Requests", icon: ClipboardList, badgeClass: "bg-[var(--task-payment)] text-white", activeColor: "var(--task-payment)" },
  { key: "approved", label: "Approved", icon: CheckCircle2, badgeClass: "bg-success text-white", activeColor: "var(--success)" },
  { key: "pending", label: "Pending", icon: Clock, badgeClass: "bg-warning text-primary-foreground", activeColor: "var(--warning)" },
  { key: "returned", label: "Returned", icon: Undo2, badgeClass: "bg-[var(--task-returned)] text-primary-foreground", activeColor: "var(--task-returned)" },
  { key: "rejected", label: "Rejected", icon: XCircle, badgeClass: "bg-[var(--task-failed)] text-white", activeColor: "var(--task-failed)" },
];
