"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Fades and lifts a section into place the first time it scrolls into view.
 * The hidden state lives in globals.css behind `scripting: enabled` and
 * `prefers-reduced-motion: no-preference`, so content is never hidden for
 * people without JavaScript or who ask for less motion.
 */
export function Reveal({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        node.dataset.reveal = "shown";
        observer.disconnect();
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.08 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} data-reveal="">
      {children}
    </div>
  );
}
