"use client";

/**
 * Audit Log — BRD FR-21 ("searchable activity logs"), NFR-05 ("immutable audit
 * logs for all user actions, configuration changes, and transactions").
 *
 * Admin Portal shell only. Section 8's compliance pattern ends at "immutable
 * audit log" — this is the surface that promise resolves to, which is why
 * suspension, card block/unblock and limit changes all appear here.
 *
 * There is deliberately no edit or delete affordance anywhere on this screen:
 * immutability is a property the UI has to visibly honour, not just claim.
 *
 * State model: 13.1 list pattern.
 */

import { Skeleton } from "skullet/react";
import { useMemo, useState } from "react";
import { Lock, ShieldCheck } from "@/components/ui/icons";
import PageHeader from "@/components/layout/PageHeader";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { AppliedFilters, FilterPanel, type FilterGroup } from "@/components/ui/filter-panel";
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
import { AUDIT_EVENTS, formatDateTime } from "@/lib/mock-data";

const LIST_STATES: readonly ListState[] = [
  "loading",
  "empty",
  "filtered-empty",
  "populated",
  "partial-load",
  "error",
] as const;

type ChannelFilter = "all" | "Internet Banking" | "Admin Portal";

const CHANNEL_OPTIONS = [
  { value: "Internet Banking", label: "Internet Banking" },
  { value: "Admin Portal", label: "Admin Portal" },
];

export default function AuditLogPage() {
  const [state, setState] = useState<ListState>("populated");
  const [query, setQuery] = useState("");
  const [channel, setChannel] = useState<ChannelFilter>("all");

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return AUDIT_EVENTS.filter((e) => {
      if (channel !== "all" && e.channel !== channel) return false;
      if (!q) return true;
      return (
        e.actor.toLowerCase().includes(q) ||
        e.action.toLowerCase().includes(q) ||
        e.target.toLowerCase().includes(q) ||
        e.role.toLowerCase().includes(q)
      );
    });
  }, [query, channel]);

  const filtersApplied = query.trim() !== "" || channel !== "all";
  const effective: ListState =
    state === "populated" && filtersApplied && results.length === 0 ? "filtered-empty" : state;

  const rows = effective === "partial-load" ? AUDIT_EVENTS : results;

  function resetFilters() {
    setQuery("");
    setChannel("all");
    setState("populated");
  }

  const filterGroups: FilterGroup[] = [
    {
      id: "channel",
      kind: "single",
      label: "Channel",
      options: CHANNEL_OPTIONS,
      value: channel,
      onChange: (v) => setChannel(v as ChannelFilter),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Audit Log"
        description="Every user action, configuration change and transaction decision, with the actor, the time and the reason given. Entries are append-only and cannot be edited or removed."
      />

      <StateSwitcher
        section="13.1"
        states={LIST_STATES}
        value={state}
        onChange={setState}
        labels={LIST_STATE_LABEL}
      />

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <FilterPanel groups={filterGroups} onClear={() => setChannel("all")} align="start" />
          <AppliedFilters groups={filterGroups} layout="inline" />
        </div>

        <ExpandableSearch
          value={query}
          onChange={setQuery}
          placeholder="Search by actor or action"
          tooltip="Search audit log"
          inputWidthClassName="w-56 sm:w-70"
        />
      </div>

      {effective === "loading" && !(rows.length > 0) && (
        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <ListSkeleton rows={6} />
        </div>
      )}

      {effective === "error" && (
        <ListErrorState
          onRetry={() => setState("populated")}
          description="We could not load the audit log. No entries have been lost — the log is append-only. Try again."
        />
      )}

      {effective === "empty" && (
        <TrueEmptyState
          icon={<ShieldCheck size={20} strokeWidth={1.7} aria-hidden="true" />}
          title="No activity recorded yet"
          description="Once users log in and act on transactions, every action will be recorded here with its actor and timestamp."
        />
      )}

      {effective === "filtered-empty" && (
        <FilteredEmptyState
          onReset={resetFilters}
          description="No audit entries match these filters. Clear them to see the full log."
        />
      )}

      {(effective === "populated" || effective === "partial-load" || (effective === "loading" && rows.length > 0)) && (
      <Skeleton loading={effective === "loading"}>
        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <ul className="divide-y divide-border">
            {rows.map((event) => (
              <li key={event.id} className="flex items-start gap-3 px-3 py-3">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                  <Lock size={15} aria-hidden="true" />
                </span>

                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-body text-foreground">{event.action}</span>
                    <Badge variant={event.channel === "Admin Portal" ? "secondary" : "outline"}>
                      {event.channel}
                    </Badge>
                  </div>
                  <span className="mt-0.5 break-words text-body text-muted-foreground">
                    {event.target}
                  </span>
                  <span className="mt-2 text-caption text-muted-foreground">
                    {event.actor} · {event.role} · IP {event.ip}
                  </span>
                </div>

                <span className="shrink-0 text-right text-caption text-muted-foreground tabular">
                  {formatDateTime(event.timestamp)}
                </span>
              </li>
            ))}
          </ul>

          {effective === "partial-load" && <PartialLoadFooter />}
        </div>
      </Skeleton>
      )}

      <p className="text-caption leading-relaxed text-muted-foreground">
        Retention follows FR-21 — entries remain searchable for at least the configured retention
        period. Export for regulatory review is handled through Reports.
      </p>
    </div>
  );
}
