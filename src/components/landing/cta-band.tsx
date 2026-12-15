"use client";

import { useEffect, useMemo, useRef } from "react";
import { ShaderEffect, type Shader } from "@figma/expressive-components";
import Link from "next/link";
import {
  manifest,
  render,
  setup,
} from "@/lib/custom-effects/CodeComponentId_8b149d5270f8d80ad8281db6fa72c4f467bb4ab2_417";

/**
 * Parameters of the "Pattern refraction" shader, as set in the frame except
 * iorDispersion: the frame's 20 split the colour channels and, under the
 * colour-dodge blend, left a green fringe. 0 keeps the refraction without it.
 */
const params = {
  iorDispersion: 0,
  frost: 0,
  centerHandle: { x: 50, y: 50, radius: 0, angle: 0 },
  amount: 58,
  patternType: 4,
  seamlessness: 16,
  pixelWrapMode: 1,
};

type CtaBandProps = { pattern: string; getStartedHref: string; loginHref: string };

/**
 * "Banking that puts you in control." Orange band whose line pattern is run
 * through Figma's Pattern refraction shader (WebGPU + HTML-in-Canvas). Where
 * the browser lacks those APIs, ShaderEffect shows the plain pattern instead.
 */
export function CtaBand({ pattern, getStartedHref, loginHref }: CtaBandProps) {
  const shaders = useMemo<Shader[]>(() => [{ setup, render, params, manifest }], []);
  const sectionRef = useRef<HTMLElement>(null);

  // Goo physics: each glow blob is pushed away from the pointer, harder the faster
  // it moves and the closer it passes, then springs back with a soft wobble and a
  // stretch along its motion. Mouse/pen only, off for reduced motion. The blobs'
  // slow drift is a CSS animation on `transform`; this writes `translate`/`scale`.
  useEffect(() => {
    const section = sectionRef.current;
    if (!section || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const blobs = Array.from(section.querySelectorAll<HTMLElement>(".cta-blob")).map((el) => ({
      el,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
    }));
    const pointer = { x: 0, y: 0, vx: 0, vy: 0, inside: false };
    let frame = 0;
    let last = 0;

    const tick = (now: number) => {
      const dt = Math.min((now - (last || now)) / 16.67, 3);
      last = now;
      let moving = false;
      for (const b of blobs) {
        if (pointer.inside) {
          const rect = b.el.getBoundingClientRect();
          const cx = rect.left + rect.width / 2 - b.x;
          const cy = rect.top + rect.height / 2 - b.y;
          const dx = cx + b.x - pointer.x;
          const dy = cy + b.y - pointer.y;
          const reach = Math.max(rect.width, rect.height) * 0.75;
          const falloff = Math.exp(-(dx * dx + dy * dy) / (reach * reach));
          const dist = Math.hypot(dx, dy) || 1;
          const speed = Math.hypot(pointer.vx, pointer.vy);
          // Pushed outward from the pointer and carried along its momentum.
          const push = falloff * (0.6 + speed * 0.08);
          b.vx += ((dx / dist) * push + pointer.vx * falloff * 0.05) * dt;
          b.vy += ((dy / dist) * push + pointer.vy * falloff * 0.05) * dt;
        }
        // Spring home, damped so it wobbles once or twice like goo.
        b.vx += -b.x * 0.012 * dt;
        b.vy += -b.y * 0.012 * dt;
        b.vx *= Math.pow(0.9, dt);
        b.vy *= Math.pow(0.9, dt);
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        const v = Math.hypot(b.vx, b.vy);
        const stretch = Math.min(v * 0.012, 0.35);
        const angle = Math.atan2(b.vy, b.vx);
        const sx = 1 + stretch * Math.abs(Math.cos(angle)) - stretch * 0.5 * Math.abs(Math.sin(angle));
        const sy = 1 + stretch * Math.abs(Math.sin(angle)) - stretch * 0.5 * Math.abs(Math.cos(angle));
        b.el.style.translate = `${b.x.toFixed(1)}px ${b.y.toFixed(1)}px`;
        b.el.style.scale = `${sx.toFixed(3)} ${sy.toFixed(3)}`;
        if (Math.abs(b.x) > 0.2 || Math.abs(b.y) > 0.2 || v > 0.05) moving = true;
      }
      pointer.vx *= 0.85;
      pointer.vy *= 0.85;
      frame = moving || pointer.inside ? requestAnimationFrame(tick) : 0;
      if (!frame) last = 0;
    };
    const start = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      if (pointer.inside) {
        pointer.vx = event.clientX - pointer.x;
        pointer.vy = event.clientY - pointer.y;
      }
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.inside = true;
      start();
    };
    const onLeave = () => {
      pointer.inside = false;
      start();
    };

    section.addEventListener("pointermove", onMove);
    section.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(frame);
      section.removeEventListener("pointermove", onMove);
      section.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <section ref={sectionRef} aria-labelledby="cta-title" className="relative isolate h-[400px] w-full overflow-hidden bg-[#070302]">
      {/*
        Lava-lamp glow under the pattern: deep red, orange and amber blobs that drift
        slowly. The colour-dodge pattern above lights up most where the glow is brightest.
      */}
      <div aria-hidden className="cta-lava pointer-events-none absolute inset-0">
        <span className="cta-blob cta-blob-1" />
        <span className="cta-blob cta-blob-2" />
        <span className="cta-blob cta-blob-3" />
        <span className="cta-blob cta-blob-4" />
      </div>
      {/*
        Pattern layer: fixed 1513 × 368 artwork, centred and scaled to cover the 400px band
        (1.09 covers the height up to 1650px wide; larger steps cover wider screens). It is made
        greyscale and overlay-blended, so it shades the glow below as texture and never adds a
        hue of its own (colour-dodge turned the shader's output green, and blew it out when grey).
      */}
      <div aria-hidden className="absolute top-1/2 left-1/2 h-[368px] w-[1513px] -translate-x-1/2 -translate-y-1/2 scale-[1.09] opacity-80 mix-blend-overlay grayscale min-[1650px]:scale-[1.28] min-[1930px]:scale-[1.72]">
        <div className="size-full -scale-y-100 rotate-180">
          <ShaderEffect shaders={shaders} width={1513} height={368} className="size-full">
            <div className="relative h-[368px] w-[1513px]">
              {/* eslint-disable-next-line @next/next/no-img-element -- rasterised into the shader's canvas, must be a plain img */}
              <img src={pattern} alt="" width={1513} height={368} className="absolute inset-0 block max-w-none" />
            </div>
          </ShaderEffect>
        </div>
      </div>

      {/* Sweeping stroke from the frame, anchored to the right edge. */}
      <div aria-hidden className="pointer-events-none absolute top-[-215.83px] right-[-1312.99px] h-[744.993px] w-[5059.939px]">
        <div className="absolute inset-[-20.13%_-2.96%]">
          {/* eslint-disable-next-line @next/next/no-img-element -- decorative vector at native size */}
          <img src="/icons/cta-stroke.svg" alt="" width={5359.94} height={1044.99} className="block max-w-none" />
        </div>
      </div>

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
            className="group inline-flex h-12 items-center gap-2 rounded-full bg-[#111111] px-6 text-button text-white transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Get Started <span aria-hidden className="-ml-2 inline-block w-0 -translate-x-1 overflow-hidden opacity-0 transition-[width,margin,opacity,translate] duration-300 ease-out group-hover:ml-0 group-hover:w-4 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:ml-0 group-focus-visible:w-4 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 motion-reduce:transition-none">→</span>
          </Link>
          <Link
            href={loginHref}
            className="group inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-button text-[#111111] transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Login <span aria-hidden className="-ml-2 inline-block w-0 -translate-x-1 overflow-hidden opacity-0 transition-[width,margin,opacity,translate] duration-300 ease-out group-hover:ml-0 group-hover:w-4 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:ml-0 group-focus-visible:w-4 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 motion-reduce:transition-none">→</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
