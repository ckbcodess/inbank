"use client";

import { useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { stepSwipe, type StepDirection } from "@/lib/motion";

/** Infer forward/backward motion from a flow's ordered steps. */
export function useStepSwipeDirection(stepKey: string | number, order: readonly (string | number)[]): StepDirection {
  const previous = useRef(stepKey);
  const direction = useRef<StepDirection>(1);
  if (previous.current !== stepKey) {
    const from = order.indexOf(previous.current);
    const to = order.indexOf(stepKey);
    direction.current = from < 0 || to < 0 || to >= from ? 1 : -1;
    previous.current = stepKey;
  }
  return direction.current;
}

/**
 * One step of a step-by-step flow, swiping in from the side it was reached from and out the other way (`stepSwipe`).
 * `mode="wait"` mounts one step at a time, and in the gap between the old step leaving and the new one arriving the
 * page would collapse and jump back; so the box holds the old step's height until the new one has settled.
 */
export function StepSwipe({
  stepKey,
  direction,
  className,
  onExitComplete,
  children,
}: {
  /** Changes when the step does. */
  stepKey: string | number;
  direction: StepDirection;
  className?: string;
  onExitComplete?: () => void;
  children: ReactNode;
}) {
  const step = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState<number>();

  return (
    <div style={{ minHeight: held }}>
      <AnimatePresence
        mode="wait"
        custom={direction}
        initial={false}
        onExitComplete={onExitComplete}
      >
        <motion.div
          key={stepKey}
          ref={step}
          custom={direction}
          variants={stepSwipe}
          initial="enter"
          animate="center"
          exit="exit"
          // Its own layer, so the text moves on the GPU and isn't re-drawn at a new sub-pixel offset every frame.
          style={{ willChange: "transform, opacity" }}
          onAnimationStart={(definition) => {
            if (definition === "exit") setHeld(step.current?.offsetHeight);
          }}
          onAnimationComplete={(definition) => {
            if (definition === "center") setHeld(undefined);
          }}
          className={className}
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
