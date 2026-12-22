/**
 * Analytical rigid-body roll & C2-smooth Euler's-disk topple physics + C1-smooth studio B-roll
 * camera choreography for the R3F Personal Internet Banking hero film (Light & Dark modes).
 *
 * Timeline (seconds):
 *  0.00 -> 1.15 : Zoomed-in macro shot on the honed stone platform as a mirror-luster sterling
 *                 silver coin rolls briskly left-to-right across the apron in front of the closed MacBook Pro.
 *  1.15 -> 3.35 : Smooth Euler's disk roll-to-topple physics: momentum brakes under stone friction,
 *                 coin leans & accelerates into graceful precession, then eases smoothly (zero-jerk
 *                 d/dt = 0 & d2/dt2 = 0) flat face-up onto the stone (GCB Eagle upright!).
 *  3.18 -> 4.30 : Subtle metallic silver ripple radiates across the stone plinth from the settling coin.
 *  3.32 -> 4.82 : MacBook Pro lid smoothly opens in 3D (+109.5 deg -> 0 deg) on its hinge pivot.
 *  3.82 -> 4.72 : Liquid Retina display wakes smoothly from pure OLED black into the crisp Login UI.
 *  3.15 -> 5.00 : B-roll camera rises & pulls back smoothly to the iconic wide stone platform shot
 *                 while the flat coin gracefully scales away (3.85 -> 4.70s).
 *  5.00 -> 6.10 : Wide platform establishing hold as the Login cursor enters (5.20s) & types.
 *  6.10 -> 13.0 : Studio camera glides forward to hero framing, then breathes gently forever.
 */

export const COIN_R = 0.46;
export const COIN_HALF_T = 0.04;
export const COIN_Z = 2.48;

export const T_TOPPLE_END = 3.35;
export const T_RIPPLE_START = 3.18;
export const T_LID_OPEN_START = 3.32;
export const T_LID_OPEN_END = 4.82;
export const T_CAM_END = 13.0;

/** Verified closing angle for MacBook Pro GLB hinge pivot (VCQqxpxkUlzqcJI_62): +109.5 deg closes flush. */
export const LID_CLOSED_RAD = (109.5 * Math.PI) / 180;

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

export const smooth3 = (x: number) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};

