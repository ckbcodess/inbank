"use client";

import { useEffect, useRef } from "react";

/** Single-path silhouette from eale.svg (viewBox 0 0 944 769). */
const EAGLE_PATH_DATA =
  "M943.775 133.024C943.775 133.024 849.261 196.219 686.291 252.313C584.622 287.353 463.714 303.337 463.798 303.437C444.576 333.608 415.535 346.721 393.281 352.396C416.004 352.883 431.656 354.528 431.656 354.528C467.652 359.279 459.876 374.239 459.876 374.239C474.992 378.671 485.65 384.111 485.65 384.111C508.826 394.369 480.907 420.947 480.907 420.947C481.176 409.514 471.49 406.945 471.49 406.945C463.496 404.292 452.453 405.988 452.453 405.988C432.36 408.305 409.653 420.729 409.653 420.729C382.053 434.815 363.1 448.163 363.1 448.163C342.605 460.655 322.529 475.127 322.529 475.127C292.885 418.345 323.3 360.539 327.205 353.571C215.966 332.903 215.782 216.35 215.782 216.35C215.664 107.033 289.03 0 289.298 0C261.179 1.56143 222.284 8.41156 206.045 14.5062L168.726 126.996L170.217 25.4026C151.516 31.6819 137.875 39.1364 129.68 44.1733L101.678 145.985L99.3149 60.9964C82.8587 72.3629 78.4681 77.0808 71.3125 86.2814L52.1248 171.404L35.3167 141.956C-48.5059 289.267 43.1929 504.559 43.1929 504.559L134.758 504.425L33.4063 566.278C25.6642 586.072 20.0001 605.515 18.5421 623.58L64.6262 614.682L19.8157 657.109C21.7429 670.02 25.1615 682.159 29.5856 693.341L74.4128 654.272L39.1543 713.606C57.2695 747.672 81.1159 768.642 81.1159 768.642C118.419 592.352 263.491 522.306 263.491 522.306L263.508 592.654C625.226 554.239 759.959 460.655 828.967 393.664L778.996 377.966L861.528 357.684C870.862 348.282 880.263 334.532 886.48 323.266L805.339 317.087L900.49 295.143C907.009 286.06 915.706 264.788 919.175 256.057L814.69 262.387L928.509 213.832C939.05 177.432 943.775 133.024 943.775 133.024Z";

const EAGLE_WIDTH = 944;
const EAGLE_HEIGHT = 769;
const EAGLE_CENTER_X = EAGLE_WIDTH / 2;
const EAGLE_CENTER_Y = EAGLE_HEIGHT / 2;

export type CtaGridPattern = "stagger" | "square" | "hex" | "radial" | "diamond";
export type CtaPulseCurve = "linear" | "easeOut" | "easeOutQuint" | "easeInOut" | "easeOutExpo";

export type CtaGridSettings = {
  /** Lattice layout for the eagle marks. */
  pattern: CtaGridPattern;
  /** Easing curve for the expanding pulse wave. */
  pulseCurve: CtaPulseCurve;
  /** Number of eagles per row (0 = auto-fill the full width using stepX). */
  columns: number;
  /** Horizontal distance between eagle centers (px). */
  stepX: number;
  /** Vertical distance between eagle rows (px). */
  stepY: number;
  /** Height of each eagle mark (px). */
  eagleSize: number;
  /** Radius of the hover spotlight glow (px). */
  hoverRadius: number;
  /** Global animation speed multiplier (1 = default). */
  speed: number;
  /** How long a single pulse sweep takes (seconds, at 1× speed). */
  pulseDuration: number;
  /** Half-width of the expanding pulse wave band (normalized units). */
  pulseWidth: number;
  /** Falloff exponent controlling how soft/feathered the wave edges feel. */
  pulseFeather: number;
  /** Phase offset between leading and trailing pulse colors. */
  colorSplit: number;
  /** How strongly the pulse peak lifts toward warm white-gold (0–1). */
  coreHeat: number;
  /** Soft shadow halo opacity around lit eagles (0–1). */
  pulseGlow: number;
  /** Resting color of the eagles before hover or pulse (hex). */
  baseColor: string;
  /** Color of the hover spotlight glow (hex). */
  hoverColor: string;
  /** Leading crest color of the click/intro pulse (hex). */
  pulseColorA: string;
  /** Trailing crest color of the click/intro pulse (hex). */
  pulseColorB: string;
};

