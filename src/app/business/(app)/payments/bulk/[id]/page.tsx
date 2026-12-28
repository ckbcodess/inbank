"use client";

/**
 * One bulk batch (FR-COR-39, BRL-21): the payments on the left, and beside them, in view while the list scrolls, what it
 * came to and who sent it. The total reads as a statement: payments in the file, less those not sent or failed, plus
 * fees. On a phone the statement comes first. Filters, search, pages and the Status column only appear when the batch
 * needs them, so four payments and two thousand are the same page.
 */

import { Fragment, use, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { AlertCircle, ChevronDown, Download, FileText, Pause, Play, RotateCcw, X } from "@/components/ui/icons";
import PageHeader from "@/components/layout/PageHeader";
import ApprovalTrail from "@/components/corporate/approvals/ApprovalTrail";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DashedDivider } from "@/components/ui/dashed-divider";
import { Modal } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Pagination } from "@/components/ui/pagination";
import { SearchField } from "@/components/ui/search-field";
import { SectionHeading } from "@/components/ui/section-heading";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { GLASS_TILE_CLASS } from "@/components/ui/list-card";
import { StateSwitcher } from "@/components/states/StateSwitcher";
import { useAmountVisibility } from "@/components/providers/AmountVisibilityProvider";
import { cn } from "@/lib/utils";
import { findBusinessAccount } from "@/lib/corporate/accounts";
import { findApproval } from "@/lib/corporate/approvals";
import {
  batchReportRows,
  batchTotals,
  failedBatchLinesRows,
  findBatch,
  formatBatchTimestamp,
  formatSchedule,
  leftOutReportRows,
  lineFee,
  railLabel,
  updateBatchScheduleStatus,
  type BulkBatch,
  type BulkLine,
  type LineStatus,
} from "@/lib/corporate/bulk";
import { downloadBatchReceiptPdf } from "@/lib/corporate/bulk-receipt-pdf";
import { canInitiate } from "@/lib/corporate/roles";
import { downloadCsv } from "@/lib/csv";
import { formatMoney } from "@/lib/mock-data";
import { useSession } from "@/lib/session-store";

const PAGE_SIZE = 50;

type StatusBadgeVariant = "success" | "warning" | "info" | "secondary" | "destructive";

const STATUS: Record<LineStatus, { label: string; variant: StatusBadgeVariant }> = {
  paid: { label: "Paid", variant: "success" },
  processing: { label: "Processing", variant: "info" },
  failed: { label: "Failed", variant: "destructive" },
  waiting: { label: "Pending approval", variant: "secondary" },
};

type StatusFilter = "all" | "paid" | "processing" | "failed" | "not-sent";

const BATCH_PREVIEW_STATES = [
  "live",
  "awaiting-approval",
  "returned",
  "released-paid",
  "released-processing",
  "released-failed",
  "released-not-sent",
  "paused-schedule",
  "cancelled-schedule",
] as const;

type BatchPreviewState = (typeof BATCH_PREVIEW_STATES)[number];

const BATCH_PREVIEW_LABELS: Record<BatchPreviewState, string> = {
  live: "Actual batch",
  "awaiting-approval": "Pending approval",
  returned: "Returned",
  "released-paid": "Released (all paid)",
  "released-processing": "Released (processing)",
  "released-failed": "Released (with failed)",
  "released-not-sent": "Released (with not sent)",
  "paused-schedule": "Scheduled (paused)",
  "cancelled-schedule": "Scheduled (cancelled)",
};

