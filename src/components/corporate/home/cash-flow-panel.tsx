"use client";

/**
 * Money Movement: money in and out of the chosen account as paired bars (designer, 2026-12-09, in place of Mercury's running line,
 * which only climbed and said nothing): one pair per period, money in beside money out, on one scale from zero. The
 * figure is the difference across the range, with the range and its in and out totals beside it. Pointing at a pair
 * shows that period in a tooltip: what came in, what went out and the difference. Recharts, as the personal cash-flow
 * chart is, with the same two categorical colours.
 *
 * The second view is Balances (`balance-breakdown.tsx`): the totals across every account the person may see and what
 * is pending against them. It doesn't depend on the period, so the figure and the period row belong to the chart only.
 *
 * The figure is the difference, not the balance: the hero above already shows the balance, and a screen says each
 * thing once.
 */

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, XAxis } from "recharts";
import { toast } from "sonner";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  BarChart3,
  Table as TableIcon,
} from "@/components/ui/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ChartContainer,
  ChartTooltip,
  type ChartConfig,
} from "@/components/ui/chart";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { SPEND_RANGES, type SpendRange } from "@/lib/dashboard-insights";
import {
  balanceSummary,
  exportCsv,
  flowFor,
  type FlowBar,
} from "@/lib/corporate/analytics";
import { formatMoney, type Account, type Transaction } from "@/lib/mock-data";
import { sumMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { BalanceBreakdown } from "./balance-breakdown";
import { Panel, PanelEmpty, PANEL_LINK } from "./panel";

export const RANGE_LABEL: Record<SpendRange, string> = {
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

/** What came in and what went out, each behind an arrow in its own colour. */
function Totals({ moneyIn, moneyOut }: { moneyIn: string; moneyOut: string }) {
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-1 text-body text-foreground">
      <span className="tabular flex items-center gap-1" title="Money in">
        <ArrowUpRight
          size={16}
          aria-hidden="true"
          style={{ color: "var(--flow-in)" }}
        />
        <span className="sr-only">Money in</span>
        {moneyIn}
      </span>
      <span className="tabular flex items-center gap-1" title="Money out">
        <ArrowDownRight
          size={16}
          aria-hidden="true"
          style={{ color: "var(--flow-out)" }}
        />
        <span className="sr-only">Money out</span>
        {moneyOut}
      </span>
    </span>
  );
}

/** Which colour is which, for the bars below. */
function Legend() {
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center gap-4 text-body text-foreground"
    >
      {(["in", "out"] as const).map((key) => (
        <span key={key} className="flex items-center gap-2">
          <span
            className="size-2 rounded-full"
            style={{ backgroundColor: CHART_CONFIG[key].color }}
          />
          {CHART_CONFIG[key].label}
        </span>
      ))}
    </span>
  );
}

/** Money in is smoke and money out is amber (designer, 2026-12-09): a pair, and neither is a status (CONSTITUTION §4). */
const CHART_CONFIG = {
  in: { label: "Money In", color: "var(--flow-in)" },
  out: { label: "Money Out", color: "var(--flow-out)" },
} satisfies ChartConfig;

/** The name of one bar's period, for the tooltip. */
function barTitle(bar: FlowBar, monthly: boolean): string {
  if (monthly) return utc(bar.from, { month: "long", year: "numeric" });
  if (bar.from === bar.to)
    return utc(bar.from, { weekday: "long", day: "numeric", month: "long" });
  return `${utc(bar.from, { day: "numeric", month: "short" })} – ${utc(bar.to, { day: "numeric", month: "short" })}`;
}

