"use client";

/**
 * Business home, laid out like personal banking's (greeting, gradient hero, panels on a sheet) so the two read as one
 * product. It answers three things at a glance (MVP 1 Analytics Dashboard: payments, spend and approvals): what do I
 * have to do, where does the money stand, and where has it gone.
 *
 * The page works out what the person can do and hands it to the module list (`corporate/home/modules.tsx`), which
 * decides the panels. To Do covers every account; everything else follows the account in the hero (`?account=`).
 */

import { Fragment, Suspense, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ProductTour } from "@/components/tour/ProductTour";
import { requestProductTour } from "@/lib/product-tour";
import { BusinessHero } from "@/components/corporate/home/hero";
import { HOME_GRID, homeLayout, type HomeContext } from "@/components/corporate/home/modules";
import { TasksRow } from "@/components/corporate/home/tasks-row";
import { HeroStack } from "@/components/hero/hero-frame";
import { useAmountVisibility } from "@/components/providers/AmountVisibilityProvider";
import { ListErrorState } from "@/components/states/ListStates";
import { DashboardSkeleton } from "@/components/states/PageSkeletons";
import { StateSwitcher } from "@/components/states/StateSwitcher";
import { businessAccounts, businessTransactions } from "@/lib/corporate/accounts";
import { latestDay } from "@/lib/corporate/analytics";
import { companyRoleLabel, useControlsVersion } from "@/lib/corporate/controls";
import { canInitiate, isApprover } from "@/lib/corporate/roles";
import { requestEntriesFor, tasksFor } from "@/lib/corporate/tasks";
import { useSession } from "@/lib/session-store";

/** Dev Mode: the person's real home, everything done, loading and failed. Switch the user type to see each role. */
const HOME_STATES = ["live", "clear", "loading", "error"] as const;
type HomeState = (typeof HOME_STATES)[number];
const HOME_STATE_LABELS: Record<HomeState, string> = {
  live: "Things to do",
  clear: "All clear",
  loading: "Loading",
  error: "Error",
};

function greeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function lastLogin(ms: number): string {
  const d = new Date(ms);
  const date = d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const time = d.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true });
  return `${date} ${time}`;
}

export default function BusinessOverviewPage() {
  // The chosen account is read from the URL, which needs a Suspense boundary.
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <BusinessHome />
    </Suspense>
  );
}

function BusinessHome() {
  // The first business login ends here: the product tour starts once, the first time this person reaches home.
  useEffect(() => {
    requestProductTour("business");
  }, []);

  const actor = useSession((s) => s.actor);
  const activeProfile = useSession((s) => s.activeProfile);
  const previousSignIn = useSession((s) => s.previousSignIn);
  const { showAmounts } = useAmountVisibility();
  // Re-renders when an approval is settled or a payment submitted.
  useControlsVersion();
  const [state, setState] = useState<HomeState>("live");
  const router = useRouter();
  const pathname = usePathname();
  const wanted = useSearchParams().get("account");

  const switcher = (
    <StateSwitcher section="Business home" states={HOME_STATES} labels={HOME_STATE_LABELS} value={state} onChange={setState} />
  );

  if (!actor || state === "loading") {
    return (
      <>
        {switcher}
        <DashboardSkeleton />
      </>
    );
  }

  const accounts = businessAccounts();
  // An id the person can't see (a shared link, a role switch) falls back to their first account.
  const account = accounts.find((a) => a.id === wanted) ?? accounts[0];
  const records = businessTransactions();

  const sole = actor.role === "SOLE_PROPRIETOR";
  const initiator = canInitiate(actor);
  const approver = isApprover(actor);
  const clear = state === "clear";
  const tasks = clear ? [] : tasksFor(actor);

  const home: HomeContext | undefined = account && {
    account,
    accounts,
    records,
    // The graphs end on the last day money moved: a payment still waiting doesn't move the window.
    today: latestDay(records.filter((t) => t.state === "completed")),
    tasks,
    approver,
    initiator,
    sole,
    showAmounts,
  };

  const role = companyRoleLabel(actor);
  // The day's request tiles: a sole proprietor has no approvals and a Viewer neither makes nor settles any.
  const requests = !sole && (approver || initiator) ? requestEntriesFor(actor) : undefined;

  return (
    <div className="flex flex-col gap-5 sm:gap-10">
      <ProductTour multiAccount={false} />
      {switcher}

      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
        <div className="flex flex-col gap-2">
          <h1 className="text-h2 text-foreground" suppressHydrationWarning>
            {`${greeting(new Date().getHours())}, ${actor.name.split(" ")[0]}`}
          </h1>
          {/* From sm the header's profile shows the company and role, so this line is for phones only. */}
          <span className="flex flex-wrap items-center gap-x-2 text-caption text-muted-foreground sm:hidden">
            <span translate="no">{activeProfile?.name}</span>
            {role && <span aria-hidden="true">·</span>}
            {role && <span>{role}</span>}
          </span>
        </div>
        {previousSignIn && (
          <span className="tabular text-caption text-muted-foreground" suppressHydrationWarning>
            {`Last login: ${lastLogin(previousSignIn)}`}
          </span>
        )}
      </div>

      {!home ? (
        <p className="text-body text-muted-foreground">
          You haven&apos;t been given access to any account yet. Ask GCB to add one for you.
        </p>
      ) : (
        <HeroStack
          hero={
            <BusinessHero
              accounts={accounts}
              account={home.account}
              onSelect={(id) => router.replace(`${pathname}?account=${id}`, { scroll: false })}
              canPay={initiator}
              canBulk={initiator && !sole}
              approvals={tasks.filter((t) => t.kind === "approval").length}
            />
          }
        >
          {state === "error" ? (
            <div className="relative">
              <ListErrorState
                onRetry={() => setState("live")}
                description="We couldn't load your dashboard. Your money hasn't moved. Try again."
              />
            </div>
          ) : (
            <div data-product-tour="biz-overview" className="relative flex flex-col gap-2 sm:gap-4">
              <TasksRow entries={requests} today={home.today} />
              {/* The panels stretch to each other, so the columns end on the same line */}
              <div className={`${HOME_GRID} items-stretch gap-2 sm:gap-4`}>
                {homeLayout(home).map(({ module, className }) => (
                  <Fragment key={module.id}>{module.render(home, className)}</Fragment>
                ))}
              </div>
            </div>
          )}
        </HeroStack>
      )}
    </div>
  );
}
