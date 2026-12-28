"use client";

/**
 * Policy → Cancel Policy. A request: StarLife contacts the customer to complete it. What cancelling means is said
 * before the button, as plain facts (cover ends, premiums stop, what a savings plan pays back), and asking for the
 * reason is the only other step. No code: stopping is never harder than starting, and nothing moves until StarLife
 * calls. A policy still waiting for its medical is "withdrawn" rather than cancelled, since it never started.
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import PageHeader from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FormPageSkeleton } from "@/components/states/PageSkeletons";
import { PaymentSuccessScreen } from "@/components/payments/PaymentSuccessScreen";
import { PolicyNotFound } from "@/components/insure/parts";
import { formatMoney } from "@/lib/mock-data";
import { MOCK_TODAY } from "@/lib/treasury";
import { CANCEL_REASONS, PROVIDER, findPlan } from "@/lib/insurance-plans";
import { useInsureBase } from "@/lib/route-prefix";
import { surrenderValue, useInsurance, useInsuranceHydrated, usePolicy } from "@/lib/insurance";

const money = (n: number) => formatMoney(n, "GHS", true);

export function CancelPolicyFlow({ policyId }: { policyId: string }) {
  const router = useRouter();
  const hydrated = useInsuranceHydrated();
  const { policy } = usePolicy(policyId);
  const requestCancellation = useInsurance((s) => s.requestCancellation);
  const insureBase = useInsureBase();
  const [reason, setReason] = useState("");
  const [other, setOther] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  if (!hydrated) return <FormPageSkeleton fields={2} />;
  if (!policy) return <PolicyNotFound title="Cancel Policy" />;

  const plan = findPlan(policy.planId);
  const base = `${insureBase}/policies/${policy.id}`;
  const withdraw = policy.status === "pending-medical";
  const title = withdraw ? "Withdraw Application" : "Cancel Policy";

  if (done) {
    return (
      <PaymentSuccessScreen
        title="Request received"
        message={`${PROVIDER} will contact you shortly to complete it. Your cover continues until then. Thank you for your feedback.`}
        onPrimaryAction={() => router.push(base)}
        primaryActionLabel="Back to Policy"
        onSecondaryAction={() => router.push(insureBase)}
        secondaryActionLabel="Back to Insure"
        showSaveBeneficiary={false}
        customActionCards={[]}
      />
    );
  }

  const savings = plan?.kind === "savings";
  const cashBack = savings ? surrenderValue(policy) : 0;
  const consequences: Array<[string, React.ReactNode]> = withdraw
    ? [
        ["Your application", "Withdrawn"],
        ["Premiums taken", money(0)],
      ]
    : [
        ["Your cover", "Ends once cancelled"],
        ["Premiums", "Stop being taken"],
        ...(savings
          ? ([["Paid back to you", cashBack > 0 ? `About ${money(cashBack)}` : "Nothing yet, in the first 2 years"]] as Array<[string, React.ReactNode]>)
          : []),
      ];

  const reasonText = reason === "Other" ? other.trim() : reason;
  const ready = Boolean(reason) && (reason !== "Other" || other.trim().length >= 3);

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-6">
      <PageHeader title={title} backTo={{ href: base, label: plan?.name ?? "Policy" }} />
      <div className="flex flex-col gap-5">
        <dl className="flex flex-col gap-2 px-1 text-body">
          {consequences.map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-5">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="tabular text-right text-foreground">{value}</dd>
            </div>
          ))}
        </dl>

        <Field label="Why Are You Cancelling?">
          <Select value={reason} onValueChange={(v) => v && setReason(v)}>
            <SelectTrigger aria-label="Reason for cancelling">
              <SelectValue placeholder="Select a reason" />
            </SelectTrigger>
            <SelectContent>
              {CANCEL_REASONS.map((r) => (
                <SelectItem key={r} value={r}>
                  {r}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {reason === "Other" && (
          <Field label="Your Reason" htmlFor="cancel-reason" className="animate-in fade-in slide-in-from-top-2 duration-fast">
            <Textarea id="cancel-reason" value={other} onChange={(e) => setOther(e.target.value)} placeholder="Tell us in a few words" />
          </Field>
        )}

        <div className="pt-2">
          <Button
            size="xl"
            type="button"
            variant="destructive"
            className="w-full"
            disabled={!ready}
            loading={busy}
            onClick={() => {
              setBusy(true);
              window.setTimeout(() => {
                requestCancellation(policy.id, reasonText, MOCK_TODAY);
                setBusy(false);
                setDone(true);
              }, 600);
            }}
          >
            {withdraw ? "Withdraw Application" : "Request Cancellation"}
          </Button>
          <p className="px-1 pt-2 text-center text-caption text-muted-foreground">{`${PROVIDER} will call you to complete it.`}</p>
        </div>
      </div>
    </div>
  );
}
