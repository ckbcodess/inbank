"use client";

import type { ReactNode } from "react";
import { smart } from "skullet";
import { SkulletProvider } from "skullet/react";
import { DURATION } from "@/lib/motion";

/**
 * skullet for the whole app: the shimmer, and its `smart` reveal with the app's loading wait, so an in-page skeleton
 * holds back for DURATION.loadingWait like a route's does and quick loads never flash one. A client component because
 * `smart` carries functions, which can't cross from the server layout.
 */
export function AppSkulletProvider({ children }: { children: ReactNode }) {
  return (
    <SkulletProvider theme={{ animation: "shimmer" }} reveal={{ ...smart, hold: DURATION.loadingWait * 1000 }}>
      {children}
    </SkulletProvider>
  );
}
