"use client";

/**
 * Business Scheduled Payments, named as personal banking names them. One calm answer up top (what leaves the
 * company's accounts each month), then the payments as quiet rows. Each row opens its own page, where pause and
 * cancel live. `?account=` narrows it to one account, which is how Account Details opens it.
 */

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { SectionHeading } from "@/components/ui/section-heading";
import { ListCard } from "@/components/ui/list-card";
import Link from "next/link";
import { ChevronRight, Plus, Repeat } from "@/components/ui/icons";
import { Button } from "@/components/ui/button";
import { TrueEmptyState } from "@/components/states/ListStates";
import PageHeader from "@/components/layout/PageHeader";
import { useAmountVisibility } from "@/components/providers/AmountVisibilityProvider";
import { findBusinessAccount } from "@/lib/corporate/accounts";
import { BULK_BATCHES, totals, type BatchSchedule, type BulkBatch } from "@/lib/corporate/bulk";
import { STANDING_INSTRUCTIONS, formatMoney, formatShortDate, type StandingInstruction } from "@/lib/mock-data";
import { useSessionHydrated } from "@/lib/session-store";
import { dayLabel, frequencyLabel, orderTitle, orderType, runsPerMonth } from "@/lib/standing-display";
import { cn } from "@/lib/utils";

export default function BusinessStandingOrdersPage() {
  // The account is read from the URL, which needs a Suspense boundary.
  return (
    <Suspense>
      <ScheduledPayments />
    </Suspense>
  );
}

function bulkRunsPerMonth(schedule: BatchSchedule): number {
  if (schedule.kind !== "repeat") return 0;
  if (schedule.frequency === "Weekly") return 52 / 12;
  if (schedule.frequency === "Quarterly") return 1 / 3;
  return 1;
}

