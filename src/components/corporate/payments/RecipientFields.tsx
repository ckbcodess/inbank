"use client";

/**
 * Who a business payment goes to: a GCB account, an account at another bank, or a mobile money wallet. The same
 * fields as personal banking's Send & Pay (number, lookup, name), behind one dropdown, so one screen covers every
 * local destination. Used by Single Transfer and by the beneficiary dialog in Beneficiaries, so the two can't drift.
 * The name is always looked up, never typed: bank accounts on Search, mobile money as the number completes.
 */

import { useEffect, useState, type ReactNode } from "react";
import {
  BankSelect,
  detectTelcoNetwork,
  LookupInput,
  NETWORKS,
  NetworkSelect,
  OTHER_BANKS,
  PaymentMethodSelect,
  resolveAccountName,
  SortCodeSelect,
} from "@/components/payments/flows/shared";
import { Field } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { destinationOf, GCB_BANK, type Destination } from "@/lib/corporate/beneficiaries";
import { needsBranch, routeSortCode } from "@/lib/bank-codes-mock";
import { isCompleteGhanaMobile } from "@/lib/phone";

const DESTINATIONS: { value: Destination; label: string }[] = [
  { value: "gcb", label: "GCB Account" },
  { value: "bank", label: "Other Bank" },
  { value: "momo", label: "Mobile Money" },
];

export interface RecipientValue {
  bank: string;
  account: string;
  /** Another bank only: how the money travels (gip unless said), and on ACH and ACH NRT the branch's sort code. */
  method?: string;
  sortCode?: string;
  /** Already known (a saved recipient, an own account, a repeated payment), so it isn't looked up again (BRL-18). */
  name: string;
}

/** A wallet starts on MTN (designer, 2026-12-09), the network most recipients use; a number on another network moves it. */
const emptyFor = (kind: Destination): RecipientValue => ({
  bank: kind === "gcb" ? GCB_BANK : kind === "momo" ? "MTN Mobile Money" : "",
  account: "",
  name: "",
});

export function useRecipient(initial?: RecipientValue, initialKind?: Destination) {
  const [kind, setKind] = useState<Destination>(() => (initial?.bank ? destinationOf(initial.bank) : initialKind ?? "gcb"));
  const [value, setValue] = useState<RecipientValue>(() => initial ?? emptyFor(initialKind ?? "gcb"));
  const [resolving, setResolving] = useState(false);
  // A searched number that matched no account. Editing it clears the message.
  const [notFound, setNotFound] = useState("");
  const { bank, account } = value;
  const method = value.method || "gip";
  // What the payment carries: the bank's code on GIP, the chosen branch's on ACH. Empty while a branch is still to be chosen.
  const sortCode = kind === "bank" ? routeSortCode(bank, method, value.sortCode) : "";
  const routed = kind !== "bank" || !needsBranch(method) || Boolean(sortCode);

  useEffect(() => {
    if (!resolving) return;
    const timer = setTimeout(() => {
      // GCB accounts have 13 digits and virtual accounts 10; no other length exists at GCB.
      if (kind === "gcb" && account.length !== 10 && account.length !== 13) setNotFound(account);
      else setValue((v) => ({ ...v, name: resolveAccountName(v.account) }));
      setResolving(false);
    }, 250);
    return () => clearTimeout(timer);
  }, [resolving, account, kind]);

  const name =
    kind === "momo"
      ? bank && isCompleteGhanaMobile(account)
        ? resolveAccountName(account, value.name)
        : ""
      : bank && routed && !resolving
        ? value.name
        : "";

  const change = (next: Partial<RecipientValue>) => {
    setResolving(false);
    setNotFound("");
    setValue((v) => ({ ...v, name: "", ...next }));
  };

  return {
    kind,
    bank,
    account,
    /** gip, ach or ach-nrt. Only means something when the destination is another bank. */
    method,
    sortCode,
    /** Empty until the recipient is confirmed. */
    name,
    resolving,
    error: notFound !== "" && notFound === account ? `No account has ${account.length} digits. Check the number.` : undefined,
    canSearch: kind !== "momo" && Boolean(bank) && routed && account.length >= 10,
    search: () => setResolving(true),
    setKind: (next: Destination) => {
      if (next === kind) return;
      setKind(next);
      change(emptyFor(next));
    },
    /** The number belongs to the bank it was typed for. A wallet's number stays when only the network changes. */
    setBank: (next: string) => {
      if (next !== bank) change(kind === "momo" ? { bank: next } : { bank: next, account: "", sortCode: "" });
    },
    // The name belongs to the bank and number, so choosing another method or branch doesn't look it up again.
    setMethod: (next: string) => setValue((v) => ({ ...v, method: next })),
    setSortCode: (next: string) => setValue((v) => ({ ...v, sortCode: next })),
    setAccount: (next: string) => change({ account: next }),
    /** A number on a known network moves the network to match it. */
    setWalletNumber: (next: string) => change({ account: next, bank: detectTelcoNetwork(next)?.walletName ?? bank }),
    fill: (next: RecipientValue) => {
      setKind(destinationOf(next.bank));
      change({ ...next, sortCode: next.sortCode ?? "" });
    },
    reset: () => {
      setKind("gcb");
      change({ ...emptyFor("gcb"), method: undefined, sortCode: "" });
    },
  };
}

