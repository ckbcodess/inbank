import { cn } from "@/lib/utils";

/**
 * The standing safety note under every one-time code (designer, 2026-12-09): the payment code modal and the log-in
 * code screens say it the same way. A quiet amber panel, not an alert about what was typed.
 */
export default function StaySafeNote({ className }: { className?: string }) {
  return (
    <p className={cn("w-full rounded-lg bg-warning/10 px-4 py-3 text-center text-body leading-relaxed text-foreground", className)}>
      <span className="font-medium">Stay Safe:</span> Never share your verification codes, passwords or PINs with anyone, including GCB staff or agents.
    </p>
  );
}
