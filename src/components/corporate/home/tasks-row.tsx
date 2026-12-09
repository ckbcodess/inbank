"use client";

/**
 * What the person has to do, as one tile per kind of task across the top of the home sheet (designer, 2026-12-09, in
 * place of the To Do panel): the kind with its icon, how many, and one line under it. Each tile opens Tasks filtered
 * to that kind. The names are the Tasks page's filters, so a tile and the page it opens say the same thing.
 *
 * The person sees a tile for every kind they can ever have, including at zero, so the row keeps its shape from day to
 * day. Someone who can't have tasks (a Viewer) has no row. An initiator's Pending Approval counts their own payments
 * still waiting on an approver (designer, 2026-12-09), the same list Tasks shows them under that filter.
 *
 * An approver's Pending Approval is not one tile but three (designer, 2026-12-09): Total, Urgent and On hold (what
 * they can't finish today, over a limit or short of funds), each a count and nothing else. The rest of the detail is
 * on the Tasks page row by row, not crammed under one number. Someone who only initiates keeps the one tile.
 */

import Link from "next/link";
import { AlertTriangle, ClipboardCheck, Clock, Undo2, XCircle } from "@/components/ui/icons";
import { formatMoney } from "@/lib/mock-data";
import { filterFor, needsYou, TASK_FILTERS, type Task, type TaskFilter } from "@/lib/corporate/tasks";
import { sumMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

const KIND: Record<TaskFilter, { label: string; icon: typeof ClipboardCheck; /** Something went wrong: amber when there are any. */ flagged: boolean }> = {
  approval: { label: "Pending Approval", icon: ClipboardCheck, flagged: false },
  returned: { label: "Returned", icon: Undo2, flagged: true },
  failed: { label: "Failed", icon: XCircle, flagged: true },
};

/** What the money adds up to, when there is money and it is all in one currency. */
function totalOf(tasks: Task[], showAmounts: boolean): string | undefined {
  const priced = tasks.filter((t) => t.amount !== undefined);
  const currencies = new Set(priced.map((t) => t.currency));
  if (priced.length === 0 || currencies.size !== 1) return undefined;
  return formatMoney(sumMoney(priced.map((t) => t.amount ?? 0)), [...currencies][0], showAmounts);
}

const count = (n: number, one: string, many: string) => (n === 1 ? one : many.replace("{n}", String(n)));

/** The line under the count, as its parts: each one is a separate phrase so it translates on its own. */
function caption(filter: TaskFilter, tasks: Task[], showAmounts: boolean): string[] {
  if (tasks.length === 0) return ["Nothing waiting"];
  if (filter === "returned") return ["Sent back for changes"];
  if (filter === "failed") return ["Didn't go through"];

  const yours = tasks.filter(needsYou);
  if (yours.length === 0) {
    // Only the person's own payments, waiting on someone else.
    const total = totalOf(tasks, showAmounts);
    return [total ? `${total} waiting on an approver` : "Waiting on an approver"];
  }

  const urgent = yours.filter((t) => t.urgent).length;
  const held = (reason: Task["held"]) => yours.filter((t) => t.held === reason).length;
  const suppliers = yours.filter((t) => t.approvalType === "supplier").length;
  const total = totalOf(yours, showAmounts);
  const parts = [
    urgent > 0 && `${urgent} urgent`,
    held("over-limit") > 0 && `${held("over-limit")} above your limit`,
    held("over-daily-limit") > 0 && `${held("over-daily-limit")} above today's limit`,
    held("short-funds") > 0 && `${held("short-funds")} short of funds`,
    total && `${total} in total`,
    suppliers > 0 && count(suppliers, "1 supplier", "{n} suppliers"),
  ].filter((p): p is string => !!p);
  return parts.length > 0 ? parts : ["Waiting on you"];
}

interface Tile {
  key: string;
  label: string;
  icon: typeof ClipboardCheck;
  href: string;
  count: number;
  /** Something went wrong: amber when there are any. */
  flagged: boolean;
  caption?: string[];
}

export function TasksRow({
  tasks,
  kinds,
  approver,
  showAmounts,
}: {
  tasks: Task[];
  /** The kinds this person can ever have. */
  kinds: TaskFilter[];
  /** They approve things, so Pending Approval splits into Total, Urgent and On hold. */
  approver: boolean;
  showAmounts: boolean;
}) {
  const tiles: Tile[] = TASK_FILTERS.filter((f) => kinds.includes(f)).flatMap((filter): Tile[] => {
    const mine = tasks.filter((t) => filterFor(t) === filter);
    if (filter === "approval" && approver) {
      const yours = mine.filter(needsYou);
      const urgent = yours.filter((t) => t.urgent).length;
      const held = yours.filter((t) => t.held).length;
      return [
        { key: "total", label: "Pending Approval", icon: ClipboardCheck, href: "/business/tasks?kind=approval", count: yours.length, flagged: false },
        { key: "urgent", label: "Urgent", icon: AlertTriangle, href: "/business/tasks?kind=approval&group=urgency", count: urgent, flagged: true },
        { key: "held", label: "On hold", icon: Clock, href: "/business/tasks?kind=approval", count: held, flagged: true },
      ];
    }
    const { label, icon, flagged } = KIND[filter];
    return [
      {
        key: filter,
        label,
        icon,
        href: `/business/tasks?kind=${filter}`,
        count: mine.length,
        flagged,
        caption: caption(filter, mine, showAmounts),
      },
    ];
  });
  if (tiles.length === 0) return null;

  return (
    <ul aria-label="Tasks" className="flex flex-col gap-2 @min-[640px]:flex-row sm:gap-4">
      {tiles.map(({ key, label, icon: Icon, href, count: total, flagged, caption: lines }) => {
        const amber = flagged && total > 0;
        return (
          <li key={key} className="flex min-w-0 flex-1">
            <Link
              href={href}
              className="flex min-w-0 flex-1 flex-col gap-3 rounded-3xl border border-border bg-panel p-3 transition-colors duration-hover ease-settle hover:bg-[var(--item-hover)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring sm:p-4"
            >
              <span className="flex items-center gap-2 text-caption text-muted-foreground">
                <Icon size={15} aria-hidden="true" className={cn(amber && "text-warning-text")} />
                {label}
              </span>
              <span className="tabular text-body-lg text-foreground">{total}</span>
              {lines && (
                <span className={cn("flex flex-wrap gap-x-2 text-caption", amber ? "text-warning-text" : "text-muted-foreground")}>
                  {lines.map((part, i) => (
                    <span key={part} className="tabular flex items-center gap-2">
                      {i > 0 && <span aria-hidden="true">·</span>}
                      {part}
                    </span>
                  ))}
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