export const CTA_GRID_DEFAULTS: CtaGridSettings = {
  pattern: "hex",
  pulseCurve: "linear",
  columns: 0,
  stepX: 41,
  stepY: 34,
  eagleSize: 14,
  hoverRadius: 178,
  speed: 1,
  pulseDuration: 1.6,
  pulseWidth: 1.4,
  pulseFeather: 3,
  colorSplit: 0.04,
  coreHeat: 0.45,
  pulseGlow: 0.1,
  baseColor: "#444448",
  hoverColor: "#292929",
  pulseColorA: "#fef1cd",
  pulseColorB: "#ff8800",
};

function applyPulseCurve(t: number, curve: CtaPulseCurve): number {
  switch (curve) {
    case "linear":
      return t;
    case "easeOutQuint":
      return 1 - Math.pow(1 - t, 5);
    case "easeInOut":
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    case "easeOutExpo":
      return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
    case "easeOut":
    default:
      return 1 - Math.pow(1 - t, 3);
  }
}

type Rgb = [number, number, number];

function hexToRgb(hex: string, fallback: Rgb): Rgb {
  const clean = hex.replace("#", "").trim();
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return fallback;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

type Ripple = {
  x: number;
  y: number;
  elapsed: number;
  maxDist: number;
};

type Cell = {
  x: number;
  y: number;
  centerQuiet: number;
  baseAlpha: number;
  baseScale: number;
  hover: number;
};

type CtaHelixGridProps = {
  /** Ref to the interactive parent section that receives click events. */
  containerRef: React.RefObject<HTMLElement | null>;
  /** Live tunable grid and pulse parameters. */
  settings?: CtaGridSettings;
};

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/** Smooth feathered bell: 1 at center, 0 outside [-halfWidth, halfWidth]. */
function cosineBell(distance: number, halfWidth: number, feather: number): number {
  const n = Math.abs(distance) / halfWidth;
  if (n >= 1) return 0;
  const c = 0.5 + 0.5 * Math.cos(n * Math.PI);
  return Math.pow(c, feather);
}

function smoothstep01(t: number): number {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

/**
 * Lattice of GCB eagle marks rendered in neutral grey at rest. Plays one
 * smooth chromatic ripple from the center when entering view, then only
 * ripples when the user clicks (originating at the exact point clicked).
 */
export function CtaHelixGrid({ containerRef, settings = CTA_GRID_DEFAULTS }: CtaHelixGridProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const settingsRef = useRef<CtaGridSettings>(settings);
  const rebuildRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const prev = settingsRef.current;
    settingsRef.current = settings;
    if (
      prev.pattern !== settings.pattern ||
      prev.columns !== settings.columns ||
      prev.stepX !== settings.stepX ||
      prev.stepY !== settings.stepY ||
      prev.eagleSize !== settings.eagleSize
    ) {
      rebuildRef.current?.();
    }
  }, [settings]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const eaglePath = new Path2D(EAGLE_PATH_DATA);

    let width = 0;
    let height = 0;
    let dpr = 1;
    let minDim = 1;
    let cells: Cell[] = [];
    let isVisible = false;
    let hasPlayedIntro = false;
    const ripples: Ripple[] = [];
    const pointer = { x: -9999, y: -9999, active: false, movedSinceClick: true, clickX: 0, clickY: 0 };
    let hoverSuppress = 1; // 1 = full spotlight, drops to 0 instantly on click and fades in over 550ms after cooldown + move.
    let hoverCooldownUntil = 0; // timestamp (ms) until hover glow is allowed again after a click.

    let rafId = 0;
    let lastTime = 0;

    const buildGrid = () => {
      const cfg = settingsRef.current;
      const rect = container.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      minDim = Math.max(1, Math.min(width, height));

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);

      const stepX = Math.max(16, cfg.stepX);
      const stepY = Math.max(16, cfg.stepY);
      const centerX = width * 0.5;
      const centerY = height * 0.5;

      const pushCell = (nextCells: Cell[], x: number, y: number) => {
        if (x < -stepX || x > width + stepX || y < -stepY || y > height + stepY) return;

        // Quiet resting center mask so the headline and CTAs stay legible.
        const dxCenter = (x - centerX) / (width * 0.34);
        const dyCenter = (y - centerY) / (height * 0.55);
        const centerDist = Math.sqrt(dxCenter * dxCenter + dyCenter * dyCenter);
        const centerQuiet = 0.34 + 0.66 * clamp01((centerDist - 0.25) / 0.85);

        nextCells.push({
          x,
          y,
          centerQuiet,
          baseAlpha: 0.16 * centerQuiet,
          baseScale: 0.94 + 0.08 * centerQuiet,
          hover: 0,
        });
      };

      const nextCells: Cell[] = [];

      if (cfg.pattern === "radial") {
        const ringStep = Math.max(20, stepY);
        const maxRadius = Math.hypot(centerX, centerY) + ringStep;
        const ringCount = Math.ceil(maxRadius / ringStep);

        pushCell(nextCells, centerX, centerY);
        for (let r = 1; r <= ringCount; r++) {
          const radius = r * ringStep;
          const circumference = 2 * Math.PI * radius;
          const count =
            cfg.columns > 0
              ? Math.max(6, Math.round((cfg.columns * r) / 4))
              : Math.max(8, Math.round(circumference / stepX));
          const angleOffset = (r % 2) * (Math.PI / count);

          for (let k = 0; k < count; k++) {
            const angle = (k / count) * Math.PI * 2 + angleOffset;
            pushCell(
              nextCells,
              centerX + Math.cos(angle) * radius,
              centerY + Math.sin(angle) * radius,
            );
          }
        }
      } else if (cfg.pattern === "diamond") {
        const diagStep = Math.max(20, (stepX + stepY) * 0.5);
        const diagSpan = Math.hypot(width, height) * 0.6;
        const count =
          cfg.columns > 0 ? Math.max(4, Math.round(cfg.columns)) : Math.ceil((diagSpan * 2) / diagStep) + 2;
        const cos45 = Math.SQRT1_2;
        const sin45 = Math.SQRT1_2;
        const half = (count - 1) * 0.5;

        for (let row = 0; row < count; row++) {
          for (let col = 0; col < count; col++) {
            const lx = (col - half) * diagStep;
            const ly = (row - half) * diagStep;
            pushCell(
              nextCells,
              centerX + lx * cos45 - ly * sin45,
              centerY + lx * sin45 + ly * cos45,
            );
          }
        }
      } else {
        const rowStep = cfg.pattern === "hex" ? stepX * 0.8660254 : stepY;
        const cols = cfg.columns > 0 ? Math.round(cfg.columns) : Math.ceil(width / stepX) + 3;
        const rows = Math.ceil(height / rowStep) + 3;
        const startX = (width - (cols - 1) * stepX) / 2;
        const startY = (height - (rows - 1) * rowStep) / 2;

        for (let row = 0; row < rows; row++) {
          const stagger = cfg.pattern === "square" ? 0 : (row % 2) * (stepX * 0.5);
          for (let col = 0; col < cols; col++) {
            const x = startX + col * stepX + stagger;
            const y = startY + row * rowStep;
            pushCell(nextCells, x, y);
          }
        }
      }

      cells = nextCells;
    };

    const spawnRipple = (x: number, y: number) => {
      const dxMax = Math.max(x, width - x);
      const dyMax = Math.max(y, height - y);
      const maxDist = Math.hypot(dxMax, dyMax) / minDim;

      ripples.push({ x, y, elapsed: 0, maxDist });
      if (ripples.length > 6) ripples.shift();
      startLoop();
    };

    rebuildRef.current = () => {
      buildGrid();
      drawFrame(0);
    };

    const drawFrame = (dt: number): boolean => {
      const cfg = settingsRef.current;
      const unitScale = Math.max(8, cfg.eagleSize) / EAGLE_HEIGHT;
      const duration = Math.max(0.5, cfg.pulseDuration);
      const scaledDt = reducedMotion ? 0 : dt * Math.max(0.1, cfg.speed);

      // Advance active ripples and drop finished ones.
      for (let p = ripples.length - 1; p >= 0; p--) {
        ripples[p].elapsed += scaledDt;
        if (ripples[p].elapsed >= duration) {
          ripples.splice(p, 1);
        }
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const hoverRadius = Math.max(16, cfg.hoverRadius);
      const pulseWidth = Math.max(0.15, cfg.pulseWidth);
      const pulseFeather = Math.max(0.4, cfg.pulseFeather);
      const colorSplit = Math.max(0, cfg.colorSplit);
      const coreHeat = clamp01(cfg.coreHeat);
      const pulseGlow = clamp01(cfg.pulseGlow);
      const [baseRgbR, baseRgbG, baseRgbB] = hexToRgb(cfg.baseColor, [68, 68, 72]);
      const [hoverRgbR, hoverRgbG, hoverRgbB] = hexToRgb(cfg.hoverColor, [41, 41, 41]);
      const [pulseAR, pulseAG, pulseAB] = hexToRgb(cfg.pulseColorA, [255, 196, 35]);
      const [pulseBR, pulseBG, pulseBB] = hexToRgb(cfg.pulseColorB, [255, 94, 20]);

      // Disable hover glow for 600ms after a click; then ease back in over 550ms once the mouse moves.
      const cooldownDone = performance.now() >= hoverCooldownUntil;
      const canShowHover = cooldownDone && pointer.active && pointer.movedSinceClick;
      if (canShowHover) {
        hoverSuppress = Math.min(1, hoverSuppress + dt / 0.55);
      } else {
        hoverSuppress = Math.max(0, hoverSuppress - dt / 0.12);
      }
      // Smooth ease-out curve on the 300ms fade-in.
      const hoverGain = 1 - Math.pow(1 - hoverSuppress, 2);
      const hoverRecovering = canShowHover && hoverSuppress < 1;

      const hoverIn = 1 - Math.exp(-dt * 28);
      const hoverOut = Math.exp(-dt * 8);
      let hasHover = false;

      for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];

        if (!reducedMotion && canShowHover) {
          const d = Math.hypot(cell.x - pointer.x, cell.y - pointer.y);
          const target = d < hoverRadius ? cosineBell(d, hoverRadius, 1.35) : 0;
          cell.hover = target > cell.hover ? cell.hover + (target - cell.hover) * hoverIn : cell.hover * hoverOut;
        } else {
          cell.hover *= hoverOut;
        }
        if (cell.hover < 0.005) {
          cell.hover = 0;
        } else {
          hasHover = true;
        }

        let lead = 0;
        let trail = 0;

        for (let p = 0; p < ripples.length; p++) {
          const ripple = ripples[p];
          const t = clamp01(ripple.elapsed / duration);
          const eased = applyPulseCurve(t, cfg.pulseCurve);
          const front = eased * (ripple.maxDist + pulseWidth + colorSplit * 2);
          const fade = smoothstep01(t / 0.16) * smoothstep01((1 - t) / 0.35);

          const dist = Math.hypot(cell.x - ripple.x, cell.y - ripple.y) / minDim;

          lead += cosineBell(front - dist, pulseWidth, pulseFeather) * fade;
          trail += cosineBell(front - colorSplit * 2 - dist, pulseWidth, pulseFeather) * fade;
        }

        // Clamp overlapping ripples gently and apply a smooth S-curve so there is no pop-in edge.
        const leadWave = clamp01(lead);
        const trailWave = clamp01(trail);
        const rawMix = clamp01(Math.max(leadWave, trailWave));
        const mix = smoothstep01(rawMix);
        const h = cell.hover * hoverGain;

        // Weighted blend between leading and trailing pulse colors.
        const totalW = leadWave + trailWave;
        const blend = totalW > 0.001 ? trailWave / totalW : 0;
        const baseLitR = pulseAR + (pulseBR - pulseAR) * blend;
        const baseLitG = pulseAG + (pulseBG - pulseAG) * blend;
        const baseLitB = pulseAB + (pulseBB - pulseAB) * blend;

        // Subtle hot-core lift at peak intensity for luminous incandescent depth.
        const coreLift = smoothstep01((mix - 0.55) / 0.45) * coreHeat;
        const litR = baseLitR + (255 - baseLitR) * coreLift;
        const litG = baseLitG + (242 - baseLitG) * coreLift;
        const litB = baseLitB + (196 - baseLitB) * coreLift;

        // Blend from resting color into pulse color, then lift softly with hover spotlight color.
        const curR = baseRgbR + (litR - baseRgbR) * mix;
        const curG = baseRgbG + (litG - baseRgbG) * mix;
        const curB = baseRgbB + (litB - baseRgbB) * mix;

        const r = Math.round(curR + (hoverRgbR - curR) * h * 0.78);
        const g = Math.round(curG + (hoverRgbG - curG) * h * 0.78);
        const b = Math.round(curB + (hoverRgbB - curB) * h * 0.78);

        const alpha = clamp01(cell.baseAlpha + mix * (0.38 + 0.54 * cell.centerQuiet) + h * 0.52);
        const scale = unitScale * (cell.baseScale + mix * 0.16 + h * 0.06);

        ctx.save();
        ctx.translate(cell.x, cell.y);
        ctx.scale(scale, scale);
        ctx.translate(-EAGLE_CENTER_X, -EAGLE_CENTER_Y);

        if (mix > 0.08 && pulseGlow > 0.01) {
          ctx.shadowColor = `rgba(${Math.round(litR)}, ${Math.round(litG)}, ${Math.round(litB)}, ${(mix * pulseGlow * cell.centerQuiet).toFixed(3)})`;
          ctx.shadowBlur = 10 + mix * 14;
        } else if (h > 0.06) {
          ctx.shadowColor = `rgba(${hoverRgbR}, ${hoverRgbG}, ${hoverRgbB}, ${(h * 0.5).toFixed(3)})`;
          ctx.shadowBlur = 8 + h * 8;
        }

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
        ctx.fill(eaglePath, "evenodd");
        ctx.restore();
      }

      return ripples.length > 0 || hasHover || hoverRecovering;
    };

    const tick = (time: number) => {
      if (!isVisible || reducedMotion) {
        rafId = 0;
        lastTime = 0;
        return;
      }

      const dt = lastTime === 0 ? 1 / 60 : Math.min((time - lastTime) / 1000, 0.05);
      lastTime = time;

      if (drawFrame(dt)) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = 0;
        lastTime = 0;
      }
    };

    const startLoop = () => {
      if (rafId !== 0 || reducedMotion || !isVisible) return;
      lastTime = 0;
      rafId = window.requestAnimationFrame(tick);
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (reducedMotion) return;
      const rect = container.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      pointer.x = x;
      pointer.y = y;
      pointer.active = true;
      if (
        performance.now() >= hoverCooldownUntil &&
        !pointer.movedSinceClick &&
        Math.hypot(x - pointer.clickX, y - pointer.clickY) >= 4
      ) {
        pointer.movedSinceClick = true;
      }
      startLoop();
    };

    const handlePointerLeave = () => {
      pointer.active = false;
      startLoop();
    };

    const handleClick = (event: MouseEvent) => {
      if (reducedMotion) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("a, button")) return;

      const rect = container.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;

      // Immediately hide the hover spotlight and disable it for 600ms until the mouse moves again.
      pointer.clickX = x;
      pointer.clickY = y;
      pointer.movedSinceClick = false;
      hoverCooldownUntil = performance.now() + 600;
      hoverSuppress = 0;
      for (let i = 0; i < cells.length; i++) {
        cells[i].hover = 0;
      }

      spawnRipple(x, y);
    };

    buildGrid();
    drawFrame(0);

    const resizeObserver = new ResizeObserver(() => {
      buildGrid();
      drawFrame(0);
    });
    resizeObserver.observe(container);

    const visibilityObserver = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? false;
        if (isVisible) {
          if (!hasPlayedIntro && !reducedMotion) {
            hasPlayedIntro = true;
            spawnRipple(width * 0.5, height * 0.5);
          } else if (ripples.length > 0 || pointer.active) {
            startLoop();
          }
        } else if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
          lastTime = 0;
        }
      },
      { threshold: 0.15 },
    );
    visibilityObserver.observe(container);

    container.addEventListener("pointermove", handlePointerMove, { passive: true });
    container.addEventListener("pointerenter", handlePointerMove, { passive: true });
    container.addEventListener("pointerleave", handlePointerLeave, { passive: true });
    container.addEventListener("click", handleClick);

    return () => {
      rebuildRef.current = null;
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
      container.removeEventListener("pointermove", handlePointerMove);
      container.removeEventListener("pointerenter", handlePointerMove);
      container.removeEventListener("pointerleave", handlePointerLeave);
      container.removeEventListener("click", handleClick);
    };
  }, [containerRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
