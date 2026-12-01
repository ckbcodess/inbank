"use client";

/**
 * Terms to read and accept, shared by personal and business. "I Accept" unlocks only once the reader reaches the end
 * (designer, 2026-11-26, after Trade Hub; extended to personal 2026-12-01). A short text that fits without scrolling
 * unlocks straight away. Each time it opens, reading starts again from the top.
 */

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { LegalDocument } from "@/lib/legal";

const LETTERS = "abcdefghijklmnopqrstuvwxyz";
const ROMAN = ["i", "ii", "iii", "iv", "v"];

export function LegalDialog({
  open,
  onOpenChange,
  document,
  onAccept,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  document: LegalDocument;
  onAccept: () => void;
}) {
  const body = useRef<HTMLDivElement>(null);
  const [reachedEnd, setReachedEnd] = useState(false);

  function check() {
    const el = body.current;
    if (el && el.scrollTop + el.clientHeight >= el.scrollHeight - 8) setReachedEnd(true);
  }

  useEffect(() => {
    if (!open) return;
    setReachedEnd(false);
    const t = window.setTimeout(check, 50);
    return () => window.clearTimeout(t);
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{document.title}</DialogTitle>
        </DialogHeader>
        <DialogBody ref={body} onScroll={check} className="gap-5 text-body leading-relaxed text-foreground">
          {document.sections.map((section, s) => (
            <section key={section.heading} className="flex flex-col gap-2">
              {s === 0 && document.heading && <h3 className="font-medium">{document.heading}</h3>}
              <h4 className="font-medium">{section.heading}</h4>
              {section.paragraphs?.map((p) => (
                <p key={p} className="text-muted-foreground">
                  {p}
                </p>
              ))}
              {section.list && (
                <ul className="flex list-disc flex-col gap-1 pl-5 text-muted-foreground">
                  {section.list.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
              {section.clauses && (
                <ol className="flex flex-col gap-2 text-muted-foreground">
                  {section.clauses.map((clause, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="w-5 shrink-0">{`${LETTERS[i]})`}</span>
                      {typeof clause === "string" ? (
                        <span>{clause}</span>
                      ) : (
                        <ol className="flex flex-col gap-2">
                          {clause.text && <li>{clause.text}</li>}
                          {clause.sub.map((sub, j) => (
                            <li key={j} className="flex gap-2">
                              <span className="w-6 shrink-0">{`(${ROMAN[j]})`}</span>
                              <span>{sub}</span>
                            </li>
                          ))}
                        </ol>
                      )}
                    </li>
                  ))}
                </ol>
              )}
              {section.closing?.map((p) => (
                <p key={p} className="text-muted-foreground">
                  {p}
                </p>
              ))}
            </section>
          ))}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          {/* Accepting unlocks at the end; until then the button says so itself. */}
          <Button
            disabled={!reachedEnd}
            onClick={() => {
              onAccept();
              onOpenChange(false);
            }}
          >
            {reachedEnd ? "I Accept" : "Read to the End"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
