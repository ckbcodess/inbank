"use client";

/**
 * The business request (/business/register/company) on a wide screen: the steps down the left, the form beside them
 * (designer, 2026-11-26: layout 2 of the five desktop explorations, without its summary panel). It is only a frame:
 * the page owns the flow and hands in the current step's content and its button, so the card (phones, narrow
 * windows, the Dev Mode switch) and this layout behave the same.
 *
 * A finished step can be reopened from the list; steps not reached yet can't be. Back, above the title, goes one step
 * back, the same as Previous, and on the first step it leaves the form (with the leave pop-up). Previous, beside the
 * button, isn't shown on the first step (designer, 2026-11-26; Back made to match Previous, 2026-11-29).
 */

import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { StepSwipe } from "@/components/ui/step-swipe";
import { ChevronLeft } from "@/components/ui/icons";
import AuthHeader from "@/components/auth/AuthHeader";
import ActionDock from "@/components/ui/action-dock";
import { Button } from "@/components/ui/button";
import { StepRail } from "@/components/ui/step-rail";
import { type StepDirection } from "@/lib/motion";

export interface ShellStep {
  /** Short name in the step list: "Accounts". */
  nav: string;
  /** The step's title: "Accounts". */
  title: string;
}

/** Places an element in the entrance stagger (`enter-rise` in globals.css): 0 rises first, then 1, and so on. */
const enterAt = (i: number) => ({ "--enter-index": i }) as CSSProperties;

export default function EnrolmentDesktopShell({
  steps,
  current,
  reached,
  onGoTo,
  description,
  onBack,
  onPrevious,
  onFinishLater,
  action,
  children,
}: {
  steps: ShellStep[];
  current: number;
  /** The furthest step opened so far; steps before it are done and can be returned to. */
  reached: number;
  onGoTo: (step: number) => void;
  description?: string;
  /** Back, above the title: one step back, or leaves the form from the first step. */
  onBack: () => void;
  /** Previous, beside the button: one step back. Left out on the first step. */
  onPrevious?: () => void;
  /** Leave and carry on later, opposite Back. Only once the answers are being saved. */
  onFinishLater?: () => void;
  /** The step's main button. */
  action: ReactNode;
  /** The step's content. */
  children: ReactNode;
}) {
  const step = steps[current];
  // Forward or back, from the step before: set while rendering, so the swap uses the new direction on its first frame.
  const [swipe, setSwipe] = useState<{ at: number; dir: StepDirection }>({ at: current, dir: 1 });
  if (swipe.at !== current) setSwipe({ at: current, dir: current > swipe.at ? 1 : -1 });
  const pane = useRef<HTMLDivElement>(null);

  return (
    // Clipped: the footer rises 10px on entry, and that must not make the page briefly scroll (which shifts the layout).
    <div data-auth-shell className="shell-backdrop min-h-dvh overflow-hidden text-foreground">
      <AuthHeader />
      <div className="flex h-dvh pt-14">
        <StepRail
          steps={steps.map((s) => s.nav)}
          current={current}
          reached={reached}
          onGoTo={onGoTo}
          className="w-64 shrink-0 border-r border-border px-8 py-12"
        />

        {/* The form scrolls; the row with Previous and the step's button stays pinned to the bottom of the screen
            (designer, 2026-11-26), so the next move is always in view however long the step is. */}
        <main className="shell-card flex min-w-0 flex-1 flex-col">
          <div ref={pane} className="custom-scrollbar scroll-fade min-h-0 flex-1 overflow-y-auto px-12 py-12">
            <div className="mx-auto flex max-w-[600px] flex-col gap-8">
              {/* Wrapped, because the button has its own transition utilities (enter-rise sets the transition). */}
              <div className="enter-rise -mb-2 flex items-center justify-between gap-4" style={enterAt(0)}>
                <button
                  type="button"
                  onClick={onBack}
                  aria-label="Back"
                  className="relative inline-flex cursor-pointer items-center gap-2 text-body font-medium text-muted-foreground transition-[color,opacity] duration-hover after:absolute after:-inset-2 hover:text-foreground active:opacity-70"
                >
                  <ChevronLeft size={16} aria-hidden="true" />
                  Back
                </button>
                {onFinishLater && (
                  <button
                    type="button"
                    onClick={onFinishLater}
                    className="relative cursor-pointer text-body text-muted-foreground underline underline-offset-4 transition-[color,opacity] duration-hover after:absolute after:-inset-2 hover:text-foreground active:opacity-70"
                  >
                    Finish Later
                  </button>
                )}
              </div>
              {/* The step's title, description and content rise in on entry, then swipe together between steps. The title is
                  inside the swipe, so it moves with the content. `mode="wait"` mounts one step at a time, so the footer
                  button (which submits by form id) never meets two forms. */}
              <div className="enter-rise" style={enterAt(1)}>
                <StepSwipe
                  stepKey={current}
                  direction={swipe.dir}
                  // A long step left scrolled would otherwise open the next one part-way down.
                  onExitComplete={() => pane.current?.scrollTo({ top: 0 })}
                  className="flex flex-col gap-8"
                >
                  <div className="flex flex-col gap-2">
                    <h1 className="text-h2 text-foreground">{step.title}</h1>
                    {description && <p className="text-body text-muted-foreground">{description}</p>}
                  </div>
                  {children}
                </StepSwipe>
              </div>
            </div>
          </div>
          <ActionDock
            className="enter-rise px-12"
            style={enterAt(3)}
            start={
              onPrevious && (
                // Outline, the same height as the step's button beside it (designer, 2026-11-26).
                <Button variant="outline" size="xl" onClick={onPrevious} className="min-w-40">
                  Previous
                </Button>
              )
            }
            end={action}
          />
        </main>
      </div>
    </div>
  );
}
