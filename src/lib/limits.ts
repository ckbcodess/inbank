"use client";

/**
 * Personal limits (Settings → Limits), grouped by rail with progressive drill-in.
 *
 * Each service carries its own independent daily cumulative limit and, where the
 * bank sets one, a per-transaction cap. Lowering applies immediately; raising
 * asks for a one-time code.
 *
 * Figures reflect the bank's admin table where shown (Bank Transfers, Bills,
 * Airtime, Internet, Cardless, Virtual/Prepaid top-ups, PAPSS). Mobile Money,
 * Wallet to Bank, and Card to Account figures remain placeholders until confirmed
 * on the admin side. Loans, Investments, Bancassurance, and Remittances are
 * bank-set product limits and stay out of Settings → Limits.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { TRANSACTIONS } from "@/lib/mock-data";
import { transactionRail } from "@/lib/transaction-type";
import { sumMoney } from "@/lib/money";

export type LimitGroupId = "bank" | "wallets" | "bills" | "cash" | "outside" | "fx";

export type LimitKind =
  | "gcb-self"
  | "gcb-other"
  | "interbank-gip"
  | "interbank-ach"
  | "proxy-pay"
  | "momo"
  | "wallet-to-bank"
  | "card-to-account"
  | "bill-pay"
  | "merchant-qr"
  | "airtime-self"
  | "airtime-others"
  | "data-self"
  | "data-others"
  | "cardless"
  | "virtual-card"
  | "prepaid-card"
  | "papss"
  | "fx-eur"
  | "fx-gbp"
  | "fx-usd";

export interface LimitDef {
  kind: LimitKind;
  label: string;
  /** What it covers, in a few words. */
  covers: string;
  /** The bank's daily ceiling: the most a customer can set. */
  max: number;
  /** Where every customer starts (daily cumulative). */
  standard: number;
  /** Optional per-transaction cap (null when only a daily limit applies). */
  perTxnStandard: number | null;
  /** Maximum per-transaction cap the customer can set (null when daily only). */
  perTxnMax: number | null;
}

export interface LimitGroupDef {
  id: LimitGroupId;
  title: string;
  covers: string;
  /** Single-service groups skip Level 2 and open Edit directly. */
  directToEdit?: boolean;
  /** Only shown when the customer holds at least one non-GHS account. */
  fxOnly?: boolean;
  services: LimitDef[];
}

export const LIMIT_GROUPS: LimitGroupDef[] = [
  {
    id: "bank",
    title: "Bank Transfers",
    covers: "GCB, local banks, Proxy Pay",
    services: [
      { kind: "gcb-self", label: "Own GCB Accounts", covers: "Send to self", max: 500_000, standard: 500_000, perTxnStandard: null, perTxnMax: null },
      { kind: "gcb-other", label: "Other GCB Accounts", covers: "Send to others", max: 100_000, standard: 50_000, perTxnStandard: 20_000, perTxnMax: 50_000 },
      { kind: "interbank-gip", label: "Other Local Banks — Instant (GIP)", covers: "Instant transfer", max: 50_000, standard: 20_000, perTxnStandard: 10_000, perTxnMax: 20_000 },
      { kind: "interbank-ach", label: "Other Local Banks — ACH", covers: "Next-day clearing", max: 50_000, standard: 20_000, perTxnStandard: 10_000, perTxnMax: 20_000 },
      { kind: "proxy-pay", label: "Proxy Pay", covers: "Phone or Ghana Card alias", max: 50_000, standard: 20_000, perTxnStandard: 10_000, perTxnMax: 20_000 },
    ],
  },
  {
    id: "wallets",
    title: "Mobile Money & Wallets",
    covers: "MoMo, Wallet to Bank, Card to Account",
    services: [
      { kind: "momo", label: "Mobile Money", covers: "MTN, Telecel, AT Money", max: 20_000, standard: 5_000, perTxnStandard: 5_000, perTxnMax: 10_000 },
      { kind: "wallet-to-bank", label: "Wallet to Bank", covers: "Move from wallet into account", max: 50_000, standard: 20_000, perTxnStandard: 10_000, perTxnMax: 20_000 },
      { kind: "card-to-account", label: "Card to Account", covers: "Fund from a linked card", max: 50_000, standard: 20_000, perTxnStandard: 10_000, perTxnMax: 20_000 },
    ],
  },
  {
    id: "bills",
    title: "Bills, Airtime & Merchant Pay",
    covers: "ECG, Scan & Pay, airtime, internet",
    services: [
      { kind: "bill-pay", label: "Bill Payment", covers: "Includes ECG Prepaid, TV & utilities", max: 100_000, standard: 50_000, perTxnStandard: 50_000, perTxnMax: 50_000 },
      { kind: "merchant-qr", label: "Scan & Pay", covers: "Merchant QR payments", max: 50_000, standard: 20_000, perTxnStandard: 20_000, perTxnMax: 20_000 },
      { kind: "airtime-self", label: "Airtime — For Myself", covers: "Your registered numbers", max: 5_000, standard: 1_000, perTxnStandard: 100, perTxnMax: 500 },
      { kind: "airtime-others", label: "Airtime — For Others", covers: "Other mobile numbers", max: 5_000, standard: 1_000, perTxnStandard: 100, perTxnMax: 500 },
      { kind: "data-self", label: "Internet — For Myself", covers: "Data bundles for yourself", max: 5_000, standard: 2_000, perTxnStandard: 100, perTxnMax: 1_000 },
      { kind: "data-others", label: "Internet — For Others", covers: "Data bundles for others", max: 5_000, standard: 2_000, perTxnStandard: 100, perTxnMax: 1_000 },
    ],
  },
  {
    id: "cash",
    title: "Cards & Cashless",
    covers: "Cardless ATM, virtual & prepaid top-ups",
    services: [
      { kind: "cardless", label: "Cardless Withdrawals", covers: "ATM token cash-out", max: 5_000, standard: 1_000, perTxnStandard: 800, perTxnMax: 2_000 },
      { kind: "virtual-card", label: "Virtual Card Top-Up", covers: "Fund or load virtual cards", max: 20_000, standard: 5_000, perTxnStandard: 5_000, perTxnMax: 10_000 },
      { kind: "prepaid-card", label: "Prepaid Card Top-Up", covers: "Load prepaid GCB cards", max: 20_000, standard: 5_000, perTxnStandard: 5_000, perTxnMax: 10_000 },
    ],
  },
  {
    id: "outside",
    title: "Outside Ghana",
    covers: "PAPSS · Pan-African transfers",
    directToEdit: true,
    services: [
      { kind: "papss", label: "PAPSS Transfers", covers: "Pan-African Payment & Settlement System", max: 100_000, standard: 10_000, perTxnStandard: 5_000, perTxnMax: 20_000 },
    ],
  },
  {
    id: "fx",
    title: "Own FX Transfers",
    covers: "Convert foreign currency to GHS",
    fxOnly: true,
    services: [
      { kind: "fx-eur", label: "EUR to GHS", covers: "Send to self", max: 500_000, standard: 500_000, perTxnStandard: null, perTxnMax: null },
      { kind: "fx-gbp", label: "GBP to GHS", covers: "Send to self", max: 500_000, standard: 500_000, perTxnStandard: null, perTxnMax: null },
      { kind: "fx-usd", label: "USD to GHS", covers: "Send to self", max: 500_000, standard: 500_000, perTxnStandard: null, perTxnMax: null },
    ],
  },
];

