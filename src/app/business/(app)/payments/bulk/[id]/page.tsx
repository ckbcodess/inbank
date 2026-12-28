"use client";

/**
 * One bulk batch (FR-COR-39, BRL-21): balanced full-width summary strip, optional approval path,
 * a single Export dropdown, and one unified Payments table (with Not Sent integrated as a tab so
 * there are never two stacked tables on one screen).
 */

import { use, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ChevronDown, Download, FileText, Pause, Play, RotateCcw, X } from "@/components/ui/icons";
import PageHeader from "@/components/layout/PageHeader";
import ApprovalTrail from "@/components/corporate/approvals/ApprovalTrail";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Pagination } from "@/components/ui/pagination";
import { SearchField } from "@/components/ui/search-field";
import { SectionHeading } from "@/components/ui/section-heading";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { findBusinessAccount } from "@/lib/corporate/accounts";
import { findApproval } from "@/lib/corporate/approvals";
import {
  batchReportRows,
  failedBatchLinesRows,
  feeFor,
  findBatch,
  formatSchedule,
  leftOutReportRows,
  railLabel,
  totals,
  updateBatchScheduleStatus,
  type LineStatus,
} from "@/lib/corporate/bulk";
import { downloadBatchReceiptPdf } from "@/lib/corporate/bulk-receipt-pdf";
import { canInitiate } from "@/lib/corporate/roles";
import { downloadCsv } from "@/lib/csv";
import { formatMoney } from "@/lib/mock-data";
import { useSession } from "@/lib/session-store";

const PAGE_SIZE = 50;

const STATUS: Record<LineStatus, { label: string; variant: "success" | "warning" | "destructive" | "secondary" }> = {
  paid: { label: "Paid", variant: "success" },
  processing: { label: "Processing", variant: "secondary" },
  failed: { label: "Failed", variant: "destructive" },
  waiting: { label: "Pending approval", variant: "secondary" },
};

type StatusFilter = "all" | "paid" | "processing" | "failed" | "not-sent";

