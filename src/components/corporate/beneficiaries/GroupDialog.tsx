"use client";

/** Create or change a group: a name, the approved beneficiaries in it, and an amount for each. */

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { DialogFrame } from "./BusinessBeneficiaries";
import { listBeneficiaries, removeGroup, saveGroup, type BeneficiaryGroup } from "@/lib/corporate/beneficiaries";

export default function GroupDialog({ group, onClose, onSaved }: { group?: BeneficiaryGroup; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(group?.name ?? "");
  // Chosen beneficiaries and the amount typed for each.
  const [amounts, setAmounts] = useState<Record<string, string>>(() =>
    Object.fromEntries((group?.members ?? []).map((m) => [m.beneficiaryId, String(m.amount)])),
  );
  // Only approved beneficiaries can join; one already in the group stays listed so it can be taken out.
  const choices = listBeneficiaries().filter((s) => s.status === "approved" || s.id in amounts);
  const members = Object.entries(amounts).map(([beneficiaryId, v]) => ({ beneficiaryId, amount: Number(v) || 0 }));
  const ready = name.trim() && members.length > 0 && members.every((m) => m.amount > 0);

  return (
    <DialogFrame
      title={group ? "Edit Group" : "New Group"}
      footer={
        <>
          {group && (
            <Button
              variant="ghost"
              onClick={() => {
                removeGroup(group.id);
                onClose();
              }}
            >
              Delete Group
            </Button>
          )}
          <Button
            disabled={!ready}
            onClick={() => {
              saveGroup({ id: group?.id, name: name.trim(), members });
              onSaved();
              onClose();
            }}
          >
            Save Group
          </Button>
        </>
      }
    >
      <Field label="Group Name" htmlFor="group-name">
        <Input id="group-name" placeholder="For example, Monthly materials" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      {choices.length === 0 ? (
        <p className="text-body text-muted-foreground">Add a beneficiary first. It can join a group once it is approved.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {choices.map((s) => {
            const on = s.id in amounts;
            return (
              <li key={s.id} className="flex min-h-(--control-md) items-center gap-3">
                <Checkbox
                  id={`member-${s.id}`}
                  checked={on}
                  onCheckedChange={(checked) =>
                    setAmounts((prev) => {
                      const next = { ...prev };
                      if (checked) next[s.id] = "";
                      else delete next[s.id];
                      return next;
                    })
                  }
                />
                <label htmlFor={`member-${s.id}`} className="min-w-0 flex-1 cursor-pointer truncate text-body text-foreground">
                  {s.name}
                </label>
                {on && (
                  <Input
                    inputMode="decimal"
                    aria-label={`Amount for ${s.name}`}
                    placeholder="Amount in GHS"
                    className="tabular w-40 shrink-0"
                    value={amounts[s.id]}
                    onChange={(e) => setAmounts((prev) => ({ ...prev, [s.id]: e.target.value.replace(/[^0-9.]/g, "") }))}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </DialogFrame>
  );
}
