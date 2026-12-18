"use client";

/**
 * Account Details — object destination, reached only from the Accounts list
 * (12.4). State model: baseline per 13.9 (object-detail-derived).
 * Layout: Figma 1896:15266.
 *
 * One calm column:
 *  1. Balance card — type, number, balance (with its own eye, the same switch
 *     as the header eye) and Type / Currency / Status.
 *  2. Two actions: Top up (the Add money modal) and Share details.
 *  3. Four doors: My Spends, Scheduled payments, Place a request (statements,
 *     cheque books, bank letters — its own flow) and Last 10 transactions
 *     (a mini statement in a dialog, with "View All Transactions" — the
 *     transactions list filtered to this account — one tap further).
 */

import { TransactionMark } from "@/components/transactions/TransactionMark";
import { getTransactionType } from "@/lib/transaction-type";
import { use, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  Files,
  Landmark,
  PieChart,
  Plus,
  Repeat,
  Share,
  Trash2,
} from "@/components/ui/icons";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StateSwitcher } from "@/components/states/StateSwitcher";
import type { DevStateGroup } from "@/components/providers/DevStateProvider";
import { SHOW_DEMO_TOOLS } from "@/lib/demo-tools";
import { ListErrorState, TrueEmptyState } from "@/components/states/ListStates";
import type { BaselineState } from "@/lib/states";
import { findAccount, formatDate, formatMoney, transactionsForAccount, type Account, type Transaction } from "@/lib/mock-data";
import { useSession } from "@/lib/session-store";
import { accountHolderName } from "@/lib/account-holder";
import { useCustomerAccounts } from "@/lib/use-customer-accounts";
import { useAccountPrefs } from "@/lib/accounts-store";
import { RevealingAmount } from "@/components/providers/AmountVisibilityProvider";
import LinkSourceAccountModal, { type ModalScreen } from "@/components/dashboard/LinkSourceAccountModal";
import { useCardLinkReturn } from "@/lib/card-link";
import { useCardPaymentReturn } from "@/lib/card-payment";
import PageHeader from "@/components/layout/PageHeader";
import { ActionTile } from "@/components/ui/action-tile";
import { RoundAction } from "@/components/ui/round-action";
import { ToggleTile } from "@/components/ui/toggle-tile";
import { ShareDetailsDialog } from "@/components/accounts/ShareDetailsDialog";
import { AccountDetailBody } from "@/components/states/PageSkeletons";
import { FluidHoverList } from "@/components/ui/fluid-hover";

const BASELINE: readonly BaselineState[] = ["loading", "empty", "populated", "error"] as const;
const MINI_STATEMENT_SIZE = 10;

/* Dev Mode: each group overrides one thing on the account being shown. "real" leaves it as the data has it. */
type DevStatus = "real" | "Active" | "Dormant";
type DevOwnership = "real" | "sole" | "joint-either" | "joint-both";
type DevDefault = "real" | "default" | "not-default";
type DevBalance = "real" | "zero" | "low";

const DEV_STATUS: { id: DevStatus; label: string }[] = [
  { id: "real", label: "As is" },
  { id: "Active", label: "Active" },
  { id: "Dormant", label: "Dormant" },
];
const DEV_OWNERSHIP: { id: DevOwnership; label: string }[] = [
  { id: "real", label: "As is" },
  { id: "sole", label: "Sole holder" },
  { id: "joint-either", label: "Joint, either to sign" },
  { id: "joint-both", label: "Joint, both to sign" },
];
const DEV_DEFAULT: { id: DevDefault; label: string }[] = [
  { id: "real", label: "As is" },
  { id: "default", label: "Default account" },
  { id: "not-default", label: "Not the default" },
];
const DEV_BALANCE: { id: DevBalance; label: string }[] = [
  { id: "real", label: "As is" },
  { id: "zero", label: "Zero balance" },
  { id: "low", label: "Low balance (GHS 12.40)" },
];

