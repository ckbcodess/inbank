"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeftRight, ClipboardList, CreditCard, Home, Send, Wallet } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { homePathForProfile } from "@/lib/navigation";
import { isBusinessProfile } from "@/lib/profile";
import { canInitiate } from "@/lib/corporate/roles";
import { canHaveTasks } from "@/lib/corporate/tasks";
import { useSession } from "@/lib/session-store";
import { useKeyboardOpen } from "@/lib/use-keyboard-open";
import { useHideOnScrollDown } from "@/lib/use-scroll-hide";

interface TabItem {
  key: string;
  label: string;
  path: string;
  icon: React.ElementType;
}

export function BottomNav() {
  const pathname = usePathname();
  // The software keyboard would sit under this bar and cover what the person is typing, so it steps aside.
  const keyboardOpen = useKeyboardOpen();
  // Reading down the page clears the bar away; the first scroll back up (or the top) brings it back.
  const { hidden: scrolledAway, show } = useHideOnScrollDown(pathname);
  // Other floating controls (the assistant button) follow the nav away and back through this flag.
  useEffect(() => {
    document.documentElement.toggleAttribute("data-nav-hidden", scrolledAway);
    return () => document.documentElement.removeAttribute("data-nav-hidden");
  }, [scrolledAway]);

  const actor = useSession((s) => s.actor);
  const activeProfile = useSession((s) => s.activeProfile);
  const homePath = homePathForProfile(activeProfile);
  const business = isBusinessProfile(activeProfile);

  const getIsActive = (path: string) => {
    if (pathname === path) return true;
    if (path !== homePath && pathname.startsWith(path)) return true;
    return false;
  };

  const tabs: TabItem[] = business
    ? [
        { key: "overview", label: "Home", path: homePath, icon: Home },
        ...(canHaveTasks(actor)
          ? [{ key: "tasks", label: "Tasks", path: "/business/tasks", icon: ClipboardList }]
          : []),
        ...(canInitiate(actor)
          ? [{ key: "payments", label: "Send & Pay", path: "/business/payments", icon: Send }]
          : []),
        { key: "accounts", label: "Accounts", path: "/business/accounts", icon: Wallet },
        { key: "transactions", label: "Transactions", path: "/business/transactions", icon: ArrowLeftRight },
      ]
    : [
        { key: "overview", label: "Home", path: homePath, icon: Home },
        { key: "accounts", label: "Accounts", path: "/accounts", icon: Wallet },
        { key: "payments", label: "Send & Pay", path: "/payments", icon: Send },
        { key: "cards", label: "Cards", path: "/cards", icon: CreditCard },
        { key: "transactions", label: "Transactions", path: "/transactions", icon: ArrowLeftRight },
      ];

  return (
    <nav
      aria-label="Mobile Navigation"
      aria-hidden={keyboardOpen || undefined}
      inert={keyboardOpen}
      onFocusCapture={show}
      className={cn(
        "fixed inset-x-0 bottom-0 z-30 w-full border-t border-border/70 bg-[var(--shell-top)]/95 backdrop-blur-2xl pt-3 pb-[max(1.5rem,calc(env(safe-area-inset-bottom)+1rem))] px-2 shadow-[0_-4px_24px_rgba(0,0,0,0.06)] md:hidden dark:border-white/10 dark:shadow-[0_-4px_24px_rgba(0,0,0,0.3)] transition-transform duration-reveal ease-settle",
        // Past its own height by the shadow's reach, so no edge of it is left showing along the bottom.
        (keyboardOpen || scrolledAway) && "translate-y-[calc(100%+2rem)]",
      )}
    >
      <div className="mx-auto flex w-full max-w-lg items-center justify-around">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = getIsActive(tab.path);

          return (
            <Link
              key={tab.key}
              href={tab.path}
              className="flex-1 flex justify-center outline-none"
              aria-current={isActive ? "page" : undefined}
            >
              <div
                className={cn(
                  "group relative flex flex-col items-center justify-center gap-2 py-1 px-2 rounded-xl transition-[color,background-color,transform] duration-hover cursor-pointer select-none",
                  isActive
                    ? "text-foreground font-medium"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon size={21} strokeWidth={isActive ? 1.85 : 1.5} className="shrink-0 transition-colors" />
                <span className="text-caption font-medium tracking-[var(--ls-tight)] leading-none whitespace-nowrap">
                  {tab.label}
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
