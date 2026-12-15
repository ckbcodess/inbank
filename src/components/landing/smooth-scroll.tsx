"use client";

import { ReactLenis } from "lenis/react";
import { useSyncExternalStore, type ReactNode } from "react";

// In-page links land where each section's scroll-margin-top says (landing.css).
const options = { lerp: 0.14, anchors: true } as const;

const reducedMotionQuery = "(prefers-reduced-motion: reduce)";

function usePrefersReducedMotion() {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(reducedMotionQuery);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    () => window.matchMedia(reducedMotionQuery).matches,
    () => true,
  );
}

/**
 * Lenis smooth scrolling for the whole page. In-page links (#features, #faqs …)
 * glide to their section and stop below the fixed header. People who ask for
 * reduced motion keep the browser's native scrolling.
 */
export function SmoothScroll({ children }: { children: ReactNode }) {
  const reducedMotion = usePrefersReducedMotion();

  // Lenis sits beside the page, not around it: wrapping would remount everything, and
  // replay the hero's entrance, the moment the motion preference is known.
  return (
    <>
      {reducedMotion ? null : <ReactLenis root options={options} />}
      {children}
    </>
  );
}
