/**
 * Dev Mode data for business banking: the business users (by role) and the role flows. The Dev Mode side panel
 * (`components/dev/DevModePanel.tsx`) draws these whenever a business is logged in, in place of the personal demo
 * customers, so switching never drops you into the personal app. Each user's line reads the control table
 * (`lib/corporate/controls.ts`), so it shows the same role, limit and accounts the screens enforce. A flow signs in
 * as the role it needs first, then opens the screen.
 */

import { COMPANY_USERS, limitOf, roleHasLimit } from "@/lib/corporate/controls";
import { ACTORS, formatMoney } from "@/lib/mock-data";

/** The business demo users, in the order a payment travels. */
export const BUSINESS_DEV_USERS = ["u-dual", "u-approver", "u-superadmin", "u-viewer", "u-corpadmin", "u-sole"] as const;

export const BUSINESS_DEV_FLOWS: { label: string; hint: string; actorId: string; href: string }[] = [
  { label: "Send a payment", hint: "Initiator · within their limit", actorId: "u-dual", href: "/business/payments/supplier" },
  { label: "Pay in bulk", hint: "Initiator · upload or enter, fix lines, submit", actorId: "u-dual", href: "/business/payments/bulk" },
  { label: "A released batch", hint: "Initiator · each payment's own status, one failed", actorId: "u-dual", href: "/business/payments/bulk/batch-0090" },
  { label: "A payment waiting for approval", hint: "Initiator · the approval path on the receipt", actorId: "u-dual", href: "/business/transactions/txn-apr-001" },
  { label: "A returned payment", hint: "Initiator · the comment, Edit and resubmit", actorId: "u-dual", href: "/business/transactions/txn-ret-001" },
  { label: "Returned by the Authoriser", hint: "Initiator · the comment on the receipt", actorId: "u-dual", href: "/business/transactions/txn-apr-014" },
  { label: "A completed payment", hint: "Initiator · the approval path on the receipt", actorId: "u-dual", href: "/business/transactions/txn-apr-015" },
  { label: "A payment processing", hint: "Initiator · authorised, still settling", actorId: "u-dual", href: "/business/transactions/txn-apr-016" },
  { label: "Authorise a payment", hint: "Authoriser · with a one-time code", actorId: "u-approver", href: "/business/tasks/payment/apr-001" },
  { label: "An urgent payment", hint: "Authoriser · first in the queue", actorId: "u-approver", href: "/business/tasks/payment/apr-008" },
  { label: "The Super Admin's payment", hint: "Authoriser · the only one who can", actorId: "u-approver", href: "/business/tasks/payment/apr-010" },
  { label: "Above the authoriser's limit", hint: "Authoriser · can't authorise, says why", actorId: "u-approver", href: "/business/tasks/payment/apr-005" },
  { label: "Not enough in the account", hint: "Authoriser · Payroll Account is short", actorId: "u-approver", href: "/business/tasks/payment/apr-011" },
  { label: "A resubmitted payment", hint: "Authoriser · returned once, corrected and resubmitted", actorId: "u-approver", href: "/business/tasks/payment/apr-013" },
  { label: "Pay and release in one step", hint: "Super Admin · initiates and authorises with one code", actorId: "u-superadmin", href: "/business/payments/supplier" },
  { label: "Authorise others' payments", hint: "Super Admin · the approval queue", actorId: "u-superadmin", href: "/business/tasks" },
  { label: "All tasks", hint: "Super Admin · approvals and failed payments in one list", actorId: "u-superadmin", href: "/business/tasks?kind=all" },
  { label: "His own payment returned", hint: "Super Admin · a Returned task of his own", actorId: "u-superadmin", href: "/business/tasks?kind=returned" },
  { label: "Returned and failed", hint: "Initiator · tasks without approvals", actorId: "u-dual", href: "/business/tasks" },
  { label: "Read-only home", hint: "Viewer · cedi accounts only, no payments", actorId: "u-viewer", href: "/business/overview" },
  { label: "Approve a user change", hint: "Authoriser · the second person", actorId: "u-approver", href: "/business/tasks/user-change/uc-001" },
  { label: "Reactivate a user", hint: "Authoriser · bring back a suspended Initiator", actorId: "u-approver", href: "/business/tasks/user-change/uc-002" },
  { label: "Widen someone's access", hint: "Authoriser · the Viewer gets the dollar account", actorId: "u-approver", href: "/business/tasks/user-change/uc-003" },
  { label: "Users and changes waiting", hint: "Admin", actorId: "u-corpadmin", href: "/business/administration" },
  { label: "Add a user", hint: "Admin · signatory or someone else", actorId: "u-corpadmin", href: "/business/administration/new" },
  { label: "Change someone's access", hint: "Admin · narrowing applies now, widening waits", actorId: "u-corpadmin", href: "/business/administration/cu-ransford" },
];

export function businessDevUserLine(actorId: string): { title: string; subtitle: string } {
  const actor = ACTORS.find((a) => a.id === actorId);
  const user = COMPANY_USERS.find((u) => u.actorId === actorId);
  if (!actor) return { title: actorId, subtitle: "" };
  if (!user) return { title: `${actor.name} · Sole Proprietor`, subtitle: "Pays directly after the code, no approvals" };
  const limit = roleHasLimit(user.role) ? `up to ${formatMoney(limitOf(user), "GHS", true)}` : "no payment limit";
  const accounts = user.accountIds.length === 1 ? "1 account" : `${user.accountIds.length} accounts`;
  return { title: `${actor.name} · ${user.role}`, subtitle: `${limit} · ${accounts}` };
}

/** The Dev Mode badge for a business user: their role, so the header says who you are testing as. */
export function businessDevBadge(actorId: string | undefined): string {
  if (!actorId) return "Business";
  const user = COMPANY_USERS.find((u) => u.actorId === actorId);
  return user?.role ?? (actorId === "u-sole" ? "Sole Proprietor" : "Business");
}
