"use client";

/**
 * Preview of a file the person attached (a signature, a letter, an ID). The file stays in the browser as an object
 * URL made when it was chosen, so the preview shows exactly what was uploaded. Images and PDFs only.
 */

import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function isPdfName(name: string) {
  return /\.pdf$/i.test(name);
}

export function FilePreviewDialog({
  open,
  onOpenChange,
  name,
  url,
  fullScreen = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  name: string;
  url: string;
  /** For a document, so the page reads at its own size. */
  fullScreen?: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size={fullScreen ? "full" : "lg"}>
        <DialogHeader>
          <DialogTitle className="truncate pr-8">{name}</DialogTitle>
        </DialogHeader>
        <DialogBody className={fullScreen ? "min-h-0 flex-1 max-h-none sm:max-h-none p-0 sm:p-0 overflow-hidden" : undefined}>
          {isPdfName(name) ? (
            <iframe title={name} src={url} className={fullScreen ? "size-full bg-card" : "h-[70vh] w-full rounded-xl border border-border bg-card"} />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- a local object URL, not a remote image
            <img src={url} alt={name} className="max-h-[70vh] w-full rounded-xl object-contain" />
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
