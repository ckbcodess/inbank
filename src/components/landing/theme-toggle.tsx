"use client";

import { useTheme } from "next-themes";
import { toggleTheme } from "@/lib/theme-transition";
import { Icon } from "@/components/ui/icon";

/** Flips the `dark` class on <html> and remembers the choice. */
export function ThemeToggle() {
  const { setTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={() => toggleTheme(setTheme)}
      aria-label="Switch between light and dark theme"
      className="grid size-10 place-items-center rounded-full transition-colors hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current dark:hover:bg-white/10"
    >
      <Icon
        src={{ light: "/icons/theme-sun-light.svg", dark: "/icons/theme-sun-dark.svg" }}
        width={24}
      />
    </button>
  );
}
