"use client";

import { SavedRecipientLink } from "./SavedRecipients";
import { useState, useMemo, useEffect } from "react";
import { Account } from "@/lib/mock-data";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  FromAccountSelector,
  CategorySelect,
  InsufficientFundsAlert,
  ProceedButton,
  LookupInput,
  CollapsedDetailsBadge,
  SchedulePaymentSection,
  scheduleReady,
  ScheduleFrequency,
  resolveAccountName,
  RATES,
  DualAmountFields,
  BankSelect,
} from "./shared";

import { Field } from "@/components/ui/field";
export const PAPSS_COUNTRIES = [
  { name: "Nigeria", currency: "NGN" },
  { name: "Kenya", currency: "KES" },
  { name: "South Africa", currency: "ZAR" },
  { name: "Côte d'Ivoire", currency: "XOF" },
  { name: "Egypt", currency: "EGP" },
  { name: "Rwanda", currency: "RWF" },
  { name: "Zambia", currency: "ZMW" },
];

export const PAPSS_PURPOSES = [
  "Trade & Commercial Goods Settlement",
  "Services & Consulting Payment",
  "Family Support & Remittance",
  "Education & Tuition Fees",
  "Medical & Healthcare Expenses",
  "Travel & Tourism",
  "Investment & Capital Transfer",
  "Other Cross-Border Settlement",
];

