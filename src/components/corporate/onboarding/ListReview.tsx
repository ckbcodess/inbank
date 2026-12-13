"use client";

/**
 * The parts both list uploads use: the fill guide, and for the review (accounts and authorised users): a counted section heading, rows separated
 * by hairlines, and the rows a file can't add. A refused row is a fact to fix, not an alarm: its row number sits in its
 * own column and the reason reads in plain text; one amber dot on the heading marks the section.
 */

import { useId, useState, type ReactNode } from "react";
import { ChevronDown } from "@/components/ui/icons";
import { SmoothCollapse } from "@/components/ui/smooth-height";
import { DURATION } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** One column of an upload's template, and what to put in it. */
export interface FillGuideRow {
  column: string;
  optional: boolean;
  what: string;
}

/**
 * "How to Fill the File": every upload dialog's guide to its template, folded until asked for. A CSV has no dropdowns
 * or notes sheet, so each column is explained here, in the template's order.
 */
export function FillGuide({ rows, note }: { rows: readonly FillGuideRow[]; note?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <div className="flex flex-col">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="-mx-2 flex cursor-pointer items-center justify-between gap-3 rounded-xl px-2 py-2 text-left text-body font-medium text-foreground transition-colors duration-hover hover:bg-muted/50"
      >
        How to Fill the File
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={cn("shrink-0 text-muted-foreground transition-transform duration-reveal ease-settle", open && "rotate-180")}
        />
      </button>
      <SmoothCollapse open={open} duration={DURATION.reveal}>
        <div id={panelId} className="flex flex-col gap-3 pt-2">
          <dl className="flex flex-col divide-y divide-border rounded-xl bg-tile px-4">
            {rows.map((g) => (
              <div key={g.column} className="flex flex-col gap-1 py-3">
                <dt className="text-body font-medium text-foreground">
                  {g.column}
                  {g.optional && <span className="font-normal text-muted-foreground"> (Optional)</span>}
                </dt>
                <dd className="text-body text-muted-foreground">{g.what}</dd>
              </div>
            ))}
          </dl>
          {note && <p className="text-caption text-muted-foreground">{note}</p>}
        </div>
      </SmoothCollapse>
    </div>
  );
}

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
