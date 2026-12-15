"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Width of the page column (matches `container` in components/ui/layout.ts). */
const COLUMN = 1280;

/**
 * A card that starts full-bleed (edge to edge, square corners) and settles into
 * the page column with rounded corners as its centre reaches the middle of the
 * screen. Scroll position drives it frame by frame, so it reverses on scroll up.
 * Reduced motion shows the settled card.
 */
export function MorphCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const card = ref.current;
    if (!card) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;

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
      card.style.setProperty("--morph-inset", `${(gutter * p).toFixed(2)}px`);
      card.style.setProperty("--morph-radius", `${(radius * p).toFixed(2)}px`);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    reduced.addEventListener("change", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      reduced.removeEventListener("change", schedule);
    };
  }, []);

  return (
    <div
      ref={ref}
      className={`mx-[var(--morph-inset,0px)] rounded-[var(--morph-radius,0px)] will-change-[margin,border-radius] ${className}`}
    >
      {children}
    </div>
  );
}
