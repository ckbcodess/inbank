"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { DURATION, EASE } from "@/lib/motion";

/**
 * A linear flow's steps, listed down the left on a wide screen: numbered circles joined by a line, a tick once a step
 * is done. First drawn for the business request (`EnrolmentDesktopShell`); Bulk Transfer uses it too, so the two
 * step-by-step flows read the same. A finished step can be reopened; steps not reached yet can't be. On a narrow
 * screen the flow shows `StepBar` instead.
 */
export function StepRail({
  steps,
  current,
  reached,
  onGoTo,
  className,
}: {
  /** Each step's short name: "Accounts". */
  steps: string[];
  current: number;
  /** The furthest step that can be opened; steps before it are done. */
  reached: number;
  onGoTo: (step: number) => void;
  className?: string;
}) {
  const done = (i: number) => i < reached && i !== current;
  const canGo = (i: number) => i <= reached && i !== current;

  return (
    <nav aria-label="Steps" className={className}>
      <ol className="flex flex-col">
        <AnimatePresence initial={false} mode="popLayout">
          {steps.map((name, i) => (
            <motion.li
              key={name}
              layout="position"
              initial={{ opacity: 0, transform: "translateY(-6px)" }}
              animate={{ opacity: 1, transform: "translateY(0px)" }}
              exit={{ opacity: 0, transform: "translateY(-6px)" }}
              transition={{
                layout: { duration: DURATION.entrance, ease: EASE.snappy },
                opacity: { duration: DURATION.entrance, ease: EASE.snappy },
                transform: { duration: DURATION.entrance, ease: EASE.snappy },
              }}
              className="flex gap-3"
            >
              <span className="flex flex-col items-center">
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full border text-caption font-medium transition-colors duration-reveal ease-settle",
                    done(i)
                      ? "border-primary bg-primary text-primary-foreground"
                      : i === current
                        ? "border-foreground text-foreground"
                        : "border-border text-muted-foreground",
                  )}
                >
                  {done(i) ? (
                    <Check size={12} aria-hidden="true" className="animate-in fade-in-0 zoom-in-90 duration-entrance ease-settle" />
                  ) : (
                    <span className="tabular">{i + 1}</span>
                  )}
                </span>
                {i < steps.length - 1 && (
                  <span
                    className={cn(
                      "my-1 min-h-4 w-px flex-1 transition-colors duration-reveal ease-settle",
                      i < reached ? "bg-primary" : "bg-border",
                    )}
                    aria-hidden="true"
                  />
                )}
              </span>
              <button
                type="button"
                disabled={!canGo(i)}
                onClick={() => onGoTo(i)}
                aria-current={i === current ? "step" : undefined}
                className={cn("pt-0.5 pb-5 text-left", canGo(i) && "cursor-pointer hover:underline")}
              >
                <span
                  className={cn(
                    "block text-body transition-colors duration-hover",
                    i === current ? "font-medium text-foreground" : i <= reached ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {name}
                </span>
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
    </nav>
  );
}
