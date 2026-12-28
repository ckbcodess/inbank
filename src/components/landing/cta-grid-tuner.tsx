"use client";

import { useState } from "react";
import { LandingMegaTunerHost, useRegisterTunerTab } from "./landing-mega-tuner";
import { CTA_GRID_DEFAULTS, type CtaGridPattern, type CtaGridSettings, type CtaPulseCurve } from "./cta-helix-grid";

export const CTA_GRID_STORAGE_KEY = "cta-grid-tuner-v2";

const PATTERN_OPTIONS: readonly { value: CtaGridPattern; label: string }[] = [
  { value: "stagger", label: "Brick" },
  { value: "square", label: "Square" },
  { value: "hex", label: "Hex" },
  { value: "radial", label: "Radial" },
  { value: "diamond", label: "Diamond" },
];

const CURVE_OPTIONS: readonly { value: CtaPulseCurve; label: string }[] = [
  { value: "easeOut", label: "Ease Out" },
  { value: "easeOutQuint", label: "Smooth" },
  { value: "easeInOut", label: "In-Out" },
  { value: "easeOutExpo", label: "Snap" },
  { value: "linear", label: "Linear" },
];

type ColorKey = "baseColor" | "hoverColor" | "pulseColorA" | "pulseColorB";
type NumericKey = Exclude<keyof CtaGridSettings, "pattern" | "pulseCurve" | ColorKey>;

type ControlSpec = {
  key: NumericKey;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  format?: (value: number) => string;
};

const COLOR_CONTROLS: readonly { key: ColorKey; label: string }[] = [
  { key: "baseColor", label: "Resting eagle" },
  { key: "hoverColor", label: "Hover spotlight" },
  { key: "pulseColorA", label: "Pulse lead" },
  { key: "pulseColorB", label: "Pulse trail" },
];

const CONTROLS: readonly ControlSpec[] = [
  {
    key: "columns",
    label: "Count (per row)",
    min: 0,
    max: 50,
    step: 1,
    unit: "",
    format: (v) => (v === 0 ? "Auto" : `${v}`),
  },
  { key: "stepX", label: "Spacing X", min: 20, max: 120, step: 1, unit: "px" },
  { key: "stepY", label: "Spacing Y", min: 20, max: 100, step: 1, unit: "px" },
  { key: "eagleSize", label: "Eagle size", min: 10, max: 56, step: 1, unit: "px" },
  { key: "hoverRadius", label: "Glow radius", min: 24, max: 260, step: 2, unit: "px" },
  { key: "speed", label: "Speed", min: 0.1, max: 3, step: 0.05, unit: "×" },
  { key: "pulseDuration", label: "Pulse duration", min: 0.5, max: 8, step: 0.1, unit: "s" },
  { key: "pulseWidth", label: "Pulse width", min: 0.2, max: 2, step: 0.02, unit: "" },
  { key: "pulseFeather", label: "Pulse feather", min: 0.5, max: 4, step: 0.05, unit: "" },
  { key: "colorSplit", label: "Color split", min: 0, max: 0.6, step: 0.02, unit: "" },
  { key: "coreHeat", label: "Core heat", min: 0, max: 1, step: 0.05, unit: "", format: (v) => `${Math.round(v * 100)}%` },
  { key: "pulseGlow", label: "Pulse glow", min: 0, max: 1, step: 0.05, unit: "", format: (v) => `${Math.round(v * 100)}%` },
];

export function readStoredCtaGridSettings(): CtaGridSettings {
  if (typeof window === "undefined") return CTA_GRID_DEFAULTS;
  try {
    const raw = window.localStorage.getItem(CTA_GRID_STORAGE_KEY);
    if (!raw) return CTA_GRID_DEFAULTS;
    return { ...CTA_GRID_DEFAULTS, ...(JSON.parse(raw) as Partial<CtaGridSettings>) };
  } catch {
    return CTA_GRID_DEFAULTS;
  }
}

type CtaGridTunerProps = {
  settings: CtaGridSettings;
  onChange: (next: CtaGridSettings) => void;
};

