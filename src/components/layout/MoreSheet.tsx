"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight } from "@/components/ui/icons";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { NavItem } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { ICON_MAP } from "./Sidebar";

const BUSINESS_TAB_KEYS = new Set(["overview", "tasks", "payments", "accounts"]);
const PERSONAL_TAB_KEYS = new Set(["overview", "accounts", "payments", "cards"]);

interface MoreSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: NavItem[];
  business: boolean;
}

const ROW_CLASS =
  "-mx-3 flex w-[calc(100%+1.5rem)] cursor-pointer select-none items-center gap-3 rounded-2xl px-3 py-2 text-left text-body text-foreground transition-colors duration-hover hover:bg-[var(--item-hover)] active:bg-[var(--item-hover)]";

export function MoreSheet({
  open,
  onOpenChange,
  items,
  business,
}: MoreSheetProps) {
  const pathname = usePathname();
  const skip = business ? BUSINESS_TAB_KEYS : PERSONAL_TAB_KEYS;
  const services = items.filter((item) => !skip.has(item.key));

  const close = () => onOpenChange(false);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        className="pb-[max(1.5rem,calc(env(safe-area-inset-bottom)+0.75rem))] pt-4 md:hidden"
      >
        <SheetHeader className="pr-5 pt-4">
          <SheetTitle>More</SheetTitle>
        </SheetHeader>

        <SheetBody className="gap-1 pb-2">
          {services.map((item) => {
            const Icon = ICON_MAP[item.icon] ?? ChevronRight;
            const active = pathname === item.path || pathname.startsWith(`${item.path}/`);
            return (
              <Link
                key={item.key}
                href={item.path}
                onClick={close}
                className={cn(ROW_CLASS, active && "bg-[var(--active-bg)] font-medium")}
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-tile text-foreground">
                  <Icon size={17} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {!!item.count && (
                  <span className="tabular rounded-full bg-primary px-2 py-0.5 text-caption font-medium text-primary-foreground">
                    {item.count > 99 ? "99+" : item.count}
                  </span>
                )}
                <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />
              </Link>
            );
          })}
        </SheetBody>
      </SheetContent>
    </Sheet>
  );
}
