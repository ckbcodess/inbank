"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { DURATION, SPRING } from "@/lib/motion";
import { useFluidHover, type ItemRect, type UseFluidHoverOptions, type UseFluidHoverReturn } from "@/hooks/use-fluid-hover";

/**
 * One hover highlight per list. A single fill glides from the row under the cursor to the next, instead of each row
 * repainting its own background and blinking off in the gap between them. Ported from Fluid Functionalism's
 * `use-fluid-hover` onto this app's own motion tokens (`SPRING.glide`, `DURATION.hover`) and the `item-hover` fill,
 * so it moves like everything else here.
 *
 * Use `FluidHoverList` around rows. Rows keep no hover background of their own: the fill is the hover treatment.
 * Only click targets (a link, a button, a control inside the row) take part, so a row with nothing to press stays still.
 */

type HighlightSource = Pick<UseFluidHoverReturn, "activeIndex" | "itemRects" | "isMeasured" | "session">;

/** The fill. Pinned to the container's top-left and moved with a transform, so the travel stays off the layout path. */
export function FluidHoverHighlight({ hover, className }: { hover: HighlightSource; className?: string }) {
  const reduceMotion = useReducedMotion() ?? false;
  const rect = hover.isMeasured && hover.activeIndex !== null ? (hover.itemRects[hover.activeIndex] ?? null) : null;
  const target = rect && { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
  return (
    <AnimatePresence>
      {rect && target && (
        <motion.div
          // A new pointer session re-keys the fill so it fades in where the cursor landed, not slides over from
          // wherever it was last.
          key={hover.session}
          aria-hidden="true"
          data-slot="fluid-hover-highlight"
          className={cn(
            "pointer-events-none absolute top-0 left-0 -z-10 rounded-xl bg-item-hover [@media(hover:none)]:hidden",
            className,
          )}
          initial={{ opacity: 0, ...target }}
          animate={{ opacity: 1, ...target }}
          exit={{ opacity: 0, transition: { duration: DURATION.hover } }}
          transition={{ ...(reduceMotion ? { duration: 0 } : SPRING.glide), opacity: { duration: DURATION.hover } }}
        />
      )}
    </AnimatePresence>
  );
}

const CONTROL = "a[href], button:not([disabled]), [role='button'], [role='link'], [role='checkbox'], [role='radio'], [data-fluid-row]";

/** A direct child is a row when it is, or holds, something to press. `data-fluid-skip` opts one out. */
function isRow(child: HTMLElement) {
  if (child.hasAttribute("data-fluid-skip")) return false;
  return child.matches(CONTROL) || child.querySelector(CONTROL) !== null;
}

type ListProps = Omit<ComponentProps<"ul">, "ref"> & {
  as?: "ul" | "div" | "nav";
  /** `y` for a column of rows (default), `x` for a strip. */
  axis?: UseFluidHoverOptions["axis"];
  /** Corner radius of the fill, to match the rows'. */
  highlightClassName?: string;
  /**
   * Rows sit deeper than the list's direct children (a nav of groups): take every `data-fluid-row` element inside, at any
   * depth, instead of the direct children that hold a control.
   */
  descendants?: boolean;
};

/**
 * The container. It finds its own rows (its direct children that hold a control, or with `descendants` every
 * `data-fluid-row` inside it), so a list needs no per-row wiring and rows that come and go are picked up. The container is `relative isolate`: the fill sits behind the rows without any of
 * them needing a stacking context.
 */
export function FluidHoverList({ as = "ul", axis = "y", highlightClassName, descendants = false, className, children, ...props }: ListProps) {
  const ref = useRef<HTMLElement>(null);
  const hover = useFluidHover(ref, { axis });
  const { registerItem } = hover;

  useEffect(() => {
    const list = ref.current;
    if (!list) return;
    const rows = new Map<Element, number>();
    let next = 0;
    const sync = () => {
      const live = new Set<Element>();
      const candidates = descendants ? Array.from(list.querySelectorAll("[data-fluid-row]")) : Array.from(list.children);
      for (const child of candidates) {
        if (!(child instanceof HTMLElement)) continue;
        if (descendants ? child.hasAttribute("data-fluid-skip") : !isRow(child)) continue;
        live.add(child);
        if (!rows.has(child)) {
          rows.set(child, next);
          registerItem(next, child);
          next += 1;
        }
      }
      for (const [child, index] of rows) {
        if (live.has(child)) continue;
        rows.delete(child);
        registerItem(index, null);
      }
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(list, { childList: true, subtree: descendants });
    return () => {
      observer.disconnect();
      rows.forEach((index) => registerItem(index, null));
    };
  }, [registerItem, descendants]);

  const Tag = as as "div";
  return (
    <Tag
      {...(props as ComponentProps<"div">)}
      ref={ref as React.RefObject<HTMLDivElement>}
      {...hover.handlers}
      className={cn("relative isolate", className)}
    >
      <FluidHoverHighlight hover={hover} className={highlightClassName} />
      {children}
    </Tag>
  );
}

/**
 * The same glide for a popup whose own library already decides which row is lit (Base UI's select and menu set
 * `data-highlighted` on the row under the pointer and on the one the arrow keys reached). Render it as the first child of
 * the popup: it follows whichever row carries the attribute, so pointer and keyboard share one fill and neither has to be
 * wired up. The popup must be `relative isolate`; its rows carry no highlight background of their own.
 *
 * A custom list does the same by putting `data-highlighted` on the row its own state lit.
 */
export function FluidHighlight({ selector = "[data-highlighted]", className }: { selector?: string; className?: string }) {
  const anchor = useRef<HTMLSpanElement>(null);
  const reduceMotion = useReducedMotion() ?? false;
  const [lit, setLit] = useState<{ rect: ItemRect; session: number } | null>(null);

  useEffect(() => {
    const host = anchor.current?.parentElement;
    if (!host) return;
    let session = 0;
    let visible = false;
    let frame = 0;
    let hideTimer = 0;

    const measure = () => {
      frame = 0;
      const row = host.querySelector<HTMLElement>(selector);
      // A destructive row paints its own fill, and a disabled one promises nothing.
      if (!row || row.matches("[data-disabled], [data-variant='destructive']")) {
        // Moving between rows takes the attribute off one and puts it on the next a beat later: not a gap.
        if (!hideTimer) {
          hideTimer = window.setTimeout(() => {
            hideTimer = 0;
            visible = false;
            setLit(null);
          }, 60);
        }
        return;
      }
      if (hideTimer) {
        window.clearTimeout(hideTimer);
        hideTimer = 0;
      }
      // Offsets, not bounding boxes: they ignore the popup's own scale-in, so a measure taken mid-open is still true.
      let top = row.offsetTop;
      let left = row.offsetLeft;
      let ancestor = row.offsetParent as HTMLElement | null;
      while (ancestor && ancestor !== host && host.contains(ancestor)) {
        top += ancestor.offsetTop + ancestor.clientTop;
        left += ancestor.offsetLeft + ancestor.clientLeft;
        ancestor = ancestor.offsetParent as HTMLElement | null;
      }
      // After a gap the fill fades in where the pointer landed instead of sliding over from the last row.
      if (!visible) {
        session += 1;
        visible = true;
      }
      const rect = { top, left, width: row.offsetWidth, height: row.offsetHeight };
      setLit((prev) =>
        prev && prev.session === session && prev.rect.top === rect.top && prev.rect.left === rect.left && prev.rect.width === rect.width && prev.rect.height === rect.height
          ? prev
          : { rect, session },
      );
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };

    schedule();
    const mutations = new MutationObserver(schedule);
    mutations.observe(host, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-highlighted", "data-disabled"] });
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    resize?.observe(host);
    return () => {
      mutations.disconnect();
      resize?.disconnect();
      if (frame) cancelAnimationFrame(frame);
      if (hideTimer) window.clearTimeout(hideTimer);
    };
  }, [selector]);

  const target = lit && { x: lit.rect.left, y: lit.rect.top, width: lit.rect.width, height: lit.rect.height };
  return (
    <>
      <span ref={anchor} hidden aria-hidden="true" />
      <AnimatePresence>
        {lit && target && (
          <motion.div
            key={lit.session}
            aria-hidden="true"
            data-slot="fluid-highlight"
            className={cn("pointer-events-none absolute top-0 left-0 -z-10 rounded-lg bg-menu-item-hover [@media(hover:none)]:hidden", className)}
            initial={{ opacity: 0, ...target }}
            animate={{ opacity: 1, ...target }}
            exit={{ opacity: 0, transition: { duration: DURATION.hover } }}
            transition={{ ...(reduceMotion ? { duration: 0 } : SPRING.glide), opacity: { duration: DURATION.hover } }}
          />
        )}
      </AnimatePresence>
    </>
  );
}