export const LIMITS: LimitDef[] = LIMIT_GROUPS.flatMap((g) => g.services);

export interface CustomLimit {
  daily?: number;
  perTxn?: number;
}

interface LimitsState {
  /** Customer-set limits, by actor and service, over the standard ones. */
  custom: Record<string, Partial<Record<LimitKind, CustomLimit>>>;
  setLimit: (actorId: string, kind: LimitKind, daily: number, perTxn?: number) => void;
}

export const useLimits = create<LimitsState>()(
  persist(
    (set) => ({
      custom: {},
      setLimit: (actorId, kind, daily, perTxn) =>
        set((s) => ({
          custom: {
            ...s.custom,
            [actorId]: {
              ...s.custom[actorId],
              [kind]: perTxn !== undefined ? { daily, perTxn } : { daily },
            },
          },
        })),
    }),
    { name: "nibs-limits-v2" },
  ),
);

export function limitFor(custom: Partial<Record<LimitKind, CustomLimit>> | undefined, def: LimitDef): number {
  return custom?.[def.kind]?.daily ?? def.standard;
}

export function perTxnLimitFor(custom: Partial<Record<LimitKind, CustomLimit>> | undefined, def: LimitDef): number | null {
  if (def.perTxnStandard === null) return null;
  return custom?.[def.kind]?.perTxn ?? def.perTxnStandard;
}

/* ── What's gone today ─────────────────────────────────────────────────────── */

/** Which ledger rails count against each service limit. */
const RAILS: Partial<Record<LimitKind, string[]>> = {
  "gcb-other": ["other-banks"],
  "interbank-gip": ["other-banks"],
  "interbank-ach": ["other-banks"],
  "proxy-pay": ["other-banks"],
  momo: ["wallet"],
  "airtime-self": ["airtime-data"],
  "airtime-others": ["airtime-data"],
  "data-self": ["airtime-data"],
  "data-others": ["airtime-data"],
  "bill-pay": ["bill"],
  papss: ["outside-ghana"],
};

/** What's been sent today on this service, from the ledger (completed and pending debits, not failed). */
export function usedToday(kind: LimitKind, accountIds: string[], now = new Date()): number {
  const rails = RAILS[kind];
  if (!rails) return 0;
  const today = now.toISOString().slice(0, 10);
  return sumMoney(
    TRANSACTIONS.filter(
      (t) =>
        t.direction === "debit" &&
        t.date.slice(0, 10) === today &&
        accountIds.includes(t.accountId) &&
        !String(t.state).includes("fail") &&
        rails.includes(transactionRail(t)),
    ).map((t) => Math.abs(t.amount)),
  );
}
