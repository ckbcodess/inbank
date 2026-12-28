"use client";

/** C · Gallery — every card at once, full size, each captioned with its state. */

import Link from "next/link";
import { CardFace } from "@/components/cards/CardFace";
import { StatusPill, type CardsLayoutProps } from "@/components/cards/CardParts";
import { useRoutePrefix } from "@/lib/route-prefix";

export function CardsGallery({ cards }: CardsLayoutProps) {
  const prefix = useRoutePrefix();
  return (
    <div className="grid grid-cols-1 gap-x-5 gap-y-6 sm:grid-cols-2 xl:grid-cols-3">
      {cards.map((card) => (
        <Link key={card.id} href={`${prefix}/cards/${card.id}`} className="group flex flex-col gap-2">
          <div className="transition-transform duration-fast ease-settle group-hover:-translate-y-1">
            <CardFace card={card} />
          </div>
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="truncate text-body font-medium text-foreground">{card.name}</span>
            <StatusPill card={card} includeActive />
          </div>
        </Link>
      ))}
    </div>
  );
}
