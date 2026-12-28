"use client";

/**
 * Fee Concessions — BRD FR-37.
 *
 * "The system shall support automated creation, maintenance, and application of
 * approved fee concessions", so that manual fee reversals are eliminated. The
 * point of the requirement is that application is automatic once approved —
 * this screen maintains the concessions, it does not apply them by hand, and
 * there is deliberately no "reverse a fee" action anywhere on it.
 *
 * Bank Admin only (FR-37 addresses a Bank Administrator). State model: 13.1.
 */

import { Skeleton } from "skullet/react";
import { useMemo, useState } from "react";
import { Percent, Plus } from "@/components/ui/icons";
import PageHeader from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { GLASS_TILE_CLASS } from "@/components/ui/list-card";
import { cn } from "@/lib/utils";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { Badge } from "@/components/ui/badge";
import { StateSwitcher } from "@/components/states/StateSwitcher";
import {
  FilteredEmptyState,
  ListErrorState,
  ListSkeleton,
  PartialLoadFooter,
  TrueEmptyState,
} from "@/components/states/ListStates";
import { LIST_STATE_LABEL, type ListState } from "@/lib/states";
import { FEE_CONCESSIONS, formatDate, type FeeConcession } from "@/lib/mock-data";
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const LIST_STATES: readonly ListState[] = [
  "loading",
  "empty",
  "filtered-empty",
  "populated",
  "partial-load",
  "error",
] as const;

const STATUS_VARIANT: Record<FeeConcession["status"], "success" | "warning" | "secondary"> = {
  Active: "success",
  "Pending approval": "warning",
  Expired: "secondary",
};

export default function FeeConcessionsPage() {
  const [state, setState] = useState<ListState>("populated");
  const [query, setQuery] = useState("");

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return FEE_CONCESSIONS;
    return FEE_CONCESSIONS.filter(
      (f) => f.customer.toLowerCase().includes(q) || f.feeType.toLowerCase().includes(q),
    );
  }, [query]);

  const effective: ListState =
    state === "populated" && query.trim() && results.length === 0 ? "filtered-empty" : state;

  const rows = effective === "partial-load" ? FEE_CONCESSIONS : results;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Fee Concessions"
        description="Approved concessions are applied automatically at transaction time. Maintaining them here removes the need for manual fee reversals."
        actions={
          <Button>
            <Plus size={14} strokeWidth={1.9} aria-hidden="true" />
            New concession
          </Button>
        }
      />

      <StateSwitcher
        section="13.1"
        states={LIST_STATES}
        value={state}
        onChange={setState}
        labels={LIST_STATE_LABEL}
      />

      {/* Search Header */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-body font-medium text-foreground">
          Concessions ({results.length})
        </span>
        <ExpandableSearch
          value={query}
          onChange={setQuery}
          placeholder="Search by customer or fee"
          tooltip="Search fee concessions"
          inputWidthClassName="w-56 sm:w-70"
        />
      </div>

      {effective === "loading" && !(rows.length > 0) && (
        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <ListSkeleton rows={4} />
        </div>
      )}

      {effective === "error" && (
        <ListErrorState
          onRetry={() => setState("populated")}
          description="We could not load fee concessions. Existing concessions are still being applied — try again."
        />
      )}

      {effective === "empty" && (
        <TrueEmptyState
          icon={<Percent size={20} strokeWidth={1.7} aria-hidden="true" />}
          title="No concessions configured"
          description="Standard tariffs apply to every customer until a concession is created and approved."
          action={
            <Button>
              <Plus size={14} aria-hidden="true" />
              New concession
            </Button>
          }
        />
      )}

      {effective === "filtered-empty" && (
        <FilteredEmptyState
          onReset={() => {
            setQuery("");
            setState("populated");
          }}
          description="No concessions match your search. Clear it to see every configured concession."
        />
      )}

      {(effective === "populated" || effective === "partial-load" || (effective === "loading" && rows.length > 0)) && (
      <Skeleton loading={effective === "loading"}>
        <div className="@container w-full min-w-0">
          <div className="flex flex-col gap-3 @min-[720px]:hidden">
            {rows.map((fee) => (
              <div
                key={fee.id}
                className={cn(
                  GLASS_TILE_CLASS,
                  "flex min-w-0 flex-col gap-3 rounded-2xl p-4 shadow-[var(--shadow-card)]"
                )}
              >
                <div className="flex min-w-0 items-start justify-between gap-3">
                  <span className="min-w-0 flex-1 truncate text-body font-medium text-foreground">{fee.customer}</span>
                  <span className="shrink-0 tabular text-body font-medium text-foreground">
                    {fee.concessionPct}%
                  </span>
                </div>
                <div className="flex min-w-0 items-center justify-between gap-3">
                  <span className="min-w-0 truncate text-caption text-muted-foreground">{fee.feeType}</span>
                  <Badge variant={STATUS_VARIANT[fee.status]} className="shrink-0">{fee.status}</Badge>
                </div>
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 tabular text-caption text-muted-foreground">
                  <span>{formatDate(fee.effectiveFrom)} — {formatDate(fee.effectiveTo)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{fee.approvedBy}</span>
                </div>
              </div>
            ))}
            {effective === "partial-load" && <PartialLoadFooter />}
          </div>

          <div className="hidden @min-[720px]:block">
            <TableCard>
              <Table className="min-w-[720px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>Effective</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Fee type</TableHead>
                    <TableHead className="text-right">Concession</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Approved by</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((fee) => (
                    <TableRow key={fee.id}>
                      <TableCell className="whitespace-nowrap text-muted-foreground tabular">
                        {formatDate(fee.effectiveFrom)} — {formatDate(fee.effectiveTo)}
                      </TableCell>
                      <TableCell className="text-foreground">{fee.customer}</TableCell>
                      <TableCell className="text-muted-foreground">{fee.feeType}</TableCell>
                      <TableCell className="text-right text-foreground tabular">
                        {fee.concessionPct}%
                      </TableCell>
                      <TableCell>
                        <Badge variant={STATUS_VARIANT[fee.status]}>{fee.status}</Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{fee.approvedBy}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              {effective === "partial-load" && <PartialLoadFooter />}
            </TableCard>
          </div>
        </div>
      </Skeleton>
      )}
    </div>
  );
}
