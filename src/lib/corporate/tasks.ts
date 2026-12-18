/**
 * Tasks: everything waiting on the logged-in business user, in one list (designer, 2026-12-06). The home's strip
 * counts them and the Tasks page (`/business/tasks`; old `/business/approvals` links redirect)
 * lists them. Approvals are one kind among them.
 *
 *   approval      a payment, trade request or new beneficiary waiting for this person to authorise it
 *   submitted     the person's own payment, waiting for someone else to authorise it (designer, 2026-12-09), so an
 *                 initiator can see what they sent is still in the chain. Nothing for them to do: `needsYou` leaves
 *                 it out of the nav count and of stepping through tasks.
 *   sent-back     the person's own payment, returned with a comment
 *   failed        a payment that didn't go through, for people who can pay again
 *
 * The page and the home strip group them by the same status names as the payment lists (designer, 2026-12-06):
 * Pending Approval (approvals and submitted), Returned (sent back) and Failed. `TaskFilter` is that grouping.
 *
 * Each kind comes from what the person can do, never from a role name, so a Viewer has none and a Super Admin
 * can have all three.
 */

import type { Actor } from "../roles";
import { APPROVAL_QUEUE, currentStep, eligibility, findApprovalByReference, queueFor } from "./approvals";
import { canSeeAccount, queueChanged } from "./controls";
import { businessTransactions } from "./accounts";
import { TRADE_FINANCE_OPEN } from "../launch";
import { listBeneficiaries } from "./beneficiaries";
import { findRequest, listRequests, requestsAwaiting, requestsRaisedBy } from "./requests";
import { canInitiate, isApprover, type ApprovalStepKind } from "./roles";

export type TaskKind = "approval" | "submitted" | "sent-back" | "failed";
/** Non-financial requests reviewed from Tasks, such as a beneficiary or mandate change. */
export type ApprovalRequestType = "beneficiary" | "user-change" | "other";

export const TASK_KINDS: readonly TaskKind[] = ["approval", "submitted", "sent-back", "failed"] as const;

/** Whether the task waits on the person themself, rather than showing them where their own payment is. */
export function needsYou(task: Pick<Task, "kind">): boolean {
  return task.kind !== "submitted";
}

/**
 * The number on the sidebar's Tasks item: what is waiting on this person now. Payments they sent that wait on someone
 * else are not in it (nothing for them to do), and a payment they paid again has left it. One source, so the nav, the
 * home and the approval screens never disagree.
 */
export function needsYouCount(actor: Actor | null | undefined): number {
  return tasksFor(actor).filter(needsYou).length;
}

/** The status a task is filed under: the Tasks page's filter and the strip's `?kind=`, in the approval chain's order. */
export type TaskFilter = "approval" | "returned" | "failed";

export const TASK_FILTERS: readonly TaskFilter[] = ["approval", "returned", "failed"] as const;

export function filterFor(task: Pick<Task, "kind">): TaskFilter {
  if (task.kind === "sent-back") return "returned";
  if (task.kind === "failed") return "failed";
  return "approval";
}

export interface Task {
  id: string;
  kind: TaskKind;
  /** For an approval: the step waiting on this person. */
  step?: ApprovalStepKind;
  /** For an approval: what is being approved, which decides the icon and the screen it opens. */
  approvalType?: "payment" | "trade" | "request";
  requestType?: ApprovalRequestType;
  /** Who it is to, or the beneficiary waiting: the short form of the sentence. */
  name: string;
  /** What to do, as one sentence: "Authorise a payment to Accra Fabrics Ltd". */
  sentence: string;
  /** The account it leaves or left, for the page's Account filter. */
  accountId?: string;
  /** The service it came through, as the sidebar names it: Single Transfer, Bulk Transfer, Trade Request, New Beneficiary. */
  service: string;
  /** When it reached the person, sortable ("2026-08-11 10:02" or "2026-08-09"). */
  at: string;
  /** When the request was first submitted, where that differs from `at` (a returned one reached the person later). */
  requestedAt?: string;
  amount?: number;
  currency?: string;
  href: string;
  urgent: boolean;
  /** Why the person can't complete it today, when they can't. It still waits on them. */
  held?: "over-limit" | "over-daily-limit" | "short-funds";
  /** For a short account: its name, so the row can say "Not enough in Payroll". */
  heldAccount?: string;
}

/**
 * Returned and failed payments the person has paid again, so they no longer wait on them. The ledger keeps the record as
 * it was (it did fail, it was returned); only the task closes, keyed by approval id (returned) or transaction id (failed).
 */
const SETTLED = new Set<string>();