/**
 * Dev-only tab inside LandingMegaTunerHost for tuning the CTA eagle grid's
 * pattern, count, spacing, size, speed, and pulse duration.
 */
export function CtaGridTuner({ settings, onChange }: CtaGridTunerProps) {
  const [copied, setCopied] = useState(false);

  const update = <K extends keyof CtaGridSettings>(key: K, value: CtaGridSettings[K]) => {
    const next = { ...settings, [key]: value };
    onChange(next);
    try {
      window.localStorage.setItem(CTA_GRID_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage blocked; keep live state for this visit.
    }
  };

  const reset = () => {
    onChange(CTA_GRID_DEFAULTS);
    try {
      window.localStorage.removeItem(CTA_GRID_STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
  };

  const snippet = JSON.stringify(settings, null, 2);

  async function copy() {
    await navigator.clipboard.writeText(`export const CTA_GRID_DEFAULTS: CtaGridSettings = ${snippet};`);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  useRegisterTunerTab({
    id: CTA_GRID_STORAGE_KEY,
    label: "CTA Grid",
    order: 4,
    render: () => (
      <div>
        <div className="mb-3 flex flex-col gap-1.5">
          <span className="text-white/70">Grid type</span>
          <div className="grid grid-cols-3 gap-1.5">
            {PATTERN_OPTIONS.map((option) => {
              const active = settings.pattern === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => update("pattern", option.value)}
                  className={
                    active
                      ? "rounded-lg bg-white px-2 py-1.5 text-caption font-medium text-black"
                      : "rounded-lg border border-white/15 px-2 py-1.5 text-caption text-white/75 hover:bg-white/10"
                  }
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mb-3 flex flex-col gap-1.5">
          <span className="text-white/70">Pulse curve</span>
          <div className="grid grid-cols-3 gap-1.5">
            {CURVE_OPTIONS.map((option) => {
              const active = settings.pulseCurve === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => update("pulseCurve", option.value)}
                  className={
                    active
                      ? "rounded-lg bg-white px-2 py-1.5 text-caption font-medium text-black"
                      : "rounded-lg border border-white/15 px-2 py-1.5 text-caption text-white/75 hover:bg-white/10"
                  }
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-3">
          {CONTROLS.map((c) => (
            <label key={c.key} className="flex flex-col gap-1.5">
              <span className="flex justify-between text-white/70">
                {c.label}
                <span className="tabular-nums text-white">
                  {c.format ? c.format(settings[c.key]) : `${settings[c.key]}${c.unit}`}
                </span>
              </span>
              <input
                type="range"
                min={c.min}
                max={c.max}
                step={c.step}
                value={settings[c.key]}
                onChange={(event) => update(c.key, Number(event.target.value))}
                className="w-full accent-amber"
              />
            </label>
          ))}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          {COLOR_CONTROLS.map((c) => (
            <label key={c.key} className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-2.5 py-1.5">
              <span className="text-caption text-white/75">{c.label}</span>
              <input
                type="color"
                value={settings[c.key]}
                onChange={(event) => update(c.key, event.target.value)}
                aria-label={c.label}
                className="size-6 cursor-pointer rounded border border-white/15 bg-transparent p-0"
              />
            </label>
          ))}
        </div>

        <pre className="mt-3 rounded-lg bg-white/5 p-2.5 text-caption leading-[1.5] text-white/70">{snippet}</pre>

        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={copy}
            className="flex-1 rounded-full bg-white py-1.5 font-semibold text-black hover:opacity-90"
          >
            {copied ? "Copied" : "Copy config"}
          </button>
          <button
            type="button"
            onClick={reset}
            className="rounded-full border border-white/15 px-3 py-1.5 text-white/80 hover:bg-white/10"
          >
            Reset
          </button>
        </div>
        <p className="mt-2.5 text-caption leading-[1.45] text-white/45">
          Saved in this browser. Paste the copied config into cta-helix-grid.tsx to ship it.
        </p>
      </div>
    ),
  });

  return <LandingMegaTunerHost />;
}
