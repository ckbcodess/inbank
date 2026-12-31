"use client";

/**
 * Where a payment is on its approval path, drawn as a list of steps: who submitted it, who authorised or returned
 * it, and the steps still to come. The approver reads it before deciding; the initiator reads it on the receipt, so
 * neither has to ask "who has it now?".
 *
 * Each taken step is two short lines, what was done, then who did it and when, so nothing wraps in a narrow column.
 * A comment sits under its step one ink step down, so it reads as what was said rather than another step. The
 * person's own step is the form (designer, 2026-12-06): pass `decision` and it opens under that step. Steps to come
 * are a dashed circle; yours is ringed in amber. Each step connects to the next as one continuous trail.
 */

import { useState, type ReactNode } from "react";
import { Check, ChevronRight, Undo2 } from "@/components/ui/icons";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ApprovalEvent, ApprovalItem } from "@/lib/corporate/approvals";
import { formatShortDate } from "@/lib/mock-data";
import { cn } from "@/lib/utils";

const ACTION: Record<ApprovalEvent["action"], string> = {
  submitted: "Submitted",
  authorised: "Authorised",
  returned: "Returned",
};

/** "2026-08-11 09:14" as "Aug 11, 09:14", or "Today, 16:46": month first, no year, as on Tasks. */
function when(at: string): string {
  const [day, time] = at.split(" ");
  if (!day || !time) return at;
  const today = new Date().toISOString().slice(0, 10);
  return `${day === today ? "Today" : formatShortDate(day)}, ${time}`;
}

type Icon = "done" | "returned" | "waiting" | "mine";

interface StepModel {
  key: string;
  icon: Icon;
  label: string;
  /** Who and when, or where the step stands ("Your step", "Waiting", "Next"). */
  line: string;
  comment?: string;
}

/** The path as steps, taken then to come. `mine` marks the first waiting step as the person's own. */
function stepsOf(item: ApprovalItem, mine: boolean): StepModel[] {
  const taken: StepModel[] = item.trail.map((event, i) => ({
    key: `${event.action}-${i}`,
    icon: event.action === "returned" ? "returned" : "done",
    label: ACTION[event.action],
    line: `${event.by} · ${when(event.at)}`,
    comment: event.comment,
  }));
  const waiting = item.status === "open" ? item.steps.slice(item.current) : [];
  const authoriserCount = item.steps.filter((step) => step.kind === "authorise").length;
  const toCome: StepModel[] = waiting.map((step, i) => {
    const stageNumber = item.steps.slice(0, item.current + i + 1).filter((entry) => entry.kind === "authorise").length;
    const label = i === 0 ? "Pending" : authoriserCount > 1 ? `Authoriser ${stageNumber}` : "Next";
    const assignedTo = step.assignedTo;
    if (i === 0 && mine) {
      return { key: "mine", icon: "mine", label, line: assignedTo ? `Your step · ${assignedTo}` : "Your step" };
    }
    const line = assignedTo ? `Waiting for ${assignedTo}` : i === 0 ? "Waiting" : "Next";
    return { key: `waiting-${i}`, icon: "waiting", label, line };
  });
  return [...taken, ...toCome];
}

/**
 * `layout="row"` draws the path across the page as steps side by side (designer, 2026-12-06, "path on top"), spanning
 * the full width with a hairline joining them. It leaves comments out: the page shows them with the payment. Below
 * `sm`, it collapses to a single tappable summary row that opens the full vertical trail in a dialog (designer,
 * 2026-12-31), keeping Amount and Recipient above the fold on mobile. `mine` rings the person's own step without
 * holding the form.
 */
