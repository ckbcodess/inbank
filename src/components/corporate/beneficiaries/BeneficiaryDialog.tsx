"use client";

/**
 * One beneficiary, in the step the person chose from the list or its sheet: add or change the bank details, remove,
 * or (for an Authoriser) return it with a comment. Approving needs no dialog, so the sheet does it directly.
 */

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { InlineError } from "@/components/ui/inline-error";
import { Input } from "@/components/ui/input";
import RecipientFields, { useRecipient } from "@/components/corporate/payments/RecipientFields";
import { DialogFrame } from "./BusinessBeneficiaries";
import {
  approvesOwnBeneficiaries,
  beneficiaryWith,
  decideBeneficiary,
  removeBeneficiary,
  saveBeneficiary,
  type Beneficiary,
} from "@/lib/corporate/beneficiaries";
import type { Actor } from "@/lib/roles";

export type BeneficiaryStep = "edit" | "remove" | "return";

export default function BeneficiaryDialog({
  actor,
  beneficiary,
  step,
  onClose,
}: {
  actor: Actor;
  /** Absent when adding. */
  beneficiary?: Beneficiary;
  step: BeneficiaryStep;
  onClose: () => void;
}) {
  const recipient = useRecipient(beneficiary && { bank: beneficiary.bank, account: beneficiary.account, name: beneficiary.name });
  const [comment, setComment] = useState("");

  if (step === "edit") {
    const { bank, account, name } = recipient;
    const twin = name ? beneficiaryWith(bank, account, beneficiary?.id) : undefined;
    const unchanged = Boolean(beneficiary && bank === beneficiary.bank && account === beneficiary.account && beneficiary.status !== "returned");
    const own = approvesOwnBeneficiaries(actor);
    const error = twin ? `Already saved as ${twin.name}.` : recipient.error;
    return (
      <DialogFrame
        title={beneficiary ? "Edit Beneficiary" : "Add Beneficiary"}
        footer={
          <>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button
              disabled={!name || Boolean(twin) || unchanged}
              onClick={() => {
                saveBeneficiary(actor, { id: beneficiary?.id, name, bank, account });
                toast.success(own ? `${name} saved` : `${name} sent for approval`);
                onClose();
              }}
            >
              {own ? (beneficiary ? "Save Changes" : "Save Beneficiary") : "Submit for Approval"}
            </Button>
          </>
        }
      >
        <RecipientFields recipient={recipient} labelled />
        <InlineError message={error} className="text-left" />
        {!own && <p className="text-body text-muted-foreground">An Authoriser approves this before the beneficiary can be paid from your list.</p>}
      </DialogFrame>
    );
  }

  if (!beneficiary) return null;

  if (step === "remove") {
    return (
      <DialogFrame
        title="Remove Beneficiary"
        footer={
          <>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                removeBeneficiary(beneficiary.id);
                toast.info(`Removed ${beneficiary.name} from your beneficiaries.`);
                onClose();
              }}
            >
              Remove
            </Button>
          </>
        }
      >
        <p className="text-body leading-relaxed text-muted-foreground">
          {`Are you sure you want to remove ${beneficiary.name}? It leaves every group it is in. Payments already made or waiting for approval don't change.`}
        </p>
      </DialogFrame>
    );
  }

  return (
    <DialogFrame
      title="Return Beneficiary"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!comment.trim()}
            onClick={() => {
              decideBeneficiary(beneficiary.id, actor.name, false, comment.trim());
              toast.success(`Returned to ${beneficiary.addedBy}`);
              onClose();
            }}
          >
            Return
          </Button>
        </>
      }
    >
      <Field label="Comment" htmlFor="beneficiary-comment">
        <Input id="beneficiary-comment" placeholder="What needs to change" value={comment} onChange={(e) => setComment(e.target.value)} />
      </Field>
    </DialogFrame>
  );
}
