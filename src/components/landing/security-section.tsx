import type { CSSProperties } from "react";
import { Icon } from "@/components/ui/icon";
import { PillLink } from "@/components/ui/pill-link";
import { MorphCard } from "./morph-card";
import {
  SUPPORT_PHONE,
  SUPPORT_TEL,
  securityTips,
  type LandingContent,
} from "@/content/landing";

/**
 * The dark security card. It stays dark in both themes, as in the frames. It starts
 * full-bleed and settles into the page column as it reaches mid-screen (MorphCard).
 */
export function SecuritySection({
  security,
}: {
  security: LandingContent["security"];
}) {
  return (
    <section
      id="security"
      aria-labelledby="security-title"
      className="w-full overflow-hidden pb-8 lg:pb-12"
    >
      <MorphCard className="relative overflow-hidden bg-black">
        {/* Soft elliptical spotlight falling from the top center (no visible clip edge). */}
        <div
          aria-hidden
          className="pointer-events-none absolute -top-[140px] left-1/2 h-[280px] w-[520px] max-w-[90%] -translate-x-1/2"
          style={{
            background:
              "radial-gradient(ellipse 50% 60% at 50% 45%, rgb(249 198 50 / 0.1) 0%, rgb(249 198 50 / 0.035) 42%, rgb(249 198 50 / 0.008) 70%, transparent 100%)",
          }}
        />
        {/* Short, crisp 1px optical rim highlight centered on the top edge. */}
        <div
          aria-hidden
          className="pointer-events-none absolute top-0 left-1/2 h-px w-[220px] max-w-[50%] -translate-x-1/2"
          style={{
            background:
              "linear-gradient(90deg, transparent 0%, rgba(249, 198, 50, 0.18) 28%, rgba(255, 224, 130, 0.55) 44%, rgba(255, 245, 210, 0.85) 50%, rgba(255, 224, 130, 0.55) 56%, rgba(249, 198, 50, 0.18) 72%, transparent 100%)",
          }}
        />
        {/* Subtle downward edge bloom so the specular highlight wraps the top bezel. */}
        <div
          aria-hidden
          className="pointer-events-none absolute top-0 left-1/2 h-[3px] w-[140px] max-w-[35%] -translate-x-1/2 blur-[4px]"
          style={{
            background:
              "linear-gradient(90deg, transparent 0%, rgba(249, 198, 50, 0.25) 35%, rgba(255, 232, 160, 0.42) 50%, rgba(249, 198, 50, 0.25) 65%, transparent 100%)",
          }}
        />

        {/* Content keeps the settled card's width, so only the card edges move. */}
        <div className="relative z-10 mx-auto max-w-[1232px] px-6 py-12 sm:px-12 sm:py-16 lg:px-16 lg:py-20">
          <div className="flex flex-col items-center text-center">
            <span className="grid size-16 shrink-0 place-items-center rounded-full border border-white/12 bg-gradient-to-b from-[#f9c632] to-[#ffdc75]">
              <Icon src="/icons/security-pin.svg" width={28} className="opacity-90" />
            </span>

            <h2
              id="security-title"
              className="mt-10 text-h2 text-balance text-white"
            >
              Your security is important to us.
            </h2>
            <p className="mt-5 max-w-[36rem] text-lead text-pretty text-white/70">
              {security.body}
            </p>
            <PillLink variant="amber" href={SUPPORT_TEL} className="mt-9">
              <Icon src="/icons/phone.svg" width={17} />
              Call {SUPPORT_PHONE}
            </PillLink>
          </div>

          <ul className="mt-14 grid grid-cols-1 gap-8 border-t border-white/10 pt-10 sm:grid-cols-2 lg:mt-16 lg:grid-cols-4 lg:gap-10 lg:pt-12">
            {securityTips.map((tip, i) => (
              <li
                key={tip.title}
                style={{ "--i": i } as CSSProperties}
                className="reveal-item flex flex-col items-start gap-4"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-full border border-white/12 bg-white/[0.06]">
                  <Icon
                    src={tip.icon}
                    width={18}
                    className="opacity-90 brightness-0 invert"
                  />
                </span>
                <div>
                  <h3 className="text-h4 font-medium text-white">{tip.title}</h3>
                  <p className="pt-1.5 text-small leading-relaxed text-white/60">
                    {tip.body}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </MorphCard>
    </section>
  );
}
