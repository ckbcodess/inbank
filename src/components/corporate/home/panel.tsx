/**
 * The business home's panels, drawn the same way as personal banking's dashboard panels (a rounded panel on the
 * hero sheet, a 16px medium title, a quiet "View all"), so the two homes read as one product. Business has its own
 * copy because the personal ones live in the personal app (components/dashboard), which business can't import.
 */

import Link from "next/link";
import { cn } from "@/lib/utils";

export const PANEL_LINK =
  "-my-2 cursor-pointer py-2 text-caption text-muted-foreground transition-colors duration-hover hover:text-foreground";

export function Panel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("flex min-w-0 flex-col gap-2 overflow-hidden rounded-3xl border border-border bg-panel p-3 sm:p-4", className)}>
      {children}
    </section>
  );
}

export function PanelHeader({
  title,
  count,
  href,
  cta = "View all",
  action,
  className,
}: {
  title: string;
  /** How many things the panel holds, beside its title. Left out at zero. */
  count?: number;
  href?: string;
  cta?: string;
  /** In place of the link, for a panel whose action isn't a page. */
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-3", className)}>
      <h2 className="flex min-w-0 items-center gap-2 text-body font-medium leading-none text-foreground sm:text-h4">
        <span className="truncate">{title}</span>
        {!!count && <span className="tabular text-caption text-muted-foreground">{count}</span>}
      </h2>
      {action ??
        (href && (
          <Link href={href} className={cn(PANEL_LINK, "shrink-0")}>
            {cta}
          </Link>
        ))}
    </div>
  );
}

/** One row in a panel: what, a quiet line under it, and a figure on the right. The whole row is the link. */
export function PanelRow({
  href,
  title,
  meta,
  metaClassName,
  figure,
}: {
  href: string;
  title: string;
  meta?: React.ReactNode;
  metaClassName?: string;
  figure?: React.ReactNode;
}) {
  return (
    <li>
      <Link
        href={href}
        className="-mx-2 flex items-center justify-between gap-3 rounded-xl px-2 py-1 transition-colors duration-hover ease-settle hover:bg-[var(--item-hover)]"
      >
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-body text-foreground" translate="no">{title}</span>
          {meta && <span className={cn("truncate text-caption text-muted-foreground", metaClassName)}>{meta}</span>}
        </span>
        {figure && <span className="shrink-0 text-body">{figure}</span>}
      </Link>
    </li>
  );
}

/** A panel with nothing in it yet: what's missing, quietly. */
export function PanelEmpty({ text }: { text: string }) {
  return (
    <div className="flex flex-1 items-center justify-center py-6 text-center">
      <p className="text-body text-muted-foreground">{text}</p>
    </div>
  );
}
