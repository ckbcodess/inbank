"use client";

/** Shared pieces for the four Cards layouts, so they can't drift apart. */

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { accountsForProfile, formatMoney, type PaymentCard } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { Bone } from "@/components/states/PageSkeletons";
import { useRoutePrefix } from "@/lib/route-prefix";

export interface CardsLayoutProps {
  cards: PaymentCard[];
}

type Tone = "active" | "production" | "processing" | "transit" | "delivery" | "pickup" | "activate" | "blocked" | "expired";

interface StatusNote {
  label: string;
  tone: Tone;
}

const DELIVERY_NOTE: Record<string, StatusNote> = {
  in_production: { label: "In production", tone: "production" },
  processing: { label: "Processing", tone: "processing" },
  in_transit: { label: "In transit", tone: "transit" },
  out_for_delivery: { label: "Out for delivery", tone: "delivery" },
  ready_for_pickup: { label: "Ready for pickup", tone: "pickup" },
};

/** One hue per state so a row of cards can be scanned without reading: nine states, nine hues. */
const TONE_CLASS: Record<Tone, string> = {
  active: "bg-pill-success text-pill-success-text",
  activate: "bg-pill-warning text-pill-warning-text",
  blocked: "bg-pill-destructive text-pill-destructive-text",
  expired: "bg-pill-neutral text-pill-neutral-text",
  production: "bg-pill-violet text-pill-violet-text",
  processing: "bg-pill-slate text-pill-slate-text",
  transit: "bg-pill-info text-pill-info-text",
  delivery: "bg-pill-orange text-pill-orange-text",
  pickup: "bg-pill-teal text-pill-teal-text",
};

/** Says something only when there is something to say, unless `includeActive` (gallery scanning). */
export function cardStatusNote(card: PaymentCard, includeActive = false): StatusNote | null {
  if (card.deliveryStatus && card.deliveryStatus !== "delivered") {
    return DELIVERY_NOTE[card.deliveryStatus] ?? { label: "In progress", tone: "production" };
  }
  if (card.status === "Inactive") return { label: "Needs activation", tone: "activate" };
  if (card.status === "Blocked") return { label: "Blocked", tone: "blocked" };
  if (card.status === "Expired") return { label: "Expired", tone: "expired" };
  return includeActive ? { label: "Active", tone: "active" } : null;
}

/** Prepaid and virtual cards carry their own money; debit draws on an account. */
export function cardFigure(card: PaymentCard): { label: string; value: string } {
  if (card.balance !== null) return { label: "Balance", value: formatMoney(card.balance, card.currency) };
  const account = accountsForProfile("RETAIL").find((a) => a.id === card.linkedAccountId);
  return { label: "Linked account", value: account?.name ?? "—" };
}

export function StatusPill({
  card,
  className,
  includeActive,
}: {
  card: PaymentCard;
  className?: string;
  includeActive?: boolean;
}) {
  const note = cardStatusNote(card, includeActive);
  if (!note) return null;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2 py-1 text-caption font-medium leading-none",
        TONE_CLASS[note.tone],
        className,
      )}
    >
      {note.label}
    </span>
  );
}

export function CardDetails({ card }: { card: PaymentCard }) {
  const prefix = useRoutePrefix();
  const figure = cardFigure(card);
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3 sm:p-4">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-h4 font-medium text-foreground">{card.name}</span>
          <StatusPill card={card} />
        </div>
        <span className="tabular text-caption text-muted-foreground">
          {figure.label} · <span className="text-foreground">{figure.value}</span>
        </span>
      </div>
      <Button nativeButton={false}
        render={<Link href={`${prefix}/cards/${card.id}`} />}
        variant="outline"
        className="h-8 shrink-0 px-3 text-body"
      >
        Manage
      </Button>
    </div>
  );
}

/** Card-shaped placeholders — same footprint as the gallery so nothing shifts when the real cards land. */
export function CardsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-x-5 gap-y-6 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading cards">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="flex flex-col gap-2">
          <Bone className="aspect-[1.586/1] w-full rounded-2xl" />
          <div className="flex items-center justify-between px-1">
            <Bone className="h-3.5 w-24" />
            <Bone className="h-5 w-14 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** The whole /cards page in outline — header, filter, cards. One skeleton for the route
 *  boundary and the in-page gate, so the handoff between them is invisible. */
export function CardsPageSkeleton() {
  return (
    <div className="flex w-full flex-col gap-6" aria-busy="true">
      <div className="flex items-center justify-between">
        <Bone className="h-6 w-17 rounded-lg" />
        <Bone className="h-8 w-[140px] rounded-lg" />
      </div>
      <Bone className="h-10 w-[360px] max-w-full rounded-xl" />
      <CardsSkeleton />
    </div>
  );
}
