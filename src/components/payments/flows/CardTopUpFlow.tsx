"use client";

import { useState, useMemo, useEffect } from "react";
import { CreditCard } from "@/components/ui/icons";
import { Account, cardsForProfile, formatMoney } from "@/lib/mock-data";
import { useSession } from "@/lib/session-store";
import { getEffectiveCardsForProfile, useCardsDevStore } from "@/lib/cards-dev-store";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import {
  FromAccountSelector,
  AmountInput,
  NarrationInput,
  CategorySelect,
  InsufficientFundsAlert,
  ProceedButton,
  CollapsedDetailsBadge,
  SchedulePaymentSection,
  scheduleReady,
  ScheduleFrequency,
} from "./shared";

import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SavedRecipientLink } from "./SavedRecipients";
export interface CardTopUpFormState {
  fromId: string;
  cardId: string;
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

interface CardTopUpFlowProps {
  category?: "my" | "other" | null;
  accounts: Account[];
  state: CardTopUpFormState;
  onChange: (key: keyof CardTopUpFormState, value: string | boolean | ScheduleFrequency | undefined) => void;
  onProceed: () => void;
  detailsCollapsed?: boolean;
  onToggleCollapsed?: (collapsed: boolean) => void;
}

export function CardTopUpFlow({
  category = "my",
  accounts,
  state,
  onChange,
  onProceed,
  detailsCollapsed,
  onToggleCollapsed,
}: CardTopUpFlowProps) {
  const [internalCollapsed, setInternalCollapsed] = useState(detailsCollapsed ?? false);
  const isCollapsed = detailsCollapsed !== undefined ? detailsCollapsed : internalCollapsed;

  const setCollapsed = (val: boolean) => {
    setInternalCollapsed(val);
    onToggleCollapsed?.(val);
  };

  const activeProfile = useSession((s) => s.activeProfile);
  const devState = useCardsDevStore();
  const profileKind = activeProfile?.kind ?? "RETAIL";

  const fromAccount = useMemo(
    () => accounts.find((a) => a.id === state.fromId) ?? accounts[0],
    [accounts, state.fromId]
  );

  // Strictly filter to the current customer's own GCB cards
  const myCards = useMemo(() => {
    const raw = cardsForProfile(profileKind);
    const { cards } = getEffectiveCardsForProfile(profileKind, raw, devState);
    return cards;
  }, [profileKind, devState]);

  // Card top-up is only applicable for the user's active GCB Prepaid and Virtual cards (which hold their own balance)
  const fundableCards = useMemo(() => {
    const list = myCards.filter((c) => c.fundable && c.status === "Active");
    if (state.cardId && !list.some((c) => c.id === state.cardId)) {
      const match = myCards.find((c) => c.id === state.cardId);
      if (match) list.unshift(match);
    }
    return list;
  }, [myCards, state.cardId]);

  const isOtherCard = category === "other" || fundableCards.length === 0;
  const [refCode, setRefCode] = useState<string>(
    state.cardId?.startsWith("ref-") ? state.cardId.replace("ref-", "") : ""
  );

  // A saved card picked from the list arrives as a reference in the form's state: show it in the field
  useEffect(() => {
    if (state.cardId?.startsWith("ref-")) setRefCode(state.cardId.replace("ref-", ""));
  }, [state.cardId]);

  const selectedCard = useMemo(() => {
    if (isOtherCard || !state.cardId || state.cardId.startsWith("ref-")) return undefined;
    return fundableCards.find((c) => c.id === state.cardId) ?? myCards.find((c) => c.id === state.cardId);
  }, [isOtherCard, fundableCards, myCards, state.cardId]);

  const numAmount = Number(state.amount.replace(/[^0-9.]/g, "")) || 0;
  const overBalance = numAmount > (fromAccount?.available ?? 0);
  const isCardValid = isOtherCard ? refCode.trim().length === 8 : Boolean(selectedCard);
  const isValid = scheduleReady(state) && Boolean(state.fromId) && isCardValid && numAmount > 0 && !overBalance;

  return (
    <div className="flex flex-col gap-5 animate-in fade-in duration-fast ease-out">
      {/* 1. From Account */}
      <FromAccountSelector
        accounts={accounts}
        value={state.fromId}
        onChange={(id) => onChange("fromId", id)}
      />

      {/* 2. Destination Card */}
      <Field
        label={isOtherCard ? "Recipient Card Reference" : "Destination Card"}
        action={isOtherCard && !(refCode.length === 8 && isCollapsed) ? <SavedRecipientLink value={refCode} /> : undefined}
      >
        {isCardValid && isCollapsed ? (
          <CollapsedDetailsBadge
            title={isOtherCard ? `GCB Prepaid Card (${refCode})` : `GCB ${selectedCard?.name}`}
            subtitle={
              isOtherCard
                ? `Card Reference: ${refCode}`
                : `GCB ${selectedCard?.type} · ${selectedCard?.scheme} · ${selectedCard?.maskedNumber}`
            }
            icon={<CreditCard size={18} className="shrink-0" />}
            onChange={() => {
              // Change starts the card over.
              if (isOtherCard) setRefCode("");
              onChange("cardId", "");
              setCollapsed(false);
            }}
          />
        ) : (
          <div className="flex flex-col gap-2">
            {isOtherCard ? (
              <div className="flex flex-col gap-2">
                <Input
                  type="text"
                  maxLength={8}
                  value={refCode}
                  onChange={(e) => {
                    const val = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
                    setRefCode(val);
                    if (val.length === 8) {
                      onChange("cardId", `ref-${val}`);
                    } else {
                      onChange("cardId", "");
                    }
                  }}
                  placeholder="Enter recipient's 8-character card reference number"
                  className="tabular uppercase tracking-widest placeholder:normal-case placeholder:tracking-normal"
                />
                {refCode.length === 8 && (
                  <div className="flex items-center gap-2 rounded-xl bg-muted/40 p-2 text-body text-foreground font-medium animate-in fade-in duration-hover">
                    <CreditCard size={16} className="text-primary shrink-0" />
                    <span>Verified Recipient: GCB Prepaid Card ({refCode})</span>
                  </div>
                )}
              </div>
            ) : (
              <Select
                value={state.cardId || ""}
                onValueChange={(val) => {
                  if (val) {
                    onChange("cardId", val);
                  }
                }}
              >
                <SelectTrigger>
                  {!selectedCard ? (
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span className="flex size-8 shrink-0 items-center justify-center text-muted-foreground">
                        <CreditCard size={20} className="shrink-0" />
                      </span>
                      <span className="text-body text-muted-foreground font-normal">
                        Select your GCB card
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between min-w-0 flex-1 gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="flex size-8 shrink-0 items-center justify-center text-foreground">
                          <CreditCard size={20} className="shrink-0" />
                        </span>
                        <div className="flex flex-col min-w-0 text-left gap-0.5">
                          <span className="text-body text-foreground font-medium truncate leading-tight">
                            GCB {selectedCard.name}
                          </span>
                          <span className="text-caption text-muted-foreground font-normal truncate leading-tight">
                            GCB {selectedCard.type} · {selectedCard.scheme} · {selectedCard.maskedNumber}
                          </span>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-body text-foreground font-medium tabular block">
                          {formatMoney(selectedCard.balance ?? 0, selectedCard.currency, true)}
                        </span>
                        <span className="text-caption text-muted-foreground font-normal">Balance</span>
                      </div>
                    </div>
                  )}
                </SelectTrigger>
                <SelectContent>
                  {fundableCards.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      GCB {c.name} ({c.maskedNumber}) — {formatMoney(c.balance ?? 0, c.currency, true)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        )}
      </Field>

      {/* Progressive Disclosure: Only reveal Amount & onwards after card is selected */}
      {isCardValid && (
        <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-top-2 duration-fast ease-out">
          {/* 3. Amount */}
          <AmountInput
            value={state.amount}
            onChange={(val) => onChange("amount", val)}
            onFocus={() => {
              if (isCardValid) setCollapsed(true);
            }}
            currency="GHS"
            label="Enter Amount"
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
            placeholder="Card top up"
          />

          {/* 5. Transaction Category */}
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
            label="Top Up Card"
          />
        </div>
      )}
    </div>
  );
}
