"use client";

import { useEffect, useRef } from "react";

/**
 * A circle that fills its whole section while the section is entering the screen,
 * then shrinks back to its own size as the section's centre reaches mid-screen.
 * Scroll position drives it frame by frame, so it reverses on scroll up.
 * Reduced motion shows it at its own size. Sets --circle-x/-y/-r on the section
 * so other layers can clip to the circle.
 */
export function MorphCircle({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const circle = ref.current;
    const section = circle?.closest("section");
    if (!circle || !section) return;
    const track = section.closest<HTMLElement>("[data-fold-track]");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;

    const update = () => {
      frame = 0;
      const vh = window.innerHeight;
      const s = section.getBoundingClientRect();
      // Unscaled geometry: offsetWidth ignores the scale we set.
      const size = circle.offsetWidth;
      const c = circle.getBoundingClientRect();
      const cx = c.left + c.width / 2;
      const cy = c.top + c.height / 2;
      // Scale that makes the circle reach the section's farthest corner.
      const reach = Math.max(
        Math.hypot(s.left - cx, s.top - cy),
        Math.hypot(s.right - cx, s.top - cy),
        Math.hypot(s.left - cx, s.bottom - cy),
        Math.hypot(s.right - cx, s.bottom - cy),
      );
      const full = Math.max((reach * 2) / size, 1);
      // Inside a pinned track: 0 as the track enters the screen, 1 as it pins (its centred
      // copy is then at mid-screen). Otherwise: 0 as the section's top enters, 1 once its
      // centre is at mid-screen.
      // In a pinned track it must be gone before the phone starts opening, which is
      // --fold-start (vh) before the pin; so it ends at whichever comes first.
      const tr = track?.getBoundingClientRect();
      let raw: number;
      if (tr) {
        const start = Math.max(parseFloat(getComputedStyle(track!).getPropertyValue("--fold-start")) || 0, 0) * (vh / 100);
        raw = (vh - tr.top) / Math.max(vh - start, vh * 0.25);
      } else {
        raw = (vh - s.top) / (vh / 2 + s.height / 2);
      }
      const t = Math.min(Math.max(raw, 0), 1);
      const p = reduced.matches ? 1 : t * t * (3 - 2 * t);
      // Pinned: shrink all the way to nothing. Otherwise settle at the circle's own size.
      const scale = track ? full * (1 - p) : full + (1 - full) * p;
      circle.style.scale = scale.toFixed(4);
      // In a pinned track the circle is gone by mid-screen: fade it out over the last 25%.
      if (track) {
        const f = Math.min(Math.max((t - 0.75) / 0.25, 0), 1);
        circle.style.opacity = reduced.matches ? "0" : (1 - f * f * (3 - 2 * f)).toFixed(3);
      }
      // Circle geometry in section coordinates, for text masked by the circle.
      section.style.setProperty("--circle-x", `${(cx - s.left).toFixed(1)}px`);
      section.style.setProperty("--circle-y", `${(cy - s.top).toFixed(1)}px`);
      section.style.setProperty("--circle-r", `${((size / 2) * scale).toFixed(1)}px`);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    reduced.addEventListener("change", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      reduced.removeEventListener("change", schedule);
    };
  }, []);

  return <div ref={ref} aria-hidden className={`rounded-full will-change-[scale] ${className}`} />;
}
