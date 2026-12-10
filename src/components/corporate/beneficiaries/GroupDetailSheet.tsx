"use client";

/**
 * The business group sheet: who is in the group and what each is paid, with Send, Edit and Delete as round actions,
 * as personal banking's group sheet has them. Send opens Bulk Transfer filled in; it is hidden while a member still
 * waits for approval, and the sheet says so.
 */

import { useRouter } from "next/navigation";
import { Pencil, Send, Trash2 } from "@/components/ui/icons";
import { PayeeAvatar } from "@/components/ui/payee-avatar";
import { RoundAction } from "@/components/ui/round-action";
import { Sheet, SheetCard, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { findBeneficiary, type BeneficiaryGroup } from "@/lib/corporate/beneficiaries";
import { formatMoney } from "@/lib/mock-data";
import { sumMoney } from "@/lib/money";

export default function GroupDetailSheet({
  group,
  initiates,
  open,
  onOpenChange,
  onEdit,
  onDelete,
}: {
  group: BeneficiaryGroup | null;
  /** Only an initiator changes or pays a group. */
  initiates: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (g: BeneficiaryGroup) => void;
  onDelete: (g: BeneficiaryGroup) => void;
}) {
  const router = useRouter();
  if (!group) return null;

  const total = sumMoney(group.members.map((m) => m.amount));
  const waiting = group.members.some((m) => findBeneficiary(m.beneficiaryId)?.status !== "approved");
  const reason = group.members.length === 0 ? "There is no one in this group yet." : waiting ? "A beneficiary in this group needs approval before it can be paid." : "";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="center" className="flex flex-col">
        <div className="flex min-h-0 flex-1 flex-col justify-center">
          <div className="flex shrink-0 flex-col items-center gap-1 px-5 pt-12 pb-5 text-center sm:px-8">
            <PayeeAvatar name={group.name} size="xl" />
            <SheetTitle className="mt-3">{group.name}</SheetTitle>
            <SheetDescription className="text-body text-muted-foreground tabular">
              {group.members.length} {group.members.length === 1 ? "member" : "members"} · {formatMoney(total, "GHS", true)} in total
            </SheetDescription>
          </div>

          <div className="scroll-fade min-h-0 overflow-y-auto px-5 pb-3 no-scrollbar sm:px-8">
            <SheetCard>
              {group.members.map((m) => {
                const b = findBeneficiary(m.beneficiaryId);
                return (
                  <div key={m.beneficiaryId} className="flex items-center justify-between gap-3 py-2">
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate text-body text-foreground">{b?.name ?? "Removed beneficiary"}</span>
                      {b && (
                        <span className="flex min-w-0 text-caption text-muted-foreground tabular">
                          <span className="truncate">{b.bank}</span>
                          <span className="shrink-0">&nbsp;· {b.account}</span>
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 text-body text-foreground tabular">{formatMoney(m.amount, "GHS", true)}</span>
                  </div>
                );
              })}
            </SheetCard>
            {reason && initiates && <p className="pt-3 text-center text-caption text-muted-foreground">{reason}</p>}
          </div>
        </div>

        {initiates && (
          <div className="shrink-0 px-5 pb-6 pt-2 sm:px-8">
            <div className="flex items-center justify-center gap-5">
              {!reason && (
                <RoundAction
                  label="Send"
                  icon={Send}
                  onClick={() => {
                    onOpenChange(false);
                    router.push(`/business/payments/bulk?group=${group.id}`);
                  }}
                />
              )}
              <RoundAction
                label="Edit"
                icon={Pencil}
                chipClassName="bg-action-chip text-foreground group-hover:bg-action-chip-hover"
                onClick={() => {
                  onOpenChange(false);
                  onEdit(group);
                }}
              />
              <RoundAction
                label="Delete"
                icon={Trash2}
                chipClassName="bg-action-chip text-destructive-text group-hover:bg-action-chip-hover"
                onClick={() => {
                  onOpenChange(false);
                  onDelete(group);
                }}
              />
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
