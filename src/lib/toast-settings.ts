"use client";

/**
 * How toasts behave. `TOAST_DEFAULTS` is what the app ships; the toast sandbox (`/sandbox/toast`) previews other
 * values by putting an override here while its page is open, so nothing else in the app moves.
 */

import { useSyncExternalStore } from "react";

export interface ToastSettings {
  position: "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-center" | "bottom-right";
  closeButton: boolean;
  /** "inside" sits in the toast's top-right; "corner" is Sonner's badge on the top-left corner. */
  closePlacement: "inside" | "corner";
  /** Where a toast's action button sits: beside the text, or on its own line under it. */
  actionPlacement: "beside" | "below";
  /** Milliseconds a toast stays, unless the call site sets its own. */
  duration: number;
  visibleToasts: number;
  expand: boolean;
  richColors: boolean;
  gap: number;
  width: number;
  offset: number;
}

export const TOAST_DEFAULTS: ToastSettings = {
  position: "top-center",
  closeButton: true,
  closePlacement: "inside",
  actionPlacement: "beside",
  duration: 4000,
  visibleToasts: 3,
  expand: false,
  richColors: false,
  gap: 14,
  width: 356,
  offset: 24,
};

let override: ToastSettings | null = null;
const listeners = new Set<() => void>();

/** Preview other settings; `null` goes back to what ships. */
export function setToastOverride(next: ToastSettings | null) {
  override = next;
  listeners.forEach((l) => l());
}

export function useToastSettings(): ToastSettings {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => override ?? TOAST_DEFAULTS,
    () => TOAST_DEFAULTS,
  );
}
