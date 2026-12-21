"use client";

/**
 * The header bell opens a quick panel, with a footer link to the dedicated notifications page:
 *
 *   - Wide screens: a calm popover under the bell (`w-[420px]`), grouped by day with a footer link to the full inbox.
 *   - Phones: a full-screen panel that slides in from the right, the same way the Dev Mode panel does.
 *
 * Both shapes share the same feed, archive controls, paging, and delete confirmation:
 *
 *   - Header with the title, unread count when new items exist, and notification settings.
 *   - Inbox and Archived underline tabs, plus a quiet "Mark all seen" action when unread items are present.
 *   - On the full page only, a subtle kind filter strip when more than one kind exists in the current view.
 *   - Day-grouped lists (Today, Yesterday, This week, Earlier) with rounded hover insets via `FluidHoverList`.
 *   - New dot sits on the icon tile corner so wrapped titles and body text stay aligned on one left edge.
 *   - Timestamp sits inline beside the title so the body uses the full row width without early truncation.
 *
 * The delete confirmation is rendered beside the panel, not inside it, so closing the panel can't close the dialog.
 */

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  Archive,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Bell,
  CheckCheck,
  CreditCard,
  FileText,
  Inbox,
  KeyRound,
  Laptop,
  Phone,
  PiggyBank,
  Repeat,
  RotateCcw,
  Settings,
  Smartphone,
  Trash2,
  Tv,
  TrendingUp,
  UserPlus,
  Wallet,
  X,
  Zap,
} from "@/components/ui/icons";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatRelative, NOTIFICATIONS, type AppNotification, type NotificationIcon, type NotificationKind } from "@/lib/mock-data";
import { openSettings } from "@/lib/settings-modal";
import { DURATION, EASE } from "@/lib/motion";
import { cn } from "@/lib/utils";
import PageHeader from "@/components/layout/PageHeader";
import {
  useHasNewNotifications,
  useNotificationFeed,
  useNotificationsStore,
  type NotificationsStore,
  type NotificationStatus,
} from "@/lib/notifications-store";
import { FluidHoverList } from "@/components/ui/fluid-hover";

type View = "inbox" | "archived";
type KindFilter = "all" | "approval" | "attention" | "updates";

/** Matches `formatRelative`'s default reference clock so day buckets agree with relative labels. */
const REF_NOW = new Date("2026-08-11T10:00:00Z");

/** How many rows each page adds, and how long the next page takes to come in. */
const PAGE_SIZE = 12;
const LOAD_DELAY_MS = 500;

const DESKTOP_QUERY = "(min-width: 640px)";

/** Wide screens get the popover under the bell; below `sm` the panel takes the whole screen. */
function useDesktop() {
  return useSyncExternalStore(
    (notify) => {
      const mq = window.matchMedia(DESKTOP_QUERY);
      mq.addEventListener("change", notify);
      return () => mq.removeEventListener("change", notify);
    },
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => true,
  );
}

/** The glyph for each icon name a notification can carry. The feed picks the name; this is the only place a glyph is chosen. */
const ICON_GLYPH: Record<NotificationIcon, React.ElementType> = {
  ArrowDownLeft,
  ArrowUpRight,
  Phone,
  Tv,
  FileText,
  Smartphone,
  TrendingUp,
  CreditCard,
  Repeat,
  PiggyBank,
  Zap,
  Wallet,
  KeyRound,
  Laptop,
  UserPlus,
};

/** Soft icon tile surface + glyph tint by notification kind. Semantic tokens only. */
const KIND_TILE: Record<NotificationKind, string> = {
  submission: "bg-muted text-muted-foreground",
  approval: "bg-success/10 text-success-text",
  rejection: "bg-warning/15 text-warning-text",
  status: "bg-muted text-muted-foreground",
};

const KIND_FILTERS: { id: KindFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "approval", label: "Approvals" },
  { id: "attention", label: "Needs attention" },
  { id: "updates", label: "Updates" },
];

function filterBucketFor(kind: NotificationKind): Exclude<KindFilter, "all"> {
  if (kind === "approval") return "approval";
  if (kind === "rejection") return "attention";
  return "updates";
}

function newestFirst(a: NotificationStatus, b: NotificationStatus) {
  return b.date.localeCompare(a.date);
}

function dayStartUtc(d: Date) {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function dateGroupLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Earlier";
  const diffDays = Math.round((dayStartUtc(REF_NOW) - dayStartUtc(d)) / 86_400_000);
  if (diffDays <= 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays <= 7) return "This week";
  return "Earlier";
}

