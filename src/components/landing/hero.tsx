import Image from "next/image";
import type { CSSProperties } from "react";
import { PillLink } from "@/components/ui/pill-link";
import type { Audience, LandingContent } from "@/content/landing";
import { container } from "@/components/ui/layout";
import { HeroFilm } from "./hero-film";
import { HeroFilmTuner } from "./hero-film-tuner";
import { ParallaxLayer } from "./parallax-layer";
import { StudioLightsTuner } from "./personal-film/StudioLightsTuner";
import { ScrollCue } from "./scroll-cue";

const laptopSizes = "(min-width: 1024px) 74vw, 100vw";

/** Each line of the hero copy starts this much later than the one before. */
const enter = (order: number) => ({ "--enter-delay": `${60 + order * 100}ms` }) as CSSProperties;
// Padding (cancelled by negative margin) widens the painted box so descenders and overhangs are not cut off by bg-clip-text.
const gradientText =
  "-my-[0.12em] -mr-[0.1em] py-[0.12em] pr-[0.1em] dark:bg-[linear-gradient(90deg,#cecaca_9%,#ffffff)] dark:bg-clip-text dark:text-transparent";

export function Hero({ audience, hero }: { audience: Audience; hero: LandingContent["hero"] }) {
  return (
    <section className="relative flex flex-col overflow-hidden bg-hero lg:block lg:h-[min(88svh,820px)] lg:min-h-[560px]">
      {/*
        Media layer. Below lg it is a 16:9 panel under the copy; from lg it fills the
        hero behind the copy. The laptop film plays here; with reduced motion the
        still laptop from the frames shows instead. On desktop it lags the scroll (parallax).
      */}
      <ParallaxLayer className="relative order-last mt-6 aspect-video w-full lg:absolute lg:inset-0 lg:mt-0 lg:aspect-auto">
        <div className="absolute inset-0 hidden motion-reduce:block lg:inset-auto lg:right-0 lg:bottom-0 lg:aspect-[7680/4320] lg:w-[74%]">
          <Image src="/images/hero-laptop-light.webp" alt="" fill sizes={laptopSizes} className="object-cover object-right dark:hidden" />
          <Image src="/images/hero-laptop-dark.webp" alt="" fill sizes={laptopSizes} className="hidden object-cover object-right dark:block" />
        </div>
        <HeroFilm audience={audience} />
      </ParallaxLayer>

      {/* Keeps the copy readable where the laptop runs under it on narrower desktops. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 z-[1] hidden w-[48%] bg-[linear-gradient(90deg,var(--hero-bg)_22%,transparent)] lg:block"
      />
      {/* Softens the film where it runs past the right edge. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-0 z-[1] hidden w-[8%] bg-[linear-gradient(270deg,var(--hero-bg),transparent)] lg:block"
      />

      {/* Below lg the top padding clears the header, and the audience switcher. */}
      <div className={`${container} relative z-10 flex h-full flex-col justify-center pt-[168px] lg:pt-16`}>
        <div className="flex flex-col items-start">
          <h1 className="text-headline text-ink-strong">
            {hero.title.map((line, i) => (
              <span key={line} className={`hero-enter block ${gradientText}`} style={enter(i)}>
                {line}
              </span>
            ))}
          </h1>
          <p className="hero-enter mt-6 max-w-[36rem] text-intro lg:max-xl:max-w-[27rem] text-pretty text-hero-body" style={enter(hero.title.length)}>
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
      <ScrollCue style={enter(hero.title.length + 4)} />
      {process.env.NODE_ENV === "development" ? (
        <>
          <HeroFilmTuner />
          {audience === "personal" ? <StudioLightsTuner slot={2} /> : null}
        </>
      ) : null}
    </section>
  );
}
