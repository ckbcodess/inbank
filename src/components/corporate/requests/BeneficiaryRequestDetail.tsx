"use client";

import { useState } from "react";
import Link from "next/link";
import PageHeader from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { Check, Undo2 } from "@/components/ui/icons";
import { PayeeAvatar } from "@/components/ui/payee-avatar";
import { DashedDivider } from "@/components/ui/dashed-divider";
import { decideBeneficiary, destinationOf, DESTINATION_LABEL, findBeneficiary } from "@/lib/corporate/beneficiaries";
import { can } from "@/lib/corporate/roles";
import { formatGhPhone, getPaymentMethodName } from "@/components/payments/flows/shared";
import { sortCodeText } from "@/lib/bank-codes-mock";
import { formatShortDate } from "@/lib/mock-data";
import { useSession } from "@/lib/session-store";

/** A new beneficiary waiting for an Authoriser. Opened by `tasks/request/[id]`, which sends bank change requests to `RequestDetail`. */
export default function BeneficiaryRequestDetail({ id }: { id: string }) {
  const actor = useSession((s) => s.actor);
  const [comment, setComment] = useState("");
  const [returning, setReturning] = useState(false);
  const [result, setResult] = useState<"approved" | "returned" | null>(null);
  const request = findBeneficiary(id);

  if (!request) {
    return <PageHeader title="Request not found" backTo={{ href: "/business/tasks", label: "Tasks" }} />;
  }
  const beneficiary = request;

  const destination = destinationOf(beneficiary.bank);
  const isWallet = destination === "momo";
  const canDecide = Boolean(
    actor && beneficiary.status === "pending" && beneficiary.addedBy !== actor.name && can(actor, "authorise"),
  );
  const status = result ?? (beneficiary.status === "pending" ? "pending" : beneficiary.status);
  const submitted = beneficiary.addedAt.split(" ")[0];

  function approve() {
    if (!actor || !canDecide) return;
    decideBeneficiary(beneficiary.id, actor.name, true);
    setResult("approved");
  }

  function returnRequest() {
    if (!actor || !canDecide || !comment.trim()) return;
    decideBeneficiary(beneficiary.id, actor.name, false, comment.trim());
    setReturning(false);
    setResult("returned");
  }

  return (
    <div className="mx-auto flex w-full max-w-[960px] flex-col gap-8">
      <PageHeader
        title={result ? (result === "approved" ? "Request approved" : "Request returned") : "Review request"}
        badge={<Badge variant={status === "pending" ? "warning" : status === "approved" ? "success" : "secondary"}>{status === "approved" ? "Approved" : status === "returned" ? "Returned" : "Pending"}</Badge>}
        backTo={{ href: "/business/tasks", label: "Tasks" }}
      />

      {result ? (
        <section className="mx-auto flex w-full max-w-[560px] flex-col items-center gap-6 py-12 text-center">
          <span className={`flex size-12 items-center justify-center rounded-full ${result === "approved" ? "bg-success/10 text-success-text" : "bg-muted text-muted-foreground"}`}>
            {result === "approved" ? <Check size={22} aria-hidden="true" /> : <Undo2 size={22} aria-hidden="true" />}
          </span>
          <div className="flex flex-col gap-2">
            <h2 className="text-h2">{result === "approved" ? `${beneficiary.name} is approved` : `Request returned to ${beneficiary.addedBy}`}</h2>
            <p className="text-body text-muted-foreground">
              {result === "approved"
                ? "The beneficiary is now available for payments."
                : "Your comment has been sent with the request."}
            </p>
          </div>
          <Button size="xl" nativeButton={false} render={<Link href="/business/tasks?status=pending" replace />}>
            Back to Tasks
          </Button>
        </section>
      ) : (
        <>
          <section className="overflow-hidden rounded-2xl border border-border/70 bg-[var(--tile)]" aria-label="Request details">
            <header className="flex items-center gap-4 px-5 py-5 sm:px-8 sm:py-6">
              <PayeeAvatar name={beneficiary.name} size="lg" />
              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-caption text-muted-foreground">New beneficiary · {DESTINATION_LABEL[destination].one}</span>
                <h2 className="truncate text-h2">{beneficiary.name}</h2>
              </div>
            </header>
            <div className="px-5 sm:px-8">
              <DashedDivider />
            </div>
            <dl className="grid gap-3 p-4 sm:grid-cols-2 sm:gap-4 sm:p-5">
              <DetailFact label={isWallet ? "Mobile number" : "Account number"} value={isWallet ? formatGhPhone(beneficiary.account) : beneficiary.account} />
              <DetailFact label={isWallet ? "Wallet" : "Bank"} value={beneficiary.bank} />
              {beneficiary.method && <DetailFact label="Payment method" value={getPaymentMethodName(beneficiary.method)} />}
              {beneficiary.sortCode && <DetailFact label="Branch code" value={sortCodeText(beneficiary.bank, beneficiary.sortCode)} />}
              <DetailFact label="Requested by" value={beneficiary.addedBy} />
              <DetailFact label="Submitted" value={formatShortDate(submitted)} />
            </dl>
            {beneficiary.status === "returned" && beneficiary.comment && (
              <div className="px-4 pb-4 sm:px-5 sm:pb-5">
                <div className="flex flex-col gap-2 rounded-xl bg-background/70 p-4">
                  <span className="text-caption text-muted-foreground">Return reason</span>
                  <p className="text-body leading-relaxed">{beneficiary.comment}</p>
                </div>
              </div>
            )}
          </section>

          {canDecide ? (
            <div className="flex flex-col gap-4">
              {returning && (
                <Field label="What should be changed?" htmlFor="request-return-comment">
                  <Textarea
                    id="request-return-comment"
                    rows={3}
                    placeholder="Explain what needs to change"
                    value={comment}
                    onChange={(event) => setComment(event.target.value)}
                  />
                </Field>
              )}
              <div className="flex flex-wrap justify-end gap-3">
                {returning ? (
                  <>
                    <Button size="xl" variant="outline" onClick={() => setReturning(false)}>Cancel</Button>
                    <Button size="xl" disabled={!comment.trim()} onClick={returnRequest}>Return request</Button>
                  </>
                ) : (
                  <>
                    <Button size="xl" variant="outline" onClick={() => setReturning(true)}>Return</Button>
                    <Button size="xl" onClick={approve}>Approve request</Button>
                  </>
                )}
              </div>
            </div>
          ) : (
            <p className="text-body text-muted-foreground">
              {beneficiary.status === "pending"
                ? "This request is waiting for an Authoriser."
                : `This request was ${beneficiary.status} by ${beneficiary.decidedBy ?? "an Authoriser"}.`}
            </p>
          )}
        </>
      )}
    </div>
  );
}

function DetailFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-xl bg-background/70 px-4 py-3">
      <dt className="text-caption text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-body font-medium text-foreground">{value}</dd>
    </div>
  );
}
