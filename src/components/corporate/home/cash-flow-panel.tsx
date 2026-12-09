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
import { accountLabel } from "@/lib/account-label";
import { Bar, BarChart, CartesianGrid, XAxis } from "recharts";
import { toast } from "sonner";
import {
  ChevronDown,
  Download,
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
import { SimpleTooltip } from "@/components/ui/tooltip";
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
import { Panel, PanelEmpty } from "./panel";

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

/** Money in is smoke and money out is amber (designer, 2026-12-09): a pair, and neither is a status (CONSTITUTION §4). */
const CHART_CONFIG = {
  in: { label: "Money In", color: "var(--flow-out)" },
  out: { label: "Money Out", color: "var(--flow-in)" },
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
      <style>{`
        @keyframes flowBarGrow {
          from { transform: scaleY(0); opacity: 0.4; }
          to { transform: scaleY(1); opacity: 1; }
        }
      `}</style>
      <ChartContainer
        config={CHART_CONFIG}
        className="absolute inset-0 aspect-auto size-full"
      >
        <BarChart
          accessibilityLayer
          data={bars}
          margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
        >
          <defs>
            <linearGradient id="flowInGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="color-mix(in srgb, var(--color-in) 65%, white)" stopOpacity={1} />
              <stop offset="50%" stopColor="var(--color-in)" stopOpacity={1} />
              <stop offset="100%" stopColor="color-mix(in srgb, var(--color-in) 80%, #fde047)" stopOpacity={1} />
            </linearGradient>
            <linearGradient id="flowOutGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="color-mix(in srgb, var(--color-out) 65%, white)" stopOpacity={1} />
              <stop offset="50%" stopColor="var(--color-out)" stopOpacity={1} />
              <stop offset="100%" stopColor="color-mix(in srgb, var(--color-out) 80%, #60a5fa)" stopOpacity={1} />
            </linearGradient>
          </defs>
          <CartesianGrid
            vertical={false}
            stroke="var(--border)"
            strokeWidth={1}
            strokeDasharray="4 4"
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
            dataKey="out"
            stackId="flow"
            fill="var(--color-out)"
            maxBarSize={44}
            isAnimationActive={false}
            shape={(props: unknown) => {
              const { x, y, width, height, index, payload } = props as {
                x: number;
                y: number;
                width: number;
                height: number;
                index: number;
                payload?: FlowBar;
              };
              if (!height || height <= 0) return <g />;
              const gap = payload && payload.in > 0 ? 3 : 0;
              const h = Math.max(0, height - gap);
              const r = Math.min(6, width / 2, h / 2);
              return (
                <rect
                  x={x}
                  y={y + gap}
                  width={width}
                  height={h}
                  rx={r}
                  ry={r}
                  fill="url(#flowOutGrad)"
                  style={{
                    transformBox: "fill-box",
                    transformOrigin: "center bottom",
                    animation: `flowBarGrow 480ms cubic-bezier(0.22, 1, 0.36, 1) ${index * 45}ms both`,
                  }}
                />
              );
            }}
          />
          <Bar
            dataKey="in"
            stackId="flow"
            fill="var(--color-in)"
            maxBarSize={44}
            isAnimationActive={false}
            shape={(props: unknown) => {
              const { x, y, width, height, index } = props as {
                x: number;
                y: number;
                width: number;
                height: number;
                index: number;
              };
              if (!height || height <= 0) return <g />;
              const r = Math.min(6, width / 2, height / 2);
              return (
                <rect
                  x={x}
                  y={y}
                  width={width}
                  height={height}
                  rx={r}
                  ry={r}
                  fill="url(#flowInGrad)"
                  style={{
                    transformBox: "fill-box",
                    transformOrigin: "center bottom",
                    animation: `flowBarGrow 480ms cubic-bezier(0.22, 1, 0.36, 1) ${index * 45}ms both`,
                  }}
                />
              );
            }}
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
    exportCsv(flow.rows, `${accountLabel(account)} ${RANGE_LABEL[range]}`);
    toast.success("Export downloaded");
  };

  return (
    <Panel className={cn("gap-3", className)}>
      <div className="flex min-h-10 items-center justify-between gap-3">
        <h2 className="truncate text-body font-medium leading-none text-foreground sm:text-h4">
          Money Movement
        </h2>
        <div className="flex shrink-0 items-center gap-2">
          {view === "chart" && (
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
          )}
          {moved && view === "chart" && (
            <SimpleTooltip content="Export CSV">
              <button
                type="button"
                onClick={download}
                aria-label="Export CSV"
                className="flex size-9 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors duration-hover hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <Download size={16} aria-hidden="true" />
              </button>
            </SimpleTooltip>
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

      {view === "chart" && moved && (
        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
          <div className="flex items-baseline gap-2 whitespace-nowrap">
            <span className="text-caption text-muted-foreground">Net</span>
            <span className="tabular truncate text-body-lg text-foreground">
              {signed(net)}
            </span>
          </div>
          <div className="flex items-center gap-x-3 text-caption">
            <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: CHART_CONFIG.in.color }}
                aria-hidden="true"
              />
              <span className="text-muted-foreground">In</span>
              <span className="tabular text-foreground">{money(flow.totalIn)}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: CHART_CONFIG.out.color }}
                aria-hidden="true"
              />
              <span className="text-muted-foreground">Out</span>
              <span className="tabular text-foreground">{money(flow.totalOut)}</span>
            </span>
          </div>
        </div>
      )}

      {view === "table" ? (
        <BalanceBreakdown
          summary={balanceSummary(accounts, ledger, account.currency)}
          showAmounts={showAmounts}
        />
      ) : !moved ? (
        <PanelEmpty text="Nothing moved on this account in this period." />
      ) : (
        <FlowBars key={`${account.id}-${range}`} bars={flow.bars} monthly={monthly} money={money} />
      )}
    </Panel>
  );
}
