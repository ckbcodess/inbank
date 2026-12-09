/**
 * What the business home draws, derived from the ledger and the approval queue. Money in and out counts settled
 * payments only: something waiting for approval, returned or failed has not moved.
 */

import type { SpendRange } from "../dashboard-insights";
import type { Account, Transaction } from "../mock-data";
import { sumMoney } from "../money";
import { APPROVAL_QUEUE, type ApprovalItem } from "./approvals";

export interface FlowBar {
  from: string;
  to: string;
  /** Short name of the period, for the axis and the figure being pointed at. */
  label: string;
  in: number;
  out: number;
}

export interface Flow {
  bars: FlowBar[];
  totalIn: number;
  totalOut: number;
  /** The settled rows behind the figures, newest first, for the export. */
  rows: Transaction[];
}

const addDays = (iso: string, days: number) => new Date(Date.parse(iso) + days * 86_400_000).toISOString().slice(0, 10);
const utc = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Date(Date.parse(iso)).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
const total = (list: Transaction[]) => sumMoney(list.map((t) => Math.abs(t.amount)));

/** The latest day anything happened: "today" for the demo ledger, which is dated earlier than the clock. */
export function latestDay(records: Transaction[]): string {
  return records.reduce((max, t) => (t.date > max ? t.date : max), "");
}

function periods(today: string, range: SpendRange): Pick<FlowBar, "from" | "to" | "label">[] {
  if (range === "6m" || range === "1y") {
    const count = range === "6m" ? 6 : 12;
    const [year, month] = today.split("-").map(Number);
    return Array.from({ length: count }, (_, i) => {
      const start = new Date(Date.UTC(year, month - count + i, 1)).toISOString().slice(0, 10);
      const end = new Date(Date.UTC(year, month - count + i + 1, 0)).toISOString().slice(0, 10);
      return { from: start, to: end, label: utc(start, { month: "short" }) };
    });
  }
  const [count, width] = range === "1w" ? [7, 1] : range === "1m" ? [5, 6] : [13, 7];
  return Array.from({ length: count }, (_, i) => {
    const from = addDays(today, 1 - (count - i) * width);
    return {
      from,
      to: addDays(from, width - 1),
      label: range === "1w" ? utc(from, { weekday: "short" }) : utc(from, { day: "numeric", month: "short" }),
    };
  });
}

const credit = (list: Transaction[]) => total(list.filter((t) => t.direction === "credit"));
const debit = (list: Transaction[]) => total(list.filter((t) => t.direction === "debit"));

export function flowFor(records: Transaction[], today: string, range: SpendRange): Flow {
  if (!today) return { bars: [], totalIn: 0, totalOut: 0, rows: [] };
  const spans = periods(today, range);
  const rows = records
    .filter((t) => t.state === "completed" && t.date >= spans[0].from && t.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date));
  return {
    bars: spans.map((span) => {
      const inside = rows.filter((t) => t.date >= span.from && t.date <= span.to);
      return { ...span, in: credit(inside), out: debit(inside) };
    }),
    totalIn: credit(rows),
    totalOut: debit(rows),
    rows,
  };
}

export interface FlowDay {
  date: string;
  in: number;
  out: number;
  /** What came in less what went out, from the first day of the period to the end of this one. */
  net: number;
}

/** The period one day at a time, for the line: each day's money in and out, and the running difference. */
export function flowDays(flow: Flow, today: string): FlowDay[] {
  if (!flow.bars.length || !today) return [];
  const byDay = new Map<string, Transaction[]>();
  flow.rows.forEach((t) => byDay.set(t.date, [...(byDay.get(t.date) ?? []), t]));
  const days: FlowDay[] = [];
  let net = 0;
  for (let date = flow.bars[0].from; date <= today; date = addDays(date, 1)) {
    const inside = byDay.get(date) ?? [];
    const dayIn = credit(inside);
    const dayOut = debit(inside);
    net = sumMoney([net, dayIn, -dayOut]);
    days.push({ date, in: dayIn, out: dayOut, net });
  }
  return days;
}

export interface BalanceSummary {
  currency: string;
  /** The accounts the totals cover: the ones the person can see that hold this currency. */
  accounts: Account[];
  /** The ones they can see in another currency, left out rather than converted at a rate nobody chose. */
  otherCurrency: Account[];
  current: number;
  available: number;
  /** Payments out that have left the queue and not yet settled. */
  pendingOut: number;
  /** Payments out that are still waiting for an Authoriser: nothing has left yet. */
  awaitingApproval: number;
  /** Money on its way in. */
  pendingIn: number;
}

/**
 * Mercury's balance breakdown for a business (designer, 2026-12-09): the current and available totals of every
 * account the person may see (UAR-05, through `businessAccounts`) in one currency, and what is pending against them.
 * The pending lines are sums of the ledger; they are not claimed to reconcile current with available, since the
 * bank's holds also sit between the two.
 */
export function balanceSummary(accounts: Account[], records: Transaction[], currency: string): BalanceSummary {
  const covered = accounts.filter((a) => a.currency === currency);
  const ids = new Set(covered.map((a) => a.id));
  const mine = records.filter((t) => t.accountId && ids.has(t.accountId));
  const sumOf = (list: Transaction[]) => sumMoney(list.map((t) => Math.abs(t.amount)));
  return {
    currency,
    accounts: covered,
    otherCurrency: accounts.filter((a) => a.currency !== currency),
    current: sumMoney(covered.map((a) => a.balance)),
    available: sumMoney(covered.map((a) => a.available)),
    pendingOut: sumOf(mine.filter((t) => t.state === "pending" && t.direction === "debit")),
    awaitingApproval: sumOf(mine.filter((t) => t.state === "awaiting-approval" && t.direction === "debit")),
    pendingIn: sumOf(mine.filter((t) => t.state === "pending" && t.direction === "credit")),
  };
}

/** Payments from this account still waiting for an Authoriser. */
export function waitingPayments(accountId: string): ApprovalItem[] {
  return APPROVAL_QUEUE.filter((i) => i.type === "payment" && i.status === "open" && i.accountId === accountId);
}

/** The payments behind a view, as a spreadsheet file. */
export function exportCsv(rows: Transaction[], name: string) {
  const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const lines = rows.map((t) => [
    t.date,
    t.counterparty,
    t.description,
    t.direction === "credit" ? "In" : "Out",
    t.currency,
    Math.abs(t.amount).toFixed(2),
    t.reference,
  ]);
  const csv = [["Date", "Counterparty", "Description", "Direction", "Currency", "Amount", "Reference"], ...lines]
    .map((r) => r.map(cell).join(","))
    .join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
