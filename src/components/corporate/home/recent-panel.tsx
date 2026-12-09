"use client";

/**
 * The latest money to actually move on the chosen account, drawn with the Transactions page's own row (designer,
 * 2026-12-09), so a payment looks the same here as on the page "View all" opens. What is still waiting is counted by
 * the task tiles above the grid, not listed here.
 */

import { useRouter } from "next/navigation";
import { TransactionRow } from "@/components/TransactionList";
import type { Account, Transaction } from "@/lib/mock-data";
import { Panel, PanelEmpty, PanelHeader } from "./panel";

/** As many as fill the panel's two rows without scrolling. */
const SHOWN = 6;

export function RecentPanel({
  account,
  records,
  className,
}: {
  account: Account;
  records: Transaction[];
  className?: string;
}) {
  const router = useRouter();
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
        <div className="-mx-2 flex flex-col sm:-mx-3">
          {latest.map((t) => (
            <TransactionRow key={t.id} t={t} onSelect={() => router.push(`/business/transactions/${t.id}`)} />
          ))}
        </div>
      )}
    </Panel>
  );
}
