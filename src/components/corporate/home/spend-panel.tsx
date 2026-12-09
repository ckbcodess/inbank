"use client";

/**
 * Where the chosen account's money went, by category (designer, 2026-12-09, variation 3 of the Spend by Category
 * prototypes): a full ring with the total inside and the key beside it, the same colours as personal banking's
 * half-ring. The period is a menu, as on Money Movement, so the two panels choose a period the same way. Pointing at a
 * category, in the ring or the key, puts its amount in the middle in place of the total.
 */

import { useState } from "react";
import { ChevronDown } from "@/components/ui/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SimpleTooltip } from "@/components/ui/tooltip";
import {
  SPEND_RANGES,
  spendByRangeForProfile,
  type SpendRange,
} from "@/lib/dashboard-insights";
import { formatMoney, type Account, type Transaction } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { RANGE_LABEL } from "./cash-flow-panel";
import { Panel, PanelEmpty, PanelHeader } from "./panel";

/** The ring's drawing box: a 16px stroke on a radius that leaves it inside the box. */
const SIZE = 208;
const STROKE = 16;
const R = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * R;
/** The gap between neighbouring arcs, in the same units as the circumference. */
const GAP = 3;

/** Segment colours by rank, with "Other" the quiet tail wherever it falls. */
const COLOUR = [
  "var(--spend-1)",
  "var(--spend-2)",
  "var(--spend-3)",
  "var(--spend-4)",
  "var(--spend-5)",
];
const colourOf = (label: string, index: number) =>
  label === "Other" ? "var(--spend-other)" : COLOUR[index % COLOUR.length];

export function SpendPanel({
  account,
  records,
  showAmounts,
  className,
}: {
  account: Account;
  /** Every business row the person can see, so the periods end on the company's own latest day. */
  records: Transaction[];
  showAmounts: boolean;
  className?: string;
}) {
  const [range, setRange] = useState<SpendRange>("1y");
  const [hot, setHot] = useState<string | null>(null);
  const settled = records.filter((t) => t.state === "completed");
  const byRange = spendByRangeForProfile("CORPORATE", account.id, settled);

  if (Object.values(byRange).every((b) => b.total <= 0)) {
    return (
      <Panel className={className}>
        <PanelHeader title="Spend by Category" />
        <PanelEmpty text="No spending on this account yet." />
      </Panel>
    );
  }

  const { slices, total } = byRange[range];
  const money = (amount: number) =>
    formatMoney(amount, account.currency, showAmounts);
  const shown = slices.filter((s) => s.amount > 0);
  const hovered = shown.find((s) => s.label === hot);
  const share = (amount: number) =>
    `${Math.round((amount / (total || 1)) * 100)}%`;

  // Each arc starts where the one before it ended, so the gaps add up evenly around the ring.
  let offset = 0;
  const arcs = shown.map((s, i) => {
    const length = Math.max(0, (s.amount / total) * CIRCUMFERENCE - GAP);
    const arc = { slice: s, colour: colourOf(s.label, i), length, offset };
    offset += (s.amount / total) * CIRCUMFERENCE;
    return arc;
  });

  return (
    <Panel className={cn("gap-3", className)}>
      <div className="flex min-h-10 items-center justify-between gap-3">
        <h2 className="truncate text-body font-medium leading-none text-foreground sm:text-h4">
          Spend by Category
        </h2>
        <DropdownMenu>
          <SimpleTooltip content="Change date range">
            <DropdownMenuTrigger className="flex h-9 cursor-pointer items-center gap-1 rounded-lg px-2 text-body text-foreground outline-none transition-colors duration-hover hover:bg-muted focus-visible:ring-1 focus-visible:ring-ring">
              {RANGE_LABEL[range]}
              <ChevronDown
                size={16}
                aria-hidden="true"
                className="text-muted-foreground"
              />
            </DropdownMenuTrigger>
          </SimpleTooltip>
          <DropdownMenuContent align="end" sideOffset={6} className="w-48 p-2">
            <DropdownMenuRadioGroup
              value={range}
              onValueChange={(next) => setRange(next as SpendRange)}
            >
              {SPEND_RANGES.map((r) => (
                <DropdownMenuRadioItem
                  key={r}
                  value={r}
                  closeOnClick
                  className="rounded-lg py-2 pl-2 pr-8 text-body"
                >
                  {RANGE_LABEL[r]}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {total <= 0 ? (
        <PanelEmpty text="No spending on this account in this period." />
      ) : (
        <div className="my-auto flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
          <div className="relative size-52 shrink-0">
            <svg
              viewBox={`0 0 ${SIZE} ${SIZE}`}
              role="img"
              aria-label={`Spending by category, ${RANGE_LABEL[range]}`}
              className="size-full -rotate-90"
            >
              <circle
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={R}
                fill="none"
                strokeWidth={STROKE}
                style={{ stroke: "var(--muted)" }}
              />
              {arcs.map(({ slice, colour, length, offset: start }) => (
                <circle
                  key={slice.label}
                  cx={SIZE / 2}
                  cy={SIZE / 2}
                  r={R}
                  fill="none"
                  strokeWidth={STROKE}
                  strokeDasharray={`${length} ${CIRCUMFERENCE - length}`}
                  strokeDashoffset={-start}
                  onPointerEnter={() => setHot(slice.label)}
                  onPointerLeave={() => setHot(null)}
                  className={cn(
                    "transition-opacity duration-hover",
                    hot !== null && hot !== slice.label && "opacity-40",
                  )}
                  style={{ stroke: colour }}
                />
              ))}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-0.5 px-4 text-center">
              <span className="truncate text-caption text-muted-foreground">
                {hovered ? hovered.label : "Total Spend"}
              </span>
              <span className="tabular whitespace-nowrap text-body text-foreground">
                {money(hovered ? hovered.amount : total)}
              </span>
            </div>
          </div>
          <ul
            className="flex min-w-36 max-w-56 flex-1 flex-col"
            onPointerLeave={() => setHot(null)}
          >
            {arcs.map(({ slice, colour }) => (
              <li
                key={slice.label}
                onPointerEnter={() => setHot(slice.label)}
                className={cn(
                  "-mx-2 flex items-center gap-2 rounded-lg px-2 py-1 transition-colors duration-hover hover:bg-[var(--item-hover)]",
                  hot !== null && hot !== slice.label && "opacity-40",
                )}
              >
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-sm"
                  style={{ backgroundColor: colour }}
                />
                <span
                  className="min-w-0 flex-1 truncate text-body text-foreground"
                  title={slice.label}
                >
                  {slice.label}
                </span>
                <span className="tabular text-body text-muted-foreground">
                  {share(slice.amount)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}
