"use client";

/**
 * One row, bottom left, for every floating prototype control (the Dev Mode pill and the tuners). Each control portals
 * in with an `order`, so they sit in a fixed sequence with one gap between them, whichever of them a page shows.
 * Never pin a dev control with its own `fixed left-*`: they drift into each other.
 */

import { useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";

const DOCK_ID = "dev-dock";
const noopSubscribe = () => () => {};

/** Rendered once, in the root layout. */
export function DevDock() {
  return <div id={DOCK_ID} className="fixed bottom-4 left-4 z-[60] flex items-center gap-2" />;
}

/**
 * A control in the dock. Its panel, if any, opens above it (`absolute bottom-full`) so opening it never moves the row.
 * Order: 1 Dev Mode, 2 wave tuner, 3 backdrop tuner, 4 colour tuner.
 */
export function DevDockItem({ order, children }: { order: number; children: ReactNode }) {
  // True only in the browser, so the portal never runs during server rendering.
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  if (!mounted) return null;
  const dock = document.getElementById(DOCK_ID);
  if (!dock) return null;
  return createPortal(
    <div className="relative" style={{ order }}>
      {children}
    </div>,
    dock,
  );
}
