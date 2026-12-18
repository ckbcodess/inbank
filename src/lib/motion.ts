/**
 * Motion tokens for Framer Motion and any JS that needs a number. The CSS side is in globals.css
 * (`duration-press|hover|reveal|move|entrance|modal|toast`, `ease-settle|standard|inOut|snappy`); keep the two in step.
 *
 * Generated from NIBS Motion Lab (/motion-lab).
 *
 * Pick by purpose, not by number:
 * - press     feedback while a finger or cursor is down (scale on tap)
 * - hover     hover and small state changes (colour, border)
 * - reveal    something appearing or disappearing in place (fade, expand)
 * - move      a larger thing travelling or turning (a sheet)
 * - entrance  a number or bar settling in after the page loads
 * - modal     modal dialog pop/zoom and backdrop transitions
 * - toast     toast notifications sliding into view
 */

import type { Variants } from "framer-motion";

/** Base duration speeds in seconds. */
export const SPEED = {
  fast: 0.2,
  base: 0.4,
  slow: 0.6,
} as const;

/** Seconds, for Framer Motion's `transition.duration`. Kept in lockstep with CSS --dur-*. */
export const DURATION = {
  // Speed tiers
  fast: SPEED.fast,
  base: SPEED.base,
  slow: SPEED.slow,

  // Semantic mappings
  press: 0.2,
  hover: 0.14,
  reveal: SPEED.base,
  move: SPEED.base,
  entrance: SPEED.fast,
  modal: 0.15,
  toast: 0.15,
  /** A highlight passing once across a control, e.g. the Sidi launcher's amber sweep. */
  sweep: 1.6,
  /** One lap of the route-loading streak across the top edge. JS only, so it has no CSS twin. */
  streak: 2,
  /** How long a load may take before anything says it's loading (CSS --dur-loading-wait). */
  loadingWait: 0.3,
} as const;

/** Cubic-bezier curves, for Framer Motion's `transition.ease`. */
export const EASE = {
  settle: [0.2, 0.8, 0.2, 1],
  standard: [0, 0, 0.2, 1],
  inOut: [0.4, 0, 0.2, 1],
  snappy: [0.16, 1, 0.3, 1],
  bounce: [0.34, 1.56, 0.64, 1],
} as const;

/** Spring physics presets. Reach for `settle` first; it never overshoots. */
export const SPRING = {
  settle: { type: "spring", stiffness: 360, damping: 28, mass: 0.8 },
  snappy: { type: "spring", stiffness: 400, damping: 32, mass: 1 },
  gentle: { type: "spring", stiffness: 180, damping: 24, mass: 1 },
  /** The list hover fill gliding row to row: stiff and just under critical, so it lands in about 60ms and keeps up with the cursor. */
  glide: { type: "spring", stiffness: 3200, damping: 96, mass: 0.8 },
} as const;

/** Which way a step was reached from: forward (1) or back (-1). */
export type StepDirection = 1 | -1;

/** How far a step travels sideways as it swaps in. */
const SWIPE_PX = 28;

/**
 * The step swipe, shared by every step-by-step flow (the business request, Bulk Transfer, the first-run welcome): a step
 * moves forward left (enter from the right) and backward right (enter from the left). Use it through `StepSwipe`
 * (`components/ui/step-swipe.tsx`), or with `AnimatePresence mode="wait"` and `custom={direction}`.
 *
 * A tween, not a spring: a spring's long tail keeps moving the text by fractions of a pixel after the eye has
 * stopped following it, which reads as a shimmer at the end. `settle` lands exactly on the final pixel.
 */
export const stepSwipe: Variants = {
  enter: (dir: StepDirection) => ({ x: dir * SWIPE_PX, opacity: 0 }),
  center: {
    x: 0,
    opacity: 1,
    transition: { x: { duration: DURATION.move, ease: EASE.settle }, opacity: { duration: DURATION.entrance, ease: EASE.settle } },
  },
  exit: (dir: StepDirection) => ({
    x: -dir * SWIPE_PX,
    opacity: 0,
    transition: { x: { duration: DURATION.hover, ease: EASE.settle }, opacity: { duration: DURATION.hover } },
  }),
};
