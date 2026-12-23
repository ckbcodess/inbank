"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { PillLink } from "@/components/ui/pill-link";
import { container, sectionY } from "@/components/ui/layout";
import { links, personalFeatures } from "@/content/landing";
import { FeatureCardArt } from "./feature-card-art";

const count = personalFeatures.length;
const CARD_W = 324;
const GAP = 24;

const DESKTOP_SCALES = { s: 1.22, r: 1 } as const;
const MOBILE_SCALES = { s: 0.98, r: 0.86 } as const;

/** Wraps a card's offset from the current position into (-1, count - 1]. */
function offsetOf(index: number, pos: number) {
  let o = (((index - pos) % count) + count) % count;
  if (o > count - 1) o -= count;
  return o;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * "Banking at your convenience": a looping row of feature cards. Position is one
 * continuous number, so dragging, gliding and stepping all move every card
 * smoothly: the first card grows as it arrives, the outgoing one slides left,
 * shrinks, blurs and fades, and the next one fades in at the far right.
 */
export function PersonalFeatures() {
  const cardRefs = useRef<(HTMLLIElement | null)[]>([]);
  const dimRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const pos = useRef(0);
  const target = useRef(0);
  const frame = useRef(0);
  const scaleRef = useRef<{ s: number; r: number }>(DESKTOP_SCALES);
  const reducedRef = useRef(false);
  const drag = useRef<{ startX: number; startPos: number; lastX: number; lastT: number; v: number; moved: boolean } | null>(
    null,
  );
  const [active, setActive] = useState(0);
  const [dragging, setDragging] = useState(false);

  /** Writes every card's geometry for the current position. */
  const paint = useCallback((settled = false) => {
    const { s, r } = scaleRef.current;
    const step = CARD_W * r + GAP;
    cardRefs.current.forEach((card, i) => {
      if (!card) return;
      const o = offsetOf(i, pos.current);
      let x: number;
      let scale: number;
      let opacity = 1;
      let blur = 0;
      if (o <= 0) {
        // Leaving: slides left, shrinks, blurs and fades out.
        const t = -o;
        x = -t * CARD_W * 0.38;
        scale = lerp(s, 0.82, t);
        opacity = 1 - t;
        blur = t * 10;
      } else if (o < 1) {
        // Between the large first slot and the first resting slot.
        x = o * (CARD_W * s + GAP);
        scale = lerp(s, r, o);
      } else {
        x = CARD_W * s + GAP + (o - 1) * step;
        scale = r;
        // The card about to loop round fades in at the far right.
        if (o > count - 2) opacity = 1 - (o - (count - 2));
      }
      // Snap X to whole pixels and drop the 3D compositor hint when settled so
      // browsers re-rasterize text, borders and artwork crisply at the final scale.
      const xVal = settled ? `${Math.round(x)}px` : `${x.toFixed(2)}px`;
      const scaleVal = scale.toFixed(4);
      card.style.transform = settled
        ? `translate(${xVal}, 0) scale(${scaleVal})`
        : `translate3d(${xVal}, 0, 0) scale(${scaleVal})`;
      card.style.opacity = opacity.toFixed(3);
      card.style.filter = !settled && blur > 0.2 ? `blur(${blur.toFixed(2)}px)` : "";
      card.style.zIndex = String(Math.round(20 - Math.abs(o) * 2));
      card.style.pointerEvents = o <= -0.5 ? "none" : "";
      const dim = dimRefs.current[i];
      if (dim) dim.style.opacity = (Math.min(Math.max(o, 0), 1) * 0.3).toFixed(3);
    });
    const nearest = ((Math.round(pos.current) % count) + count) % count;
    setActive((prev) => (prev === nearest ? prev : nearest));
  }, []);

  /** Glides pos toward target, easing out smoothly regardless of display refresh rate (60Hz / 120Hz / 144Hz). */
  const run = useCallback(() => {
    if (frame.current) return;
    let lastTime = 0;
    const tick = (now: number) => {
      const dt = lastTime ? Math.min((now - lastTime) / 16.67, 3) : 1;
      lastTime = now;
      const diff = target.current - pos.current;
      if (reducedRef.current || Math.abs(diff) < 0.0008) {
        pos.current = target.current;
        frame.current = 0;
        paint(true);
        return;
      }
      pos.current += diff * (1 - Math.pow(1 - 0.11, dt));
      paint(false);
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }, [paint]);

  useEffect(() => {
    const mqDesktop = window.matchMedia("(min-width: 640px)");
    const mqReduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncMedia = () => {
      scaleRef.current = mqDesktop.matches ? DESKTOP_SCALES : MOBILE_SCALES;
      reducedRef.current = mqReduced.matches;
      paint(!frame.current);
    };
    syncMedia();
    mqDesktop.addEventListener("change", syncMedia);
    mqReduced.addEventListener("change", syncMedia);
    return () => {
      mqDesktop.removeEventListener("change", syncMedia);
      mqReduced.removeEventListener("change", syncMedia);
      cancelAnimationFrame(frame.current);
    };
  }, [paint]);

  /** Moves to a card by the shortest way round the loop. */
  function goTo(index: number) {
    const current = Math.round(target.current);
    let delta = (((index - current) % count) + count) % count;
    if (delta > count / 2) delta -= count;
    target.current = current + delta;
    run();
  }

  function onPointerDown(event: PointerEvent<HTMLUListElement>) {
    if (event.button !== 0) return;
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    drag.current = { startX: event.clientX, startPos: pos.current, lastX: event.clientX, lastT: event.timeStamp, v: 0, moved: false };
  }

  function onPointerMove(event: PointerEvent<HTMLUListElement>) {
    const d = drag.current;
    if (!d) return;
    const dx = event.clientX - d.startX;
    if (!d.moved && Math.abs(dx) > 5) {
      d.moved = true;
      setDragging(true);
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (!d.moved) return;
    const { r } = scaleRef.current;
    const step = CARD_W * r + GAP;
    const dt = Math.max(event.timeStamp - d.lastT, 1);
    d.v = lerp(d.v, (event.clientX - d.lastX) / dt, 0.4);
    d.lastX = event.clientX;
    d.lastT = event.timeStamp;
    pos.current = d.startPos - dx / step;
    target.current = pos.current;
    paint();
  }

  function onPointerUp() {
    const d = drag.current;
    drag.current = null;
    setDragging(false);
    if (!d) return;
    if (!d.moved) {
      run();
      return;
    }
    // Carry the flick: project where it would coast to, then settle on a card.
    const { r } = scaleRef.current;
    const step = CARD_W * r + GAP;
    const projected = pos.current - (d.v * 220) / step;
    target.current = Math.round(Math.max(Math.min(projected, pos.current + 2), pos.current - 2));
    run();
    // Swallow the click that follows a drag.
    const swallow = (e: MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
    };
    window.addEventListener("click", swallow, { capture: true, once: true });
    window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "ArrowRight") goTo(active + 1);
    else if (event.key === "ArrowLeft") goTo(active - 1);
    else return;
    event.preventDefault();
  }

  const current = personalFeatures[active];

  return (
    <section
      id="features"
      aria-labelledby="features-title"
      className={`relative w-full overflow-hidden bg-page ${sectionY}`}
      style={{ backgroundImage: "var(--features-band)" }}
    >
      <div className={`${container} flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between`}>
        <div className="max-w-[30rem]">
          <h2 id="features-title" className="text-h2 text-balance text-white">
            Banking at your convenience
          </h2>
          <p className="mt-4 text-lead text-pretty text-white/85">
            Enjoy a convenient way to manage your finances, wherever life takes you.
          </p>
        </div>
        <PillLink variant="outlineOnDark" href={links.personalRegister} className="self-start sm:self-auto">
          Get started
        </PillLink>
      </div>

      <div
        role="region"
        aria-roledescription="carousel"
        aria-label="Features"
        onKeyDown={onKeyDown}
        className={`${container} mt-12`}
      >
        <p className="sr-only" aria-live="polite">
          {`Feature ${active + 1} of ${count}: ${current.title}`}
        </p>

        <ul
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className={`relative h-[calc(457px*0.98)] touch-pan-y select-none sm:h-[calc(457px*1.22)] [&_img]:pointer-events-none ${
            dragging ? "cursor-grabbing" : "cursor-grab"
          }`}
        >
          {personalFeatures.map((feature, i) => {
            const isActive = i === active;
            return (
              <li
                key={feature.id}
                ref={(el) => {
                  cardRefs.current[i] = el;
                }}
                aria-hidden={offsetOf(i, active) < 0 || undefined}
                className="absolute bottom-0 left-0 h-[457px] w-[324px] origin-bottom-left overflow-hidden rounded-[21px]"
                style={{ backgroundImage: "var(--features-card-bg)" }}
              >
                <FeatureCardArt id={feature.id} />
                <div className="absolute top-[39px] left-[40px] z-10 w-[242px]">
                  <h3 className="text-h3 text-white">{feature.title}</h3>
                  <p className="pt-2.5 text-small text-white">{feature.body}</p>
                </div>
                {/* Dims cards by how far they are from the first slot. */}
                <span
                  aria-hidden
                  ref={(el) => {
                    dimRefs.current[i] = el;
                  }}
                  className="pointer-events-none absolute inset-0 z-20 rounded-[21px] bg-black"
                />
                {/* Inset rim drawn above art and dim overlay so the rounded border never clips. */}
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0 z-40 rounded-[21px]"
                  style={{ boxShadow: "inset 0 0 0 1px var(--features-card-border)" }}
                />
                <button
                  type="button"
                  tabIndex={offsetOf(i, active) < 0 ? -1 : 0}
                  aria-label={isActive ? `${feature.title}, current` : `Show ${feature.title}`}
                  aria-current={isActive ? "step" : undefined}
                  onClick={() => goTo(i)}
                  className={`absolute inset-0 z-30 rounded-[21px] focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white ${
                    dragging ? "cursor-grabbing" : "cursor-grab"
                  }`}
                />
              </li>
            );
          })}
        </ul>

        {/* Stepper: one segment per card, plus previous / next. */}
        <div className="mt-8 flex items-center justify-between gap-6">
          <ol className="flex items-center gap-1.5">
            {personalFeatures.map((feature, i) => (
              <li key={feature.id}>
                <button
                  type="button"
                  onClick={() => goTo(i)}
                  aria-label={`Show ${feature.title}`}
                  aria-current={i === active ? "step" : undefined}
                  className="grid h-6 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
                >
                  <span
                    className={`block h-1 rounded-full transition-[width,background-color,opacity] duration-300 ease-out ${
                      i === active ? "w-12 bg-ink-strong" : "w-6 bg-dot opacity-40 hover:opacity-80"
                    }`}
                  />
                </button>
              </li>
            ))}
          </ol>

          <div className="flex gap-2.5">
            {[
              { label: "Previous feature", delta: -1, d: "M12.5 5l-5 5 5 5" },
              { label: "Next feature", delta: 1, d: "M7.5 5l5 5-5 5" },
            ].map((control) => (
              <button
                key={control.label}
                type="button"
                aria-label={control.label}
                onClick={() => goTo(Math.round(target.current) + control.delta)}
                className="press grid size-12 place-items-center rounded-full bg-black/[0.06] text-ink-strong hover:bg-black/[0.1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current dark:bg-white/[0.1] dark:hover:bg-white/[0.16]"
              >
                <svg width="22" height="22" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d={control.d} />
                </svg>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
