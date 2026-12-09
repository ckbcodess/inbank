"use client";

/**
 * Cells of the bulk sheet, changed where they are, as in a spreadsheet: a cell reads as text until it is pressed, then
 * it is that one control. Only that value changes; nothing else on the line is cleared. A cell at fault says why, and
 * the reason opens it too. Escape puts a typed value back. Enter and Escape leave the cursor on the cell, so the next
 * Tab carries on from there.
 */

import { useRef, useState, type Ref } from "react";
import { cleanAmount } from "@/components/payments/MemberAmountInput";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TableCell } from "@/components/ui/table";
import type { LineIssue } from "@/lib/corporate/bulk";
import { cn } from "@/lib/utils";

interface CellProps {
  value: string;
  /** What the cell is, for assistive tech: "Bank for Ama Darko". */
  label: string;
  issues: LineIssue[];
  onChange: (value: string) => void;
  className?: string;
}

function Reasons({ issues, onPress, end }: { issues: LineIssue[]; onPress: () => void; end?: boolean }) {
  return issues.map((i) => (
    <button
      key={i.short}
      type="button"
      onClick={onPress}
      title={i.message}
      className={cn("block cursor-pointer text-caption font-medium text-destructive-text underline underline-offset-4", end ? "ml-auto" : "text-left")}
    >
      {i.short}
    </button>
  ));
}

function Shown({ text, label, onPress, buttonRef, className }: { text: string; label: string; onPress: () => void; buttonRef?: Ref<HTMLButtonElement>; className?: string }) {
  return (
    <button
      ref={buttonRef}
      type="button"
      title={text}
      onClick={onPress}
      aria-label={`${label}: ${text || "empty"}. Change`}
      // The soft fill on hover is what says a cell can be changed.
      className={cn("-mx-1 box-content block min-h-6 w-full cursor-text truncate rounded-sm px-1 text-left text-foreground hover:bg-muted", className)}
    >
      {text || <span className="text-muted-foreground">—</span>}
    </button>
  );
}

export function TextCell({ value, label, issues, onChange, className, inputMode }: CellProps & { inputMode?: "text" | "numeric" }) {
  const [editing, setEditing] = useState(false);
  const before = useRef(value);
  const button = useRef<HTMLButtonElement>(null);
  const start = () => {
    before.current = value;
    setEditing(true);
  };
  return (
    <TableCell className={cn(issues.length > 0 && "bg-destructive/15", className)}>
      {editing ? (
        <Input
          autoFocus
          aria-label={label}
          aria-invalid={issues.length > 0 || undefined}
          inputMode={inputMode}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => setEditing(false)}
          onKeyDown={(e) => {
            if (e.key === "Escape") onChange(before.current);
            if (e.key === "Enter" || e.key === "Escape") {
              setEditing(false);
              requestAnimationFrame(() => button.current?.focus());
            }
          }}
          className={cn("h-(--control-md) px-2", inputMode === "numeric" && "tabular")}
        />
      ) : (
        <span className={cn(inputMode === "numeric" && "tabular")}>
          <Shown text={value} label={label} onPress={start} buttonRef={button} />
        </span>
      )}
      <Reasons issues={issues} onPress={start} />
    </TableCell>
  );
}

export function ChoiceCell({ value, label, issues, onChange, className, options }: CellProps & { options: { value: string; label: string }[] }) {
  const [editing, setEditing] = useState(false);
  const text = options.find((o) => o.value === value)?.label ?? value;
  return (
    <TableCell className={cn(issues.length > 0 && "bg-destructive/15", className)}>
      {editing ? (
        <Select
          defaultOpen
          value={value}
          onValueChange={(next) => {
            if (typeof next === "string") onChange(next);
          }}
          onOpenChange={(open) => !open && setEditing(false)}
        >
          <SelectTrigger size="md" aria-label={label} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <Shown text={text} label={label} onPress={() => setEditing(true)} />
      )}
      <Reasons issues={issues} onPress={() => setEditing(true)} />
    </TableCell>
  );
}

/** The amount, right-aligned and read in the money format. Plain digits while it is being typed. */
export function AmountCell({ amount, label, issues, onChange, className }: Omit<CellProps, "value" | "onChange"> & { amount: number; onChange: (amount: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const before = useRef(amount);
  const button = useRef<HTMLButtonElement>(null);
  const start = () => {
    before.current = amount;
    setTyped(amount ? String(amount) : "");
  };
  const shown = amount ? amount.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "";
  return (
    <TableCell className={cn("tabular text-right", issues.length > 0 && "bg-destructive/15", className)}>
      {typed === null ? (
        <Shown text={shown} label={label} onPress={start} buttonRef={button} className="text-right" />
      ) : (
        <Input
          autoFocus
          aria-label={label}
          aria-invalid={issues.length > 0 || undefined}
          inputMode="decimal"
          value={typed}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            const next = cleanAmount(e.target.value);
            if (next === null) return;
            setTyped(next);
            onChange(Number(next) || 0);
          }}
          onBlur={() => setTyped(null)}
          onKeyDown={(e) => {
            if (e.key === "Escape") onChange(before.current);
            if (e.key === "Enter" || e.key === "Escape") {
              setTyped(null);
              requestAnimationFrame(() => button.current?.focus());
            }
          }}
          className="tabular h-(--control-md) px-2 text-right"
        />
      )}
      <Reasons issues={issues} onPress={start} end />
    </TableCell>
  );
}
