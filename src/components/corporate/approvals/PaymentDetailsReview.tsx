import type { ReactNode } from "react";

export default function PaymentDetailsReview({
  amount,
  recipient,
  payment,
  notes,
  from,
}: {
  amount: ReactNode;
  recipient: ReactNode;
  payment: ReactNode;
  notes: ReactNode;
  from: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-border/70 bg-[var(--tile)]" aria-label="Payment">
      <div className="border-b border-dashed border-border/60 px-5 py-5 sm:px-7 sm:py-6">{amount}</div>
      <div className="grid gap-3 p-4 sm:grid-cols-2 sm:gap-4 sm:p-5">
        <div className="rounded-xl bg-background/70 p-4 sm:p-5">{recipient}</div>
        <div className="rounded-xl bg-background/70 p-4 sm:p-5">{payment}</div>
        {notes && <div className="rounded-xl bg-background/70 p-4 sm:col-span-2 sm:p-5">{notes}</div>}
        {from && <div className="rounded-xl bg-background/70 p-4 sm:col-span-2 sm:p-5">{from}</div>}
      </div>
    </section>
  );
}
