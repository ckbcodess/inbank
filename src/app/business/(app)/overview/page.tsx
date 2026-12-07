"use client";

/**
 * Business home, built like personal banking's (a greeting, the hero panel with the balance, panels rising on a
 * sheet) so the two read as one product.
 *
 * The question a finance officer opens it with is "what can we spend, and what is waiting for me?". So the hero
 * holds one figure: available cash across the accounts this person can see, from the ledger, hidden until they
 * choose to show it (the same eye as personal).
 *
 * What needs the person is one row at the top of the page, above the greeting (designer, 2026-12-06): how many tasks, what they are
 * ("4 pending approval · 2 failed"), each part opening the Tasks page filtered to it, and View All. It
 * shows only when there is something to do (`lib/corporate/tasks.ts`); with nothing, the home is just the panels.
 * Because Tasks carries the queue, the panels don't repeat it: an initiator keeps "Your Payments in Approval"
 * (status, not work), then everyone gets recent activity and accounts. Initiators get the payment buttons beside
 * the greeting, where personal keeps Send. The Tasks strip is the one thing above the balance, and only when there is
 * work (designer override, 2026-12-06); nothing else sits between the person and the balance.
 */

import Link from "next/link";
import { useMemo, useState } from "react";
import { Eye, EyeOff } from "@/components/ui/icons";
import { HeroStack, HeroSurface } from "@/components/hero/hero-frame";
import { Panel, PanelEmpty, PanelHeader, PanelRow } from "@/components/corporate/home/panel";
import { TasksStrip } from "@/components/corporate/home/tasks-strip";
import { StateSwitcher } from "@/components/states/StateSwitcher";
import { Button } from "@/components/ui/button";
import { RevealingAmount, useBalanceVisibility } from "@/components/providers/AmountVisibilityProvider";
import { formatDate, formatMoney, toLocalEquivalent } from "@/lib/mock-data";
import { APPROVAL_QUEUE } from "@/lib/corporate/approvals";
import { companyUserFor, useControlsVersion } from "@/lib/corporate/controls";
import { sumMoney } from "@/lib/money";
import { canInitiate } from "@/lib/corporate/roles";
import { TASK_FILTERS, filterFor, tasksFor, type TaskFilter } from "@/lib/corporate/tasks";
import { businessAccounts, businessTransactions } from "@/lib/corporate/accounts";
import { useSession } from "@/lib/session-store";

/** Dev Mode: the home with this person's real tasks, or as it looks once everything is done. */
const HOME_STATES = ["work", "clear"] as const;
type HomeState = (typeof HOME_STATES)[number];
const HOME_STATE_LABELS: Record<HomeState, string> = { work: "Things to do", clear: "All clear" };

const TASKS_HREF = "/business/tasks";

function greeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function lastFour(number: string): string {
  return `•••• ${number.replace(/\s/g, "").slice(-4)}`;
}

/** One part of the strip's count, a whole phrase per number so each translates as written. */
function partLabel(filter: TaskFilter, n: number): string {
  switch (filter) {
    case "approval":
      return `${n} pending approval`;
    case "returned":
      return `${n} returned`;
    case "failed":
      return `${n} failed`;
  }
}

/** The single-task strip's status, in the shared vocabulary. The sentence already says what to do, so the link is View, as on Tasks. */
const STATUS_OF: Record<TaskFilter, string> = {
  approval: "Pending Approval",
  returned: "Returned",
  failed: "Failed",
};

