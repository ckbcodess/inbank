"use client";

/**
 * Past Bulk Batches: dedicated searchable, filterable table for all company bulk uploads,
 * keeping the Upload page clean and focused on submitting a file.
 */

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import PageHeader from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/pagination";
import { SearchField } from "@/components/ui/search-field";
import { AppliedFilters, FilterPanel, type FilterGroup } from "@/components/ui/filter-panel";
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { GLASS_TILE_HOVER_CLASS } from "@/components/ui/list-card";
import { useAmountVisibility } from "@/components/providers/AmountVisibilityProvider";
import { cn } from "@/lib/utils";
import { BULK_BATCHES, batchTotals, formatBatchTimestamp, type BulkBatch } from "@/lib/corporate/bulk";
import { formatMoney } from "@/lib/mock-data";

const PAGE_SIZE = 25;

type BatchFilter = "all" | "attention" | "awaiting" | "released" | "returned";

function successRateInfo(batch: BulkBatch): { text: string; pct: string | null } {
  const total = batch.lines.length;
  if (batch.status !== "released" || total === 0) return { text: "—", pct: null };
  const paid = batch.lines.filter((l) => l.status === "paid").length;
  const pct = ((paid / total) * 100).toFixed(paid === total || paid === 0 ? 0 : 1);
  return { text: `${paid}/${total}`, pct: `${pct}%` };
}

function batchIssues(batch: BulkBatch): { failed: number; leftOut: number } {
  return {
    failed: batch.lines.filter((l) => l.status === "failed").length,
    leftOut: batch.leftOut?.length ?? 0,
  };
}

function batchStatusMeta(batch: BulkBatch): { label: string; variant: "success" | "warning" | "info" | "secondary" } {
  const { failed, leftOut } = batchIssues(batch);
  if (batch.status === "awaiting-approval") {
    return { label: "Pending approval", variant: "secondary" };
  }
  if (batch.status === "returned") {
    return { label: "Returned", variant: "info" };
  }
  if (failed > 0) {
    return { label: `${failed} failed`, variant: "warning" };
  }
  if (leftOut > 0) {
    return { label: `${leftOut} not sent`, variant: "warning" };
  }
  return { label: "Released", variant: "success" };
}

