"use client";

/** One supplier: add, look at, change bank details, remove, and (for an Authoriser) approve or return. */

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { AccountVerificationStatus, BankSelect, resolveAccountName } from "@/components/payments/flows/shared";
import { DialogFrame } from "./BusinessBeneficiaries";
import {
  approvesOwnSuppliers,
  decideSupplier,
  removeSupplier,
  saveSupplier,
  supplierWith,
  type Supplier,
} from "@/lib/corporate/beneficiaries";
import { can, canInitiate } from "@/lib/corporate/roles";
import type { Actor } from "@/lib/roles";

type Mode = "view" | "edit" | "remove" | "return";

export default function SupplierDialog({ actor, supplier, onClose }: { actor: Actor; supplier?: Supplier; onClose: () => void }) {
  const [mode, setMode] = useState<Mode>(supplier ? "view" : "edit");
  const [bank, setBank] = useState(supplier?.bank ?? "");
  const [account, setAccount] = useState(supplier?.account ?? "");
  const [comment, setComment] = useState("");

  if (mode === "edit") {
    const name = bank && account.length >= 10 ? resolveAccountName(account, bank === supplier?.bank && account === supplier?.account ? supplier.name : "") : "";
    const twin = name ? supplierWith(bank, account, supplier?.id) : undefined;
    const unchanged = Boolean(supplier && bank === supplier.bank && account === supplier.account && supplier.status !== "returned");
    const own = approvesOwnSuppliers(actor);
    return (
      <DialogFrame
        title={supplier ? "Change Bank Details" : "Add Supplier"}
        footer={
          <Button
            disabled={!name || Boolean(twin) || unchanged}
            onClick={() => {
              saveSupplier(actor, { id: supplier?.id, name, bank, account });
              toast.success(own ? `${name} saved` : `${name} sent for approval`);
              onClose();
            }}
          >
            {own ? "Save Supplier" : "Submit for Approval"}
          </Button>
        }
      >
        <Field label="Bank">
          <BankSelect value={bank} onChange={setBank} />
        </Field>
        <Field label="Account Number" htmlFor="supplier-account" error={twin ? `Already saved as ${twin.name}.` : undefined}>
          <Input
            id="supplier-account"
            inputMode="numeric"
            className="tabular"
            value={account}
            onChange={(e) => setAccount(e.target.value.replace(/\D/g, "").slice(0, 16))}
          />
        </Field>
        <AccountVerificationStatus resolving={false} name={name || null} />
        {!own && <p className="text-body text-muted-foreground">An Authoriser approves this before the supplier can be picked from your list.</p>}
      </DialogFrame>
    );
  }

  if (!supplier) return null;

  if (mode === "remove") {
    return (
      <DialogFrame
        title="Remove Supplier"
        footer={
          <>
            <Button variant="ghost" onClick={() => setMode("view")}>
              Keep Supplier
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                removeSupplier(supplier.id);
                toast.success(`${supplier.name} removed`);
                onClose();
              }}
            >
              Remove
            </Button>
          </>
        }
      >
        <p className="text-body leading-relaxed text-muted-foreground">
          {`${supplier.name} leaves your list and every group it is in. Payments already made or waiting for approval don't change.`}
        </p>
      </DialogFrame>
    );
  }

  if (mode === "return") {
    return (
      <DialogFrame
        title="Return Supplier"
        footer={
          <>
            <Button variant="ghost" onClick={() => setMode("view")}>
              Back
            </Button>
            <Button
              disabled={!comment.trim()}
              onClick={() => {
                decideSupplier(supplier.id, actor.name, false, comment.trim());
                toast.success(`Returned to ${supplier.addedBy}`);
                onClose();
              }}
            >
              Return
            </Button>
          </>
        }
      >
        <Field label="Comment" htmlFor="supplier-comment">
          <Input id="supplier-comment" placeholder="What needs to change" value={comment} onChange={(e) => setComment(e.target.value)} />
        </Field>
      </DialogFrame>
    );
  }

  const decides = supplier.status === "pending" && can(actor, "authorise") && supplier.addedBy !== actor.name;
  const initiates = canInitiate(actor);
  return (
    <DialogFrame
      title={supplier.name}
      footer={
        decides ? (
          <>
            <Button variant="outline" onClick={() => setMode("return")}>
              Return
            </Button>
            <Button
              onClick={() => {
                decideSupplier(supplier.id, actor.name, true);
                toast.success(`${supplier.name} approved`);
                onClose();
              }}
            >
              Approve
            </Button>
          </>
        ) : initiates ? (
          <>
            <Button variant="ghost" onClick={() => setMode("remove")}>
              Remove
            </Button>
            <Button variant="outline" onClick={() => setMode("edit")}>
              Change Details
            </Button>
            {supplier.status === "approved" && (
              <Button nativeButton={false} render={<Link href={`/business/payments/supplier?supplier=${supplier.id}`} />}>
                Pay
              </Button>
            )}
          </>
        ) : undefined
      }
    >
      <dl className="flex flex-col gap-3">
        {[
          ["Bank", supplier.bank],
          ["Account", supplier.account],
          ["Added by", supplier.addedBy],
          ...(supplier.status === "pending" ? [["Status", "Waiting for approval"]] : []),
          ...(supplier.status === "returned" ? [["Returned", supplier.comment ?? ""]] : []),
        ].map(([label, value]) => (
          <div key={label} className="flex items-start justify-between gap-6 text-body">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="tabular min-w-0 text-right text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
    </DialogFrame>
  );
}
