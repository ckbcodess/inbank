"use client";

import { DevTuner, type TunerControl } from "./dev-tuner";

/** Dev-only: places and masks the hero film on desktop (≥1024px). Ship values via .landing-site in landing.css. */
const controls: TunerControl[] = [
  { name: "--hero-film-x", label: "Left / right", min: -40, max: 40, step: 0.5, unit: "%", initial: 14 },
  { name: "--hero-film-y", label: "Up / down", min: -40, max: 40, step: 0.5, unit: "%", initial: 7 },
  { name: "--hero-film-scale", label: "Scale", min: 0.5, max: 1.8, step: 0.01, unit: "", initial: 0.9 },
  { name: "--hero-film-mask-left", label: "Mask left", min: 0, max: 40, step: 0.5, unit: "%", initial: 9.5 },
  { name: "--hero-film-mask-right", label: "Mask right", min: 0, max: 40, step: 0.5, unit: "%", initial: 32 },
  { name: "--hero-film-mask-top", label: "Mask top", min: 0, max: 40, step: 0.5, unit: "%", initial: 25 },
  { name: "--hero-film-mask-bottom", label: "Mask bottom", min: 0, max: 40, step: 0.5, unit: "%", initial: 5.5 },
];

export function HeroFilmTuner() {
  return (
    <DevTuner
      title="Film"
      storageKey="hero-film-tuner-v4"
      controls={controls}
      slot={0}
      note="Placement is desktop only (≥1024px). Saved in this browser. Paste the CSS into .landing-site in landing.css to ship it."
    />
  );
}
