import type { ReactNode } from "react";

/**
 * Holds a route's loading screen back until the load has taken `--dur-loading-wait` (300ms), then fades it in. A page
 * that arrives sooner never shows its skeleton, so quick navigations don't flash one. Every `loading.tsx` wraps its
 * skeleton in this; see `.loading-wait` in globals.css.
 */
export default function LoadingReveal({ children }: { children: ReactNode }) {
  return <div className="loading-wait">{children}</div>;
}
