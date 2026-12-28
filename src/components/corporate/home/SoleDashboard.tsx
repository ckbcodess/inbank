"use client";

import { useMemo } from "react";
import {
  ActivityCard,
  AnalyticsCard,
  CardsCard,
  ComingUpCard,
  PayAgainCard,
  RecommendedCard,
  type DashData,
} from "@/components/dashboard/v2/parts";
import {
  cashFlowFor,
  scheduledOutflow,
  spendByRangeForProfile,
  upcomingPayments,
} from "@/lib/dashboard-insights";
import { cardsForProfile } from "@/lib/mock-data";
import { payAgainFor } from "@/lib/payees";
import type { RequestEntry } from "@/lib/corporate/tasks";
import type { HomeContext } from "./modules";
import { TasksRow } from "./tasks-row";

function useSoleDashData(home: HomeContext, firstName: string): DashData {
  return useMemo(() => {
    const settled = home.records.filter((t) => t.state === "completed");
    const accountId = home.account.id;
    const accountTxns = settled.filter((t) => t.accountId === accountId);

    return {
      firstName,
      accounts: home.accounts,
      defaultAccountId: home.accounts[0]?.id ?? accountId,
      selectedAccountId: accountId,
      spendByRange: spendByRangeForProfile("CORPORATE", accountId, settled),
      cashFlow: cashFlowFor(settled, accountId, 30),
      latestTxns: accountTxns.slice(0, 6),
      cards: cardsForProfile("RETAIL"),
      upcoming: upcomingPayments(accountId, home.today, 3),
      scheduledNext30: scheduledOutflow(accountId, home.today, 30),
      attention: [],
      payAgain: payAgainFor("u-sole", accountTxns, home.today),
    };
  }, [home.account.id, home.accounts, home.records, home.today, firstName]);
}

/**
 * Sole Proprietor home: Tasks tiles above the retail dashboard grid, reusing the
 * shared retail dashboard cards (`ActivityCard`, `AnalyticsCard`, `RecommendedCard`,
 * `CardsCard`, `PayAgainCard`, `ComingUpCard`) scoped to the active business account.
 */
export function SoleDashboard({
  home,
  requests,
  firstName,
}: {
  home: HomeContext;
  requests?: RequestEntry[];
  firstName: string;
}) {
  const dashData = useSoleDashData(home, firstName);

  return (
    <div data-product-tour="biz-overview" className="relative flex flex-col gap-2 sm:gap-4">
      <TasksRow entries={requests} />
      <div className="dash-grid items-stretch gap-2 sm:gap-4">
        <ActivityCard data={dashData} loading={false} showAmounts={home.showAmounts} className="rounded-3xl" />
        <AnalyticsCard data={dashData} loading={false} showAmounts={home.showAmounts} className="rounded-3xl" />
        <RecommendedCard loading={false} className="rounded-3xl" />
        <CardsCard data={dashData} loading={false} className="rounded-3xl" />
        <PayAgainCard data={dashData} loading={false} className="rounded-3xl" />
        <ComingUpCard data={dashData} loading={false} showAmounts={home.showAmounts} className="rounded-3xl" />
      </div>
    </div>
  );
}
