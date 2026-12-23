"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Audience } from "@/content/landing";
import { handOverFilm } from "./film-handover";
import { prefetchMacBookBuffer } from "./personal-film/macbook-loader";

const PersonalHeroScene = dynamic(
  () => import("./personal-film/PersonalHeroScene").then((m) => m.PersonalHeroScene),
  { ssr: false },
);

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
 * Zero-glitch hero startup:
 * - At t = 0ms: immediately fetches the 1.0 MB full-detail .glb.gz (decompressed in ~4ms via native C++
 *   DecompressionStream) + 68 KB login JPEG + R3F JS chunk in parallel, completely off the main thread.
 * - At t = 680ms: mounts WebGL AFTER the headline stagger has mostly settled so shader compilation and
 *   GLB parsing never interrupt or glitch the CSS text reveal.
 * - At t = 950ms (and once 3 real WebGL frames have rendered warm): fades smoothly from opacity 0 -> 1.
 */
const FILM_REVEAL_DELAY = 950;
const R3F_MOUNT_DELAY = 680;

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

const THEMES: Theme[] = ["light", "dark"];

/** Maps CSS variables on `.landing-site` to the matching variables on each film iframe's `:root`. */
const MASK_VARS = [
  ["--hero-film-mask-left", "--mask-left"],
  ["--hero-film-mask-right", "--mask-right"],
  ["--hero-film-mask-top", "--mask-top"],
  ["--hero-film-mask-bottom", "--mask-bottom"],
] as const;

function syncMaskVars(doc: Document | null | undefined, source: Element) {
  if (!doc) return;
  const styles = window.getComputedStyle(source);
  const root = doc.documentElement.style;
  for (const [from, to] of MASK_VARS) {
    const value = styles.getPropertyValue(from).trim();
    if (value) root.setProperty(to, value);
  }
}

/** Once the first film has faded in, the other theme's film loads out of sight, ready for a switch. */
const STANDBY_DELAY = FILM_REVEAL_DELAY + 1400;

/**
 * The animated laptop film behind the hero: dark stage in dark mode, white stage
 * in light mode, with the personal or business screens on the laptop. Each film is an
 * HTML/CSS scene (public/hero-film/<audience>/<theme>), so it renders
 * at the screen's own resolution rather than as a compressed video. The current
 * theme's film loads first and fades in once ready; the other then waits, held,
 * so switching theme carries on from the same moment instead of restarting.
 * With reduced motion nothing loads and the hero keeps its still image.
 */
export function HeroFilm({ audience, className = "" }: { audience: Audience; className?: string }) {
  const theme = useTheme();
  const reducedMotion = usePrefersReducedMotion();
  const [loaded, setLoaded] = useState<Theme[]>([]);
  const [r3fMounted, setR3fMounted] = useState(false);
  const [r3fReady, setR3fReady] = useState(false);
  const [due, setDue] = useState(false);
  const [standby, setStandby] = useState(false);
  const frames = useRef<Partial<Record<Theme, HTMLIFrameElement | null>>>({});
  const isPersonal = audience === "personal";
  const showing = theme !== null && due && (isPersonal ? r3fReady : loaded.includes(theme));
  const handleR3fReady = useCallback(() => setR3fReady(true), []);

  useEffect(() => {
    // Kick off all network downloads immediately in parallel (0ms main-thread blocking!)
    if (isPersonal) {
      void prefetchMacBookBuffer().catch(() => undefined);
      void import("./personal-film/PersonalHeroScene").catch(() => undefined);
      void fetch("/hero-film/personal/screens/screen-10.jpg")
        .then((r) => r.arrayBuffer())
        .catch(() => undefined);
    }
    const mountR3f = window.setTimeout(() => setR3fMounted(true), R3F_MOUNT_DELAY);
    const reveal = window.setTimeout(() => setDue(true), FILM_REVEAL_DELAY);
    const prepare = window.setTimeout(() => setStandby(true), STANDBY_DELAY);
    return () => {
      window.clearTimeout(mountR3f);
      window.clearTimeout(reveal);
      window.clearTimeout(prepare);
    };
  }, [isPersonal]);

  // Keep each film iframe's edge mask in sync with `.landing-site` (live updates from the dev tuner).
  useEffect(() => {
    if (isPersonal) return;
    const source = document.querySelector(".landing-site") ?? document.documentElement;
    const syncAll = () => {
      for (const film of THEMES) syncMaskVars(frames.current[film]?.contentDocument, source);
    };
    syncAll();
    const observer = new MutationObserver(syncAll);
    observer.observe(source, { attributes: true, attributeFilter: ["style"] });
    return () => observer.disconnect();
  }, [loaded, isPersonal]);

  // Each film page holds its first frame (html.hold) so nothing plays unseen. A layout
  // effect, so the new film is at the right moment before the theme cross-fade captures it.
  useLayoutEffect(() => {
    if (isPersonal || !showing || !theme) return;
    const next = frames.current[theme]?.contentDocument;
    const previous = frames.current[theme === "dark" ? "light" : "dark"]?.contentDocument;
    if (next) handOverFilm(next, previous);
  }, [showing, theme, isPersonal]);

  if (!theme || reducedMotion) return null;

  if (isPersonal) {
    if (!r3fMounted) return null;
    return <PersonalHeroScene theme={theme} showing={showing} onReady={handleR3fReady} className={className} />;
  }

  return THEMES.filter((film) => film === theme || standby || loaded.includes(film)).map((film) => {
    const ready = loaded.includes(film);
    // A ready film that isn't this theme's is only hidden, so a switch swaps the two at once.
    const visibility =
      film === theme && showing
        ? "opacity-100 blur-0"
        : film !== theme && ready
          ? "invisible"
          : "opacity-0 blur-md";
    return (
      <iframe
        key={film}
        ref={(frame) => {
          frames.current[film] = frame;
        }}
        src={`/hero-film/${audience}/${film}/index.html`}
        title={titles[audience]}
        aria-hidden
        tabIndex={-1}
        onLoad={() => setLoaded((films) => (films.includes(film) ? films : [...films, film]))}
        className={`pointer-events-none absolute inset-0 size-full border-0 transition-[opacity,filter] duration-[1400ms] ease-[cubic-bezier(0.22,1,0.36,1)] lg:[scale:var(--hero-film-scale)] lg:[translate:var(--hero-film-x)_var(--hero-film-y)] ${visibility} ${className}`}
      />
    );
  });
}
