"use client";

/**
 * Business Invest → Term Deposits (designer, 2026-12-10), one tile down from the Invest shelf. The deposits the person can see, soonest to mature first, and one action to open another. A deposit waiting for an
 * Authoriser says so in amber and how far it has got (the same words as Tasks); one sent back says that. Treasury Bills and
 * Bonds are left out.
 */

import Link from "next/link";
import { ChevronRight, PiggyBank } from "@/components/ui/icons";
import PageHeader from "@/components/layout/PageHeader";
import { ListCard } from "@/components/ui/list-card";
import { SectionHeading } from "@/components/ui/section-heading";
import { HolderActions } from "@/components/ui/holder-actions";
import { AboutSheet } from "@/components/ui/about-sheet";
import { OfferRow, termOffers } from "@/components/invest/offers";
import { TermDepositAboutContent } from "@/components/invest/ProductPages";
import { useAmountVisibility } from "@/components/providers/AmountVisibilityProvider";
import { depositStatus, useBusinessDeposits, type BusinessDeposit } from "@/lib/corporate/deposits";
import { canInitiate } from "@/lib/corporate/roles";
import { formatDate, formatMoney } from "@/lib/mock-data";
import { useSession } from "@/lib/session-store";
import { cn } from "@/lib/utils";

export const INVEST_HOME = "/business/invest";
/** The Term Deposits page, one tile down from Invest. */
export const TERM_DEPOSITS = `${INVEST_HOME}/term-deposits`;

const ROW =
  "flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none sm:px-3";

/** The second line of a row: when it matures, or where the request stands. */
export function depositLine(d: BusinessDeposit, mine: boolean): { text: string; attention: boolean } {
  const status = depositStatus(d);
  if (status === "awaiting") return { text: mine ? "Waiting for you" : "Waiting for an Authoriser", attention: true };
  if (status === "returned") return { text: "Sent back to the initiator", attention: true };
  return { text: `Matures ${formatDate(d.maturity)}`, attention: false };
}

export default function TermDepositsPage() {
  const actor = useSession((s) => s.actor);
  const deposits = useBusinessDeposits(actor);
  const { showAmounts } = useAmountVisibility();
  const initiates = canInitiate(actor);
  const open = `${INVEST_HOME}/new`;

  const sorted = [...deposits].sort((a, b) => a.maturity.localeCompare(b.maturity));
  const waiting = sorted.filter((d) => depositStatus(d) !== "active");
  const earning = sorted.filter((d) => depositStatus(d) === "active");

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-6">
      <PageHeader
        title="Term Deposits"
        backTo={{ href: INVEST_HOME, label: "Invest" }}
        badge={
          <AboutSheet title="About Term Deposits">
            <TermDepositAboutContent />
          </AboutSheet>
        }
      />
      {deposits.length === 0 ? (
        <ListCard>
          {termOffers().map((o) => (
            <OfferRow
              key={o.key}
              offer={{ ...o, href: initiates ? `${open}?days=${o.tenureDays}` : INVEST_HOME }}
              showAmounts={showAmounts}
            />
          ))}
        </ListCard>
      ) : (
        <div className="flex flex-col gap-10">
          {[
            { title: "Waiting for Approval", rows: waiting },
            { title: "Your Term Deposits", rows: earning },
          ]
            .filter((g) => g.rows.length > 0)
            .map((g) => (
              <section key={g.title} className="flex flex-col gap-3">
                <SectionHeading title={g.title} />
                <ListCard>
                  {g.rows.map((d) => {
                    const line = depositLine(d, !!actor && d.submittedBy !== actor.name);
                    return (
                      <li key={d.id}>
                        <Link href={`${INVEST_HOME}/${d.id}`} className={ROW}>
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground">
                            <PiggyBank size={16} aria-hidden="true" />
                          </span>
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate text-body text-foreground">{`${d.tenureDays}-day Term Deposit`}</span>
                            <span className={cn("truncate text-caption", line.attention ? "text-warning-text" : "text-muted-foreground")}>{line.text}</span>
                          </span>
                          <span className="tabular shrink-0 text-body text-foreground">{formatMoney(d.principal, "GHS", showAmounts)}</span>
                          <ChevronRight size={15} aria-hidden="true" className="shrink-0 text-muted-foreground" />
                        </Link>
                      </li>
                    );
                  })}
                </ListCard>
              </section>
            ))}
          {initiates && <HolderActions primary={{ label: "Open Another", href: open }} />}
        </div>
      )}
    </div>
  );
}
