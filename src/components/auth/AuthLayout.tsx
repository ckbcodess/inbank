"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import { ChevronLeft } from "@/components/ui/icons";
import Link from "next/link";
import { usePathname } from "next/navigation";
import AuthHeader from "./AuthHeader";
import { GCBLogo } from "@/components/ui/GCBLogo";
import { cn } from "@/lib/utils";
import { SmoothHeight } from "@/components/ui/smooth-height";
import { SPRING } from "@/lib/motion";
import { StepBar } from "@/components/ui/step-bar";

interface AuthLayoutProps {
  /** Show the business banner. Screens under `/business` get it without asking. */
  businessBanner?: boolean;
  title?: string;
  titleClassName?: string;
  description?: ReactNode;
  descriptionClassName?: string;
  /** A second heading that takes the title's place, in the same spot, while `show` is true (cross-fade, same height). */
  swap?: { show: boolean; title: ReactNode; description?: ReactNode };
  children: ReactNode;
  /** Alignment of header (title, description, icon): default "left", or "center" for success/informatory states */
  align?: "left" | "center";
  /** In-card back handler */
  onBack?: () => void;
  /** In-card back link fallback */
  backHref?: string;
  /** Label for back button aria-label */
  backLabel?: string;
  /** A larger mark above the title, such as the success check. Used instead of `icon` when given. */
  hero?: ReactNode;
  /** Optional icon component */
  icon?: React.ComponentType<{
    size?: number;
    strokeWidth?: number;
    className?: string;
    "aria-hidden"?: boolean | "true" | "false";
  }>;
  /** Rendered under the card — links, reassurance, demo affordances. */
  footer?: ReactNode;
  /** Pinned to the bottom of the page, out of the flow, so it never moves the centred card (the login door switch). */
  pageFooter?: ReactNode;
  /** Ignored: every step shares one column width. Still accepted so existing screens compile. */
  width?: "default" | "wide" | "compact";
  /** Optional step progress indicator (e.g. 8 steps) */
  stepProgress?: {
    current: number;
    total: number;
  };
  /** Show the GCB Eagle mark at the top of the card (default false to avoid repeating top navbar logo) */
  showLogo?: boolean;
  /** Animate card height between step transitions. Defaults to false to prevent expanding animations on initial page load. */
  animateHeight?: boolean;
  /** "top" keeps multi-step titles fixed; "center" (default) suits short single-screen pages like login. */
  vAlign?: "top" | "center";
  /** Vertical padding of the card, as Tailwind `py-*` classes. Defaults to `py-10 sm:py-12`, the shared onboarding rhythm. */
  padY?: string;
  /** Space under the title block, as a Tailwind `mb-*` class. Defaults to `mb-6 sm:mb-10`. */
  headerGap?: string;
}

