"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { content } from "@/content/landing";
import { ThemeToggle } from "./theme-toggle";

const nav = [
  { label: "Services", href: "#get-started" },
  { label: "Features", href: "#features" },
  { label: "Security", href: "#security" },
  { label: "FAQs", href: "#faqs" },
];

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current";

/**
 * Three-part header after the reference layer: brand left, section links centred,
 * account actions right. Transparent over the hero; once the page scrolls it picks
 * up a frosted backdrop and a hairline. Below md the links move into a menu.
 * It sits in a zero-height sticky slot, so it starts under the notice above it
 * (site-banner.tsx) and holds the top of the screen once that has scrolled away.
 */
export function SiteHeader() {
  const pathname = usePathname();
  const { hero } = content[pathname.startsWith("/business") ? "business" : "personal"];
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Hide while scrolling down, show again on the first scroll up (RAF-batched, zero redundant renders).
  useEffect(() => {
    let last = window.scrollY;
    let lastScrolled = last > 8;
    let lastHidden = false;
    let frame = 0;

    const update = () => {
      frame = 0;
      const y = window.scrollY;
      const nextScrolled = y > 8;
      if (nextScrolled !== lastScrolled) {
        lastScrolled = nextScrolled;
        setScrolled(nextScrolled);
      }
      if (Math.abs(y - last) < 4) return;
      const nextHidden = y > last && y > 120;
      if (nextHidden !== lastHidden) {
        lastHidden = nextHidden;
        setHidden(nextHidden);
      }
      last = y;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    setScrolled(lastScrolled);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const solid = scrolled || menuOpen;
  const tucked = hidden && !menuOpen;

  return (
    <div className="sticky top-0 z-50 h-0">
      <header
        onFocus={() => setHidden(false)}
        className={`absolute inset-x-0 top-0 border-b transition-[translate,background-color,border-color] duration-300 ease-out motion-reduce:transition-none ${
          solid ? "border-[var(--header-line)] bg-[var(--header-bg)] backdrop-blur-md" : "border-transparent"
        } ${tucked ? "-translate-y-full" : "translate-y-0"}`}
      >
        <div className="mx-auto grid h-16 max-w-[1280px] grid-cols-[1fr_auto] items-center gap-3 px-5 sm:px-6 md:grid-cols-[1fr_auto_1fr] lg:gap-6">
          <Link href="/" className={`flex items-center gap-2.5 justify-self-start rounded-md ${focus}`}>
            <Icon
              src={{ light: "/icons/logo-header-light.svg", dark: "/icons/logo-header-dark.svg" }}
              width={33.3333}
              height={29.0027}
              alt=""
            />
            <span className="text-h4 font-semibold whitespace-nowrap tracking-[-0.02em] text-ink-strong">Internet Banking</span>
          </Link>

          <nav aria-label="Main" className="hidden md:block">
            <ul className="flex items-center">
              {nav.map((item) => (
                <li key={item.href}>
                  <a
                    href={item.href}
                    className={`press rounded-full px-2 py-1.5 inline-block text-nav whitespace-nowrap lg:px-3 font-medium text-ink-muted hover:text-ink-strong ${focus}`}
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="flex items-center justify-self-end gap-1 sm:gap-2">
            <ThemeToggle />
            <Link
              href={hero.loginHref}
              className={`press hidden rounded-full px-3 py-2 text-nav whitespace-nowrap font-semibold text-ink-muted hover:text-ink-strong sm:inline-flex ${focus}`}
            >
              Log in
            </Link>
            <Link
              href={hero.registerHref}
              className={`press hidden h-9 items-center rounded-full bg-[var(--hero-solid-bg)] px-4 text-nav font-semibold text-[var(--hero-solid-fg)] hover:opacity-85 sm:inline-flex ${focus}`}
            >
              Register
            </Link>
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              className={`press grid size-10 place-items-center rounded-full text-ink-strong md:hidden ${focus}`}
            >
              <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                {menuOpen ? <path d="M5 5l10 10M15 5L5 15" /> : <path d="M3 6.5h14M3 13.5h14" />}
              </svg>
            </button>
          </div>
        </div>

        {menuOpen ? (
          <div id="mobile-menu" className="border-t border-[var(--header-line)] px-5 pt-2 pb-6 transition-[opacity,translate] duration-200 ease-out starting:-translate-y-2 starting:opacity-0 motion-reduce:transition-none md:hidden">
            <ul className="flex flex-col">
              {nav.map((item) => (
                <li key={item.href}>
                  <a
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    className={`block py-3 text-lead text-ink-strong ${focus}`}
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <Link
                href={hero.loginHref}
                className={`press inline-flex h-11 items-center justify-center rounded-full bg-[var(--hero-ghost-bg)] text-nav font-semibold text-[var(--hero-ghost-fg)] ${focus}`}
              >
                Log in
              </Link>
              <Link
                href={hero.registerHref}
                className={`press inline-flex h-11 items-center justify-center rounded-full bg-[var(--hero-solid-bg)] text-nav font-semibold text-[var(--hero-solid-fg)] ${focus}`}
              >
                Register
              </Link>
            </div>
          </div>
        ) : null}
      </header>
    </div>
  );
}