export type Recipient = ReturnType<typeof useRecipient>;

/** `kinds` narrows the switch to the destinations a screen offers; one kind alone needs no switch (To Wallet is only wallets). */
/**
 * `labelled` gives every control its own label (Type, Bank or Mobile Wallet, the number), as personal banking's "Add new
 * contact" does, for a dialog where the controls stand alone. Inside a form that already names the group it stays off.
 */
export default function RecipientFields({ recipient, kinds, labelled = false }: { recipient: Recipient; kinds?: Destination[]; labelled?: boolean }) {
  const { kind, bank, account, name, resolving } = recipient;
  const options = kinds ? DESTINATIONS.filter((d) => kinds.includes(d.value)) : DESTINATIONS;
  // Wraps a control in its label when the dialog asks for labels, and leaves it bare otherwise.
  const named = (label: string, control: ReactNode) => (labelled ? <Field label={label}>{control}</Field> : control);
  const accountField = named("Account Number", (
    <LookupInput
      value={account}
      placeholder="Enter account number"
      onChange={(raw) => recipient.setAccount(raw.replace(/\D/g, "").slice(0, kind === "gcb" ? 13 : 16))}
      canVerify={recipient.canSearch}
      verified={Boolean(name)}
      resolving={resolving}
      verifiedName={name}
      onVerify={() => {
        if (recipient.canSearch && !name) recipient.search();
      }}
      inputProps={{ "aria-label": "Account number" }}
    />
  ));

  return (
    <div className={labelled ? "flex flex-col gap-5" : "flex flex-col gap-3"}>
      {options.length > 1 && named("Type", (
        <Select value={kind} onValueChange={(v) => v && recipient.setKind(v as Destination)}>
          <SelectTrigger aria-label="Where the money goes">
            <span className="text-body text-foreground">{options.find((o) => o.value === kind)?.label}</span>
          </SelectTrigger>
          <SelectContent>
            {options.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ))}

      {kind === "momo" ? (
        <>
          {named("Mobile Wallet", <NetworkSelect value={bank} onChange={recipient.setBank} options={NETWORKS} />)}
          {named("Mobile Number", (
          <LookupInput
            phone={{}}
            value={account}
            placeholder="Enter mobile number"
            onChange={recipient.setWalletNumber}
            canVerify={Boolean(bank) && isCompleteGhanaMobile(account)}
            verified={Boolean(name)}
            resolving={false}
            verifiedName={name}
            auto
            inputProps={{ "aria-label": "Mobile number" }}
          />
          ))}
        </>
      ) : (
        <>
          {kind === "bank" && (
            <>
              {/* Single Transfer asks for the method above this group; a dialog has no such place, so it is asked here. */}
              {labelled && <Field label="Payment Method"><PaymentMethodSelect value={recipient.method} onChange={recipient.setMethod} /></Field>}
              {named("Bank", <BankSelect value={bank} onChange={recipient.setBank} options={OTHER_BANKS} showCodes={!needsBranch(recipient.method)} />)}
              {bank && (
                <div className={`flex flex-col animate-in fade-in duration-fast ease-out ${labelled ? "gap-5" : "gap-3"}`}>
                  {needsBranch(recipient.method) && <SortCodeSelect bank={bank} value={recipient.sortCode} onChange={recipient.setSortCode} />}
                  {accountField}
                </div>
              )}
            </>
          )}
          {kind !== "bank" && accountField}
        </>
      )}
    </div>
  );
}