export default function BatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const batch = useMemo(() => findBatch(id), [id]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [page, setPage] = useState(1);
  const [scheduleTick, setScheduleTick] = useState(0);
  const [cancelScheduleOpen, setCancelScheduleOpen] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const actor = useSession((s) => s.actor);
  void scheduleTick;

  if (!batch) {
    return <PageHeader title="Batch Not Found" backTo={{ href: "/business/payments/bulk/history", label: "Past Batches" }} />;
  }

  const account = findBusinessAccount(batch.accountId);
  const approval = batch.approvalId ? findApproval(batch.approvalId) : undefined;
  const sum = totals(batch.lines);
  const failed = batch.lines.filter((l) => l.status === "failed");
  const paid = batch.lines.filter((l) => l.status === "paid").length;
  const processing = batch.lines.filter((l) => l.status === "processing").length;
  const leftOut = batch.leftOut ?? [];
  const query = search.trim().toLowerCase();

  const headerBadge: { label: string; variant: "success" | "warning" | "secondary" } =
    batch.status === "awaiting-approval"
      ? { label: "Pending approval", variant: "secondary" }
      : batch.status === "returned"
        ? { label: "Returned", variant: "warning" }
        : failed.length > 0
          ? { label: `${failed.length} failed`, variant: "warning" }
          : leftOut.length > 0
            ? { label: `${leftOut.length} not sent`, variant: "warning" }
            : { label: "Released", variant: "success" };

  // Failed payments go first on All so they are always the first thing seen.
  const orderedLines = [...failed, ...batch.lines.filter((l) => l.status !== "failed")];
  const isNotSentTab = statusFilter === "not-sent";

  const filteredLines = orderedLines.filter((l) => {
    if (statusFilter !== "all" && statusFilter !== "not-sent" && l.status !== statusFilter) return false;
    if (!query) return true;
    return (
      l.name.toLowerCase().includes(query) ||
      l.account.includes(query) ||
      l.reference.toLowerCase().includes(query) ||
      l.bank.toLowerCase().includes(query)
    );
  });

  const filteredLeftOut = leftOut.filter((l) => {
    if (!query) return true;
    return (
      l.name.toLowerCase().includes(query) ||
      l.account.includes(query) ||
      l.reference.toLowerCase().includes(query) ||
      l.bank.toLowerCase().includes(query)
    );
  });

  const activeTotal = isNotSentTab ? filteredLeftOut.length : filteredLines.length;
  const totalPages = Math.max(1, Math.ceil(activeTotal / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const pageLines = isNotSentTab ? [] : filteredLines.slice(pageStart, pageStart + PAGE_SIZE);
  const pageLeftOut = isNotSentTab ? filteredLeftOut.slice(pageStart, pageStart + PAGE_SIZE) : [];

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
          Retry Failed ({failed.length})
        </Button>
      )
    )
  ) : null;

  return (
    <div className="mx-auto flex w-full max-w-[1160px] flex-col gap-10">
      <PageHeader
        title={batch.name}
        description={`${batch.id} · Submitted by ${batch.submittedBy} · ${batch.submittedAt}`}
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
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => downloadCsv(`${batch.id}-report.csv`, batchReportRows(batch))}>
                <Download size={15} aria-hidden="true" />
                Export Report (CSV)
              </DropdownMenuItem>
              {failed.length > 0 && (
                <DropdownMenuItem onClick={() => downloadCsv(`${batch.id}-failed.csv`, failedBatchLinesRows(batch))}>
                  <Download size={15} aria-hidden="true" />
                  Failed Lines (CSV)
                </DropdownMenuItem>
              )}
              {leftOut.length > 0 && (
                <DropdownMenuItem onClick={() => downloadCsv(`${batch.id}-not-sent.csv`, leftOutReportRows(leftOut))}>
                  <Download size={15} aria-hidden="true" />
                  Not Sent Lines (CSV)
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={() => void handlePdfDownload()}>
                <FileText size={15} aria-hidden="true" />
                Download Receipt (PDF)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />

      {/* Clean 3-column summary card aligned with the table below */}
      <section aria-label="Batch summary" className="rounded-2xl border border-border bg-card">
        <dl className="grid grid-cols-1 divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="flex flex-col gap-1 p-5">
            <dt className="text-caption text-muted-foreground">Total Debit</dt>
            <dd className="tabular text-figure text-foreground">{formatMoney(sum.debit, "GHS", true)}</dd>
            <span className="tabular text-caption text-muted-foreground">
              {`${formatMoney(sum.amount, "GHS", true)} · ${formatMoney(sum.fees, "GHS", true)} fees`}
            </span>
          </div>
          <div className="flex flex-col gap-1 p-5">
            <dt className="text-caption text-muted-foreground">Payments</dt>
            <dd className="tabular text-figure text-foreground">{batch.lines.length}</dd>
            <span className="tabular text-caption text-muted-foreground">
              {[
                paid ? `${paid} paid` : "",
                processing ? `${processing} processing` : "",
                failed.length ? `${failed.length} failed` : "",
                leftOut.length ? `${leftOut.length} not sent` : "",
              ]
                .filter(Boolean)
                .join(" · ") || "Pending approval"}
            </span>
          </div>
          <div className="flex flex-col gap-1 p-5">
            <dt className="text-caption text-muted-foreground">From</dt>
            <dd className="truncate text-figure text-foreground">{account?.name ?? "—"}</dd>
            {account && (
              <span className="tabular text-caption text-muted-foreground">{`•••• ${account.number.replace(/\s/g, "").slice(-4)}`}</span>
            )}
          </div>
        </dl>

        {schedule && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-caption text-muted-foreground">Schedule</span>
              <span className="tabular text-body text-foreground">{formatSchedule(schedule)}</span>
              {scheduleStatus !== "active" && (
                <Badge variant={scheduleStatus === "paused" ? "warning" : "secondary"}>
                  {scheduleStatus === "paused" ? "Paused" : "Cancelled"}
                </Badge>
              )}
            </div>
            {canInitiate(actor) && scheduleStatus !== "cancelled" && (
              <div className="flex items-center gap-2">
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
      </section>

      {approval && (
        <section className="flex flex-col gap-3">
          <SectionHeading title="Approval Path" />
          <ApprovalTrail item={approval} layout="row" />
        </section>
      )}

      {/* Single unified Payments table with Not Sent integrated as a tab */}
      <section className="flex flex-col gap-3">
        <SectionHeading title="Payments" />

        {(showFilterBar || contextualAction) && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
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

        <div className="@container w-full min-w-0">
          <TableCard className="divide-y divide-border/60 @min-[820px]:hidden">
            {isNotSentTab
              ? pageLeftOut.map((l) => (
                  <div key={l.row} className="flex min-w-0 flex-col gap-2 p-4">
                    <div className="flex min-w-0 items-start justify-between gap-3">
                      <span className="min-w-0 flex-1 truncate text-body font-medium text-foreground">
                        {l.name || "No name"}
                      </span>
                      <span className="shrink-0 tabular text-body font-medium text-foreground">
                        GHS {l.amount.toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="flex min-w-0 items-center justify-between gap-3">
                      <span className="min-w-0 truncate text-caption text-muted-foreground">
                        {[l.bank || "—", railLabel(l.rail)].join(" · ")}
                      </span>
                      <Badge variant="warning" className="shrink-0">Not sent</Badge>
                    </div>
                    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 tabular text-caption text-muted-foreground">
                      <span>#{l.row}</span>
                      {[l.sortCode, l.account].filter(Boolean).length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{[l.sortCode, l.account].filter(Boolean).join(" · ")}</span>
                        </>
                      )}
                      {l.reference && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{l.reference}</span>
                        </>
                      )}
                    </div>
                    {l.problem && (
                      <p className="text-caption leading-snug text-muted-foreground">{l.problem}</p>
                    )}
                  </div>
                ))
              : pageLines.map((l) => {
                  const lineFee = feeFor(l.rail);
                  return (
                    <div key={l.row} className="flex min-w-0 flex-col gap-2 p-4">
                      <div className="flex min-w-0 items-start justify-between gap-3">
                        <span className="min-w-0 flex-1 truncate text-body font-medium text-foreground">{l.name}</span>
                        <span className="shrink-0 tabular text-body font-medium text-foreground">
                          GHS {l.amount.toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="flex min-w-0 items-center justify-between gap-3">
                        <span className="min-w-0 truncate text-caption text-muted-foreground">
                          {[l.bank, railLabel(l.rail)].join(" · ")}
                        </span>
                        <Badge variant={STATUS[l.status].variant} className="shrink-0">{STATUS[l.status].label}</Badge>
                      </div>
                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 tabular text-caption text-muted-foreground">
                        <span>#{l.row}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{[l.sortCode, l.account].filter(Boolean).join(" · ")}</span>
                        {lineFee > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Fee {lineFee.toFixed(2)}</span>
                          </>
                        )}
                        {l.reference && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{l.reference}</span>
                          </>
                        )}
                      </div>
                      {l.failure && (
                        <p className="text-caption leading-snug text-muted-foreground">{l.failure}</p>
                      )}
                    </div>
                  );
                })}
            {activeTotal === 0 && (
              <p className="py-8 text-center text-body text-muted-foreground">No payment matches that.</p>
            )}
          </TableCard>

          <div className="hidden @min-[820px]:block">
            <TableCard>
              <Table className="min-w-[820px]">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-10 text-center">#</TableHead>
                    <TableHead>Recipient</TableHead>
                    <TableHead>Destination</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Reference</TableHead>
                    <TableHead className="text-right">Fee</TableHead>
                    <TableHead className="text-right">Amount (GHS)</TableHead>
                    <TableHead>{isNotSentTab ? "Reason" : "Status"}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isNotSentTab
                    ? pageLeftOut.map((l) => (
                        <TableRow key={l.row}>
                          <TableCell className="tabular text-center text-caption text-muted-foreground">{l.row}</TableCell>
                          <TableCell className="max-w-[160px] truncate font-medium text-foreground">{l.name || "No name"}</TableCell>
                          <TableCell className="min-w-[180px]">
                            <div className="flex flex-col">
                              <span className="truncate text-body text-foreground">{l.bank || "—"}</span>
                              <span className="tabular text-caption text-muted-foreground">
                                {[l.sortCode, l.account].filter(Boolean).join(" · ") || "—"}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-muted-foreground">{railLabel(l.rail)}</TableCell>
                          <TableCell className="max-w-[140px] truncate text-muted-foreground">{l.reference || "—"}</TableCell>
                          <TableCell className="tabular text-right text-muted-foreground">—</TableCell>
                          <TableCell className="tabular text-right font-medium text-foreground">
                            {l.amount.toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </TableCell>
                          <TableCell className="min-w-[200px] max-w-[280px] whitespace-normal">
                            <div className="flex flex-col gap-1">
                              <Badge variant="warning">Not sent</Badge>
                              <span className="text-caption leading-snug text-muted-foreground">{l.problem}</span>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    : pageLines.map((l) => {
                        const lineFee = feeFor(l.rail);
                        return (
                          <TableRow key={l.row}>
                            <TableCell className="tabular text-center text-caption text-muted-foreground">{l.row}</TableCell>
                            <TableCell className="max-w-[160px] truncate font-medium text-foreground">{l.name}</TableCell>
                            <TableCell className="min-w-[180px]">
                              <div className="flex flex-col">
                                <span className="truncate text-body text-foreground">{l.bank}</span>
                                <span className="tabular text-caption text-muted-foreground">
                                  {[l.sortCode, l.account].filter(Boolean).join(" · ")}
                                </span>
                              </div>
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-muted-foreground">{railLabel(l.rail)}</TableCell>
                            <TableCell className="max-w-[140px] truncate text-muted-foreground">{l.reference || "—"}</TableCell>
                            <TableCell className="tabular text-right text-muted-foreground">
                              {lineFee > 0 ? lineFee.toFixed(2) : "—"}
                            </TableCell>
                            <TableCell className="tabular text-right font-medium text-foreground">
                              {l.amount.toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </TableCell>
                            <TableCell className="min-w-[200px] max-w-[280px] whitespace-normal">
                              <div className="flex flex-col gap-1">
                                <Badge variant={STATUS[l.status].variant}>{STATUS[l.status].label}</Badge>
                                {l.failure && (
                                  <span className="text-caption leading-snug text-muted-foreground">{l.failure}</span>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                  {activeTotal === 0 && (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                        No payment matches that.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableCard>
          </div>
        </div>

        <Pagination
          page={safePage}
          pageSize={PAGE_SIZE}
          total={activeTotal}
          onPageChange={setPage}
        />
      </section>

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
