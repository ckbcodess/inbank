"use client";

/**
 * Payment approval (BRD v2 BRL-04 to BRL-10). An Authoriser releases it with a one-time code, or sends it back to
 * the initiator. There is no review step (designer, 2026-12-07).
 *
 * The Authoriser can leave a comment; returning needs one, because the initiator has to know what to change. A step above
 * the person's limit, or beyond what the company may still release today, can't be taken, and the screen says why.
 *
 * Path on top (designer, 2026-12-06, C of `prototype/business-approval-structure-prototypes.html`): the approval path
 * runs across the page first, because "where is this?" is the first question. Below, the payment as an amount and
 * rows (who it goes to, the account it leaves with what is in it, what it is for), then the comment. The actions
 * are docked to the bottom of the screen (2026-12-07), so they never fall below the fold. On a phone the path turns
 * into a column. The path
 * already says what happened, so there is no separate status sentence.
 * Once the person acts, the next task opens in place; after the last one the payment stays in its new state and the
 * dock says it was the last task (designer, 2026-12-07, 2 of `prototype/business-tasks-complete-prototypes.html`), rather than returning to
 * the list. Trade requests have their own screen (/tasks/trade/[id]).
 */

import { use, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import PageHeader from "@/components/layout/PageHeader";
import ApprovalTrail from "@/components/corporate/approvals/ApprovalTrail";
import ApprovalTrailDialogButton from "@/components/corporate/approvals/ApprovalTrailDialogButton";
import PaymentDetailsReview, { ReviewGroup, ReviewRow } from "@/components/corporate/approvals/PaymentDetailsReview";
import TransactionOtpModal from "@/components/payments/TransactionOtpModal";
import ActionDock, { DockSpacer } from "@/components/ui/action-dock";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "@/components/ui/icons";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { RevealingAmount } from "@/components/providers/AmountVisibilityProvider";
import { SuccessCheck } from "@/components/success/SuccessCheck";
import { businessTransactions, findBusinessAccount } from "@/lib/corporate/accounts";
import { BULK_RAILS, findBatch, formatSchedule, railLabel, totals, verifyLineName } from "@/lib/corporate/bulk";
import { useControlsVersion } from "@/lib/corporate/controls";
import { needsYou, tasksFor } from "@/lib/corporate/tasks";
import { currentStep, eligibility, findApproval, inQueueFor } from "@/lib/corporate/approvals";
import { businessRepeatHref } from "@/lib/corporate/repeat-payment";
import { approveStep, sendBack } from "@/lib/corporate/payments";
import { formatMoney, formatShortDate } from "@/lib/mock-data";
import { useSession } from "@/lib/session-store";

export default function PaymentApprovalPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const { id } = use(params);
  // Back goes where the person came from: Transaction History, Home or the account; otherwise Tasks.
  const from = use(searchParams).from;
  const actor = useSession((s) => s.actor);
  const item = findApproval(id);

  const router = useRouter();
  const version = useControlsVersion();
  const tasks = useMemo(() => {
    void version;
    return tasksFor(actor).filter(needsYou);
  }, [actor, version]);

  const [comment, setComment] = useState("");
  // Returning opens a required comment in the dock, above the actions.
  const [returning, setReturning] = useState(false);
  const [returnError, setReturnError] = useState("");
  const [otpOpen, setOtpOpen] = useState(false);
  const [approvalResult, setApprovalResult] = useState<"approved" | "forwarded" | null>(null);
  // Set once the person has decided the last task waiting on them: what happened, for the dock to say.
  const [outcome, setOutcome] = useState("");
  const acted = Boolean(outcome);

  if (!item || item.type !== "payment") {
    return <PageHeader title="Approval Not Found" backTo={{ href: "/business/tasks", label: "Tasks" }} />;
  }

  const mine = inQueueFor(actor, item);
  const can = eligibility(actor, item);
  const account = item.accountId ? findBusinessAccount(item.accountId) : undefined;
  const accountLabel = account ? `${account.name} · •••• ${account.number.replace(/\s/g, "").slice(-4)}` : "";
  const record = businessTransactions().find((t) => t.reference === item.reference);
  const initiator = item.submittedBy.split(" ")[0];
  const recipientLine = record?.counterpartyBank
    ? `${record.counterpartyBank} · •••• ${record.counterpartyAccount.replace(/\s/g, "").slice(-4)}`
    : "";
  const submittedWhen = shortStamp(item.submittedAt);
  // What people said along the way, oldest first: it reads as part of the payment, not as a step.
  const notes = item.trail.filter((e) => e.comment);
  const short = Boolean(account && account.currency === item.currency && account.available < item.amount);

  // Where this task sits in the person's own Tasks order, for the dock's previous and next arrows.
  const pos = tasks.findIndex((t) => t.id === item.id);
  const prevTask = pos > 0 ? tasks[pos - 1] : undefined;
  const nextTask = pos >= 0 ? tasks[pos + 1] : undefined;

  /** After acting, the next task opens in place. With none left, the payment stays and the dock says so. */
  function done(message: string) {
    const after = nextTask ?? prevTask;
    toast.success(message);
    // Replace, not push: moving through the queue never stacks history, so Back always leaves to Tasks.
    if (after) router.replace(after.href);
    else setOutcome(message);
  }

  function approve() {
    if (!actor || !item) return;
    const updated = approveStep(item.id, actor.name, comment);
    if (updated) setApprovalResult(updated.status === "authorised" ? "approved" : "forwarded");
  }

  /** Returning needs a reason, so the comment opens in the dock as a required field, keeping anything already typed. */
  function openReturn() {
    setReturnError("");
    setReturning(true);
  }

  function cancelReturn() {
    setReturning(false);
    setReturnError("");
  }

  function handleSendBack() {
    if (!actor || !item) return;
    if (!comment.trim()) {
      setReturnError(`Say what ${initiator} should change.`);
      return;
    }
    sendBack(item.id, actor.name, comment.trim());
    done(`Returned to ${item.submittedBy}.`);
  }

  const blockedReason = !can.ok
    ? can.reason === "over-limit"
      ? `This is above your limit of ${formatMoney(can.limit, "GHS", true)} for one payment. Return it, or it waits for someone with a higher limit.`
      : can.reason === "short-funds"
        ? `${can.accountName} has ${formatMoney(can.available, item.currency, true)} available, which is not enough for this payment. Move money into it, or return the payment.`
        : can.scope === "account"
        ? `${account?.name ?? "This account"} can release ${formatMoney(can.room, "GHS", true)} more today, which is not enough for this payment. It can be authorised tomorrow.`
        : `The company can release ${formatMoney(can.room, "GHS", true)} more today, which is not enough for this payment. It can be authorised tomorrow.`
    : "";

  // A batch that goes without some payments, is scheduled, or has name mismatches says so before it is authorised.
  const batch = item.batchId ? findBatch(item.batchId) : undefined;
  const leftOut = batch?.leftOut;
  const batchMismatches = batch ? batch.lines.filter((l) => verifyLineName(l).status === "mismatch").length : 0;
  const batchRails = batch
    ? BULK_RAILS.map((r) => ({ r, n: batch.lines.filter((l) => l.rail === r).length }))
        .filter((x) => x.n > 0)
        .map(({ r, n }) => `${n} ${railLabel(r)}`)
        .join(" · ")
    : "";

  const recordHref = item.batchId
    ? `/business/payments/bulk/${item.batchId}`
    : record
      ? `/business/transactions/${record.id}`
      : undefined;
  const returnHref = record ? businessRepeatHref(record) : null;
  const canEditReturn = actor?.name === item.submittedBy && item.status === "returned" && Boolean(returnHref);

  const amountFigure = (
    <div className="flex flex-col gap-2">
      <span className="text-body text-muted-foreground">Amount</span>
      <span className="tabular text-display leading-none tracking-[var(--ls-heading)] text-foreground">
        <RevealingAmount amount={item.amount} currency={item.currency} />
      </span>
    </div>
  );
  const referenceFigure = (
    <div className="flex flex-col gap-1">
      <span className="text-caption text-muted-foreground">{item.batchId ? "Batch" : "Reference"}</span>
      <button
        type="button"
        aria-label="Copy reference"
        className="cursor-pointer whitespace-nowrap text-body text-foreground underline underline-offset-4 transition-colors duration-hover hover:text-muted-foreground"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(item.reference);
            toast.success("Reference copied");
          } catch {
            toast.error("Could not copy reference");
          }
        }}
      >
        {item.reference}
      </button>
    </div>
  );

  const recipientDetails = (
    <ReviewGroup title="Recipient">
      <ReviewRow label="Name" value={item.counterparty} />
      {recipientLine && <ReviewRow label="Account" value={recipientLine} />}
    </ReviewGroup>
  );
  const paymentDetails = (
    <ReviewGroup title="Payment">
      <ReviewRow label="For" value={item.description} />
      {batch && recordHref && (
        <ReviewRow
          label="Batch Lines"
          value={
            <Link href={recordHref} className="underline underline-offset-4">
              {`View all ${batch.lines.length} ${batch.lines.length === 1 ? "payment" : "payments"}${batchRails ? ` (${batchRails})` : ""}`}
            </Link>
          }
        />
      )}
      {batch?.schedule && batch.schedule.kind !== "now" && (
        <ReviewRow label="When" value={formatSchedule(batch.schedule)} />
      )}
      {batchMismatches > 0 && (
        <ReviewRow
          label="Name Check"
          attention
          value={`${batchMismatches} ${batchMismatches === 1 ? "name does" : "names do"} not match bank records`}
        />
      )}
      {leftOut && recordHref && (
        <ReviewRow
          label="Left Out"
          attention
          value={
            <Link href={recordHref} className="underline underline-offset-4">
              {`${leftOut.length} not being paid, ${formatMoney(totals(leftOut).amount, "GHS", true)}`}
            </Link>
          }
        />
      )}
      <ReviewRow label="Submitted" value={`${item.submittedBy} · ${submittedWhen}`} />
    </ReviewGroup>
  );
  const noteDetails = notes.length > 0 ? (
    <div className="flex flex-col gap-3">
      <span className="text-caption text-muted-foreground">Notes</span>
      <ul className="flex flex-col gap-4">
        {notes.map((e, i) => (
          <li key={`${e.at}-${i}`} className="flex flex-col gap-1">
            <p className="text-body leading-relaxed text-foreground">“{e.comment}”</p>
            <span className="tabular text-caption text-muted-foreground">
              {e.by} · {shortStamp(e.at)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  ) : null;
  const fromDetails = account ? (
    <ReviewGroup title="From">
      <ReviewRow label="Account" value={accountLabel} />
      <ReviewRow
        label="Available"
        attention={short}
        value={
          <>
            <RevealingAmount amount={account.available} currency={account.currency} />
            {short && " · not enough"}
          </>
        }
      />
    </ReviewGroup>
  ) : null;

  const commentField = returning && (
    <Field
      label={returning ? `What Should ${initiator} Change?` : "Comment"}
      htmlFor="approval-comment"
      optional={!returning}
      error={returnError}
    >
      <Textarea
        id="approval-comment"
        rows={2}
        autoFocus
        placeholder={returning ? "For example, the invoice number is wrong" : `${initiator} and later approvers see it.`}
        value={comment}
        aria-invalid={Boolean(returnError)}
        onChange={(e) => {
          setComment(e.target.value);
          if (returnError) setReturnError("");
        }}
      />
    </Field>
  );

  // Previous and next through the person's tasks, in the Tasks page's order. Skipping leaves a task waiting there.
  const queue = pos >= 0 && tasks.length > 1 && (
    <nav aria-label="Your tasks" className="flex shrink-0 items-center gap-2">
      <QueueArrow href={prevTask?.href} label="Previous task">
        <ChevronLeft size={18} aria-hidden="true" />
      </QueueArrow>
      <span className="tabular min-w-12 text-center text-caption text-muted-foreground">
        {pos + 1} of {tasks.length}
      </span>
      <QueueArrow href={nextTask?.href} label="Next task">
        <ChevronRight size={18} aria-hidden="true" />
      </QueueArrow>
    </nav>
  );

  const primaryAction = (
    <Button size="xl" disabled={!can.ok} onClick={() => setOtpOpen(true)}>
      Authorise Payment
    </Button>
  );
  const returnAction = (
    <Button size="xl" variant="outline" onClick={openReturn}>
      Return to {initiator}
    </Button>
  );
  const reason = blockedReason && <p className="text-caption text-muted-foreground">{blockedReason}</p>;
  const nextQueuedTask = tasks.find((task) => task.id !== item.id);
  const nextAuthoriser = currentStep(item)?.assignedTo;

  if (approvalResult) {
    return (
      <div className="mx-auto flex w-full max-w-[960px] flex-col gap-10">
        <PageHeader title={approvalResult === "approved" ? "Payment Approved" : "Approval Recorded"} />
        <section className="mx-auto flex w-full max-w-[560px] flex-1 flex-col items-center justify-center gap-6 py-10 text-center">
          <SuccessCheck compact />
          <div className="flex flex-col gap-2">
            <h2 className="text-h2 text-foreground">
              {approvalResult === "approved" ? "Payment approved" : "Approval recorded"}
            </h2>
            <p className="text-body text-muted-foreground">
              {approvalResult === "approved"
                ? `${formatMoney(item.amount, item.currency, true)} to ${item.counterparty} is approved and on its way.`
                : `Your approval is recorded. The payment is waiting for ${nextAuthoriser ?? "the next Authoriser"}.`}
            </p>
          </div>
          {nextQueuedTask ? (
            <Button size="xl" nativeButton={false} render={<Link href={nextQueuedTask.href} replace />}>
              Next Task
            </Button>
          ) : (
            <Button size="xl" nativeButton={false} render={<Link href="/business/tasks?view=done" replace />}>
              Back to Tasks
            </Button>
          )}
        </section>
      </div>
    );
  }

  // Once acted on, the decision is gone: the page shows what happened and the next task.
  const deciding = mine && !acted;

  return (
    <div className="mx-auto flex w-full max-w-[960px] flex-col gap-10">
      <PageHeader
        title={mine ? "Authorise Payment" : "Payment"}
        badge={
          <Badge
            variant={
              item.status === "authorised"
                ? "success"
                : "warning"
            }
          >
            {item.status === "authorised"
              ? "Approved"
              : item.status === "returned"
                ? "Returned"
                : mine
                  ? "Needs Your Approval"
                  : "Pending"}
          </Badge>
        }
        actions={<ApprovalTrailDialogButton item={item} mine={mine} className="hidden sm:inline-flex" />}
        backTo={
          from === "transactions"
            ? { href: "/business/transactions", label: "Transaction History" }
            : from === "home"
              ? { href: "/business/overview", label: "Home" }
              : from === "account" && item.accountId
                ? { href: `/business/accounts/${item.accountId}`, label: "Account" }
                : { href: "/business/tasks", label: "Tasks" }
        }
      />

      <section aria-label="Approval path">
        <h2 className="sr-only">Approval Path</h2>
        <ApprovalTrail item={item} mine={mine} layout="row" />
      </section>

      <PaymentDetailsReview
        amount={amountFigure}
        reference={referenceFigure}
        recipient={recipientDetails}
        payment={paymentDetails}
        notes={noteDetails}
        from={fromDetails}
      />

      {/*
        Docked decision (designer, 2026-12-07): the onboarding dock (`ActionDock`), docked full width at the bottom of the
        content area and over the phone tab bar, so the actions are on screen at every scroll and never sit below the fold.
      */}
      {/* The initiator's view of their own request: where the money stands, and what to do if it came back. */}
      {mine === false && actor?.name === item.submittedBy && item.status === "open" && (
        <p className="text-body text-muted-foreground">
          Nothing leaves {account?.name ?? "the account"} until an Authoriser approves it. You will find the result in Tasks.
        </p>
      )}
      {canEditReturn && returnHref && (
        <ActionDock
          role="region"
          aria-label="Returned payment"
          docked
          width="max-w-[960px]"
          end={
            <Button size="xl" nativeButton={false} className="w-full sm:w-auto" render={<Link href={returnHref} />}>
              Edit and Send Again
            </Button>
          }
        />
      )}

      {deciding && (
        <ActionDock
          role="region"
          aria-label="Your decision"
          docked
          width="max-w-[960px]"
          above={commentField}
          lead={
            <div className="flex items-center gap-3">
              {queue}
              <span className="flex-1" />
            </div>
          }
          start={
            returning ? (
              <Button size="xl" variant="outline" onClick={cancelReturn}>
                Cancel
              </Button>
            ) : (
              returnAction
            )
          }
          end={returning ? <Button size="xl" onClick={handleSendBack}>Return Payment</Button> : primaryAction}
          below={!returning && reason}
        />
      )}

      {acted && (
        <ActionDock
          role="status"
          docked
          width="max-w-[960px]"
          lead={
            <div className="flex flex-col gap-0.5">
              <span className="text-body font-medium text-foreground">That was the last task</span>
              <span className="text-caption text-muted-foreground">{outcome} Nothing else is waiting for you.</span>
            </div>
          }
          end={
            <Button size="xl" nativeButton={false} render={<Link href="/business/tasks?view=done" />}>
              Back to Tasks
            </Button>
          }
        />
      )}

      {(deciding || acted || canEditReturn) && <DockSpacer />}


      <TransactionOtpModal
        open={otpOpen}
        onOpenChange={setOtpOpen}
        title="Authorise With Your Code"
        onSuccess={() => {
          setOtpOpen(false);
          approve();
        }}
      />
    </div>
  );
}

/** "2026-08-11 09:14" as "Aug 11, 09:14": month first, no year, as on Tasks and the approval path. */
function shortStamp(at: string): string {
  const [day, time] = at.split(" ");
  return time ? `${formatShortDate(day)}, ${time}` : formatShortDate(day);
}

/** One of the dock's queue arrows: a link to the neighbouring task, or a disabled button at either end. */
function QueueArrow({ href, label, children }: { href?: string; label: string; children: ReactNode }) {
  if (!href) {
    return (
      <Button variant="outline" size="icon-lg" className="size-10 text-muted-foreground" disabled aria-label={label}>
        {children}
      </Button>
    );
  }
  return (
    <Button nativeButton={false} variant="outline" size="icon-lg" className="size-10 text-muted-foreground" aria-label={label} render={<Link href={href} replace />}>
      {children}
    </Button>
  );
}
