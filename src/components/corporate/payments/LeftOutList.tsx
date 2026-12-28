/**
 * The payments a batch goes without: who, why and how much. Rendered as a scalable TableCard so
 * even large batches with many skipped rows stay clean and scannable.
 */

import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { GLASS_TILE_CLASS } from "@/components/ui/list-card";
import { cn } from "@/lib/utils";
import { railLabel, type LeftOutLine } from "@/lib/corporate/bulk";

export default function LeftOutList({ lines }: { lines: LeftOutLine[] }) {
  return (
    <div className="@container w-full min-w-0">
      <div className="flex flex-col gap-3 @min-[640px]:hidden">
        {lines.map((l) => (
          <div
            key={l.row}
            className={cn(
              GLASS_TILE_CLASS,
              "flex min-w-0 flex-col gap-3 rounded-2xl p-4 shadow-[var(--shadow-card)]"
            )}
          >
            <div className="flex min-w-0 items-start justify-between gap-3">
              <span className="min-w-0 flex-1 truncate text-body font-medium text-foreground">
                {l.name || "No name"}
              </span>
              <span className="shrink-0 tabular text-body font-medium text-foreground">
                GHS {l.amount.toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 tabular text-caption text-muted-foreground">
              <span>#{l.row}</span>
              <span aria-hidden="true">·</span>
              <span>{railLabel(l.rail)}</span>
              {l.account && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{l.account}</span>
                </>
              )}
            </div>
            <p className="text-caption leading-snug text-destructive-text">{l.problem}</p>
          </div>
        ))}
      </div>

      <div className="hidden @min-[640px]:block">
        <TableCard>
          <Table className="min-w-[640px]">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-10 text-center">#</TableHead>
                <TableHead>Recipient</TableHead>
                <TableHead>Account</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="text-right">Amount (GHS)</TableHead>
                <TableHead>Reason</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lines.map((l) => (
                <TableRow key={l.row}>
                  <TableCell className="tabular text-center text-caption text-muted-foreground">{l.row}</TableCell>
                  <TableCell className="max-w-[160px] truncate">{l.name || "No name"}</TableCell>
                  <TableCell className="tabular whitespace-nowrap text-muted-foreground">{l.account || "—"}</TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{railLabel(l.rail)}</TableCell>
                  <TableCell className="tabular text-right">
                    {l.amount.toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </TableCell>
                  <TableCell className="max-w-[260px] text-caption text-destructive-text">{l.problem}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableCard>
      </div>
    </div>
  );
}
