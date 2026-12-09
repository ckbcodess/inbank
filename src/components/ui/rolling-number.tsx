"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { isAppBooted, whenAppBooted } from "@/lib/app-splash";
import { DURATION, EASE } from "@/lib/motion";

/**
 * A whole number whose digits roll up from zero when it first appears, and roll to the new digit if it changes.
 * Each digit is a column of 0 to 9 slid into place (after the first-load splash starts to leave), so the width stays put and `.tabular` lines up. Reduced motion is
 * handled globally by MotionProvider.
 */
export function RollingNumber({ value, className }: { value: number; className?: string }) {
  // On a full refresh the splash covers the page first: hold at zero until it starts to leave.
  const [ready, setReady] = useState(isAppBooted);
  useEffect(() => whenAppBooted(() => setReady(true)), []);
  if (value <= 0) return <span className={className}>0</span>;
  const digits = String(Math.max(0, Math.round(value))).split("");
  return (
    <span className={className} aria-label={String(value)} role="img">
      <span aria-hidden="true" className="inline-flex overflow-hidden leading-[1.4]" style={{ height: "1.4em" }}>
        {digits.map((d, i) => (
          <motion.span
            key={`${digits.length - i}`}
            className="flex flex-col"
            initial={{ y: "0em" }}
            animate={{ y: ready ? `${-Number(d) * 1.4}em` : "0em" }}
            transition={{ duration: DURATION.slow + 0.2, ease: EASE.settle, delay: (ready ? 0.1 : 0) + i * 0.04 }}
          >
            {Array.from({ length: 10 }, (_, n) => (
              <span key={n} className="block" style={{ height: "1.4em" }}>
                {n}
              </span>
            ))}
          </motion.span>
        ))}
      </span>
    </span>
  );
}