export default function BusinessOverviewPage() {
  const actor = useSession((s) => s.actor);
  const activeProfile = useSession((s) => s.activeProfile);
  const version = useControlsVersion();
  const [showBalance, toggleBalance] = useBalanceVisibility();
  const [homeState, setHomeState] = useState<HomeState>("work");

  // Re-read when the person changes (Dev Mode switches role without leaving the page).
  const accounts = useMemo(() => (actor ? businessAccounts() : []), [actor]);
  const records = useMemo(() => (actor ? businessTransactions() : []), [actor]);
  const totalAvailable = useMemo(
    () => sumMoney(accounts.map((a) => toLocalEquivalent(a.available, a.currency) ?? a.available)),
    [accounts],
  );
  const hasForeign = accounts.some((a) => a.currency !== "GHS");

  const role = companyUserFor(actor)?.role ?? (actor?.role === "SOLE_PROPRIETOR" ? "Sole Proprietor" : undefined);
  const sole = actor?.role === "SOLE_PROPRIETOR";
  const initiator = canInitiate(actor);

  const tasks = useMemo(() => {
    void version;
    return homeState === "clear" ? [] : tasksFor(actor);
  }, [actor, version, homeState]);
  const parts = TASK_FILTERS.map((f) => [f, tasks.filter((t) => filterFor(t) === f).length] as const)
    .filter(([, n]) => n > 0)
    .map(([f, n]) => ({ label: partLabel(f, n), href: `${TASKS_HREF}?kind=${f}` }));

  // One task: the strip is that task and opens it, a tap saved (designer, 2026-12-06).
  const only = tasks.length === 1 ? tasks[0] : undefined;

  const mine = useMemo(() => {
    void version;
    return actor && initiator && !sole
      ? APPROVAL_QUEUE.filter((i) => i.type === "payment" && i.submittedBy === actor.name)
      : [];
  }, [actor, initiator, sole, version]);
  const inFlight = mine.filter((i) => i.status === "open");

  const recordHref = (reference: string) => {
    const r = records.find((t) => t.reference === reference);
    return r ? `/business/transactions/${r.id}` : "/business/transactions";
  };

  const firstName = actor?.name.split(" ")[0] ?? "";
  const cashLine = accounts.length === 1 ? "Available in 1 account" : `Available across ${accounts.length} accounts`;

  return (
    <div className="flex flex-col gap-5 sm:gap-10">
      <StateSwitcher section="Business home" label="Home state" states={HOME_STATES} labels={HOME_STATE_LABELS} value={homeState} onChange={setHomeState} />

      {/* The person's own work comes first, above the greeting and balance (designer override, 2026-12-06). It only
          exists when there is something to do, so a clear day leaves the balance first as usual. */}
      {only ? (
        <TasksStrip
          title={only.sentence}
          detail={
            <span className="tabular">
              {only.amount !== undefined && (
                <>
                  <RevealingAmount amount={only.amount} currency={only.currency} />
                  {" · "}
                </>
              )}
              {STATUS_OF[filterFor(only)]}
            </span>
          }
          href={only.href}
          action="View"
        />
      ) : (
        tasks.length > 1 && <TasksStrip title={`${tasks.length} tasks need you`} parts={parts} href={`${TASKS_HREF}?kind=all`} />
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-2">
          <h1
            className="text-h2 text-foreground"
            suppressHydrationWarning
          >
            {`${greeting(new Date().getHours())}, ${firstName}`}
          </h1>
          <span className="text-caption text-muted-foreground">
            {role ? `${activeProfile?.name ?? "Business Banking"} · ${role}` : activeProfile?.name}
          </span>
        </div>
        {initiator && (
          <div className="flex flex-wrap gap-2">
            <Button nativeButton={false} render={<Link href="/business/payments/supplier" />}>
              Send a Payment
            </Button>
            {!sole && (
              <Button variant="outline" nativeButton={false} render={<Link href="/business/payments/bulk" />}>
                Pay in Bulk
              </Button>
            )}
          </div>
        )}
      </div>

      <HeroStack
        hero={
          <HeroSurface className="flex flex-col items-center gap-3 rounded-t-3xl px-3 pb-12 pt-12 sm:pb-24 sm:pt-16">
            <span className="text-body text-[color-mix(in_oklch,var(--hero-foreground)_72%,transparent)]">{cashLine}</span>
            <div className="flex items-center gap-2 text-[var(--hero-balance-foreground)]">
              <span className="tabular whitespace-nowrap text-display tracking-[var(--ls-heading)]">
                GHS <RevealingAmount amount={totalAvailable} currency="" showAmounts={showBalance} />
              </span>
              <button
                type="button"
                onClick={toggleBalance}
                className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors duration-hover hover:bg-[color-mix(in_oklch,var(--hero-foreground)_12%,transparent)]"
                aria-label={showBalance ? "Hide balance" : "Show balance"}
              >
                {showBalance ? <Eye size={18} /> : <EyeOff size={18} />}
              </button>
            </div>
            {hasForeign && (
              <span className="text-caption text-[color-mix(in_oklch,var(--hero-foreground)_60%,transparent)]">
                Foreign currency counted in GHS at today&apos;s rate
              </span>
            )}
          </HeroSurface>
        }
      >
        <div className="flex flex-col gap-2 sm:gap-4">
          <div className="dash-grid items-stretch gap-2 sm:gap-4">
            {/* Status, not work: the initiator's own payments still on the approval path. Sent-back ones are tasks. */}
            {initiator && !sole && (
              <Panel>
                <PanelHeader title="Your Payments in Approval" href="/business/transactions" />
                {inFlight.length === 0 ? (
                  <PanelEmpty text="Nothing of yours is pending approval." />
                ) : (
                  <ul className="flex flex-col">
                    {inFlight.slice(0, 3).map((item) => (
                      <PanelRow
                        key={item.id}
                        href={recordHref(item.reference)}
                        title={item.counterparty}
                        meta="Pending Approval"
                        figure={formatMoney(item.amount, item.currency, true)}
                      />
                    ))}
                  </ul>
                )}
              </Panel>
            )}

            <Panel>
              <PanelHeader title="Recent Activity" href="/business/transactions" />
              {records.length === 0 ? (
                <PanelEmpty text="Payments in and out of your accounts show here." />
              ) : (
                <ul className="flex flex-col">
                  {records.slice(0, 3).map((t) => (
                    <PanelRow
                      key={t.id}
                      href={`/business/transactions/${t.id}`}
                      title={t.counterparty}
                      meta={formatDate(t.date)}
                      figure={formatMoney(t.amount, t.currency, true)}
                    />
                  ))}
                </ul>
              )}
            </Panel>

            <Panel>
              <PanelHeader title="Accounts" href="/business/accounts" />
              {accounts.length === 0 ? (
                <PanelEmpty text="No accounts are linked to this business yet." />
              ) : (
                <ul className="flex flex-col">
                  {accounts.slice(0, 3).map((a) => (
                    <PanelRow
                      key={a.id}
                      href={`/business/accounts/${a.id}`}
                      title={a.name}
                      meta={lastFour(a.number)}
                      figure={<RevealingAmount amount={a.available} currency={a.currency} />}
                    />
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </div>
      </HeroStack>
    </div>
  );
}