interface NotificationGroup {
  label: string;
  items: NotificationStatus[];
}

function groupByDate(items: NotificationStatus[]): NotificationGroup[] {
  const groups: NotificationGroup[] = [];
  for (const item of items) {
    const label = dateGroupLabel(item.date);
    const last = groups[groups.length - 1];
    if (last && last.label === label) {
      last.items.push(item);
    } else {
      groups.push({ label, items: [item] });
    }
  }
  return groups;
}

function IconButton({
  label,
  icon: Icon,
  onClick,
  size = "default",
  className,
}: {
  label: string;
  icon: React.ElementType;
  onClick: () => void;
  size?: "default" | "compact";
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClick();
      }}
      aria-label={label}
      title={label}
      className={cn(
        "flex shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors duration-hover hover:bg-muted hover:text-foreground",
        size === "default" ? "size-10" : "size-8",
        className,
      )}
    >
      <Icon size={size === "default" ? 16 : 15} aria-hidden="true" />
    </button>
  );
}

function NotificationRow({
  n,
  fullPage,
  onNavigate,
  onArchive,
  onRestore,
  onDelete,
}: {
  n: NotificationStatus;
  fullPage: boolean;
  /** A row with a link closes the panel, since the page changes. */
  onNavigate: () => void;
  onArchive: () => void;
  onRestore: () => void;
  onDelete: () => void;
}) {
  const Icon = n.icon ? ICON_GLYPH[n.icon] : Bell;
  const tileClass = KIND_TILE[n.kind];
  const isNew = n.isNew && !n.archived;

  const content = (
    <>
      <span className="relative flex size-10 shrink-0 items-center justify-center">
        <span className={cn("flex size-10 items-center justify-center rounded-full", tileClass)}>
          <Icon size={16} aria-hidden="true" />
        </span>
        {isNew && (
          <>
            <span
              className={cn(
                "absolute right-0 top-0 size-2 rounded-full bg-primary ring-2",
                fullPage ? "ring-background" : "ring-menu",
              )}
              aria-hidden
            />
            <span className="sr-only">New: </span>
          </>
        )}
      </span>

      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-start justify-between gap-3">
          <span
            className={cn(
              "min-w-0 text-body leading-snug text-foreground",
              isNew && "font-medium",
            )}
          >
            {n.title}
          </span>
          <span
            className={cn(
              "shrink-0 whitespace-nowrap pt-0.5 text-caption text-muted-foreground tabular transition-opacity duration-hover",
              "group-hover:opacity-0 group-focus-within:opacity-0 max-sm:opacity-100",
            )}
          >
            {formatRelative(n.date)}
          </span>
        </span>

        <span
          className={cn(
            "text-muted-foreground leading-relaxed",
            fullPage ? "text-body" : "line-clamp-2 text-caption",
          )}
        >
          {n.body}
        </span>

        {/* On touch/phones there is no hover overlay, so actions sit quietly beneath the body text. */}
        <span className="mt-1 hidden items-center gap-3 max-sm:flex">
          {n.archived ? (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onRestore();
              }}
              className="flex cursor-pointer items-center gap-1 text-caption text-muted-foreground transition-colors hover:text-foreground"
            >
              <RotateCcw size={13} aria-hidden="true" />
              Move to Inbox
            </button>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onArchive();
              }}
              className="flex cursor-pointer items-center gap-1 text-caption text-muted-foreground transition-colors hover:text-foreground"
            >
              <Archive size={13} aria-hidden="true" />
              Archive
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onDelete();
            }}
            className="flex cursor-pointer items-center gap-1 text-caption text-muted-foreground transition-colors hover:text-destructive-text"
          >
            <Trash2 size={13} aria-hidden="true" />
            Delete
          </button>
        </span>
      </span>
    </>
  );

  return (
    <li className="group relative flex items-start rounded-xl">
      {n.href ? (
        <Link
          href={n.href}
          onClick={onNavigate}
          className={cn(
            "flex min-w-0 flex-1 items-start gap-3 rounded-xl",
            fullPage ? "px-3 py-3" : "px-3 py-3",
          )}
        >
          {content}
        </Link>
      ) : (
        <div
          className={cn(
            "flex min-w-0 flex-1 items-start gap-3 rounded-xl",
            fullPage ? "px-3 py-3" : "px-3 py-3",
          )}
        >
          {content}
        </div>
      )}

      {/* Desktop hover/focus actions float over the timestamp slot so the body keeps full row width. */}
      <div
        className={cn(
          "pointer-events-none absolute right-2 top-2 flex items-center gap-0.5 rounded-full border border-border/70 p-0.5 opacity-0 transition-opacity duration-hover",
          fullPage ? "bg-background" : "bg-menu",
          "group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100",
          "max-sm:hidden",
        )}
      >
        {n.archived ? (
          <IconButton
            size="compact"
            label={`Move back to Inbox: ${n.title}`}
            icon={RotateCcw}
            onClick={onRestore}
          />
        ) : (
          <IconButton
            size="compact"
            label={`Archive: ${n.title}`}
            icon={Archive}
            onClick={onArchive}
          />
        )}
        <IconButton
          size="compact"
          label={`Delete: ${n.title}`}
          icon={Trash2}
          onClick={onDelete}
          className="hover:text-destructive-text"
        />
      </div>
    </li>
  );
}

