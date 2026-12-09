"use client";

/** The latest money to actually move on the chosen account. What is still waiting belongs to Pending Approval. */

import { formatMoney, formatShortDate, type Account, type Transaction } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { Panel, PanelEmpty, PanelHeader, PanelRow } from "./panel";

const SHOWN = 4;

export function RecentPanel({
  account,
  records,
  showAmounts,
  className,
}: {
  account: Account;
  records: Transaction[];
  showAmounts: boolean;
  className?: string;
}) {
  const latest = records
    .filter((t) => t.state === "completed")
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, SHOWN);

  return (
    <Panel className={className}>
      <PanelHeader title="Recent Transactions" href={`/business/transactions?account=${account.id}`} />
      {latest.length === 0 ? (
        <PanelEmpty text="No transactions on this account yet." />
      ) : (
        <ul className="flex flex-col">
          {latest.map((t) => {
            const credit = t.direction === "credit";
            return (
              <PanelRow
                key={t.id}
                href={`/business/transactions/${t.id}`}
                title={t.counterparty}
                meta={<span className="tabular">{formatShortDate(t.date)}</span>}
                figure={
                  <span className={cn("tabular", credit ? "text-success-text" : "text-foreground")}>
                    {credit ? "+ " : "− "}
                    {formatMoney(Math.abs(t.amount), t.currency, showAmounts)}
                  </span>
                }
              />
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
