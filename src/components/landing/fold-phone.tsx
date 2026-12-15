"use client";

import { useEffect, useRef } from "react";
import s from "./fold-phone.module.css";

/**
 * A flip phone that opens while its section is pinned. Progress comes from the
 * nearest [data-fold-track] ancestor: closed when the pin starts, fully open
 * (hinge at 90°) when it releases. Scrubs both ways; reduced motion shows it open.
 *
 * Keyframes: camRX tilts the view (0 = eye level), y is a fraction of the phone
 * width, top is the top half's angle (-90 = folded shut, 0 = upright).
 */
const KEYS = [
  { t: 0.0, camRX: -6, scale: 1.1, y: 0.1, top: -90 },
  { t: 0.2, camRX: -14, scale: 1.08, y: 0.08, top: -90 },
  { t: 0.7, camRX: -26, scale: 1, y: 0.04, top: -8 },
  { t: 1.0, camRX: -3, scale: 1, y: 0, top: 0 },
];
type Key = (typeof KEYS)[number];

const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

function sample(t: number): Key {
  let i = 0;
  while (i < KEYS.length - 2 && t > KEYS[i + 1].t) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const k = ease(Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))));
  const o = { ...a };
  for (const key of Object.keys(a) as (keyof Key)[]) o[key] = a[key] + (b[key] - a[key]) * k;
  return o;
}

export function FoldPhone({ screen, alt }: { screen: string; alt: string }) {
  const camRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const shadeRef = useRef<HTMLDivElement>(null);
  const phoneRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const cam = camRef.current;
    const top = topRef.current;
    const shade = shadeRef.current;
    const phone = phoneRef.current;
    const track = cam?.closest<HTMLElement>("[data-fold-track]");
    if (!cam || !top || !shade || !phone || !track) return;

    // Solid body: one slice per ~1px of thickness, brightest mid-edge like a rounded rail.
    const slices: HTMLElement[] = [];
    const buildSlices = () => {
      slices.forEach((el) => el.remove());
      slices.length = 0;
      const T = parseFloat(getComputedStyle(phone).getPropertyValue("--t")) || 16;
      const n = Math.ceil(T) + 1;
      for (const half of phone.querySelectorAll<HTMLElement>(`.${s.half}`)) {
        for (let i = 0; i < n; i++) {
          const k = i / (n - 1);
          const l = Math.round(30 + 62 * Math.pow(Math.sin(k * Math.PI), 1.5));
          const d = document.createElement("div");
          d.className = s.slice;
          d.style.transform = `translateZ(${((-T / 2 + T * k) * 0.97).toFixed(2)}px)`;
          d.style.background = `rgb(${l},${l},${l + 4})`;
          half.prepend(d);
          slices.push(d);
        }
      }
    };

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;

    // 1 when the pin releases. 0 when the section is --fold-start (vh) away from pinning:
    // positive starts the fold while the section is still scrolling up, negative partway into the pin.
    const target = () => {
      if (reduced.matches) return 1;
      const vh = window.innerHeight;
      const start = (parseFloat(getComputedStyle(track).getPropertyValue("--fold-start")) || 0) * (vh / 100);
      const r = track.getBoundingClientRect();
      const run = r.height - vh + start;
      return run > 0 ? Math.min(Math.max((start - r.top) / run, 0), 1) : 1;
    };

    const render = (t: number) => {
      // Shared with the section so the copy can parallax against the opening phone.
      track.style.setProperty("--fold-p", t.toFixed(4));
      const k = sample(t);
      const w = phone.offsetWidth;
      cam.style.transform = `translateY(${(k.y * w).toFixed(1)}px) scale(${k.scale.toFixed(4)}) rotateX(${k.camRX.toFixed(2)}deg)`;
      top.style.transform = `rotateX(${k.top.toFixed(2)}deg)`;
      shade.style.setProperty("--shade", Math.min(0.8, Math.abs(k.top) / 110).toFixed(3));
    };

    // Lenis already smooths the scroll, so render straight from its position.
    const tick = () => {
      frame = 0;
      render(target());
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const onResize = () => {
      buildSlices();
      schedule();
    };

    buildSlices();
    tick();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", onResize);
    reduced.addEventListener("change", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", onResize);
      reduced.removeEventListener("change", schedule);
      slices.forEach((el) => el.remove());
    };
  }, []);

  const bg = { backgroundImage: `url(${screen})` };
  return (
    <div className={s.stage} role="img" aria-label={alt}>
      <div ref={camRef} className={s.cam}>
        <div ref={phoneRef} className={s.phone}>
          <div ref={topRef} className={`${s.half} ${s.top}`}>
            <div className={`${s.face} ${s.front}`}>
              <div className={s.screen} style={bg} />
              <div ref={shadeRef} className={s.shade} />
            </div>
            <div className={`${s.face} ${s.back}`}>
              <div className={s.cover} />
              <div className={s.lens} />
              <div className={s.lens} />
            </div>
          </div>
          <div className={`${s.half} ${s.bottom}`}>
            <div className={`${s.face} ${s.front}`}>
              <div className={s.screen} style={bg} />
              <div className={s.shade} style={{ opacity: 0.18 }} />
            </div>
            <div className={`${s.face} ${s.back}`} />
            <div className={s.ports}>
              <i className={s.usb} />
              <i className={s.spk} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