function FlowTooltip({
  active,
  payload,
  title,
  money,
}: {
  active?: boolean;
  payload?: { payload?: FlowBar }[];
  title: (bar: FlowBar) => string;
  money: (amount: number) => string;
}) {
  const bar = payload?.[0]?.payload;
  if (!active || !bar) return null;
  return (
    <div className="min-w-38 rounded-lg border border-border/50 bg-background px-2 py-2 shadow-xl">
      <div className="tabular text-caption text-foreground">{title(bar)}</div>
      <dl className="mt-2 grid gap-2">
        {(["in", "out"] as const).map((key) => (
          <div key={key} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-sm"
              style={{ backgroundColor: CHART_CONFIG[key].color }}
            />
            <dt className="flex-1 text-caption text-muted-foreground">
              {CHART_CONFIG[key].label}
            </dt>
            <dd className="tabular text-caption text-foreground">
              {money(bar[key])}
            </dd>
          </div>
        ))}
        <div className="mt-0.5 flex items-center gap-2 border-t border-border/60 pt-2">
          <dt className="flex-1 text-caption text-muted-foreground">Net</dt>
          <dd className="tabular text-caption text-foreground">
            {money(sumMoney([bar.in, -bar.out]))}
          </dd>
        </div>
      </dl>
    </div>
  );
}

/**
 * One pair of columns per period, in beside out, on one scale from zero so a column's height is its real size. Grouped
 * rather than stacked, as the personal cash-flow chart is: the job is comparing two amounts, and stacking would start
 * "out" from a moving baseline.
 */
function FlowBars({
  bars,
  monthly,
  money,
}: {
  bars: FlowBar[];
  monthly: boolean;
  money: (amount: number) => string;
}) {
  return (
    <div className="relative h-48 min-h-48 flex-1">
      <ChartContainer
        config={CHART_CONFIG}
        className="absolute inset-0 aspect-auto size-full"
      >
        <BarChart
          accessibilityLayer
          data={bars}
          margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
          barGap={8}
        >
          <CartesianGrid
            vertical={false}
            stroke="var(--border)"
            strokeWidth={1}
          />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tickMargin={10}
            minTickGap={4}
            fontSize={12}
          />
          <ChartTooltip
            cursor={{ fill: "var(--muted)", opacity: 0.5 }}
            content={
              <FlowTooltip
                title={(bar) => barTitle(bar, monthly)}
                money={money}
              />
            }
          />
          <Bar
            dataKey="in"
            fill="var(--color-in)"
            radius={[4, 4, 0, 0]}
            maxBarSize={40}
          />
          <Bar
            dataKey="out"
            fill="var(--color-out)"
            radius={[4, 4, 0, 0]}
            maxBarSize={40}
          />
        </BarChart>
      </ChartContainer>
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
  const flow = flowFor(records, today, range);
  const moved = flow.totalIn > 0 || flow.totalOut > 0;
  const monthly = range === "6m" || range === "1y";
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
      <div className="flex min-h-10 items-center justify-between gap-3">
        <h2 className="truncate text-body font-medium leading-none text-foreground sm:text-h4">
          Money Movement
        </h2>
        <div className="flex shrink-0 items-center gap-4">
          {moved && view === "chart" && (
            <button type="button" onClick={download} className={PANEL_LINK}>
              Export
            </button>
          )}
          <SegmentedControl
            aria-label="View"
            value={view}
            onChange={setView}
            options={[
              {
                value: "chart",
                label: "Chart",
                icon: <BarChart3 size={16} aria-hidden="true" />,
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
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            {moved ? (
              <span className="tabular truncate text-body-lg text-foreground">
                {signed(net)}
              </span>
            ) : (
              <span />
            )}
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
                align="end"
                sideOffset={6}
                className="w-48 p-2"
              >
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
          {moved && (
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <Totals
                moneyIn={money(flow.totalIn)}
                moneyOut={money(flow.totalOut)}
              />
              <Legend />
            </div>
          )}
        </>
      )}

      {view === "table" ? (
        <BalanceBreakdown
          summary={balanceSummary(accounts, ledger, account.currency)}
          showAmounts={showAmounts}
        />
      ) : !moved ? (
        <PanelEmpty text="Nothing moved on this account in this period." />
      ) : (
        <FlowBars bars={flow.bars} monthly={monthly} money={money} />
      )}
    </Panel>
  );
}
