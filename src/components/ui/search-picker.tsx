"use client";

import { useMemo, useState } from "react";
import { Check, ChevronDown } from "@/components/ui/icons";
import { Modal } from "@/components/ui/dialog";
import { SearchField } from "@/components/ui/search-field";
import { cn } from "@/lib/utils";
import { FluidHoverList } from "@/components/ui/fluid-hover";

export interface PickerItem {
  id: string;
  label: string;
  /** A second line, such as the kind of biller. Searched too. */
  sublabel?: string;
  /** More words that should find it. */
  keywords?: string[];
  /** A value at the far right, such as a bank's sort code. Searched too. */
  trailing?: string;
  /** Its mark (a logo, or a quiet icon), drawn at the size asked for. */
  mark: (size: number) => React.ReactNode;
}

/**
 * Choosing one from a long list: the field shows the choice with its mark, and opens a modal with a search and the
 * whole list. Banks, billers and the like all use it, so a long list is searched, never scrolled through to find a name.
 * The field is the same box as a select (`data-slot="select-trigger"`).
 */
export function SearchPicker({
  items,
  value,
  onChange,
  placeholder,
  title,
  searchPlaceholder,
  emptyText,
  emptyMark,
  invalid,
}: {
  items: readonly PickerItem[];
  /** The id of the chosen item. */
  value?: string;
  onChange: (item: PickerItem) => void;
  /** What the field says before anything is chosen. */
  placeholder: string;
  /** The modal's title. */
  title: string;
  searchPlaceholder: string;
  emptyText: string;
  /** The mark shown in the field before anything is chosen. */
  emptyMark?: React.ReactNode;
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const chosen = items.find((i) => i.id === value);

  const rows = useMemo(() => {
    if (!q) return items;
    return items.filter((i) => [i.label, i.sublabel ?? "", i.trailing ?? "", ...(i.keywords ?? [])].some((v) => v.toLowerCase().includes(q)));
  }, [items, q]);

  function close(next: boolean) {
    if (!next) setQuery("");
    setOpen(next);
  }

  return (
    <>
      <button
        type="button"
        data-slot="select-trigger"
        data-size="default"
        data-invalid={invalid || undefined}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="flex min-h-11 w-full cursor-pointer select-none items-center justify-between gap-2 field-surface rounded-xl border border-transparent bg-field px-3 py-2 text-left text-body text-foreground outline-none transition-[color,background-color,border-color,box-shadow] "
      >
        <span className="flex min-w-0 items-center gap-3">
          {chosen ? chosen.mark(28) : emptyMark}
          <span className={cn("truncate", !chosen && "text-muted-foreground")}>{chosen ? chosen.label : placeholder}</span>
        </span>
        <ChevronDown aria-hidden="true" className="pointer-events-none ml-1 size-4 shrink-0 text-muted-foreground" />
      </button>

      <Modal open={open} onOpenChange={close} title={title} size="md">
        <div className="flex flex-col gap-3">
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder={searchPlaceholder}
            clearLabel="Clear search"
          />
          {rows.length === 0 ? (
            <p className="py-8 text-center text-body text-muted-foreground">{emptyText}</p>
          ) : (
            <FluidHoverList
              as="div"
              role="listbox"
              aria-label={title}
              className="custom-scrollbar scroll-fade -mx-1 flex max-h-[50vh] flex-col gap-0.5 overflow-y-auto overscroll-contain px-1"
            >
              {rows.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={item.id === value}
                  onClick={() => {
                    close(false);
                    onChange(item);
                  }}
                  className="flex w-full cursor-pointer items-center gap-3 rounded-xl p-2 text-left"
                >
                  {item.mark(36)}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-body text-foreground">{item.label}</span>
                    {item.sublabel && <span className="truncate text-caption text-muted-foreground">{item.sublabel}</span>}
                  </span>
                  {item.id === value && <Check size={14} className="shrink-0 text-foreground" aria-hidden="true" />}
                  {item.trailing && <span className="tabular shrink-0 text-body text-muted-foreground">{item.trailing}</span>}
                </button>
              ))}
            </FluidHoverList>
          )}
        </div>
      </Modal>
    </>
  );
}
