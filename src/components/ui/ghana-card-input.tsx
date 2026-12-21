"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { formatGhanaCard, GHANA_CARD_PLACEHOLDER } from "@/lib/ghana-card";

/**
 * Ghana Card number field. Inserts dashes automatically as the user types without prepending "GHA",
 * stops at ten digits (nine, then the check digit), and cleans pasted values ("gha 123456789 0" → "GHA-123456789-0",
 * "1234567890" → "123456789-0").
 */
export function GhanaCardInput({
  value,
  onValueChange,
  ...props
}: Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "type" | "inputMode" | "maxLength"> & {
  value: string;
  onValueChange: (card: string) => void;
}) {
  return (
    <Input
      type="text"
      inputMode="text"
      autoComplete="off"
      spellCheck={false}
      maxLength={15}
      placeholder={GHANA_CARD_PLACEHOLDER}
      className="tabular"
      value={formatGhanaCard(value)}
      onChange={(e) => onValueChange(formatGhanaCard(e.target.value))}
      {...props}
    />
  );
}
