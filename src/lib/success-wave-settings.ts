import { defaultStyle, duration, hexToRgb, type Palette, type WaveStyleInput, type WaveType } from "distortion-waves";

/**
 * How the distortion wave on `PaymentSuccessScreen` behaves. The defaults are what ships.
 * `/sandbox/success-wave` tunes these and copies a block to bake in here.
 */

/** Feel dials are multipliers on the wave type's own defaults. 1 = default, 0 = off, 2 = double. */
export interface WaveFeel {
  /** How strongly the wave gathers and pulls toward its source. */
  pinch: number;
  /** The ripple: the bulge and coloured ring that swell out from the front. Lower it to lose the ring look. */
  ripple: number;
  /** Opacity multiplier for the colour fill across the wave. */
  fill: number;
  /** Trail length and trailing blur multiplier, used as a practical viscosity control. */
  viscosity: number;
  /** How soft the blur is around the front. */
  softness: number;
  /** How many particles fly off the front, and how big they are. */
  sparkle: number;
  /** How fast the whole wave runs. Above 1 is faster. */
  speed: number;
}

/** A gradient of colours, as hex. `colors` run along the front; `ahead` and `behind` colour its two edges. */
export interface WavePalette {
  colors: string[];
  ahead: string;
  behind: string;
}

/** Where the wave starts: the success badge, or a point on the wave's own area (x and y are 0–1 of its width and height). */
export interface WaveOrigin {
  mode: "badge" | "point";
  x: number;
  y: number;
}

export interface SuccessWaveSettings {
  /** Off: the screen appears with no wave at all. */
  enabled: boolean;
  /** Milliseconds after the content has revealed before the wave starts. Lets the entrance animations finish first. */
  delayMs: number;
  /** Milliseconds for the badge to morph from the eagle into the check. */
  morphMs: number;
  /** Milliseconds before the rest of the content (title text, cards, buttons) reveals. */
  revealMs: number;
  type: WaveType;
  /** Radius, in CSS pixels, used to shape the wave's edge around rounded content. */
  radius: number;
  /** How strongly the wave front leans toward its focus point, expressed as a fraction of its maximum angle. */
  squeezeAngle: number;
  /** Apply a live SVG displacement to the content; the WebGL wave itself never captures the page. */
  bend: boolean;
  palette: WavePalette;
  feel: WaveFeel;
  origin: WaveOrigin;
}

export const SUCCESS_WAVE_DEFAULTS: SuccessWaveSettings = {
  enabled: true,
  delayMs: 0,
  morphMs: 450,
  revealMs: 850,
  type: "vertical",
  radius: 62,
  squeezeAngle: 0.5,
  bend: true,
  palette: {
    colors: ["#35BA00", "#8CEB5A", "#00C46E", "#BEFA82", "#28A03C", "#6EE1A0", "#5AD228"],
    ahead: "#ffd500",
    behind: "#ffeb14",
  },
  feel: { pinch: 0.35, ripple: 0.15, fill: 1, viscosity: 1, softness: 1.6, sparkle: 1.4, speed: 1 },
  origin: { mode: "point", x: 0.5011709869675829, y: 0.2857142857142857 },
};

/** The distortion package's palette as a hex gradient, for the sandbox to start from. */
export const WAVE_PRESETS: Record<string, WavePalette> = {
  Colorful: { colors: ["#FFC915", "#7EC4FF", "#B428E6", "#EB64A0", "#FFB07A", "#9AA0FF", "#7FD9EE"], ahead: "#FF7AB6", behind: "#5ABEFF" },
  Green: SUCCESS_WAVE_DEFAULTS.palette,
  Ocean: { colors: ["#2878FF", "#5AC8FF", "#1450C8", "#78E6F0", "#3C96FF", "#96B4FF", "#00B4DC"], ahead: "#96E6FF", behind: "#1E46DC" },
  Sunset: { colors: ["#FF8C3C", "#FF5A78", "#FFC850", "#F0465A", "#FFAA78", "#DC5AC8", "#FF7850"], ahead: "#FFDC78", behind: "#C83CA0" },
  Mono: { colors: ["#F0F0F5", "#C8CDD7", "#FFFFFF", "#AAAFBE", "#E1E4EB", "#BEC3CD", "#F5F5FA"], ahead: "#FFFFFF", behind: "#A0A5B4" },
};

/** The palette the wave draws with. */
export function wavePalette(p: WavePalette): Palette {
  return {
    colors: p.colors.map(hexToRgb),
    ahead: hexToRgb(p.ahead),
    behind: hexToRgb(p.behind),
  };
}

/**
 * Turns the feel dials and squeeze angle into the wave's own numbers. Feel dials scale the type's defaults.
 * `speed` divides every time-based number, which is what sets the wave's duration (see `duration()` in the package).
 */
export function waveStyleFor(type: WaveType, feel: WaveFeel, squeezeAngle = SUCCESS_WAVE_DEFAULTS.squeezeAngle): WaveStyleInput {
  const b = defaultStyle(type);
  const time = 1 / Math.max(feel.speed, 0.01);
  return {
    // Shape: pull and inhale gather the front. Bend values remain subtle since the page itself is not captured.
    pull: b.pull * feel.pinch,
    inhale: b.inhale * feel.pinch,
    amplitude: b.amplitude * feel.pinch,
    aberration: b.aberration * feel.pinch,
    lensWidth: b.lensWidth * feel.pinch,
    // Ripple: the swell and the coloured ring that sits on it (swell also sets how far the picture under the ring shows).
    swell: b.swell * feel.ripple,
    rimStrength: b.rimStrength * feel.ripple,
    rimWidth: b.rimWidth * feel.ripple,
    rimPulse: b.rimPulse * feel.ripple,
    // Fill and flow: fill sets colour opacity; viscosity thickens and softens the colour trail behind the front.
    strength: b.strength * feel.fill,
    tail: b.tail * feel.viscosity,
    blurBehind: b.blurBehind * feel.softness * feel.viscosity,
    blur: b.blur * feel.softness,
    blurAhead: b.blurAhead * feel.softness,
    particleCount: Math.round(b.particleCount * feel.sparkle),
    particleSize: b.particleSize * feel.sparkle,
    orientation: squeezeAngle,
    anticipation: b.anticipation * time,
    travel: b.travel * time,
    linger: b.linger * time,
    rimFade: b.rimFade * time,
    hairlineLinger: b.hairlineLinger * time,
    hairlineFade: b.hairlineFade * time,
    particleLife: b.particleLife * time,
    // No outline: the package's hairline draws a frame around the wave's area, which read as wireframes.
    hairlineOpacity: 0,
  };
}

/** The distortion library's duration for the same style the screen will play, in seconds. */
export function waveDurationFor(type: WaveType, feel: WaveFeel, squeezeAngle = SUCCESS_WAVE_DEFAULTS.squeezeAngle): number {
  const base = defaultStyle(type);
  return duration({ ...base, ...waveStyleFor(type, feel, squeezeAngle), type, palette: base.palette });
}
