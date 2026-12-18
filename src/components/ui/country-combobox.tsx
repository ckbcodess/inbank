"use client";

/**
 * A country field you can type into. It filters the list as you type; choosing a country (click, or Enter on the
 * highlighted one) commits its code. Leaving the field with half-typed text puts back the last country chosen, so the
 * value is always a real country. Built on the standard Input, so it looks and sizes like every other field.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { Check } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { FluidHighlight } from "@/components/ui/fluid-hover";

export interface CountryOption {
  code: string;
  name: string;
}

export function CountryCombobox({
  id,
  value,
  onChange,
  options,
  placeholder = "Type a country",
}: {
  id: string;
  /** An ISO code from `options`. */
  value: string;
  onChange: (code: string) => void;
  options: readonly CountryOption[];
  placeholder?: string;
}) {
  const selectedName = options.find((c) => c.code === value)?.name ?? "";
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(selectedName);
  const [highlighted, setHighlighted] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  // Show the chosen country again whenever it changes from outside, or the field is left.
  useEffect(() => {
    setQuery(selectedName);
  }, [selectedName]);

  // Leaving the field puts back the chosen country.
  useEffect(() => {
    function onPointerDown(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery(selectedName);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [selectedName]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || q === selectedName.toLowerCase()) return options;
    return options.filter((c) => c.name.toLowerCase().includes(q));
  }, [query, options, selectedName]);

  function choose(code: string) {
    onChange(code);
    setOpen(false);
    setHighlighted(0);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setHighlighted((i) => (matches.length ? (i + 1) % matches.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlighted((i) => (matches.length ? (i - 1 + matches.length) % matches.length : 0));
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      const pick = matches[highlighted] ?? matches[0];
      if (pick) choose(pick.code);
    } else if (e.key === "Escape") {
      setOpen(false);
      setQuery(selectedName);
    }
  }

  return (
    <div ref={containerRef} className="relative w-full">
      <Input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-listbox`}
        aria-autocomplete="list"
        autoComplete="off"
        placeholder={placeholder}
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setHighlighted(0);
        }}
        onKeyDown={onKeyDown}
      />
      {open && (
        <ul
          id={`${id}-listbox`}
          role="listbox"
          aria-label="Countries"
          className="scroll-fade absolute left-0 right-0 top-[calc(100%+6px)] isolate z-50 max-h-64 overflow-y-auto rounded-2xl border border-border bg-modal p-2 shadow-lg"
        >
          <FluidHighlight className="rounded-xl" />
          {matches.length === 0 ? (
            <li className="px-2 py-2 text-body text-muted-foreground">No country matches that.</li>
          ) : (
            matches.map((c, i) => (
              <li key={c.code} role="option" aria-selected={c.code === value}>
                <button
                  type="button"
                  // Chosen on press, before the field loses focus and puts the old name back.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(c.code)}
                  onMouseEnter={() => setHighlighted(i)}
                  data-highlighted={i === highlighted ? "" : undefined}
                  className="flex w-full cursor-pointer items-center justify-between rounded-xl px-2 py-2 text-left text-body text-foreground"
                >
                  {c.name}
                  {c.code === value && <Check size={15} className="ml-2 shrink-0 text-foreground" aria-hidden="true" />}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
