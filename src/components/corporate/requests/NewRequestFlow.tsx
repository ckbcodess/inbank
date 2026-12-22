"use client";

/**
 * Business Requests → New Request modal.
 * Every request uses the same three fields: request type, supporting documents, and an optional comment.
 * Raised requests go into `lib/corporate/requests.ts`, which notifies `useControlsVersion` so Tasks updates immediately.
 */

import { useRef, useState } from "react";
import { toast } from "sonner";
import { FileText, Paperclip, Plus, X } from "@/components/ui/icons";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { SimpleTooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { MiddleTruncate } from "@/components/corporate/onboarding/EnrolmentPage";
import { MAX_FILE_MB, toAttachedFile, withinSizeLimit } from "@/components/corporate/onboarding/LetterUpload";
import {
  raiseRequest,
  REQUEST_CATEGORIES,
  type RequestCategory,
  type RequestFile,
} from "@/lib/corporate/requests";
import { can } from "@/lib/corporate/roles";
import { useSession } from "@/lib/session-store";

export function NewRequestDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const actor = useSession((s) => s.actor);
  const [category, setCategory] = useState<RequestCategory | "">("");
  const [extras, setExtras] = useState<RequestFile[]>([]);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const docInput = useRef<HTMLInputElement>(null);

  const straight = actor ? can(actor, "straight-through") : false;
  const info = REQUEST_CATEGORIES.find((c) => c.id === category);

  function reset() {
    setCategory("");
    setExtras([]);
    setComment("");
    setBusy(false);
  }

  function handleOpenChange(next: boolean) {
    if (!next) reset();
    onOpenChange(next);
  }

  function fileOf(f: File): RequestFile {
    const a = toAttachedFile(f);
    return { name: a.name, size: a.size };
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!actor || !category || !info || extras.length === 0) return;
    setBusy(true);
    const trimmed = comment.trim();
    const request = raiseRequest(
      {
        category,
        kind: "",
        details: trimmed ? [{ label: "Comment", value: trimmed }] : [],
        summary: trimmed || info.name,
        extras,
      },
      actor,
    );
    toast.success(straight ? "Sent to the bank" : "Sent for approval", { description: request.reference });
    reset();
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>New Request</DialogTitle>
        </DialogHeader>

        <form onSubmit={submit} className="flex flex-col">
          <DialogBody className="flex flex-col gap-5">
            <Field label="Request Type" htmlFor="req-category">
              <Select value={category} onValueChange={(v) => v && setCategory(v as RequestCategory)}>
                <SelectTrigger id="req-category" aria-label="Request type">
                  <SelectValue placeholder="Select request type" />
                </SelectTrigger>
                <SelectContent>
                  {REQUEST_CATEGORIES.map((c) => (
                    <SelectItem key={c.id} value={c.id} label={c.name}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Supporting Documents">
              <div className="flex flex-col gap-2">
                <div className="overflow-hidden rounded-xl border border-field-border bg-field">
                  {extras.length > 0 && (
                    <ul className="flex flex-col px-3">
                      {extras.map((f, i) => (
                        <li
                          key={`${f.name}-${i}`}
                          className="flex animate-in items-center gap-3 py-2 fade-in-0 duration-reveal ease-settle [&+li]:border-t [&+li]:border-border"
                        >
                          <FileText size={18} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                          <span className="min-w-0 flex-1">
                            <MiddleTruncate text={f.name} />
                          </span>
                          <span className="tabular shrink-0 text-caption text-muted-foreground">{f.size}</span>
                          <SimpleTooltip content="Remove">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-lg"
                              aria-label={`Remove ${f.name}`}
                              onClick={() => setExtras((l) => l.filter((_, j) => j !== i))}
                            >
                              <X size={16} aria-hidden="true" />
                            </Button>
                          </SimpleTooltip>
                        </li>
                      ))}
                    </ul>
                  )}
                  <button
                    type="button"
                    onClick={() => docInput.current?.click()}
                    className={cn(
                      "flex h-10 w-full cursor-pointer items-center gap-2 px-3 text-body text-muted-foreground outline-none transition-colors duration-hover hover:bg-muted/50 focus-visible:ring-1 focus-visible:ring-ring",
                      extras.length > 0 && "border-t border-field-border",
                    )}
                  >
                    {extras.length > 0 ? <Plus size={16} aria-hidden="true" /> : <Paperclip size={16} aria-hidden="true" />}
                    {extras.length > 0 ? "Add Another" : "Attach supporting documents"}
                  </button>
                  <input
                    ref={docInput}
                    type="file"
                    multiple
                    hidden
                    accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                    onChange={(e) => {
                      const list = withinSizeLimit(Array.from(e.target.files ?? []));
                      if (list.length) setExtras((l) => [...l, ...list.map(fileOf)]);
                      e.target.value = "";
                    }}
                  />
                </div>
                <p className="text-caption text-muted-foreground">{`PDF, Word or image, ${MAX_FILE_MB} MB max`}</p>
              </div>
            </Field>

            <Field label="Comment" htmlFor="req-comment" optional>
              <Textarea
                id="req-comment"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Add any details the bank should know"
                rows={3}
              />
            </Field>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="outline" size="md" onClick={() => handleOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" size="md" loading={busy} disabled={!category || extras.length === 0}>
              {straight ? "Send to the Bank" : "Submit for Approval"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
