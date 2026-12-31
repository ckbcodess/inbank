"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

/**
 * The bottom dock: a hairline, then the step's actions, the way back or out on the left and the way forward on the
 * right (both `size="xl"`). First drawn as the business enrolment footer; the payment approval page docks its decision
 * in it too, so the action never sits below the fold. `className` places it inside a layout; `width` matches the
 * content column above it. `lead` says what the actions act on (the amount and payee). `below` is the one line allowed
 * under the actions: why one is disabled. `above` opens over the row,
 * for a field the action needs (a comment, a reason to return).
 *
 * `docked` pins it to the bottom of the app shell's card, full width across the content area (sitting above the
 * phone tab bar below `md` so navigation stays reachable), while the page scrolls under it. The page then needs a
 * `<DockSpacer />` at its end so nothing hides beneath.
 */
export default function ActionDock({
  above,
  lead,
  start,
  end,
  below,
  width = "max-w-[600px]",
  docked = false,
  className,
  ...rest
}: {
  /** Opens above the row, inside the dock: a comment or a reason the next action needs. */
  above?: ReactNode;
  /** What the actions act on, such as the amount and payee. */
  lead?: ReactNode;
  start?: ReactNode;
  end: ReactNode;
  below?: ReactNode;
  width?: string;
  docked?: boolean;
  className?: string;
} & Omit<React.HTMLAttributes<HTMLDivElement>, "className">) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (docked) setHost(document.querySelector<HTMLElement>("[data-scroll-root]")?.parentElement ?? null);
  }, [docked]);

  const dock = (
    <div
      className={cn(
        "shrink-0 border-t border-border py-5",
        docked &&
          // Translucent match for the card's bottom colour, so it melts into the shell while content scrolls under.
          // Below `md`, sit above the BottomNav so users are never trapped without navigation.
          "absolute inset-x-0 bottom-0 z-40 border-border/60 bg-[var(--shell-footer)] backdrop-blur-xl backdrop-saturate-150 pb-[max(20px,env(safe-area-inset-bottom))] max-md:bottom-[calc(4.8125rem+max(0.5rem,env(safe-area-inset-bottom)))] max-md:py-3 max-md:pb-3 [scrollbar-gutter:stable] overflow-hidden",
        className,
      )}
      {...rest}
    >
      {/* Docked, the inner box repeats the shell's content box (its width, its gutters, the scroll area's reserved
          scrollbar gutter), so the actions line up with the page's own column at every size. */}
      <div className={cn("mx-auto flex w-full flex-col gap-2", width, docked && "px-3 sm:px-6 lg:px-10")}>
        {above}
        {lead ? (
          // With a lead, the facts sit on the left and both actions together on the right; on a phone they stack.
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            <div className="min-w-0 sm:flex-1">{lead}</div>
            <div className="flex gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
              {start}
              {end}
            </div>
          </div>
        ) : start ? (
          <div className="flex items-center justify-between gap-4">
            {start}
            {end}
          </div>
        ) : (
          <div className="flex items-center justify-end gap-4">
            {end}
          </div>
        )}
        {below}
      </div>
    </div>
  );

  if (!docked) return dock;
  return host ? createPortal(dock, host) : null;
}

/** Room at the end of a page for a docked `ActionDock`, so its last content can scroll clear of the dock. */
export function DockSpacer() {
  return <div aria-hidden="true" className="h-32 shrink-0 md:h-16" />;
}
