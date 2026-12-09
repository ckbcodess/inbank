"use client";

/**
 * What to do after settling a task (designer, 2026-12-06): the next one, in the Tasks page's own order, so an
 * approver works through the queue without going back to the list each time. A task the person can't finish today
 * (over a limit, not enough in the account) comes after the ones they can. With nothing left, it says so and offers
 * the way back, centred under the page.
 */

import { useMemo } from "react";
import Link from "next/link";
import { ChevronRight } from "@/components/ui/icons";
import { RevealingAmount } from "@/components/providers/AmountVisibilityProvider";
import { useControlsVersion } from "@/lib/corporate/controls";
import { needsYou, tasksFor } from "@/lib/corporate/tasks";
import { useSession } from "@/lib/session-store";

export default function NextTask({ after }: { after: string }) {
  const actor = useSession((s) => s.actor);
  const version = useControlsVersion();
  const next = useMemo(() => {
    void version;
    const rest = tasksFor(actor).filter((t) => needsYou(t) && t.id !== after);
    return rest.find((t) => !t.held) ?? rest[0];
  }, [actor, after, version]);

  if (!next) {
    return (
      <section className="flex flex-col items-center gap-3 text-center" aria-label="Next task">
        <p className="text-body text-foreground">All tasks have been completed</p>
        <Link
          href="/business/tasks"
          className="text-body text-muted-foreground underline underline-offset-4 transition-colors duration-hover hover:text-foreground"
        >
          Back to Tasks
        </Link>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-3" aria-label="Next task">
      <h2 className="min-h-6 text-h4 font-medium text-foreground">Next Task</h2>
      <Link
        href={next.href}
        className="group -mx-4 flex items-center gap-4 rounded-xl px-4 py-4 transition-colors duration-hover hover:bg-item-hover"
      >
        <span className="min-w-0 flex-1 truncate text-body text-foreground">{next.sentence}</span>
        {next.amount !== undefined && (
          <span className="tabular shrink-0 text-body text-foreground">
            <RevealingAmount amount={next.amount} currency={next.currency} />
          </span>
        )}
        <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />
      </Link>
      <Link
        href="/business/tasks"
        className="self-start text-body text-muted-foreground underline underline-offset-4 transition-colors duration-hover hover:text-foreground"
      >
        Back to Tasks
      </Link>
    </section>
  );
}