export default function AccountDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const activeProfile = useSession((s) => s.activeProfile);
  const actor = useSession((s) => s.actor);
  // Default and reactivation live here, not in an Accounts row menu — both are
  // rare, and the list rows stay one-tap-one-destination.
  const { accounts: customerAccounts, defaultId } = useCustomerAccounts();
  // The customer's own copy first: it carries a wallet balance that moved in.
  const realAccount = customerAccounts.find((a) => a.id === id) ?? findAccount(id);
  const setDefaultAccount = useAccountPrefs((s) => s.setDefaultAccount);
  const removeAccount = useAccountPrefs((s) => s.removeAccount);
  const restoreAccount = useAccountPrefs((s) => s.restoreAccount);
  const router = useRouter();
  const [removeOpen, setRemoveOpen] = useState(false);
  // Only used when the default account is removed: the account that takes over as default.
  const [replacementId, setReplacementId] = useState<string | null>(null);
  const [state, setState] = useState<BaselineState>("populated");
  const [devStatus, setDevStatus] = useState<DevStatus>("real");
  const [devOwnership, setDevOwnership] = useState<DevOwnership>("real");
  const [devDefault, setDevDefault] = useState<DevDefault>("real");
  const [devBalance, setDevBalance] = useState<DevBalance>("real");
  const devGroups = useMemo<DevStateGroup[] | undefined>(
    () =>
      SHOW_DEMO_TOOLS
        ? [
            { label: "Account status", states: DEV_STATUS, value: devStatus, onChange: (v) => setDevStatus(v as DevStatus) },
            { label: "Ownership", states: DEV_OWNERSHIP, value: devOwnership, onChange: (v) => setDevOwnership(v as DevOwnership) },
            { label: "Default", states: DEV_DEFAULT, value: devDefault, onChange: (v) => setDevDefault(v as DevDefault) },
            { label: "Balance", states: DEV_BALANCE, value: devBalance, onChange: (v) => setDevBalance(v as DevBalance) },
          ]
        : undefined,
    [devStatus, devOwnership, devDefault, devBalance],
  );
  const account = useMemo<Account | undefined>(() => {
    if (!realAccount) return realAccount;
    const next: Account = { ...realAccount };
    if (devStatus !== "real") next.status = devStatus;
    if (devOwnership === "sole") {
      next.isJoint = false;
      next.mandate = undefined;
    } else if (devOwnership !== "real") {
      next.isJoint = true;
      next.mandate = devOwnership === "joint-both" ? "Both to sign" : "Either to sign";
    }
    if (devBalance === "zero") {
      next.balance = 0;
      next.available = 0;
    } else if (devBalance === "low") {
      next.balance = 12.4;
      next.available = 12.4;
    }
    return next;
  }, [realAccount, devStatus, devOwnership, devBalance]);
  const [fundOpen, setFundOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [recentOpen, setRecentOpen] = useState(false);
  const [fundResume, setFundResume] = useState<{
    screen: ModalScreen;
    sourceId?: string;
    amount?: string;
    destinationId?: string;
  } | null>(null);

  // Back from the bank's 3-D Secure page after adding money from a linked card: the receipt, or the form again.
  useCardPaymentReturn("linked-source-fund", ({ status, payment }) => {
    const ctx = payment.context ?? {};
    setFundResume({
      screen: status === "approved" ? "funding_success" : "linked_source_select",
      sourceId: ctx.sourceId,
      amount: ctx.amount,
      destinationId: ctx.destinationId,
    });
    setFundOpen(true);
    if (status !== "approved") {
      toast("Payment not completed", { description: "Your bank did not approve it, so nothing was taken. You can try again." });
    }
  });

  // Back from the bank's card page (Add money → new card): reopen with the card.
  useCardLinkReturn((result) => {
    if (result.status === "linked") {
      toast.success(`${result.source.title} linked`, { description: "It is selected — choose an amount to add." });
      setFundResume({ screen: "linked_source_select", sourceId: result.source.id });
      setFundOpen(true);
      return;
    }
    toast("Card not linked", {
      description: "Nothing was saved. You can try again whenever you are ready.",
      action: {
        label: "Try again",
        onClick: () => {
          setFundResume({ screen: "link_new_card" });
          setFundOpen(true);
        },
      },
    });
  });

  if (!account) {
    return (
      <div className="mx-auto flex w-full max-w-[440px] flex-col gap-2">
        <PageHeader title="Account Not Found" backTo={{ href: "/accounts", label: "My Accounts" }} />
        <p className="pl-10 text-body text-muted-foreground">
          This account isn&apos;t available under the current banking relationship.
        </p>
      </div>
    );
  }

  const recent = state === "empty" ? [] : transactionsForAccount(account.id).slice(0, MINI_STATEMENT_SIZE);
  const holderName = accountHolderName(account, activeProfile, actor);
  const dormant = account.status === "Dormant";
  // "Default" only means something when there's more than one account to pick from,
  // and a dormant account can't be one.
  const choosable =
    devDefault !== "real"
      ? !dormant
      : !dormant && customerAccounts.length > 1 && customerAccounts.some((a) => a.id === account.id);
  const isDefault = choosable && (devDefault === "real" ? account.id === defaultId : devDefault === "default");
  const canBeDefault = choosable && !isDefault;
  // Set as default and remove only appear when there's another account. A customer with one account sees neither.
  const inList = customerAccounts.some((a) => a.id === account.id);
  const managed = inList && customerAccounts.length > 1;
  // Removing the default is allowed: the customer picks which account takes over as default first.
  // Dormant accounts can't be a default, so they aren't offered.
  const replacementCandidates = customerAccounts.filter((a) => a.id !== account.id && a.status !== "Dormant");

  function handleRemove() {
    if (!account) return;
    if (isDefault && !replacementId) return;
    const { id: removedId, name } = account;
    const previousDefault = defaultId;
    setRemoveOpen(false);
    setReplacementId(null);
    if (isDefault && replacementId) setDefaultAccount(replacementId);
    removeAccount(removedId);
    toast(`${name} removed`, {
      description: "It stays open at the bank. Add it back any time from Accounts.",
      action: {
        label: "Undo",
        onClick: () => {
          restoreAccount(removedId);
          if (isDefault && previousDefault) setDefaultAccount(previousDefault);
        },
      },
    });
    router.replace("/accounts");
  }

  return (
    <div className="mx-auto flex w-full max-w-[440px] flex-col gap-10 sm:gap-10 lg:max-w-[1000px]">
      <PageHeader
        title={account.name}
        backTo={{ href: "/accounts", label: "My Accounts" }}
        badge={
          account.isJoint ? (
            <Badge variant="outline" title={account.mandate ? `Mandate: ${account.mandate}` : undefined}>
              Joint
            </Badge>
          ) : null
        }
        actions={
          dormant ? (
            <HeaderPill
              onClick={() =>
                toast.success("Reactivation requested", {
                  description: `We will let you know when ${account.name} is active again.`,
                })
              }
            >
              Reactivate
            </HeaderPill>
          ) : undefined
        }
      />

      {state === "loading" && <AccountDetailBody />}

      {state === "error" && (
        <div className="rounded-2xl border border-border bg-card">
          <ListErrorState
            onRetry={() => setState("populated")}
            description="We could not load this account. Your money has not moved — try again."
          />
        </div>
      )}

      {(state === "populated" || state === "empty") && (
        // Two columns from lg: the card and its two actions on the left, the options on the right. One column below.
        <div className="grid w-full gap-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start lg:gap-5">
          <div className="flex flex-col gap-5 lg:mx-auto lg:w-[78%]">
            <BalanceCard account={account} isDefault={isDefault} />
            <div className="flex w-full items-start justify-evenly">
              <RoundAction icon={Plus} label="Top Up" onClick={() => setFundOpen(true)} />
              <RoundAction icon={Share} label="Share Details" onClick={() => setShareOpen(true)} />
            </div>
          </div>

          {/* Most used first: what happened, then what to set up or ask for, then the one setting. Even spacing throughout. */}
          <nav aria-label="Account options" className="flex flex-col gap-3">
            <div className="flex flex-col gap-3">
              <ActionTile onClick={() => setRecentOpen(true)} icon={ArrowLeftRight} title="Last 10 Transactions" />
              <ActionTile href={`/accounts/${account.id}/expenses`} icon={PieChart} title="My Spends" />
            </div>
            <div className="flex flex-col gap-3">
              <ActionTile href="/payments/standing-orders" icon={Repeat} title="Scheduled Payments" />
              <ActionTile
                href={`/accounts/${account.id}/requests`}
                icon={Files}
                title="Place a Request"
                description="Statements, cheque books, bank letters"
              />
            </div>
            {/* The card's badge shows which account is the default; these rows are the only way to change either setting. */}
            {managed && (
              <div className="flex flex-col gap-3">
                <ActionTile
                  leading={<Trash2 size={20} strokeWidth={1.8} aria-hidden="true" className="text-destructive" />}
                  title="Remove Account"
                  onClick={() => setRemoveOpen(true)}
                />
                {canBeDefault && (
                  <ToggleTile
                    variant="row"
                    title="Set as Default"
                    checked={false}
                    onCheckedChange={() => {
                      setDefaultAccount(account.id);
                      toast.success(`${account.name} is now your default`);
                    }}
                  />
                )}
              </div>
            )}
          </nav>
        </div>
      )}

      <div className="pt-2 opacity-40 transition-opacity hover:opacity-100">
        <StateSwitcher section="13.9 baseline" label="Screen state" states={BASELINE} value={state} onChange={setState} groups={devGroups} />
      </div>

      <LinkSourceAccountModal
        isOpen={fundOpen}
        onClose={() => {
          setFundOpen(false);
          setFundResume(null);
        }}
        initialScreen={fundResume?.screen}
        initialSourceId={fundResume?.sourceId}
        initialAmount={fundResume?.amount}
        initialDestinationId={fundResume?.destinationId}
        targetAccount={account}
      />
      <Dialog
        open={removeOpen}
        onOpenChange={(open) => {
          setRemoveOpen(open);
          if (!open) setReplacementId(null);
        }}
      >
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Remove {account.name}?</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <p className="text-body leading-relaxed text-muted-foreground">
              It leaves your accounts list. The account stays open at the bank and your money isn&apos;t affected. You can add it
              back from Accounts with a selfie check.
            </p>
            {isDefault && (
              <div className="mt-5 flex flex-col gap-3">
                <p className="text-body font-medium text-foreground">Choose your new default account</p>
                {replacementCandidates.length > 0 ? (
                  <ul className="flex flex-col gap-2">
                    {replacementCandidates.map((a) => (
                      <li key={a.id}>
                        <button
                          type="button"
                          aria-pressed={replacementId === a.id}
                          onClick={() => setReplacementId(a.id)}
                          className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                            replacementId === a.id
                              ? "border-[var(--active-border)] bg-[var(--active-bg)]"
                              : "border-border bg-card hover:bg-muted/50"
                          }`}
                        >
                          <span className="text-body text-foreground">{a.name}</span>
                          <span className="tabular text-caption text-muted-foreground">{a.number}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-body text-muted-foreground">
                    No other account can be your default right now, so this one can&apos;t be removed yet.
                  </p>
                )}
              </div>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRemoveOpen(false)} className="flex-1">
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleRemove}
              disabled={isDefault && (!replacementId || replacementCandidates.length === 0)}
              className="flex-1"
            >
              {isDefault ? "Remove and Set Default" : "Remove"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ShareDetailsDialog open={shareOpen} onOpenChange={setShareOpen} account={account} holderName={holderName} />
      <RecentTransactionsDialog
        open={recentOpen}
        onOpenChange={setRecentOpen}
        account={account}
        transactions={recent}
        onSelectTransaction={(t) => {
          setRecentOpen(false);
          router.push(`/transactions/${t.id}`);
        }}
      />
    </div>
  );
}

/* ── Header action ─────────────────────────────────────────────────────────── */

/** The quiet header pill Send & Pay uses for "Scheduled Payments". */
function HeaderPill({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-7 shrink-0 cursor-pointer items-center rounded-lg bg-muted px-2 text-body font-medium text-foreground transition-colors hover:bg-muted/80"
    >
      {children}
    </button>
  );
}

/* ── Balance card ──────────────────────────────────────────────────────────── */

function BalanceCard({ account, isDefault }: { account: Account; isDefault: boolean }) {
  // Type and currency are already on the card, and "Active" is the expected state: only a status that needs attention is said.
  const needsAttention = account.status !== "Active";

  return (
    <section
      aria-label="Balance"
      className="relative flex min-h-[220px] flex-col justify-between gap-10 overflow-hidden rounded-xl border border-border bg-[var(--account-card)] p-5"
    >
      {/* Decorative dot map (Figma 1896:15434) */}
      <Image
        src="/images/figma/account-card-pattern.svg"
        unoptimized
        alt=""
        aria-hidden="true"
        width={430.279}
        height={343.429}
        className="pointer-events-none absolute -right-[207.7px] top-[8.68px] h-[343.429px] w-[430.279px] max-w-none select-none dark:opacity-40"
      />

      {isDefault && <Badge variant="brand" className="absolute right-3 top-3 z-10">Default</Badge>}

      <div className="relative flex flex-col gap-2 text-body tracking-[var(--ls-tight)] text-muted-foreground">
        <span className="flex items-center gap-1">
          <Landmark size={15} aria-hidden="true" />
          {account.type}
          {needsAttention && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-warning-text">{account.status}</span>
            </>
          )}
        </span>
        <span className="tabular">{account.number.replace(/\s+/g, "")}</span>
      </div>

      <div className="relative flex items-center gap-2">
        <RevealingAmount
          amount={account.available}
          currency={account.currency}
          className="text-display leading-[1.25] tracking-[var(--ls-heading)] text-foreground tabular"
        />
      </div>
    </section>
  );
}

/* ── Last 10 transactions ──────────────────────────────────────────────────── */

function ActivityRow({
  t,
  onSelect,
}: {
  t: Transaction;
  onSelect: (t: Transaction) => void;
}) {
  const isFailed = t.state.startsWith("failed") || t.state === "reversed" || t.state === "disputed";
  const isPending = t.state === "pending" || t.state === "awaiting-approval";

  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(t)}
        className="flex w-full text-left items-center gap-3 rounded-xl px-2 py-3 cursor-pointer sm:px-3"
      >
        <TransactionMark transaction={t} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-body text-foreground">{t.counterparty || t.description}</span>
          <span className="truncate text-caption text-muted-foreground">
            {getTransactionType(t)} · <span className="tabular">{formatDate(t.date)}</span>
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-0.5">
          <span className={"text-body tabular text-foreground"}>
            {formatMoney(t.amount, t.currency, true)}
          </span>
          {isFailed ? (
            <span className="text-caption text-destructive">Failed</span>
          ) : isPending ? (
            <span className="text-caption text-warning">Processing</span>
          ) : null}
        </span>
      </button>
    </li>
  );
}

/** A mini statement: the last ten movements, with this account's full transaction list one tap further. */
function RecentTransactionsDialog({
  open,
  onOpenChange,
  account,
  transactions,
  onSelectTransaction,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account: Account;
  transactions: Transaction[];
  onSelectTransaction: (t: Transaction) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>Last 10 Transactions</DialogTitle>
        </DialogHeader>
        <DialogBody>
          {transactions.length === 0 ? (
            <TrueEmptyState illustration="empty-activity"
              title="No activity on this account yet"
              description="Money in and out will show here."
            />
          ) : (
            <FluidHoverList className="-mx-2 flex flex-col gap-0.5">
              {transactions.map((t) => (
                <ActivityRow key={t.id} t={t} onSelect={onSelectTransaction} />
              ))}
            </FluidHoverList>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline"
            nativeButton={false}
            render={<Link href={`/transactions?account=${account.id}`} />}
            className="w-full"
          >
            View All Transactions
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

