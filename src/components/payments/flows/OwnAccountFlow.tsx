"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { AlertCircle, Landmark, Wallet } from "@/components/ui/icons";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import { Account } from "@/lib/mock-data";
import {
  AmountInput,
  FromAccountSelector,
  AccountSelectTriggerContent,
  CollapsedDetailsBadge,
  NarrationInput,
  CategorySelect,
  InsufficientFundsAlert,
  ProceedButton,
  SchedulePaymentSection,
  scheduleReady,
  ScheduleFrequency,
} from "./shared";

import { Field } from "@/components/ui/field";
export interface OwnAccountFormState {
  fromId: string;
  toOwnAccountId: string;
  amount: string;
  narration: string;
  category: string;
  isScheduled?: boolean;
  scheduleDate?: string;
  scheduleFrequency?: ScheduleFrequency;

  scheduleTiming?: "now" | "later";

  scheduleTime?: string;
  scheduleEndDate?: string;
}

interface OwnAccountFlowProps {
  accounts: Account[];
  state: OwnAccountFormState;
  onChange: (key: keyof OwnAccountFormState, value: string | boolean | ScheduleFrequency | undefined) => void;
  onProceed: () => void;
  detailsCollapsed?: boolean;
  onToggleCollapsed?: (collapsed: boolean) => void;
}

export function OwnAccountFlow({
  accounts,
  state,
  onChange,
  onProceed,
  detailsCollapsed,
  onToggleCollapsed,
}: OwnAccountFlowProps) {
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

  const toAccount = useMemo(
    () => accounts.find((a) => a.id === state.toOwnAccountId),
    [accounts, state.toOwnAccountId]
  );

  const numAmount = Number(state.amount.replace(/[^0-9.]/g, "")) || 0;
  const overBalance = numAmount > (fromAccount?.available ?? 0);
  const isDetailsValid =
    Boolean(state.toOwnAccountId) &&
    state.toOwnAccountId !== state.fromId &&
    Boolean(toAccount);

  const isValid =
    scheduleReady(state) &&
    Boolean(state.fromId) &&
    isDetailsValid &&
    numAmount > 0 &&
    !overBalance;

  return (
    <div className="flex flex-col gap-5 animate-in fade-in duration-fast ease-out">
      {/* 1. From Account */}
      <FromAccountSelector
        accounts={accounts}
        value={state.fromId}
        onChange={(val) => {
          onChange("fromId", val);
          if (state.toOwnAccountId === val) {
            onChange("toOwnAccountId", "");
            setCollapsed(false);
          }
        }}
      />

      {/* 2. To Account */}
      <Field label="To Account">
        {accounts.filter((a) => a.id !== state.fromId).length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-muted/30 p-3 text-body text-muted-foreground">
            <p>You have one active account. Link another account under your Ghana Card to transfer between them.</p>
            <Link
              href="/accounts"
              className="mt-2 inline-flex items-center gap-2 text-primary hover:underline font-medium text-caption"
            >
              Go to Accounts &amp; Cards to link an account &rarr;
            </Link>
          </div>
        ) : isDetailsValid && isCollapsed && toAccount ? (
          <CollapsedDetailsBadge
            title={toAccount.name}
            subtitle={`${toAccount.type} · ${toAccount.number}`}
            icon={
              toAccount.type === "Wallet" || toAccount.type === "Virtual" ? (
                <Wallet size={18} className="shrink-0" />
              ) : (
                <Landmark size={18} className="shrink-0" />
              )
            }
            onChange={() => setCollapsed(false)}
          />
        ) : (
          <Select
            value={state.toOwnAccountId}
            onValueChange={(val) => val && onChange("toOwnAccountId", val)}
          >
            <SelectTrigger>
              <AccountSelectTriggerContent
                account={toAccount}
                placeholder="Select destination account"
                showBalance={false}
              />
            </SelectTrigger>
            <SelectContent>
              {accounts
                .filter((a) => a.id !== state.fromId)
                .map((a) => (
                  <SelectItem key={a.id} value={a.id} className="py-2">
                    <AccountSelectTriggerContent account={a} showBalance={false} />
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        )}
        {Boolean(state.toOwnAccountId && state.toOwnAccountId === state.fromId) && (
          <div className="flex items-center gap-2 text-caption text-destructive animate-in fade-in duration-hover">
            <AlertCircle size={14} className="shrink-0" />
            <span>Destination account cannot be the same as source account.</span>
          </div>
        )}
      </Field>

      {/* Progressive Disclosure: Only reveal Amount & subsequent sections after destination account is selected */}
      {isDetailsValid && (
        <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-top-2 duration-fast ease-out">
          {/* 3. Amount */}
          <AmountInput
            value={state.amount}
            onChange={(val) => onChange("amount", val)}
            onFocus={() => {
              if (isDetailsValid) setCollapsed(true);
            }}
            error={
              overBalance ? (
                <InsufficientFundsAlert />
              ) : undefined
            }
          />

          {/* 4. Narration */}
          <NarrationInput
            value={state.narration}
            onChange={(val) => onChange("narration", val)}
          />

          {/* 5. Transaction Category (Optional) */}
          <CategorySelect
            value={state.category}
            onChange={(val) => onChange("category", val)}
          />

          {/* 6. Schedule Payment */}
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

          {/* 7. Proceed CTA */}
          <ProceedButton
            disabled={!isValid}
            onClick={onProceed}
          />
        </div>
      )}
    </div>
  );
}
