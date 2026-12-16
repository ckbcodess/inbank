import { defaultStyle, duration, hexToRgb, type Palette, type WaveStyleInput, type WaveType } from "distortion-waves";

/**
 * How the distortion wave on `PaymentSuccessScreen` behaves. The defaults are what ships.
 * `/sandbox/success-wave` tunes these and copies a block to bake in here.
 */

/** Feel dials are multipliers on the wave type's own defaults. 1 = default, 0 = off, 2 = double. */
export interface WaveFeel {
  /** How strongly the wave gathers and pulls toward its source. */
  pinch: number;
  /** How wide an area the pinch bends: the size of the gather and the width of the lens around the front. */
  pinchRadius: number;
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
  /** Off: no eagle splash and no wave; the success page appears with its check. */
  enabled: boolean;
  /** Milliseconds the still GCB eagle splash shows before the wave carries it into the success page. The wave also
   waits until both pictures are taken, so this is the least it shows. */
  holdMs: number;
  type: WaveType;
  /** Radius, in CSS pixels, used to shape the wave's edge around rounded content. */
  radius: number;
  /** How strongly the wave front leans toward its focus point, expressed as a fraction of its maximum angle. */
  squeezeAngle: number;
  /** Capture the settled success screen so the WebGL wave can refract its content. */
  bend: boolean;
  palette: WavePalette;
  feel: WaveFeel;
  origin: WaveOrigin;
}

export const SUCCESS_WAVE_DEFAULTS: SuccessWaveSettings = {
  enabled: true,
  holdMs: 400,
  type: "vertical",
  radius: 0,
  squeezeAngle: 0.59,
  bend: true,
  palette: {
    colors: ["#35BA00", "#8CEB5A", "#00C46E", "#BEFA82", "#28A03C", "#6EE1A0", "#5AD228"],
    ahead: "#ffd500",
    behind: "#ffeb14",
  },
  feel: { pinch: 0.15, pinchRadius: 1, ripple: 0.5, fill: 0.7, viscosity: 1, softness: 0.3, sparkle: 0.25, speed: 1 },
  origin: { mode: "point", x: 0.5, y: 0.4 },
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

/** Sparkles per unit of the Sparkle dial, over the package's own count (64 vertical, 89 centre). */
export const SPARKLE_DENSITY = 3;

/**
 * Turns the feel dials and squeeze angle into the wave's own numbers. Feel dials scale the type's defaults.
 * `speed` divides every time-based number, which is what sets the wave's duration (see `duration()` in the package).
 */
export function waveStyleFor(type: WaveType, feel: WaveFeel, squeezeAngle = SUCCESS_WAVE_DEFAULTS.squeezeAngle): WaveStyleInput {
  const b = defaultStyle(type);
  const time = 1 / Math.max(feel.speed, 0.01);
  return {
    // Shape: pinch sets how hard the front bends the page, pinchRadius how wide an area it bends. Bend values remain subtle since the page itself is not captured.
    pull: b.pull * feel.pinch,
    inhale: b.inhale * feel.pinchRadius,
    amplitude: b.amplitude * feel.pinch,
    aberration: b.aberration * feel.pinch,
    // The shader divides by the lens width, so it never reaches 0.
    lensWidth: b.lensWidth * Math.max(feel.pinchRadius, 0.1),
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
    particleCount: Math.round(b.particleCount * feel.sparkle * SPARKLE_DENSITY),
    particleSize: b.particleSize * feel.sparkle,
    orientation: squeezeAngle,
    anticipation: b.anticipation * time,
    travel: b.travel * time,
    linger: b.linger * time,
    rimFade: b.rimFade * time,
    hairlineLinger: b.hairlineLinger * time,
    hairlineFade: b.hairlineFade * time,
    particleLife: b.particleLife * time,
    // No outline: the package's hairline draws a frame around the wave's area, which read as a line sweeping the screen.
    hairlineOpacity: 0,
    hairlineWidth: 0,
  };
}

/** When the front leaves its source, as a share (0–1) of the whole run: where the eagle turns into the check. */
export function waveLaunchAt(type: WaveType, style: WaveStyleInput): number {
  const { palette: _palette, ...numbers } = style;
  void _palette;
  const full = { ...defaultStyle(type), ...numbers };
  const total = duration(full);
  return total > 0 ? full.anticipation / total : 0;
}
