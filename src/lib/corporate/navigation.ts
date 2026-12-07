/**
 * Business banking navigation (section 12.4). Lives with the rest of the business code; `lib/navigation.ts`
 * picks it when the active relationship is a business. Every path is a `/business/*` page, so the sidebar never
 * leads out of the business app. The item set and order are the designer's (2026-12-07). Cards, Insure, Invest,
 * Loans and Rates have no business screen yet, so they open a Work in progress page.
 */

import type { NavItem } from "../navigation";
import type { Actor } from "../roles";
import { canInitiate } from "./roles";
import { canHaveTasks, tasksFor } from "./tasks";

export function businessNav(actor: Actor): NavItem[] {
  const initiates = canInitiate(actor);

  return [
    { key: "overview", label: "Home", path: "/business/overview", icon: "Home", group: "primary" },
    // Tasks — everything waiting on the person, approvals included, right under Home because it is what they act on
    // first (designer, 2026-12-06). A Viewer never has a task, so never sees it.
    ...(canHaveTasks(actor)
      ? [{ key: "tasks", label: "Tasks", path: "/business/tasks", icon: "ClipboardCheck", group: "primary", count: tasksFor(actor).length } as NavItem]
      : []),
    { key: "accounts", label: "Accounts", path: "/business/accounts", icon: "Wallet", group: "primary" },
    // Send & Pay and Bulk Transfer — only for people who start payments. Viewers and authorisers never initiate (BRL-04).
    ...(initiates ? [{ key: "payments", label: "Send & Pay", path: "/business/payments", icon: "Send", group: "primary" } as NavItem] : []),
    { key: "cards", label: "Cards", path: "/business/cards", icon: "CreditCard", group: "primary" },
    ...(initiates ? [{ key: "bulk-transfer", label: "Bulk Transfer", path: "/business/payments/bulk", icon: "Users", group: "business" } as NavItem] : []),
    // Trade Finance — hidden when the actor is not trade-eligible (section 12.4).
    ...(actor.tradeEligible ? [{ key: "trade-finance", label: "Trade Finance", path: "/business/trade", icon: "Ship", group: "business" } as NavItem] : []),
    { key: "insure", label: "Insure", path: "/business/insure", icon: "Shield", group: "products" },
    { key: "invest", label: "Invest", path: "/business/invest", icon: "LineChart", group: "products" },
    { key: "loans", label: "Loans", path: "/business/loans", icon: "Landmark", group: "products" },
    { key: "beneficiaries", label: "Beneficiaries", path: "/business/beneficiaries", icon: "UserCheck", group: "records" },
    { key: "transactions", label: "Transaction History", path: "/business/transactions", icon: "ArrowLeftRight", group: "records" },
    { key: "fx-rates", label: "Rates", path: "/business/fx-rates", icon: "TrendingUp", group: "More Services" },
  ];
}
