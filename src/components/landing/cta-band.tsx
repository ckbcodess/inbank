"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { SUPPORT_PHONE, SUPPORT_TEL } from "@/content/landing";
import { SHOW_DEMO_TOOLS } from "@/lib/demo-tools";
import { CtaFluidTuner } from "./cta-fluid-tuner";
import { CtaVortex, DEFAULT_FLUID_CONFIG, type FluidConfig } from "./cta-vortex";

const STORAGE_KEY = "nibs:cta-fluid-config";

type CtaBandProps = {
  /** Kept optional for callers still passing the legacy pattern asset path. */
  pattern?: string;
  getStartedHref: string;
  loginHref: string;
};

/**
 * "Banking that puts you in control." Calm dark band powered by a movement-driven
 * WebGL Navier-Stokes fluid simulation with no square glass/pattern overlay.
 */
export function CtaBand({ getStartedHref, loginHref }: CtaBandProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const [config, setConfig] = useState<FluidConfig>(DEFAULT_FLUID_CONFIG);
  const [splatSignal, setSplatSignal] = useState(0);

  useEffect(() => {
    if (!SHOW_DEMO_TOOLS) return;
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) setConfig((prev) => ({ ...prev, ...JSON.parse(saved) }));
    } catch {
      // Ignore malformed stored values.
    }
  }, []);

  const updateConfig = (next: FluidConfig) => {
    setConfig(next);
    if (SHOW_DEMO_TOOLS) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors.
      }
    }
  };

  const resetConfig = () => {
    if (SHOW_DEMO_TOOLS) {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore storage errors.
      }
    }
  };

  return (
    <section
      ref={sectionRef}
      aria-labelledby="cta-title"
      className="relative isolate h-[400px] w-full overflow-hidden bg-[#090402] [contain:layout_paint]"
    >
      {/* Movement-driven WebGL Navier-Stokes fluid simulation — no glass/pattern overlay. */}
      <CtaVortex containerRef={sectionRef} config={config} splatSignal={splatSignal} />

      <div className="relative z-10 flex h-full flex-col items-center justify-center px-5 text-center">
        <h2
          id="cta-title"
          className="max-w-[40rem] text-h2 text-balance text-white"
        >
          Banking that puts you in control.
        </h2>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-8">
          <Link
            href={getStartedHref}
            className="press cta-btn cta-btn-dark inline-flex h-12 items-center justify-center rounded-full px-7 text-button focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <span className="cta-btn-label">Get started</span>
            <span aria-hidden className="cta-btn-arrow">→</span>
          </Link>
          <Link
            href={loginHref}
            className="press cta-btn cta-btn-light inline-flex h-12 items-center justify-center rounded-full px-7 text-button focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <span className="cta-btn-label">Log in</span>
            <span aria-hidden className="cta-btn-arrow">→</span>
          </Link>
        </div>
        <p className="pt-6 text-small text-white/80">
          <span className="font-semibold text-white">Need assistance?</span> For further assistance with GCB Internet Banking, contact us on{" "}
          <a
            href={SUPPORT_TEL}
            className="tabular font-semibold text-white underline decoration-white/50 underline-offset-4 transition-[color,text-decoration-color] duration-150 hover:text-[#f9c632] hover:decoration-[#f9c632] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {SUPPORT_PHONE}
          </a>
          .
        </p>
      </div>

      {SHOW_DEMO_TOOLS ? (
        <CtaFluidTuner
          config={config}
          onChange={updateConfig}
          onRandomSplats={() => setSplatSignal((n) => n + 1)}
          onReset={resetConfig}
        />
      ) : null}
    </section>
  );
}
