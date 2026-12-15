"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Audience } from "@/content/landing";

type Theme = "light" | "dark";

const titles: Record<Audience, string> = {
  personal: "GCB Personal Internet Banking on a laptop",
  business: "GCB Business Internet Banking on a laptop",
};

/** The current theme, read from the `dark` class on <html>; null during server render. */
function useTheme(): Theme | null {
  return useSyncExternalStore(
    (onChange) => {
      const observer = new MutationObserver(onChange);
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
      return () => observer.disconnect();
    },
    () => (document.documentElement.classList.contains("dark") ? "dark" : "light"),
    () => null,
  );
}

/**
 * The hero copy finishes entering about 1.1s after load (see .hero-enter); the
 * film waits a further 800ms so the words land first.
 */
const FILM_REVEAL_DELAY = 1900;

const reducedMotionQuery = "(prefers-reduced-motion: reduce)";

function usePrefersReducedMotion(): boolean {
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
 * The animated laptop film behind the hero: dark stage in dark mode, white stage
 * in light mode, with the personal or business screens on the laptop. Each film is an
 * HTML/CSS scene (public/hero-film/<audience>/<theme>), so it renders
 * at the screen's own resolution rather than as a compressed video. Only the
 * current theme's film loads, and it fades in once ready. With reduced motion
 * nothing loads and the hero keeps its still image.
 */
export function HeroFilm({ audience, className = "" }: { audience: Audience; className?: string }) {
  const theme = useTheme();
  const reducedMotion = usePrefersReducedMotion();
  const [loaded, setLoaded] = useState<Theme | null>(null);
  const [due, setDue] = useState(false);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const showing = loaded === theme && due;

  useEffect(() => {
    const timer = window.setTimeout(() => setDue(true), FILM_REVEAL_DELAY);
    return () => window.clearTimeout(timer);
  }, []);

  // The film page holds its animation on the first frame (html.hold) so nothing
  // plays unseen during the delay; it starts from the beginning as it fades in.
  useEffect(() => {
    if (showing) frameRef.current?.contentDocument?.documentElement.classList.remove("hold");
  }, [showing]);

  if (!theme || reducedMotion) return null;

  return (
    <iframe
      key={theme}
      ref={frameRef}
      src={`/hero-film/${audience}/${theme}/index.html`}
      title={titles[audience]}
      aria-hidden
      tabIndex={-1}
      onLoad={() => setLoaded(theme)}
      className={`pointer-events-none absolute inset-0 size-full border-0 transition-[opacity,filter] duration-[1400ms] ease-[cubic-bezier(0.22,1,0.36,1)] lg:[scale:var(--hero-film-scale)] lg:[translate:var(--hero-film-x)_var(--hero-film-y)] ${
        showing ? "opacity-100 blur-0" : "opacity-0 blur-md"
      } ${className}`}
    />
  );
}
