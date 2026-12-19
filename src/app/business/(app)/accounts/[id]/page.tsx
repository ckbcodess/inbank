"use client";

/**
 * Business Account Details — one account of the company, laid out like the personal account page (the account
 * card with round actions, options beside it). The question it answers is "what can we spend from this account,
 * and who can authorise it?": the available balance on the card, then the mandate and the people on it, the bank
 * contact, and what moved lately. Pay (for initiators), Statement and Share are the actions.
 */

import { use, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeftRight, Files, Landmark, RefreshCw, Repeat, Send, Share2 } from "@/components/ui/icons";
import { toast } from "sonner";
import PageHeader from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { ActionTile } from "@/components/ui/action-tile";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RoundAction } from "@/components/ui/round-action";
import { StateSwitcher } from "@/components/states/StateSwitcher";
import { ListErrorState, TrueEmptyState } from "@/components/states/ListStates";
import { AccountDetailBody } from "@/components/states/PageSkeletons";
import { RevealingAmount } from "@/components/providers/AmountVisibilityProvider";
import { TransactionMark } from "@/components/transactions/TransactionMark";
import { ShareDetailsDialog } from "@/components/accounts/ShareDetailsDialog";
import { accountHolderName } from "@/lib/account-holder";
import { findBusinessAccount, inHistory } from "@/lib/corporate/accounts";
import { transactionHref } from "@/lib/corporate/approvals";
import { formatDate, formatMoney, transactionsForAccount, type Account } from "@/lib/mock-data";
import { canInitiate } from "@/lib/corporate/roles";
import { useSession } from "@/lib/session-store";
import { getTransactionType } from "@/lib/transaction-type";
import type { BaselineState } from "@/lib/states";
import { FluidHoverList } from "@/components/ui/fluid-hover";

const BASELINE: readonly BaselineState[] = ["loading", "empty", "populated", "error"] as const;
const RECENT = 10;

/** The account card, the same as personal's: the account-card tint and dot map, type and number, the available balance. */
function BalanceCard({ account }: { account: Account }) {
  const needsAttention = account.status !== "Active";
  return (
    <section
      aria-label="Balance"
      className="relative flex min-h-[220px] flex-col justify-between gap-10 overflow-hidden rounded-xl border border-border bg-[var(--account-card)] p-5"
    >
      <Image
        src="/images/figma/account-card-pattern.svg"
        unoptimized
        alt=""
        aria-hidden="true"
        width={430.279}
        height={343.429}
        className="pointer-events-none absolute -right-[207.7px] top-[8.68px] h-[343.429px] w-[430.279px] max-w-none select-none dark:opacity-40"
      />
      <div className="relative flex flex-col gap-2 text-body leading-5 tracking-[-0.005em] text-muted-foreground">
        <span className="flex items-center gap-1">
          <Landmark size={15} aria-hidden="true" />
          {account.product ?? account.type}
          {needsAttention && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-warning-text">{account.status}</span>
            </>
          )}
        </span>
        <span className="tabular">{account.number.replace(/\s+/g, "")}</span>
      </div>
      <RevealingAmount
        amount={account.available}
        currency={account.currency}
        className="relative text-display leading-[1.25] tracking-[var(--ls-heading)] text-foreground tabular"
      />
    </section>
  );
}

