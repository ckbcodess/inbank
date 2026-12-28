"use client";

import { useState } from "react";
import { DEFAULT_FLUID_CONFIG, type FluidConfig, type FluidQuality } from "./cta-vortex";
import { LandingMegaTunerHost, useRegisterTunerTab } from "./landing-mega-tuner";

type CtaFluidTunerProps = {
  config: FluidConfig;
  onChange: (next: FluidConfig) => void;
  onRandomSplats: () => void;
  onReset: () => void;
  /** Tab order inside the shared LandingMegaTunerHost. */
  slot?: number;
};

type SliderRowProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
};

function SliderRow({ label, value, min, max, step, onChange }: SliderRowProps) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex justify-between text-white/70">
        {label}
        <span className="text-white tabular-nums">{value}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-amber"
      />
    </label>
  );
}

type ToggleRowProps = {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
};

function ToggleRow({ label, checked, onChange }: ToggleRowProps) {
  return (
    <label className="flex cursor-pointer items-center justify-between text-white/80 hover:text-white">
      <span>{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-3.5 cursor-pointer accent-amber"
      />
    </label>
  );
}

export function CtaFluidTuner({ config, onChange, onRandomSplats, onReset, slot = 3 }: CtaFluidTunerProps) {
  const [bloomOpen, setBloomOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const set = <K extends keyof FluidConfig>(key: K, value: FluidConfig[K]) => {
    onChange({ ...config, [key]: value });
  };

  async function copyConfig() {
    await navigator.clipboard.writeText(JSON.stringify(config, null, 2));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  useRegisterTunerTab({
    id: "cta-fluid-tuner",
    label: "Fluid",
    order: slot,
    render: () => (
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 text-white/70">
            <span>Quality</span>
            <select
              value={config.quality}
              onChange={(e) => set("quality", e.target.value as FluidQuality)}
              className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-white outline-none"
            >
              <option value="high" className="bg-[#111]">high</option>
              <option value="medium" className="bg-[#111]">medium</option>
              <option value="low" className="bg-[#111]">low</option>
              <option value="very low" className="bg-[#111]">very low</option>
            </select>
          </label>

          <label className="flex flex-col gap-1 text-white/70">
            <span>Sim res</span>
            <select
              value={config.simResolution}
              onChange={(e) => set("simResolution", Number(e.target.value) as FluidConfig["simResolution"])}
              className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-white outline-none"
            >
              <option value={32} className="bg-[#111]">32</option>
              <option value={64} className="bg-[#111]">64</option>
              <option value={128} className="bg-[#111]">128</option>
              <option value={256} className="bg-[#111]">256</option>
            </select>
          </label>
        </div>

        <SliderRow label="Density diffusion" value={config.densityDiffusion} min={0} max={4} step={0.05} onChange={(v) => set("densityDiffusion", v)} />
        <SliderRow label="Velocity diffusion" value={config.velocityDiffusion} min={0} max={4} step={0.05} onChange={(v) => set("velocityDiffusion", v)} />
        <SliderRow label="Pressure" value={config.pressure} min={0} max={1} step={0.01} onChange={(v) => set("pressure", v)} />
        <SliderRow label="Vorticity" value={config.vorticity} min={0} max={60} step={1} onChange={(v) => set("vorticity", v)} />
        <SliderRow label="Splat radius" value={config.splatRadius} min={0.05} max={1} step={0.01} onChange={(v) => set("splatRadius", v)} />
        <SliderRow label="Splat force" value={config.splatForce} min={1000} max={12000} step={200} onChange={(v) => set("splatForce", v)} />

        <div className="flex flex-col gap-2 border-t border-white/10 pt-2.5">
          <ToggleRow label="Shading" checked={config.shading} onChange={(v) => set("shading", v)} />
          <ToggleRow label="Colorful" checked={config.colorful} onChange={(v) => set("colorful", v)} />
          <ToggleRow label="Paused" checked={config.paused} onChange={(v) => set("paused", v)} />
        </div>

        <button
          type="button"
          onClick={onRandomSplats}
          className="w-full rounded-full border border-white/15 py-1.5 font-medium text-white/90 hover:bg-white/10"
        >
          Random splats
        </button>

        <div className="border-t border-white/10 pt-2.5">
          <button
            type="button"
            onClick={() => setBloomOpen((v) => !v)}
            className="flex w-full items-center justify-between text-white/80 hover:text-white"
          >
            <span className="font-medium">Bloom</span>
            <span>{bloomOpen ? "▾" : "▸"}</span>
          </button>
          {bloomOpen ? (
            <div className="mt-2.5 flex flex-col gap-3">
              <ToggleRow label="Enabled" checked={config.bloomEnabled} onChange={(v) => set("bloomEnabled", v)} />
              <SliderRow label="Intensity" value={config.bloomIntensity} min={0} max={2} step={0.05} onChange={(v) => set("bloomIntensity", v)} />
              <SliderRow label="Threshold" value={config.bloomThreshold} min={0} max={1} step={0.02} onChange={(v) => set("bloomThreshold", v)} />
            </div>
          ) : null}
        </div>

        <div className="mt-1 flex gap-2">
          <button type="button" onClick={copyConfig} className="flex-1 rounded-full bg-white py-1.5 font-semibold text-black hover:opacity-90">
            {copied ? "Copied" : "Copy JSON"}
          </button>
          <button
            type="button"
            onClick={() => {
              onReset();
              onChange({ ...DEFAULT_FLUID_CONFIG });
            }}
            className="rounded-full border border-white/15 px-3 py-1.5 text-white/80 hover:bg-white/10"
          >
            Reset
          </button>
        </div>
      </div>
    ),
  });

  return <LandingMegaTunerHost />;
}