/** The payment was edited and sent again: its returned or failed task is done, and the counts move at once. */
export function settleTaskFor(original: { id: string; reference: string; state: string }): void {
  if (original.state === "returned") {
    const approval = findApprovalByReference(original.reference);
    if (approval) SETTLED.add(approval.id);
  } else if (original.state.startsWith("failed-")) {
    SETTLED.add(original.id);
  } else return;
  queueChanged();
}

/** The Send & Pay page a payment came through, named as its tile is. Anything that is not one of these went to a bank. */
const METHOD_SERVICE: Record<string, string> = {
  momo: "To Wallet",
  group: "To Group",
  bulk: "Bulk Upload",
  papss: "PAPSS Payments",
  bill: "Bill Payments",
  trade: "Trade Payments",
  deposit: "Term Deposit",
};

function serviceOf(t: { kind?: string; paymentMethod?: string }): string {
  if (t.kind === "trade") return METHOD_SERVICE.trade;
  return METHOD_SERVICE[t.paymentMethod ?? ""] ?? "To Bank";
}

/** The service a queued request came through, read from its ledger entry. */
function approvalService(i: { type: "payment" | "trade"; reference: string }): string {
  if (i.type === "trade") return METHOD_SERVICE.trade;
  return serviceOf(businessTransactions().find((t) => t.reference === i.reference) ?? {});
}

/** Who has a Tasks page at all: anyone who can start or approve. A Viewer never has a task. */
export function canHaveTasks(actor: Actor | null | undefined): boolean {
  return canInitiate(actor) || isApprover(actor);
}

/** The kinds this person can ever have, for the page's filter. */
export function taskKindsFor(actor: Actor | null | undefined): TaskKind[] {
  const sole = actor?.role === "SOLE_PROPRIETOR";
  return TASK_KINDS.filter((k) => {
    if (k === "approval") return isApprover(actor);
    // A sole proprietor's payments never wait on anyone.
    if (k === "submitted" || k === "sent-back") return canInitiate(actor) && !sole;
    return canInitiate(actor);
  });
}

/**
 * Everything waiting on this person, most pressing first: urgent, then what they can finish now, then the oldest.
 * Read it again whenever the person or the controls change (`useControlsVersion`).
 */
