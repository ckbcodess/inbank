"use client";

import { useState, useSyncExternalStore } from "react";
import {
  resetStudioLights,
  updateStudioLightSection,
  useStudioLights,
  type StudioTheme,
} from "./studio-lights-store";

type TabId = "backGlow" | "rim" | "key" | "fill" | "boxScreen";

const TABS: { id: TabId; label: string }[] = [
  { id: "backGlow", label: "Back Glow" },
  { id: "rim", label: "Rim" },
  { id: "key", label: "Key" },
  { id: "fill", label: "Fill" },
  { id: "boxScreen", label: "Box" },
];

function useActiveTheme(): StudioTheme {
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

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="flex justify-between text-white/70">
        {label}
        <span className="text-white tabular-nums">{Number(value.toFixed(2))}</span>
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

/**
 * Dev-only live 3D studio light positioner for the Personal hero scene.
 * Lets you move Key, Fill, Back Rim, Behind-Platform Glow, and Box Screen lights in real time,
 * toggle 3D position gizmos in the canvas, and copy the JSON values to ship.
 */
export function StudioLightsTuner({ slot = 2 }: { slot?: number }) {
  const theme = useActiveTheme();
  const cfg = useStudioLights(theme);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<TabId>("backGlow");
  const [copied, setCopied] = useState(false);

  async function copyConfig() {
    const out = JSON.stringify({ [theme]: cfg }, null, 2);
    await navigator.clipboard.writeText(out);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="fixed right-4 z-[60] font-sans text-caption text-white" style={{ bottom: `${16 + slot * 48}px` }}>
      {open ? (
        <div className="w-80 rounded-2xl border border-white/10 bg-[#111]/92 p-4 shadow-2xl backdrop-blur-xl">
          <div className="mb-3 flex items-center justify-between">
            <p className="font-semibold">Lights ({theme})</p>
            <div className="flex items-center gap-2.5">
              <label className="flex cursor-pointer items-center gap-1 text-white/75">
                <input
                  type="checkbox"
                  checked={cfg.holdCoin}
                  onChange={(e) => updateStudioLightSection(theme, "holdCoin", e.target.checked)}
                  className="accent-amber"
                />
                Coin
              </label>
              <label className="flex cursor-pointer items-center gap-1 text-white/75">
                <input
                  type="checkbox"
                  checked={cfg.showMarkers}
                  onChange={(e) => updateStudioLightSection(theme, "showMarkers", e.target.checked)}
                  className="accent-amber"
                />
                Gizmos
              </label>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-md px-2 py-0.5 text-white/60 hover:bg-white/10 hover:text-white"
              >
                Close
              </button>
            </div>
          </div>

          <div className="mb-3 grid grid-cols-5 gap-1 rounded-lg bg-white/5 p-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`rounded-md py-1 text-caption font-medium transition ${
                  tab === t.id ? "bg-white text-black" : "text-white/70 hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2.5">
            {tab === "backGlow" ? (
              <>
                <SliderRow label="X (left / right)" value={cfg.backGlow.x} min={-8} max={8} step={0.05} onChange={(x) => updateStudioLightSection(theme, "backGlow", { x })} />
                <SliderRow label="Y (down / up)" value={cfg.backGlow.y} min={-2} max={5} step={0.05} onChange={(y) => updateStudioLightSection(theme, "backGlow", { y })} />
                <SliderRow label="Z (back / front)" value={cfg.backGlow.z} min={-10} max={2} step={0.05} onChange={(z) => updateStudioLightSection(theme, "backGlow", { z })} />
                <SliderRow label="Light intensity" value={cfg.backGlow.pointIntensity} min={0} max={25} step={0.25} onChange={(pointIntensity) => updateStudioLightSection(theme, "backGlow", { pointIntensity })} />
                <SliderRow label="Light reach" value={cfg.backGlow.distance} min={1} max={14} step={0.2} onChange={(distance) => updateStudioLightSection(theme, "backGlow", { distance })} />
                <SliderRow label="Halo opacity" value={cfg.backGlow.haloOpacity} min={0} max={1.5} step={0.02} onChange={(haloOpacity) => updateStudioLightSection(theme, "backGlow", { haloOpacity })} />
                <SliderRow label="Halo scale" value={cfg.backGlow.haloScale} min={0.3} max={2.2} step={0.05} onChange={(haloScale) => updateStudioLightSection(theme, "backGlow", { haloScale })} />
                <label className="flex items-center justify-between text-white/70">
                  Color
                  <input
                    type="color"
                    value={cfg.backGlow.color}
                    onChange={(e) => updateStudioLightSection(theme, "backGlow", { color: e.target.value })}
                    className="h-6 w-12 cursor-pointer rounded border border-white/15 bg-transparent"
                  />
                </label>
              </>
            ) : null}

            {tab === "rim" || tab === "key" || tab === "fill" ? (
              <>
                <SliderRow label="X (left / right)" value={cfg[tab].x} min={-12} max={12} step={0.1} onChange={(x) => updateStudioLightSection(theme, tab, { x })} />
                <SliderRow label="Y (down / up)" value={cfg[tab].y} min={-2} max={12} step={0.1} onChange={(y) => updateStudioLightSection(theme, tab, { y })} />
                <SliderRow label="Z (back / front)" value={cfg[tab].z} min={-12} max={12} step={0.1} onChange={(z) => updateStudioLightSection(theme, tab, { z })} />
                <SliderRow label="Intensity" value={cfg[tab].intensity} min={0} max={6} step={0.05} onChange={(intensity) => updateStudioLightSection(theme, tab, { intensity })} />
                <label className="flex items-center justify-between text-white/70">
                  Color
                  <input
                    type="color"
                    value={cfg[tab].color}
                    onChange={(e) => updateStudioLightSection(theme, tab, { color: e.target.value })}
                    className="h-6 w-12 cursor-pointer rounded border border-white/15 bg-transparent"
                  />
                </label>
              </>
            ) : null}

            {tab === "boxScreen" ? (
              <>
                <SliderRow label="X (left / right)" value={cfg.boxScreen.x} min={-8} max={8} step={0.05} onChange={(x) => updateStudioLightSection(theme, "boxScreen", { x })} />
                <SliderRow label="Y (down / up)" value={cfg.boxScreen.y} min={0} max={10} step={0.05} onChange={(y) => updateStudioLightSection(theme, "boxScreen", { y })} />
                <SliderRow label="Z (back / front)" value={cfg.boxScreen.z} min={-2} max={10} step={0.05} onChange={(z) => updateStudioLightSection(theme, "boxScreen", { z })} />
                <SliderRow label="Width" value={cfg.boxScreen.halfW} min={0.4} max={5} step={0.05} onChange={(halfW) => updateStudioLightSection(theme, "boxScreen", { halfW })} />
                <SliderRow label="Height" value={cfg.boxScreen.halfH} min={0.4} max={4} step={0.05} onChange={(halfH) => updateStudioLightSection(theme, "boxScreen", { halfH })} />
                <SliderRow label="Glass strength" value={cfg.boxScreen.strength} min={0} max={0.4} step={0.005} onChange={(strength) => updateStudioLightSection(theme, "boxScreen", { strength })} />
              </>
            ) : null}
          </div>

          <div className="mt-3.5 flex gap-2">
            <button type="button" onClick={copyConfig} className="flex-1 rounded-full bg-white py-1.5 font-semibold text-black hover:opacity-90">
              {copied ? "Copied JSON" : "Copy JSON"}
            </button>
            <button
              type="button"
              onClick={() => resetStudioLights(theme)}
              className="rounded-full border border-white/15 px-3 py-1.5 text-white/80 hover:bg-white/10"
            >
              Reset
            </button>
          </div>
          <p className="mt-2 text-caption leading-[1.45] text-white/45">
            Saved per theme in this browser. Toggle Gizmos to see 3D light markers, then Copy JSON to ship.
          </p>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-full border border-white/10 bg-[#111]/85 px-3.5 py-2 font-semibold shadow-lg backdrop-blur-xl hover:bg-[#222]"
        >
          Lights tuner
        </button>
      )}
    </div>
  );
}
