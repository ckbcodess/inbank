"use client";

import { use, type ReactNode } from "react";
import Link from "next/link";
import { toast } from "sonner";
import PageHeader from "@/components/layout/PageHeader";
import PaymentDetailsReview from "@/components/corporate/approvals/PaymentDetailsReview";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertCircle } from "@/components/ui/icons";
import { RevealingAmount } from "@/components/providers/AmountVisibilityProvider";
import { businessTransactions, findBusinessAccount } from "@/lib/corporate/accounts";
import { businessRepeatHref } from "@/lib/corporate/repeat-payment";
import { formatShortDate } from "@/lib/mock-data";

export default function FailedPaymentTaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const payment = businessTransactions().find((item) => item.id === id && item.state.startsWith("failed-"));
  if (!payment) return <PageHeader title="Task not found" backTo={{ href: "/business/tasks", label: "Tasks" }} />;

  const account = findBusinessAccount(payment.accountId);
  const trade = payment.state === "failed-trade";
  const retryHref = trade
    ? `/business/trade/${payment.tradeId ?? "trade-0417"}`
    : businessRepeatHref(payment);

  return (
    <div className="mx-auto flex w-full max-w-[960px] flex-col gap-8">
      <PageHeader
        title={trade ? "Resolve trade request" : "Resolve failed payment"}
        badge={<Badge variant={trade ? "warning" : "destructive"}>{trade ? "Returned" : "Failed"}</Badge>}
        backTo={{ href: "/business/tasks", label: "Tasks" }}
      />

      <div className="flex items-start gap-3 rounded-xl border border-destructive/25 bg-destructive/5 p-4">
        <AlertCircle size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-destructive" />
        <div className="flex flex-col gap-1">
          <p className="text-body font-medium text-foreground">{trade ? "Returned by bank operations" : "Payment failed. Nothing was debited."}</p>
          {payment.failureReason && <p className="text-body leading-relaxed text-muted-foreground">{payment.failureReason}</p>}
        </div>
      </div>

      <PaymentDetailsReview
        amount={
          <div className="flex flex-col gap-2">
            <span className="text-body text-muted-foreground">Amount</span>
            <span className="tabular text-display leading-none tracking-[var(--ls-heading)] text-foreground">
              <RevealingAmount amount={payment.amount} currency={payment.currency} />
            </span>
          </div>
        }
        reference={
          <div className="flex flex-col gap-1">
            <span className="text-caption text-muted-foreground">Reference</span>
            <button
              type="button"
              aria-label="Copy reference"
              className="cursor-pointer whitespace-nowrap text-body text-foreground underline underline-offset-4 transition-colors duration-hover hover:text-muted-foreground"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(payment.reference);
                  toast.success("Reference copied");
                } catch {
                  toast.error("Could not copy reference");
                }
              }}
            >
              {payment.reference}
            </button>
          </div>
        }
        recipient={
          <TaskGroup title="Recipient">
            <TaskRow label="Name" value={payment.counterparty} />
            {payment.counterpartyAccount && <TaskRow label="Account" value={payment.counterpartyAccount} />}
            {payment.counterpartyBank && <TaskRow label="Bank" value={payment.counterpartyBank} />}
          </TaskGroup>
        }
        payment={
          <TaskGroup title="Payment">
            <TaskRow label="For" value={payment.description} />
            <TaskRow label="Submitted" value={formatShortDate(payment.date)} />
          </TaskGroup>
        }
        notes={null}
        from={
          <TaskGroup title="From">
            <TaskRow label="Account" value={account ? `${account.name} · •••• ${account.number.replace(/\s/g, "").slice(-4)}` : "Operating Account"} />
          </TaskGroup>
        }
      />

      {retryHref && (
        <div className="flex justify-end">
          <Button size="xl" nativeButton={false} render={<Link href={retryHref} />}>
            {trade ? "Resubmit request" : "Edit and pay again"}
          </Button>
        </div>
      )}
    </div>
  );
}

function TaskGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <span className="text-caption text-muted-foreground">{title}</span>
      <dl className="flex flex-col gap-3">{children}</dl>
    </div>
  );
}

function TaskRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="shrink-0 text-body text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right text-body text-foreground">{value}</dd>
    </div>
  );
}
