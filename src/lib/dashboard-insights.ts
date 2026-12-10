/**
 * Dashboard insights derived from the real ledger.
 *
 * A money screen that invents numbers is dishonest, so both the spend breakdown
 * and the balance trend are computed straight from `TRANSACTIONS` /
 * `ACCOUNTS` — never hardcoded demo data. Colours come from the categorical
 * identity scale (`--cat-1..5`, `--cat-other`) in globals.css.
 */

import { frequencyLabel, orderTitle } from "@/lib/standing-display";
import { roundMoney, sumMoney } from "./money";
import {
  accountsForProfile,
  transactionsForProfile,
  cardsForProfile,
  STANDING_INSTRUCTIONS,
  type Account,
  type InstructionFrequency,
  type Transaction,
} from "./mock-data";
import type { ProfileKind } from "./roles";

export interface Slice {
  label: string;
  amount: number;
  /** Share of the whole, 0–1. */
  share: number;
  /** A `--cat-*` CSS variable reference, ready for `background`. */
  color: string;
}

const CAT_COLORS = [
  "var(--spend-1)",
  "var(--spend-2)",
  "var(--spend-3)",
  "var(--spend-4)",
  "var(--spend-5)",
] as const;
const OTHER_COLOR = "var(--spend-other)";

/** Rank amounts, cap at five named slices, fold the rest into "Other". */
function toSlices(entries: { label: string; amount: number }[]): {
  total: number;
  slices: Slice[];
} {
  const ranked = entries
    .filter((e) => e.amount > 0)
    .sort((a, b) => b.amount - a.amount);
  const total = sumMoney(ranked.map((r) => r.amount));
  if (total <= 0) return { total: 0, slices: [] };

  // A real "Other" category always folds into the "Other" slice, so two slices never share that name (and its key)
  const nonOther = ranked.filter((r) => r.label !== "Other");
  const named = nonOther.slice(0, 5);
  const rest = [...nonOther.slice(5), ...ranked.filter((r) => r.label === "Other")];
  const slices: Slice[] = named.map((r, i) => ({
    label: r.label,
    amount: r.amount,
    share: r.amount / total,
    color: CAT_COLORS[i],
  }));
  if (rest.length > 0) {
    const otherAmount = sumMoney(rest.map((r) => r.amount));
    slices.push({
      label: "Other",
      amount: otherAmount,
      share: otherAmount / total,
      color: OTHER_COLOR,
    });
  }
  return { total, slices };
}

export interface SpendBreakdown {
  total: number;
  slices: Slice[];
  count: number;
}

/** Latest ledger date for a profile — the anchor for trailing windows. */
function latestLedgerDate(txns: Transaction[]): string | null {
  return txns.reduce<string | null>((max, t) => (max === null || t.date > max ? t.date : max), null);
}

/** ISO date `days` before `iso` (exclusive lower bound of a trailing window). */
function daysBefore(iso: string, days: number): string {
  return new Date(new Date(iso).getTime() - days * DAY_MS).toISOString().slice(0, 10);
}

/**
 * Categorised debits that didn't fail, optionally within a trailing window and
 * on one account. The window stays anchored on the profile's latest entry so
 * every account shares the same calendar.
 */
function spendingDebits(kind: ProfileKind, days?: number, accountId?: string, ledger?: Transaction[]): Transaction[] {
  const all = ledger ?? transactionsForProfile(kind);
  const latest = latestLedgerDate(all);
  const from = days && latest ? daysBefore(latest, days) : null;
  return all.filter(
    (t) =>
      (accountId === undefined || t.accountId === accountId) &&
      t.direction === "debit" &&
      typeof t.state === "string" &&
      !t.state.startsWith("failed") &&
      Boolean(t.category) &&
      (from === null || t.date > from),
  );
}

/**
 * Spend by category, from debits that carry a category and didn't fail.
 * With `days`, only the trailing window ending on the latest ledger entry.
 */
export function spendBreakdownForProfile(
  kind: ProfileKind = "RETAIL",
  days?: number,
  accountId?: string,
  ledger?: Transaction[],
): SpendBreakdown {
  const debits = spendingDebits(kind, days, accountId, ledger);
  const byCategory = new Map<string, number>();
  for (const t of debits) {
    const label = t.category as string;
    byCategory.set(
      label,
      sumMoney([byCategory.get(label) ?? 0, Math.abs(t.amount)]),
    );
  }
  const { total, slices } = toSlices(
    [...byCategory.entries()].map(([label, amount]) => ({ label, amount })),
  );
  return { total, slices, count: debits.length };
}

