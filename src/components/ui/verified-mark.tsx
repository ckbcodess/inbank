import { cn } from "@/lib/utils";

/**
 * The flowered check that marks something confirmed: an amber scalloped badge with a dark tick. One mark for every
 * "this is verified" state (your own registered number, a verified identity), so the app reads it the same way
 * everywhere. Pass `label` when it stands alone and carries the meaning; leave it out when a text line beside it
 * already says so.
 */
export function VerifiedMark({ size = 16, label, className }: { size?: number; label?: string; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={cn("shrink-0", className)}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <path
        d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"
        fill="var(--primary)"
      />
      <path d="m9 12 2 2 4-4" stroke="var(--primary-foreground)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