export const smooth5 = (x: number) => {
  const t = clamp01(x);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

export const easeInOutExpo = (x: number) => {
  const t = clamp01(x);
  if (t === 0 || t === 1) return t;
  return t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2;
};

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** C1-smooth monotone cubic Hermite spline (Fritsch-Carlson) — zero velocity kinks or overshoot. */
export function makeSpline(pts: readonly [number, number][]) {
  const n = pts.length;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  }
  const m = new Array<number>(n).fill(0);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) {
      m[i] = 0;
    } else {
      const w1 = 2 * (xs[i + 1] - xs[i]) + (xs[i] - xs[i - 1]);
      const w2 = xs[i + 1] - xs[i] + 2 * (xs[i] - xs[i - 1]);
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
  }
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
    }
  }
  return function evalAt(t: number) {
    if (t <= xs[0]) return ys[0];
    if (t >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (i < n - 2 && t > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    const s = (t - xs[i]) / h;
    const s2 = s * s;
    const s3 = s2 * s;
    return (
      (2 * s3 - 3 * s2 + 1) * ys[i] +
      (s3 - 2 * s2 + s) * h * m[i] +
      (-2 * s3 + 3 * s2) * ys[i + 1] +
      (s3 - s2) * h * m[i + 1]
    );
  };
}

function integrateNormalized(vFn: (t: number) => number, T: number, xStart: number, xEnd: number, steps = 1000) {
  const dt = T / steps;
  const xs = new Float64Array(steps + 1);
  let acc = 0;
  for (let i = 0; i < steps; i++) {
    const t0 = i * dt;
    const tm = t0 + dt * 0.5;
    const t1 = t0 + dt;
    acc += (dt / 6) * (vFn(t0) + 4 * vFn(tm) + vFn(t1));
    xs[i + 1] = acc;
  }
  const scale = (xEnd - xStart) / acc;
  return (t: number) => {
    const u = clamp01(t / T) * steps;
    const i = Math.min(steps - 1, Math.floor(u));
    const f = u - i;
    return xStart + lerp(xs[i], xs[i + 1], f) * scale;
  };
}

// ---------- Platform Sterling Silver Coin Physics (y = 0 is the honed stone platform top) ----------

const X_START = -2.35;
const X_REST = 0.08;
const T_TOPPLE_START = 1.15;
const T_BRAKE_END = 2.05;

function coinForwardVelocityRaw(t: number) {
  if (t < 0.85) return lerp(1.75, 1.38, smooth5(t / 0.85));
  if (t < T_BRAKE_END) return lerp(1.38, 0, smooth5((t - 0.85) / (T_BRAKE_END - 0.85)));
  return 0;
}

const coinBaseXEval = integrateNormalized(coinForwardVelocityRaw, T_BRAKE_END, X_START, X_REST);

// 2 full graceful precessions (4*PI -> ends at 0 mod 2*PI); shortest alignment keeps the GCB Eagle upright!
const PRECESS_TOTAL = Math.PI * 4;
const ROLL_AT_BRAKE = -(X_REST - X_START) / COIN_R;
const ROLL_ALIGNED_END = Math.round((ROLL_AT_BRAKE + PRECESS_TOTAL) / (Math.PI * 2)) * Math.PI * 2 - PRECESS_TOTAL;
const ROLL_ALIGN_DELTA = ROLL_ALIGNED_END - ROLL_AT_BRAKE;

export interface CoinPhysicsState {
  x: number;
  y: number;
  z: number;
  precessY: number;
  tiltX: number;
  rollZ: number;
  scale: number;
  heightAboveStone: number;
  flatness: number; // 0 = vertical rim, 1 = flat face-up
  visible: boolean;
}

/**
 * Evaluates the coin's rigid-body pose directly on the honed stone platform (y = 0):
 *  - Pure weighted no-slip roll (0.00 -> 1.15s)
 *  - Smooth Euler's-disk roll-to-topple (1.15 -> 3.35s): builds precession momentum through the
 *    middle of the lean, then decelerates via quintic C2 easing (zero velocity & zero acceleration
 *    at u = 1) so the coin cushions effortlessly flat face-up with zero abrupt stop!
 *  - Graceful sink/scale-away as the MacBook Pro opens (3.85 -> 4.70s)
 */
export function evalCoinState(t: number): CoinPhysicsState {
  let x = coinBaseXEval(Math.min(t, T_BRAKE_END));
  let z = COIN_Z;
  let precessY = 0;
  let tiltX = 0;
  let rollZ = -(x - X_START) / COIN_R;

  if (t >= T_TOPPLE_START && t < T_TOPPLE_END) {
    const u = (t - T_TOPPLE_START) / (T_TOPPLE_END - T_TOPPLE_START);

    // Quintic-eased inclination β (0 -> π/2): dβ/dt = 0 & d2β/dt2 = 0 at both u = 0 and u = 1
    const betaBase = (Math.PI / 2) * smooth5(Math.pow(u, 1.15));
    // Gentle mid-late rim flutter that fades completely out before u = 0.88 so the final cushion is silky
    const flutterEnv = smooth3((u - 0.42) / 0.2) * (1 - smooth5((u - 0.68) / 0.2));
    const flutter = 0.032 * flutterEnv * Math.abs(Math.sin(u * u * 22));
    const beta = Math.min(Math.PI / 2, Math.max(0, betaBase - flutter));
    tiltX = -beta;

    // Precession ψ(u): builds genuine speed through u = 0.4..0.72, then glides via smooth5 to zero velocity at u = 1!
    const pPhase = smooth5(Math.pow(u, 1.42));
    precessY = PRECESS_TOTAL * pPhase;

    // Tightening center-of-mass orbit on the stone that also eases C2-smoothly to 0 at u = 1
    const orbitDecay = Math.pow(1 - smooth5(u), 1.35);
    const orbitR = 0.13 * Math.sin(beta) * orbitDecay;
    x += Math.cos(precessY) * orbitR;
    z += Math.sin(precessY) * orbitR;

    // Velocity-matched quintic alignment so the eagle lands 100% upright with zero angular snap
    rollZ += smooth5(u) * ROLL_ALIGN_DELTA;
  } else if (t >= T_TOPPLE_END) {
    // Flat face-up on the honed stone platform (eagle upright!)
    tiltX = -Math.PI / 2;
    precessY = PRECESS_TOTAL;
    rollZ = ROLL_ALIGNED_END;
  }

  // Exact tangent contact height above stone platform y = 0 for any tilt angle (zero clipping, zero floating)
  const absCos = Math.abs(Math.cos(tiltX));
  const absSin = Math.abs(Math.sin(tiltX));
  const y = COIN_R * absCos + COIN_HALF_T * absSin;

  // Graceful scale-down & subtle sink once the MacBook lid opens and claims hero focus (3.85 -> 4.70s)
  let scale = 1;
  let sink = 0;
  if (t > 3.85) {
    const su = clamp01((t - 3.85) / 0.85);
    const e = easeInOutExpo(su);
    scale = 1 - e;
    sink = e * 0.036;
  }

  return {
    x,
    y: Math.max(0.002, y - sink),
    z,
    precessY,
    tiltX,
    rollZ,
    scale,
    heightAboveStone: 0,
    flatness: absSin,
    visible: scale > 0.002,
  };
}

/**
 * Subtle silver studio light-ripple expanding across the honed stone platform as the coin
 * settles flat (3.18 -> 4.30s), visually triggering the MacBook Pro lid awakening.
 */
export function evalStoneRipple(t: number) {
  if (t < T_RIPPLE_START || t > T_RIPPLE_START + 1.15) {
    return { radius: COIN_R, opacity: 0, visible: false };
  }
  const u = (t - T_RIPPLE_START) / 1.15;
  const radius = lerp(COIN_R * 0.92, 3.15, 1 - Math.pow(1 - u, 2.5));
  const fadeIn = smooth3(u / 0.14);
  const fadeOut = 1 - smooth3((u - 0.2) / 0.8);
  return {
    radius,
    opacity: fadeIn * fadeOut,
    visible: true,
  };
}

/**
 * Physical 3D MacBook Pro lid opening angle (radians) around the verified hinge pivot.
 * Starts cleanly closed (+109.5 deg = +1.911 rad) while the coin rolls & topples on the front apron,
 * then smoothly opens to 0 rad (full 110 deg open display) as the coin's ripple reaches the laptop.
 */
export function evalLidOpenAngle(t: number) {
  if (t <= T_LID_OPEN_START) return LID_CLOSED_RAD;
  if (t >= T_LID_OPEN_END) return 0;
  const u = (t - T_LID_OPEN_START) / (T_LID_OPEN_END - T_LID_OPEN_START);
  return LID_CLOSED_RAD * (1 - smooth5(u));
}

/**
 * Liquid Retina OLED display wake ramp (0 = pure OLED sleep black, 1 = crisp full brightness UI).
 * Wakes smoothly as the lid clears ~55 deg open (3.82 -> 4.72s) with zero white wash.
 */
export function evalScreenWake(t: number) {
  if (t <= 3.82) return 0;
  if (t >= 4.72) return 1;
  return smooth3((t - 3.82) / (4.72 - 3.82));
}

export interface LightChoreography {
  key: { intensity: number; offset: [number, number, number] };
  fill: { intensity: number; offset: [number, number, number] };
  rim: { intensity: number; offset: [number, number, number] };
  backGlow: { intensity: number; yOffset: number; scaleMul: number };
  sweepSpot: { intensity: number; pos: [number, number, number] };
  envIntensityDark: number;
  envIntensityLight: number;
  envRotY: number;
  hemiMul: number;
}

/**
 * Dramatic 4-stage sequential studio light turn-on + sweeping light motion:
 *  Stage 1 (0.05 -> 0.90s): Key bank switches on & sweeps across the rolling coin & stone platform
 *  Stage 2 (1.35 -> 2.25s): Fill bank switches on as a distinct second light beat
 *  Stage 3 (2.65 -> 3.65s): Rim bank switches on & all main light motion settles cleanly as the lid finishes opening (4.82s)
 *  Stage 4 (4.85 -> 6.10s): Warm back light & behind-platform halo rise LAST after the laptop finishes opening
 */
export function evalLightChoreography(t: number): LightChoreography {
  const s1 = smooth5((t - 0.05) / 0.85); // Beat 1: Key bank
  const s2 = smooth5((t - 1.35) / 0.85); // Beat 2: Fill bank
  const s3 = smooth5((t - 2.65) / 0.95); // Beat 3: Rim bank
  const s4 = smooth5((t - 4.85) / 1.2); // Beat 4: Back light AFTER laptop opens (4.82s)

  // Continuous sweeping motion across the intro that locks completely still at T_LID_OPEN_END (4.82s)
  const keySweep = 1 - smooth5(t / 2.6);
  const fillSweep = 1 - smooth5((t - 1.2) / 2.5);
  const rimSweep = 1 - smooth5((t - 2.4) / 2.42); // settles at 4.82s
  const envSweep = 1 - smooth5(t / 4.82); // IBL reflection sweep settles right as lid opens!
  const backRise = 1 - smooth5((t - 4.85) / 1.2);

  // Visible traveling studio sweep light across the stone apron & opening laptop (fades cleanly by 4.82s)
  const spotU = clamp01(t / 4.82);
  const spotFadeIn = smooth5(t / 0.55);
  const spotFadeOut = 1 - smooth5((t - 3.6) / 1.22);

  return {
    key: {
      intensity: s1,
      offset: [-5.6 * keySweep, -2.0 * keySweep, 4.4 * keySweep],
    },
    fill: {
      intensity: s2,
      offset: [5.4 * fillSweep, 2.8 * fillSweep, 4.5 * fillSweep],
    },
    rim: {
      intensity: s3,
      offset: [-6.4 * rimSweep, -2.2 * rimSweep, -1.8 * rimSweep],
    },
    backGlow: {
      intensity: s4,
      yOffset: -2.4 * backRise,
      scaleMul: lerp(0.45, 1.0, s4),
    },
    sweepSpot: {
      intensity: spotFadeIn * spotFadeOut,
      pos: [lerp(-5.8, 3.8, smooth3(spotU)), lerp(3.4, 5.2, smooth3(spotU)), lerp(4.8, 2.2, smooth3(spotU))],
    },
    // Distinct 3-step studio power-up on the IBL environment so every light turn-on is unmistakable!
    envIntensityDark: 0.08 + 0.32 * s1 + 0.3 * s2 + 0.3 * s3,
    envIntensityLight: 0.24 + 0.28 * s1 + 0.24 * s2 + 0.24 * s3,
    envRotY: -0.78 * envSweep,
    hemiMul: 0.15 + 0.3 * s1 + 0.28 * s2 + 0.27 * s3,
  };
}

// ---------- Main Studio B-Roll Camera (Zoomed-In Platform Coin -> Wide Establishing Shot -> Hero Push-In) ----------

const camPosX = makeSpline([
  [0.0, -1.62],
  [0.95, -0.42],
  [2.0, 0.74],
  [3.15, 1.14],
  [4.12, 2.64],
  [5.0, 3.68],
  [6.1, 3.64],
  [8.35, 2.72],
  [10.6, 1.98],
  [T_CAM_END, 1.66],
]);

const camPosY = makeSpline([
  [0.0, 1.02],
  [1.0, 1.14],
  [2.05, 1.46],
  [3.15, 1.78],
  [4.12, 2.68],
  [5.0, 3.28],
  [6.1, 3.24],
  [8.35, 2.8],
  [10.6, 2.46],
  [T_CAM_END, 2.34],
]);

const camPosZ = makeSpline([
  [0.0, 5.25],
  [1.0, 5.42],
  [2.05, 5.46],
  [3.15, 5.38],
  [4.12, 7.12],
  [5.0, 8.48],
  [6.1, 8.38],
  [8.35, 6.96],
  [10.6, 5.92],
  [T_CAM_END, 5.6],
]);

const camTargetX = makeSpline([
  [0.0, -2.22],
  [1.0, -0.82],
  [2.05, -0.02],
  [3.15, 0.02],
  [4.12, 0.05],
  [5.0, 0.06],
  [T_CAM_END, 0.03],
]);

const camTargetY = makeSpline([
  [0.0, 0.46],
  [1.0, 0.44],
  [2.05, 0.34],
  [3.15, 0.22],
  [4.12, 0.64],
  [5.0, 0.84],
  [6.1, 0.85],
  [9.7, 1.0],
  [T_CAM_END, 1.06],
]);

const camTargetZ = makeSpline([
  [0.0, COIN_Z - 0.12],
  [2.05, COIN_Z - 0.16],
  [3.15, COIN_Z - 0.3],
  [4.12, 0.8],
  [5.0, -0.22],
  [6.1, -0.24],
  [9.8, -0.4],
  [T_CAM_END, -0.44],
]);

export function evalMainCamera(t: number) {
  const tc = Math.min(t, T_CAM_END);
  let px = camPosX(tc);
  let py = camPosY(tc);
  let pz = camPosZ(tc);

  // Subtle endless studio breathing drift once settled
  if (t > 11.4) {
    const fade = smooth3((t - 11.4) / 3.0);
    const phase = ((t - 11.4) / 20) * Math.PI * 2;
    px += Math.sin(phase) * 0.24 * fade;
    py += Math.sin(phase * 0.8) * 0.06 * fade;
    pz -= Math.sin(phase) * 0.1 * fade;
  }

  return {
    pos: [px, py, pz] as [number, number, number],
    target: [camTargetX(tc), camTargetY(tc), camTargetZ(tc)] as [number, number, number],
  };
}
