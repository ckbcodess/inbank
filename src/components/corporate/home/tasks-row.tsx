"use client";

/**
 * Four identical tiles across the top of the home sheet (designer, 2026-12-09): the day's requests as Total,
 * Approved, Pending and Rejected, each a count and nothing else (`status-tiles.ts`, the same four that filter the
 * Tasks page). Each opens Tasks at that status for the same day; the date filter lives there, not here.
 *
 * The counts are `requestEntriesFor`, the list Tasks shows (All Dates), so a tile and the page it opens agree.
 * Someone who has no requests to show (a Viewer) has no row.
 */

import type { RequestEntry } from "@/lib/corporate/tasks";
import { STATUS_TILES } from "./status-tiles";
import { TaskTile } from "./task-tile";

export function TasksRow({
  entries,
}: {
  /** Every request this person can see. Left out for someone with none. */
  entries?: RequestEntry[];
  /** Kept for caller compatibility; tiles now match the Tasks page's All Dates total. */
  today?: string;
  showAmounts?: boolean;
}) {
  if (!entries) return null;

  return (
    <ul aria-label="Requests" className="grid grid-cols-2 gap-2 @min-[640px]:grid-cols-5 sm:gap-4">
      {STATUS_TILES.map(({ key, label, icon, badgeClass, activeColor }, i) => (
        <li key={key} className={`flex min-w-0 ${i === STATUS_TILES.length - 1 ? "col-span-2 @min-[640px]:col-span-1" : ""}`}>
          <TaskTile
            label={label}
            icon={icon}
            href={key === "all" ? "/business/tasks" : `/business/tasks?status=${key}`}
            count={key === "all" ? entries.length : entries.filter((e) => e.status === key).length}
            badgeClass={badgeClass}
            activeColor={activeColor}
            roll
          />
        </li>
      ))}
    </ul>
  );
}
