/**
 * Business banking navigation (section 12.4). Lives with the rest of the business code; `lib/navigation.ts`
 * picks it when the active relationship is a business. Every path is a `/business/*` page, so the sidebar never
 * leads out of the business app. The order is the designer's (2026-12-07). Only MVP 1 services are listed
 * (team kick-off, 2026-12-08): Cards, Insure, Loans and Rates are left out, and Invest comes back as Term Deposits only, though their routes remain.
 * Trade Finance is back on the dashboard-v6 branch, behind TRADE_FINANCE_OPEN. Beneficiaries stays because Single Transfer pays one.
 */

import type { NavItem } from "../navigation";
import { TRADE_FINANCE_OPEN } from "../launch";
import type { Actor } from "../roles";
import { canInitiate } from "./roles";
import { canHaveTasks, needsYouCount } from "./tasks";

function soleProprietorNav(actor: Actor): NavItem[] {
  return [
    { key: "overview", label: "Home", path: "/business/overview", icon: "Home", group: "primary" },
    ...(canHaveTasks(actor)
      ? [{ key: "tasks", label: "Tasks", path: "/business/tasks", icon: "ClipboardCheck", group: "primary", count: needsYouCount(actor) } as NavItem]
      : []),
    { key: "accounts", label: "Accounts", path: "/business/accounts", icon: "Wallet", group: "primary" },
    { key: "payments", label: "Send & Pay", path: "/business/payments", icon: "Send", group: "primary" },
    { key: "bulk-transfer", label: "Bulk Upload", path: "/business/payments/bulk", icon: "Users", group: "primary" },
    ...(TRADE_FINANCE_OPEN && actor.tradeEligible
      ? [{ key: "trade-finance", label: "Trade Payments", path: "/business/trade", icon: "Ship", group: "primary" } as NavItem]
      : []),
    { key: "cards", label: "Cards", path: "/business/cards", icon: "CreditCard", group: "products" },
    { key: "insure", label: "Insure", path: "/business/insure", icon: "Shield", group: "products" },
    { key: "invest", label: "Invest", path: "/business/invest", icon: "LineChart", group: "products" },
    { key: "loans", label: "Loans", path: "/business/loans", icon: "Landmark", group: "products" },
    { key: "beneficiaries", label: "Beneficiaries", path: "/business/beneficiaries", icon: "UserCheck", group: "records" },
    { key: "transactions", label: "Transaction History", path: "/business/transactions", icon: "ArrowLeftRight", group: "records" },
    { key: "lifestyle", label: "Lifestyle", path: "/business/lifestyle", icon: "Sparkles", group: "More Services" },
    { key: "fx-rates", label: "Rates", path: "/business/fx-rates", icon: "TrendingUp", group: "More Services" },
    { key: "eaglesave", label: "EagleSave", path: "/business/eaglesave", icon: "PiggyBank", group: "More Services" },
  ];
}

export function businessNav(actor: Actor): NavItem[] {
  if (actor.role === "SOLE_PROPRIETOR") return soleProprietorNav(actor);
  const initiates = canInitiate(actor);

  return [
    { key: "overview", label: "Home", path: "/business/overview", icon: "Home", group: "primary" },
    // Tasks — everything waiting on the person, approvals included, right under Home because it is what they act on
    // first (designer, 2026-12-06). A Viewer never has a task, so never sees it.
    ...(canHaveTasks(actor)
      ? [{ key: "tasks", label: "Tasks", path: "/business/tasks", icon: "ClipboardCheck", group: "primary", count: needsYouCount(actor) } as NavItem]
      : []),
    { key: "accounts", label: "Accounts", path: "/business/accounts", icon: "Wallet", group: "primary" },
    // Send & Pay and Bulk Transfer — only for people who start payments. Viewers and authorisers never initiate (BRL-04).
    ...(initiates ? [{ key: "payments", label: "Send & Pay", path: "/business/payments", icon: "Send", group: "primary" } as NavItem] : []),
    ...(initiates ? [{ key: "bulk-transfer", label: "Bulk Upload", path: "/business/payments/bulk", icon: "Users", group: "business" } as NavItem] : []),
    // Trade Finance — only for trade-eligible businesses (section 12.4); the routes and tasks follow TRADE_FINANCE_OPEN.
    ...(TRADE_FINANCE_OPEN && actor.tradeEligible
      ? [{ key: "trade-finance", label: "Trade Payments", path: "/business/trade", icon: "Ship", group: "business" } as NavItem]
      : []),
    // Invest: Term Deposits only (designer, 2026-12-10). Opening one goes for approval like a payment.
    { key: "invest", label: "Invest", path: "/business/invest", icon: "LineChart", group: "business" },
    { key: "beneficiaries", label: "Beneficiaries", path: "/business/beneficiaries", icon: "UserCheck", group: "records" },
    // Requests (limits, people, roles, accounts) have no tab of their own: they are raised and tracked in Tasks (designer, 2026-12-18).
    { key: "transactions", label: "Transaction History", path: "/business/transactions", icon: "ArrowLeftRight", group: "records" },
  ];
}