function previewBatch(base: BulkBatch, state: BatchPreviewState): BulkBatch {
  if (state === "live") return base;
  const baseSchedule =
    base.schedule && base.schedule.kind !== "now"
      ? base.schedule
      : { kind: "repeat" as const, frequency: "Monthly" as const, startDate: "2026-09-25", status: "active" as const };

  switch (state) {
    case "awaiting-approval":
      return {
        ...base,
        status: "awaiting-approval",
        leftOut: undefined,
        lines: base.lines.map((l) => ({ ...l, status: "waiting", failure: undefined })),
      };
    case "returned":
      return {
        ...base,
        status: "returned",
        leftOut: undefined,
        lines: base.lines.map((l) => ({ ...l, status: "waiting", failure: undefined })),
      };
    case "released-paid":
      return {
        ...base,
        status: "released",
        leftOut: undefined,
        lines: base.lines.map((l) => ({ ...l, status: "paid", failure: undefined })),
      };
    case "released-processing":
      return {
        ...base,
        status: "released",
        leftOut: undefined,
        lines: base.lines.map((l, i) => ({
          ...l,
          status: i === base.lines.length - 1 ? "processing" : i === base.lines.length - 2 && base.lines.length > 2 ? "waiting" : "paid",
          failure: undefined,
        })),
      };
    case "released-failed":
      return {
        ...base,
        status: "released",
        leftOut: undefined,
        failedRetriedAs: undefined,
        lines: base.lines.map((l, i) =>
          i === 0
            ? {
                ...l,
                status: "failed",
                failure: "The receiving bank rejected this account. Nothing was debited for this line.",
              }
            : { ...l, status: "paid", failure: undefined }
        ),
      };
    case "released-not-sent": {
      const sample = base.lines[0];
      return {
        ...base,
        status: "released",
        leftOutSentAs: undefined,
        lines: base.lines.map((l) => ({ ...l, status: "paid", failure: undefined })),
        leftOut:
          base.leftOut && base.leftOut.length > 0
            ? base.leftOut
            : sample
              ? [
                  {
                    row: base.lines.length + 1,
                    name: sample.name,
                    bank: sample.bank,
                    sortCode: sample.sortCode,
                    account: sample.account.slice(0, 8),
                    rail: sample.rail,
                    amount: sample.amount,
                    reference: sample.reference,
                    problem: "Account number is too short. Fix it before sending.",
                  },
                ]
              : [],
      };
    }
    case "paused-schedule":
      return {
        ...base,
        status: "released",
        schedule: { ...baseSchedule, status: "paused" },
      };
    case "cancelled-schedule":
      return {
        ...base,
        status: "released",
        schedule: { ...baseSchedule, status: "cancelled" },
      };
  }
}

/** One payment as the list shows it, whether it was sent or left out. */
interface PaymentRow extends BulkLine {
  fee: number;
  label: string;
  variant: StatusBadgeVariant;
  reason?: string;
}

const count = (n: number) => n.toLocaleString("en-GH");

/** A left-aligned label beside its value, matching the quiet detail-panel grid. */
function Fact({ label, sub, children }: { label: string; sub?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-baseline gap-4">
      <dt className="w-24 shrink-0 text-body text-muted-foreground">{label}</dt>
      <dd className="tabular min-w-0 flex-1 break-words text-body text-foreground">
        {children}
        {sub && <div className="text-caption text-muted-foreground">{sub}</div>}
      </dd>
    </div>
  );
}

/** One line of the statement. It only states the figure; the tabs above the list are the way to those payments. */
function StatementRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="tabular flex items-baseline justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right text-foreground">{value}</dd>
    </div>
  );
}

