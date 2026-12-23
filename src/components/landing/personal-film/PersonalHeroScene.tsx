"use client";

import { Canvas } from "@react-three/fiber";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import * as THREE from "three";
import { LaptopStudioScene } from "./LaptopStudioScene";
import { evalMainCamera } from "./motion";

interface PersonalHeroSceneProps {
  theme: "light" | "dark";
  showing: boolean;
  onReady: () => void;
  className?: string;
}

/**
 * Edge mask matching the iframe film stage so the softbox studio blends seamlessly into
 * the hero copy and edges, driven live by the dev Film tuner CSS variables on `.landing-site`.
 */
const stageMaskStyle: CSSProperties = {
  maskImage:
    "linear-gradient(90deg, transparent, #000 var(--hero-film-mask-left, 9.5%), #000 calc(100% - var(--hero-film-mask-right, 32%)), transparent), linear-gradient(180deg, transparent 1%, #000 var(--hero-film-mask-top, 25%), #000 calc(100% - var(--hero-film-mask-bottom, 5.5%)), transparent 98%)",
  WebkitMaskImage:
    "linear-gradient(90deg, transparent, #000 var(--hero-film-mask-left, 9.5%), #000 calc(100% - var(--hero-film-mask-right, 32%)), transparent), linear-gradient(180deg, transparent 1%, #000 var(--hero-film-mask-top, 25%), #000 calc(100% - var(--hero-film-mask-bottom, 5.5%)), transparent 98%)",
  maskComposite: "intersect",
  WebkitMaskComposite: "source-in",
  maskRepeat: "no-repeat",
  WebkitMaskRepeat: "no-repeat",
};

/**
 * React Three Fiber Personal Internet Banking hero film.
 * Pauses the WebGL render loop automatically (frameloop="never") whenever the hero scrolls
 * off-screen or the browser tab is hidden so background CPU/GPU usage drops to zero.
 */
export function PersonalHeroScene({ theme, showing, onReady, className = "" }: PersonalHeroSceneProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  const [scrolling, setScrolling] = useState(false);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      (entries) => {
        setInView(entries[0]?.isIntersecting ?? true);
      },
      { rootMargin: "0px", threshold: 0 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const onVis = () => setTabVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // Yield 100% of GPU/main-thread budget while scrolling away from the hero so scroll stays locked at 60/120fps.
  useEffect(() => {
    let timer = 0;
    const onScroll = () => {
      if (window.scrollY <= 40) return;
      setScrolling((prev) => (prev ? prev : true));
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setScrolling(false), 140);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  const active = inView && tabVisible && !scrolling;

  return (
    <div
      ref={hostRef}
      aria-hidden
      style={stageMaskStyle}
      className={`pointer-events-none absolute inset-0 size-full will-change-[opacity] transition-opacity duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] lg:[scale:var(--hero-film-scale)] lg:[translate:var(--hero-film-x)_var(--hero-film-y)] ${showing ? "opacity-100" : "opacity-0"} ${className}`}
    >
      <Canvas
        frameloop={active ? "always" : "never"}
        shadows
        dpr={[1, 1.5]}
        resize={{ scroll: false, offsetSize: true }}
        camera={{ fov: 32, near: 0.1, far: 80, position: [-1.62, 1.02, 5.25] }}
        onCreated={({ camera }) => {
          const { pos, target } = evalMainCamera(0);
          camera.position.set(pos[0], pos[1], pos[2]);
          camera.lookAt(target[0], target[1], target[2]);
        }}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: theme === "light" ? 1.08 : 1.12,
        }}
        className="size-full"
      >
        <LaptopStudioScene theme={theme} playing={showing && active} onReady={onReady} />
      </Canvas>
    </div>
  );
}