export default function AuthLayout({
  businessBanner,
  title,
  titleClassName,
  description,
  descriptionClassName,
  swap,
  children,
  align = "left",
  onBack,
  backHref,
  backLabel = "Go back",
  icon: Icon,
  hero,
  footer,
  pageFooter,
  stepProgress,
  showLogo = false,
  animateHeight = false,
  vAlign = "center",
  padY,
  headerGap,
}: AuthLayoutProps) {
  // One look: the quiet column (fixed width, top-anchored titles, plain back chevron) inside the card, over the banner.
  const maxWidthClass = "max-w-[500px]";

  const pathname = usePathname();
  const showBusinessBanner = businessBanner ?? Boolean(pathname?.startsWith("/business"));

  const hasBack = Boolean(onBack || backHref);
  // Multi-step onboarding screens drop the banner and card frame on phones for a flat, app-like flow.
  // Login and single-step auth screens keep the banner and card at every width.
  const flatMobile = Boolean(stepProgress);
  // Quiet text back link: a chevron and a label, no filled hover. The chevron's 16px box is
  // pulled left so its tip lines up with the card's text edge, and gap-1 keeps it close to "Back".
  const backLinkClassName = "relative -ml-2 inline-flex items-center gap-1 text-body font-medium text-muted-foreground transition-[color,opacity] duration-hover after:absolute after:-inset-2 hover:text-foreground active:opacity-70";
  const cardClassName = cn(
    "overflow-hidden",
    flatMobile
      ? "px-1 sm:px-6 sm:surface-raised sm:rounded-3xl sm:border sm:border-border/80 sm:bg-card-auth/95 sm:shadow-[0_20px_50px_rgba(0,0,0,0.06)] sm:dark:shadow-[0_20px_50px_rgba(0,0,0,0.5)] sm:backdrop-blur-xl"
      : "surface-raised rounded-3xl border border-border/80 bg-card-auth/95 px-5 sm:px-6 shadow-[0_20px_50px_rgba(0,0,0,0.06)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.5)] backdrop-blur-xl",
    padY ?? (flatMobile ? "py-6 sm:py-12" : "py-10 sm:py-12"),
  );


  return (
    <div
      data-auth-shell
      data-auth-quiet=""
      className="relative flex min-h-dvh w-full flex-col bg-background text-foreground transition-colors selection:bg-primary/30 selection:text-foreground overflow-x-hidden"
    >
      {/* Top Fixed Header */}
      <AuthHeader />

      {/* Decorative Brand Hero Banner Background (hidden on phones during multi-step onboarding only) */}
      <div
        className={cn(
          "absolute top-14 inset-x-0 h-[240px] sm:h-[280px] lg:h-[340px] overflow-hidden pointer-events-none z-0",
          flatMobile && "hidden sm:block"
        )}
      >
        {/* Both pictures are 5700×1009, wider than most screens: ask for the width each is drawn at (height × 5.65),
            not the screen's, and anchor right so the subject stays in frame as the left crops away. */}
        <Image
          src={showBusinessBanner ? "/images/auth-banner-business-v5.webp" : "/images/auth-banner-retail-v2.webp"}
          alt={showBusinessBanner ? "GCB Business Banking" : "GCB Internet Banking"}
          fill
          sizes="(min-width: 1024px) max(100vw, 1920px), (min-width: 640px) max(100vw, 1584px), 1356px"
          quality={95}
          priority
          className="object-cover object-[right_25%]"
        />
      </div>

      {/* Main Container - Vertically and horizontally centered in available viewport */}
      <main
        className={cn(
          "relative z-10 flex min-h-[calc(100dvh-4rem)] w-full justify-center px-3 sm:px-5 py-6 mt-12",
          // Quiet screens anchor to the top so the title never jumps when a step's height changes.
          vAlign === "top" ? "items-start pt-10 sm:pt-[12vh]" : "items-center"
        )}
      >
        <div className={cn("w-full", vAlign !== "top" && "my-auto", maxWidthClass)}>
          {/* Card Inner Content */}
          {(() => {
            const cardInner = (
              <>
                {/* Step Progress Segments (Full Width above Back/Title, matching Bulk Upload) */}
                {stepProgress && (
                  <StepBar current={stepProgress.current} total={stepProgress.total} className="mb-8 w-full" />
                )}

                {/* In-Card Back Navigation Trigger */}
                {hasBack && (
                  <div className="mb-6 flex items-center sm:mb-8">
                    {backHref ? (
                      <Link href={backHref} aria-label={backLabel} className={backLinkClassName}>
                        <ChevronLeft size={16} aria-hidden="true" />
                        <span>Back</span>
                      </Link>
                    ) : (
                      <button type="button" onClick={onBack} aria-label={backLabel} className={cn(backLinkClassName, "cursor-pointer")}>
                        <ChevronLeft size={16} aria-hidden="true" />
                        <span>Back</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Optional hero mark (success), else the step icon */}
                {hero && (
                  <div className={cn("mb-5 flex", align === "center" ? "justify-center" : "justify-start sm:justify-center")}>
                    {hero}
                  </div>
                )}

                {/* Optional Step Icon */}
                {!hero && Icon && (
                  <div className={cn("mb-5 flex", align === "center" ? "justify-center" : "justify-start sm:justify-center")}>
                    <div className="flex size-10 items-center justify-center rounded-xl bg-primary/15 text-primary shadow-xs">
                      <Icon size={22} aria-hidden="true" />
                    </div>
                  </div>
                )}

                {/* Optional GCB Logo (only if explicitly enabled) */}
                {showLogo && (
                  <div className={cn("mb-5 flex", align === "center" ? "justify-center" : "justify-start sm:justify-center")}>
                    <GCBLogo className="h-8 w-auto text-foreground" />
                  </div>
                )}

                {/* Title & Description with alignment */}
                {(title || description) && (
                  <div
                    className={cn(
                      headerGap ?? "mb-6 sm:mb-10",
                      align === "center" ? "text-center mx-auto max-w-[440px]" : "text-left sm:text-center sm:mx-auto sm:max-w-[440px]"
                    )}
                  >
                    {(() => {
                      const heading = (
                        <>
                          {title && (
                            <h1
                              className={cn(
                                "text-h2 text-foreground leading-snug",
                                titleClassName
                              )}
                            >
                              {title}
                            </h1>
                          )}
                          {description && (
                            <div
                              className={cn(
                                "mt-2 text-body leading-relaxed text-muted-foreground",
                                align === "center" ? "text-balance" : "sm:text-balance",
                                descriptionClassName
                              )}
                            >
                              {description}
                            </div>
                          )}
                        </>
                      );
                      if (!swap) return heading;
                      const layer = "col-start-1 row-start-1 transition-[opacity,transform,filter] duration-reveal ease-settle";
                      const hidden = "pointer-events-none translate-y-1 opacity-0 blur-[2px]";
                      return (
                        <div className="grid">
                          <div className={cn(layer, swap.show && hidden)} aria-hidden={swap.show} inert={swap.show}>
                            {heading}
                          </div>
                          <div className={cn(layer, !swap.show && hidden)} aria-hidden={!swap.show} inert={!swap.show}>
                            <h1
                              className={cn(
                                "tabular text-h2 text-foreground leading-snug",
                                titleClassName
                              )}
                            >
                              {swap.title}
                            </h1>
                            {swap.description && (
                              <div
                                className={cn(
                                  "mt-2 text-body leading-relaxed text-muted-foreground",
                                  align === "center" ? "text-balance" : "sm:text-balance",
                                  descriptionClassName
                                )}
                              >
                                {swap.description}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}

                {/* Form & Actions */}
                {children}
              </>
            );

            return animateHeight ? (
              <motion.div
                layout
                transition={SPRING.settle}
                className={cardClassName}
              >
                <SmoothHeight duration={0.35}>{cardInner}</SmoothHeight>
              </motion.div>
            ) : (
              <div className={cardClassName}>{cardInner}</div>
            );
          })()}

          {/* Optional Footer Elements */}
          {footer && (
            animateHeight ? (
              <motion.div
                layout
                transition={SPRING.settle}
                className="mt-4 w-full"
              >
                {footer}
              </motion.div>
            ) : (
              <div className="mt-4 w-full">{footer}</div>
            )
          )}
        </div>
      </main>

      {pageFooter && (
        <div className="absolute inset-x-0 bottom-0 z-10 flex justify-center px-3 pb-6">{pageFooter}</div>
      )}
    </div>
  );
}