export interface PapssPaymentFormState {
  fromId: string;
  wCountry: string;
  wCurrency: string;
  wBank: string;
  wIban: string;
  wBenName: string;
  wForeign: string;
  /** What they typed in "You send", or "" when the recipient's box is the source. */
  wGhs: string;
  wPurpose: string;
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

interface PapssPaymentFlowProps {
  accounts: Account[];
  state: PapssPaymentFormState;
  onChange: (key: keyof PapssPaymentFormState, value: string | boolean | ScheduleFrequency | undefined) => void;
  onProceed: () => void;
  detailsCollapsed?: boolean;
  onToggleCollapsed?: (collapsed: boolean) => void;
}

export const PAPSS_BANKS_BY_COUNTRY: Record<string, string[]> = {
  "Nigeria": [
    "Access Bank Nigeria",
    "Zenith Bank",
    "Guaranty Trust Bank (GTBank)",
    "First Bank of Nigeria",
    "United Bank for Africa (UBA)",
    "Fidelity Bank Nigeria",
  ],
  "Kenya": [
    "KCB Bank Kenya",
    "Equity Bank Kenya",
    "NCBA Bank",
    "Co-operative Bank of Kenya",
    "Absa Bank Kenya",
    "Standard Chartered Kenya",
  ],
  "South Africa": [
    "Standard Bank South Africa",
    "FirstNational Bank (FNB)",
    "Absa Bank South Africa",
    "Nedbank",
    "Capitec Bank",
  ],
  "Côte d'Ivoire": [
    "Société Générale Côte d'Ivoire (SGCI)",
    "Ecobank Côte d'Ivoire",
    "NSIA Banque",
    "Banque Atlantique",
    "SIB (Société Ivoirienne de Banque)",
  ],
  "Egypt": [
    "National Bank of Egypt",
    "Banque Misr",
    "Commercial International Bank (CIB)",
    "QNB Alahli",
    "Banque du Caire",
  ],
  "Rwanda": [
    "Bank of Kigali",
    "I&M Bank Rwanda",
    "Equity Bank Rwanda",
    "Cogebanque",
    "Access Bank Rwanda",
  ],
  "Zambia": [
    "Zanaco (Zambia National Commercial Bank)",
    "Stanbic Bank Zambia",
    "Absa Bank Zambia",
    "Standard Chartered Zambia",
    "Atlas Mara Zambia",
  ],
};

export function PapssPaymentFlow({
  accounts,
  state,
  onChange,
  onProceed,
  detailsCollapsed,
  onToggleCollapsed,
}: PapssPaymentFlowProps) {
  const [internalCollapsed, setInternalCollapsed] = useState(detailsCollapsed ?? false);
  const isCollapsed = detailsCollapsed !== undefined ? detailsCollapsed : internalCollapsed;

  const setCollapsed = (val: boolean) => {
    setInternalCollapsed(val);
    onToggleCollapsed?.(val);
  };

  const currentCountry = state.wCountry || "Nigeria";
  const availableBanks = PAPSS_BANKS_BY_COUNTRY[currentCountry] || PAPSS_BANKS_BY_COUNTRY["Nigeria"];

  const fromAccount = useMemo(
    () => accounts.find((a) => a.id === state.fromId) ?? accounts[0],
    [accounts, state.fromId]
  );

  const rate = RATES[state.wCurrency] ?? 0.0098;
  const numForeign = Number(state.wForeign.replace(/[^0-9.]/g, "")) || 0;
  const ghsEquivalent = state.wGhs
    ? Number(state.wGhs.replace(/[^0-9.]/g, "")) || 0
    : Math.round(numForeign * rate * 100) / 100;
  const fee = 25.0; // PAPSS standard fee
  const totalGhs = ghsEquivalent + fee;
  const overBalance = totalGhs > (fromAccount?.available ?? 0);

  // As with other banks: the Search appears once the details are complete, and the name resolves when it's pressed.
  const isDetailsValid = state.wIban.trim().length >= 6 && Boolean(state.wBank);
  const currentKey = `${state.wBank}|${state.wIban}`;
  const [resolving, setResolving] = useState(false);
  const [verifiedKey, setVerifiedKey] = useState<string | null>(() =>
    state.wBenName && isDetailsValid ? currentKey : null
  );

  // A saved recipient picked from outside arrives with its name already resolved
  useEffect(() => {
    if (state.wBenName && isDetailsValid && verifiedKey !== currentKey) setVerifiedKey(currentKey);
  }, [state.wBenName, isDetailsValid, verifiedKey, currentKey]);

  const handleVerify = () => {
    if (!isDetailsValid || resolving) return;
    setResolving(true);
    setTimeout(() => {
      const resolved = resolveAccountName(state.wIban, "");
      if (resolved) onChange("wBenName", resolved);
      setVerifiedKey(currentKey);
      setResolving(false);
    }, 250);
  };

  const verifiedName = useMemo(() => {
    return resolveAccountName(state.wIban, state.wBenName);
  }, [state.wIban, state.wBenName]);

  const isVerified = isDetailsValid && !resolving && verifiedKey === currentKey && Boolean(verifiedName);

  const isDestinationValid = isVerified;

  const isValid =
    scheduleReady(state) &&
    Boolean(state.fromId) && isDestinationValid && numForeign > 0 && !overBalance;

  return (
    <div className="flex flex-col gap-5 animate-in fade-in duration-fast ease-out">
      {/* 1. From Account */}
      <FromAccountSelector
        accounts={accounts}
        value={state.fromId}
        onChange={(id) => onChange("fromId", id)}
      />

      {/* 2. Recipient & Destination Details */}
      <Field label="PAPSS Beneficiary Details" action={!(isDestinationValid && isCollapsed) && <SavedRecipientLink value={state.wIban} />}>
        {isDestinationValid && isCollapsed ? (
          <CollapsedDetailsBadge
            title={verifiedName || `PAPSS Account (${state.wIban})`}
            subtitle={`${state.wBank || "Bank"} · ${state.wIban} (${state.wCountry || "Africa"})`}
            provider={state.wBank || undefined}
            nameCheck={{ confirmed: Boolean(verifiedName), by: state.wBank || undefined }}
            onChange={() => {
              // Change starts the beneficiary over: the country and bank stay, the account does not.
              onChange("wIban", "");
              onChange("wBenName", "");
              setCollapsed(false);
            }}
          />
        ) : (
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-2 gap-2">
              <Select
                value={currentCountry}
                onValueChange={(val) => {
                  const found = PAPSS_COUNTRIES.find((c) => c.name === val);
                  if (found && found.name !== currentCountry) {
                    onChange("wCountry", found.name);
                    onChange("wCurrency", found.currency);
                    const newBanks = PAPSS_BANKS_BY_COUNTRY[found.name] || [];
                    onChange("wBank", newBanks[0] || "");
                    onChange("wIban", "");
                    onChange("wBenName", "");
                  }
                }}
              >
                <SelectTrigger >
                  <SelectValue placeholder="Select African country" />
                </SelectTrigger>
                <SelectContent>
                  {PAPSS_COUNTRIES.map((c) => (
                    <SelectItem key={c.name} value={c.name}>
                      {c.name} ({c.currency})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <BankSelect
                value={state.wBank}
                onChange={(val) => {
                  if (val === state.wBank) return;
                  onChange("wBank", val);
                  onChange("wIban", "");
                  onChange("wBenName", "");
                }}
                options={availableBanks}
                placeholder="Select receiving bank"
              />
            </div>

            {/* The name resolves inside the field, as every lookup does. Editing the number clears the old name. */}
            <LookupInput
              value={state.wIban}
              inputMode="text"
              onChange={(val) => {
                onChange("wIban", val);
                if (state.wBenName) onChange("wBenName", "");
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
</Field>

      {/* Progressive Disclosure: Only reveal Foreign Amount & onwards after PAPSS details are entered */}
      {isDestinationValid && (
        <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-top-2 duration-fast ease-out">
          {/* 3. Amount Section: You Send (GHS) vs Recipient Gets (Foreign) with switcher */}
          <div className="flex flex-col gap-2">

            <DualAmountFields
              split
              foreign={state.wForeign}
              ghs={state.wGhs}
              rate={rate}
              foreignCurrency={state.wCurrency || "NGN"}
              sendCurrency={fromAccount?.currency || "GHS"}
              onChange={({ foreign, ghs }) => {
                onChange("wForeign", foreign);
                onChange("wGhs", ghs);
              }}
              onFocus={() => {
                if (isDestinationValid) setCollapsed(true);
              }}
              hasError={overBalance}
            />

            {/* Exchange rate display underneath fields */}
            <div className="flex items-center justify-start px-1 pt-0.5 text-caption text-muted-foreground font-medium">
              <span>Rate: 1 {state.wCurrency || "NGN"} = GHS {rate}</span>
            </div>

            {/* Row-level error alert below the entire row */}
            {overBalance && (
              <div className="mt-1 animate-in fade-in slide-in-from-top-1 duration-hover">
                <InsufficientFundsAlert />
              </div>
            )}
          </div>

          {/* 4. Purpose of Payment */}
          <Field label="Purpose of Payment">
            <Select
              value={state.wPurpose}
              onValueChange={(val) => val && onChange("wPurpose", val)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select purpose of payment" />
              </SelectTrigger>
              <SelectContent>
                {PAPSS_PURPOSES.map((purpose) => (
                  <SelectItem key={purpose} value={purpose}>
                    {purpose}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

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