export function tasksFor(actor: Actor | null | undefined): Task[] {
  if (!actor) return [];
  const kinds = new Set(taskKindsFor(actor));
  const records = businessTransactions();
  const tasks: Task[] = [];

  if (kinds.has("approval")) {
    for (const i of queueFor(actor)) {
      if (i.type === "trade" && !TRADE_FINANCE_OPEN) continue;
      const step = currentStep(i)?.kind;
      const e = eligibility(actor, i);
      tasks.push({
        id: i.id,
        kind: "approval",
        step,
        approvalType: i.type,
        service: approvalService(i),
        name: i.counterparty,
        sentence:
          i.type === "trade" ? `Authorise a trade request for ${i.counterparty}` : `Authorise a payment to ${i.counterparty}`,
        accountId: i.accountId,
        at: i.submittedAt,
        amount: i.amount,
        currency: i.currency,
        href: i.type === "payment" ? `/business/tasks/payment/${i.id}` : `/business/tasks/trade/${i.id}`,
        urgent: i.priority === "urgent",
        held: e.ok ? undefined : e.reason,
        heldAccount: !e.ok && e.reason === "short-funds" ? e.accountName : undefined,
      });
    }
  }

  // Non-financial requests are approved from their detail in Tasks.
  if (kinds.has("approval")) {
    for (const s of listBeneficiaries()) {
      if (s.status !== "pending" || s.addedBy === actor.name) continue;
      tasks.push({
        id: s.id,
        kind: "approval",
        step: "authorise",
        approvalType: "request",
        requestType: "beneficiary",
        service: "New Beneficiary",
        name: s.name,
        sentence: `Approve the beneficiary ${s.name}`,
        at: s.addedAt,
        href: `/business/tasks/request/${s.id}`,
        urgent: false,
      });
    }
  }

  if (kinds.has("approval")) {
    for (const r of requestsAwaiting(actor)) {
      tasks.push({
        id: r.id,
        kind: "approval",
        step: "authorise",
        approvalType: "request",
        requestType: "user-change",
        service: r.title,
        name: r.summary,
        sentence: `Approve the request: ${r.title}`,
        at: r.raisedAt,
        href: `/business/tasks/request/${r.id}`,
        urgent: false,
      });
    }
  }

  if (kinds.has("submitted")) {
    for (const i of APPROVAL_QUEUE.filter((x) => x.status === "open" && x.submittedBy === actor.name)) {
      if (i.type === "trade" && !TRADE_FINANCE_OPEN) continue;
      tasks.push({
        id: i.id,
        kind: "submitted",
        approvalType: i.type,
        service: approvalService(i),
        name: i.counterparty,
        sentence:
          i.type === "trade"
            ? `Your trade request for ${i.counterparty} is waiting for approval`
            : `Your payment to ${i.counterparty} is waiting for approval`,
        accountId: i.accountId,
        at: i.submittedAt,
        amount: i.amount,
        currency: i.currency,
        href: i.type === "payment" ? `/business/tasks/payment/${i.id}` : `/business/tasks/trade/${i.id}`,
        urgent: false,
      });
    }
  }

  if (kinds.has("sent-back")) {
    for (const i of APPROVAL_QUEUE.filter((x) => x.status === "returned" && x.submittedBy === actor.name && !SETTLED.has(x.id))) {
      const returned = [...i.trail].reverse().find((e) => e.action === "returned");
      tasks.push({
        id: i.id,
        kind: "sent-back",
        service: approvalService(i),
        name: i.counterparty,
        sentence: `Edit your payment to ${i.counterparty}`,
        accountId: i.accountId,
        at: returned?.at ?? i.submittedAt,
        requestedAt: i.submittedAt,
        amount: i.amount,
        currency: i.currency,
        href: i.type === "payment" ? `/business/tasks/payment/${i.id}` : `/business/tasks/trade/${i.id}`,
        urgent: false,
      });
    }
  }

  // Requests the person raised: waiting for an Authoriser, or sent back with a reason.
  if (kinds.has("submitted")) {
    for (const r of requestsRaisedBy(actor).filter((x) => x.stage === 0 && !x.returned)) {
      tasks.push({
        id: r.id,
        kind: "submitted",
        approvalType: "request",
        requestType: "user-change",
        service: r.title,
        name: r.summary,
        sentence: `Your request is waiting for approval: ${r.title}`,
        at: r.raisedAt,
        href: `/business/tasks/request/${r.id}`,
        urgent: false,
      });
    }
  }
  if (kinds.has("sent-back")) {
    for (const r of requestsRaisedBy(actor).filter((x) => x.returned)) {
      tasks.push({
        id: r.id,
        kind: "sent-back",
        approvalType: "request",
        requestType: "user-change",
        service: r.title,
        name: r.summary,
        sentence: `Fix and resend your request: ${r.title}`,
        at: r.returned!.at,
        requestedAt: r.raisedAt,
        href: `/business/tasks/request/${r.id}`,
        urgent: false,
      });
    }
  }

  if (kinds.has("failed")) {
    for (const t of records) {
      if (!t.state.startsWith("failed-") || SETTLED.has(t.id)) continue;
      if (t.kind === "trade" && !(TRADE_FINANCE_OPEN && actor.tradeEligible)) continue;
      tasks.push({
        id: t.id,
        kind: "failed",
        service: serviceOf(t),
        name: t.counterparty,
        sentence: `Resolve your payment to ${t.counterparty}`,
        accountId: t.accountId,
        at: t.date,
        amount: t.amount,
        currency: t.currency,
        href: `/business/tasks/failed/${t.id}`,
        urgent: false,
      });
    }
  }

  return tasks.sort(
    (a, b) => Number(b.urgent) - Number(a.urgent) || Number(!!a.held) - Number(!!b.held) || a.at.localeCompare(b.at),
  );
}

/* ── Done: what the person decided ──────────────────────────────────────────── */

/** What became of a task the person decided: the Done side's filter and grouping. */
export type DoneOutcome = "authorised" | "returned" | "waiting";

export const DONE_OUTCOMES: readonly DoneOutcome[] = ["authorised", "returned", "waiting"] as const;

export interface DoneTask {
  id: string;
  kind: "approval";
  approvalType?: "payment" | "trade" | "request";
  requestType?: ApprovalRequestType;
  outcome: DoneOutcome;
  /** Who it is for: the payee, beneficiary or trade counterparty, as the Tasks table's Customer. */
  name: string;
  /** What it was, without the verb: "Payment to Accra Fabrics Ltd". */
  subject: string;
  /** What happened, as the row's second line: "Returned to Ransford Gyasi". */
  line: string;
  accountId?: string;
  /** The service it came through (see `Task.service`). */
  service: string;
  /** When the person decided it. */
  at: string;
  /** When the request was submitted, which is the day the home's tiles and the date filter count it on. */
  requestedAt?: string;
  amount?: number;
  currency?: string;
  href: string;
}

