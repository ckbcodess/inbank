"use client";

/**
 * Success wave sandbox (`/sandbox/success-wave`): the real success screen (still eagle splash, then the wave into the
 * page and its check), with the distortion wave's timing, colour
 * gradient and feel open to tune. Changes apply on the next run ("Run wave", or Replay in the preview) and are kept in
 * this browser. "Copy settings" gives the object to bake into `lib/success-wave-settings.ts`. Development only.
 */

import { useEffect, useState, type ReactNode } from "react";
import { notFound } from "next/navigation";
import { useTheme } from "next-themes";
import { type WaveType } from "distortion-waves";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Switch } from "@/components/ui/switch";
import { PaymentSuccessScreen } from "@/components/payments/PaymentSuccessScreen";
import { SHOW_DEMO_TOOLS } from "@/lib/demo-tools";
import { switchTheme } from "@/lib/theme-transition";
import {
  SUCCESS_WAVE_DEFAULTS,
  WAVE_PRESETS,
  type SuccessWaveSettings,
  type WaveFeel,
} from "@/lib/success-wave-settings";

const KEY = "nibs-success-wave-sandbox-v2";
const MAX_STOPS = 7;

const FEEL_DIALS: { key: keyof WaveFeel; label: string; hint: string; min?: number; max?: number }[] = [
  { key: "pinch", label: "Pinch", hint: "How strongly the wave pulls and bends the page. Requires Refract page content." },
  { key: "pinchRadius", label: "Pinch radius", hint: "How wide an area the pinch bends. Requires Refract page content.", min: 0.25, max: 4 },
  { key: "ripple", label: "Ripple", hint: "The swell and coloured ring. Lower it to lose the ripple look" },
  { key: "fill", label: "Fill", hint: "How strongly the wave colours fill the screen", max: 1.5 },
  { key: "viscosity", label: "Viscosity", hint: "How long and soft the coloured trail flows behind the wave" },
  { key: "softness", label: "Softness", hint: "How blurred the front is" },
  { key: "sparkle", label: "Sparkle", hint: "How many particles fly off (3 for every 1 the package draws), and how big" },
  { key: "speed", label: "Speed", hint: "How fast the whole wave runs" },
];

function readSaved(): SuccessWaveSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<SuccessWaveSettings>;
    return {
      ...SUCCESS_WAVE_DEFAULTS,
      ...saved,
      // Pinch (the picture) is an experiment: a saved "on" from an earlier visit must not bring the picture back on load.
      palette: { ...SUCCESS_WAVE_DEFAULTS.palette, ...saved.palette },
      feel: { ...SUCCESS_WAVE_DEFAULTS.feel, ...saved.feel },
    };
  } catch {
    return SUCCESS_WAVE_DEFAULTS;
  }
}

export default function SuccessWaveSandboxPage() {
  if (!SHOW_DEMO_TOOLS) notFound();
  return <Sandbox />;
}

