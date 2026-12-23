"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { SUPPORT_PHONE, SUPPORT_TEL } from "@/content/landing";

const CtaShader = dynamic(() => import("./cta-shader").then((m) => m.CtaShader), {
  ssr: false,
});

/** How many lights make up the pointer's glow: one under it, the rest trailing. */
const TRAIL_LIGHTS = 9;

type CtaBandProps = { pattern: string; getStartedHref: string; loginHref: string };

/**
 * "Banking that puts you in control." Orange band whose line pattern is run
 * through Figma's Pattern refraction shader (WebGPU + HTML-in-Canvas), lazy-loaded
 * only once the band enters view so the shader runtime stays out of the initial JS bundle.
 */
export function CtaBand({ pattern, getStartedHref, loginHref }: CtaBandProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(false);

  // The glow follows the pointer. A warm light sits under it and drags a trail of
  // cooler ones: each light chases the one ahead, so they string out as the pointer
  // moves and gather again when it stops. The big lava blobs lean the same way.
  // Mouse and pen only, off for reduced motion. Positions are read once per pointer
  // event and only `translate` and `opacity` are written, so it stays on the compositor.
  useEffect(() => {
    const section = sectionRef.current;
    if (!section || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const lights = Array.from(section.querySelectorAll<HTMLElement>(".cta-trail")).map((el) => ({ el, x: 0, y: 0 }));
    const blobs = Array.from(section.querySelectorAll<HTMLElement>(".cta-blob"));
    const lean = { x: 0, y: 0 };
    const pointer = { x: 0, y: 0, dx: 0, dy: 0, inside: false };
    let presence = 0;
    let frame = 0;
    let last = 0;

    /** How much of the remaining distance to cover this frame, whatever the refresh rate. */
    const ease = (rate: number, dt: number) => 1 - Math.pow(1 - rate, dt);

    const tick = (now: number) => {
      const dt = last ? Math.min((now - last) / 16.67, 3) : 1;
      last = now;
      let moving = false;

      const shown = pointer.inside ? 1 : 0;
      presence += (shown - presence) * ease(pointer.inside ? 0.1 : 0.045, dt);
      if (Math.abs(shown - presence) > 0.004) moving = true;
      else presence = shown;

      const head = lights[0];
      lights.forEach((light, i) => {
        const ahead = i === 0 ? pointer : lights[i - 1];
        const rate = ease(i === 0 ? 0.28 : 0.2, dt);
        const dx = ahead.x - light.x;
        const dy = ahead.y - light.y;
        light.x += dx * rate;
        light.y += dy * rate;
        if (Math.abs(dx) + Math.abs(dy) > 0.5) moving = true;
        // A trailing light only shows once it has fallen behind, so a resting pointer has one soft glow.
        const behind = i === 0 ? 1 : Math.min(Math.hypot(light.x - head.x, light.y - head.y) / 110, 1);
        light.el.style.translate = `${light.x.toFixed(1)}px ${light.y.toFixed(1)}px`;
        light.el.style.opacity = (presence * behind * (1 - i / (lights.length + 1))).toFixed(3);
      });

      const toX = pointer.inside ? pointer.dx : 0;
      const toY = pointer.inside ? pointer.dy : 0;
      lean.x += (toX - lean.x) * ease(0.05, dt);
      lean.y += (toY - lean.y) * ease(0.05, dt);
      if (Math.abs(toX - lean.x) + Math.abs(toY - lean.y) > 1) moving = true;
      blobs.forEach((el, i) => {
        const pull = 0.16 + i * 0.05;
        el.style.translate = `${(lean.x * pull).toFixed(1)}px ${(lean.y * pull).toFixed(1)}px`;
      });

      frame = moving ? requestAnimationFrame(tick) : 0;
      if (!frame) last = 0;
    };
    const start = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };
    // Cache bounding rect across pointermove events; invalidate only on scroll/resize.
    let cachedRect: DOMRect | null = null;
    const invalidateRect = () => {
      cachedRect = null;
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const rect = cachedRect ?? (cachedRect = section.getBoundingClientRect());
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
      pointer.dx = pointer.x - rect.width / 2;
      pointer.dy = pointer.y - rect.height / 2;
      // Coming in fresh, the lights start under the pointer instead of flying across the band.
      if (!pointer.inside && presence < 0.05) {
        for (const light of lights) {
          light.x = pointer.x;
          light.y = pointer.y;
        }
      }
      pointer.inside = true;
      start();
    };
    const onLeave = () => {
      pointer.inside = false;
      cachedRect = null;
      start();
    };

    section.addEventListener("pointermove", onMove);
    section.addEventListener("pointerleave", onLeave);
    window.addEventListener("scroll", invalidateRect, { passive: true });
    window.addEventListener("resize", invalidateRect, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      section.removeEventListener("pointermove", onMove);
      section.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("scroll", invalidateRect);
      window.removeEventListener("resize", invalidateRect);
    };
  }, []);

  // The drifting glow is a large blur, so it only runs while the band is on screen.
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const observer = new IntersectionObserver(([entry]) => {
      section.dataset.resting = String(!entry.isIntersecting);
    });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  // The shader copies the pattern as the browser painted it, and the browser doesn't paint
  // the band while it waits, transparent, to be revealed (reveal.tsx). Starting the shader
  // only once the band is well on screen gives it something to copy.
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setSeen(true);
        observer.disconnect();
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.2 },
    );
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  const artwork = (
    <div className="relative h-[368px] w-[1513px]">
      {/* eslint-disable-next-line @next/next/no-img-element -- rasterised into the shader's canvas, must be a plain img */}
      <img src={pattern} alt="" width={1513} height={368} loading="lazy" decoding="async" className="absolute inset-0 block max-w-none" />
    </div>
  );

  return (
    <section ref={sectionRef} aria-labelledby="cta-title" className="relative isolate h-[400px] w-full overflow-hidden bg-[#070302] [contain:layout_paint]">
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
      {/* The pointer's glow and its trail, under the pattern so the texture lights up as it passes. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 mix-blend-screen">
        {Array.from({ length: TRAIL_LIGHTS }, (_, i) => (
          <span key={i} className="cta-trail" style={{ "--i": i / (TRAIL_LIGHTS - 1) } as CSSProperties} />
        ))}
      </div>
      {/*
        Pattern layer: fixed 1513 × 368 artwork, centred and scaled to cover the 400px band
        (1.09 covers the height up to 1650px wide; larger steps cover wider screens). It is made
        greyscale and overlay-blended, so it shades the glow below as texture and never adds a
        hue of its own (colour-dodge turned the shader's output green, and blew it out when grey).
      */}
      <div aria-hidden className="absolute top-1/2 left-1/2 h-[368px] w-[1513px] -translate-x-1/2 -translate-y-1/2 scale-[1.09] opacity-80 mix-blend-overlay grayscale min-[1650px]:scale-[1.28] min-[1930px]:scale-[1.72]">
        <div className="size-full -scale-y-100 rotate-180">
          {seen ? <CtaShader>{artwork}</CtaShader> : artwork}
        </div>
      </div>

      {/* Sweeping stroke from the frame, pre-rasterised as lightweight WebP (replaces a 5360px SVG feGaussianBlur). */}
      <div aria-hidden className="pointer-events-none absolute top-[-215.83px] right-[-1312.99px] h-[744.993px] w-[5059.939px]">
        <div className="absolute inset-[-20.13%_-2.96%]">
          {/* eslint-disable-next-line @next/next/no-img-element -- pre-blurred decorative stroke scaled cleanly */}
          <img src="/images/cta-stroke.webp" alt="" width={5360} height={1045} loading="lazy" decoding="async" className="block size-full max-w-none" />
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
            className="press group inline-flex h-12 items-center gap-2 rounded-full bg-[#111111] px-6 text-button text-white hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Get started <span aria-hidden className="-ml-2 inline-block w-0 -translate-x-1 overflow-hidden opacity-0 transition-[width,margin,opacity,translate] duration-300 ease-out group-hover:ml-0 group-hover:w-4 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:ml-0 group-focus-visible:w-4 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 motion-reduce:transition-none">→</span>
          </Link>
          <Link
            href={loginHref}
            className="press group inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-button text-[#111111] hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Log in <span aria-hidden className="-ml-2 inline-block w-0 -translate-x-1 overflow-hidden opacity-0 transition-[width,margin,opacity,translate] duration-300 ease-out group-hover:ml-0 group-hover:w-4 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:ml-0 group-focus-visible:w-4 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 motion-reduce:transition-none">→</span>
          </Link>
        </div>
        <p className="pt-6 text-small text-white/80">
          <span className="font-semibold text-white">Need assistance?</span> For further assistance with GCB Internet Banking, contact us on{" "}
          <a
            href={SUPPORT_TEL}
            className="tabular font-semibold text-white underline underline-offset-4 transition-opacity hover:opacity-80"
          >
            {SUPPORT_PHONE}
          </a>
          .
        </p>
      </div>
    </section>
  );
}
