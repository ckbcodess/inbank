"use client";

import Link from "next/link";
import type { ComponentType } from "react";
import { RollingNumber } from "@/components/ui/rolling-number";
import { cn } from "@/lib/utils";

/**
 * One task tile: the kind, its icon badge and how many (designer, 2026-12-09). On the home sheet it links to Tasks;
 * on the Tasks page it is the status filter (`onSelect`, pressed when chosen). Hover glows up from the bottom edge in
 * the badge's colour. A count of 0 keeps its colour and its glow (designer, 2026-12-09), but does not roll. The home
 * strip and Tasks opt into the shared rolling-number animation; static uses leave the count still.
 */
export function TaskTile({
  label,
  icon: Icon,
  count,
  badgeClass,
  href,
  onSelect,
  selected = false,
  activeColor,
  roll = false,
  className: extra,
}: {
  label: string;
  icon: ComponentType<{ size?: number }>;
  count: number;
  badgeClass: string;
  href?: string;
  onSelect?: () => void;
  selected?: boolean;
  /** The status colour used for the selected outline. */
  activeColor: string;
  /** Roll the count when the tile appears or its value changes. */
  roll?: boolean;
  /** Extra classes on the tile, for its place in a grid. */
  className?: string;
}) {
  const className = cn(
    "group/tile relative flex min-w-0 flex-1 cursor-pointer select-none flex-col justify-between gap-3 overflow-hidden rounded-3xl border p-3 text-left transition-colors duration-reveal ease-settle focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring sm:p-4",
    selected
      ? "bg-[var(--active-bg)]"
      : "border-border bg-background dark:bg-card",
    extra,
  );
  const activeBorderStyle = selected
    ? { borderColor: `color-mix(in srgb, ${activeColor} 85%, transparent)` }
    : undefined;
  const body = (
    <>
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-x-0 bottom-0 h-16 opacity-0 transition-opacity duration-reveal ease-settle [mask-image:radial-gradient(ellipse_70%_100%_at_50%_100%,#000_0%,rgb(0_0_0/0.7)_20%,rgb(0_0_0/0.4)_40%,rgb(0_0_0/0.18)_60%,rgb(0_0_0/0.05)_80%,transparent_100%)] group-hover/tile:opacity-20 dark:group-hover/tile:opacity-40",
          badgeClass,
          selected && "h-12 opacity-15 dark:opacity-30",
        )}
      />
      <span className="relative flex items-center justify-between gap-2 text-caption text-foreground">
        <span>{label}</span>
        <span
          aria-hidden="true"
          className={cn("flex size-7 shrink-0 items-center justify-center rounded-lg", badgeClass)}
        >
          <Icon size={15} />
        </span>
      </span>
      {roll ? (
        <RollingNumber value={count} className="tabular relative text-figure text-foreground" />
      ) : (
        <span className="tabular relative text-figure text-foreground">{count}</span>
      )}
    </>
  );
  return href ? (
    <Link href={href} className={className} style={activeBorderStyle}>
      {body}
    </Link>
  ) : (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={className}
      style={activeBorderStyle}
    >
      {body}
    </button>
  );
}
