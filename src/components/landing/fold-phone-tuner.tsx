"use client";

import { DevTuner, type TunerControl } from "./dev-tuner";

/** Dev-only: places the fold phone and sets how long the section stays pinned. */
const controls: TunerControl[] = [
  { name: "--fold-x", label: "Left / right", min: -40, max: 40, step: 0.5, unit: "%", initial: 0 },
  { name: "--fold-y", label: "Up / down (hinge)", min: -40, max: 40, step: 0.5, unit: "%", initial: 8.5 },
  { name: "--fold-scale", label: "Scale", min: 0.5, max: 1.8, step: 0.01, unit: "", initial: 1.6 },
  { name: "--fold-start", label: "Animation start (+ before pin, − into pin)", min: -100, max: 100, step: 5, unit: "vh", initial: 0 },
  { name: "--fold-parallax", label: "Copy parallax (drift up)", min: 0, max: 40, step: 1, unit: "vh", initial: 12 },
  { name: "--fold-pin", label: "Pinned scroll length", min: 50, max: 300, step: 10, unit: "vh", initial: 150 },
];

export function FoldPhoneTuner() {
  return (
    <DevTuner
      title="Phone"
      storageKey="fold-phone-tuner"
      controls={controls}
      slot={1}
      note="Saved in this browser. Paste the CSS into :root in globals.css to ship it."
    />
  );
}