/**
 * Everything this person decided, newest first (designer, 2026-12-07, the Waiting and Done sides of Tasks). An
 * approval counts when the person authorised it or returned it. The line says where it went after them, read from the trail, so it stays honest as
 * others act. The window runs back from the newest decision rather than the clock, because the seeded history is
 * dated earlier than today; with a live backend it runs from today.
 */
export function doneFor(actor: Actor | null | undefined): DoneTask[] {
  if (!actor) return [];
  const done: DoneTask[] = [];

  for (const i of APPROVAL_QUEUE) {
    if (i.type === "trade" && !TRADE_FINANCE_OPEN) continue;
    const mine = [...i.trail].reverse().find((e) => e.by === actor.name && e.action !== "submitted");
    if (!mine) continue;
    const outcome: DoneOutcome = mine.action === "authorised" ? "authorised" : "returned";
    const line = outcome === "authorised" ? "Authorised" : `Returned to ${i.submittedBy}`;
    done.push({
      id: i.id,
      kind: "approval",
      approvalType: i.type,
      service: approvalService(i),
      outcome,
      name: i.counterparty,
      subject: i.type === "trade" ? `Trade request for ${i.counterparty}` : `Payment to ${i.counterparty}`,
      line,
      accountId: i.accountId,
      at: mine.at,
      requestedAt: i.submittedAt,
      amount: i.amount,
      currency: i.currency,
      href: i.type === "payment" ? `/business/tasks/payment/${i.id}` : `/business/tasks/trade/${i.id}`,
    });
  }

  for (const s of listBeneficiaries()) {
    // Someone who saved their own approved beneficiary decided nothing for anyone else.
    if (s.decidedBy !== actor.name || s.addedBy === actor.name || !s.decidedAt) continue;
    const outcome: DoneOutcome = s.status === "returned" ? "returned" : "authorised";
    done.push({
      id: s.id,
      kind: "approval",
      approvalType: "request",
      requestType: "beneficiary",
      service: "New Beneficiary",
      outcome,
      name: s.name,
      subject: `Beneficiary ${s.name}`,
      line: outcome === "authorised" ? "Approved" : `Returned to ${s.addedBy}`,
      at: s.decidedAt,
      requestedAt: s.addedAt,
      href: `/business/tasks/request/${s.id}`,
    });
  }

  return done.sort((a, b) => b.at.localeCompare(a.at));
}


/* ── One status for everything: Approved, Pending, Rejected (designer, 2026-12-09) ──────────────────────────── */

export type RequestStatus = "approved" | "pending" | "returned" | "rejected";

/** The cards' order, and the order sections take when the page is grouped by status. */
export const REQUEST_STATUSES: readonly RequestStatus[] = ["approved", "pending", "returned", "rejected"] as const;

/**
 * One request in the person's Tasks list, whatever became of it. `task` is something still waiting on them or a
 * payment of theirs that came back or failed; `done` is a row that only shows where a request went (their own
 * decision, someone else's, or a request still waiting on another person).
 */
export interface RequestEntry {
  key: string;
  status: RequestStatus;
  /** The day it was submitted, `yyyy-MM-dd`: what the home's tiles and the date filter count it on. */
  day: string;
  /** For sorting: when it last moved. */
  at: string;
  accountId?: string;
  urgent: boolean;
  /** Who submitted it: the Tasks table's Initiator column. */
  initiator?: string;
  /** Who authorised it, once someone has: the column that replaces Initiator on the Approved view. */
  approver?: string;
  task?: Task;
  done?: DoneTask;
}

/** Who started a request and who authorised it, read from the approval's trail or the beneficiary's record. */
function peopleFor(entry: RequestEntry, actor: Actor): { initiator?: string; approver?: string } {
  const id = entry.task?.id ?? entry.done?.id;
  const item = APPROVAL_QUEUE.find((i) => i.id === id);
  if (item) {
    return { initiator: item.submittedBy, approver: [...item.trail].reverse().find((e) => e.action === "authorised")?.by };
  }
  const saved = listBeneficiaries().find((s) => s.id === id);
  if (saved) return { initiator: saved.addedBy, approver: saved.status === "approved" ? saved.decidedBy : undefined };
  const change = id ? findRequest(id) : undefined;
  if (change) return { initiator: change.raisedBy, approver: change.stage > 0 ? change.approvedBy : undefined };
  // A failed payment is the person's own: it came back to them to resolve.
  if (entry.task?.kind === "failed") return { initiator: actor.name };
  return {};
}

