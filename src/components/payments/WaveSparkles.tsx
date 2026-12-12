"use client";

import { useEffect, useRef, type RefObject } from "react";
import {
  defaultStyle,
  duration,
  makeParticles,
  newFront,
  particleAt,
  waveFront,
  type DistortionWaveHandle,
  type Particle,
  type Rect,
  type Spot,
  type WaveStyle,
  type WaveStyleInput,
  type WaveType,
} from "distortion-waves";

/**
 * The wave's sparkles, in the wave's own colours, always as the centre wave throws them: a ring bursting out from
 * where the wave starts.
 *
 * distortion-waves draws its particles in pure white (hard-coded in its shader), so on a light page they vanish wherever
 * the coloured band is not behind them. This draws them from the package's own model (`makeParticles`, `waveFront`,
 * `particleAt`) in the palette's colours, on a canvas in the wave's overlay. Give the wave itself `particleCount: 0` so
 * the white ones do not draw as well.
 *
 * Whatever the wave's type, the sparkles follow a centre wave (its particle settings and timing), started so they burst
 * at the moment the real front leaves its source. They keep their own clock once the wave ends, so they fade out rather
 * than vanish when a shorter wave finishes first.
 *
 * Starts when `run` changes (each time the wave is played) and clears itself when the last sparkle has faded.
 */
export function WaveSparkles({
  wave,
  waveType,
  waveStyle,
  sparkleStyle,
  colors,
  run,
}: {
  wave: RefObject<DistortionWaveHandle | null>;
  /** The wave's own type and style: they set when its front leaves the source. */
  waveType: WaveType;
  waveStyle: WaveStyleInput;
  /** The centre wave's style, as the feel dials make it (count, size, speed): it sets how the sparkles fly. */
  sparkleStyle: WaveStyleInput;
  colors: string[];
  /** Bumped each time the wave is played; 0 is never. */
  run: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Read on each run, so a change in the sandbox does not restart a run in flight.
  const look = useRef({ waveType, waveStyle, sparkleStyle, colors });
  useEffect(() => {
    look.current = { waveType, waveStyle, sparkleStyle, colors };
  }, [waveType, waveStyle, sparkleStyle, colors]);

  useEffect(() => {
    if (run === 0) return undefined;
    const canvas = canvasRef.current;
    const handle = wave.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !handle || !ctx) return undefined;
    const { waveType: type, waveStyle: actualInput, sparkleStyle: sparkleInput, colors: palette } = look.current;
    // The sparkles' clock runs behind the wave's by the difference in wind-up, so both leave the source together.
    const lead = styleAt(type, actualInput, 1).anticipation;
    const front = newFront();
    const spot: Spot = { x: 0, y: 0, a: 0 };
    let ring: WaveStyle | null = null;
    let ringTotal = 1;
    let particles: Particle[] = [];
    let scale = -1;
    let size = { w: 0, h: 0, vw: 0, vh: 0 };
    let source: Rect = { x: 0, y: 0, w: 1, h: 1 };
    let zero = -1; // When the wave started, on the frame clock.
    let raf = 0;
    let waited = 0; // Frames spent waiting for the wave to start.

    const clear = () => ctx.clearRect(0, 0, canvas.width, canvas.height);

    const tick = (now: number) => {
      const state = handle.controller?.debug;
      // Sparkles fly only over a drawn wave: never over the package's plain crossfade (reduced motion, or no WebGL2).
      if (state && (state.mode === "fade" || !state.webgl)) {
        clear();
        return;
      }
      const geom = state?.geometry;
      // While the wave runs, its own progress sets the clock and the area; after, the clock runs on.
      if (state?.running && geom) {
        zero = now - state.progress * state.duration * 1000;
        source = state.source;
        size = { w: geom.w, h: geom.h, vw: geom.vw, vh: geom.vh };
        if (geom.k !== scale) {
          scale = geom.k;
          ring = styleAt("center", sparkleInput, scale);
          ringTotal = duration(ring);
          particles = makeParticles(ring);
        }
      }
      if (zero < 0 || !ring) {
        // Not started yet: keep looking for about a second and a half, then give up quietly.
        waited += 1;
        if (waited > 90) {
          clear();
          return;
        }
        raf = requestAnimationFrame(tick);
        return;
      }
      const t = (now - zero) / 1000 - (lead - ring.anticipation);
      if (t > ring.anticipation + ring.particleLife && !state?.running) {
        clear();
        return;
      }

      const dpr = window.devicePixelRatio || 1;
      const w = Math.round(size.w * dpr);
      const h = Math.round(size.h * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        canvas.style.width = `${size.w}px`;
        canvas.style.height = `${size.h}px`;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size.w, size.h);

      waveFront(Math.max(t, 0) / ringTotal, source, size.vw, size.vh, ring, null, front);
      for (const p of particles) {
        particleAt(p, front, source, ring, spot);
        if (spot.a <= 0.002) continue;
        const colour = palette[p.index % palette.length] ?? "#FFC423";
        const radius = Math.max((p.size * scale) / 2, 0.75);
        const alpha = Math.min(spot.a, 1);
        const x = spot.x * scale;
        const y = spot.y * scale;
        ctx.fillStyle = colour;
        // A soft halo, then the dot: cheaper than shadowBlur with a few hundred sparkles a frame.
        ctx.globalAlpha = alpha * 0.22;
        ctx.beginPath();
        ctx.arc(x, y, radius * 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      clear();
    };
  }, [run, wave]);

  // Pointer events off inline: the package's unlayered overlay rule beats the class (see PaymentSuccessScreen).
  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0 size-0"
      style={{ pointerEvents: "none" }}
    />
  );
}

/** A wave's full style as the package builds it: the type's defaults with the given numbers over them. */
function styleAt(type: WaveType, input: WaveStyleInput, scale: number): WaveStyle {
  const full = defaultStyle(type);
  const numbers = full as unknown as Record<string, number>;
  for (const [key, value] of Object.entries(input)) {
    if (key !== "palette" && typeof value === "number" && Number.isFinite(value)) numbers[key] = value;
  }
  // The package shrinks particles on large areas by the square root of the scale (see `restyle` in its source).
  full.particleSize /= Math.sqrt(scale);
  return full;
}
