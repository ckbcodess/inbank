"use client";

import { useEffect, useState } from "react";

/**
 * Development-only panel that sets CSS variables live and remembers them in
 * localStorage. "Copy CSS" gives the values to paste into :root in globals.css,
 * which is what production uses. Render it only in `next dev`.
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
  /** Stack several tuners: 0 is the bottom-most button. */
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
  const [open, setOpen] = useState(false);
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

  return (
    <div className="fixed right-4 z-[60] font-sans text-caption text-white" style={{ bottom: `${16 + slot * 48}px` }}>
      {open ? (
        <div className="w-72 rounded-2xl border border-white/10 bg-[#111]/90 p-4 shadow-2xl backdrop-blur-xl">
          <div className="mb-3 flex items-center justify-between">
            <p className="font-semibold">{title}</p>
            <button type="button" onClick={() => setOpen(false)} className="rounded-md px-2 py-0.5 text-white/60 hover:bg-white/10 hover:text-white">
              Close
            </button>
          </div>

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
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-full border border-white/10 bg-[#111]/85 px-3.5 py-2 font-semibold shadow-lg backdrop-blur-xl hover:bg-[#222]"
        >
          {title} tuner
        </button>
      )}
    </div>
  );
}
