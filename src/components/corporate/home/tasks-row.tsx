"use client";

/**
 * What the person has to do, as one tile per kind of task across the top of the home sheet (designer, 2026-12-09, in
 * place of the To Do panel): the kind with its icon, how many, and one line under it. Each tile opens Tasks filtered
 * to that kind. The names are the Tasks page's filters, so a tile and the page it opens say the same thing.
 *
 * The person sees a tile for every kind they can ever have, including at zero, so the row keeps its shape from day to
 * day. Someone who can't have tasks (a Viewer) has no row.
 */

import Link from "next/link";
import { ClipboardCheck, Undo2, XCircle } from "@/components/ui/icons";
import { formatMoney } from "@/lib/mock-data";
import { filterFor, TASK_FILTERS, type Task, type TaskFilter } from "@/lib/corporate/tasks";
import { sumMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

const KIND: Record<TaskFilter, { label: string; icon: typeof ClipboardCheck; /** Something went wrong: amber when there are any. */ flagged: boolean }> = {
  approval: { label: "Pending Approval", icon: ClipboardCheck, flagged: false },
  returned: { label: "Returned", icon: Undo2, flagged: true },
  failed: { label: "Failed", icon: XCircle, flagged: true },
};

/** The line under the count. */
function caption(filter: TaskFilter, tasks: Task[], showAmounts: boolean): string {
  if (tasks.length === 0) return "Nothing waiting";
  if (filter === "returned") return "Sent back for changes";
  if (filter === "failed") return "Didn't go through";
  // Approvals: what they add up to, when they're all in one currency.
  const currencies = new Set(tasks.map((t) => t.currency));
  if (currencies.size !== 1 || tasks.some((t) => t.amount === undefined)) return "Waiting on you";
  return `${formatMoney(sumMoney(tasks.map((t) => t.amount ?? 0)), [...currencies][0], showAmounts)} in total`;
}

export function TasksRow({ tasks, kinds, showAmounts }: { tasks: Task[]; /** The kinds this person can ever have. */ kinds: TaskFilter[]; showAmounts: boolean }) {
  const shown = TASK_FILTERS.filter((f) => kinds.includes(f));
  if (shown.length === 0) return null;

  return (
    <ul aria-label="Tasks" className="flex flex-col gap-2 @min-[640px]:flex-row sm:gap-4">
      {shown.map((filter) => {
        const mine = tasks.filter((t) => filterFor(t) === filter);
        const { label, icon: Icon, flagged } = KIND[filter];
        const amber = flagged && mine.length > 0;
        return (
          <li key={filter} className="flex min-w-0 flex-1">
            <Link
              href={`/business/tasks?kind=${filter}`}
              className="flex min-w-0 flex-1 flex-col gap-3 rounded-3xl border border-border bg-panel p-3 transition-colors duration-hover ease-settle hover:bg-[var(--item-hover)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring sm:p-4"
            >
              <span className="flex items-center gap-2 text-caption text-muted-foreground">
                <Icon size={15} aria-hidden="true" className={cn(amber && "text-warning-text")} />
                {label}
              </span>
              <span className="tabular text-body-lg text-foreground">{mine.length}</span>
              <span className={cn("truncate text-caption", amber ? "text-warning-text" : "text-muted-foreground")}>
                {caption(filter, mine, showAmounts)}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
