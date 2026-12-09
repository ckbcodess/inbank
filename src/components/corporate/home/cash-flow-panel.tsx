"use client";

/**
 * Money in and out of the chosen account, drawn the way Mercury draws a balance (designer, 2026-12-09): one figure,
 * the period with its in and out totals beside it, then a single line of the running difference across the period.
 * Pointing at the line (or arrowing along it) puts that day in place of the period: the difference up to that day,
 * and what came in and went out on it.
 *
 * The second view is Balances (`balance-breakdown.tsx`): the totals across every account the person may see and what
 * is pending against them. It doesn't depend on the period, so the figure and the period row belong to the chart only.
 *
 * The figure is the difference, not the balance: the hero above already shows the balance, and a screen says each
 * thing once.
 */

import { useId, useState } from "react";
import { toast } from "sonner";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  LineChart,
  Table as TableIcon,
} from "@/components/ui/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { SPEND_RANGES, type SpendRange } from "@/lib/dashboard-insights";
import {
  balanceSummary,
  exportCsv,
  flowDays,
  flowFor,
  type FlowDay,
} from "@/lib/corporate/analytics";
import { formatMoney, type Account, type Transaction } from "@/lib/mock-data";
import { sumMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { BalanceBreakdown } from "./balance-breakdown";
import { Panel, PanelEmpty, PANEL_LINK } from "./panel";

const RANGE_LABEL: Record<SpendRange, string> = {
  "1w": "Last 7 days",
  "1m": "Last 30 days",
  "3m": "Last 3 months",
  "6m": "Last 6 months",
  "1y": "Last 12 months",
};

type View = "chart" | "table";

const utc = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Date(Date.parse(iso)).toLocaleDateString("en-GB", {
    ...options,
    timeZone: "UTC",
  });

/* The line's drawing box. The SVG stretches to the panel, so only the proportions matter. */
const W = 800;
const H = 240;
const PAD = 16;

/**
 * The running difference as a line that starts at zero (the period opens with nothing in or out yet) on a scale that
 * always holds zero, so a climb or a slide shows its real size. Heights are 0 at the top and 1 at the bottom; `zero`
 * is where the baseline sits. The curve is monotone: it never bends past a day's figure, so it can't invent a dip
 * below zero or a peak that didn't happen.
 */
function curve(values: number[]) {
  const all = [0, ...values];
  const min = Math.min(0, ...values);
  const range = Math.max(0, ...values) - min || 1;
  const y = (v: number) => H - PAD - ((v - min) / range) * (H - PAD * 2);
  const p = all.map((v, i) => ({ x: (i / (all.length - 1)) * W, y: y(v) }));
  // Fritsch–Carlson slopes: flat at a turn, eased where the next step would overshoot.
  const d = p.slice(1).map((q, i) => (q.y - p[i].y) / (q.x - p[i].x));
  const m = p.map((_, i) =>
    i === 0
      ? d[0]
      : i === p.length - 1
        ? d[i - 1]
        : d[i - 1] * d[i] <= 0
          ? 0
          : (d[i - 1] + d[i]) / 2,
  );
  d.forEach((di, i) => {
    if (di === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      return;
    }
    const a = m[i] / di;
    const b = m[i + 1] / di;
    const s = a * a + b * b;
    if (s > 9) {
      m[i] = (3 / Math.sqrt(s)) * a * di;
      m[i + 1] = (3 / Math.sqrt(s)) * b * di;
    }
  });
  let line = `M ${p[0].x.toFixed(2)} ${p[0].y.toFixed(2)}`;
  for (let i = 0; i < p.length - 1; i++) {
    const t = (p[i + 1].x - p[i].x) / 3;
    line += ` C ${(p[i].x + t).toFixed(2)} ${(p[i].y + m[i] * t).toFixed(2)}, ${(p[i + 1].x - t).toFixed(2)} ${(p[i + 1].y - m[i + 1] * t).toFixed(2)}, ${p[i + 1].x.toFixed(2)} ${p[i + 1].y.toFixed(2)}`;
  }
  const zero = y(0);
  return {
    line,
    // Filled between the line and zero, not down to the floor, so the shaded area is the money itself.
    area: `${line} L ${W} ${zero.toFixed(2)} L 0 ${zero.toFixed(2)} Z`,
    zero: zero / H,
    /** One per day: the leading zero is the start of the period, not a day. */
    points: p.slice(1).map((q) => ({ x: q.x / W, y: q.y / H })),
  };
}

/** What came in and what went out, each behind its arrow. */
function InOut({ moneyIn, moneyOut }: { moneyIn: string; moneyOut: string }) {
  return (
    <span className="flex shrink-0 items-center gap-4 text-body text-foreground">
      <span className="tabular flex items-center gap-1" title="Money in">
        <ArrowUpRight
          size={16}
          aria-hidden="true"
          className="text-muted-foreground"
        />
        <span className="sr-only">Money in</span>
        {moneyIn}
      </span>
      <span className="tabular flex items-center gap-1" title="Money out">
        <ArrowDownRight
          size={16}
          aria-hidden="true"
          className="text-muted-foreground"
        />
        <span className="sr-only">Money out</span>
        {moneyOut}
      </span>
    </span>
  );
}

function FlowLine({
  days,
  picked,
  onPick,
  monthly,
}: {
  days: FlowDay[];
  picked: number | null;
  onPick: (index: number | null) => void;
  /** Long periods name months on the axis; short ones name days. */
  monthly: boolean;
}) {
  const gradient = useId();
  if (!days.length) return null;
  const last = days.length - 1;
  const { line, area, zero, points } = curve(days.map((d) => d.net));
  // The left edge is the start of the period; day i sits at (i + 1) / days across.
  const dayAt = (share: number) =>
    Math.min(last, Math.max(0, Math.round(share * days.length) - 1));
  const ticks = [0, 1, 2, 3, 4].map((k) => days[dayAt(k / 4)]);
  const at =
    picked === null
      ? null
      : { x: points[picked].x * 100, y: points[picked].y * 100 };

  const fromPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    onPick(dayAt((e.clientX - box.left) / box.width));
  };
  const fromKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const next =
      e.key === "ArrowLeft"
        ? (picked ?? last + 1) - 1
        : e.key === "ArrowRight"
          ? (picked ?? -1) + 1
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? last
              : undefined;
    if (e.key === "Escape") onPick(null);
    if (next === undefined) return;
    e.preventDefault();
    onPick(Math.min(last, Math.max(0, next)));
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div
        tabIndex={0}
        role="group"
        aria-label="The difference day by day. Use the arrow keys to read each day."
        onPointerMove={fromPointer}
        onPointerDown={fromPointer}
        onPointerLeave={() => onPick(null)}
        onKeyDown={fromKey}
        onBlur={() => onPick(null)}
        className="relative min-h-32 flex-1 cursor-crosshair touch-pan-y rounded-lg outline-none focus-visible:ring-1 focus-visible:ring-ring"
      >
        {/* Zero: above it more has come in than gone out since the period began, below it the opposite. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 h-px bg-border"
          style={{ top: `${zero * 100}%` }}
        />
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          className="absolute inset-0 size-full text-foreground/75"
        >
          <defs>
            <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity="0.14" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={area} fill={`url(#${gradient})`} />
          <path
            d={line}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {at && (
          <>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 w-px -translate-x-1/2 bg-foreground/40"
              style={{ left: `${at.x}%`, top: `${at.y}%` }}
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-foreground bg-panel"
              style={{ left: `${at.x}%`, top: `${at.y}%` }}
            />
          </>
        )}
      </div>
      <div
        aria-hidden="true"
        className="tabular flex justify-between gap-2 text-caption text-muted-foreground"
      >
        {ticks.map((d, i) => (
          <span key={`${d.date}-${i}`}>
            {utc(
              d.date,
              monthly ? { month: "short" } : { day: "numeric", month: "short" },
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

export function CashFlowPanel({
  account,
  accounts,
  ledger,
  records,
  today,
  showAmounts,
  className,
}: {
  account: Account;
  /** Every account the person may see, for the balances view. */
  accounts: Account[];
  /** Every business row the person can see, for what is pending against those accounts. */
  ledger: Transaction[];
  /** The chosen account's rows, for the chart. */
  records: Transaction[];
  today: string;
  showAmounts: boolean;
  className?: string;
}) {
  const [range, setRange] = useState<SpendRange>("6m");
  const [view, setView] = useState<View>("chart");
  const [picked, setPicked] = useState<number | null>(null);
  const flow = flowFor(records, today, range);
  const days = flowDays(flow, today);
  const moved = flow.totalIn > 0 || flow.totalOut > 0;
  const day = picked === null || view !== "chart" ? undefined : days[picked];
  const money = (amount: number) =>
    formatMoney(amount, account.currency, showAmounts);
  // A sign says which way the difference went; with amounts hidden it would give that away, so it goes too.
  const signed = (amount: number) =>
    !showAmounts || amount === 0
      ? money(Math.abs(amount))
      : `${amount < 0 ? "−" : "+"} ${money(Math.abs(amount))}`;
  const net = sumMoney([flow.totalIn, -flow.totalOut]);

  const download = () => {
    exportCsv(flow.rows, `${account.name} ${RANGE_LABEL[range]}`);
    toast.success("Export downloaded");
  };

  return (
    <Panel className={cn("gap-3", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-3">
          <h2 className="truncate text-body font-medium leading-none text-foreground sm:text-h4">
            Money In and Out
          </h2>
          {moved && view === "chart" && (
            <span className="tabular truncate text-body-lg text-foreground">
              {signed(day ? day.net : net)}
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-4">
          {moved && view === "chart" && (
            <button type="button" onClick={download} className={PANEL_LINK}>
              Export
            </button>
          )}
          <SegmentedControl
            aria-label="View"
            value={view}
            onChange={(next) => {
              setView(next);
              setPicked(null);
            }}
            options={[
              {
                value: "chart",
                label: "Chart",
                icon: <LineChart size={16} aria-hidden="true" />,
              },
              {
                value: "table",
                label: "Balances",
                icon: <TableIcon size={16} aria-hidden="true" />,
              },
            ]}
          />
        </div>
      </div>

      {view === "chart" && (
        <div className="flex min-h-6 flex-wrap items-center justify-between gap-x-4 gap-y-1">
          {day ? (
            <span className="tabular text-body text-foreground">
              {utc(day.date, {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </span>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger className="-mx-1 flex cursor-pointer items-center gap-1 rounded-lg px-1 text-body text-foreground outline-none transition-colors duration-hover hover:bg-muted focus-visible:ring-1 focus-visible:ring-ring">
                {RANGE_LABEL[range]}
                <ChevronDown
                  size={16}
                  aria-hidden="true"
                  className="text-muted-foreground"
                />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                sideOffset={6}
                className="w-48 p-2"
              >
                <DropdownMenuRadioGroup
                  value={range}
                  onValueChange={(next) => {
                    setRange(next as SpendRange);
                    setPicked(null);
                  }}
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
          )}
          {moved && (
            <InOut
              moneyIn={money(day ? day.in : flow.totalIn)}
              moneyOut={money(day ? day.out : flow.totalOut)}
            />
          )}
        </div>
      )}
      <span className="sr-only" aria-live="polite">
        {day
          ? `${utc(day.date, { day: "numeric", month: "long" })}: ${money(day.in)} in, ${money(day.out)} out`
          : ""}
      </span>

      {view === "table" ? (
        <BalanceBreakdown
          summary={balanceSummary(accounts, ledger, account.currency)}
          showAmounts={showAmounts}
        />
      ) : !moved ? (
        <PanelEmpty text="Nothing moved on this account in this period." />
      ) : (
        <FlowLine
          days={days}
          picked={picked}
          onPick={setPicked}
          monthly={range === "6m" || range === "1y"}
        />
      )}
    </Panel>
  );
}