export const SPEND_RANGES = ["1w", "1m", "3m", "6m", "1y"] as const;
export type SpendRange = (typeof SPEND_RANGES)[number];

const SPEND_RANGE_DAYS: Record<SpendRange, number> = {
  "1w": 7,
  "1m": 30,
  "3m": 91,
  "6m": 182,
  "1y": 365,
};

/**
 * One real breakdown per range, for the dashboard's range pills.
 *
 * Every range shares the same named categories, in the same order and colour —
 * taken from the longest range — so switching pills resizes segments instead
 * of reshuffling them. Anything outside that set folds into "Other" (always
 * last). Slices can be zero in a short range; the chart collapses them.
 */
export function spendByRangeForProfile(
  kind: ProfileKind = "RETAIL",
  accountId?: string,
  /** The rows to read, where the profile's whole ledger would mix companies. */
  ledger?: Transaction[],
): Record<SpendRange, SpendBreakdown> {
  // Windows are nested, so every shorter range's categories fit this set.
  const widest = spendBreakdownForProfile(kind, SPEND_RANGE_DAYS["1y"], accountId, ledger);
  const labels = widest.slices.map((s) => s.label);
  const named = labels.filter((l) => l !== "Other");

  return Object.fromEntries(
    SPEND_RANGES.map((r) => {
      const b = spendBreakdownForProfile(kind, SPEND_RANGE_DAYS[r], accountId, ledger);
      // Re-bucket this range's categories onto the shared named set.
      const byLabel = new Map<string, number>();
      for (const t of spendingDebits(kind, SPEND_RANGE_DAYS[r], accountId, ledger)) {
        const label = named.includes(t.category as string) ? (t.category as string) : "Other";
        byLabel.set(label, sumMoney([byLabel.get(label) ?? 0, Math.abs(t.amount)]));
      }
      const slices: Slice[] = labels.map((label, i) => {
        const amount = byLabel.get(label) ?? 0;
        return {
          label,
          amount,
          share: b.total > 0 ? amount / b.total : 0,
          color: label === "Other" ? OTHER_COLOR : CAT_COLORS[i],
        };
      });
      return [r, { total: b.total, count: b.count, slices }];
    }),
  ) as Record<SpendRange, SpendBreakdown>;
}

/** Account balances as allocation slices — for a net-worth style bar. */
export function accountAllocation(accounts: Account[]): {
  total: number;
  slices: Slice[];
} {
  return toSlices(
    accounts.map((a) => ({
      label: a.name.replace("Personal ", "").replace(" Account", ""),
      amount: a.balance ?? 0,
    })),
  );
}

export interface BalancePoint {
  date: string;
  value: number;
}

export interface BalanceTrend {
  points: BalancePoint[];
  current: number;
  delta: number;
  deltaPct: number;
  spanDays: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Reconstruct a real end-of-day balance series by walking the settled ledger.
 * The current total is known; every completed transaction is a known signed
 * movement, so working forward from an implied opening balance reproduces the
 * true balance on each day money moved.
 */
export function balanceTrendForProfile(
  kind: ProfileKind = "RETAIL",
): BalanceTrend {
  const current = sumMoney(accountsForProfile(kind).map((a) => a.balance ?? 0));
  const completed = transactionsForProfile(kind)
    .filter((t) => t.state === "completed")
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date));

  const effect = (t: Transaction) =>
    t.direction === "credit" ? Math.abs(t.amount) : -Math.abs(t.amount);

  const totalEffect = sumMoney(completed.map(effect));
  let running = roundMoney(current - totalEffect);

  const byDate = new Map<string, number>();
  for (const t of completed) {
    running = roundMoney(running + effect(t));
    byDate.set(t.date, running);
  }

  const points: BalancePoint[] = [...byDate.entries()]
    .map(([date, value]) => ({ date, value }))
    .sort((a, b) => a.date.localeCompare(b.date));

  if (points.length < 2) {
    return { points, current, delta: 0, deltaPct: 0, spanDays: 0 };
  }
  const first = points[0].value;
  const last = points[points.length - 1].value;
  const delta = roundMoney(last - first);
  const deltaPct = first !== 0 ? delta / Math.abs(first) : 0;
  const spanDays = Math.max(
    1,
    Math.round(
      (new Date(points[points.length - 1].date).getTime() -
        new Date(points[0].date).getTime()) /
        DAY_MS,
    ),
  );
  return { points, current, delta, deltaPct, spanDays };
}