function ScheduledPayments() {
  const wanted = useSearchParams().get("account");
  const { showAmounts } = useAmountVisibility();
  const hydrated = useSessionHydrated();

  // Only orders and scheduled bulk batches on the company's own accounts.
  const only = wanted ? findBusinessAccount(wanted) : undefined;
  const mine = STANDING_INSTRUCTIONS.filter((s) => (only ? s.accountId === only.id : findBusinessAccount(s.accountId)));
  const active = mine.filter((s) => s.status === "Active").sort((a, b) => a.nextRun.localeCompare(b.nextRun));
  const paused = mine.filter((s) => s.status === "Paused").sort((a, b) => orderTitle(a).localeCompare(orderTitle(b)));

  const bulkMine = BULK_BATCHES.filter(
    (b) =>
      b.schedule &&
      b.schedule.kind !== "now" &&
      b.schedule.status !== "cancelled" &&
      (only ? b.accountId === only.id : findBusinessAccount(b.accountId))
  );
  const activeBulk = bulkMine
    .filter((b) => (b.schedule?.status ?? "active") === "active")
    .sort((a, b) => (a.schedule?.startDate ?? "").localeCompare(b.schedule?.startDate ?? ""));
  const pausedBulk = bulkMine
    .filter((b) => b.schedule?.status === "paused")
    .sort((a, b) => a.name.localeCompare(b.name));

  // Paused orders and one-off later batches don't recur monthly, so they are excluded from the monthly total.
  const perMonth =
    active.reduce((sum, s) => sum + s.amount * runsPerMonth(s), 0) +
    activeBulk.reduce((sum, b) => sum + (b.schedule ? totals(b.lines).amount * bulkRunsPerMonth(b.schedule) : 0), 0);
  const hasActive = active.length + activeBulk.length > 0;
  const hasPaused = paused.length + pausedBulk.length > 0;
  const isEmpty = !hasActive && !hasPaused;

  function renderRow(si: StandingInstruction) {
    const isPaused = si.status === "Paused";
    return (
      <li key={si.id}>
        <Link
          href={`/business/payments/standing/${si.id}`}
          className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left focus-visible:bg-muted/50 focus-visible:outline-none sm:px-3"
        >
          <span
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-xl bg-muted",
              isPaused ? "text-muted-foreground" : "text-foreground",
            )}
          >
            <Repeat size={16} aria-hidden="true" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className={cn("truncate text-body", isPaused ? "text-muted-foreground" : "text-foreground")}>{orderTitle(si)}</span>
            <span className="truncate text-caption text-muted-foreground">
              {orderType(si)} · {frequencyLabel(si)}
            </span>
          </span>
          <span className="flex shrink-0 flex-col items-end">
            <span className={cn("tabular text-body", isPaused ? "text-muted-foreground" : "text-foreground")}>
              {formatMoney(si.amount, si.currency, showAmounts)}
            </span>
            <span className="tabular text-caption text-muted-foreground">{isPaused ? "Paused" : dayLabel(si.nextRun)}</span>
          </span>
          <ChevronRight size={15} aria-hidden="true" className="shrink-0 text-muted-foreground" />
        </Link>
      </li>
    );
  }

  function renderBulkRow(batch: BulkBatch) {
    const schedule = batch.schedule!;
    const isPaused = schedule.status === "paused";
    const freqLabel = schedule.kind === "repeat" ? (schedule.frequency ?? "Monthly") : "One-time";
    const dateLabel = schedule.startDate ? formatShortDate(schedule.startDate) : "";
    const count = batch.lines.length;
    return (
      <li key={`bulk-${batch.id}`}>
        <Link
          href={`/business/payments/bulk/${batch.id}`}
          className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left focus-visible:bg-muted/50 focus-visible:outline-none sm:px-3"
        >
          <span
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-xl bg-muted",
              isPaused ? "text-muted-foreground" : "text-foreground",
            )}
          >
            <Repeat size={16} aria-hidden="true" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className={cn("truncate text-body", isPaused ? "text-muted-foreground" : "text-foreground")}>{batch.name}</span>
            <span className="truncate text-caption text-muted-foreground">
              {`Bulk · ${count} ${count === 1 ? "recipient" : "recipients"} · ${freqLabel}`}
            </span>
          </span>
          <span className="flex shrink-0 flex-col items-end">
            <span className={cn("tabular text-body", isPaused ? "text-muted-foreground" : "text-foreground")}>
              {formatMoney(totals(batch.lines).amount, "GHS", showAmounts)}
            </span>
            <span className="tabular text-caption text-muted-foreground">{isPaused ? "Paused" : dateLabel}</span>
          </span>
          <ChevronRight size={15} aria-hidden="true" className="shrink-0 text-muted-foreground" />
        </Link>
      </li>
    );
  }

  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        title="Scheduled Payments"
        backTo={only ? { href: `/business/accounts/${only.id}`, label: only.name } : { href: "/business/payments", label: "Send & Pay" }}
        actions={
          <Button nativeButton={false} render={<Link href={`/business/payments/standing/new${only ? `?from=${only.id}` : ""}`} />}>
            <Plus size={15} strokeWidth={1.9} aria-hidden="true" />
            New Scheduled Payment
          </Button>
        }
      />

      {!hydrated ? null : isEmpty ? (
        <TrueEmptyState
          illustration="empty-standing"
          title="No scheduled payments yet"
          description="Automate rent, utility bills and other payments that go out on the same day each period."
          action={
            <Button nativeButton={false} render={<Link href={`/business/payments/standing/new${only ? `?from=${only.id}` : ""}`} />}>
              <Plus size={14} strokeWidth={2} className="mr-2" />
              Create First Scheduled Payment
            </Button>
          }
        />
      ) : (
        <>
          <section className="flex flex-col gap-2 px-1">
            <span className="text-body text-muted-foreground">{only ? "Leaves this account each month" : "Leaves your accounts each month"}</span>
            <span className="tabular text-display leading-none tracking-[var(--ls-tight)] text-foreground">
              {formatMoney(Math.round(perMonth), "GHS", showAmounts)}
            </span>
            {!hasActive && <span className="text-body text-muted-foreground">Everything is paused.</span>}
            {only && (
              <Link href="/business/payments/standing" className="w-fit text-caption text-muted-foreground underline-offset-4 transition-colors duration-hover hover:text-foreground hover:underline">
                Show all accounts
              </Link>
            )}
          </section>

          {hasActive && (
            <section className="flex flex-col gap-3">
              <SectionHeading title="Coming up" />
              <ListCard>
                {active.map(renderRow)}
                {activeBulk.map(renderBulkRow)}
              </ListCard>
            </section>
          )}

          {hasPaused && (
            <section className="flex flex-col gap-3">
              <SectionHeading title="Paused" />
              <ListCard>
                {paused.map(renderRow)}
                {pausedBulk.map(renderBulkRow)}
              </ListCard>
            </section>
          )}
        </>
      )}
    </div>
  );
}
