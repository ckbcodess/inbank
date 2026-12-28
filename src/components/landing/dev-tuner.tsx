"use client";

import { useEffect, useState } from "react";
import { LandingMegaTunerHost, useRegisterTunerTab } from "./landing-mega-tuner";

/**
 * Development-only panel that sets CSS variables live and remembers them in
 * localStorage. "Copy CSS" gives the values to paste into .landing-site in
 * landing.css, which is what production uses. Renders as a tab inside the
 * shared LandingMegaTunerHost pill.
 */

export type TunerControl = {
  /** CSS variable this slider sets, e.g. "--fold-x". */
  name: string;
  label: string;
  min: number;
  max: number;
  step: number;
  /** Unit written into the variable ("%", "px", "" for a plain number). */
  unit: string;
  initial: number;
};

type Props = {
  title: string;
  storageKey: string;
  controls: readonly TunerControl[];
  note?: string;
  /** Tab ordering in the mega tuner (0 = first). */
  slot?: number;
};

const readStored = (key: string, controls: readonly TunerControl[]) => {
  const base = Object.fromEntries(controls.map((c) => [c.name, c.initial]));
  if (typeof window === "undefined") return base;
  try {
    return { ...base, ...JSON.parse(window.localStorage.getItem(key) ?? "{}") } as Record<string, number>;
  } catch {
    return base;
  }
};

export function DevTuner({ title, storageKey, controls, note, slot = 0 }: Props) {
  const [values, setValues] = useState<Record<string, number>>(() => readStored(storageKey, controls));
  const [copied, setCopied] = useState(false);

  const toCss = () => controls.map((c) => `${c.name}: ${values[c.name]}${c.unit};`).join("\n");

  useEffect(() => {
    // landing.css defines these defaults on `.landing-site`, so writing to `<html>` would be shadowed.
    const target = document.querySelector<HTMLElement>(".landing-site") ?? document.documentElement;
    for (const c of controls) target.style.setProperty(c.name, `${values[c.name]}${c.unit}`);
    window.localStorage.setItem(storageKey, JSON.stringify(values));
  }, [values, controls, storageKey]);

  async function copy() {
    await navigator.clipboard.writeText(toCss());
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  function reset() {
    window.localStorage.removeItem(storageKey);
    setValues(Object.fromEntries(controls.map((c) => [c.name, c.initial])));
  }

  useRegisterTunerTab({
    id: storageKey,
    label: title,
    order: slot,
    render: () => (
      <div>
        <div className="flex flex-col gap-3">
          {controls.map((c) => (
            <label key={c.name} className="flex flex-col gap-1.5">
              <span className="flex justify-between text-white/70">
                {c.label}
                <span className="text-white tabular-nums">
                  {values[c.name]}
                  {c.unit || "×"}
                </span>
              </span>
              <input
                type="range"
                min={c.min}
                max={c.max}
                step={c.step}
                value={values[c.name]}
                onChange={(event) => setValues((v) => ({ ...v, [c.name]: Number(event.target.value) }))}
                className="w-full accent-amber"
              />
            </label>
          ))}
        </div>

        <pre className="mt-3 rounded-lg bg-white/5 p-2.5 text-caption leading-[1.5] text-white/70">{toCss()}</pre>

        <div className="mt-3 flex gap-2">
          <button type="button" onClick={copy} className="flex-1 rounded-full bg-white py-1.5 font-semibold text-black hover:opacity-90">
            {copied ? "Copied" : "Copy CSS"}
          </button>
          <button type="button" onClick={reset} className="rounded-full border border-white/15 px-3 py-1.5 text-white/80 hover:bg-white/10">
            Reset
          </button>
        </div>
        {note ? <p className="mt-2.5 text-caption leading-[1.45] text-white/45">{note}</p> : null}
      </div>
    ),
  });

  return <LandingMegaTunerHost />;
}
