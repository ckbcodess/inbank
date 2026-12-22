"use client";

import { Canvas } from "@react-three/fiber";
import type { CSSProperties } from "react";
import * as THREE from "three";
import { LaptopStudioScene } from "./LaptopStudioScene";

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
    "linear-gradient(90deg, transparent, #000 var(--hero-film-mask-left, 38.5%), #000 calc(100% - var(--hero-film-mask-right, 9%)), transparent), linear-gradient(180deg, transparent 1%, #000 var(--hero-film-mask-top, 25%), #000 calc(100% - var(--hero-film-mask-bottom, 9%)), transparent 98%)",
  WebkitMaskImage:
    "linear-gradient(90deg, transparent, #000 var(--hero-film-mask-left, 38.5%), #000 calc(100% - var(--hero-film-mask-right, 9%)), transparent), linear-gradient(180deg, transparent 1%, #000 var(--hero-film-mask-top, 25%), #000 calc(100% - var(--hero-film-mask-bottom, 9%)), transparent 98%)",
  maskComposite: "intersect",
  WebkitMaskComposite: "source-in",
  maskRepeat: "no-repeat",
  WebkitMaskRepeat: "no-repeat",
};

/**
 * React Three Fiber Personal Internet Banking hero film.
 * Renders a photorealistic softbox-lit studio with the architectural stone platform,
 * brushed aluminum MacBook Pro, live projected banking UI, and minted 3D fine silver coin.
 */
export function PersonalHeroScene({ theme, showing, onReady, className = "" }: PersonalHeroSceneProps) {
  return (
    <div
      aria-hidden
      style={stageMaskStyle}
      className={`pointer-events-none absolute inset-0 size-full transition-opacity duration-[1000ms] ease-[cubic-bezier(0.22,1,0.36,1)] lg:[scale:var(--hero-film-scale)] lg:[translate:var(--hero-film-x)_var(--hero-film-y)] ${showing ? "opacity-100" : "opacity-0"} ${className}`}
    >
      <Canvas
        shadows="soft"
        dpr={[1, 1.5]}
        resize={{ scroll: false, offsetSize: true }}
        camera={{ fov: 32, near: 0.1, far: 80, position: [-1.62, 1.02, 5.25] }}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: theme === "light" ? 1.08 : 1.12,
        }}
        className="size-full"
      >
        <LaptopStudioScene theme={theme} playing={showing} onReady={onReady} />
      </Canvas>
    </div>
  );
}
