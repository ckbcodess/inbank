"use client";

/**
 * A segmented control: a short row of mutually exclusive choices in one pill (filters, plan types). It is the same
 * look the Payments and Cards pages draw by hand. Each segment is a radio in a radiogroup.
 *
 * Its height is `--control-md` (40px), the toolbar height, so it lines up with a `Button size="md"`, a
 * `SelectTrigger size="md"`, a search field and the filter trigger when they share a row. Give a neighbour that
 * height by size, never with a raw `h-*`.
 *
 * The selected pill is one shape that glides to the segment you pick, not a fill that switches off in one and on in
 * the next. A label is set twice in one cell, the second copy invisible at the heavier weight, so choosing a segment
 * never widens it and shoves its neighbours.
 */

import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { SPRING } from "@/lib/motion";

interface SegmentedControlProps<T extends string> {
  options: readonly {
    value: T;
    label: string;
    /** Drawn in place of the label, which then names the segment for assistive tech and the hover hint (a chart or table view). */
    icon?: ReactNode;
    /** A small figure beside the label, such as how many are in that segment. */
    count?: number;
    /** The count is of things that are wrong: a red badge. */
    alert?: boolean;
  }[];
  value: T;
  onChange: (value: T) => void;
  /** Names the group for assistive tech. */
  "aria-label": string;
  className?: string;
  fullWidth?: boolean;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className,
  fullWidth = false,
  ...rest
}: SegmentedControlProps<T>) {
  const trackRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Map<T, HTMLButtonElement>>(new Map());
  const prevValueRef = useRef<T>(value);
  const [thumb, setThumb] = useState<{ left: number; width: number; animate: boolean } | null>(null);

  const measure = useCallback(
    (animate: boolean) => {
      const btn = btnRefs.current.get(value);
      if (!btn) {
        setThumb(null);
        return;
      }
      const next = { left: btn.offsetLeft, width: btn.offsetWidth, animate };
      setThumb((prev) =>
        prev && prev.left === next.left && prev.width === next.width && prev.animate === next.animate ? prev : next
      );
    },
    [value]
  );

  // Measure relative to the track (not the viewport) so centering/resizing/animating containers like modals
  // can never make the pill fly vertically or diagonally off its rail.
  useLayoutEffect(() => {
    const valueChanged = prevValueRef.current !== value;
    prevValueRef.current = value;
    measure(valueChanged);
  }, [value, options, fullWidth, measure]);

  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measure(false));
    ro.observe(track);
    return () => ro.disconnect();
  }, [measure]);

  return (
    <div
      ref={trackRef}
      role="radiogroup"
      aria-label={rest["aria-label"]}
      className={cn(
        fullWidth
          ? "relative flex h-(--control-md) w-full items-center rounded-xl bg-chip p-1"
          : "relative inline-flex h-(--control-md) w-fit max-w-full flex-nowrap items-center overflow-x-auto overflow-y-hidden no-scrollbar rounded-xl bg-chip p-1",
        className
      )}
    >
      {thumb && (
        <motion.span
          aria-hidden="true"
          initial={false}
          animate={{ x: thumb.left, width: thumb.width }}
          transition={thumb.animate ? SPRING.settle : { duration: 0 }}
          className="pointer-events-none absolute top-1 bottom-1 left-0 rounded-lg bg-chip-selected shadow-sm"
        />
      )}
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => {
              if (el) btnRefs.current.set(o.value, el);
              else btnRefs.current.delete(o.value);
            }}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={o.icon ? o.label : undefined}
            title={o.icon ? o.label : undefined}
            onClick={() => onChange(o.value)}
            className={cn(
              "relative flex h-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg px-2 text-caption transition duration-hover sm:px-3 sm:text-body",
              fullWidth ? "flex-1" : "shrink-0",
              o.icon && "aspect-square px-0 sm:px-0",
              active ? "text-chip-selected-foreground" : "text-chip-foreground hover:text-chip-selected-foreground"
            )}
          >
            {o.icon ? (
              <span className="relative flex">{o.icon}</span>
            ) : (
              <span className="relative inline-grid">
                <span className={cn("col-start-1 row-start-1", active && "font-medium")}>{o.label}</span>
                <span aria-hidden="true" className="invisible col-start-1 row-start-1 font-medium">{o.label}</span>
              </span>
            )}
            {o.count !== undefined && (
              <span
                className={cn(
                  "relative",
                  "text-caption tabular",
                  o.alert
                    ? "flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 font-medium text-destructive-foreground"
                    : "font-normal text-muted-foreground",
                )}
              >
                {o.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
