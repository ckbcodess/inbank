"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Width of the page column (matches `container` in components/ui/layout.ts). */
const COLUMN = 1280;

/**
 * A card that starts full-bleed (edge to edge, square corners) and settles into
 * the page column with rounded corners as its centre reaches the middle of the
 * screen. Uses GPU-composited `clip-path: inset(...)` instead of animating margin
 * so scrolling never triggers layout reflow, and pauses completely while off-screen.
 */
export function MorphCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const card = ref.current;
    if (!card) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let inView = true;
    let lastInset = "";
    let lastRadius = "";

    const update = () => {
      frame = 0;
      const vw = document.documentElement.clientWidth;
      const vh = window.innerHeight;
      const gutter = Math.max((vw - COLUMN) / 2, 0) + (vw >= 640 ? 24 : 20);
      const radius = vw >= 640 ? 40 : 28;
      let p = 1;
      if (!reduced.matches) {
        const rect = card.getBoundingClientRect();
        // 0 as the card's top enters the screen, 1 once its centre is at mid-screen.
        const travel = vh / 2 + rect.height / 2;
        const t = Math.min(Math.max((vh - rect.top) / travel, 0), 1);
        p = t * t * (3 - 2 * t);
      }
      const nextInset = `${(gutter * p).toFixed(2)}px`;
      const nextRadius = `${(radius * p).toFixed(2)}px`;
      if (nextInset !== lastInset) {
        lastInset = nextInset;
        card.style.setProperty("--morph-inset", nextInset);
      }
      if (nextRadius !== lastRadius) {
        lastRadius = nextRadius;
        card.style.setProperty("--morph-radius", nextRadius);
      }
    };
    const schedule = () => {
      if (!inView || frame) return;
      frame = requestAnimationFrame(update);
    };
    const forceSchedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    const obs =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              inView = entries[0]?.isIntersecting ?? true;
              if (inView) forceSchedule();
            },
            { rootMargin: "200px 0px", threshold: 0 },
          )
        : null;
    obs?.observe(card);

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", forceSchedule, { passive: true });
    reduced.addEventListener("change", forceSchedule);
    return () => {
      obs?.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", forceSchedule);
      reduced.removeEventListener("change", forceSchedule);
    };
  }, []);

  return (
    <div
      ref={ref}
      className={`px-5 [clip-path:inset(0_var(--morph-inset,0px)_round_var(--morph-radius,0px))] will-change-[clip-path] sm:px-6 ${className}`}
    >
      {children}
    </div>
  );
}
