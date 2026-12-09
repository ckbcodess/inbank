/**
 * The business home as a list of modules (designer, 2026-12-08). Each entry says who sees it, how wide it is and the
 * phase it arrives in; the page only lays out what the list returns. A later feature is a panel file plus one entry
 * here, and no role is named anywhere: the page works out what the person can do (`HomeContext`).
 *
 * Phase 1 shows at most five panels in two rows.
 */

import type { ReactNode } from "react";
import type { Account, Transaction } from "@/lib/mock-data";
import type { ApprovalItem } from "@/lib/corporate/approvals";
import type { Task } from "@/lib/corporate/tasks";
import { CashFlowPanel } from "./cash-flow-panel";
import { PendingPanel } from "./pending-panel";
import { RecentPanel } from "./recent-panel";
import { SpendPanel } from "./spend-panel";
import { TodoPanel } from "./todo-panel";

/** What the person looking can do, and what the chosen account holds. */
export interface HomeContext {
  account: Account;
  /** Every business row the person can see. */
  records: Transaction[];
  today: string;
  tasks: Task[];
  /** Payments waiting on the chosen account: everyone's, or only theirs for someone who prepares them. */
  waiting: ApprovalItem[];
  hasTasks: boolean;
  approver: boolean;
  initiator: boolean;
  /** The business's only user: no approvals and no company limits. */
  sole: boolean;
  limit?: number;
  showAmounts: boolean;
}

export interface HomeModule {
  id: string;
  phase: 1 | 2 | 3;
  /** Columns out of three it takes on a wide screen, before any gap in its row is filled. */
  width: 1 | 2;
  shows: (home: HomeContext) => boolean;
  render: (home: HomeContext, className: string) => ReactNode;
}

export const RELEASED_PHASE = 1;

/** In reading order: what to do first, then the money, then the record. */
export const HOME_MODULES: readonly HomeModule[] = [
  {
    id: "todo",
    phase: 1,
    width: 1,
    shows: (h) => h.hasTasks,
    render: (h, className) => <TodoPanel tasks={h.tasks} showAmounts={h.showAmounts} className={className} />,
  },
  {
    id: "cash-flow",
    phase: 1,
    width: 2,
    shows: () => true,
    render: (h, className) => (
      <CashFlowPanel
        key={h.account.id}
        account={h.account}
        records={h.records.filter((t) => t.accountId === h.account.id)}
        today={h.today}
        showAmounts={h.showAmounts}
        className={className}
      />
    ),
  },
  {
    id: "pending",
    phase: 1,
    width: 1,
    shows: (h) => !h.sole,
    render: (h, className) => (
      <PendingPanel
        account={h.account}
        items={h.waiting}
        records={h.records}
        approver={h.approver}
        mine={h.initiator && !h.approver}
        limit={h.limit}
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
  {
    id: "recent",
    phase: 1,
    width: 1,
    shows: () => true,
    render: (h, className) => (
      <RecentPanel
        account={h.account}
        records={h.records.filter((t) => t.accountId === h.account.id)}
        showAmounts={h.showAmounts}
        className={className}
      />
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
const THREE_ACROSS = ["", "@min-[920px]:col-span-1", "@min-[920px]:col-span-2", "@min-[920px]:col-span-3"];

/** The modules this person sees, each with its place in the grid (`dash-grid`: one, two or three across). */
export function homeLayout(home: HomeContext): { module: HomeModule; className: string }[] {
  const shown = HOME_MODULES.filter((m) => m.phase <= RELEASED_PHASE && m.shows(home));
  const two = fill(shown.map(() => 1), 2);
  const three = fill(shown.map((m) => m.width), 3);
  return shown.map((module, i) => ({ module, className: `${TWO_ACROSS[two[i]]} ${THREE_ACROSS[three[i]]}` }));
}
