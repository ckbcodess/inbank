import * as THREE from "three";
import { clamp01, lerp, smooth3 } from "./motion";

/**
 * Projects the live GCB Personal Internet Banking UI (login typing -> Home dashboard ->
 * Send & Pay -> Payment Sent -> Transaction History) onto a crisp 1680x1068 CanvasTexture
 * mapped directly onto the 3D laptop display mesh.
 *
 * All coordinates are authored in the original 840x534 logical laptop screen space and
 * scaled 2x cleanly onto the 1680x1068 retina canvas.
 */

const LOGICAL_W = 840;
const LOGICAL_H = 534;
const SCALE = 1.25; // 1050x668 — sharp on laptop screen with 31% lower GPU texture upload bandwidth
const VIEW_TOP = 46;
const VIEW_H = 442;
const MIN_FRAME_STEP = 1 / 24; // cap canvas redraw + GPU texture upload to 24fps

const SCREEN_URLS = [
  "/hero-film/personal/screens/screen-01.png",
  "/hero-film/personal/screens/screen-02.png",
  "/hero-film/personal/screens/screen-03.jpg",
  "/hero-film/personal/screens/screen-04.jpg",
  "/hero-film/personal/screens/screen-05.jpg",
  "/hero-film/personal/screens/screen-06.jpg",
  "/hero-film/personal/screens/screen-07.jpg",
  "/hero-film/personal/screens/screen-08.jpg",
  null, // screen-09 unused — avoid downloading dead asset
  "/hero-film/personal/screens/screen-10.png",
] as const;

type Rect = [x: number, y: number, w: number, h: number];

const HOME_CARDS: readonly Rect[] = [
  [137.8, 44.3, 679.2, 27.1],
  [145.7, 81.7, 660.0, 122.1],
  [150.1, 210.2, 212.6, 129.0],
  [369.2, 210.2, 212.6, 129.0],
  [588.2, 210.2, 212.6, 129.0],
  [150.1, 346.0, 212.6, 95.5],
  [369.2, 346.0, 212.6, 95.5],
  [588.2, 346.0, 212.6, 95.5],
  [803.3, 404.6, 29.5, 29.5],
];

const SEND_TILES: readonly Rect[] = [
  [304.7, 46.1, 430.4, 24.3],
  [305.7, 89.8, 34.0, 14.1],
  [306.6, 109.7, 210.6, 31.5],
  [523.0, 109.7, 210.6, 31.5],
  [306.6, 147.5, 210.6, 31.5],
  [523.0, 147.5, 210.6, 31.5],
  [306.6, 185.3, 210.6, 31.5],
  [523.0, 185.3, 210.6, 31.5],
  [305.7, 236.8, 34.0, 14.1],
  [306.6, 256.2, 210.6, 31.5],
  [523.0, 256.2, 210.6, 31.5],
  [306.6, 294.0, 210.6, 31.5],
  [523.0, 294.0, 210.6, 31.5],
  [306.6, 331.9, 210.6, 31.5],
  [523.0, 331.9, 210.6, 31.5],
];

const SENT_ROWS: readonly Rect[] = [
  [422.1, 160.1, 196.5, 46.1],
  [448.8, 218.3, 143.1, 39.8],
  [406.6, 267.8, 227.1, 68.9],
];

const HISTORY_ROWS: readonly Rect[] = [
  [304.7, 46.1, 430.4, 25.2],
  [305.7, 90.2, 428.9, 22.8],
  [306.6, 122.8, 427.9, 33.5],
  [306.6, 156.2, 427.9, 33.5],
  [306.6, 190.2, 427.9, 33.5],
  [306.6, 223.7, 427.9, 33.5],
  [306.6, 257.6, 427.9, 33.5],
  [306.6, 291.1, 427.9, 33.5],
  [306.6, 325.1, 427.9, 33.5],
  [306.6, 358.5, 427.9, 33.5],
  [306.6, 392.5, 427.9, 33.5],
];

const LOGIN_START = 2.6;
const LOGIN_DUR = 6.5; // cursor enters at 5.20s right after lid opens & screen wakes (4.82s), finishes at 9.10s
const HOME_START = 9.1;
const TOUR_START = 12.6;
const TOUR_DUR = 16.0;

function easeOutCubic(x: number) {
  const t = clamp01(x);
  return 1 - Math.pow(1 - t, 3);
}

