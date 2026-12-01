"use client";

import { useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { LegalDialog } from "@/components/ui/legal-dialog";
import type { LegalDocument } from "@/lib/legal";

/**
 * The terms tick, for sign-up and every purchase. The box ticks directly (designer, 2026-12-01). The "Terms &
 * Conditions" link opens them in `LegalDialog`, as on business, and "I Accept" at the end of the text also ticks the
 * box. The screen disables its action until this is ticked and says why with `TermsHint` (CONSTITUTION §9).
 */
export function TermsAgreement({
  checked,
  onCheckedChange,
  subject,
  terms,
  also,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** What the terms are for: "the HomeCall Plan", "treasury bills and bonds". Left out at sign-up, where it's obvious. */
  subject?: string;
  /** A short list of plain terms (a purchase), or a full document (sign-up). */
  terms: string[] | LegalDocument;
  /** Something else the same tick covers, said after the subject ("and to switching my account to a Salary Account"). */
  also?: string;
}) {
  const [open, setOpen] = useState(false);
  const doc: LegalDocument = Array.isArray(terms)
    ? { title: "Terms & Conditions", sections: [{ heading: subject ? `Terms & Conditions of ${subject}` : "Terms & Conditions", list: terms }] }
    : terms;

  return (
    <>
      <label className="flex cursor-pointer items-start gap-2 px-1 py-2 text-body leading-relaxed text-foreground">
        <Checkbox
          checked={checked}
          onCheckedChange={(v) => onCheckedChange(Boolean(v))}
          aria-label="Agree to the Terms and Conditions"
          className="mt-0.5"
        />
        <span>
          {"I have read and agree to the "}
          <button
            type="button"
            className="cursor-pointer text-foreground underline underline-offset-4"
            onClick={(e) => {
              // Inside a label, a click would also toggle the tick; opening the terms must not.
              e.preventDefault();
              e.stopPropagation();
              setOpen(true);
            }}
          >
            Terms &amp; Conditions
          </button>
          {`${subject ? ` of ${subject}` : ""}${also ? `, ${also}` : ""}.`}
        </span>
      </label>

      <LegalDialog
        open={open}
        onOpenChange={setOpen}
        document={doc}
        onAccept={() => onCheckedChange(true)}
      />
    </>
  );
}

/** The reason under an action that waits for the terms tick. */
export function TermsHint({ className = "" }: { className?: string }) {
  return <p className={`text-caption text-muted-foreground ${className}`}>Agree to the terms to continue.</p>;
}
