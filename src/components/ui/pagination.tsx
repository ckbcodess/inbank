"use client";

import { ChevronLeft, ChevronRight } from "@/components/ui/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface PaginationProps {
  /** 1-indexed current page. */
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  /** Optional noun appended after the total (e.g. "payments", "batches"). */
  itemLabel?: string;
  /** When false, hides the entire bar if everything fits on one page. Defaults to true. */
  showSinglePage?: boolean;
  className?: string;
}

function buildPageList(current: number, totalPages: number): (number | "ellipsis")[] {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages: (number | "ellipsis")[] = [1];
  if (current > 3) pages.push("ellipsis");
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);
  for (let i = start; i <= end; i++) pages.push(i);
  if (current < totalPages - 2) pages.push("ellipsis");
  pages.push(totalPages);
  return pages;
}

/**
 * Shared table/list pagination footer.
 * Shows numbered pages with ellipsis from `sm` up, and compact `Page X of Y` on phones.
 */
export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  itemLabel,
  showSinglePage = false,
  className,
}: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (!showSinglePage && totalPages <= 1) return null;

  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = total === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(safePage * pageSize, total);
  const pages = buildPageList(safePage, totalPages);

  return (
    <nav
      aria-label="Pagination"
      className={cn(
        "flex flex-col items-center justify-between gap-2 pt-1 text-caption text-muted-foreground sm:flex-row",
        className
      )}
    >
      <span className="tabular">
        Showing {start}–{end} of {total}
        {itemLabel ? ` ${itemLabel}` : ""}
      </span>

      {totalPages > 1 && (
        <div className="flex items-center gap-1 sm:gap-2">
          <Button
            variant="ghost"
            size="sm"
            disabled={safePage <= 1}
            onClick={() => onPageChange(Math.max(1, safePage - 1))}
            className="gap-1 px-2 text-caption text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft size={14} aria-hidden="true" />
            <span>Previous</span>
          </Button>

          {/* Compact summary on phones */}
          <span className="tabular px-2 text-caption text-muted-foreground sm:hidden">
            Page {safePage} of {totalPages}
          </span>

          {/* Numbered pages from sm up */}
          <div className="hidden items-center gap-1 sm:flex">
            {pages.map((item, idx) =>
              item === "ellipsis" ? (
                <span
                  key={`ellipsis-${idx}`}
                  aria-hidden="true"
                  className="select-none px-1 text-muted-foreground"
                >
                  …
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  onClick={() => onPageChange(item)}
                  aria-current={item === safePage ? "page" : undefined}
                  aria-label={`Page ${item}`}
                  className={cn(
                    "min-w-7 h-7 cursor-pointer rounded-lg px-2 text-caption font-medium tabular transition-colors duration-hover",
                    item === safePage
                      ? "border border-border/80 bg-muted/80 text-foreground"
                      : "text-muted-foreground hover:bg-muted/30 hover:text-foreground"
                  )}
                >
                  {item}
                </button>
              )
            )}
          </div>

          <Button
            variant="ghost"
            size="sm"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
            className="gap-1 px-2 text-caption text-muted-foreground hover:text-foreground"
          >
            <span>Next</span>
            <ChevronRight size={14} aria-hidden="true" />
          </Button>
        </div>
      )}
    </nav>
  );
}
