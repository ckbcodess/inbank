"use client";

import type { ReactNode } from "react";
import { ChevronRight, ExternalLink } from "@/components/ui/icons";

/**
 * One option in an onboarding funnel ("GCB Account Holder", "With Passport"): an amber icon disc, a title, one line
 * that says who it's for, and a chevron (or another end mark, such as an external-link icon). Tapping it moves on.
 * Stack them in a `flex flex-col gap-2`. Used by `/register` and the ID choice on `/register/account-holder`.
 */
export default function ChoiceRow({
  icon,
  title,
  description,
  onClick,
  end,
  external = false,
  dataTour,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  onClick: () => void;
  /** What sits at the right edge. A chevron unless given. */
  end?: ReactNode;
  /** Leaves for another site: the external-link mark instead of the chevron. */
  external?: boolean;
  dataTour?: string;
}) {
  return (
    <button
      type="button"
      data-tour={dataTour}
      onClick={onClick}
      className="group flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card-item p-4 text-left transition-[background-color,border-color,box-shadow,scale] duration-hover ease-settle outline-none hover:border-border hover:bg-card-item-hover hover:shadow-xs focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]"
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
          {icon}
        </div>
        <div className="flex flex-col">
          <span className="text-h4 font-medium tracking-[var(--ls-tight)] text-foreground">{title}</span>
          <span className="mt-0.5 text-body leading-snug text-muted-foreground">{description}</span>
        </div>
      </div>
      {/* The end mark leans the way the tap will take them. */}
      {end ??
        (external ? (
          <ExternalLink
            size={18}
            className="shrink-0 text-foreground/70 transition-[color,translate] duration-hover ease-settle group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground"
          />
        ) : (
          <ChevronRight
            size={20}
            className="shrink-0 text-foreground/70 transition-[color,translate] duration-hover ease-settle group-hover:translate-x-0.5 group-hover:text-foreground"
          />
        ))}
    </button>
  );
}
