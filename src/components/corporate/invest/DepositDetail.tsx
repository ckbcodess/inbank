"use client";

/**
 * Business Invest → one Term Deposit. What was put in, where it stands, then the facts as rows. A deposit that is waiting
 * says who it is waiting for; one sent back points to Tasks, where the initiator edits it. Redeeming early and changing
 * what happens at maturity are not built for business yet (WORKING_LOG).
 */

import Link from "next/link";
import { useParams } from "next/navigation";
import { XCircle } from "@/components/ui/icons";
import PageHeader from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { TrueEmptyState } from "@/components/states/ListStates";
import { FactsPanel } from "@/components/invest/parts";
import { useAmountVisibility } from "@/components/providers/AmountVisibilityProvider";
import { findBusinessAccount } from "@/lib/corporate/accounts";
import { depositStatus, findDeposit, useBusinessDeposits } from "@/lib/corporate/deposits";
import { depositLine, TERM_DEPOSITS } from "@/components/corporate/invest/TermDepositsPage";
import { formatDate, formatMoney } from "@/lib/mock-data";
import { daysLeftLabel } from "@/lib/treasury";
import { depositInstructionLabel, paidAtMaturity } from "@/lib/term-deposits";
import { useSession } from "@/lib/session-store";

export default function DepositDetail() {
  const { id } = useParams<{ id: string }>();
  const actor = useSession((s) => s.actor);
  const visible = useBusinessDeposits(actor);
  const { showAmounts } = useAmountVisibility();
  const d = visible.find((x) => x.id === id) ?? undefined;
  const back = { href: TERM_DEPOSITS, label: "Term Deposits" };

  if (!d || !findDeposit(id)) {
    return (
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-6">
        <PageHeader title="Term Deposit" backTo={back} />
        <TrueEmptyState
          icon={<XCircle size={22} strokeWidth={1.8} />}
          title="We could not find this deposit"
          description="It may be on an account you cannot see. Your other deposits are on the Term Deposits page."
          action={
            <Button nativeButton={false} render={<Link href={TERM_DEPOSITS} />}>
              Back to Term Deposits
            </Button>
          }
        />
      </div>
    );
  }

  const status = depositStatus(d);
  const line = depositLine(d, !!actor && d.submittedBy !== actor.name);
  const money = (n: number) => formatMoney(n, "GHS", showAmounts);
  const account = findBusinessAccount(d.accountId);
  const rolls = d.instruction !== "close";

  const rows: Array<[React.ReactNode, React.ReactNode]> = [
    ...(status === "active" ? [] : ([["Status", <span key="s" className="text-warning-text">{line.text}</span>]] as Array<[React.ReactNode, React.ReactNode]>)),
    ["From", account ? `${account.name} · ${account.number}` : "—"],
    ["Reference", d.reference],
    ["Interest rate", `${d.rate}%`],
    ["Deposit period", `${d.tenureDays} days`],
    [status === "active" ? "Opened" : "Requested by", status === "active" ? formatDate(d.createdOn) : d.submittedBy],
    ["Matures", status === "active" ? `${formatDate(d.maturity)} · ${daysLeftLabel(d.maturity)}` : formatDate(d.maturity)],
    ...(d.instruction === "rollover-all"
      ? []
      : ([[rolls ? "Interest paid at maturity" : "You receive at maturity", money(paidAtMaturity(d))]] as Array<[React.ReactNode, React.ReactNode]>)),
    ["When it matures", depositInstructionLabel(d.instruction)],
  ];

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-6">
      <PageHeader title={`${d.tenureDays}-day Term Deposit`} backTo={back} />
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-1 px-1">
          <span className="text-body text-muted-foreground">{status === "active" ? "You deposited" : "You are depositing"}</span>
          <span className="tabular text-display leading-none tracking-[var(--ls-heading)] text-foreground">{money(d.principal)}</span>
        </div>
        <FactsPanel rows={rows} />
        {status === "returned" && (
          <Button variant="outline" size="xl" nativeButton={false} render={<Link href="/business/tasks" />}>
            Go to Tasks
          </Button>
        )}
      </div>
    </div>
  );
}
