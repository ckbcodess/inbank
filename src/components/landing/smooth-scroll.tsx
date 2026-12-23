import type { ReactNode } from "react";

/**
 * Uses the browser's native hardware-composited scrolling instead of JS wheel hijacking
 * (Lenis) so scrolling stays locked to 60/120fps on the compositor thread even while 3D
 * WebGL scenes or images are active. Smooth in-page anchor navigation is handled natively
 * via `scroll-behavior: smooth` in `landing.css` (respecting `prefers-reduced-motion`).
 */
export function SmoothScroll({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
