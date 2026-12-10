"use client";

/**
 * Business Send & Pay, the personal hub's layout (Figma 916:36785): the title with scheduled payments beside it, then
 * the ways to pay as tiles in a two-column grid, with the same duotone glass icons. Send: To Bank, To Wallet and To
 * Group (up to ten people) and PAPSS Payments, each its own page, as in personal banking. Pay: Bills. A company's file of salaries or
 * beneficiaries is Bulk Transfer, in the sidebar. No proxy, airtime or QR: those are personal banking's.
 */

import Link from "next/link";
import { Bank, Globe, Receipt, Repeat, Users, Wallet } from "reicon-react";
import PageHeader from "@/components/layout/PageHeader";
import { ActionTile } from "@/components/ui/action-tile";
import { Button } from "@/components/ui/button";
import { glassOf, pathRegion, rectRegion } from "@/components/ui/glass-icon";
import { SectionHeading } from "@/components/ui/section-heading";
import { STANDING_ORDERS_OPEN } from "@/lib/launch";
import { canInitiate } from "@/lib/corporate/roles";
import { useSession } from "@/lib/session-store";

// Built once, so the icon components stay stable between renders. The accents are the personal hub's own.
const BANK_ICON = glassOf(Bank as never, "amber", { tone: "slate", region: rectRegion(0, 17.6, 24, 7) });
const WALLET_ICON = glassOf(Wallet as never, "amber", {
  tone: "slate",
  region: pathRegion("M21.1009 8.00353C21.0442 7.99996 20.9825 7.99998 20.9186 8L20.9026 8.00001H18.3941C16.3264 8.00001 14.5572 9.62757 14.5572 11.75C14.5572 13.8724 16.3264 15.5 18.3941 15.5H20.9026L20.9186 15.5C20.9825 15.5 21.0442 15.5001 21.1009 15.4965C21.9408 15.4434 22.6835 14.7862 22.746 13.8682C22.7501 13.808 22.75 13.7431 22.75 13.683L22.75 13.6667V9.83334L22.75 9.81702C22.75 9.75688 22.7501 9.69199 22.746 9.6318C22.6835 8.71381 21.9408 8.05657 21.1009 8.00353Z"),
});
const GROUP_ICON = glassOf(Users as never, "amber", {
  tone: "slate",
  region: pathRegion("M20.9996 17.0005C20.9996 18.6573 18.9641 20.0004 16.4788 20.0004C17.211 19.2001 17.7145 18.1955 17.7145 17.0018C17.7145 15.8068 17.2098 14.8013 16.4762 14.0005C18.9615 14.0005 20.9996 15.3436 20.9996 17.0005Z M17.9996 6.00073C17.9996 7.65759 16.6565 9.00073 14.9996 9.00073C14.6383 9.00073 14.292 8.93687 13.9712 8.81981C14.4443 7.98772 14.7145 7.02522 14.7145 5.99962C14.7145 4.97477 14.4447 4.01294 13.9722 3.18127C14.2927 3.06446 14.6387 3.00073 14.9996 3.00073C16.6565 3.00073 17.9996 4.34388 17.9996 6.00073Z"),
});
const PAPSS_ICON = glassOf(Globe as never, "amber", { tone: "slate", region: rectRegion(0, 12.5, 24, 12) });
const BILLS_ICON = glassOf(Receipt as never, "amber", { tone: "slate", region: rectRegion(0, 13, 24, 12) });

export default function BusinessPaymentsPage() {
  const actor = useSession((s) => s.actor);
  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        title="Send & Pay"
        actions={
          STANDING_ORDERS_OPEN &&
          canInitiate(actor) && (
            <Button nativeButton={false} render={<Link href="/business/payments/standing" />} variant="outline" className="gap-2 px-2 sm:px-3">
              <Repeat size={14} aria-hidden="true" className="shrink-0 text-muted-foreground" />
              <span className="hidden sm:inline">View Scheduled Payments</span>
              <span className="sm:hidden">Scheduled</span>
            </Button>
          )
        }
      />

      <div className="stagger-items flex flex-col gap-10">
        <div className="flex flex-col gap-3">
          <SectionHeading title="Send" />
          <div className="grid grid-cols-2 gap-2 sm:gap-3">
            <ActionTile href="/business/payments/bank" icon={BANK_ICON} title="To Bank" compactOnMobile bareIcon />
            <ActionTile href="/business/payments/wallet" icon={WALLET_ICON} title="To Wallet" compactOnMobile bareIcon />
            <ActionTile href="/business/payments/group" icon={GROUP_ICON} title="To Group" description="Up to 10 beneficiaries" compactOnMobile bareIcon />
            <ActionTile href="/business/payments/papss" icon={PAPSS_ICON} title="PAPSS Payments" compactOnMobile bareIcon />
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <SectionHeading title="Pay" />
          <div className="grid grid-cols-2 gap-2 sm:gap-3">
            <ActionTile href="/business/payments/bills" icon={BILLS_ICON} title="Bills" compactOnMobile bareIcon />
          </div>
        </div>
      </div>
    </div>
  );
}
