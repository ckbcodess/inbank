"use client";

/**
 * The Tasks page's date filter (designer, 2026-12-09): a plain dropdown of All Dates, Today and Last 3 Days (today and
 * the two days before). It narrows the four status cards and the list together. It is stateless: the range lives in
 * the address (`from`, `to`), so the home's tiles can open Tasks already set to their day; a single day from there
 * shows as that date.
 */

import { format, parseISO, subDays } from "date-fns";
import { Calendar } from "@/components/ui/icons";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";

export interface DaySpan {
  from: string;
  to: string;
}

const iso = (d: Date) => format(d, "yyyy-MM-dd");

export const DATE_OPTIONS = [
  { value: "all", label: "All Dates" },
  { value: "today", label: "Today" },
  { value: "3days", label: "Last 3 Days" },
] as const;

export function spanForDateOption(value: string, end: string): DaySpan | null {
  if (value === "today") return { from: end, to: end };
  if (value === "3days") return { from: iso(subDays(parseISO(end), 2)), to: end };
  return null;
}

/** Which option the span is, or a label for a day or range that came in through the address. */
export function currentDateOption(span: DaySpan | null, end: string): { value: string; label: string } {
  if (!span) return { value: "all", label: "All Dates" };
  for (const o of DATE_OPTIONS) {
    const s = spanForDateOption(o.value, end);
    if (s && s.from === span.from && s.to === span.to) return { value: o.value, label: o.label };
  }
  const from = format(parseISO(span.from), "d MMM");
  const label = span.from === span.to ? `${from} ${format(parseISO(span.from), "yyyy")}` : `${from} – ${format(parseISO(span.to), "d MMM yyyy")}`;
  return { value: "custom", label };
}

export function DateFilter({
  value,
  onChange,
  end,
}: {
  value: DaySpan | null;
  onChange: (span: DaySpan | null) => void;
  /** The newest day there is, standing in for today. */
  end: string;
}) {
  const now = currentDateOption(value, end);
  return (
    <Select value={now.value} onValueChange={(v) => v && v !== "custom" && onChange(spanForDateOption(v, end))}>
      <SelectTrigger size="md" aria-label="Filter by date" className="w-auto">
        <span className="flex items-center gap-2">
          <Calendar size={15} aria-hidden="true" className="text-muted-foreground" />
          <span className="tabular">{now.label}</span>
        </span>
      </SelectTrigger>
      <SelectContent align="start">
        {DATE_OPTIONS.map((o) => (
          <SelectItem key={o.value} value={o.value} label={o.label}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