/** Placeholder matching the revamped row geometry. */
function RowSkeleton({ fullPage }: { fullPage: boolean }) {
  return (
    <div aria-hidden="true" className="flex items-start gap-3 px-3 py-3">
      <span className="size-10 shrink-0 rounded-full bg-muted" />
      <span className="flex min-w-0 flex-1 flex-col gap-2 pt-0.5">
        <span className="flex items-center justify-between gap-3">
          <span className="h-3.5 w-2/5 rounded-full bg-muted" />
          <span className="h-3 w-10 rounded-full bg-muted" />
        </span>
        <span className={cn("h-3 w-4/5 rounded-full bg-muted", !fullPage && "w-11/12")} />
      </span>
    </div>
  );
}

function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  compact,
}: {
  icon: React.ElementType;
  title: string;
  description: string;
  action?: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center px-6 text-center",
        compact ? "py-12" : "py-16",
      )}
    >
      <span className="mb-3 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icon size={20} aria-hidden="true" />
      </span>
      <p className="text-body font-medium text-foreground">{title}</p>
      <p className="mt-1 max-w-[280px] text-caption leading-relaxed text-muted-foreground">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        "-mb-px flex h-10 shrink-0 cursor-pointer items-center gap-2 border-b-2 text-body transition-colors duration-hover",
        active
          ? "border-foreground font-medium text-foreground"
          : "border-transparent text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

