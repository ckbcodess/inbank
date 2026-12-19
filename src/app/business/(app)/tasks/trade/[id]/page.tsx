"use client";

/**
 * Trade Approval Details — section 4, state model 13.5.
 *
 * The SECOND of the two approval screens, entirely separate from Payment
 * Approval Details. Trade review needs three things payments never do:
 * documents, version comparison, and a clarification loop — which is exactly
 * why the doc split them rather than making one conditional screen.
 *
 * 13.5 states:
 *   awaiting-decision         — document viewer present
 *   documents-incomplete      — decision controls blocked until resolved
 *   version-comparison        — VISUAL DIFF of v(n) vs v(n-1), not two docs
 *                               side by side
 *   returned-for-clarification— visually + functionally distinct from Rejected
 *                               (FR-13); recoverable, carries forward
 *   decision-submitted        — transient
 */

import { Fact } from "@/components/ui/fact";
import { use, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Download,
  FileText,
  FileWarning,
  GitCompare,
  MessageSquareWarning,
  XCircle,
} from "@/components/ui/icons";
import PageHeader from "@/components/layout/PageHeader";
import NextTask from "@/components/corporate/approvals/NextTask";
import { cn } from "@/lib/utils";
import { LIST_CARD_CLASS } from "@/components/ui/list-card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StateSwitcher } from "@/components/states/StateSwitcher";
import RejectionDialog from "@/components/approvals/RejectionDialog";
import ReturnForClarificationDialog from "@/components/approvals/ReturnForClarificationDialog";
import type { TradeApprovalState } from "@/lib/states";
import { formatMoney } from "@/lib/mock-data";
import { TRADE_DOCUMENTS, TRADE_VERSIONS, VERSION_DIFF, currentStep, findApproval } from "@/lib/corporate/approvals";
import { businessTransactions } from "@/lib/corporate/accounts";
import { useSession } from "@/lib/session-store";

const STATES: readonly TradeApprovalState[] = [
  "awaiting-decision",
  "documents-incomplete",
  "version-comparison",
  "returned-for-clarification",
  "decision-submitted",
] as const;

const STATE_LABEL: Record<TradeApprovalState, string> = {
  "awaiting-decision": "Awaiting decision",
  "documents-incomplete": "Documents missing",
  "version-comparison": "Version comparison",
  "returned-for-clarification": "Returned for clarification",
  "decision-submitted": "Decision submitted",
};

