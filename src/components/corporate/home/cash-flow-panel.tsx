"use client";

/**
 * Money in and out of the chosen account, as bars over the chosen period, with the export beside it. Pointing at (or
 * tabbing to) a pair of bars puts that period's figures in place of the totals.
 */

import { useState } from "react";
import { toast } from "sonner";
import { RangePills } from "@/components/ui/range-pills";
import { SPEND_RANGES, type SpendRange } from "@/lib/dashboard-insights";
import { exportCsv, flowFor } from "@/lib/corporate/analytics";
import { formatMoney, type Account, type Transaction } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { Panel, PanelEmpty, PanelHeader, PANEL_LINK } from "./panel";

function Figure({ label, value, swatch }: { label: string; value: string; swatch: string }) {
  return (
    <span className="flex min-w-0 flex-col">
      <span className="flex items-center gap-2 text-caption text-muted-foreground">
        <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", swatch)} />
        {label}
      </span>
      <span className="tabular truncate text-body text-foreground sm:text-h4">{value}</span>
    </span>
  );
}

export function CashFlowPanel({
  account,
  records,
  today,
  showAmounts,
  className,
}: {
  account: Account;
  records: Transaction[];
  today: string;
  showAmounts: boolean;
  className?: string;
}) {
  const [range, setRange] = useState<SpendRange>("6m");
  const [picked, setPicked] = useState<number | null>(null);
  const flow = flowFor(records, today, range);
  const bar = picked === null ? undefined : flow.bars[picked];
  const peak = Math.max(0, ...flow.bars.flatMap((b) => [b.in, b.out]));
  const money = (amount: number) => formatMoney(amount, account.currency, showAmounts);
  // Few bars can each be named; many would collide, so only the ends are.
  const everyLabel = flow.bars.length <= 12;

  const download = () => {
    exportCsv(flow.rows, `${account.name} ${range}`);
    toast.success("Export downloaded");
  };

  return (
    <Panel className={className}>
      <PanelHeader
        title="Money In and Out"
        action={
          flow.rows.length > 0 && (
            <button type="button" onClick={download} className={cn(PANEL_LINK, "shrink-0")}>
              Export
            </button>
          )
        }
      />
      {peak <= 0 ? (
        <PanelEmpty text="Nothing moved on this account in this period." />
      ) : (
        <>
          <div className="flex items-end gap-8">
            <Figure label="Money out" value={money(bar ? bar.out : flow.totalOut)} swatch="bg-primary" />
            <Figure label="Money in" value={money(bar ? bar.in : flow.totalIn)} swatch="bg-muted-foreground/40" />
            {bar && <span className="ml-auto shrink-0 text-caption text-muted-foreground">{bar.label}</span>}
          </div>
          <div className="flex min-h-0 flex-1 items-stretch gap-1" onMouseLeave={() => setPicked(null)}>
            {flow.bars.map((b, i) => (
              <button
                key={b.from}
                type="button"
                onMouseEnter={() => setPicked(i)}
                onFocus={() => setPicked(i)}
                onBlur={() => setPicked(null)}
                aria-label={`${b.label}: ${money(b.out)} out, ${money(b.in)} in`}
                className={cn(
                  "flex h-full min-w-0 flex-1 cursor-pointer items-end justify-center gap-0.5 rounded-sm outline-none transition-opacity duration-hover focus-visible:ring-1 focus-visible:ring-ring",
                  picked !== null && picked !== i && "opacity-40",
                )}
              >
                {[
                  { value: b.out, fill: "bg-primary" },
                  { value: b.in, fill: "bg-muted-foreground/40" },
                ].map((s) => (
                  <span
                    key={s.fill}
                    aria-hidden="true"
                    className={cn("w-full max-w-3 rounded-t-sm transition-[height] duration-reveal ease-settle", s.fill)}
                    style={{ height: `${(s.value / peak) * 100}%`, minHeight: s.value > 0 ? 2 : 0 }}
                  />
                ))}
              </button>
            ))}
          </div>
          <div aria-hidden="true" className="flex justify-between gap-1 text-caption text-muted-foreground">
            {(everyLabel ? flow.bars : [flow.bars[0], flow.bars[flow.bars.length - 1]]).map((b) => (
              <span key={b.from} className={cn("tabular truncate", everyLabel && "min-w-0 flex-1 text-center")}>
                {b.label}
              </span>
            ))}
          </div>
        </>
      )}
      <RangePills
        aria-label="Period"
        options={SPEND_RANGES}
        value={range}
        onChange={(next) => {
          setRange(next);
          setPicked(null);
        }}
        className="mt-auto"
      />
    </Panel>
  );
}
