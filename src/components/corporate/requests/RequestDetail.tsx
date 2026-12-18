"use client";

/**
 * One business request: where it is (the tracker), what was asked, and what this person can do next. An Authoriser
 * approves or returns it (never their own). The person who raised it can withdraw it while it waits, or send it again
 * once it has come back. Reached from the Tasks table, at `tasks/request/[id]`, which also opens a new beneficiary.
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import PageHeader from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { ListCard } from "@/components/ui/list-card";
import { useControlsVersion } from "@/lib/corporate/controls";
import {
  approveRequest,
  findRequest,
  REQUEST_STAGES,
  requestStatus,
  resubmitRequest,
  returnRequest,
  withdrawRequest,
} from "@/lib/corporate/requests";
import { can } from "@/lib/corporate/roles";
import { useSession } from "@/lib/session-store";
import { cn } from "@/lib/utils";

export default function RequestDetail({ id }: { id: string }) {
  useControlsVersion();
  const router = useRouter();
  const actor = useSession((s) => s.actor);
  const [returning, setReturning] = useState(false);
  const [reason, setReason] = useState("");
  const r = findRequest(id);
  const back = { href: "/business/tasks", label: "Tasks" };

  if (!r) return <PageHeader title="Request not found" backTo={back} />;

  const mine = !!actor && r.raisedBy === actor.name;
  const canDecide = !!actor && can(actor, "authorise") && !mine && r.stage === 0 && !r.returned;
  const status = requestStatus(r, actor);

  return (
    <div className="mx-auto flex w-full max-w-[960px] flex-col gap-8">
      <PageHeader title={r.title} badge={<Badge variant={status.tone}>{status.text}</Badge>} backTo={back} />

      {r.returned && (
        <p className="text-body text-warning-text">
          Returned by {r.returned.by}. {r.returned.reason}
        </p>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-h4 font-medium text-foreground">Progress</h2>
        <ol className="flex flex-col gap-3">
          {REQUEST_STAGES.map((s, i) => {
            const done = i <= r.stage && !(r.returned && i === r.stage && i > 0);
            return (
              <li key={s} className="flex items-center gap-3">
                <span className={cn("size-2 shrink-0 rounded-full", done ? "bg-primary" : "bg-muted")} aria-hidden="true" />
                <span className={cn("text-body", done ? "text-foreground" : "text-muted-foreground")}>{s}</span>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-h4 font-medium text-foreground">Request</h2>
        <ListCard as="div" fluidHover={false}>
          {[
            ...r.details,
            ...(r.letter ? [{ label: "Letter", value: r.letter.name }] : []),
            { label: "Raised By", value: r.raisedBy },
            { label: "Reference", value: r.reference, tabular: true },
          ].map((d) => (
            <div key={d.label} className="flex items-center justify-between gap-4 px-3 py-2">
              <span className="shrink-0 text-body text-muted-foreground">{d.label}</span>
              <span className={cn("min-w-0 truncate text-right text-body text-foreground", "tabular" in d && d.tabular && "tabular")}>{d.value}</span>
            </div>
          ))}
        </ListCard>
      </section>

      {canDecide && !returning && (
        <div className="flex flex-col gap-3">
          <p className="text-body text-muted-foreground">Approving sends it to the bank under your name. Returning sends it back to {r.raisedBy} with your reason.</p>
          <div className="flex gap-2">
            <Button
              size="md"
              onClick={() => {
                approveRequest(r.id, actor!.name);
                toast.success("Approved", { description: "It goes to the bank under your name." });
              }}
            >
              Approve
            </Button>
            <Button size="md" variant="outline" onClick={() => setReturning(true)}>
              Return
            </Button>
          </div>
        </div>
      )}
      {canDecide && returning && (
        <div className="flex flex-col gap-3">
          <Field label="Reason" htmlFor="return-reason">
            <Textarea id="return-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example, the limit is higher than we agreed" />
          </Field>
          <div className="flex gap-2">
            <Button
              size="md"
              variant="outline"
              disabled={!reason.trim()}
              onClick={() => {
                returnRequest(r.id, actor!.name, reason.trim());
                setReturning(false);
                setReason("");
                toast("Returned", { description: `${r.raisedBy} can fix it and send it again.` });
              }}
            >
              Return With Reason
            </Button>
            <Button size="md" variant="ghost" onClick={() => setReturning(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      {mine && r.stage === 0 && !r.returned && (
        <div className="flex flex-col gap-3">
          <p className="text-body text-muted-foreground">You can take it back until an Authoriser approves it.</p>
          <div>
            <Button
              size="md"
              variant="outline"
              onClick={() => {
                withdrawRequest(r.id);
                toast("Request withdrawn");
                router.push("/business/tasks");
              }}
            >
              Withdraw Request
            </Button>
          </div>
        </div>
      )}
      {mine && r.returned && (
        <div>
          <Button
            size="md"
            onClick={() => {
              resubmitRequest(r.id);
              toast.success("Sent again", { description: "An Authoriser will see it first." });
            }}
          >
            Resubmit
          </Button>
        </div>
      )}
    </div>
  );
}