export default function ApprovalTrail({
  item,
  decision,
  mine = false,
  layout = "column",
}: {
  item: ApprovalItem;
  decision?: ReactNode;
  mine?: boolean;
  layout?: "column" | "row";
}) {
  const [trailOpen, setTrailOpen] = useState(false);
  const steps = stepsOf(item, mine || Boolean(decision));

  const column = (
    <ol className="flex flex-col">
      {steps.map((s, i) => (
        <Step key={s.key} icon={s.icon} last={i === steps.length - 1}>
          <span className={cn("text-body", s.icon === "waiting" ? "text-muted-foreground" : "text-foreground")}>{s.label}</span>
          <span className="tabular truncate text-caption text-muted-foreground">{s.line}</span>
          {s.comment && layout === "column" && <p className="pt-1 text-body leading-relaxed text-muted-foreground">“{s.comment}”</p>}
          {s.icon === "mine" && decision && <div className="flex flex-col gap-4 pt-4">{decision}</div>}
        </Step>
      ))}
    </ol>
  );

  if (layout === "column") return column;

  const activeIndex = item.status === "open"
    ? steps.findIndex((s) => s.icon === "mine" || s.icon === "waiting")
    : steps.length - 1;
  const currentIndex = activeIndex >= 0 ? activeIndex : steps.length - 1;
  const activeStep = steps[currentIndex];
  const summaryTitle = activeStep ? activeStep.label : "Approval trail";

  return (
    <>
      {activeStep && (
        <button
          type="button"
          onClick={() => setTrailOpen(true)}
          className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-border bg-card px-3 py-3 text-left transition-colors hover:bg-muted/50 sm:hidden"
        >
          <Dot icon={activeStep.icon} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate text-body text-foreground">{summaryTitle}</span>
            <span className="tabular truncate text-caption text-muted-foreground">{activeStep.line}</span>
          </span>
          <span className="flex shrink-0 items-center gap-1 text-caption text-muted-foreground">
            <span>Full trail</span>
            <ChevronRight size={16} aria-hidden="true" />
          </span>
        </button>
      )}
      <Dialog open={trailOpen} onOpenChange={setTrailOpen}>
        <DialogContent size="lg" showDragHandle={false} className="max-h-[85dvh]">
          <DialogHeader>
            <DialogTitle>Approval trail</DialogTitle>
          </DialogHeader>
          <DialogBody className="max-h-[calc(85dvh-64px)] gap-5 px-5 py-5 sm:px-6">
            <DialogDescription>Every step in the order it happened, including comments and authorisers still to come.</DialogDescription>
            <ApprovalTrail item={item} mine={mine} layout="column" />
          </DialogBody>
        </DialogContent>
      </Dialog>
      {/* Every step but the last stretches, so the last one ends on the page's right edge and the path spans it. */}
      <ol className="hidden sm:flex">
        {steps.map((s, i) => (
          <li key={s.key} className={cn("flex flex-col gap-2", i < steps.length - 1 ? "min-w-0 flex-1" : "shrink-0")}>
            <div className="flex items-center gap-3">
              <Dot icon={s.icon} />
              {i < steps.length - 1 && <span className="mr-3 h-px flex-1 bg-border" aria-hidden="true" />}
            </div>
            <div className="flex min-w-0 flex-col gap-0.5 pr-4">
              <span className={cn("text-body", s.icon === "waiting" ? "text-muted-foreground" : "text-foreground")}>{s.label}</span>
              <span className="tabular truncate text-caption text-muted-foreground">{s.line}</span>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

function Dot({ icon }: { icon: Icon }) {
  return (
    <span
      className={cn(
        "flex size-4 shrink-0 items-center justify-center rounded-full",
        icon === "done" && "bg-primary text-primary-foreground",
        icon === "returned" && "bg-warning/15 text-warning-text",
        icon === "waiting" && "border border-dashed border-muted-foreground/60",
        icon === "mine" && "border-2 border-primary",
      )}
    >
      {/* A tick's corner sits left of its box's centre, so the eye reads it as off to the left: nudge it 1px right. */}
      {icon === "done" && <Check size={10} strokeWidth={2.5} aria-hidden="true" className="translate-x-px" />}
      {icon === "returned" && <Undo2 size={10} strokeWidth={2.5} aria-hidden="true" />}
    </span>
  );
}

function Step({ icon, children, last }: { icon: Icon; children: ReactNode; last: boolean }) {
  return (
    <li className={cn("relative flex gap-3 pb-5 last:pb-0", !last && "after:absolute after:left-[7px] after:top-4 after:bottom-[-10px] after:w-px after:bg-border")}>
      <span className="z-10 mt-0.5 flex">
        <Dot icon={icon} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">{children}</div>
    </li>
  );
}