export default function BatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const liveBatch = useMemo(() => findBatch(id), [id]);
  const [devState, setDevState] = useState<BatchPreviewState>("live");
  const batch = useMemo(() => (liveBatch ? previewBatch(liveBatch, devState) : undefined), [liveBatch, devState]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [page, setPage] = useState(1);
  const [scheduleTick, setScheduleTick] = useState(0);
  const [cancelScheduleOpen, setCancelScheduleOpen] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const { showAmounts } = useAmountVisibility();
  const actor = useSession((s) => s.actor);
  void scheduleTick;

  if (!batch) {
    return <PageHeader title="Batch Not Found" backTo={{ href: "/business/payments/bulk/history", label: "Past Batches" }} />;
  }

  const account = findBusinessAccount(batch.accountId);
  const approval = batch.approvalId ? findApproval(batch.approvalId) : undefined;
  const sum = batchTotals(batch);
  const failed = batch.lines.filter((l) => l.status === "failed");
  const paid = batch.lines.filter((l) => l.status === "paid").length;
  const processing = batch.lines.filter((l) => l.status === "processing").length;
  const waiting = batch.lines.filter((l) => l.status === "waiting").length;
  const leftOut = batch.leftOut ?? [];
  const isReleased = batch.status === "released";
  // Only where the list mixes states: a filtered tab, or a batch that is all paid, already says it.
  const showStatus = statusFilter === "all" && isReleased && paid < batch.lines.length;
  const query = search.trim().toLowerCase();

  // Who decided, and when.
  const isReturned = batch.status === "returned";
  const isPending = batch.status === "awaiting-approval";
  const decisions: { by: string; at: string }[] = (approval?.trail ?? []).filter(
    (e) => e.action === (isReturned ? "returned" : "authorised")
  );
  if (decisions.length === 0 && batch.decided && !isPending) decisions.push(batch.decided);

  const attention = failed.length + leftOut.length;
  const headerBadge: { label: string; variant: "success" | "warning" | "info" | "secondary" } =
    isPending
      ? { label: "Pending approval", variant: "secondary" }
      : isReturned
        ? { label: "Returned", variant: "info" }
        : failed.length > 0 && leftOut.length > 0
          ? { label: `${attention} need attention`, variant: "warning" }
          : failed.length > 0
            ? { label: `${failed.length} failed`, variant: "warning" }
            : leftOut.length > 0
              ? { label: `${leftOut.length} not sent`, variant: "warning" }
              : { label: "Released", variant: "success" };

  const isNotSentTab = statusFilter === "not-sent";
  // Failed payments come first, so they are the first thing seen.
  const pool: PaymentRow[] = isNotSentTab
    ? leftOut.map((l) => ({ ...l, fee: 0, label: "Not sent", variant: "warning", reason: l.problem }))
    : [...failed, ...batch.lines.filter((l) => l.status !== "failed")]
        .filter((l) => statusFilter === "all" || l.status === statusFilter)
        .map((l) => ({ ...l, fee: lineFee(l), ...STATUS[l.status], reason: l.failure }));
  const filteredRows = pool.filter(
    (l) => !query || [l.name, l.account, l.reference, l.bank].some((v) => v.toLowerCase().includes(query))
  );
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filteredRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const schedule = batch.schedule && batch.schedule.kind !== "now" ? batch.schedule : undefined;
  const scheduleStatus = schedule?.status ?? "active";

  async function handlePdfDownload() {
    if (!batch) return;
    setDownloadingPdf(true);
    try {
      await downloadBatchReceiptPdf(batch, account ? `${account.name} (${account.number})` : undefined);
    } catch {
      toast.error("Could not generate receipt PDF.");
    } finally {
      setDownloadingPdf(false);
    }
  }

  function changeScheduleStatus(next: "active" | "paused" | "cancelled") {
    if (!batch) return;
    updateBatchScheduleStatus(batch.id, next);
    setScheduleTick((t) => t + 1);
    setCancelScheduleOpen(false);
    toast.success(
      next === "paused"
        ? "Schedule paused."
        : next === "active"
          ? "Schedule resumed."
          : "Schedule cancelled.",
    );
  }

  const showFilterBar =
    failed.length > 0 || processing > 0 || leftOut.length > 0 || batch.lines.length > 8;

  const contextualAction = isNotSentTab ? (
    batch.leftOutSentAs ? (
      <Link href={`/business/payments/bulk/${batch.leftOutSentAs}`} className="text-body text-foreground underline underline-offset-4">
        {`Followed up in ${batch.leftOutSentAs}`}
      </Link>
    ) : (
      canInitiate(actor) &&
      leftOut.length > 0 && (
        <Button variant="outline" size="md" nativeButton={false} render={<Link href={`/business/payments/bulk?from=${batch.id}`} />}>
          Fix and Send These
        </Button>
      )
    )
  ) : failed.length > 0 ? (
    batch.failedRetriedAs ? (
      <Link href={`/business/payments/bulk/${batch.failedRetriedAs}`} className="text-body text-foreground underline underline-offset-4">
        {`Failed retried in ${batch.failedRetriedAs}`}
      </Link>
    ) : (
      canInitiate(actor) && (
        <Button
          variant="outline"
          size="md"
          nativeButton={false}
          render={<Link href={`/business/payments/bulk?from=${batch.id}&only=failed`} />}
        >
          <RotateCcw size={15} aria-hidden="true" />
          Retry Failed
        </Button>
      )
    )
  ) : null;

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-10">
      <StateSwitcher
        states={BATCH_PREVIEW_STATES}
        value={devState}
        onChange={(next) => {
          setDevState(next);
          setStatusFilter("all");
          setPage(1);
        }}
        labels={BATCH_PREVIEW_LABELS}
        section="FR-COR-39"
        label="Batch Details state"
      />
      <PageHeader
        title={batch.name}
        badge={<Badge variant={headerBadge.variant}>{headerBadge.label}</Badge>}
        backTo={{ href: "/business/payments/bulk/history", label: "Past Batches" }}
        actions={
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="outline" size="md" loading={downloadingPdf}>
                  <Download size={15} aria-hidden="true" />
                  Export
                  <ChevronDown size={14} aria-hidden="true" />
                </Button>
              }
            />
            <DropdownMenuContent align="end" className="w-max min-w-[216px] whitespace-nowrap">
              <DropdownMenuItem className="px-3 py-2" onClick={() => downloadCsv(`${batch.id}-report.csv`, batchReportRows(batch))}>
                <Download size={15} aria-hidden="true" />
                Export Report (CSV)
              </DropdownMenuItem>
              {failed.length > 0 && (
                <DropdownMenuItem className="px-3 py-2" onClick={() => downloadCsv(`${batch.id}-failed.csv`, failedBatchLinesRows(batch))}>
                  <Download size={15} aria-hidden="true" />
                  Failed Lines (CSV)
                </DropdownMenuItem>
              )}
              {leftOut.length > 0 && (
                <DropdownMenuItem className="px-3 py-2" onClick={() => downloadCsv(`${batch.id}-not-sent.csv`, leftOutReportRows(leftOut))}>
                  <Download size={15} aria-hidden="true" />
                  Not Sent Lines (CSV)
                </DropdownMenuItem>
              )}
              <DropdownMenuItem className="px-3 py-2" onClick={() => void handlePdfDownload()}>
                <FileText size={15} aria-hidden="true" />
                Download Receipt (PDF)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />

      {/* Once released, the Approved By row says who and when; before that, the path says who has it now. */}
      {approval && !isReleased && (
        <section className="flex flex-col gap-3">
          <SectionHeading title="Approval Path" />
          <ApprovalTrail item={approval} layout="row" />
        </section>
      )}

      <div className="grid items-start gap-x-8 gap-y-8 lg:grid-cols-[minmax(0,1fr)_352px]">
        <aside className="flex min-w-0 flex-col gap-8 lg:sticky lg:top-6 lg:order-last lg:border-l lg:border-border lg:pl-8">
          <div className="flex min-w-0 flex-col gap-3">
            <SectionHeading title="Details" className="px-0" />
            <dl className="flex min-w-0 flex-col gap-4">
            <Fact label="From" sub={account && `•••• ${account.number.replace(/\s/g, "").slice(-4)}`}>
              {account?.name ?? "—"}
            </Fact>
            <Fact label="Submitted By">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="min-w-0 truncate">{batch.submittedBy}</span>
                <span aria-hidden="true" className="text-caption text-muted-foreground">·</span>
                <span className="shrink-0 text-caption text-muted-foreground">{formatBatchTimestamp(batch.submittedAt)}</span>
              </div>
            </Fact>
            {(decisions.length > 0 || isPending) && (
              <Fact label={isReturned ? "Returned By" : "Approved By"}>
                {decisions.length === 0 ? (
                  "Pending"
                ) : (
                  <div className="flex flex-col gap-2">
                    {decisions.map((d, i) => (
                      <div key={`${d.by}-${i}`} className="flex flex-wrap items-baseline gap-x-2">
                        <span className="min-w-0 truncate">{d.by}</span>
                        <span aria-hidden="true" className="text-caption text-muted-foreground">·</span>
                        <span className="shrink-0 text-caption text-muted-foreground">{formatBatchTimestamp(d.at)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </Fact>
            )}
            {batch.fileName && <Fact label="File">{batch.fileName}</Fact>}
            <Fact label="Batch ID">{batch.id}</Fact>
            {schedule && (
              <div className="flex flex-col gap-3">
                <Fact
                  label="Schedule"
                  sub={
                    scheduleStatus === "cancelled"
                      ? "Cancelled, no more runs"
                      : scheduleStatus === "paused"
                        ? "Paused, no runs until you resume"
                        : undefined
                  }
                >
                  {formatSchedule(schedule)}
                </Fact>
                {canInitiate(actor) && scheduleStatus !== "cancelled" && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      nativeButton={false}
                      render={<Link href={`/business/payments/bulk?from=${batch.id}`} />}
                    >
                      Edit Next Run
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => changeScheduleStatus(scheduleStatus === "paused" ? "active" : "paused")}
                    >
                      {scheduleStatus === "paused" ? (
                        <>
                          <Play size={14} aria-hidden="true" />
                          Resume
                        </>
                      ) : (
                        <>
                          <Pause size={14} aria-hidden="true" />
                          Pause
                        </>
                      )}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setCancelScheduleOpen(true)}>
                      <X size={14} aria-hidden="true" />
                      Cancel
                    </Button>
                  </div>
                )}
              </div>
            )}
          </dl>
          </div>

          <DashedDivider />

          {/* Counts and money read down together: what was in the file, less what didn't go, is what left the account. */}
          <dl className="flex min-w-0 flex-col gap-4 text-body">
            {isReleased && (
              <StatementRow
                label="Paid"
                value={[
                  `${paid} of ${batch.lines.length}`,
                  processing > 0 ? `${processing} processing` : "",
                  waiting > 0 ? `${waiting} waiting` : "",
                ]
                  .filter(Boolean)
                  .join(", ")}
              />
            )}
            <StatementRow
              label={`${count(sum.inFile.count)} ${sum.inFile.count === 1 ? "Payment" : "Payments"}`}
              value={formatMoney(sum.inFile.amount, "GHS", showAmounts)}
            />
            {sum.notSent.count > 0 && (
              <StatementRow
                label={`${count(sum.notSent.count)} Not Sent`}
                value={`−${formatMoney(sum.notSent.amount, "GHS", showAmounts)}`}
              />
            )}
            {sum.failed.count > 0 && (
              <StatementRow
                label={`${count(sum.failed.count)} Failed`}
                value={`−${formatMoney(sum.failed.amount, "GHS", showAmounts)}`}
              />
            )}
            <StatementRow label="Fees" value={formatMoney(sum.fees, "GHS", showAmounts)} />
            <div className="flex items-baseline justify-between gap-4 pt-3">
              <dt className="font-medium text-foreground">{isReleased ? "Total Debit" : isReturned ? "Total" : "Total to Debit"}</dt>
              <dd className="tabular text-figure text-foreground">{formatMoney(sum.debit, "GHS", showAmounts)}</dd>
            </div>
          </dl>
        </aside>

        <section aria-label="Payments" className="flex flex-col gap-4">
          {isReleased && (failed.length > 0 || processing > 0 || waiting > 0 || leftOut.length > 0) && (() => {
            const segments = [
              { key: "paid", label: "paid", value: paid, bar: "bg-success", dot: "bg-success" },
              { key: "processing", label: "processing", value: processing, bar: "bg-info", dot: "bg-info" },
              { key: "failed", label: "failed", value: failed.length, bar: "bg-destructive", dot: "bg-destructive" },
              { key: "waiting", label: "waiting", value: waiting, bar: "bg-muted-foreground/40", dot: "bg-muted-foreground/40" },
              { key: "not-sent", label: "not sent", value: leftOut.length, bar: "bg-warning", dot: "bg-warning" },
            ].filter((s) => s.value > 0);
            const totalCount = segments.reduce((acc, s) => acc + s.value, 0);
            return totalCount > 0 ? (
              <div className="flex flex-col gap-2">
                <div className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-muted/40" aria-hidden="true">
                  {segments.map((s) => (
                    <div
                      key={s.key}
                      className={cn("h-full transition-all duration-move ease-settle", s.bar)}
                      style={{ width: `${(s.value / totalCount) * 100}%` }}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-muted-foreground">
                  {segments.map((s) => (
                    <span key={s.key} className="inline-flex items-center gap-2 tabular">
                      <span className={cn("size-2 shrink-0 rounded-full", s.dot)} aria-hidden="true" />
                      <span>
                        <span className="text-foreground">{count(s.value)}</span> {s.label}
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            ) : null;
          })()}

          {(showFilterBar || contextualAction) && (
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                {showFilterBar && (
                  <SegmentedControl
                    options={[
                      { value: "all", label: "All", count: batch.lines.length },
                      ...(paid > 0 ? [{ value: "paid", label: "Paid", count: paid }] : []),
                      ...(processing > 0 ? [{ value: "processing", label: "Processing", count: processing }] : []),
                      ...(failed.length > 0 ? [{ value: "failed", label: "Failed", count: failed.length, alert: true }] : []),
                      ...(leftOut.length > 0 ? [{ value: "not-sent", label: "Not Sent", count: leftOut.length }] : []),
                    ]}
                    value={statusFilter}
                    onChange={(v) => {
                      setStatusFilter(v as StatusFilter);
                      setPage(1);
                    }}
                    aria-label="Filter payments by status"
                  />
                )}
                {(batch.lines.length > 8 || leftOut.length > 8) && (
                  <div className="sm:w-72">
                    <SearchField
                      value={search}
                      onChange={(v) => {
                        setSearch(v);
                        setPage(1);
                      }}
                      placeholder="Search recipient, account or ref"
                    />
                  </div>
                )}
              </div>
              {contextualAction && <div className="shrink-0">{contextualAction}</div>}
            </div>
          )}

          <div className="flex items-center justify-between gap-3">
            <p className="tabular text-body text-muted-foreground">
              {filteredRows.length === batch.lines.length && !isNotSentTab
                ? `${count(batch.lines.length)} ${batch.lines.length === 1 ? "payment" : "payments"}`
                : `${count(filteredRows.length)} of ${count(isNotSentTab ? leftOut.length : batch.lines.length)} shown`}
            </p>
          </div>

          <div className="@container w-full min-w-0">
            <ul className="flex flex-col gap-3 @min-[620px]:hidden">
              {pageRows.map((l) => (
                <li
                  key={l.row}
                  className={cn(
                    GLASS_TILE_CLASS,
                    "flex min-w-0 flex-col gap-3 rounded-2xl p-4 shadow-[var(--shadow-card)]",
                    l.reason && (l.variant === "destructive" ? "bg-destructive/5" : "bg-warning/5"),
                  )}
                >
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <span className="min-w-0 flex-1 truncate text-body font-medium text-foreground">{l.name || "No name"}</span>
                    <span className="shrink-0 tabular text-body font-medium text-foreground">
                      {formatMoney(l.amount, "GHS", showAmounts)}
                    </span>
                  </div>
                  <div className="flex min-w-0 items-center justify-between gap-3">
                    <span className="min-w-0 truncate text-caption text-muted-foreground">
                      {[l.bank || "—", railLabel(l.rail)].join(" · ")}
                    </span>
                    {showStatus && <Badge variant={l.variant}>{l.label}</Badge>}
                  </div>
                  <p className="tabular text-caption break-words text-muted-foreground">
                    {[`#${l.row}`, l.sortCode, l.account, l.fee > 0 ? `Fee ${l.fee.toFixed(2)}` : "", l.reference]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {l.reason && (
                    <p
                      className={cn(
                        "flex items-start gap-2 text-caption leading-snug",
                        l.variant === "destructive" ? "text-destructive-text" : "text-warning-text",
                      )}
                    >
                      <AlertCircle size={14} aria-hidden="true" className="mt-0.5 shrink-0" />
                      <span>{l.reason}</span>
                    </p>
                  )}
                </li>
              ))}
              {pageRows.length === 0 && (
                <li className="py-8 text-center text-body text-muted-foreground">No payment matches that.</li>
              )}
            </ul>

            <div className="hidden @min-[620px]:block">
              <TableCard>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Recipient</TableHead>
                      <TableHead>Destination</TableHead>
                      <TableHead className="text-right">Amount (GHS)</TableHead>
                      {showStatus && <TableHead className="text-right">Status</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pageRows.map((l) => (
                      <Fragment key={l.row}>
                        <TableRow
                          className={cn(
                            l.reason &&
                              (l.variant === "destructive"
                                ? "border-b-0 bg-destructive/5 hover:bg-destructive/10"
                                : "border-b-0 bg-warning/5 hover:bg-warning/10"),
                          )}
                        >
                          <TableCell className="max-w-[220px]">
                            <p className="truncate font-medium text-foreground">{l.name || "No name"}</p>
                            {l.reference && <p className="truncate text-caption text-muted-foreground">{l.reference}</p>}
                          </TableCell>
                          <TableCell className="whitespace-normal">
                            <p className="text-foreground">
                              {l.bank || "—"}
                              <span className="text-muted-foreground">{` · ${railLabel(l.rail)}`}</span>
                            </p>
                            <p className="tabular text-caption text-muted-foreground">
                              {[l.sortCode, l.account].filter(Boolean).join(" · ")}
                            </p>
                          </TableCell>
                          <TableCell className="tabular text-right">
                            <p className="font-medium text-foreground">
                              {formatMoney(l.amount, "GHS", showAmounts).replace(/^GHS\s*/, "")}
                            </p>
                            {l.fee > 0 && <p className="text-caption text-muted-foreground">{`Fee ${l.fee.toFixed(2)}`}</p>}
                          </TableCell>
                          {showStatus && (
                            <TableCell className="text-right">
                              <Badge variant={l.variant}>{l.label}</Badge>
                            </TableCell>
                          )}
                        </TableRow>
                        {l.reason && (
                          <TableRow
                            className={cn(
                              l.variant === "destructive"
                                ? "bg-destructive/5 hover:bg-destructive/10"
                                : "bg-warning/5 hover:bg-warning/10",
                            )}
                          >
                            <TableCell colSpan={showStatus ? 4 : 3} className="whitespace-normal pt-0 pb-3">
                              <p
                                className={cn(
                                  "flex items-center gap-2 text-caption",
                                  l.variant === "destructive" ? "text-destructive-text" : "text-warning-text",
                                )}
                              >
                                <AlertCircle size={14} aria-hidden="true" className="shrink-0" />
                                <span>{l.reason}</span>
                              </p>
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    ))}
                    {pageRows.length === 0 && (
                      <TableRow className="hover:bg-transparent">
                        <TableCell colSpan={showStatus ? 4 : 3} className="py-8 text-center text-muted-foreground">
                          No payment matches that.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </TableCard>
            </div>
          </div>

          <Pagination page={safePage} pageSize={PAGE_SIZE} total={filteredRows.length} onPageChange={setPage} />
        </section>
      </div>

      <Modal
        open={cancelScheduleOpen}
        onOpenChange={setCancelScheduleOpen}
        title="Cancel Scheduled Batch?"
        footer={
          <div className="flex w-full gap-3">
            <Button size="xl" variant="outline" className="flex-1" onClick={() => setCancelScheduleOpen(false)}>
              Keep Schedule
            </Button>
            <Button size="xl" variant="destructive" className="flex-1" onClick={() => changeScheduleStatus("cancelled")}>
              Cancel Schedule
            </Button>
          </div>
        }
      >
        <p className="text-body leading-relaxed text-muted-foreground">
          Future runs for {batch.name} will stop. Payments already released are not affected.
        </p>
      </Modal>
    </div>
  );
}
