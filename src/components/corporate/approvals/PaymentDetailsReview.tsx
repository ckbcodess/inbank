import type { ReactNode } from "react";
import { DashedDivider } from "@/components/ui/dashed-divider";

export default function PaymentDetailsReview({
  amount,
  reference,
  recipient,
  payment,
  notes,
  from,
}: {
  amount: ReactNode;
  reference: ReactNode;
  recipient: ReactNode;
  payment: ReactNode;
  notes: ReactNode;
  from: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-border/70 bg-[var(--tile)]" aria-label="Payment">
      <div className="flex flex-col gap-4 px-5 pt-5 sm:flex-row sm:items-end sm:justify-between sm:px-8 sm:pt-6">
        {amount}
        <div className="self-end text-right">{reference}</div>
      </div>
      <div className="px-5 sm:px-8">
        <DashedDivider className="my-4 sm:my-5" />
      </div>
      <div className="grid gap-3 p-4 sm:grid-cols-2 sm:gap-4 sm:p-5">
        <div className="rounded-xl bg-background/70 p-4 sm:p-5">{recipient}</div>
        <div className="rounded-xl bg-background/70 p-4 sm:p-5">{payment}</div>
        {notes && <div className="rounded-xl bg-background/70 p-4 sm:col-span-2 sm:p-5">{notes}</div>}
        {from && <div className="rounded-xl bg-background/70 p-4 sm:col-span-2 sm:p-5">{from}</div>}
      </div>
    </section>
  );
}

/** A labelled group of rows inside the payment tile: Recipient, Payment, From. Space separates the rows, not lines. */
export function ReviewGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <span className="text-caption text-muted-foreground">{title}</span>
      <dl className="flex flex-col gap-3">{children}</dl>
    </div>
  );
}

/** One fact as a row: the label on the left, the value on the right. `attention` turns it amber, for something that stops the payment. */
export function ReviewRow({ label, value, attention = false }: { label: string; value: ReactNode; attention?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-6">
      <dt className={attention ? "shrink-0 text-body text-warning-text" : "shrink-0 text-body text-muted-foreground"}>{label}</dt>
      <dd className={attention ? "tabular min-w-0 text-right text-body text-warning-text" : "tabular min-w-0 text-right text-body text-foreground"}>{value}</dd>
    </div>
  );
}
