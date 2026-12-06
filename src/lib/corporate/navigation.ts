/**
 * Business banking navigation (section 12.4). Lives with the rest of the business code; `lib/navigation.ts`
 * picks it when the active relationship is a business. Every path is a `/business/*` page, so the sidebar never
 * leads out of the business app. Screens business does not have yet (cards, beneficiaries, reports, settings,
 * FX rates) are not listed until they are built.
 */

import type { NavItem } from "../navigation";
import type { Actor } from "../roles";
import { canInitiate, canManageUsers } from "./roles";
import { canHaveTasks, tasksFor } from "./tasks";

export function businessNav(actor: Actor): NavItem[] {
  const items: NavItem[] = [
    { key: "overview", label: "Home", path: "/business/overview", icon: "Home", group: "primary" },
    // Tasks — everything waiting on the person, approvals included, right under Home because it is what they act on
    // first (designer, 2026-12-06). A Viewer never has a task, so never sees it.
    ...(canHaveTasks(actor)
      ? [{ key: "tasks", label: "Tasks", path: "/business/tasks", icon: "ClipboardCheck", group: "primary", count: tasksFor(actor).length } as NavItem]
      : []),
    { key: "accounts", label: "Accounts", path: "/business/accounts", icon: "Wallet", group: "primary" },
    // Send & Pay — only for people who start payments. Viewers, reviewers and authorisers never initiate (BRL-04).
    ...(canInitiate(actor)
      ? [{ key: "payments", label: "Send & Pay", path: "/business/payments", icon: "Send", group: "move" } as NavItem]
      : []),
    { key: "transactions", label: "Transactions", path: "/business/transactions", icon: "ArrowLeftRight", group: "move" },
  ];

  // Trade — hidden when the actor is not trade-eligible (section 12.4).
  if (actor.tradeEligible) {
    items.push({ key: "trade", label: "Trade", path: "/business/trade", icon: "Ship", group: "move" });
  }

  // Administration — option C, for its administrator only; the read-only Company page replaces it (2026-12-06).
  if (canManageUsers(actor)) {
    items.push({ key: "administration", label: "Administration", path: "/business/administration", icon: "Users", group: "control" });
  }

  return items;
}
