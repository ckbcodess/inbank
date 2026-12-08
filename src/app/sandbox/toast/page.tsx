"use client";

/**
 * Toast sandbox (`/sandbox/toast`): fire each kind of toast and tune how they behave. Edits apply while this page is
 * open and are kept in this browser; "Copy settings" gives the object to bake into `lib/toast-settings.ts`.
 * Development only.
 */

import { useEffect, useState } from "react";
import { notFound } from "next/navigation";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { SHOW_DEMO_TOOLS } from "@/lib/demo-tools";
import { switchTheme } from "@/lib/theme-transition";
import { TOAST_DEFAULTS, setToastOverride, type ToastSettings } from "@/lib/toast-settings";

const KEY = "nibs-toast-sandbox";

const SAMPLES: { label: string; fire: () => void }[] = [
  { label: "Plain", fire: () => toast("Statement is being prepared") },
  { label: "Success", fire: () => toast.success("Beneficiary saved") },
  { label: "Error", fire: () => toast.error("Could not copy") },
  { label: "Info", fire: () => toast.info("Nothing changed yet") },
  { label: "Warning", fire: () => toast.warning("Your card expires this month") },
  { label: "With description", fire: () => toast.success("Report sent", { description: "Case reference GCB-48213." }) },
  { label: "Undo", fire: () => toast("Card blocked", { action: { label: "Undo", onClick: () => toast.success("Card unblocked") } }) },
  {
    label: "New device",
    fire: () =>
      toast("New device login", {
        description: "Chrome on Windows. Not you?",
        duration: 15_000,
        action: { label: "Change password", onClick: () => {} },
      }),
  },
  {
    label: "Long text",
    fire: () =>
      toast("A much longer title, to see how a toast wraps when there is plenty to say", {
        description: "And a description that carries on for a second and a third line, beside an action button.",
        action: { label: "View details", onClick: () => {} },
      }),
  },
  { label: "Same id (replaces)", fire: () => toast.success(`Copied at ${new Date().toLocaleTimeString()}`, { id: "sandbox-same" }) },
  {
    label: "Loading, then done",
    fire: () => {
      toast.promise(new Promise((resolve) => setTimeout(resolve, 2000)), { loading: "Sending", success: "Sent", error: "Not sent" });
    },
  },
];

export default function ToastSandboxPage() {
  if (!SHOW_DEMO_TOOLS) notFound();
  return <Sandbox />;
}

function readSaved(): ToastSettings {
  try {
    return { ...TOAST_DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<ToastSettings>) };
  } catch {
    return TOAST_DEFAULTS;
  }
}

function Sandbox() {
  const { resolvedTheme, setTheme } = useTheme();
  const [settings, setSettings] = useState<ToastSettings | null>(null);

  // Read after mount: the server has no localStorage.
  useEffect(() => {
    setSettings(readSaved());
    return () => setToastOverride(null);
  }, []);

  useEffect(() => {
    if (!settings) return;
    setToastOverride(settings);
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch {
      // Storage blocked: the changes last for this visit only.
    }
  }, [settings]);

  if (!settings) return null;

  const set = (patch: Partial<ToastSettings>) => setSettings({ ...settings, ...patch });
  const theme = resolvedTheme === "dark" ? "dark" : "light";

  function copy() {
    void navigator.clipboard.writeText(`export const TOAST_DEFAULTS: ToastSettings = ${JSON.stringify(settings, null, 2)};`).then(
      () => toast.success("Settings copied", { id: "sandbox-copy" }),
      () => toast.error("Could not copy", { id: "sandbox-copy" }),
    );
  }

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <div className="mx-auto flex w-full max-w-[960px] flex-col gap-10 px-3 py-6 sm:px-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-h2">Toast sandbox</h1>
          <SegmentedControl
            aria-label="Theme"
            value={theme}
            onChange={(v) => switchTheme(v as "light" | "dark", () => setTheme(v))}
            options={[
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
            ]}
          />
        </header>

        <div className="grid items-start gap-10 md:grid-cols-[minmax(0,1fr)_320px]">
          <section className="flex flex-col gap-3">
            <h2 className="text-h4">Fire a toast</h2>
            <div className="flex flex-wrap gap-2">
              {SAMPLES.map((sample) => (
                <Button key={sample.label} type="button" variant="outline" size="md" onClick={sample.fire}>
                  {sample.label}
                </Button>
              ))}
              <Button type="button" variant="ghost" size="md" onClick={() => toast.dismiss()}>
                Dismiss all
              </Button>
            </div>
          </section>

          <aside aria-label="Toast settings" className="flex flex-col gap-4">
            <label className="flex flex-col gap-2 text-caption font-medium">
              Position
              <select
                value={settings.position}
                onChange={(e) => set({ position: e.target.value as ToastSettings["position"] })}
                className="field-surface h-9 rounded-lg bg-field px-2 text-body"
              >
                {["top-left", "top-center", "top-right", "bottom-left", "bottom-center", "bottom-right"].map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>

            <Choice label="Close button" value={settings.closeButton ? "on" : "off"} options={["on", "off"]} onChange={(v) => set({ closeButton: v === "on" })} />
            <Choice label="Close placement" value={settings.closePlacement} options={["inside", "corner"]} onChange={(v) => set({ closePlacement: v as ToastSettings["closePlacement"] })} />
            <Choice label="Action placement" value={settings.actionPlacement} options={["beside", "below"]} onChange={(v) => set({ actionPlacement: v as ToastSettings["actionPlacement"] })} />
            <Choice label="Stack" value={settings.expand ? "expanded" : "stacked"} options={["stacked", "expanded"]} onChange={(v) => set({ expand: v === "expanded" })} />
            <Choice label="Rich colours" value={settings.richColors ? "on" : "off"} options={["off", "on"]} onChange={(v) => set({ richColors: v === "on" })} />

            <Slider label="Duration" unit="ms" value={settings.duration} min={1000} max={15000} step={500} onChange={(v) => set({ duration: v })} />
            <Slider label="Visible at once" unit="" value={settings.visibleToasts} min={1} max={6} onChange={(v) => set({ visibleToasts: v })} />
            <Slider label="Width" unit="px" value={settings.width} min={280} max={480} step={4} onChange={(v) => set({ width: v })} />
            <Slider label="Gap" unit="px" value={settings.gap} min={4} max={32} step={2} onChange={(v) => set({ gap: v })} />
            <Slider label="Edge offset" unit="px" value={settings.offset} min={8} max={64} step={4} onChange={(v) => set({ offset: v })} />

            <div className="flex gap-2">
              <Button type="button" size="md" className="flex-1" onClick={copy}>
                Copy settings
              </Button>
              <Button type="button" size="md" variant="outline" onClick={() => setSettings(TOAST_DEFAULTS)}>
                Reset all
              </Button>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

function Choice({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (value: string) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-caption font-medium">{label}</span>
      <SegmentedControl
        aria-label={label}
        value={value}
        onChange={onChange}
        options={options.map((o) => ({ value: o, label: o[0].toUpperCase() + o.slice(1) }))}
        fullWidth
      />
    </div>
  );
}

function Slider({
  label,
  unit,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex flex-col gap-2 text-caption font-medium">
      <span className="flex justify-between">
        {label}
        <span className="tabular text-muted-foreground">
          {value} {unit}
        </span>
      </span>
      <input type="range" value={value} min={min} max={max} step={step} onChange={(e) => onChange(Number(e.target.value))} className="h-1 w-full cursor-pointer accent-primary" />
    </label>
  );
}
