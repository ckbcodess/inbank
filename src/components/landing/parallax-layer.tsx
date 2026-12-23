"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Moves its content more slowly than the page while the hero scrolls away, so the
 * film appears to sit deeper than the copy. Desktop only (≥1024px), and off for
 * people who ask for reduced motion. Lenis drives window scroll, so plain scroll
 * events are enough; writes are batched to one per frame.
 */
export function ParallaxLayer({
  children,
  className = "",
  speed = 0.35,
}: {
  children: ReactNode;
  className?: string;
  /** How far the layer lags behind the scroll: 0 moves with the page, 1 stays fixed. */
  speed?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const desktop = window.matchMedia("(min-width: 1024px)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let height = node.offsetHeight || window.innerHeight;
    let lastY = -1;
    let frame = 0;

    const apply = (force = false) => {
      frame = 0;
      if (!desktop.matches || reduced.matches) {
        if (lastY !== 0 || force) {
          lastY = 0;
          node.style.transform = "";
        }
        return;
      }
      const y = Math.min(Math.max(window.scrollY, 0), height);
      if (!force && y === lastY) return;
      lastY = y;
      if (y <= 0) {
        node.style.transform = "";
        return;
      }
      const progress = y / height;
      // Shrinks toward 70% as the hero scrolls away, eased so it starts gently.
      const eased = progress * progress * (3 - 2 * progress);
      node.style.transform = `translate3d(0, ${(y * speed).toFixed(2)}px, 0) scale(${(1 - eased * 0.3).toFixed(4)})`;
    };
    const onScroll = () => {
      // Skip scheduling RAF once the hero is already scrolled past and clamped.
      const raw = window.scrollY;
      if (lastY === height && raw >= height) return;
      if (lastY === 0 && raw <= 0) return;
      if (!frame) frame = requestAnimationFrame(() => apply(false));
    };
    const onResize = () => {
      height = node.offsetHeight || window.innerHeight;
      if (!frame) frame = requestAnimationFrame(() => apply(true));
    };

    apply(true);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    desktop.addEventListener("change", onResize);
    reduced.addEventListener("change", onResize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      desktop.removeEventListener("change", onResize);
      reduced.removeEventListener("change", onResize);
    };
  }, [speed]);

  return (
    <div ref={ref} className={`origin-center will-change-transform ${className}`}>
      {children}
    </div>
  );
}
