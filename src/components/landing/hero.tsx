import Image from "next/image";
import type { CSSProperties } from "react";
import { PillLink } from "@/components/ui/pill-link";
import type { LandingContent } from "@/content/landing";
import { container } from "@/components/ui/layout";
import { RETAIL_SIDE_OPEN } from "@/lib/launch";
import { HeroFilm } from "./hero-film";
import { HeroFilmTuner } from "./hero-film-tuner";
import { ParallaxLayer } from "./parallax-layer";

const laptopSizes = "(min-width: 1024px) 74vw, 100vw";

/** Each line of the hero copy starts this much later than the one before. */
const enter = (order: number) => ({ "--enter-delay": `${100 + order * 140}ms` }) as CSSProperties;
// Padding (cancelled by negative margin) widens the painted box so descenders and overhangs are not cut off by bg-clip-text.
const gradientText =
  "-my-[0.12em] -mr-[0.1em] py-[0.12em] pr-[0.1em] dark:bg-[linear-gradient(90deg,#cecaca_9%,#ffffff)] dark:bg-clip-text dark:text-transparent";

export function Hero({ hero }: { hero: LandingContent["hero"] }) {
  return (
    <section className="relative flex flex-col overflow-hidden bg-hero lg:block lg:h-svh lg:min-h-[640px]">
      {/*
        Media layer. Below lg it is a 16:9 panel under the copy; from lg it fills the
        hero behind the copy. The laptop film plays here; with reduced motion the
        still laptop from the frames shows instead. On desktop it lags the scroll (parallax).
      */}
      <ParallaxLayer className="relative order-last mt-6 aspect-video w-full lg:absolute lg:inset-0 lg:mt-0 lg:aspect-auto">
        <div className="absolute inset-0 hidden motion-reduce:block lg:inset-auto lg:right-0 lg:bottom-0 lg:aspect-[7680/4320] lg:w-[74%]">
          <Image src="/images/hero-laptop-light.png" alt="" fill sizes={laptopSizes} className="object-cover object-right dark:hidden" />
          <Image src="/images/hero-laptop-dark.png" alt="" fill sizes={laptopSizes} className="hidden object-cover object-right dark:block" />
        </div>
        <HeroFilm />
      </ParallaxLayer>

      {/* Keeps the copy readable where the laptop runs under it on narrower desktops. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 hidden w-[62%] bg-[linear-gradient(90deg,var(--hero-bg)_22%,transparent)] lg:block"
      />
      {/* Softens the film where it runs past the right edge. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-0 hidden w-[8%] bg-[linear-gradient(270deg,var(--hero-bg),transparent)] lg:block"
      />

      {/* Below lg the top padding clears the header, and the audience switcher when it shows. */}
      <div className={`${container} relative flex h-full flex-col justify-center ${RETAIL_SIDE_OPEN ? "pt-[168px]" : "pt-[112px]"} lg:pt-16`}>
        <div className="flex flex-col items-start">
          <h1 className="text-headline text-ink-strong">
            {hero.title.map((line, i) => (
              <span key={line} className={`hero-enter block ${gradientText}`} style={enter(i)}>
                {line}
              </span>
            ))}
          </h1>
          <p className="hero-enter mt-6 max-w-[36rem] text-intro text-pretty text-hero-body" style={enter(hero.title.length)}>
            {hero.body}
          </p>
          <div className="hero-enter mt-8 flex items-center gap-3" style={enter(hero.title.length + 1)}>
            <PillLink variant="ghost" href={hero.loginHref}>
              Log in
            </PillLink>
            <PillLink variant="inverse" href={hero.registerHref}>
              Register
            </PillLink>
          </div>
        </div>
      </div>
      {process.env.NODE_ENV === "development" ? <HeroFilmTuner /> : null}
    </section>
  );
}