/**
 * Every request this person can see, filed under one of three statuses. Returned is a request sent back to its
 * initiator to edit; Rejected is a payment that failed (the designer treats failed as rejected). An approver sees requests on accounts they
 * can see; an initiator the ones they submitted. Pending first (what needs them, then the rest), then the decided,
 * newest first. The home's tiles count this same list, so a tile and the page it opens always agree.
 */
export function requestEntriesFor(actor: Actor | null | undefined): RequestEntry[] {
  if (!actor) return [];
  const entries: RequestEntry[] = [];
  const seen = new Set<string>();

  for (const t of tasksFor(actor)) {
    seen.add(t.id);
    entries.push({
      key: `task-${t.kind}-${t.id}`,
      status: t.kind === "sent-back" ? "returned" : t.kind === "failed" ? "rejected" : "pending",
      day: (t.requestedAt ?? t.at).slice(0, 10),
      at: t.at,
      accountId: t.accountId,
      urgent: t.urgent,
      task: t,
    });
  }

  for (const d of doneFor(actor)) {
    seen.add(d.id);
    entries.push({
      key: `done-${d.kind}-${d.id}`,
      status: d.outcome === "authorised" ? "approved" : d.outcome === "returned" ? "returned" : "pending",
      day: (d.requestedAt ?? d.at).slice(0, 10),
      at: d.at,
      accountId: d.accountId,
      urgent: false,
      done: d,
    });
  }

  const approver = isApprover(actor);
  for (const i of APPROVAL_QUEUE) {
    if (seen.has(i.id)) continue;
    if (i.type === "trade" && !TRADE_FINANCE_OPEN) continue;
    const visible = approver ? !i.accountId || canSeeAccount(actor, i.accountId) : i.submittedBy === actor.name;
    if (!visible) continue;
    const last = [...i.trail].reverse().find((e) => e.action !== "submitted");
    const outcome: DoneOutcome = i.status === "authorised" ? "authorised" : i.status === "returned" ? "returned" : "waiting";
    entries.push({
      key: `request-${i.id}`,
      status: outcome === "authorised" ? "approved" : outcome === "returned" ? "returned" : "pending",
      day: i.submittedAt.slice(0, 10),
      at: last?.at ?? i.submittedAt,
      accountId: i.accountId,
      urgent: false,
      done: {
        id: i.id,
        kind: "approval",
        approvalType: i.type,
        service: approvalService(i),
        outcome,
        name: i.counterparty,
      subject: i.type === "trade" ? `Trade request for ${i.counterparty}` : `Payment to ${i.counterparty}`,
        line:
          outcome === "authorised"
            ? `Authorised by ${last?.by ?? "an Authoriser"}`
            : outcome === "returned"
              ? `Returned to ${i.submittedBy}${last ? ` by ${last.by}` : ""}`
              : "Waiting for approval",
        accountId: i.accountId,
        at: last?.at ?? i.submittedAt,
        requestedAt: i.submittedAt,
        amount: i.amount,
        currency: i.currency,
        href: i.type === "payment" ? `/business/tasks/payment/${i.id}` : `/business/tasks/trade/${i.id}`,
      },
    });
  }

  // Changes asked of the bank that are not waiting on this person: decided ones, and ones another person raised.
  // An Authoriser sees every one; anyone else the ones they raised.
  for (const r of listRequests()) {
    if (seen.has(r.id) || (!approver && r.raisedBy !== actor.name)) continue;
    const outcome: DoneOutcome = r.returned ? "returned" : r.stage > 0 ? "authorised" : "waiting";
    const at = r.returned?.at ?? r.raisedAt;
    entries.push({
      key: `change-${r.id}`,
      status: outcome === "authorised" ? "approved" : outcome === "returned" ? "returned" : "pending",
      day: r.raisedAt.slice(0, 10),
      at,
      urgent: false,
      done: {
        id: r.id,
        kind: "approval",
        approvalType: "request",
        requestType: "user-change",
        service: r.title,
        outcome,
        name: r.summary,
        subject: r.title,
        line:
          outcome === "authorised"
            ? `Approved by ${r.approvedBy ?? "an Authoriser"}`
            : outcome === "returned"
              ? `Returned to ${r.raisedBy}${r.returned ? ` by ${r.returned.by}` : ""}`
              : "Waiting for approval",
        at,
        requestedAt: r.raisedAt,
        href: `/business/tasks/request/${r.id}`,
      },
    });
  }

  for (const e of entries) Object.assign(e, peopleFor(e, actor));

  // Stable: pending keeps its order (what needs the person first); the decided go newest first.
  return entries.sort((a, b) => {
    const rank = (e: RequestEntry) => (e.status === "pending" ? 0 : 1);
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    return rank(a) === 0 ? 0 : b.at.localeCompare(a.at);
  });
}