/** Personal banking by default. Business passes its own store and feed (see components/corporate/notifications). */
export function NotificationsMenu({
  store = useNotificationsStore,
  feed: source = NOTIFICATIONS,
  fullPage = false,
  pageHref = "/notifications",
}: {
  store?: NotificationsStore;
  feed?: readonly AppNotification[];
  fullPage?: boolean;
  pageHref?: string;
} = {}) {
  const desktop = useDesktop();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("inbox");
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [shown, setShown] = useState(PAGE_SIZE);
  const [loadingMore, setLoadingMore] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<NotificationStatus | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const feed = useNotificationFeed(store, source);
  const hasNew = useHasNewNotifications(store, source);
  const active = fullPage || open;
  const setArchived = store((s) => s.setArchived);
  const remove = store((s) => s.remove);
  const markPanelOpened = store((s) => s.markPanelOpened);

  const inbox = useMemo(() => feed.filter((n) => !n.archived).sort(newestFirst), [feed]);
  const archived = useMemo(() => feed.filter((n) => n.archived).sort(newestFirst), [feed]);
  const newCount = useMemo(() => inbox.filter((n) => n.isNew).length, [inbox]);
  const baseList = view === "inbox" ? inbox : archived;

  // Show the full-page kind filter strip only when there is actually more than one bucket to filter between.
  const availableBuckets = useMemo(() => {
    const set = new Set<Exclude<KindFilter, "all">>();
    for (const n of baseList) set.add(filterBucketFor(n.kind));
    return set;
  }, [baseList]);
  const showKindFilters = fullPage && availableBuckets.size > 1;

  const list = useMemo(() => {
    if (!fullPage || kindFilter === "all") return baseList;
    return baseList.filter((n) => filterBucketFor(n.kind) === kindFilter);
  }, [baseList, fullPage, kindFilter]);

  const visible = useMemo(() => list.slice(0, shown), [list, shown]);
  const groups = useMemo(() => groupByDate(visible), [visible]);
  const hasMore = shown < list.length;

  // "Seen" is when the panel closes, so the new dots stay up while it's open and clear once it shuts.
  useEffect(() => {
    if (!active) return;
    return () => markPanelOpened();
  }, [active, markPanelOpened]);

  // Load the next page when the sentinel below the last row scrolls into view.
  useEffect(() => {
    const sentinel = sentinelRef.current;
    const root = fullPage ? null : scrollRef.current;
    if (!active || !sentinel || !hasMore || loadingMore) return;
    if (!fullPage && !root) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) setLoadingMore(true);
      },
      { root, rootMargin: "120px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [active, desktop, fullPage, hasMore, loadingMore, view, kindFilter]);

  // The next page comes in after a short wait, the way a list fetches its next page.
  useEffect(() => {
    if (!loadingMore) return;
    const timer = window.setTimeout(() => {
      setShown((s) => s + PAGE_SIZE);
      setLoadingMore(false);
    }, LOAD_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [loadingMore]);

  // On a phone the panel is full screen and has no popover to dismiss it, so Escape does it.
  useEffect(() => {
    if (!open || desktop) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, desktop]);

  function close() {
    setOpen(false);
  }

  function switchView(next: View) {
    setView(next);
    setKindFilter("all");
    setShown(PAGE_SIZE);
    scrollRef.current?.scrollTo({ top: 0 });
  }

  function archive(n: NotificationStatus) {
    setArchived(n.id, true);
  }

  function restore(n: NotificationStatus) {
    setArchived(n.id, false);
  }

  function confirmDelete() {
    if (!pendingDelete) return;
    remove(pendingDelete.id);
    setPendingDelete(null);
  }

  const rowFor = (n: NotificationStatus) => (
    <NotificationRow
      key={n.id}
      n={n}
      fullPage={fullPage}
      onNavigate={close}
      onArchive={() => archive(n)}
      onRestore={() => restore(n)}
      onDelete={() => setPendingDelete(n)}
    />
  );

  const emptyState =
    fullPage && kindFilter !== "all" ? (
      <EmptyState
        icon={Inbox}
        title="No matching notifications"
        description="Try another filter to see the rest of your notifications."
        action={
          <Button variant="outline" size="sm" onClick={() => setKindFilter("all")}>
            Show all
          </Button>
        }
      />
    ) : view === "inbox" ? (
      <EmptyState
        icon={Inbox}
        title="Nothing to catch up on"
        description="New approvals, payments, and updates will appear here."
        compact={!fullPage}
      />
    ) : (
      <EmptyState
        icon={Archive}
        title="Nothing archived"
        description="Notifications you archive are kept here for later."
        compact={!fullPage}
      />
    );

  const groupedList = (
    <div className={cn("flex flex-col", fullPage ? "gap-6" : "gap-3")}>
      {groups.map((group) => (
        <section key={group.label} aria-label={group.label} className="flex flex-col gap-1">
          <h3
            className={cn(
              "px-3 text-caption font-medium text-muted-foreground",
              fullPage ? "pb-1" : "pt-1",
            )}
          >
            {group.label}
          </h3>
          <FluidHoverList className="flex flex-col gap-0.5">{group.items.map(rowFor)}</FluidHoverList>
        </section>
      ))}
    </div>
  );

  const body = (
    <div
      className={cn(
        "flex flex-col",
        fullPage ? "w-full" : desktop ? "max-h-[min(72vh,580px)] [contain:paint]" : "h-full [contain:paint]",
      )}
    >
      {!fullPage && (
        <div className="flex h-14 shrink-0 items-center gap-2 pl-4 pr-2">
          {!desktop && <IconButton label="Close notifications" icon={X} onClick={close} />}
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <h2 className="truncate text-h4 font-medium text-foreground">Notifications</h2>
            {newCount > 0 && (
              <span className="inline-flex shrink-0 items-center rounded-full bg-primary px-2 py-0.5 text-caption font-medium text-primary-foreground tabular">
                {newCount} new
              </span>
            )}
          </div>
          <IconButton
            label="Notification settings"
            icon={Settings}
            onClick={() => {
              close();
              openSettings("alerts");
            }}
          />
        </div>
      )}

      <div
        className={cn(
          "flex shrink-0 items-center justify-between gap-3 border-b border-border/60",
          fullPage ? "px-1" : "px-4",
        )}
      >
        <div role="tablist" aria-label="Notifications" className="flex items-center gap-5">
          <TabButton active={view === "inbox"} onClick={() => switchView("inbox")}>
            <span>Inbox</span>
            {inbox.length > 0 && (
              <span className="text-caption font-normal text-muted-foreground tabular">{inbox.length}</span>
            )}
          </TabButton>
          <TabButton active={view === "archived"} onClick={() => switchView("archived")}>
            <span>Archived</span>
            <span className="text-caption font-normal text-muted-foreground tabular">{archived.length}</span>
          </TabButton>
        </div>

        {view === "inbox" && newCount > 0 && (
          <button
            type="button"
            onClick={markPanelOpened}
            className="flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2 text-caption text-muted-foreground transition-colors duration-hover hover:bg-muted hover:text-foreground"
          >
            <CheckCheck size={14} aria-hidden="true" />
            <span>Mark all seen</span>
          </button>
        )}
      </div>

      {showKindFilters && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {KIND_FILTERS.filter((f) => f.id === "all" || availableBuckets.has(f.id)).map((f) => {
            const selected = kindFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setKindFilter(f.id);
                  setShown(PAGE_SIZE);
                }}
                className={cn(
                  "h-8 shrink-0 cursor-pointer rounded-full px-3 text-caption transition-colors duration-hover",
                  selected
                    ? "bg-foreground font-medium text-background"
                    : "bg-muted text-muted-foreground hover:text-foreground",
                )}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      )}

      <div
        ref={scrollRef}
        className={cn(
          fullPage
            ? "mt-4"
            : "custom-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-2 py-2",
        )}
      >
        {list.length === 0 ? (
          emptyState
        ) : (
          <>
            {groupedList}
            <div ref={sentinelRef} aria-hidden="true" />
            {loadingMore && (
              <div role="status" className="mt-2">
                <span className="sr-only">Loading more notifications</span>
                <RowSkeleton fullPage={fullPage} />
                <RowSkeleton fullPage={fullPage} />
              </div>
            )}
          </>
        )}
      </div>

      {!fullPage && (
        <div className="shrink-0 border-t border-border/60 p-2">
          <Link
            href={pageHref}
            onClick={close}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-xl text-body font-medium text-foreground transition-colors duration-hover hover:bg-muted"
          >
            <span>View all notifications</span>
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      )}
    </div>
  );

  const bell = (
    <>
      <Bell size={16} />
      {hasNew && (
        <span className="absolute right-1 top-1 size-1.5 rounded-full bg-destructive ring-2 ring-card" aria-hidden />
      )}
    </>
  );
  const bellLabel = hasNew ? "Notifications, new" : "Notifications";

  return (
    <>
      {fullPage ? (
        body
      ) : desktop ? (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger
            render={<Button variant="ghost" size="icon-sm" className="relative shrink-0" aria-label={bellLabel} />}
          >
            {bell}
          </PopoverTrigger>
          <PopoverContent align="end" sideOffset={8} className="w-[420px] max-w-[calc(100vw-24px)] rounded-2xl">
            {body}
          </PopoverContent>
        </Popover>
      ) : (
        <>
          <Button
            variant="ghost"
            size="icon-sm"
            className="relative shrink-0"
            aria-label={bellLabel}
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
          >
            {bell}
          </Button>
          {/* Portalled to the body: the header is a stacking context with a backdrop blur, which would trap this
              full-screen panel inside the header's box and under the layout. */}
          {typeof document !== "undefined" &&
            createPortal(
              <AnimatePresence>
                {open && (
                  <motion.div
                    key="notifications-panel"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Notifications"
                    initial={{ x: "100%" }}
                    animate={{ x: 0 }}
                    exit={{ x: "100%" }}
                    transition={{ duration: DURATION.move, ease: EASE.settle }}
                    className="fixed inset-0 z-50 flex flex-col bg-background"
                  >
                    {body}
                  </motion.div>
                )}
              </AnimatePresence>,
              document.body,
            )}
        </>
      )}

      <Dialog open={pendingDelete !== null} onOpenChange={(next) => !next && setPendingDelete(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Delete this notification?</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <p className="text-body leading-relaxed text-muted-foreground">
              It will be removed for good. It can&apos;t be restored.
            </p>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" size="md" onClick={() => setPendingDelete(null)}>
              Cancel
            </Button>
            <Button variant="destructive" size="md" onClick={confirmDelete}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** The dedicated inbox page uses the same feed, archive controls and paging as the header panel. */
export function NotificationsPage({
  store = useNotificationsStore,
  feed = NOTIFICATIONS,
  pageHref = "/notifications",
}: {
  store?: NotificationsStore;
  feed?: readonly AppNotification[];
  pageHref?: string;
}) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <PageHeader
        title="Notifications"
        actions={
          <Button variant="outline" size="default" onClick={() => openSettings("alerts")}>
            <Settings size={15} aria-hidden="true" />
            <span className="max-sm:hidden">Settings</span>
          </Button>
        }
      />
      <NotificationsMenu store={store} feed={feed} fullPage pageHref={pageHref} />
    </div>
  );
}