export default function BulkHistoryPage() {
  const router = useRouter();
  const { showAmounts } = useAmountVisibility();
  const [filter, setFilter] = useState<BatchFilter>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const counts = useMemo(() => {
    let attention = 0;
    let awaiting = 0;
    let released = 0;
    let returned = 0;
    for (const b of BULK_BATCHES) {
      const { failed, leftOut } = batchIssues(b);
      if (b.status === "awaiting-approval") awaiting++;
      else if (b.status === "returned") returned++;
      else if (failed > 0 || leftOut > 0) attention++;
      else released++;
    }
    return { all: BULK_BATCHES.length, attention, awaiting, released, returned };
  }, []);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return BULK_BATCHES.filter((b) => {
      const { failed, leftOut } = batchIssues(b);
      if (filter === "attention" && !(b.status === "released" && (failed > 0 || leftOut > 0))) return false;
      if (filter === "awaiting" && b.status !== "awaiting-approval") return false;
      if (filter === "released" && !(b.status === "released" && failed === 0 && leftOut === 0)) return false;
      if (filter === "returned" && b.status !== "returned") return false;
      if (!query) return true;
      return (
        b.name.toLowerCase().includes(query) ||
        b.id.toLowerCase().includes(query) ||
        (b.fileName ?? "").toLowerCase().includes(query) ||
        b.submittedBy.toLowerCase().includes(query)
      );
    });
  }, [filter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const pageRows = filtered.slice(pageStart, pageStart + PAGE_SIZE);

  return (
    <div className="flex w-full flex-col gap-5">
      <PageHeader
        title="Past Batches"
        backTo={{ href: "/business/payments/bulk", label: "Bulk Upload" }}
      />

      <div className="flex flex-col">
        <div className="flex w-full items-center gap-2">
          <SearchField
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search batch, ID, file or sender"
          />
          <FilterPanel
            groups={[
              {
                id: "status",
                label: "Status",
                kind: "single",
                value: filter,
                anyValue: "all",
                anyLabel: "All Statuses",
                options: [
                  ...(counts.attention > 0 ? [{ value: "attention", label: `Needs Attention (${counts.attention})` }] : []),
                  ...(counts.awaiting > 0 ? [{ value: "awaiting", label: `Pending (${counts.awaiting})` }] : []),
                  { value: "released", label: `Released (${counts.released})` },
                  ...(counts.returned > 0 ? [{ value: "returned", label: `Returned (${counts.returned})` }] : []),
                ],
                onChange: (v) => {
                  setFilter(v as BatchFilter);
                  setPage(1);
                },
              },
            ] satisfies FilterGroup[]}
            onClear={() => {
              setFilter("all");
              setPage(1);
            }}
          />
        </div>
        <AppliedFilters
          groups={[
            {
              id: "status",
              label: "Status",
              kind: "single",
              value: filter,
              anyValue: "all",
              anyLabel: "All Statuses",
              options: [
                ...(counts.attention > 0 ? [{ value: "attention", label: "Needs Attention" }] : []),
                ...(counts.awaiting > 0 ? [{ value: "awaiting", label: "Pending" }] : []),
                { value: "released", label: "Released" },
                ...(counts.returned > 0 ? [{ value: "returned", label: "Returned" }] : []),
              ],
              onChange: (v) => {
                setFilter(v as BatchFilter);
                setPage(1);
              },
            },
          ] satisfies FilterGroup[]}
          layout="row"
        />
      </div>

      <div className="@container w-full min-w-0">
        <div className="flex flex-col gap-3 @min-[840px]:hidden">
          {pageRows.map((batch) => {
            const sum = batchTotals(batch);
            const status = batchStatusMeta(batch);
            const href = `/business/payments/bulk/${batch.id}`;
            return (
              <Link
                key={batch.id}
                href={href}
                className={cn(
                  GLASS_TILE_HOVER_CLASS,
                  "flex min-w-0 flex-col gap-3 rounded-2xl p-4 shadow-[var(--shadow-card)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                )}
              >
                <div className="flex min-w-0 items-start justify-between gap-3">
                  <span className="min-w-0 flex-1 truncate text-body font-medium text-foreground">{batch.name}</span>
                  <span className="shrink-0 tabular text-body font-medium text-foreground">
                    {formatMoney(sum.amount, "GHS", showAmounts)}
                  </span>
                </div>
                <div className="flex min-w-0 items-center justify-between gap-3">
                  <span className="tabular truncate text-caption text-muted-foreground">
                    {(() => {
                      const rate = successRateInfo(batch);
                      return rate.pct
                        ? `${batch.id} · ${rate.text} (${rate.pct})`
                        : `${batch.id} · ${batch.lines.length} ${batch.lines.length === 1 ? "payment" : "payments"}`;
                    })()}
                  </span>
                  <Badge variant={status.variant} className="shrink-0">{status.label}</Badge>
                </div>
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 tabular text-caption text-muted-foreground">
                  <span>{formatBatchTimestamp(batch.submittedAt)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{batch.submittedBy}</span>
                </div>
              </Link>
            );
          })}
          {pageRows.length === 0 && (
            <TableCard>
              <p className="py-8 text-center text-body text-muted-foreground">No batches match your search.</p>
            </TableCard>
          )}
        </div>

        <div className="hidden @min-[840px]:block">
          <TableCard>
            <Table className="min-w-[840px]">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Date</TableHead>
                  <TableHead>Batch</TableHead>
                  <TableHead>Batch ID</TableHead>
                  <TableHead>Submitted By</TableHead>
                  <TableHead className="text-right">Success Rate</TableHead>
                  <TableHead className="text-right">Total (GHS)</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageRows.map((batch) => {
                  const sum = batchTotals(batch);
                  const status = batchStatusMeta(batch);
                  const href = `/business/payments/bulk/${batch.id}`;
                  return (
                    <TableRow
                      key={batch.id}
                      className="cursor-pointer"
                      onClick={() => router.push(href)}
                    >
                      <TableCell className="tabular whitespace-nowrap text-muted-foreground">
                        {formatBatchTimestamp(batch.submittedAt)}
                      </TableCell>
                      <TableCell>
                        <Link
                          href={href}
                          onClick={(e) => e.stopPropagation()}
                          className="block min-w-0 truncate text-body font-medium text-foreground"
                        >
                          {batch.name}
                        </Link>
                      </TableCell>
                      <TableCell className="tabular whitespace-nowrap text-muted-foreground">{batch.id}</TableCell>
                      <TableCell className="text-muted-foreground">{batch.submittedBy}</TableCell>
                      <TableCell className="tabular text-right whitespace-nowrap">
                        {(() => {
                          const rate = successRateInfo(batch);
                          if (!rate.pct) return <span className="text-muted-foreground">{rate.text}</span>;
                          return (
                            <>
                              <span className="text-foreground">{rate.text}</span>{" "}
                              <span className="text-muted-foreground">({rate.pct})</span>
                            </>
                          );
                        })()}
                      </TableCell>
                      <TableCell className="tabular text-right">{formatMoney(sum.amount, "GHS", showAmounts).replace(/^GHS\s*/, "")}</TableCell>
                      <TableCell>
                        <Badge variant={status.variant}>{status.label}</Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {pageRows.length === 0 && (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                      No batches match your search.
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
        total={filtered.length}
        onPageChange={setPage}
      />
    </div>
  );
}
