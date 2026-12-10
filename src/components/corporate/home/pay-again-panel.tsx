"use client";

/**
 * Pay Again on the business home: the people and companies the business pays most, as rows, one tap from a payment
 * form that already knows them (`lib/corporate/pay-again.ts`). The same rows as Upcoming Payments beside it, and as
 * personal banking's short Pay again. Only people who can start a payment see it.
 */

import Link from "next/link";
import { ChevronRight } from "@/components/ui/icons";
import { PayeeAvatar } from "@/components/ui/payee-avatar";
import type { BusinessPayee } from "@/lib/corporate/pay-again";
import { Panel, PanelEmpty, PanelHeader } from "./panel";

export function PayAgainPanel({ payees, className }: { payees: BusinessPayee[]; className?: string }) {
  return (
    <Panel className={className}>
      <PanelHeader className="min-h-10" title="Pay Again" href="/business/beneficiaries" cta="Manage" />
      {payees.length === 0 ? (
        <PanelEmpty text="Save a beneficiary and they will be here, one tap from a payment." />
      ) : (
        <ul className="flex flex-col">
          {payees.map((p) => (
            <li key={p.key}>
              <Link
                href={p.href}
                aria-label={`Pay ${p.name}, ${p.detail}`}
                className="group -mx-2 flex items-center gap-3 rounded-xl px-2 py-2 transition-[background-color,transform] duration-press ease-settle hover:bg-[var(--item-hover)] active:scale-[0.99]"
              >
                <PayeeAvatar name={p.name} size="sm" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-body text-foreground" translate="no">{p.name}</span>
                  <span className="truncate text-caption text-muted-foreground">{p.detail}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1 text-caption text-muted-foreground transition-colors duration-hover group-hover:text-foreground">
                  Pay
                  <ChevronRight size={14} aria-hidden="true" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
