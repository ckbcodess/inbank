import Link from "next/link";
import type { ComponentProps } from "react";

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current";

const variants = {
  /** Hero "Log in": translucent. */
  ghost:
    "h-12 min-w-36 justify-center bg-[var(--hero-ghost-bg)] px-6 text-button text-[var(--hero-ghost-fg)] backdrop-blur-[8px] hover:opacity-85",
  /** Hero "Register": inverse of the page. */
  inverse:
    "h-12 min-w-36 justify-center bg-[var(--hero-solid-bg)] px-6 text-button text-[var(--hero-solid-fg)] hover:opacity-85",
  /** Secondary section action. */
  outline:
    "h-11 border border-[var(--btn-outline-border)] px-6 text-button text-ink hover:bg-black/[0.04] dark:hover:bg-white/[0.06]",
  /** Secondary action on a dark or slate-gradient band. */
  outlineOnDark:
    "h-11 border border-white/25 bg-transparent px-6 text-button text-white hover:bg-white/[0.1]",
  /** Primary section action: near-black in light, amber in dark. */
  solid:
    "h-11 gap-3 bg-[var(--btn-solid-bg)] px-6 text-button text-[var(--btn-solid-fg)] hover:opacity-90",
  /** The phone action on the security card. */
  amber: "h-12 gap-3 bg-amber px-6 text-button text-[#1b2127] hover:opacity-90",
} as const;

type PillLinkProps = ComponentProps<typeof Link> & { variant: keyof typeof variants };

export function PillLink({ variant, className = "", ...props }: PillLinkProps) {
  return (
    <Link
      {...props}
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full press ${focus} ${variants[variant]} ${className}`}
    />
  );
}
