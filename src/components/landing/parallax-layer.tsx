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
    let frame = 0;

    const update = () => {
      frame = 0;
      const height = node.offsetHeight || window.innerHeight;
      const y = Math.min(window.scrollY, height);
      if (!desktop.matches || reduced.matches || y <= 0) {
        node.style.transform = "";
        return;
      }
      const progress = y / height;
      // Shrinks toward 70% as the hero scrolls away, eased so it starts gently.
      const eased = progress * progress * (3 - 2 * progress);
      node.style.transform = `translate3d(0, ${y * speed}px, 0) scale(${1 - eased * 0.3})`;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    desktop.addEventListener("change", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      desktop.removeEventListener("change", onScroll);
    };
  }, [speed]);

  return (
    <div ref={ref} className={`origin-center will-change-transform ${className}`}>
      {children}
    </div>
  );
}
