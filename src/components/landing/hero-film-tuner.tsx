"use client";

import { DevTuner, type TunerControl } from "./dev-tuner";

/** Dev-only: places the hero film on desktop (≥1024px). Ship values via :root in globals.css. */
const controls: TunerControl[] = [
  { name: "--hero-film-x", label: "Left / right", min: -40, max: 40, step: 0.5, unit: "%", initial: 19 },
  { name: "--hero-film-y", label: "Up / down", min: -40, max: 40, step: 0.5, unit: "%", initial: -4 },
  { name: "--hero-film-scale", label: "Scale", min: 0.5, max: 1.8, step: 0.01, unit: "", initial: 1.09 },
];

export function HeroFilmTuner() {
  return (
    <DevTuner
      title="Film"
      storageKey="hero-film-tuner-v2"
      controls={controls}
      slot={0}
      note="Desktop only (≥1024px). Saved in this browser. Paste the CSS into :root in globals.css to ship it."
    />
  );
}
