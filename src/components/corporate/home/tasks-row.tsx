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
import { AlertTriangle, ClipboardCheck, Clock, Undo2 } from "@/components/ui/icons";
import { filterFor, needsYou, TASK_FILTERS, type Task, type TaskFilter } from "@/lib/corporate/tasks";
import { RollingNumber } from "@/components/ui/rolling-number";
import { cn } from "@/lib/utils";

const KIND: Record<TaskFilter, { label: string; icon: typeof ClipboardCheck; badgeClass: string }> = {
  approval: { label: "Pending Approval", icon: ClipboardCheck, badgeClass: "bg-[var(--task-payment)] text-white" },
  returned: { label: "Returned", icon: Undo2, badgeClass: "bg-[var(--task-returned)] text-primary-foreground" },
  failed: { label: "Failed", icon: AlertTriangle, badgeClass: "bg-[var(--task-failed)] text-white" },
};

interface Tile {
  key: string;
  label: string;
  icon: typeof ClipboardCheck;
  href: string;
  count: number;
  badgeClass: string;
}

export function TasksRow({
  tasks,
  kinds,
  approver,
}: {
  tasks: Task[];
  /** The kinds this person can ever have. */
  kinds: TaskFilter[];
  /** They approve things, so Pending Approval splits into Total, Urgent and On hold. */
  approver: boolean;
  showAmounts?: boolean;
}) {
  const tiles: Tile[] = TASK_FILTERS.filter((f) => kinds.includes(f)).flatMap((filter): Tile[] => {
    const mine = tasks.filter((t) => filterFor(t) === filter);
    if (filter === "approval" && approver) {
      const yours = mine.filter(needsYou);
      const urgent = yours.filter((t) => t.urgent).length;
      const held = yours.filter((t) => t.held).length;
      return [
        { key: "total", label: "Pending Approval", icon: ClipboardCheck, href: "/business/tasks?kind=approval", count: yours.length, badgeClass: "bg-[var(--task-payment)] text-white" },
        { key: "urgent", label: "Urgent", icon: AlertTriangle, href: "/business/tasks?kind=approval&group=urgency", count: urgent, badgeClass: "bg-warning text-primary-foreground" },
        { key: "held", label: "On hold", icon: Clock, href: "/business/tasks?kind=approval", count: held, badgeClass: "bg-muted text-foreground" },
      ];
    }
    const { label, icon, badgeClass } = KIND[filter];
    return [
      {
        key: filter,
        label,
        icon,
        href: `/business/tasks?kind=${filter}`,
        count: mine.length,
        badgeClass,
      },
    ];
  });
  if (tiles.length === 0) return null;

  return (
    <ul aria-label="Tasks" className="flex flex-col gap-2 @min-[640px]:flex-row sm:gap-4">
      {tiles.map(({ key, label, icon: Icon, href, count: total, badgeClass }) => (
        <li key={key} className="flex min-w-0 flex-1">
          <Link
            href={href}
            className="group/tile relative flex min-w-0 flex-1 flex-col justify-between gap-3 overflow-hidden rounded-3xl border border-border bg-background p-3 transition-colors duration-reveal ease-settle dark:bg-card focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring sm:p-4"
          >
            <span
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-x-0 bottom-0 h-16 opacity-0 transition-opacity duration-reveal ease-settle [mask-image:radial-gradient(ellipse_70%_100%_at_50%_100%,#000_0%,rgb(0_0_0/0.7)_20%,rgb(0_0_0/0.4)_40%,rgb(0_0_0/0.18)_60%,rgb(0_0_0/0.05)_80%,transparent_100%)] group-hover/tile:opacity-20 dark:group-hover/tile:opacity-40",
                total > 0 ? badgeClass : "hidden",
              )}
            />
            <span className="relative flex items-center justify-between gap-2 text-caption text-foreground">
              <span>{label}</span>
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-md",
                  total > 0 ? badgeClass : "bg-muted text-muted-foreground",
                )}
              >
                <Icon size={15} />
              </span>
            </span>
            <RollingNumber value={total} className="tabular relative text-body-lg text-foreground" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
