"use client";

/**
 * Money In and Out's second view (designer, 2026-12-09, after Mercury's balance card): the current and available
 * totals across every account the person may see in one currency, then what is pending against them. Label and value
 * rows, no table. The lines under Total available are what hasn't left yet; Pending deposits is what is coming in.
 */

import type { BalanceSummary } from "@/lib/corporate/analytics";
import { formatMoney } from "@/lib/mock-data";
import { cn } from "@/lib/utils";

function Row({ label, value, sub = false }: { label: string; value: string; sub?: boolean }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4", sub ? "pl-6 text-caption text-muted-foreground" : "text-body text-foreground")}>
      <dt className="min-w-0 truncate">{label}</dt>
      <dd className="tabular shrink-0">{value}</dd>
    </div>
  );
}

export function BalanceBreakdown({ summary, showAmounts }: { summary: BalanceSummary; showAmounts: boolean }) {
  const money = (amount: number) => formatMoney(amount, summary.currency, showAmounts);
  const n = summary.accounts.length;

  return (
    <div className="flex min-h-0 flex-1 flex-col justify-between gap-4">
      <dl className="flex flex-col gap-3">
        <Row label="Total current" value={money(summary.current)} />
        <div className="flex flex-col gap-2">
          <Row label="Total available" value={money(summary.available)} />
          <Row label="Pending transfers" value={money(summary.pendingOut)} sub />
          <Row label="Waiting for approval" value={money(summary.awaitingApproval)} sub />
        </div>
        <Row label="Pending deposits" value={money(summary.pendingIn)} />
      </dl>
      <div className="flex flex-col gap-1 border-t border-border pt-3 text-caption leading-relaxed text-muted-foreground">
        <p>
          {n === 1
            ? `Your ${summary.currency} account. Available is what you can pay out now; pending transfers and payments waiting for approval haven't left yet.`
            : `Across the ${n} ${summary.currency} accounts you can see. Available is what you can pay out now; pending transfers and payments waiting for approval haven't left yet.`}
        </p>
        {summary.otherCurrency.length > 0 && (
          <p>
            {summary.otherCurrency.length === 1
              ? `${summary.otherCurrency[0].name} is in ${summary.otherCurrency[0].currency} and isn't included.`
              : `${summary.otherCurrency.length} accounts in other currencies aren't included.`}
          </p>
        )}
      </div>
    </div>
  );
}