export default function TradeApprovalDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const item = findApproval(id);
  const actor = useSession((s) => s.actor);

  const [state, setState] = useState<TradeApprovalState>("awaiting-decision");
  const [rejectOpen, setRejectOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const [outcome, setOutcome] = useState<"approved" | "rejected" | null>(null);
  const [activeDoc, setActiveDoc] = useState(TRADE_DOCUMENTS[0].id);
  const [clarificationNote, setClarificationNote] = useState("");

  if (!item || item.type !== "trade") {
    return <PageHeader title="Approval Not Found" backTo={{ href: "/business/tasks", label: "Tasks" }} />;
  }

  if (actor?.name === item.submittedBy) {
    const latest = [...item.trail].reverse().find((event) => event.action !== "submitted");
    const waitingFor = item.status === "open" ? currentStep(item)?.assignedTo : undefined;
    const tradeId = businessTransactions().find((transaction) => transaction.reference === item.reference)?.tradeId;
    const stateLabel = item.status === "open" ? "Pending" : item.status === "authorised" ? "Approved" : "Returned";
    return (
      <div className="mx-auto flex w-full max-w-[960px] flex-col gap-8">
        <PageHeader
          title="Trade request"
          badge={<Badge variant={item.status === "open" ? "warning" : item.status === "authorised" ? "success" : "info"}>{stateLabel}</Badge>}
          backTo={{ href: "/business/tasks", label: "Tasks" }}
        />
        <section className={cn(LIST_CARD_CLASS, "flex flex-col gap-6 p-5 sm:p-8")} aria-label="Trade request details">
          <div className="border-b border-border pb-5">
            <span className="text-caption text-muted-foreground">Trade value</span>
            <p className="mt-2 text-display leading-none tracking-[var(--ls-heading)] text-foreground tabular">
              {formatMoney(item.amount, item.currency)}
            </p>
          </div>
          <dl className="grid gap-5 sm:grid-cols-2">
            <Fact label="Reference" value={item.reference} mono />
            <Fact label="Counterparty" value={item.counterparty} />
            <Fact label="Instrument" value={item.description} />
            <Fact label="Submitted" value={`${item.submittedBy} · ${item.submittedAt}`} mono />
            {waitingFor && <Fact label="Waiting for" value={waitingFor} />}
          </dl>
          {item.status === "open" ? (
            <p className="border-t border-border pt-5 text-body text-muted-foreground">
              Your request is in Tasks and is waiting for authorisation.
            </p>
          ) : item.status === "returned" ? (
            <div className="border-t border-border pt-5">
              <p className="text-body text-warning-text">Returned for clarification{latest?.by ? ` by ${latest.by}` : ""}</p>
              {latest?.comment && <p className="mt-2 text-body leading-relaxed text-muted-foreground">“{latest.comment}”</p>}
              {tradeId && (
                <Button size="xl" nativeButton={false} render={<Link href={`/business/trade/${tradeId}`} />} className="mt-4">
                  Edit and resubmit
                </Button>
              )}
            </div>
          ) : (
            <p className="border-t border-border pt-5 text-body text-muted-foreground">
              This request was approved{latest?.by ? ` by ${latest.by}` : ""}.
            </p>
          )}
        </section>
      </div>
    );
  }

  const currentVersion = TRADE_VERSIONS[TRADE_VERSIONS.length - 1];
  const previousVersion = TRADE_VERSIONS[TRADE_VERSIONS.length - 2];
  const missingDocs = TRADE_DOCUMENTS.filter((d) => d.status === "missing");
  const doc = TRADE_DOCUMENTS.find((d) => d.id === activeDoc) ?? TRADE_DOCUMENTS[0];

  // 13.5: decision controls are blocked while required documents are missing.
  const decisionBlocked = state === "documents-incomplete";
  const isTerminal = state === "decision-submitted" || state === "returned-for-clarification";

  function submitDecision(kind: "approved" | "rejected") {
    setOutcome(kind);
    setState("decision-submitted");
  }

  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        title="Trade Approval"
        badge={
          <Badge
            variant={
              state === "decision-submitted"
                ? outcome === "rejected"
                  ? "destructive"
                  : "success"
                : "warning"
            }
          >
            {state === "decision-submitted"
              ? outcome === "rejected"
                ? "Rejected"
                : "Approved"
              : "Needs Your Approval"}
          </Badge>
        }
        description={`${item.reference} · submitted by ${item.submittedBy}`}
        backTo={{ href: "/business/tasks", label: "Tasks" }}
      />

      <StateSwitcher
        section="13.5"
        states={STATES}
        value={state}
        onChange={(next) => {
          setState(next);
          if (next !== "decision-submitted") setOutcome(null);
        }}
        labels={STATE_LABEL}
      />

      {/* ── Returned for clarification — WARNING tone, recoverable.
             Compare with the destructive treatment of a rejection below. ── */}
      {state === "returned-for-clarification" && (
        <div className="rounded-2xl border border-warning/40 bg-warning/5 p-4">
          <div className="flex items-start gap-2">
            <MessageSquareWarning
              size={18}
              aria-hidden="true"
              className="mt-px shrink-0 text-warning-text"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-body text-warning-text">
                  Returned to submitter for clarification
                </p>
                <Badge variant="warning">Awaiting response</Badge>
              </div>
              <p className="mt-2 text-body leading-relaxed text-foreground/90">
                This request is still live. {item.submittedBy} has been asked to respond and will
                resubmit as v{TRADE_VERSIONS.length + 1}, which you&apos;ll be able to compare against
                v{currentVersion.version}.
              </p>
              {clarificationNote && (
                <blockquote className="mt-2 rounded-lg border-l-2 border-warning/50 bg-background/60 px-3 py-2 text-body text-foreground">
                  {clarificationNote}
                </blockquote>
              )}
              <p className="mt-2 text-caption text-muted-foreground">
                This is not a rejection — nothing has been cancelled and no new request is needed.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Transient decision confirmation */}
      {state === "decision-submitted" && (
        <div
          className={`flex items-start gap-2 rounded-2xl border p-4 ${
            outcome === "rejected"
              ? "border-destructive/30 bg-destructive/5"
              : "border-success/30 bg-success/5"
          }`}
        >
          {outcome === "rejected" ? (
            <XCircle size={17} aria-hidden="true" className="mt-px shrink-0 text-destructive" />
          ) : (
            <CheckCircle2
              size={17}
              aria-hidden="true"
              className="mt-px shrink-0 text-success-text"
            />
          )}
          <div>
            <p className="text-body text-foreground">
              {outcome === "rejected" ? "Trade request rejected" : "Trade request approved"}
            </p>
            <p className="mt-1 text-body leading-relaxed text-muted-foreground">
              {outcome === "rejected"
                ? "This request is closed. A new request is required to proceed."
                : "The request moves to bank operations for processing."}
            </p>
          </div>
        </div>
      )}

      {/* Documents missing — blocks the decision (13.5) */}
      {state === "documents-incomplete" && (
        <div className="flex items-start gap-2 rounded-2xl border border-warning/40 bg-warning/5 p-4">
          <FileWarning
            size={17}
            aria-hidden="true"
            className="mt-px shrink-0 text-warning-text"
          />
          <div>
            <p className="text-body text-warning-text">
              {missingDocs.length} required document{missingDocs.length === 1 ? "" : "s"} not attached
            </p>
            <p className="mt-2 text-body leading-relaxed text-foreground/90">
              You can&apos;t approve this request until{" "}
              {missingDocs.map((d) => d.name).join(", ")} {missingDocs.length === 1 ? "is" : "are"}{" "}
              provided. Return it for clarification to ask the submitter for the missing paperwork.
            </p>
          </div>
        </div>
      )}

      {/* Trade summary */}
      <section className={cn(LIST_CARD_CLASS, "p-4")}>
        <div className="border-b border-border pb-4">
          <span className="text-caption text-muted-foreground">Trade value</span>
          <p className="mt-2 text-display leading-none tracking-[var(--ls-heading)] text-foreground tabular">
            {formatMoney(item.amount, item.currency)}
          </p>
        </div>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 pt-4 sm:grid-cols-2">
          <Fact label="Reference" value={item.reference} mono />
          <Fact label="Counterparty" value={item.counterparty} />
          <Fact label="Instrument" value={item.description} />
          <Fact label="Submitted by" value={item.submittedBy} />
          <Fact label="Submitted at" value={item.submittedAt} mono />
          <Fact label="Current version" value={`v${currentVersion.version} — ${currentVersion.summary}`} />
        </dl>
      </section>

      {/* ── Version comparison — a real field-level diff, per 13.5 ── */}
      {state === "version-comparison" ? (
        <section className={cn(LIST_CARD_CLASS)}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
            <div className="flex items-center gap-2">
              <GitCompare size={16} aria-hidden="true" className="text-muted-foreground" />
              <h2 className="text-h4 text-foreground">
                Comparing v{previousVersion.version} → v{currentVersion.version}
              </h2>
            </div>
            <Button variant="outline" size="sm" onClick={() => setState("awaiting-decision")}>
              Close Comparison
            </Button>
          </div>

          <div className="grid grid-cols-[1fr_auto_1fr] gap-x-3 border-b border-border bg-muted/30 px-4 py-2 text-caption text-muted-foreground">
            <span>v{previousVersion.version} — {previousVersion.submittedAt}</span>
            <span />
            <span>v{currentVersion.version} — {currentVersion.submittedAt}</span>
          </div>

          <ul className="flex flex-col gap-0.5">
            {VERSION_DIFF.map((row) => (
              <li
                key={row.field}
                className={`px-4 py-2 ${row.changed ? "bg-warning/5" : ""}`}
              >
                <p className="mb-2 text-caption text-muted-foreground">{row.field}</p>
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-x-3">
                  <span
                    className={`text-body tabular ${
                      row.changed
                        ? "text-destructive line-through decoration-destructive/40"
                        : "text-muted-foreground"
                    }`}
                  >
                    {row.previous}
                  </span>
                  <ArrowRight
                    size={14}
                    aria-hidden="true"
                    className={row.changed ? "text-warning-text" : "text-muted-foreground/40"}
                  />
                  <span
                    className={`text-body tabular ${
                      row.changed ? "text-success-text" : "text-muted-foreground"
                    }`}
                  >
                    {row.current}
                  </span>
                </div>
              </li>
            ))}
          </ul>

          <p className="border-t border-border px-4 py-2 text-caption text-muted-foreground">
            {VERSION_DIFF.filter((r) => r.changed).length} of {VERSION_DIFF.length} fields changed
            between these versions.
          </p>
        </section>
      ) : (
        /* ── Document viewer — present in the default awaiting-decision state ── */
        <section className={cn(LIST_CARD_CLASS)}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
            <h2 className="text-h4 text-foreground">Documents</h2>
            <Button variant="outline" size="sm" onClick={() => setState("version-comparison")}>
              <GitCompare size={14} aria-hidden="true" />
              Compare v{previousVersion.version} → v{currentVersion.version}
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[240px_1fr]">
            {/* Document list */}
            <ul className="divide-y divide-border border-b border-border md:border-b-0 md:border-r">
              {TRADE_DOCUMENTS.map((d) => {
                const isActive = d.id === activeDoc;
                const isMissing = d.status === "missing";
                return (
                  <li key={d.id}>
                    <button
                      type="button"
                      onClick={() => !isMissing && setActiveDoc(d.id)}
                      disabled={isMissing}
                      className={`flex w-full items-center gap-2 px-3 py-2 text-left transition-colors ${
                        isActive && !isMissing ? "bg-[var(--active-bg)]" : "hover:bg-muted/50"
                      } ${isMissing ? "cursor-not-allowed opacity-60" : ""}`}
                    >
                      <FileText
                        size={15}
                        aria-hidden="true"
                        className={isMissing ? "text-warning-text" : "text-muted-foreground"}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-body text-foreground">{d.name}</span>
                        <span className="block text-caption text-muted-foreground">
                          {isMissing ? "Not provided" : `${d.pages} pages · ${d.type}`}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>

            {/* Viewer pane */}
            <div className="flex min-h-[320px] flex-col">
              <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2">
                <div className="min-w-0">
                  <p className="truncate text-body text-foreground">{doc.name}</p>
                  <p className="text-caption text-muted-foreground tabular">
                    {doc.pages} pages · uploaded {doc.uploadedAt}
                  </p>
                </div>
                <Button variant="ghost" size="icon-sm" aria-label="Download document">
                  <Download size={15} aria-hidden="true" />
                </Button>
              </div>

              {/* Document surface stand-in */}
              <div className="flex flex-1 items-center justify-center bg-muted/30 p-5">
                <div className="flex aspect-[1/1.294] w-full max-w-[260px] flex-col gap-2 rounded-lg border border-border bg-background p-4 shadow-sm">
                  <div className="h-1.5 w-1/2 rounded-sm bg-muted" />
                  <div className="h-1.5 w-3/4 rounded-sm bg-muted" />
                  <div className="mt-2 h-1.5 w-full rounded-sm bg-muted" />
                  <div className="h-1.5 w-full rounded-sm bg-muted" />
                  <div className="h-1.5 w-2/3 rounded-sm bg-muted" />
                  <div className="mt-auto flex items-center justify-between">
                    <div className="h-1.5 w-1/3 rounded-sm bg-muted" />
                    <div className="h-5 w-5 rounded-full bg-muted" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ── Decision controls — three outcomes, unlike payment's two ── */}
      {!isTerminal && (
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => submitDecision("approved")} disabled={decisionBlocked}>
            <CheckCircle2 size={15} aria-hidden="true" />
            Approve Trade
          </Button>

          {/* Recoverable path — visually secondary, warning-toned, not destructive */}
          <Button
            variant="outline"
            onClick={() => setReturnOpen(true)}
            className="border-warning/40 text-warning-text hover:bg-warning/10"
          >
            <MessageSquareWarning size={15} aria-hidden="true" />
            Return for Clarification
          </Button>

          {/* Terminal path */}
          <Button variant="destructive" onClick={() => setRejectOpen(true)}>
            <XCircle size={15} aria-hidden="true" />
            Reject
          </Button>

          {decisionBlocked && (
            <p className="w-full text-caption text-muted-foreground">
              Approval is unavailable while required documents are missing. Returning for
              clarification is still available.
            </p>
          )}
        </div>
      )}

      {isTerminal && <NextTask after={item.id} />}

      <RejectionDialog
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        reference={item.reference}
        onConfirm={() => {
          setRejectOpen(false);
          submitDecision("rejected");
        }}
      />

      <ReturnForClarificationDialog
        open={returnOpen}
        onOpenChange={setReturnOpen}
        reference={item.reference}
        nextVersion={TRADE_VERSIONS.length + 1}
        onConfirm={({ note }) => {
          setReturnOpen(false);
          setClarificationNote(note);
          setState("returned-for-clarification");
        }}
      />
    </div>
  );
}

