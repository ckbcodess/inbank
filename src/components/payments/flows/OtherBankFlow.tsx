"use client";

import { SavedRecipientLink } from "./SavedRecipients";
import { useState, useMemo, useEffect } from "react";
import { Account } from "@/lib/mock-data";
import {
  FromAccountSelector,
  AmountInput,
  NarrationInput,
  CategorySelect,
  InsufficientFundsAlert,
  ProceedButton,
  LookupInput,
  CollapsedDetailsBadge,
  OTHER_BANKS,
  SchedulePaymentSection,
  scheduleReady,
  ScheduleFrequency,
  resolveAccountName,
  BankSelect,
  PaymentMethodSelect,
  SortCodeSelect,
} from "./shared";
import { needsBranch, routeSortCode } from "@/lib/bank-codes-mock";

import { Field } from "@/components/ui/field";
export interface OtherBankFormState {
  fromId: string;
  bank: string;
  benAcct: string;
  benName: string;
  paymentMethod?: string;
  /** The branch chosen on ACH and ACH NRT. GIP uses the bank's own code and needs nothing here. */
  sortCode?: string;
  amount: string;
  narration: string;
  category: string;
  saveBeneficiary?: boolean;
  beneficiaryNickname?: string;
  isScheduled?: boolean;
  scheduleDate?: string;
  scheduleFrequency?: ScheduleFrequency;
  scheduleTiming?: "now" | "later";
  scheduleTime?: string;
  scheduleEndDate?: string;
}

interface OtherBankFlowProps {
  accounts: Account[];
  state: OtherBankFormState;
  onChange: (key: keyof OtherBankFormState, value: string | boolean | ScheduleFrequency | undefined) => void;
  onProceed: () => void;
  detailsCollapsed?: boolean;
  onToggleCollapsed?: (collapsed: boolean) => void;
}

