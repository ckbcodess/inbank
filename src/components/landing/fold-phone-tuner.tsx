"use client";

import { DevTuner, type TunerControl } from "./dev-tuner";

/** Dev-only: positions and scales the 3D flip phone (3D WebGL scale preserves full 4K sharpness). */
const controls: TunerControl[] = [
  { name: "--fold-x", label: "Left / right", min: -40, max: 40, step: 0.5, unit: "%", initial: 0 },
  { name: "--fold-y", label: "Up / down", min: -40, max: 40, step: 0.5, unit: "%", initial: 1.5 },
  { name: "--fold-scale", label: "Scale", min: 0.6, max: 1.6, step: 0.02, unit: "", initial: 1.04 },
];

export function FoldPhoneTuner() {
  return (
    <DevTuner
      title="Phone"
      storageKey="fold-phone-tuner-v8"
      controls={controls}
      slot={1}
      note="Saved in this browser. Paste the CSS into .landing-site in landing.css to ship it."
    />
  );
}