function interpStops(u: number, stops: readonly [number, number, number][]): [number, number] {
  if (u <= stops[0][0]) return [stops[0][1], stops[0][2]];
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, x0, y0] = stops[i];
    const [t1, x1, y1] = stops[i + 1];
    if (u <= t1) {
      const k = smooth3((u - t0) / Math.max(1e-5, t1 - t0));
      return [lerp(x0, x1, k), lerp(y0, y1, k)];
    }
  }
  const last = stops[stops.length - 1];
  return [last[1], last[2]];
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawCoverImage(ctx: CanvasRenderingContext2D, img: HTMLImageElement | undefined, dx: number, dy: number, dw: number, dh: number) {
  if (!img || !img.complete || img.naturalWidth === 0) return;
  const imgRatio = img.naturalWidth / img.naturalHeight;
  const boxRatio = dw / dh;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;
  if (imgRatio > boxRatio) {
    sw = img.naturalHeight * boxRatio;
  } else {
    sh = img.naturalWidth / boxRatio;
  }
  // object-position: left top (matching original CSS)
  ctx.drawImage(img, 0, 0, sw, sh, dx, dy, dw, dh);
}

function drawCropSlice(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | undefined,
  rect: Rect,
  scaledImgW: number,
  scaledImgH: number,
  alpha: number,
  offsetX = 0,
  offsetY = 0,
) {
  if (!img || !img.complete || img.naturalWidth === 0 || alpha <= 0.005) return;
  const [x, y, w, h] = rect;
  const sx = (x / scaledImgW) * img.naturalWidth;
  const sy = (y / scaledImgH) * img.naturalHeight;
  const sw = (w / scaledImgW) * img.naturalWidth;
  const sh = (h / scaledImgH) * img.naturalHeight;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.drawImage(img, sx, sy, sw, sh, x + offsetX, VIEW_TOP + y + offsetY, w, h);
  ctx.restore();
}