/* ── Cash flow ───────────────────────────────────────────────────────────── */

export interface CashFlow {
  moneyIn: number;
  moneyOut: number;
  /** Window length in days. */
  days: number;
}

/**
 * Settled money in vs money out over a trailing window, anchored on the most
 * recent ledger entry so the figure always reflects real movement.
 */
export function cashFlowForProfile(
  kind: ProfileKind = "RETAIL",
  days = 30,
): CashFlow {
  return cashFlowFor(transactionsForProfile(kind), undefined, days);
}

/**
 * Cash flow over any ledger, optionally for one account. The window is anchored
 * on the whole ledger's latest entry, so every account shares the same dates.
 */
export function cashFlowFor(txns: Transaction[], accountId?: string, days = 30): CashFlow {
  const settled = txns.filter((t) => t.state === "completed");
  const latest = latestLedgerDate(settled);
  if (latest === null) return { moneyIn: 0, moneyOut: 0, days };
  const from = daysBefore(latest, days);
  const inWindow = settled.filter(
    (t) => t.date > from && (accountId === undefined || t.accountId === accountId),
  );
  return {
    moneyIn: sumMoney(inWindow.filter((t) => t.direction === "credit").map((t) => Math.abs(t.amount))),
    moneyOut: sumMoney(inWindow.filter((t) => t.direction === "debit").map((t) => Math.abs(t.amount))),
    days,
  };
}

/* ── Coming up ───────────────────────────────────────────────────────────── */

export interface UpcomingPayment {
  id: string;
  payee: string;
  amount: number;
  currency: string;
  frequency: InstructionFrequency;
  /** "Monthly", "Every 10 days"...: how the frequency reads. */
  frequencyLabel: string;
  /** ISO date of the next run on or after today. */
  date: string;
  /** What it is for (utility bill, rent, anything else). */
  purpose: "utility" | "rent" | "other";
}

const MONTHS_PER: Partial<Record<InstructionFrequency, number>> = { Monthly: 1, Quarterly: 3, "Half Yearly": 6, Yearly: 12 };
const DAYS_PER: Partial<Record<InstructionFrequency, number>> = { Daily: 1, Weekly: 7 };

/** Roll a schedule forward from its stored run date to the first run on/after `today`. */
function nextRunOnOrAfter(iso: string, frequency: InstructionFrequency, today: string, intervalDays = 1): string {
  if (frequency === "Once") return iso; // a one-off never rolls forward
  const d = new Date(`${iso}T00:00:00Z`);
  const months = MONTHS_PER[frequency];
  const days = frequency === "Custom" ? Math.max(1, intervalDays) : (DAYS_PER[frequency] ?? 0);
  // Bounded so a malformed date can never spin forever.
  for (let i = 0; i < 2000 && d.toISOString().slice(0, 10) < today; i++) {
    if (months) d.setUTCMonth(d.getUTCMonth() + months);
    else d.setUTCDate(d.getUTCDate() + days);
  }
  return d.toISOString().slice(0, 10);
}

/**
 * Everything active scheduled payments will take from `accountId` in the next
 * `days` days — every run, so a weekly order counts four or five times.
 */
export function scheduledOutflow(accountId: string, today: string, days = 30): number {
  const end = new Date(new Date(`${today}T00:00:00Z`).getTime() + days * DAY_MS).toISOString().slice(0, 10);
  const amounts: number[] = [];
  for (const s of STANDING_INSTRUCTIONS) {
    if (s.accountId !== accountId || s.status !== "Active") continue;
    let run = nextRunOnOrAfter(s.nextRun, s.frequency, today, s.intervalDays);
    if (s.frequency === "Once" && run < today) continue;
    for (let i = 0; i < 400 && run < end; i++) {
      amounts.push(s.amount);
      // The day after this run, rolled forward to the next one.
      const after = new Date(new Date(`${run}T00:00:00Z`).getTime() + DAY_MS).toISOString().slice(0, 10);
      if (s.frequency === "Once") break;
      run = nextRunOnOrAfter(run, s.frequency, after, s.intervalDays);
    }
  }
  return sumMoney(amounts);
}