export default function BusinessAccountDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const actor = useSession((s) => s.actor);
  const activeProfile = useSession((s) => s.activeProfile);
  const [state, setState] = useState<BaselineState>("populated");
  const [shareOpen, setShareOpen] = useState(false);
  const [recentOpen, setRecentOpen] = useState(false);

  const account: Account | undefined = useMemo(() => findBusinessAccount(id), [id]);

  if (!account) {
    return (
      <div className="flex flex-col gap-2">
        <PageHeader title="Account Not Found" backTo={{ href: "/business/accounts", label: "Accounts" }} />
        <p className="pl-10 text-body text-muted-foreground">This account isn&apos;t one of this business&apos;s accounts.</p>
      </div>
    );
  }

  const recent = state === "empty" ? [] : transactionsForAccount(account.id).filter(inHistory).slice(0, RECENT);
  const dormant = account.status === "Dormant";
  const holder = accountHolderName(account, activeProfile, actor);
  // Authorisers don't start payments, so Pay and Scheduled Payments aren't theirs (BRL-04).
  const initiator = canInitiate(actor);

  return (
    <div className="mx-auto flex w-full max-w-[440px] flex-col gap-10 lg:max-w-[1000px]">
      <PageHeader
        title={account.name}
        backTo={{ href: "/business/accounts", label: "Accounts" }}
        badge={dormant ? <Badge variant="warning">Dormant</Badge> : null}
      />

      {state === "loading" && <AccountDetailBody />}

      {state === "error" && (
        <div className="rounded-2xl border border-border bg-card">
          <ListErrorState
            onRetry={() => setState("populated")}
            description="We could not load this account. Your money has not moved — try again."
          />
        </div>
      )}

      {(state === "populated" || state === "empty") && (
        // The same shape as the personal account page: the card and its round actions on the left, one list of
        // doors on the right. The mandate and the bank contact are doors too, each opening in a dialog.
        <div className="grid w-full gap-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start lg:gap-5">
          <div className="flex flex-col gap-5 lg:mx-auto lg:w-[78%]">
            <BalanceCard account={account} />
            <div className="flex w-full items-start justify-evenly">
              {dormant ? (
                <RoundAction
                  icon={RefreshCw}
                  label="Reactivate"
                  onClick={() =>
                    toast.success("Reactivation requested", { description: `We will let you know when ${account.name} is active again.` })
                  }
                />
              ) : (
                initiator && <RoundAction icon={Send} label="Pay" href={`/business/payments/bank?from=${account.id}`} />
              )}
              <RoundAction icon={Share2} label="Share Details" onClick={() => setShareOpen(true)} />
            </div>
          </div>

          <nav aria-label="Account options" className="flex flex-col gap-3">
            <div className="flex flex-col gap-3">
              <ActionTile onClick={() => setRecentOpen(true)} icon={ArrowLeftRight} title="Last 10 Transactions" />
            </div>
            <div className="flex flex-col gap-3">
              {initiator && <ActionTile href={`/business/payments/standing?account=${account.id}`} icon={Repeat} title="Scheduled Payments" />}
              <ActionTile
                href={`/business/accounts/${account.id}/requests`}
                icon={Files}
                title="Place a Request"
                description="Statements, cheque books, bank letters"
              />
            </div>
          </nav>
        </div>
      )}

      <div className="pt-2 opacity-40 transition-opacity hover:opacity-100">
        <StateSwitcher section="13.9 baseline" states={BASELINE} value={state} onChange={setState} />
      </div>

      <Dialog open={recentOpen} onOpenChange={setRecentOpen}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>Last 10 Transactions</DialogTitle>
          </DialogHeader>
          <DialogBody>
            {recent.length === 0 ? (
              <TrueEmptyState
                illustration="empty-activity"
                title="No activity on this account yet"
                description="Money in and out will show here."
              />
            ) : (
              <FluidHoverList className="-mx-2 flex flex-col gap-0.5">
                {recent.map((t) => (
                  <li key={t.id}>
                    <Link
                      href={transactionHref(t, "account")}
                      className="flex items-center gap-3 rounded-xl px-2 py-3 sm:px-3"
                    >
                      <TransactionMark transaction={t} />
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate text-body text-foreground">{t.counterparty || t.description}</span>
                        <span className="truncate text-caption text-muted-foreground">
                          {getTransactionType(t)} · <span className="tabular">{formatDate(t.date)}</span>
                        </span>
                      </span>
                      <span className="shrink-0 text-body text-foreground tabular">{formatMoney(t.amount, t.currency, true)}</span>
                    </Link>
                  </li>
                ))}
              </FluidHoverList>
            )}
          </DialogBody>
          <DialogFooter>
            <Button
              variant="outline"
              nativeButton={false}
              render={<Link href={`/business/transactions?account=${account.id}`} />}
              className="w-full"
            >
              View All Transactions
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ShareDetailsDialog open={shareOpen} onOpenChange={setShareOpen} account={account} holderName={holder} />
    </div>
  );
}
