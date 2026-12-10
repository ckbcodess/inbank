"use client";

/**
 * Business Invest (designer, 2026-12-10): the same shelf as personal banking's Invest, with Term Deposits the only tile.
 * Treasury Bills and Bonds are left out. The tile carries one quiet line about what the business holds, and none while it
 * holds nothing (the demo starts with no deposits).
 */

import PageHeader from "@/components/layout/PageHeader";
import { ProductCard, useCardLooks, type ProductStatus } from "@/components/insure/PlanCards";
import { TERM_DEPOSITS } from "@/components/corporate/invest/TermDepositsPage";
import { depositStatus, useBusinessDeposits } from "@/lib/corporate/deposits";
import { PRODUCT_IMAGES } from "@/lib/product-images";
import { useSession } from "@/lib/session-store";
import { cn } from "@/lib/utils";

export default function InvestHome() {
  const actor = useSession((s) => s.actor);
  const deposits = useBusinessDeposits(actor);
  const { look, layout } = useCardLooks();

  const waiting = deposits.filter((d) => depositStatus(d) !== "active").length;
  const status: ProductStatus | undefined =
    deposits.length === 0
      ? undefined
      : {
          text: `${deposits.length === 1 ? "1 deposit" : `${deposits.length} deposits`}${waiting > 0 ? ` · ${waiting} waiting for approval` : ""}`,
          attention: waiting > 0,
        };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Invest" />
      <div className="mx-auto flex w-full max-w-[720px] flex-col gap-10">
        <div className={cn("stagger-items grid gap-3 sm:gap-4", layout === "grid" ? "grid-cols-1 min-[480px]:grid-cols-2" : "grid-cols-1")}>
          <ProductCard
            id="term-deposits"
            name="Term Deposits"
            line="Save for a fixed term and earn interest"
            status={status}
            image={PRODUCT_IMAGES["term-deposits"]}
            look={look}
            layout={layout}
            href={TERM_DEPOSITS}
          />
        </div>
      </div>
    </div>
  );
}