/** Active scheduled payments leaving `accountId`, soonest first. */
export function upcomingPayments(accountId: string, today: string, limit = 3): UpcomingPayment[] {
  return STANDING_INSTRUCTIONS.filter((s) => s.accountId === accountId && s.status === "Active")
    .map((s) => ({
      id: s.id,
      payee: orderTitle(s),
      amount: s.amount,
      currency: s.currency,
      frequency: s.frequency,
      frequencyLabel: frequencyLabel(s),
      date: nextRunOnOrAfter(s.nextRun, s.frequency, today, s.intervalDays),
      purpose: s.purpose ?? "other",
    }))
    .filter((p) => p.frequency !== "Once" || p.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, limit);
}

/* ── Needs attention ─────────────────────────────────────────────────────── */

export type AttentionTone = "destructive" | "warning" | "muted";

export interface AttentionItem {
  id: string;
  tone: AttentionTone;
  title: string;
  detail: string;
  href: string;
  /** The account this concerns; omitted when it's about the customer as a whole. */
  accountId?: string;
}

/** End-of-month date for an "MM/YY" expiry string. */
function parseExpiry(expiry: string): Date | null {
  const m = /^(\d{2})\/(\d{2})$/.exec(expiry.trim());
  if (!m) return null;
  const month = Number(m[1]);
  const year = 2000 + Number(m[2]);
  if (month < 1 || month > 12) return null;
  return new Date(year, month, 0); // day 0 of next month = last day of this one
}

/**
 * The high-priority items a customer should not miss — failed payments to
 * retry, blocked or soon-expiring cards, dormant accounts. Derived from real
 * data so the band only appears when something genuinely needs action. Capped so
 * it stays a glanceable strip, never a wall.
 */
export function attentionItemsForProfile(
  kind: ProfileKind = "RETAIL",
): AttentionItem[] {
  const items: AttentionItem[] = [];
  const now = Date.now();
  const DAYS_90 = 90 * DAY_MS;

  for (const t of transactionsForProfile(kind)) {
    // Outgoing only — a failed incoming transfer is the sender's to retry.
    if (t.direction === "debit" && typeof t.state === "string" && t.state.startsWith("failed")) {
      items.push({
        id: `fail-${t.id}`,
        tone: "warning",
        title: "Payment did not go through",
        detail: `${t.counterparty || t.description} · see why and retry`,
        href: `/transactions?open=${encodeURIComponent(t.id)}`,
        accountId: t.accountId,
      });
    }
  }

  for (const c of cardsForProfile(kind)) {
    if (c.status === "Blocked") {
      items.push({
        id: `card-blocked-${c.id}`,
        tone: "destructive",
        title: "Card blocked",
        detail: `${c.name} · ${c.maskedNumber}`,
        href: "/cards",
        accountId: c.linkedAccountId,
      });
    } else if (c.status === "Expired") {
      items.push({
        id: `card-exp-${c.id}`,
        tone: "warning",
        title: "Card expired",
        detail: `${c.name} · ${c.maskedNumber}`,
        href: "/cards",
        accountId: c.linkedAccountId,
      });
    } else {
      const exp = parseExpiry(c.expiry);
      if (exp && exp.getTime() > now && exp.getTime() - now < DAYS_90) {
        items.push({
          id: `card-expsoon-${c.id}`,
          tone: "warning",
          title: "Card expiring soon",
          detail: `${c.name} · expires ${c.expiry}`,
          href: "/cards",
          accountId: c.linkedAccountId,
        });
      }
    }
    if (c.deliveryStatus === "ready_for_pickup") {
      items.push({
        id: `card-pickup-${c.id}`,
        tone: "muted",
        title: "Card ready for pickup",
        detail: c.name,
        href: "/cards",
        accountId: c.linkedAccountId,
      });
    }
  }

  for (const a of accountsForProfile(kind)) {
    if (a.status === "Dormant") {
      items.push({
        id: `acct-dormant-${a.id}`,
        tone: "muted",
        title: "Account dormant",
        detail: a.name.replace("Personal ", "").replace(" Account", ""),
        href: `/accounts/${a.id}`,
        accountId: a.id,
      });
    }
  }

  return items.slice(0, 4);
}
