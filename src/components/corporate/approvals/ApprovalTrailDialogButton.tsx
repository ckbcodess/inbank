"use client";

import { useState } from "react";
import ApprovalTrail from "@/components/corporate/approvals/ApprovalTrail";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Eye } from "@/components/ui/icons";
import type { ApprovalItem } from "@/lib/corporate/approvals";

export default function ApprovalTrailDialogButton({
  item,
  mine,
  className,
}: {
  item: ApprovalItem;
  mine: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)} className={className}>
        <Eye size={15} aria-hidden="true" />
        Full trail
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="lg" showDragHandle={false} className="max-h-[85dvh]">
          <DialogHeader>
            <DialogTitle>Approval trail</DialogTitle>
          </DialogHeader>
          <DialogBody className="max-h-[calc(85dvh-64px)] gap-5 px-5 py-5 sm:px-6">
            <DialogDescription>Every step in the order it happened, including comments and authorisers still to come.</DialogDescription>
            <ApprovalTrail item={item} mine={mine} layout="column" />
          </DialogBody>
        </DialogContent>
      </Dialog>
    </>
  );
}
