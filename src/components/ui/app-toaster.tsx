"use client";

import { useTheme } from "next-themes";
import { Toaster } from "sonner";
import { useToastSettings } from "@/lib/toast-settings";
import { cn } from "@/lib/utils";

/** The one Toaster, mounted in the root layout. How it behaves lives in `lib/toast-settings.ts`. */
export function AppToaster() {
  const { resolvedTheme } = useTheme();
  const s = useToastSettings();

  return (
    <Toaster
      theme={resolvedTheme === "dark" ? "dark" : "light"}
      position={s.position}
      closeButton={s.closeButton}
      duration={s.duration}
      visibleToasts={s.visibleToasts}
      expand={s.expand}
      richColors={s.richColors}
      gap={s.gap}
      offset={s.offset}
      className={cn(s.closePlacement === "inside" && "toast-close-inside", s.actionPlacement === "below" && "toast-action-below")}
      toastOptions={{ closeButtonAriaLabel: "Close" }}
      // The same surface as a modal, in both themes.
      style={{ zIndex: 999999, "--width": `${s.width}px`, "--normal-bg": "var(--modal)", "--normal-text": "var(--foreground)", "--normal-border": "var(--border)" } as React.CSSProperties}
    />
  );
}
