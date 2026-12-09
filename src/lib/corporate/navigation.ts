/**
 * Business banking navigation (section 12.4). Lives with the rest of the business code; `lib/navigation.ts`
 * picks it when the active relationship is a business. Every path is a `/business/*` page, so the sidebar never
 * leads out of the business app. The order is the designer's (2026-12-07). Only MVP 1 services are listed
 * (team kick-off, 2026-12-08): Cards, Trade Finance, Insure, Invest, Loans and Rates are left out, though their
 * routes remain. Beneficiaries stays because Single Transfer pays one.
 */

import type { NavItem } from "../navigation";
import type { Actor } from "../roles";
import { canInitiate } from "./roles";
import { canHaveTasks, needsYou, tasksFor } from "./tasks";

export function businessNav(actor: Actor): NavItem[] {
  const initiates = canInitiate(actor);

  return [
    { key: "overview", label: "Home", path: "/business/overview", icon: "Home", group: "primary" },
    // Tasks — everything waiting on the person, approvals included, right under Home because it is what they act on
    // first (designer, 2026-12-06). A Viewer never has a task, so never sees it.
    ...(canHaveTasks(actor)
      ? [{ key: "tasks", label: "Tasks", path: "/business/tasks", icon: "ClipboardCheck", group: "primary", count: tasksFor(actor).filter(needsYou).length } as NavItem]
      : []),
    { key: "accounts", label: "Accounts", path: "/business/accounts", icon: "Wallet", group: "primary" },
    // Send & Pay and Bulk Transfer — only for people who start payments. Viewers and authorisers never initiate (BRL-04).
    ...(initiates ? [{ key: "payments", label: "Send & Pay", path: "/business/payments", icon: "Send", group: "primary" } as NavItem] : []),
    ...(initiates ? [{ key: "bulk-transfer", label: "Bulk Transfer", path: "/business/payments/bulk", icon: "Users", group: "business" } as NavItem] : []),
    { key: "beneficiaries", label: "Beneficiaries", path: "/business/beneficiaries", icon: "UserCheck", group: "records" },
    { key: "transactions", label: "Transaction History", path: "/business/transactions", icon: "ArrowLeftRight", group: "records" },
  ];
}
