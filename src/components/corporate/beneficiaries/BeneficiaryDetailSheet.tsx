"use client";

/**
 * The business beneficiary sheet: the same sheet personal banking opens from its list (who it is, the details listed
 * out, round actions at the foot), with the one thing business adds: an Authoriser can Approve or Return a new
 * beneficiary from it. Send, Edit and Remove are for initiators.
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Copy, Pencil, Send, Trash2, Undo2 } from "@/components/ui/icons";
import { Badge } from "@/components/ui/badge";
import { PayeeAvatar } from "@/components/ui/payee-avatar";
import { RoundAction } from "@/components/ui/round-action";
import { Sheet, SheetCard, SheetContent, SheetDescription, SheetRow, SheetTitle } from "@/components/ui/sheet";
import { formatGhPhone } from "@/components/payments/flows/shared";
import { DESTINATION_LABEL, decideBeneficiary, destinationOf, payHref, type Beneficiary } from "@/lib/corporate/beneficiaries";
import { can, canInitiate } from "@/lib/corporate/roles";
import type { Actor } from "@/lib/roles";

export default function BeneficiaryDetailSheet({
  beneficiary,
  actor,
  open,
  onOpenChange,
  onEdit,
  onRemove,
  onReturn,
}: {
  beneficiary: Beneficiary | null;
  actor: Actor | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (b: Beneficiary) => void;
  onRemove: (b: Beneficiary) => void;
  onReturn: (b: Beneficiary) => void;
}) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  if (!beneficiary || !actor) return null;

  const wallet = destinationOf(beneficiary.bank) === "momo";
  const initiates = canInitiate(actor);
  // A person never approves what they added themselves.
  const decides = beneficiary.status === "pending" && can(actor, "authorise") && beneficiary.addedBy !== actor.name;

  const copyAccount = async () => {
    try {
      await navigator.clipboard.writeText(beneficiary.account);
      toast.success(`${wallet ? "Mobile number" : "Account number"} copied`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Failed to copy");
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="center" className="flex flex-col">
        <div className="scroll-fade flex flex-1 flex-col justify-center overflow-y-auto px-5 pt-12 pb-5 no-scrollbar sm:px-8">
          <div className="flex flex-col items-center gap-1 pb-6 text-center">
            <PayeeAvatar name={beneficiary.name} size="xl" />
            <SheetTitle className="mt-3">{beneficiary.name}</SheetTitle>
            <SheetDescription className="flex flex-wrap items-center justify-center gap-2 text-body text-muted-foreground">
              {DESTINATION_LABEL[destinationOf(beneficiary.bank)].one}
              {beneficiary.status === "pending" && (
                <Badge variant="warning" className="text-caption py-0 px-2">
                  Waiting for approval
                </Badge>
              )}
              {beneficiary.status === "returned" && (
                <Badge variant="warning" className="text-caption py-0 px-2">
                  Returned
                </Badge>
              )}
            </SheetDescription>
          </div>

          <SheetCard>
            <SheetRow>
              <span className="text-muted-foreground font-normal">{wallet ? "Mobile Number" : "Account Number"}</span>
              <button type="button" onClick={copyAccount} className="group flex cursor-pointer items-center gap-2 text-foreground font-medium tabular" title="Copy">
                <span>{wallet ? formatGhPhone(beneficiary.account) : beneficiary.account}</span>
                {copied ? (
                  <Check size={13} className="text-success-text" />
                ) : (
                  <Copy size={13} className="text-muted-foreground transition-colors group-hover:text-foreground" />
                )}
              </button>
            </SheetRow>
            <SheetRow label={wallet ? "Wallet" : "Bank"} value={beneficiary.bank} />
            <SheetRow label="Added By" value={beneficiary.addedBy} />
            {beneficiary.status === "returned" && beneficiary.comment && <SheetRow label="Returned" value={beneficiary.comment} />}
          </SheetCard>
        </div>

        <div className="shrink-0 px-5 pb-6 pt-3 sm:px-8">
          <div className="flex items-center justify-center gap-5">
            {decides && (
              <>
                <RoundAction
                  label="Approve"
                  icon={Check}
                  onClick={() => {
                    decideBeneficiary(beneficiary.id, actor.name, true);
                    toast.success(`${beneficiary.name} approved`);
                    onOpenChange(false);
                  }}
                />
                <RoundAction
                  label="Return"
                  icon={Undo2}
                  chipClassName="bg-action-chip text-foreground group-hover:bg-action-chip-hover"
                  onClick={() => {
                    onOpenChange(false);
                    onReturn(beneficiary);
                  }}
                />
              </>
            )}
            {initiates && beneficiary.status === "approved" && (
              <RoundAction
                label="Send"
                icon={Send}
                onClick={() => {
                  onOpenChange(false);
                  router.push(payHref(beneficiary));
                }}
              />
            )}
            {initiates && (
              <>
                <RoundAction
                  label="Edit"
                  icon={Pencil}
                  chipClassName="bg-action-chip text-foreground group-hover:bg-action-chip-hover"
                  onClick={() => {
                    onOpenChange(false);
                    onEdit(beneficiary);
                  }}
                />
                <RoundAction
                  label="Remove"
                  icon={Trash2}
                  chipClassName="bg-action-chip text-destructive-text group-hover:bg-action-chip-hover"
                  onClick={() => {
                    onOpenChange(false);
                    onRemove(beneficiary);
                  }}
                />
              </>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
