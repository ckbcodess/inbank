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
import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from "recharts";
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

function formatCompact(value: number): string {
  if (value === 0) return "0";
  const abs = Math.abs(value);
  if (abs >= 1_000_000) {
    const m = value / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (abs >= 1_000) {
    const k = value / 1_000;
    return `${Number.isInteger(k) ? k : k.toFixed(0)}k`;
  }
  return String(Math.round(value));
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
  const net = sumMoney([bar.in, -bar.out]);
  return (
    <div className="min-w-44 rounded-xl border border-border/70 bg-modal px-3 py-2.5 shadow-lg">
      <div className="tabular text-caption font-medium text-foreground">
        {title(bar)}
      </div>
      <dl className="mt-2 grid gap-1.5">
        {(["in", "out"] as const).map((key) => (
          <div key={key} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-[2px]"
              style={{ backgroundColor: CHART_CONFIG[key].color }}
            />
            <dt className="flex-1 text-caption text-muted-foreground">
              {CHART_CONFIG[key].label}
            </dt>
            <dd className="tabular text-caption font-medium text-foreground">
              {money(bar[key])}
            </dd>
          </div>
        ))}
        <div className="mt-1 flex items-center gap-2 border-t border-border/60 pt-2">
          <dt className="flex-1 text-caption text-muted-foreground">Net</dt>
          <dd className="tabular text-caption font-medium text-foreground">
            {net < 0 ? "−" : net > 0 ? "+" : ""}
            {net !== 0 ? " " : ""}
            {money(Math.abs(net))}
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
  showAmounts,
}: {
  bars: FlowBar[];
  monthly: boolean;
  money: (amount: number) => string;
  showAmounts: boolean;
}) {
  const [hovered, setHovered] = useState<number | null>(null);

  return (
    <div className="relative mt-2 h-52 min-h-52 flex-1">
      <style>{`
        @keyframes flowBarGrow {
          from { transform: scaleY(0); opacity: 0.3; }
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
          barGap={4}
          barCategoryGap="28%"
          margin={{ top: 10, right: 4, bottom: 2, left: 0 }}
          onMouseMove={(state) => {
            const idx =
              typeof state?.activeTooltipIndex === "number"
                ? state.activeTooltipIndex
                : null;
            setHovered(idx);
          }}
          onMouseLeave={() => setHovered(null)}
        >
          <defs>
            <linearGradient id="flowInGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--amber-300)" stopOpacity={1} />
              <stop offset="50%" stopColor="var(--amber-400)" stopOpacity={1} />
              <stop offset="100%" stopColor="var(--amber-500)" stopOpacity={1} />
            </linearGradient>
            <linearGradient id="flowOutGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="color-mix(in srgb, var(--color-out) 45%, var(--blue-400))" stopOpacity={1} />
              <stop offset="50%" stopColor="var(--color-out)" stopOpacity={1} />
              <stop offset="100%" stopColor="color-mix(in srgb, var(--color-out) 65%, var(--smoke-700))" stopOpacity={1} />
            </linearGradient>
          </defs>
          <CartesianGrid
            vertical={false}
            stroke="var(--border)"
            strokeOpacity={0.7}
            strokeWidth={1}
            strokeDasharray="3 3"
          />
          {showAmounts && (
            <YAxis
              tickLine={false}
              axisLine={false}
              width={42}
              tickCount={4}
              tickFormatter={formatCompact}
              tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
              className="tabular"
            />
          )}
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={{ stroke: "var(--border)", strokeWidth: 1 }}
            tickMargin={10}
            minTickGap={4}
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
          />
          <ChartTooltip
            cursor={{ fill: "var(--muted)", opacity: 0.35, radius: 8 }}
            content={
              <FlowTooltip
                title={(bar) => barTitle(bar, monthly)}
                money={money}
              />
            }
          />
          <Bar
            dataKey="in"
            fill="url(#flowInGrad)"
            maxBarSize={24}
            radius={[5, 5, 0, 0]}
            isAnimationActive={false}
          >
            {bars.map((entry, index) => (
              <Cell
                key={`in-${entry.from}`}
                fill="url(#flowInGrad)"
                style={{
                  opacity: hovered === null || hovered === index ? 1 : 0.35,
                  transition: `opacity var(--dur-hover) var(--ease-in-out)`,
                  transformBox: "fill-box",
                  transformOrigin: "center bottom",
                  animation: `flowBarGrow var(--dur-move) var(--ease-settle) ${index * 40}ms both`,
                }}
              />
            ))}
          </Bar>
          <Bar
            dataKey="out"
            fill="url(#flowOutGrad)"
            maxBarSize={24}
            radius={[5, 5, 0, 0]}
            isAnimationActive={false}
          >
            {bars.map((entry, index) => (
              <Cell
                key={`out-${entry.from}`}
                fill="url(#flowOutGrad)"
                style={{
                  opacity: hovered === null || hovered === index ? 1 : 0.35,
                  transition: `opacity var(--dur-hover) var(--ease-in-out)`,
                  transformBox: "fill-box",
                  transformOrigin: "center bottom",
                  animation: `flowBarGrow var(--dur-move) var(--ease-settle) ${index * 40 + 30}ms both`,
                }}
              />
            ))}
          </Bar>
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
        <h2 className="truncate text-body font-medium text-foreground sm:text-h4">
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
            <span className="tabular truncate text-figure text-foreground">
              {signed(net)}
            </span>
          </div>
          <div className="flex items-center gap-x-3 text-caption">
            <span className="flex shrink-0 items-center gap-2 whitespace-nowrap">
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: CHART_CONFIG.in.color }}
                aria-hidden="true"
              />
              <span className="text-muted-foreground">In</span>
              <span className="tabular text-foreground">{money(flow.totalIn)}</span>
            </span>
            <span className="flex shrink-0 items-center gap-2 whitespace-nowrap">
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
        <FlowBars key={`${account.id}-${range}`} bars={flow.bars} monthly={monthly} money={money} showAmounts={showAmounts} />
      )}
    </Panel>
  );
}