export function OtherBankFlow({
  accounts,
  state,
  onChange,
  onProceed,
  detailsCollapsed,
  onToggleCollapsed,
}: OtherBankFlowProps) {
  const [internalCollapsed, setInternalCollapsed] = useState(detailsCollapsed ?? false);
  const isCollapsed = detailsCollapsed !== undefined ? detailsCollapsed : internalCollapsed;

  const setCollapsed = (val: boolean) => {
    setInternalCollapsed(val);
    onToggleCollapsed?.(val);
  };

  const fromAccount = useMemo(
    () => accounts.find((a) => a.id === state.fromId) ?? accounts[0],
    [accounts, state.fromId]
  );

  const verifiedName = useMemo(() => {
    return resolveAccountName(state.benAcct, state.benName);
  }, [state.benAcct, state.benName]);

  const cleanAcct = state.benAcct.replace(/[\s-]/g, "");
  const isAcctValid = cleanAcct.length >= 8;
  const isBankValid = Boolean(state.bank);
  const method = state.paymentMethod || "gip";
  const toBranch = needsBranch(method);
  const sortCode = routeSortCode(state.bank, method, state.sortCode);
  const isDetailsValid = isBankValid && (!toBranch || Boolean(sortCode)) && isAcctValid;

  // Other banks can't be checked as the person types, so the name is looked up when they press Verify.
  const [verifiedKey, setVerifiedKey] = useState<string | null>(() =>
    state.benName && state.bank && cleanAcct.length >= 8 ? `${state.bank}|${cleanAcct}` : null
  );
  const [resolving, setResolving] = useState(false);
  // The account belongs to the bank, so a change of method or branch keeps the name that was looked up.
  const currentKey = `${state.bank}|${cleanAcct}`;

  // A saved recipient picked from outside arrives with its name already resolved
  useEffect(() => {
    if (state.benName && isDetailsValid && verifiedKey !== currentKey) setVerifiedKey(currentKey);
  }, [state.benName, isDetailsValid, verifiedKey, currentKey]);

  const handleVerify = () => {
    if (!isDetailsValid || resolving) return;
    setResolving(true);
    setTimeout(() => {
      const resolved = resolveAccountName(state.benAcct, state.benName);
      if (resolved) onChange("benName", resolved);
      setVerifiedKey(currentKey);
      setResolving(false);
    }, 250);
  };

  const isVerified = isDetailsValid && !resolving && verifiedKey === currentKey && Boolean(verifiedName);

  const numAmount = Number(state.amount.replace(/[^0-9.]/g, "")) || 0;
  const overBalance = numAmount > (fromAccount?.available ?? 0);
  const isValid = scheduleReady(state) && Boolean(state.fromId) && isVerified && numAmount > 0 && !overBalance;

  return (
    <div className="flex flex-col gap-5 animate-in fade-in duration-fast ease-out">
      {/* 1. From Account */}
      <FromAccountSelector
        accounts={accounts}
        value={state.fromId}
        onChange={(id) => onChange("fromId", id)}
      />

      {/* 2. How it travels: it decides whether the bank is enough or a branch is needed too */}
      <Field label="Payment Method">
        <PaymentMethodSelect
          value={method}
          onChange={(val) => onChange("paymentMethod", val)}
        />
      </Field>

      {/* 3. Destination bank, its branch on ACH and ACH NRT, and the account number */}
      <Field label="Beneficiary Details" action={!(isVerified && isCollapsed) && <SavedRecipientLink provider={state.bank} value={state.benAcct} />}>
        {isVerified && isCollapsed ? (
          <CollapsedDetailsBadge
            title={verifiedName || state.benName || `Account ${state.benAcct}`}
            subtitle={`${state.bank || "Other Bank"}${sortCode ? ` · ${sortCode}` : ""} · ${state.benAcct}`}
            provider={state.bank || undefined}
            nameCheck={{ confirmed: Boolean(verifiedName), by: state.bank || undefined }}
            onChange={() => {
              // Change starts the recipient over: the bank stays, the account does not.
              onChange("benAcct", "");
              onChange("benName", "");
              setVerifiedKey(null);
              setCollapsed(false);
            }}
          />
        ) : (
          <div className="flex flex-col gap-2">
            <BankSelect
              value={state.bank || ""}
              onChange={(val) => {
                if (val === state.bank) return;
                onChange("bank", val);
                onChange("sortCode", "");
                // The number belongs to the bank it was typed for.
                onChange("benAcct", "");
                onChange("benName", "");
              }}
              options={OTHER_BANKS}
              showCodes={!toBranch}
            />

            {state.bank && (
              <div className="flex flex-col gap-2 animate-in fade-in duration-fast ease-out">
                {toBranch && <SortCodeSelect bank={state.bank} value={sortCode} onChange={(val) => onChange("sortCode", val)} />}
                <LookupInput
                  value={state.benAcct}
                  onChange={(raw) => {
                    onChange("benAcct", raw.replace(/[^0-9]/g, ""));
                    if (state.benName) onChange("benName", "");
                  }}
                  placeholder="Enter account number"
                  canVerify={isDetailsValid}
                  verified={isVerified}
                  resolving={resolving}
                  verifiedName={verifiedName}
                  onVerify={handleVerify}
                />
              </div>
            )}
          </div>
        )}
</Field>

      {/* Progressive Disclosure: only reveal amount and onwards after details are verified */}
      {isVerified && (
        <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-top-2 duration-fast ease-out">
          {/* 4. Amount */}
          <AmountInput
            value={state.amount}
            onChange={(val) => onChange("amount", val)}
            onFocus={() => {
              if (isVerified) setCollapsed(true);
            }}
            error={
              overBalance ? (
                <InsufficientFundsAlert />
              ) : undefined
            }
          />

          {/* 5. Narration */}
          <NarrationInput
            value={state.narration}
            onChange={(val) => onChange("narration", val)}
          />

          {/* 6. Transaction Category (Optional) */}
          <CategorySelect
            value={state.category}
            onChange={(val) => onChange("category", val)}
          />

          {/* 8. Schedule Payment */}
          <SchedulePaymentSection
            state={{
              enabled: state.isScheduled ?? false,
              startDate: state.scheduleDate || new Date().toISOString().split("T")[0],
              frequency: state.scheduleFrequency || "once",
              timing: state.scheduleTiming || "now",
              startTime: state.scheduleTime,
              endDate: state.scheduleEndDate || "",
            }}
            onChange={(updates) => {
              if (updates.enabled !== undefined) onChange("isScheduled", updates.enabled);
              if (updates.startDate !== undefined) onChange("scheduleDate", updates.startDate);
              if (updates.frequency !== undefined) onChange("scheduleFrequency", updates.frequency);
              if (updates.timing !== undefined) onChange("scheduleTiming", updates.timing);
              if (updates.startTime !== undefined) onChange("scheduleTime", updates.startTime);
              if (updates.endDate !== undefined) onChange("scheduleEndDate", updates.endDate);
            }}
          />

          {/* 9. Proceed CTA */}
          <ProceedButton
            disabled={!isValid}
            onClick={onProceed}
          />
        </div>
      )}
    </div>
  );
}
