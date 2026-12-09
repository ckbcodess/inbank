"use client";

/** Where the chosen account's money went, by category: the same half-ring as personal banking's, over its own rows. */

import { SpendsRadialChart } from "@/components/charts/SpendsRadialChart";
import { spendByRangeForProfile } from "@/lib/dashboard-insights";
import type { Account, Transaction } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { Panel, PanelEmpty, PanelHeader } from "./panel";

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
  const settled = records.filter((t) => t.state === "completed");
  const byRange = spendByRangeForProfile("CORPORATE", account.id, settled);
  const href = `/business/transactions?account=${account.id}`;

  if (Object.values(byRange).every((b) => b.total <= 0)) {
    return (
      <Panel className={className}>
        <PanelHeader title="Spend by Category" href={href} />
        <PanelEmpty text="No spending on this account yet." />
      </Panel>
    );
  }

  return (
    <SpendsRadialChart
      title="Spend by Category"
      lead="Spent"
      currency={account.currency}
      byRange={byRange}
      showAmounts={showAmounts}
      href={href}
      // The chart is 260px tall on its own; here it stretches to the row, level with Money In and Out beside it.
      className={cn("h-auto min-w-0 rounded-3xl", className)}
    />
  );
}
