"use client";

/**
 * What the person has to do, across all their accounts: the three most pressing, then how many there are of each
 * kind, each opening Tasks on that kind. The list and its order come from `lib/corporate/tasks.ts`, the same one the
 * Tasks page and the sidebar read.
 */

import Link from "next/link";
import { formatMoney } from "@/lib/mock-data";
import { filterFor, TASK_FILTERS, type Task, type TaskFilter } from "@/lib/corporate/tasks";
import { cn } from "@/lib/utils";
import { Panel, PanelEmpty, PanelHeader, PanelRow, PANEL_LINK } from "./panel";

const SHOWN = 3;

/** Why this one is waiting, in the row's second line. */
function reason(task: Task): { text: string; flagged: boolean } {
  if (task.held === "short-funds") return { text: `Not enough in ${task.heldAccount}`, flagged: true };
  if (task.held === "over-limit") return { text: "Above your limit", flagged: true };
  if (task.held === "over-daily-limit") return { text: "Above today's limit", flagged: true };
  if (task.kind === "failed") return { text: "Payment failed", flagged: true };
  if (task.kind === "sent-back") return { text: "Returned to you", flagged: true };
  if (task.urgent) return { text: "Urgent approval", flagged: true };
  return {
    text: task.approvalType === "request" && task.requestType === "beneficiary" ? "New beneficiary to approve" : task.approvalType === "request" ? "Request to approve" : "To approve",
    flagged: false,
  };
}

function countLabel(filter: TaskFilter, count: number): string {
  if (filter === "returned") return `${count} returned`;
  if (filter === "failed") return `${count} failed`;
  return `${count} to approve`;
}

export function TodoPanel({ tasks, showAmounts, className }: { tasks: Task[]; showAmounts: boolean; className?: string }) {
  const kinds = TASK_FILTERS.map((filter) => ({ filter, count: tasks.filter((t) => filterFor(t) === filter).length })).filter(
    (k) => k.count > 0,
  );

  return (
    <Panel className={className}>
      <PanelHeader title="To Do" count={tasks.length} href="/business/tasks" />
      {tasks.length === 0 ? (
        <PanelEmpty text="You're all caught up." />
      ) : (
        <>
          <ul className="flex flex-col">
            {tasks.slice(0, SHOWN).map((task) => {
              const why = reason(task);
              return (
                <PanelRow
                  key={task.id}
                  href={task.href}
                  title={task.name}
                  meta={why.text}
                  metaClassName={cn(why.flagged && "text-warning-text")}
                  figure={
                    task.amount !== undefined && (
                      <span className="tabular text-foreground">{formatMoney(task.amount, task.currency, showAmounts)}</span>
                    )
                  }
                />
              );
            })}
          </ul>
          <div className="mt-auto flex flex-wrap items-center gap-x-4">
            {kinds.map((k) => (
              <Link key={k.filter} href={`/business/tasks?kind=${k.filter}`} className={cn(PANEL_LINK, "tabular underline underline-offset-4")}>
                {countLabel(k.filter, k.count)}
              </Link>
            ))}
          </div>
        </>
      )}
    </Panel>
  );
}
