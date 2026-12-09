/**
 * The business home as a list of modules (designer, 2026-12-08). Each entry says who sees it, how wide it is and the
 * phase it arrives in; the page only lays out what the list returns. A later feature is a panel file plus one entry
 * here, and no role is named anywhere: the page works out what the person can do (`HomeContext`).
 *
 * Phase 1 shows three panels in a grid of two equal columns (designer, 2026-12-09): Recent Transactions on the left,
 * as tall as Money Movement and Spend by Category stacked beside it on the right, so the whole home fits above the
 * fold. Recent Transactions lists every account's money, not only the chosen one, so its table keeps Account and drops
 * Method to fit. The person's tasks are not a panel: they sit above the grid as a row of tiles (`tasks-row.tsx`), and
 * Pending Approval left the home because its tile counts the same work.
 */

import type { ReactNode } from "react";
import type { Account, Transaction } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import type { Task } from "@/lib/corporate/tasks";
import { CashFlowPanel } from "./cash-flow-panel";
import { RecentPanel } from "./recent-panel";
import { SpendPanel } from "./spend-panel";

/** What the person looking can do, and what the chosen account holds. */
export interface HomeContext {
  account: Account;
  /** Every account the person may see (UAR-05). */
  accounts: Account[];
  /** Every business row the person can see. */
  records: Transaction[];
  today: string;
  tasks: Task[];
  approver: boolean;
  initiator: boolean;
  /** The business's only user: no approvals and no company limits. */
  sole: boolean;
  showAmounts: boolean;
}

export interface HomeModule {
  id: string;
  phase: 1 | 2 | 3;
  /** Half the width (1) or all of it (2) from 640px up, before any gap in its row is filled. A phone stacks them. */
  width: 1 | 2;
  /** Spans two rows from 640px up, beside two panels stacked. */
  tall?: boolean;
  shows: (home: HomeContext) => boolean;
  render: (home: HomeContext, className: string) => ReactNode;
}

export const RELEASED_PHASE = 1;

/** The record on the left, the money beside it. What to do first sits above the grid (`tasks-row.tsx`). */
export const HOME_MODULES: readonly HomeModule[] = [
  {
    id: "recent",
    phase: 1,
    width: 1,
    tall: true,
    shows: () => true,
    render: (h, className) => (
      <RecentPanel records={h.records} className={className} />
    ),
  },
  {
    id: "cash-flow",
    phase: 1,
    width: 1,
    shows: () => true,
    render: (h, className) => (
      <CashFlowPanel
        key={h.account.id}
        account={h.account}
        accounts={h.accounts}
        ledger={h.records}
        records={h.records.filter((t) => t.accountId === h.account.id)}
        today={h.today}
        showAmounts={h.showAmounts}
        className={className}
      />
    ),
  },
  {
    id: "spend",
    phase: 1,
    width: 1,
    shows: () => true,
    render: (h, className) => (
      <SpendPanel key={h.account.id} account={h.account} records={h.records} showAmounts={h.showAmounts} className={className} />
    ),
  },
];

/** Widen the last panel of a short row, so the grid never has a hole. */
function fill(widths: number[], columns: number): number[] {
  const spans = [...widths];
  let used = 0;
  spans.forEach((width, i) => {
    if (used + width > columns) {
      spans[i - 1] += columns - used;
      used = 0;
    }
    used = (used + width) % columns;
  });
  if (used) spans[spans.length - 1] += columns - used;
  return spans;
}

const TWO_ACROSS = ["", "@min-[640px]:col-span-1", "@min-[640px]:col-span-2"];

/**
 * The grid the page lays the modules in: one column on a phone, two equal ones from 640px. Rows are as tall as their
 * content and no taller, and whichever column is shorter stretches to the other: the chart grows, or the table's rows
 * share the height, so the two columns always end on the same line.
 */
export const HOME_GRID = "grid grid-cols-1 @min-[640px]:grid-cols-2";

/** The modules this person sees, each with its place in `HOME_GRID`. */
export function homeLayout(home: HomeContext): { module: HomeModule; className: string }[] {
  const shown = HOME_MODULES.filter((m) => m.phase <= RELEASED_PHASE && m.shows(home));
  // A tall panel sits beside two stacked ones, so no row is short and nothing needs widening to fill a hole.
  const widths = shown.map((m) => m.width);
  const two = shown.some((m) => m.tall) ? widths : fill(widths, 2);
  return shown.map((module, i) => ({
    module,
    className: cn(TWO_ACROSS[two[i]], module.tall && "@min-[640px]:row-span-2"),
  }));
}
