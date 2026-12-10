"use client";

/**
 * What is waiting to leave the chosen account, against what the account holds: one bar is the whole queue, the dark part
 * is what the balance covers and the amber part is what it can't. An Authoriser also sees how much more
 * can be released today; the person who prepared payments (or a Viewer) sees which ones are waiting.
 */

import { formatMoney, type Account, type Transaction } from "@/lib/mock-data";
import { transactionHref, type ApprovalItem } from "@/lib/corporate/approvals";
import { dailyRoomLeft } from "@/lib/corporate/controls";
import { roundMoney, sumMoney } from "@/lib/money";
import { Panel, PanelEmpty, PanelHeader, PanelRow } from "./panel";

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-body text-muted-foreground">{label}</dt>
      <dd className="tabular text-body text-foreground">{value}</dd>
    </div>
  );
}

export function PendingPanel({
  account,
  items,
  records,
  approver,
  mine,
  limit,
  showAmounts,
  className,
}: {
  account: Account;
  items: ApprovalItem[];
  records: Transaction[];
  approver: boolean;
  /** The list is only what this person submitted. */
  mine: boolean;
  /** The Authoriser's limit for one payment. */
  limit?: number;
  showAmounts: boolean;
  className?: string;
}) {
  const money = (amount: number) => formatMoney(amount, account.currency, showAmounts);
  const waiting = sumMoney(items.map((i) => i.amount));
  const short = roundMoney(waiting - account.available);
  const covered = Math.min(waiting, Math.max(0, account.available));
  const coveredShare = waiting > 0 ? covered / waiting : 1;
  const count = items.length === 1 ? (mine ? "1 of yours waiting" : "1 payment waiting") : mine ? `${items.length} of yours waiting` : `${items.length} payments waiting`;
  const history = `/business/transactions?account=${account.id}`;

  return (
    <Panel className={className}>
      <PanelHeader title="Pending Approval" href={approver ? "/business/tasks?kind=approval" : history} />
      {items.length === 0 ? (
        <PanelEmpty text="Nothing is waiting for approval." />
      ) : (
        <>
          <div className="flex flex-col">
            <span className="tabular truncate text-body-lg text-foreground">{money(waiting)}</span>
            <span className="tabular text-caption text-muted-foreground">{count}</span>
          </div>
          <div className="flex flex-col gap-2">
            {/* The bar is the queue. Dark is what the balance covers; amber is the part it can't. */}
            <div aria-hidden="true" className="flex h-3 gap-0.5">
              {covered > 0 && <div className="min-w-1 rounded-full bg-foreground" style={{ flex: coveredShare }} />}
              {short > 0 && <div className="min-w-1 rounded-full bg-warning" style={{ flex: 1 - coveredShare }} />}
            </div>
            <p className="tabular flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted-foreground">
              <span className="flex items-center gap-2">
                <span aria-hidden="true" className="size-2 rounded-full bg-foreground" />
                {`${money(covered)} covered`}
              </span>
              {short > 0 && (
                <span className="flex items-center gap-2 text-warning-text">
                  <span aria-hidden="true" className="size-2 rounded-full bg-warning" />
                  {`${money(short)} short`}
                </span>
              )}
            </p>
          </div>
          {approver ? (
            <dl className="mt-auto flex flex-col gap-2">
              <Fact label="Daily limit left" value={money(Math.max(0, dailyRoomLeft(account.id)))} />
              {limit !== undefined && <Fact label="Your limit per payment" value={money(limit)} />}
            </dl>
          ) : (
            <ul className="mt-auto flex flex-col">
              {items.slice(0, 2).map((i) => {
                const record = records.find((t) => t.reference === i.reference);
                return (
                  <PanelRow
                    key={i.id}
                    href={record ? transactionHref(record, "home") : history}
                    title={i.counterparty}
                    figure={<span className="tabular text-foreground">{formatMoney(i.amount, i.currency, showAmounts)}</span>}
                  />
                );
              })}
            </ul>
          )}
        </>
      )}
    </Panel>
  );
}
