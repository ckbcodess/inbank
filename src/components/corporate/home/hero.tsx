"use client";

/**
 * The top of the business home, laid out as personal banking's split hero: the account (switcher and options) on the
 * first line, then its balance on the left and what this person can start on the right.
 *
 * One account at a time and no total across accounts, because a company can hide accounts from a person (UAR-05).
 * The switcher lists every balance they may see.
 */

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Copy,
  Eye,
  EyeOff,
  FileText,
  LayoutGrid,
  MoreVertical,
  Send,
  Users,
} from "@/components/ui/icons";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CurrencyLogo } from "@/components/ui/currency-logo";
import { FxRatesDialog } from "@/components/fx/FxRatesDialog";
import { HeroSurface } from "@/components/hero/hero-frame";
import { RevealingAmount, useBalanceVisibility } from "@/components/providers/AmountVisibilityProvider";
import type { Account } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { SendPicker } from "@/components/corporate/home/SendPicker";

const TRIGGER = cn(
  buttonVariants({ variant: "glass" }),
  "flex h-8 w-fit min-w-0 cursor-pointer items-center gap-2 rounded-xl px-3 text-body font-medium outline-none sm:h-9 sm:text-h4",
);

function AccountSwitcher({
  accounts,
  account,
  onSelect,
}: {
  accounts: Account[];
  account: Account;
  onSelect: (id: string) => void;
}) {
  if (accounts.length < 2) {
    return (
      <Link href={`/business/accounts/${account.id}`} className={TRIGGER} aria-label="Account details">
        <span className="truncate" translate="no">{account.name}</span>
        <ChevronRight size={16} aria-hidden="true" />
      </Link>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(TRIGGER, "aria-expanded:bg-white/18")} aria-label="Switch account">
        <span className="truncate" translate="no">{account.name}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" sideOffset={6} className="w-[320px] p-2">
        <DropdownMenuRadioGroup value={account.id} onValueChange={(id) => onSelect(id as string)}>
          {accounts.map((a) => (
            <DropdownMenuRadioItem key={a.id} value={a.id} closeOnClick className="gap-2 rounded-lg py-2 pl-2 pr-8 text-body">
              <span className="flex min-w-0 flex-col" translate="no">
                <span className="truncate text-body text-foreground">{a.name}</span>
                <span className="tabular text-caption text-muted-foreground">
                  {a.product ?? a.type} · {a.number}
                </span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function AccountOptions({ account }: { account: Account }) {
  const router = useRouter();
  const items = [
    {
      label: "Copy Account Number",
      icon: Copy,
      run: () => {
        navigator.clipboard.writeText(account.number.replace(/\s+/g, ""));
        toast.success("Account number copied");
      },
    },
    { label: "Account Details", icon: FileText, run: () => router.push(`/business/accounts/${account.id}`) },
    { label: "View All Accounts", icon: LayoutGrid, run: () => router.push("/business/accounts") },
  ];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="glass" size="icon" className="size-8 rounded-xl aria-expanded:bg-white/18 sm:size-9" aria-label="Account options" />
        }
      >
        <MoreVertical size={17} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" sideOffset={6} className="w-[240px] rounded-2xl p-2">
        {items.map(({ label, icon: Icon, run }) => (
          <DropdownMenuItem key={label} onClick={run} className="cursor-pointer gap-2 rounded-lg px-2 py-2">
            <Icon size={16} className="shrink-0 text-muted-foreground" />
            <span className="text-body">{label}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Up to three actions, the one this person is most likely here for first and filled. FX Rates always follows them. */
/** `picker`: opens the Send Money picker instead of linking. */
type HeroAction = { label: string; icon: typeof Send; href: string; primary: boolean; picker?: boolean };

function actionsFor(accountId: string, canPay: boolean, canBulk: boolean, approvals: number): HeroAction[] {
  const statement = { label: "Statement", icon: FileText, href: `/business/accounts/${accountId}/requests?type=statement`, primary: false };
  const history = { label: "Transactions", icon: ArrowLeftRight, href: `/business/transactions?account=${accountId}`, primary: false };
  if (canPay) {
    // Opens the Send Money picker (as personal banking does), so there is no href: the picker carries the account.
    const send = { label: "Send Money", icon: Send, href: "", primary: true, picker: true };
    const bulk = { label: "Bulk Upload", icon: Users, href: "/business/payments/bulk", primary: false };
    return canBulk ? [send, bulk, statement] : [send, statement, history];
  }
  if (approvals > 0) {
    const review = { label: "Review Approvals", icon: ClipboardCheck, href: "/business/tasks?kind=approval", primary: true };
    return [review, statement, history];
  }
  return [statement, history];
}

const ACTION_CLASS =
  "h-auto gap-2 rounded-xl px-4 py-2 text-body leading-none max-sm:min-w-0 max-sm:flex-1 max-sm:gap-1 max-sm:px-2 max-sm:text-caption max-sm:font-medium";

/** FX Rates beside the actions, as on personal banking's hero: the same published rates, in a sheet. */
function FxRatesButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="glass" onClick={() => setOpen(true)} aria-haspopup="dialog" className={ACTION_CLASS}>
        <span className="relative flex shrink-0 items-center max-sm:hidden">
          <CurrencyLogo currency="GHS" size={20} showBorder={false} />
          <CurrencyLogo currency="USD" size={20} showBorder={false} className="-ml-2" />
        </span>
        <span className="truncate">FX Rates</span>
      </Button>
      <FxRatesDialog open={open} onOpenChange={setOpen} allRatesHref="/business/fx-rates" />
    </>
  );
}

export function BusinessHero({
  accounts,
  account,
  onSelect,
  canPay,
  canBulk,
  approvals,
}: {
  accounts: Account[];
  account: Account;
  onSelect: (id: string) => void;
  canPay: boolean;
  canBulk: boolean;
  approvals: number;
}) {
  const [showBalance, toggleBalance] = useBalanceVisibility();
  const [sendOpen, setSendOpen] = useState(false);

  return (
    <HeroSurface className="flex flex-col justify-between gap-10 rounded-t-3xl px-3 pb-[56px] pt-5 sm:gap-18 sm:px-10 sm:pb-[72px] sm:pt-8">
      <div data-product-tour="biz-accounts" className="relative z-10 flex items-center gap-2">
        <AccountSwitcher accounts={accounts} account={account} onSelect={onSelect} />
        <AccountOptions account={account} />
      </div>

      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex items-center gap-2 text-[var(--hero-balance-foreground)]">
          <span className="sr-only">Available balance</span>
          <span className="tabular whitespace-nowrap text-display tracking-[var(--ls-heading)]">
            {account.currency} <RevealingAmount amount={account.available} currency="" showAmounts={showBalance} />
          </span>
          <button
            type="button"
            onClick={toggleBalance}
            className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors duration-hover hover:bg-[color-mix(in_oklch,var(--hero-foreground)_12%,transparent)]"
            aria-label={showBalance ? "Hide balances" : "Show balances"}
          >
            {showBalance ? <Eye size={18} /> : <EyeOff size={18} />}
          </button>
        </div>

        <div className="relative flex w-full flex-wrap items-center gap-2 sm:w-auto lg:justify-end">
          {actionsFor(account.id, canPay, canBulk, approvals).map(({ label, icon: Icon, href, primary, picker }) => {
            const className = cn(
              ACTION_CLASS,
              primary && "bg-[var(--hero-primary)] text-[var(--hero-primary-foreground)] hover:bg-[var(--hero-primary-hover)]",
            );
            const content = (
              <>
                <Icon size={17} className="size-[17px] shrink-0 max-sm:size-3" />
                <span className="truncate">{label}</span>
              </>
            );
            return picker ? (
              <Button key={label} variant={primary ? "default" : "glass"} onClick={() => setSendOpen(true)} aria-haspopup="dialog" className={className}>
                {content}
              </Button>
            ) : (
              <Button
                key={label}
                nativeButton={false}
                render={<Link href={href} />}
                variant={primary ? "default" : "glass"}
                className={className}
              >
                {content}
              </Button>
            );
          })}
          <FxRatesButton />
          <SendPicker open={sendOpen} onOpenChange={setSendOpen} accountId={account.id} />
        </div>
      </div>
    </HeroSurface>
  );
}
