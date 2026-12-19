"use client";

/**
 * What is about to leave the chosen account (designer, 2026-12-09, in place of Spend by Category): the scheduled
 * payments for utility bills, rent and everything else, soonest first. It follows the account in the hero, as Money
 * Movement does, because a scheduled payment leaves one account and only that account's balance can cover it.
 *
 * A row opens that scheduled payment, and "Manage" opens the account's list, for people who can start payments (an
 * Authoriser or Viewer can't pause or cancel one, so for them the rows are plain). Both follow `STANDING_ORDERS_OPEN`.
 * The line under the rows is the company's own total for the next 30 days, from the same payments.
 */

import Link from "next/link";
import { Home, Receipt, Zap } from "@/components/ui/icons";
import { STANDING_ORDERS_OPEN } from "@/lib/launch";
import { scheduledOutflow, upcomingPayments, type UpcomingPayment } from "@/lib/dashboard-insights";
import { formatMoney, type Account } from "@/lib/mock-data";
import { dayLabel } from "@/lib/standing-display";
import { Panel, PanelEmpty, PanelHeader } from "./panel";
import { FluidHoverList } from "@/components/ui/fluid-hover";

const MAX_ROWS = 5;
const OUTFLOW_DAYS = 30;

const KIND: Record<UpcomingPayment["purpose"], { label: string; Icon: typeof Zap }> = {
  utility: { label: "Utility bill", Icon: Zap },
  rent: { label: "Rent", Icon: Home },
  other: { label: "Miscellaneous", Icon: Receipt },
};

export function UpcomingPanel({
  account,
  today,
  showAmounts,
  manage,
  className,
}: {
  account: Account;
  /** The business's own latest day, so the dates roll forward from the same clock as the graphs. */
  today: string;
  showAmounts: boolean;
  /** This person can open and change scheduled payments. */
  manage: boolean;
  className?: string;
}) {
  const open = STANDING_ORDERS_OPEN && manage;
  const rows = upcomingPayments(account.id, today, MAX_ROWS);
  const outflow = scheduledOutflow(account.id, today, OUTFLOW_DAYS);
  const header = (
    <PanelHeader
      className="min-h-10"
      title="Upcoming Payments"
      {...(open ? { href: `/business/payments/standing?account=${account.id}`, cta: "Manage" } : {})}
    />
  );

  if (rows.length === 0) {
    return (
      <Panel className={className}>
        {header}
        <PanelEmpty text="Nothing scheduled from this account." />
      </Panel>
    );
  }

  return (
    <Panel className={className}>
      {header}
      <FluidHoverList className="flex flex-col">
        {rows.map((p) => {
          const { label, Icon } = KIND[p.purpose];
          const row = (
            <>
              <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                <Icon size={16} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-body text-foreground" translate="no">{p.payee}</span>
                <span className="truncate text-caption text-muted-foreground">{`${label} · ${p.frequencyLabel}`}</span>
              </span>
              <span className="flex shrink-0 flex-col items-end">
                <span className="tabular text-body text-foreground">{formatMoney(p.amount, p.currency, showAmounts)}</span>
                <span className="tabular text-caption text-muted-foreground">{dayLabel(p.date)}</span>
              </span>
            </>
          );
          return (
            <li key={p.id} className="-mx-2">
              {open ? (
                <Link
                  href={`/business/payments/standing/${p.id}`}
                  className="flex items-center gap-3 rounded-xl px-2 py-2"
                >
                  {row}
                </Link>
              ) : (
                <div className="flex items-center gap-3 px-2 py-2">{row}</div>
              )}
            </li>
          );
        })}
      </FluidHoverList>
      {outflow > 0 && (
        <div className="mt-auto flex items-baseline justify-between gap-3 border-t border-border pt-3">
          <span className="text-caption text-muted-foreground">{`Leaves this account in the next ${OUTFLOW_DAYS} days`}</span>
          <span className="tabular text-body font-medium text-foreground">{formatMoney(outflow, account.currency, showAmounts)}</span>
        </div>
      )}
    </Panel>
  );
}
