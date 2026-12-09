"use client";

/**
 * One payment added to a bulk transfer on screen (changes are made in the sheet itself). It is the single transfer's recipient step (same fields, same
 * name lookup, same saved suppliers), then how much and what for, so a person learns it once.
 */

import { useMemo, useState } from "react";
import { AmountInput, NarrationInput, PaymentMethodSelect } from "@/components/payments/flows/shared";
import { SavedRecipientLink, SavedRecipientsProvider } from "@/components/payments/flows/SavedRecipients";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { listSuppliers } from "@/lib/corporate/beneficiaries";
import { BANK_RAILS, type BulkLine } from "@/lib/corporate/bulk";
import RecipientFields, { useRecipient } from "./RecipientFields";

export type LineDraft = Omit<BulkLine, "row">;

export default function BulkLineDialog({
  onSave,
  onClose,
}: {
  onSave: (line: LineDraft) => void;
  onClose: () => void;
}) {
  const recipient = useRecipient(undefined, "gcb");
  const [rail, setRail] = useState<string>("gip");
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");

  const saved = useMemo(
    () =>
      listSuppliers()
        .filter((s) => s.status === "approved")
        .map((s) => ({ id: s.id, name: s.name, bank: s.bank, acct: s.account })),
    [],
  );

  const { kind, bank, account, name } = recipient;
  const numAmount = Number(amount.replace(/[^0-9.]/g, "")) || 0;

  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title="Add Payment"
      bodyClassName="flex flex-col gap-5"
      footer={
        <Button
          size="xl"
          className="w-full"
          disabled={!name || numAmount <= 0}
          onClick={() => onSave({ name, bank, account, rail: kind === "bank" ? rail : kind, amount: numAmount, reference })}
        >
          Add Payment
        </Button>
      }
    >
      <SavedRecipientsProvider items={saved} onSelect={(s) => recipient.fill({ bank: s.bank, account: s.acct, name: s.name })}>
        <Field label="Beneficiary Details" action={<SavedRecipientLink provider={bank} value={account} />} error={recipient.error}>
          <RecipientFields recipient={recipient} />
        </Field>
      </SavedRecipientsProvider>

      {name && (
        <>
          {kind === "bank" && (
            <Field label="Payment Method">
              <PaymentMethodSelect value={rail} onChange={setRail} only={BANK_RAILS} />
            </Field>
          )}
          <AmountInput value={amount} onChange={setAmount} label="Amount" />
          <NarrationInput value={reference} onChange={setReference} label="Reference" placeholder="For example, Invoice 4471" />
        </>
      )}
    </Modal>
  );
}
