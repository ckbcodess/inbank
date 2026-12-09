/**
 * The payments a batch goes without: who, why and how much. Shown on the batch's review and on the batch itself, so
 * nobody takes the batch to have paid everyone in the file.
 */

import { formatMoney } from "@/lib/mock-data";
import type { LeftOutLine } from "@/lib/corporate/bulk";

export default function LeftOutList({ lines }: { lines: LeftOutLine[] }) {
  return (
    <ul className="custom-scrollbar scroll-fade flex max-h-[240px] flex-col gap-0.5 overflow-y-auto overscroll-contain">
      {lines.map((l) => (
        <li key={l.row} className="flex items-start justify-between gap-3 py-2">
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-body text-foreground">{l.name || "No name"}</span>
            <span className="text-caption text-muted-foreground">{l.problem}</span>
          </span>
          <span className="tabular shrink-0 text-body text-muted-foreground">{formatMoney(l.amount, "GHS", true)}</span>
        </li>
      ))}
    </ul>
  );
}
