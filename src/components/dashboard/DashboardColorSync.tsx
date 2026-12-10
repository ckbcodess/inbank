"use client";

import { useEffect } from "react";
import { useDashboardColor } from "@/lib/dashboard-color";

/** Puts the chosen dashboard colour on <html> while the app shell is open, personal or business, and takes it off when it closes. */
export default function DashboardColorSync() {
  const color = useDashboardColor((s) => s.color);
  useEffect(() => {
    const root = document.documentElement;
    if (color === "slate") delete root.dataset.hero;
    else root.dataset.hero = color;
    return () => {
      delete root.dataset.hero;
    };
  }, [color]);
  return null;
}
