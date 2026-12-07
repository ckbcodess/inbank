"use client";

/**
 * The business home's one line about what needs the person (designer, 2026-12-06): a count, what it is made of, and
 * the way to the Tasks page. Each part of the count opens Tasks filtered to it. The home renders it only when there
 * is something to do; with nothing, it isn't there and nothing says so.
 *
 * With a single task the strip is that task (designer, 2026-12-06): what it is, the amount and its status, and the
 * action opens it directly, so one waiting review is one tap from home rather than two.
 */

import { Fragment, type ReactNode } from "react";
import Link from "next/link";
import { ChevronRight, ClipboardCheck } from "@/components/ui/icons";

export function TasksStrip({
  title,
  parts = [],
  detail,
  href,
  action = "View All",
}: {
  title: string;
  /** The count's parts, each opening Tasks filtered to it. */
  parts?: { label: string; href: string }[];
  /** In place of the parts, when the strip is a single task (its amount and status). */
  detail?: ReactNode;
  href: string;
  action?: string;
}) {
  return (
    <section aria-label="Tasks" className="flex items-center gap-3 rounded-xl bg-warning/10 p-3 sm:p-4">
      <ClipboardCheck size={18} className="shrink-0 text-warning-text" aria-hidden="true" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-body font-medium text-foreground">{title}</span>
        <span className="flex flex-wrap items-center gap-x-2 text-caption text-muted-foreground">
          {detail}
          {parts.map((p, i) => (
            <Fragment key={p.href + p.label}>
              {i > 0 && <span aria-hidden="true">·</span>}
              <Link href={p.href} className="tabular underline-offset-4 transition-colors duration-hover hover:text-foreground hover:underline">
                {p.label}
              </Link>
            </Fragment>
          ))}
        </span>
      </div>
      <Link
        href={href}
        className="-my-2 flex shrink-0 items-center gap-1 py-2 text-body font-medium text-foreground underline underline-offset-4"
      >
        {action}
        <ChevronRight size={16} aria-hidden="true" />
      </Link>
    </section>
  );
}