function Sandbox() {
  const { resolvedTheme, setTheme } = useTheme();
  const [settings, setSettings] = useState<SuccessWaveSettings | null>(null);
  const [runKey, setRunKey] = useState(0);
  const [fullPreview, setFullPreview] = useState(false);
  const [preset, setPreset] = useState<string>("Green");

  // Read after mount: the server has no localStorage.
  useEffect(() => {
    setSettings(readSaved());
  }, []);

  useEffect(() => {
    if (!settings) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch {
      // Storage blocked: the changes last for this visit only.
    }
  }, [settings]);

  if (!settings) return null;

  const set = (patch: Partial<SuccessWaveSettings>) => setSettings({ ...settings, ...patch });
  const setPalette = (patch: Partial<SuccessWaveSettings["palette"]>) => set({ palette: { ...settings.palette, ...patch } });
  const setFeel = (key: keyof WaveFeel, value: number) => set({ feel: { ...settings.feel, [key]: value } });
  const colors = settings.palette.colors;
  const run = () => setRunKey((k) => k + 1);

  function reset() {
    setSettings(SUCCESS_WAVE_DEFAULTS);
    setPreset("Green");
    try {
      localStorage.removeItem(KEY);
    } catch {
      // Nothing saved, or storage blocked.
    }
  }

  function copy() {
    void navigator.clipboard.writeText(`export const SUCCESS_WAVE_DEFAULTS: SuccessWaveSettings = ${JSON.stringify(settings, null, 2)};`).then(
      () => toast.success("Settings copied", { id: "sandbox-copy" }),
      () => toast.error("Could not copy", { id: "sandbox-copy" }),
    );
  }

  return (
    <div className="min-h-dvh bg-background text-foreground">
      {fullPreview && (
        <>
          <PaymentSuccessScreen
            key={`full-${runKey}`}
            title="Transfer successful!"
            message="You have moved GHS 500.00 to your Savings Account."
            onPrimaryAction={() => setFullPreview(false)}
            onSecondaryAction={() => setFullPreview(false)}
            secondaryActionLabel="Close"
            primaryActionLabel="Close"
            showSaveBeneficiary={false}
            waveSettings={settings}
            waveBounds="screen"
          />
          <Button type="button" variant="outline" size="md" onClick={() => setFullPreview(false)} className="fixed right-3 bottom-3 z-[70]">
            Close preview
          </Button>
        </>
      )}
      <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-8 px-3 py-6 sm:px-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-h2">Success wave sandbox</h1>
          <div className="flex flex-wrap gap-2">
            <SegmentedControl
              aria-label="Theme"
              value={resolvedTheme === "dark" ? "dark" : "light"}
              onChange={(v) => switchTheme(v as "light" | "dark", () => setTheme(v))}
              options={[
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
              ]}
            />
            <Button type="button" variant="outline" size="md" onClick={reset}>
              Reset
            </Button>
            <Button type="button" variant="outline" size="md" onClick={copy}>
              Copy settings
            </Button>
            <Button type="button" variant="outline" size="md" onClick={() => setFullPreview(true)}>
              Full screen preview
            </Button>
            <Button type="button" size="md" onClick={run}>
              Run wave
            </Button>
          </div>
        </header>

        <div className="grid items-start gap-10 md:grid-cols-[minmax(0,1fr)_360px]">
          <section aria-label="Preview" className="flex flex-col gap-3">
            <p className="text-caption text-muted-foreground">Changes apply on the next run. Run wave, or use Replay in the preview.</p>
            <PaymentSuccessScreen
              key={runKey}
              title="Transfer successful!"
              message="You have moved GHS 500.00 to your Savings Account."
              onPrimaryAction={() => {}}
              onSecondaryAction={() => {}}
              showSaveBeneficiary={false}
              waveSettings={settings}
              waveBounds="box"
            />
          </section>

          <aside aria-label="Wave settings" className="flex flex-col gap-8 md:max-h-[calc(100dvh-7rem)] md:overflow-y-auto md:pr-2">
            <Group title="Timing">
              <Toggle label="Wave on" checked={settings.enabled} onChange={(enabled) => set({ enabled })} />
              <Dial
                label="Eagle hold"
                hint="How long the still GCB eagle shows before the wave carries it into the success page"
                unit="ms"
                value={settings.holdMs}
                min={300}
                max={3000}
                step={50}
                onChange={(holdMs) => set({ holdMs })}
              />
            </Group>

            <Group title="Start">
              <SegmentedControl
                aria-label="Start from"
                value={settings.origin.mode}
                onChange={(v) => set({ origin: { ...settings.origin, mode: v as "badge" | "point" } })}
                options={[
                  { value: "badge", label: "Eagle" },
                  { value: "point", label: "Point" },
                ]}
              />
              {settings.origin.mode === "point" && (
                <>
                  <button
                    type="button"
                    aria-label="Pick where the wave starts"
                    onClick={(e) => {
                      const r = e.currentTarget.getBoundingClientRect();
                      set({
                        origin: {
                          ...settings.origin,
                          x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
                          y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
                        },
                      });
                    }}
                    className="relative h-28 w-full cursor-crosshair rounded-xl border border-border bg-field"
                  >
                    <span
                      aria-hidden="true"
                      className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary ring-2 ring-background"
                      style={{ left: `${settings.origin.x * 100}%`, top: `${settings.origin.y * 100}%` }}
                    />
                  </button>
                  <Dial
                    label="Across"
                    unit="%"
                    display={Math.round(settings.origin.x * 100)}
                    value={settings.origin.x}
                    min={0}
                    max={1}
                    step={0.01}
                    onChange={(x) => set({ origin: { ...settings.origin, x } })}
                  />
                  <Dial
                    label="Down"
                    unit="%"
                    display={Math.round(settings.origin.y * 100)}
                    value={settings.origin.y}
                    min={0}
                    max={1}
                    step={0.01}
                    onChange={(y) => set({ origin: { ...settings.origin, y } })}
                  />
                </>
              )}
            </Group>

            <Group title="Shape">
              <Toggle label="Refract page content" checked={settings.bend} onChange={(bend) => set({ bend })} />
              <SegmentedControl
                aria-label="Wave type"
                value={settings.type}
                onChange={(v) => set({ type: v as WaveType })}
                options={[
                  { value: "vertical", label: "Vertical" },
                  { value: "horizontal", label: "Horizontal" },
                  { value: "center", label: "Center" },
                ]}
              />
              <Dial
                label="Radius"
                hint="How far the wave follows rounded edges in the preview."
                unit="px"
                value={settings.radius}
                min={0}
                max={180}
                step={1}
                onChange={(radius) => set({ radius })}
              />
              <Dial
                label="Squeeze angle"
                hint="How much the wave front leans toward its focus."
                unit="°"
                display={Math.round(settings.squeezeAngle * 0.45 * (180 / Math.PI))}
                value={settings.squeezeAngle}
                min={0}
                max={1}
                step={0.01}
                onChange={(squeezeAngle) => set({ squeezeAngle })}
              />
            </Group>

            <Group title="Colours">
              <div className="flex flex-col gap-2">
                <span className="text-caption text-muted-foreground">Start from a preset</span>
                <SegmentedControl
                  aria-label="Preset"
                  value={preset}
                  onChange={(name) => {
                    setPreset(name);
                    setPalette(WAVE_PRESETS[name]);
                  }}
                  options={Object.keys(WAVE_PRESETS).map((name) => ({ value: name, label: name }))}
                />
              </div>

              <div
                aria-hidden="true"
                className="h-3 rounded-full"
                style={{ background: `linear-gradient(90deg, ${colors.join(", ")})` }}
              />

              <div className="flex flex-col gap-2">
                <span className="text-caption text-muted-foreground">Gradient, in order along the front</span>
                {colors.map((c, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <ColourInput value={c} label={`Colour ${i + 1}`} onChange={(v) => setPalette({ colors: colors.map((x, j) => (j === i ? v : x)) })} />
                    <Button
                      type="button"
                      variant="ghost"
                      size="md"
                      disabled={colors.length <= 1}
                      onClick={() => setPalette({ colors: colors.filter((_, j) => j !== i) })}
                    >
                      Remove
                    </Button>
                  </div>
                ))}
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    disabled={colors.length >= MAX_STOPS}
                    onClick={() => setPalette({ colors: [...colors, colors[colors.length - 1] ?? "#35BA00"] })}
                  >
                    Add colour
                  </Button>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-caption text-muted-foreground">Edges</span>
                <ColourInput value={settings.palette.ahead} label="Leading edge" onChange={(v) => setPalette({ ahead: v })} />
                <ColourInput value={settings.palette.behind} label="Trailing edge" onChange={(v) => setPalette({ behind: v })} />
              </div>
            </Group>

            <Group title="Feel">
              {FEEL_DIALS.map((d) => (
                <Dial
                  key={d.key}
                  label={d.label}
                  hint={d.hint}
                  unit="%"
                  display={Math.round(settings.feel[d.key] * 100)}
                  value={settings.feel[d.key]}
                  min={d.min ?? 0}
                  max={d.max ?? 2}
                  step={0.05}
                  onChange={(v) => setFeel(d.key, v)}
                />
              ))}
            </Group>
          </aside>
        </div>
      </div>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-h4">{title}</h2>
      <div className="flex flex-col gap-4">{children}</div>
    </section>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between text-body">
      <span>{label}</span>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </div>
  );
}

function ColourInput({ value, label, onChange }: { value: string; label: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 text-body">
      <span>{label}</span>
      <span className="flex items-center gap-2">
        <span className="tabular text-caption text-muted-foreground">{value.toUpperCase()}</span>
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label={label}
          className="size-9 cursor-pointer rounded-lg border border-border bg-transparent p-0.5"
        />
      </span>
    </label>
  );
}

function Dial({
  label,
  hint,
  unit,
  value,
  display,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  hint?: string;
  unit: string;
  value: number;
  display?: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  const decimals = step < 1 ? (String(step).split(".")[1]?.length ?? 0) : 0;
  return (
    <label className="flex flex-col gap-1">
      <span className="flex items-center justify-between text-caption text-muted-foreground">
        <span title={hint}>{label}</span>
        <span className="tabular text-foreground">
          {display ?? Number(value.toFixed(decimals))} {unit}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[var(--primary)]"
      />
    </label>
  );
}
