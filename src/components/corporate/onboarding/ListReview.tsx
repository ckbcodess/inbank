"use client";

/**
 * The parts both list uploads review with (accounts and authorised users): a counted section heading, rows separated
 * by hairlines, and the rows a file can't add. A refused row is a fact to fix, not an alarm: its row number sits in its
 * own column and the reason reads in plain text; one amber dot on the heading marks the section.
 */

import type { ReactNode } from "react";

export function ListSection({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex min-h-6 items-center justify-between gap-3">
        <h3 className="text-body font-medium text-foreground">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Rows of a list, separated by hairlines. Scrolls past about six rows so the problems below stay in view. */
export function ListRows({ children }: { children: ReactNode }) {
  return (
    <ul className="custom-scrollbar scroll-fade flex max-h-72 flex-col divide-y divide-border overflow-y-auto">{children}</ul>
  );
}

export function ListRow({ children }: { children: ReactNode }) {
  return <li className="flex items-center justify-between gap-4 py-3">{children}</li>;
}

/** The rows a file can't add, each with its row number and the reason, and how to put them right. */
export function ListProblems({ problems }: { problems: readonly { row: number; reason: string }[] }) {
  if (problems.length === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h3 className="flex items-center gap-2 text-body font-medium text-foreground">
          <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-warning" />
          {problems.length === 1 ? "1 Row Will Not Be Added" : `${problems.length} Rows Will Not Be Added`}
        </h3>
        <p className="text-caption text-muted-foreground">
          Correct these rows in the file and upload it again, or add them one at a time.
        </p>
      </div>
      <ul className="flex flex-col divide-y divide-border rounded-xl bg-tile px-4">
        {problems.map((p) => (
          <li key={p.row} className="grid grid-cols-[56px_minmax(0,1fr)] items-baseline gap-3 py-3">
            <span className="tabular text-caption text-muted-foreground">{`Row ${p.row}`}</span>
            <span className="text-body text-foreground">{p.reason}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