function drawHighlightBox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, alpha: number, bright = false) {
  if (alpha <= 0.005) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  drawRoundedRect(ctx, x, VIEW_TOP + y, w, h, 6);
  ctx.fillStyle = bright ? "rgba(255,255,255,0.10)" : "rgba(255,255,255,0.04)";
  ctx.fill();
  ctx.shadowColor = bright ? "rgba(249,198,50,0.6)" : "rgba(249,198,50,0.4)";
  ctx.shadowBlur = bright ? 16 : 14;
  ctx.strokeStyle = bright ? "rgba(255,236,170,0.95)" : "rgba(249,198,50,0.9)";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

function drawCursor(ctx: CanvasRenderingContext2D, x: number, y: number, pressScale: number, rippleProg: number, alpha = 1) {
  if (alpha <= 0.005) return;
  ctx.save();
  ctx.globalAlpha *= alpha;

  // Click ripple ring
  if (rippleProg > 0 && rippleProg < 1) {
    const r = lerp(4, 34, rippleProg);
    const ra = (1 - rippleProg) * 0.9;
    ctx.save();
    ctx.globalAlpha *= ra;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(249,198,50,0.22)";
    ctx.fill();
    ctx.strokeStyle = "rgba(249,198,50,0.9)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  // Pointer arrow
  ctx.translate(x - 3, y - 2);
  ctx.scale(pressScale * 0.75, pressScale * 0.75);
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 3;
  ctx.beginPath();
  ctx.moveTo(4, 2);
  ctx.lineTo(20, 11.5);
  ctx.lineTo(13, 13.1);
  ctx.lineTo(9.6, 20);
  ctx.closePath();
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "#111111";
  ctx.lineWidth = 1.4;
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();
}

export class ScreenUIRenderer {
  readonly canvas: HTMLCanvasElement;
  readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly images: (HTMLImageElement | undefined)[] = [];
  private readonly requested = new Set<number>();
  private loadedCount = 0;
  private lastDrawnT = -1;
  private lastLoadedCount = -1;

  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.width = Math.round(LOGICAL_W * SCALE);
    this.canvas.height = Math.round(LOGICAL_H * SCALE);
    this.ctx = this.canvas.getContext("2d")!;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.generateMipmaps = false;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.anisotropy = 4;

    // Load only the initial Login screenshot right away; stage Home & Tour images lazily later
    this.ensureImages([9]);
  }

  private ensureImages(indices: readonly number[]) {
    for (const idx of indices) {
      if (this.requested.has(idx)) continue;
      const url = SCREEN_URLS[idx];
      if (!url) continue;
      this.requested.add(idx);
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        this.loadedCount++;
      };
      img.src = url;
      this.images[idx] = img;
    }
  }

  get ready() {
    return this.loadedCount >= 1;
  }

  draw(t: number) {
    // Stage downstream screenshots ~3s before they enter so initial page load saves ~1 MB of image data
    if (t >= 5.5) this.ensureImages([0, 1]);
    if (t >= 9.5) this.ensureImages([2, 3, 4, 5, 6, 7]);

    const loginU = (t - LOGIN_START) / LOGIN_DUR;
    const isStaticPreCursor = loginU < 0.4 && this.lastDrawnT >= 0 && this.loadedCount === this.lastLoadedCount;
    if (isStaticPreCursor) return;

    if (this.lastDrawnT >= 0 && Math.abs(t - this.lastDrawnT) < MIN_FRAME_STEP && this.loadedCount === this.lastLoadedCount) {
      return;
    }
    this.lastDrawnT = t;
    this.lastLoadedCount = this.loadedCount;

    const ctx = this.ctx;
    ctx.save();
    ctx.scale(SCALE, SCALE);

    // Dark screen canvas backdrop
    ctx.fillStyle = "#0a0a0a";
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Clip to the 840x442 browser viewport inside the screen
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, VIEW_TOP, LOGICAL_W, VIEW_H);
    ctx.clip();

    const loginAlpha = loginU < 0.9591 ? 1 : 1 - clamp01((loginU - 0.9591) / 0.0409);

    // 1. Dashboard & Product Tour underneath login (visible once login begins fading out at ~10.33s)
    if (loginAlpha < 0.999) {
      this.drawDashboardTour(t);
    }

    // 2. Login screen on top (0..10.60s)
    if (loginAlpha > 0.005) {
      ctx.save();
      ctx.globalAlpha = loginAlpha;
      this.drawLogin(loginU);
      ctx.restore();
    }

    ctx.restore();

    // Subtle top display glass sheen & MacBook notch
    const topGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H * 0.35);
    topGrad.addColorStop(0, "rgba(255,255,255,0.035)");
    topGrad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H * 0.35);

    ctx.fillStyle = "#030304";
    ctx.beginPath();
    ctx.roundRect(366, 0, 108, 22, [0, 0, 11, 11]);
    ctx.fill();

    ctx.restore();
    this.texture.needsUpdate = true;
  }

  private drawLogin(u: number) {
    const ctx = this.ctx;
    const img10 = this.images[9];
    if (img10 && img10.complete && img10.naturalWidth > 0) {
      ctx.drawImage(img10, 0, VIEW_TOP, LOGICAL_W, 574);
    }

    if (u < 0.4) return;

    // Phone field focus ring
    const focusPhone = u >= 0.5273 && u <= 0.7682 ? Math.min(clamp01((u - 0.5273) / 0.014), clamp01((0.7682 - u) / 0.014)) : 0;
    if (focusPhone > 0) drawHighlightBox(ctx, 288.2, 246.8, 263.7, 26.8, focusPhone);

    // Password field focus ring
    const focusPass = u >= 0.7636 && u <= 0.9136 ? Math.min(clamp01((u - 0.7636) / 0.014), clamp01((0.9136 - u) / 0.014)) : 0;
    if (focusPass > 0) drawHighlightBox(ctx, 288.2, 291.1, 263.7, 26.8, focusPass);

    // Cover placeholder & type mobile number ("20 845 3176")
    if (u >= 0.5455) {
      ctx.fillStyle = "#1c1c1c";
      ctx.fillRect(347.7, VIEW_TOP + 252.6, 66, 15.8);
      const phoneStr = "20 845 3176";
      const chars = Math.min(phoneStr.length, Math.floor(clamp01((u - 0.5455) / (0.6818 - 0.5455)) * phoneStr.length) + 1);
      ctx.font = "400 8.5px Inter, 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = "#f2f2f2";
      ctx.textBaseline = "top";
      ctx.fillText(phoneStr.slice(0, chars), 351.2, VIEW_TOP + 255.2);
    }

    // Cover placeholder & type password dots
    if (u >= 0.7773) {
      ctx.fillStyle = "#1c1c1c";
      ctx.fillRect(293.4, VIEW_TOP + 296.9, 92, 15.8);
      const dots = Math.min(10, Math.floor(clamp01((u - 0.7773) / (0.85 - 0.7773)) * 10) + 1);
      ctx.font = "700 9.7px system-ui, sans-serif";
      ctx.fillStyle = "#f2f2f2";
      ctx.textBaseline = "top";
      ctx.fillText("•".repeat(dots), 296.3, VIEW_TOP + 298.8);
    }

    // Log in button hover glow
    const hoverBtn =
      u >= 0.8773 && u <= 0.9545 ? Math.min(clamp01((u - 0.8773) / 0.018), clamp01((0.9545 - u) / 0.022)) : 0;
    if (hoverBtn > 0) drawHighlightBox(ctx, 288.8, 346.5, 262.5, 25.7, hoverBtn, true);

    // Login cursor trajectory
    const cursorAlpha = clamp01((u - 0.4) / 0.028);
    const [cxPct, cyPct] = interpStops(u, [
      [0.4, 0.6, 0.92],
      [0.5091, 0.53, 0.589],
      [0.7182, 0.53, 0.589],
      [0.7545, 0.55, 0.689],
      [0.8636, 0.55, 0.689],
      [0.9, 0.51, 0.813],
      [0.9364, 0.51, 0.813],
      [1.0, 0.037, 0.094],
    ]);

    const clickMoments = [0.5318, 0.7682, 0.9227];
    let pressScale = 1;
    let rippleProg = 0;
    for (const cm of clickMoments) {
      if (Math.abs(u - cm) < 0.009) pressScale = 0.82;
      if (u >= cm - 0.005 && u <= cm + 0.04) {
        rippleProg = clamp01((u - (cm - 0.005)) / 0.045);
      }
    }
    drawCursor(ctx, cxPct * LOGICAL_W, VIEW_TOP + cyPct * VIEW_H, pressScale, rippleProg, cursorAlpha);
  }

  private drawDashboardTour(t: number) {
    const ctx = this.ctx;
    const inTour = t >= TOUR_START;
    const u = inTour ? ((t - TOUR_START) % TOUR_DUR) / TOUR_DUR : 0;

    // Crossfade weights for screens 1..4 (matching original @keyframes gcbf-s1..s4)
    const s1 = !inTour ? 1 : u < 0.24 ? 1 : u < 0.25 ? 1 - (u - 0.24) / 0.01 : u > 0.99 ? (u - 0.99) / 0.01 : 0;
    const s2 = !inTour ? 0 : u < 0.24 ? 0 : u < 0.25 ? (u - 0.24) / 0.01 : u < 0.49 ? 1 : u < 0.5 ? 1 - (u - 0.49) / 0.01 : 0;
    const s3 = !inTour ? 0 : u < 0.49 ? 0 : u < 0.5 ? (u - 0.49) / 0.01 : u < 0.74 ? 1 : u < 0.75 ? 1 - (u - 0.74) / 0.01 : 0;
    const s4 = !inTour ? 0 : u < 0.74 ? 0 : u < 0.75 ? (u - 0.74) / 0.01 : u < 0.99 ? 1 : 1 - (u - 0.99) / 0.01;

    // Screen 1: Home Dashboard
    if (s1 > 0.005) {
      ctx.save();
      ctx.globalAlpha *= s1;
      drawCoverImage(ctx, this.images[0], 0, VIEW_TOP, LOGICAL_W, VIEW_H);
      const elapsedHome = inTour && u < 0.25 && t >= TOUR_START + TOUR_DUR ? u * TOUR_DUR : Math.max(0, t - HOME_START);
      HOME_CARDS.forEach((rect, i) => {
        const k = easeOutCubic((elapsedHome - (0.35 + i * 0.098)) / 0.65);
        drawCropSlice(ctx, this.images[1], rect, 840.7, VIEW_H, k, 0, (1 - k) * 10);
      });
      if (inTour && u >= 0.17 && u <= 0.245) {
        const hv = Math.min(clamp01((u - 0.17) / 0.02), clamp01((0.245 - u) / 0.015));
        drawHighlightBox(ctx, 543.4, 158.0, 73.9, 22.2, hv);
      }
      ctx.restore();
    }

    // Screen 2: Send & Pay
    if (s2 > 0.005) {
      ctx.save();
      ctx.globalAlpha *= s2;
      drawCoverImage(ctx, this.images[2], 0, VIEW_TOP, LOGICAL_W, VIEW_H);
      const localSec = (u - 0.25) * TOUR_DUR;
      SEND_TILES.forEach((rect, i) => {
        const k = easeOutCubic((localSec - i * 0.07) / 0.55);
        drawCropSlice(ctx, this.images[3], rect, 931.5, VIEW_H, k, 0, (1 - k) * 10);
      });
      if (u >= 0.415 && u <= 0.495) {
        const hv = Math.min(clamp01((u - 0.415) / 0.02), clamp01((0.495 - u) / 0.015));
        drawHighlightBox(ctx, 304.6, 107.7, 214.6, 35.5, hv);
      }
      ctx.restore();
    }

    // Screen 3: Payment Sent + animated green check badge
    if (s3 > 0.005) {
      ctx.save();
      ctx.globalAlpha *= s3;
      drawCoverImage(ctx, this.images[4], 0, VIEW_TOP, LOGICAL_W, VIEW_H);

      // Animated success badge (circle pop + ring + checkmark stroke)
      const cx = 520.1;
      const cy = VIEW_TOP + 125.2;
      if (u >= 0.506) {
        const popU = clamp01((u - 0.506) / 0.028);
        const popScale = popU < 0.64 ? lerp(0, 1.18, popU / 0.64) : lerp(1.18, 1.0, (popU - 0.64) / 0.36);

        // Expanding ripple ring
        if (u >= 0.522 && u <= 0.56) {
          const rp = (u - 0.522) / 0.038;
          ctx.save();
          ctx.globalAlpha *= (1 - rp) * 0.8;
          ctx.beginPath();
          ctx.arc(cx, cy, 21.3 * lerp(1, 1.9, easeOutCubic(rp)), 0, Math.PI * 2);
          ctx.strokeStyle = "#22c55e";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        }

        // Green filled badge
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(popScale, popScale);
        ctx.beginPath();
        ctx.arc(0, 0, 21.3, 0, Math.PI * 2);
        ctx.fillStyle = "#22c55e";
        ctx.fill();

        // Checkmark stroke draw
        if (u >= 0.53) {
          const ck = easeOutCubic((u - 0.53) / 0.025);
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 3.4;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.beginPath();
          ctx.moveTo(-9, 0.5);
          if (ck < 0.38) {
            const p = ck / 0.38;
            ctx.lineTo(lerp(-9, -2.5, p), lerp(0.5, 7, p));
          } else {
            const p = (ck - 0.38) / 0.62;
            ctx.lineTo(-2.5, 7);
            ctx.lineTo(lerp(-2.5, 9.5, p), lerp(7, -6, p));
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      const localSec = (u - 0.55) * TOUR_DUR;
      SENT_ROWS.forEach((rect, i) => {
        const k = easeOutCubic((localSec - i * 0.25) / 0.45);
        drawCropSlice(ctx, this.images[5], rect, 931.5, VIEW_H, k, 0, (1 - k) * 6);
      });
      if (u >= 0.665 && u <= 0.745) {
        const hv = Math.min(clamp01((u - 0.665) / 0.02), clamp01((0.745 - u) / 0.015));
        drawHighlightBox(ctx, 3.8, 179.9, 101.0, 19.0, hv);
      }
      ctx.restore();
    }

    // Screen 4: Transaction History
    if (s4 > 0.005) {
      ctx.save();
      ctx.globalAlpha *= s4;
      drawCoverImage(ctx, this.images[6], 0, VIEW_TOP, LOGICAL_W, VIEW_H);
      const localSec = (u - 0.75) * TOUR_DUR;
      HISTORY_ROWS.forEach((rect, i) => {
        const k = easeOutCubic((localSec - i * 0.07) / 0.55);
        drawCropSlice(ctx, this.images[7], rect, 931.5, VIEW_H, k, (1 - k) * -14, 0);
      });
      if (u >= 0.915 && u <= 0.995) {
        const hv = Math.min(clamp01((u - 0.915) / 0.02), clamp01((0.995 - u) / 0.015));
        drawHighlightBox(ctx, 3.8, 32.0, 101.0, 19.5, hv);
      }
      ctx.restore();
    }

    // Product tour cursor
    if (inTour) {
      const [cxPct, cyPct] = interpStops(u, [
        [0.0, 0.037, 0.094],
        [0.06, 0.037, 0.094],
        [0.18, 0.691, 0.382],
        [0.26, 0.691, 0.382],
        [0.4, 0.419, 0.283],
        [0.51, 0.419, 0.283],
        [0.65, 0.062, 0.428],
        [0.76, 0.062, 0.428],
        [0.9, 0.037, 0.094],
        [1.0, 0.037, 0.094],
      ]);
      const clicks = [0.214, 0.464, 0.714, 0.964];
      let pressScale = 1;
      let rippleProg = 0;
      for (const cm of clicks) {
        if (Math.abs(u - cm) < 0.006) pressScale = 0.82;
        if (u >= cm - 0.004 && u <= cm + 0.022) {
          rippleProg = clamp01((u - (cm - 0.004)) / 0.026);
        }
      }
      drawCursor(ctx, cxPct * LOGICAL_W, VIEW_TOP + cyPct * VIEW_H, pressScale, rippleProg, 1);
    }
  }

  dispose() {
    this.texture.dispose();
  }
}
