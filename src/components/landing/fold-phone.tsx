"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { prefetchZFlipBuffer } from "./zflip-loader";

const FoldPhone3D = dynamic(() => import("./fold-phone-3d").then((m) => m.FoldPhone3D), {
  ssr: false,
});

type Theme = "light" | "dark";

function useTheme(): Theme {
  return useSyncExternalStore(
    (onChange) => {
      const obs = new MutationObserver(onChange);
      obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
      return () => obs.disconnect();
    },
    () => (document.documentElement.classList.contains("dark") ? "dark" : "light"),
    () => "dark",
  );
}

function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia("(prefers-reduced-motion: reduce)");
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}

interface FoldPhoneProps {
  screen: string;
  alt: string;
  /** True once the vertical middle of the section has entered the viewport. */
  opened: boolean;
}

/**
 * Real 3D Samsung Galaxy Z Flip 3 showcase mounted beneath the "Your bank goes where you go." copy.
 * Lazy-mounts only as the visitor nears the section, pauses WebGL when off-screen or hidden,
 * and animates open autonomously once `opened` becomes true.
 */
export function FoldPhone({ screen, alt, opened }: FoldPhoneProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const theme = useTheme();
  const reducedMotion = usePrefersReducedMotion();
  const [mounted, setMounted] = useState(false);
  const [inView, setInView] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);
  const [tuner, setTuner] = useState({ x: 0, y: 0, scale: 1 });

  // Sync --fold-x / --fold-y / --fold-scale live from `.landing-site` directly into 3D WebGL space
  // so neither positioning nor scaling ever clips or blurs the WebGL canvas.
  useEffect(() => {
    const source = document.querySelector<HTMLElement>(".landing-site") ?? document.documentElement;
    const readVars = () => {
      const st = window.getComputedStyle(source);
      const x = parseFloat(st.getPropertyValue("--fold-x"));
      const y = parseFloat(st.getPropertyValue("--fold-y"));
      const scale = parseFloat(st.getPropertyValue("--fold-scale"));
      setTuner({
        x: Number.isFinite(x) ? x : 0,
        y: Number.isFinite(y) ? y : 0,
        scale: Number.isFinite(scale) && scale > 0 ? scale : 1,
      });
    };
    readVars();
    const obs = new MutationObserver(readVars);
    obs.observe(source, { attributes: true, attributeFilter: ["style"] });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    // Early zero-blocking prefetch (240 KB .glb.gz + 39 KB WebP + R3F chunk) before entering view
    const prefetchObs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void prefetchZFlipBuffer().catch(() => undefined);
          void import("./fold-phone-3d").catch(() => undefined);
          void fetch(screen)
            .then((r) => r.arrayBuffer())
            .catch(() => undefined);
          prefetchObs.disconnect();
        }
      },
      { rootMargin: "900px 0px", threshold: 0 },
    );
    prefetchObs.observe(el);

    // Mount WebGL canvas cleanly once near view & scrolling settles (or immediately on entering view)
    // so initializing the second WebGL context never causes a mid-scroll hitch.
    let mountTimer = 0;
    let nearView = false;
    const commitMount = () => {
      setMounted(true);
      preObs.disconnect();
      enterObs.disconnect();
      window.removeEventListener("scroll", onScrollPause);
      window.clearTimeout(mountTimer);
    };
    const onScrollPause = () => {
      if (!nearView) return;
      window.clearTimeout(mountTimer);
      mountTimer = window.setTimeout(commitMount, 140);
    };
    const preObs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          nearView = true;
          mountTimer = window.setTimeout(commitMount, 140);
          window.addEventListener("scroll", onScrollPause, { passive: true });
        }
      },
      { rootMargin: "500px 0px", threshold: 0 },
    );
    preObs.observe(el);

    const enterObs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          commitMount();
        }
      },
      { rootMargin: "40px 0px", threshold: 0 },
    );
    enterObs.observe(el);

    const viewObs = new IntersectionObserver(
      (entries) => {
        setInView(entries[0]?.isIntersecting ?? false);
      },
      { rootMargin: "40px 0px", threshold: 0 },
    );
    viewObs.observe(el);

    return () => {
      window.clearTimeout(mountTimer);
      window.removeEventListener("scroll", onScrollPause);
      prefetchObs.disconnect();
      preObs.disconnect();
      enterObs.disconnect();
      viewObs.disconnect();
    };
  }, [screen]);

  useEffect(() => {
    const onVis = () => setTabVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const active = inView && tabVisible;

  return (
    <div ref={hostRef} role="img" aria-label={alt} className="relative size-full">
      {mounted ? (
        <FoldPhone3D
          screen={screen}
          theme={theme}
          opened={opened || reducedMotion}
          active={active}
          reducedMotion={reducedMotion}
          phoneScale={tuner.scale}
          offsetX={tuner.x}
          offsetY={tuner.y}
        />
      ) : null}
    </div>
  );
}
