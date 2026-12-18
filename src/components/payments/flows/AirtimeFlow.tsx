"use client";

import { SavedRecipientLink } from "./SavedRecipients";
import { useState, useMemo, useEffect } from "react";
import { Account } from "@/lib/mock-data";
import {
} from "@/components/ui/select";
import {
  FromAccountSelector,
  AmountInput,
  NarrationInput,
  CategorySelect,
  InsufficientFundsAlert,
  ProceedButton,
  LookupInput,
  CollapsedDetailsBadge,
  TELCO_NETWORKS,
  SchedulePaymentSection,
  scheduleReady,
  ScheduleFrequency,
  detectTelcoNetwork,
  operatorBadgeIcon,
  normalizeNetworkName,
  resolveAccountName,
  formatGhPhone,
  NetworkSelect,
} from "./shared";
import { OwnWalletPicker, digitsOf, useOwnDestination } from "./OwnWalletPicker";
import { isCompleteGhanaMobile } from "@/lib/phone";

import { Field } from "@/components/ui/field";
export interface AirtimeFormState {
  fromId: string;
  wNetwork: string;
  aPhone: string;
  benName: string;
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

interface AirtimeFlowProps {
  accounts: Account[];
  state: AirtimeFormState;
  onChange: (key: keyof AirtimeFormState, value: string | boolean | ScheduleFrequency | undefined) => void;
  onProceed: () => void;
  detailsCollapsed?: boolean;
  onToggleCollapsed?: (collapsed: boolean) => void;
  /** "My own number": choose from the customer's own lines instead of typing one. */
  isSelf?: boolean;
}

export function AirtimeFlow({
  accounts,
  state,
  onChange,
  onProceed,
  detailsCollapsed,
  onToggleCollapsed,
  isSelf = false,
}: AirtimeFlowProps) {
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

  const [resolving, setResolving] = useState(false);

  const isPhoneValid = isCompleteGhanaMobile(state.aPhone);
  const isNetworkValid = Boolean(state.wNetwork);

  useEffect(() => {
    if (!isSelf && isPhoneValid && isNetworkValid) {
      setResolving(true);
      const timer = setTimeout(() => {
        setResolving(false);
      }, 250);
      return () => clearTimeout(timer);
    } else {
      setResolving(false);
    }
  }, [isSelf, isPhoneValid, isNetworkValid, state.aPhone, state.wNetwork]);

  const verifiedName = useMemo(() => {
    return resolveAccountName(state.aPhone, state.benName);
  }, [state.aPhone, state.benName]);

  const isVerified = isPhoneValid && isNetworkValid && !resolving && Boolean(verifiedName);

  const numAmount = Number(state.amount.replace(/[^0-9.]/g, "")) || 0;
  const overBalance = numAmount > (fromAccount?.available ?? 0);
  const isValid = scheduleReady(state) && Boolean(state.fromId) && isNetworkValid && isPhoneValid && numAmount > 0 && !overBalance;

  // "My own number": every line that's yours — registered plus linked wallets' numbers.
  const own = useOwnDestination({
    isSelf,
    phone: state.aPhone,
    apply: (w) => {
      onChange("aPhone", digitsOf(w.phone));
      onChange("wNetwork", normalizeNetworkName(w.network));
      onChange("benName", "My number");
    },
  });
  // "My own number" is a dropdown with the registered line already chosen: nothing to collapse.
  const selfBlock = (
    <OwnWalletPicker
      variant="line"
      wallets={own.wallets}
      selectedPhone={state.aPhone}
      accounts={accounts}
      removedNotice={own.removedNotice}
      onSelect={own.pick}
    />
  );
  return (
    <div className="flex flex-col gap-5 animate-in fade-in duration-fast ease-out">
      {/* 1. From Account */}
      <FromAccountSelector
        accounts={accounts}
        value={state.fromId}
        onChange={(id) => onChange("fromId", id)}
      />

      {/* 2. Destination: Network & Phone Number */}
      <Field label="Recipient Details" action={!isSelf && !(isPhoneValid && isCollapsed) && <SavedRecipientLink provider={state.wNetwork ? normalizeNetworkName(state.wNetwork) : undefined} value={state.aPhone} />}>
        {isSelf ? (
          selfBlock
        ) : isPhoneValid && isCollapsed ? (
          <CollapsedDetailsBadge
            title={verifiedName || state.benName || `Phone ${state.aPhone}`}
            subtitle={`${state.wNetwork ? normalizeNetworkName(state.wNetwork) : "Mobile Network"} · ${formatGhPhone(state.aPhone)}`}
            icon={operatorBadgeIcon(state.wNetwork || "")}
            nameCheck={{ confirmed: Boolean(verifiedName), by: state.wNetwork ? normalizeNetworkName(state.wNetwork) : undefined }}
            onChange={() => {
              // Change starts the recipient over: the network stays, the number does not.
              onChange("aPhone", "");
              onChange("benName", "");
              setCollapsed(false);
            }}
          />
        ) : (
          <div className="flex flex-col gap-2">
            <NetworkSelect
              value={state.wNetwork ? normalizeNetworkName(state.wNetwork) : ""}
              onChange={(val) => onChange("wNetwork", val)}
              options={TELCO_NETWORKS}
            />

            <LookupInput
              phone={{}}
              value={state.aPhone}
              onChange={(val) => {
                onChange("aPhone", val);
                const detected = detectTelcoNetwork(val);
                if (detected && !state.wNetwork) {
                  onChange("wNetwork", detected.telcoName);
                }
                const resolved = resolveAccountName(val, "");
                if (resolved) {
                  onChange("benName", resolved);
                }
              }}
              canVerify={!isSelf && isPhoneValid && isNetworkValid}
              verified={isVerified && !isSelf}
              resolving={!isSelf && isPhoneValid && isNetworkValid && resolving}
              verifiedName={isVerified && !isSelf ? verifiedName : null}
              auto
              inputProps={{ "aria-label": "Phone number" }}
            />

          </div>
        )}
</Field>

      {/* Progressive Disclosure: Only reveal Amount & onwards after phone number & network are valid */}
      {isPhoneValid && isNetworkValid && (
        <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-top-2 duration-fast ease-out">
          {/* 3. Amount */}
          <AmountInput
            value={state.amount}
            onChange={(val) => onChange("amount", val)}
            onFocus={() => {
              if (isPhoneValid && isNetworkValid) setCollapsed(true);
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
            placeholder="Airtime recharge"
          />

          {/* 5. Transaction Category */}
          <CategorySelect
            value={state.category}
            onChange={(val) => onChange("category", val)}
          />

          {/* 7. Schedule Payment */}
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

          {/* 8. Proceed CTA */}
          <ProceedButton
            disabled={!isValid}
            onClick={onProceed}
            label="Proceed"
          />
        </div>
      )}
    </div>
  );
}
