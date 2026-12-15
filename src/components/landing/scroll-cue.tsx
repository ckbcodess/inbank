import type { CSSProperties } from "react";
import { container } from "@/components/ui/layout";
import { ChevronDown } from "@/components/ui/icons";

/**
 * Says there is more below the desktop hero, which nearly fills the screen, and goes to the
 * first section. Three stacked chevrons light up one after another, so the light runs
 * downwards. It arrives last and fades as soon as the page scrolls (landing.css). Below lg the hero is shorter than
 * the screen's content, so the page itself shows there is more.
 */
export function ScrollCue({ style }: { style?: CSSProperties }) {
  return (
    <div className="scroll-cue pointer-events-none absolute inset-x-0 hidden lg:block">
      <div className={container}>
        <div className="hero-enter w-fit" style={style}>
          <a
            href="#get-started"
            className="press group pointer-events-auto inline-flex h-10 items-center gap-2 text-small font-medium text-hero-body"
          >
            Scroll for more
            <span aria-hidden className="scroll-cue-wave">
              <ChevronDown size={16} strokeWidth={1.9} />
              <ChevronDown size={16} strokeWidth={1.9} />
              <ChevronDown size={16} strokeWidth={1.9} />
            </span>
          </a>
        </div>
      </div>
    </div>
  );
}
