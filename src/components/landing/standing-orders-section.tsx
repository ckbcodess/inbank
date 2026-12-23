"use client";

import { useEffect, useRef, useState } from "react";
import { FoldPhone } from "./fold-phone";
import { FoldPhoneTuner } from "./fold-phone-tuner";
import { sectionIntro, sectionTitle } from "@/components/ui/layout";

/**
 * "Your bank goes where you go."
 * Single unified section where the 3D Galaxy Z Flip 3 canvas spans the full section so
 * the phone never clips against an inner box edge, while the 3D framing places the open
 * L-shape phone cleanly beneath the copy. Opens autonomously once the section middle enters view.
 */
export function StandingOrdersSection() {
  const middleSentinelRef = useRef<HTMLDivElement>(null);
  const [opened, setOpened] = useState(false);

  useEffect(() => {
    const sentinel = middleSentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === "undefined") return;

    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setOpened(true);
          obs.disconnect();
        }
      },
      { threshold: 0 },
    );
    obs.observe(sentinel);
    return () => obs.disconnect();
  }, []);

  return (
    <section
      aria-labelledby="standing-title"
      className="relative w-full overflow-hidden bg-standing pt-10 pb-8 h-[min(108svh,900px)] min-h-[780px] [contain:layout_paint] lg:pt-12"
    >
      {/* Invisible marker at the exact vertical middle of the section to trigger the unfold once in view */}
      <div ref={middleSentinelRef} aria-hidden className="pointer-events-none absolute top-1/2 left-0 h-px w-full" />

      {/* Copy cleanly anchored at the top of the section */}
      <div className="relative z-10 mx-auto flex max-w-[40rem] flex-col items-center px-5 text-center sm:px-6">
        <h2 id="standing-title" className={sectionTitle}>
          Your bank goes where you go.
        </h2>
        <p className={`${sectionIntro} max-w-[32rem]`}>
          Check balances, pay bills and send money from your phone, any time of day, wherever you are.
        </p>
      </div>

      {/* Full-section 3D stage behind the copy so the phone has generous headroom and never clips */}
      <div className="pointer-events-none absolute inset-0 z-0">
        <FoldPhone
          screen="/images/fold-screen-live.webp"
          alt="A Samsung Galaxy Z Flip 3 opening into Flex Mode to reveal the GCB Internet Banking dashboard"
          opened={opened}
        />
      </div>

      {process.env.NODE_ENV === "development" ? <FoldPhoneTuner /> : null}
    </section>
  );
}
