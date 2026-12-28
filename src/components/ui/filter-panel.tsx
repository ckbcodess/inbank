"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowRightLeft,
  ArrowUpDown,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  CircleDashed,
  Filter,
  Landmark,
  MapPin,
  Radio,
  SlidersHorizontal,
  Tag,
  User,
  X,
} from "@/components/ui/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { SmoothCollapse } from "@/components/ui/smooth-height";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { DURATION, EASE, SPRING } from "@/lib/motion";

export interface FilterOption {
  value: string;
  label: string;
}

interface FilterGroupBase {
  id: string;
  label: string;
  options: FilterOption[];
  /** Short explanation shown under the label, for terms that need one. */
  hint?: string;
  /** Label for the unconstrained option. Defaults to "All". */
  anyLabel?: string;
  /** Optional icon for category menus (defaults to an intelligent match based on id/label). */
  icon?: React.ElementType;
  /** Pin this filter inline beside Search on desktop (at most 3 pinned per toolbar). Always in the sheet on mobile. */
  pinned?: boolean;
}

/** One choice, or "Any". `value` equals `anyValue` when the filter is off. */
export interface SingleFilterGroup extends FilterGroupBase {
  kind: "single";
  value: string;
  onChange: (value: string) => void;
  /** The value that means "not filtering". Defaults to "all". */
  anyValue?: string;
  /** Extra controls under the row, such as the custom date inputs. */
  extra?: ReactNode;
  /** Draft-aware version of `extra` so staged sheets (mobile) reveal inputs as soon as an option is picked. */
  renderExtra?: (value: string) => ReactNode;
  /** Overrides the label on the applied chip (a custom date range, say). */
  chipLabel?: (value: string) => string;
}

/** Any number of choices. An empty array means "Any". */
export interface MultiFilterGroup extends FilterGroupBase {
  kind: "multi";
  value: string[];
  onChange: (value: string[]) => void;
}

export type FilterGroup = SingleFilterGroup | MultiFilterGroup;

function isActive(g: FilterGroup): boolean {
  return g.kind === "single" ? g.value !== (g.anyValue ?? "all") : g.value.length > 0;
}

export function countActiveFilters(groups: FilterGroup[]): number {
  return groups.filter(isActive).length;
}

function labelOf(g: FilterGroup, value: string): string {
  return g.options.find((o) => o.value === value)?.label ?? value;
}

function toggle(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

function getGroupIcon(group: FilterGroup): React.ElementType {
  if (group.icon) return group.icon;
  const key = `${group.id} ${group.label}`.toLowerCase();
  if (key.includes("status")) return CircleDashed;
  if (key.includes("date") || key.includes("time") || key.includes("period")) return Calendar;
  if (key.includes("account")) return Landmark;
  if (key.includes("method") || key.includes("rail") || key.includes("payment")) return ArrowRightLeft;
  if (key.includes("category") || key.includes("cat")) return Tag;
  if (key.includes("assignee") || key.includes("creator") || key.includes("user") || key.includes("person")) return User;
  if (key.includes("type") || key.includes("kind")) return SlidersHorizontal;
  if (key.includes("city") || key.includes("location") || key.includes("branch")) return MapPin;
  if (key.includes("channel")) return Radio;
  if (key.includes("direction")) return ArrowUpDown;
  return Filter;
}

function getGroupSummary(group: FilterGroup): string | null {
  if (!isActive(group)) return null;
  if (group.kind === "single") {
    if (group.chipLabel) return group.chipLabel(group.value);
    const opt = group.options.find((o) => o.value === group.value);
    return opt?.label ?? group.value;
  }
  if (group.value.length === 1) {
    const opt = group.options.find((o) => o.value === group.value[0]);
    return opt?.label ?? group.value[0];
  }
  return `${group.value.length}`;
}

interface FilterPanelProps {
  groups: FilterGroup[];
  /** Turns every group in the panel back to "Any". The search text keeps its own clear button. */
  onClear: () => void;
  /** Sizes the button to sit beside the page's search field. */
  className?: string;
  align?: "start" | "center" | "end";
}

type DraftMap = Record<string, string | string[]>;

function seedDrafts(groups: FilterGroup[]): DraftMap {
  const map: DraftMap = {};
  for (const g of groups) {
    map[g.id] = g.kind === "single" ? g.value : [...g.value];
  }
  return map;
}

function isDraftActive(g: FilterGroup, draft: string | string[] | undefined): boolean {
  if (g.kind === "single") {
    const val = typeof draft === "string" ? draft : g.value;
    return val !== (g.anyValue ?? "all");
  }
  const list = Array.isArray(draft) ? draft : g.value;
  return list.length > 0;
}

function countDraftActive(groups: FilterGroup[], drafts: DraftMap): number {
  return groups.filter((g) => isDraftActive(g, drafts[g.id])).length;
}

function getDraftSummary(group: FilterGroup, draft: string | string[] | undefined): string {
  if (!isDraftActive(group, draft)) return group.anyLabel ?? "All";
  if (group.kind === "single") {
    const val = typeof draft === "string" ? draft : group.value;
    if (group.chipLabel && val !== group.value) {
      const opt = group.options.find((o) => o.value === val);
      return opt?.label ?? val;
    }
    if (group.chipLabel) return group.chipLabel(val);
    return group.options.find((o) => o.value === val)?.label ?? val;
  }
  const list = Array.isArray(draft) ? draft : group.value;
  if (list.length === 1) {
    return group.options.find((o) => o.value === list[0])?.label ?? list[0];
  }
  return `${list.length} selected`;
}

function MobileFilterSheet({
  groups,
  active,
  triggerClass,
}: {
  groups: FilterGroup[];
  active: number;
  triggerClass: string;
}) {
  const [open, setOpen] = useState(false);
  const [drafts, setDrafts] = useState<DraftMap>(() => seedDrafts(groups));
  const [expandedGroupId, setExpandedGroupId] = useState<string | null>(null);
  const multipleGroups = groups.length > 1;

  const handleOpenChange = (next: boolean) => {
    if (next) {
      setDrafts(seedDrafts(groups));
      setExpandedGroupId(null);
    }
    setOpen(next);
  };

  const draftActive = countDraftActive(groups, drafts);

  const handleClear = () => {
    const cleared: DraftMap = {};
    for (const g of groups) {
      cleared[g.id] = g.kind === "single" ? (g.anyValue ?? "all") : [];
    }
    setDrafts(cleared);
  };

  const handleApply = () => {
    for (const g of groups) {
      const next = drafts[g.id];
      if (g.kind === "single") {
        const val = typeof next === "string" ? next : g.value;
        if (val !== g.value) g.onChange(val);
      } else {
        const list = Array.isArray(next) ? next : g.value;
        const same = list.length === g.value.length && list.every((v) => g.value.includes(v));
        if (!same) g.onChange(list);
      }
    }
    setOpen(false);
  };

  const renderGroupOptions = (group: FilterGroup, autoApplySingle = false) => {
    const anyValue = group.kind === "single" ? (group.anyValue ?? "all") : "";
    const anyLabel = group.anyLabel ?? "All";
    const draftVal = drafts[group.id];
    const anyOn = !isDraftActive(group, draftVal);
    const dedupedOptions =
      group.kind === "single" ? group.options.filter((o) => o.value !== anyValue) : group.options;

    const selectOption = (value: string) => {
      if (autoApplySingle && group.kind === "single") {
        if (value !== group.value) group.onChange(value);
        setOpen(false);
        return;
      }
      setDrafts((prev) => {
        if (group.kind === "single") return { ...prev, [group.id]: value };
        const current = Array.isArray(prev[group.id]) ? (prev[group.id] as string[]) : [];
        return { ...prev, [group.id]: toggle(current, value) };
      });
    };

    const resetGroup = () => {
      if (autoApplySingle && group.kind === "single") {
        if (anyValue !== group.value) group.onChange(anyValue);
        setOpen(false);
        return;
      }
      setDrafts((prev) => ({
        ...prev,
        [group.id]: group.kind === "single" ? anyValue : [],
      }));
    };

    const picked = (value: string) =>
      group.kind === "single"
        ? (typeof draftVal === "string" ? draftVal : group.value) === value
        : (Array.isArray(draftVal) ? draftVal : group.value).includes(value);

    const hasSelectedCustom =
      group.kind === "single" &&
      typeof draftVal === "string" &&
      draftVal !== anyValue &&
      !group.options.some((o) => o.value === draftVal);

    return (
      <div className="flex flex-col">
        {group.hint && (
          <p className="px-4 pt-2 pb-1 text-caption text-muted-foreground">{group.hint}</p>
        )}
        <button
          type="button"
          onClick={resetGroup}
          aria-pressed={anyOn}
          className={cn(
            "flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 px-4 py-2 text-left text-body transition-colors duration-hover hover:bg-muted/50",
            anyOn && "font-medium"
          )}
        >
          <span className="truncate">{anyLabel}</span>
          {anyOn && <Check size={16} className="shrink-0 text-foreground" aria-hidden="true" />}
        </button>

        {dedupedOptions.map((o) => {
          const isSelected = picked(o.value);
          return (
            <button
              key={o.value}
              type="button"
              onClick={() => selectOption(o.value)}
              aria-pressed={isSelected}
              className={cn(
                "flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 px-4 py-2 text-left text-body transition-colors duration-hover hover:bg-muted/50",
                isSelected && "font-medium"
              )}
            >
              <span className="truncate tabular">{o.label}</span>
              {isSelected && <Check size={16} className="shrink-0 text-foreground" aria-hidden="true" />}
            </button>
          );
        })}

        {hasSelectedCustom && group.kind === "single" && (
          <button
            type="button"
            aria-pressed
            className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-2 text-left text-body font-medium"
          >
            <span className="truncate tabular">
              {group.chipLabel ? group.chipLabel(draftVal as string) : (draftVal as string)}
            </span>
            <Check size={16} className="shrink-0 text-foreground" aria-hidden="true" />
          </button>
        )}

        {group.kind === "single" &&
          (() => {
            const current = typeof draftVal === "string" ? draftVal : group.value;
            const node = group.renderExtra ? group.renderExtra(current) : group.extra;
            return node ? <div className="p-3">{node}</div> : null;
          })()}
      </div>
    );
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <Button
        type="button"
        variant="outline"
        onClick={() => handleOpenChange(true)}
        aria-label={active > 0 ? `Filters (${active} active)` : "Filters"}
        className={cn(triggerClass, "sm:hidden")}
      >
        <SlidersHorizontal size={15} className="text-muted-foreground" aria-hidden="true" />
        <span>Filters</span>
        {active > 0 && (
          <span className="flex size-4 items-center justify-center rounded-full bg-foreground text-caption leading-none text-background tabular">
            {active}
          </span>
        )}
      </Button>

      <SheetContent
        side="bottom"
        showCloseButton
        className="pb-[env(safe-area-inset-bottom)]"
      >
        <SheetHeader>
          <SheetTitle>{!multipleGroups && groups[0] ? groups[0].label : "Filters"}</SheetTitle>
        </SheetHeader>

        <SheetBody className="py-2">
          {!multipleGroups && groups[0] ? (
            <div className="overflow-hidden rounded-2xl border border-border/70 bg-tile divide-y divide-border/50">
              {renderGroupOptions(groups[0], true)}
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-border/70 bg-tile divide-y divide-border/50">
              {groups.map((group) => {
                const Icon = getGroupIcon(group);
                const draftActiveGroup = isDraftActive(group, drafts[group.id]);
                const summary = getDraftSummary(group, drafts[group.id]);
                const expanded = expandedGroupId === group.id;

                return (
                  <div key={group.id} className="flex flex-col">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      onClick={() => setExpandedGroupId(expanded ? null : group.id)}
                      className="flex min-h-12 w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors duration-hover hover:bg-muted/50"
                    >
                      <Icon size={16} strokeWidth={1.8} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="text-body font-medium text-foreground">{group.label}</span>
                      <span
                        className={cn(
                          "ml-auto truncate max-w-[140px] text-body tabular",
                          draftActiveGroup ? "text-foreground" : "text-muted-foreground"
                        )}
                      >
                        {summary}
                      </span>
                      <ChevronRight
                        size={16}
                        className={cn(
                          "shrink-0 text-muted-foreground transition-transform duration-reveal ease-settle",
                          expanded && "rotate-90"
                        )}
                        aria-hidden="true"
                      />
                    </button>

                    <SmoothCollapse open={expanded} duration={DURATION.reveal}>
                      <div className="border-t border-border/40 bg-muted/20 divide-y divide-border/40">
                        {renderGroupOptions(group)}
                      </div>
                    </SmoothCollapse>
                  </div>
                );
              })}
            </div>
          )}
        </SheetBody>

        {multipleGroups && (
          <SheetFooter>
            <Button type="button" size="xl" className="w-full" onClick={handleApply}>
              Apply
            </Button>
            {draftActive > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="md"
                className="w-full text-muted-foreground hover:text-foreground"
                onClick={handleClear}
              >
                Clear all filters
              </Button>
            )}
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}

function InlineFilterTrigger({
  group,
  triggerClass,
  align,
}: {
  group: FilterGroup;
  triggerClass: string;
  align: "start" | "center" | "end";
}) {
  const Icon = getGroupIcon(group);
  const active = isActive(group);
  const summary = getGroupSummary(group);
  const anyValue = group.kind === "single" ? (group.anyValue ?? "all") : "";
  const anyLabel = group.anyLabel ?? "All";
  const dedupedOptions =
    group.kind === "single" ? group.options.filter((o) => o.value !== anyValue) : group.options;

  const select = (value: string) => {
    if (group.kind === "single") group.onChange(value);
    else group.onChange(toggle(group.value, value));
  };
  const clear = () => {
    if (group.kind === "single") group.onChange(anyValue);
    else group.onChange([]);
  };
  const picked = (value: string) =>
    group.kind === "single" ? group.value === value : group.value.includes(value);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            aria-label={group.label}
            className={cn(triggerClass, "whitespace-nowrap")}
          />
        }
      >
        <Icon size={15} className={active ? "text-foreground" : "text-muted-foreground"} aria-hidden="true" />
        <span className={cn("tabular", active ? "text-foreground" : "text-foreground")}>
          {summary ?? anyLabel}
        </span>
        <ChevronDown size={14} className="text-muted-foreground" aria-hidden="true" />
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align={align}
        sideOffset={6}
        className="w-56 max-w-[calc(100vw-2rem)] max-h-[min(26rem,75vh)] overflow-y-auto rounded-xl p-1"
      >
        <DropdownMenuItem
          onClick={clear}
          closeOnClick={group.kind === "single"}
          className="justify-between px-2 py-2 text-body cursor-pointer"
        >
          <span className="truncate">{anyLabel}</span>
          {!active && <Check size={14} className="shrink-0 text-foreground" aria-hidden="true" />}
        </DropdownMenuItem>

        <div className="my-1 border-t border-border/40" role="separator" />

        {dedupedOptions.map((o) => {
          const isSelected = picked(o.value);
          return (
            <DropdownMenuItem
              key={o.value}
              onClick={() => select(o.value)}
              closeOnClick={group.kind === "single"}
              className="justify-between px-2 py-2 text-body cursor-pointer"
            >
              <span className="truncate tabular">{o.label}</span>
              {isSelected && <Check size={14} className="shrink-0 text-foreground" aria-hidden="true" />}
            </DropdownMenuItem>
          );
        })}

        {group.kind === "single" &&
          (() => {
            const node = group.renderExtra ? group.renderExtra(group.value) : group.extra;
            return node ? (
              <div
                className="mt-2 border-t border-border/40 p-2"
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
              >
                {node}
              </div>
            ) : null;
          })()}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const MAX_PINNED_DESKTOP = 3;

/**
 * FilterPanel — the list-filter control.
 *
 * Below `sm`, always opens a bottom sheet with draft selections and an Apply button containing all groups.
 * From `sm` up:
 * - Up to 3 groups marked `pinned` render inline beside Search; remaining groups sit inside the Filters button
 *   (whose badge counts only active unpinned filters).
 * - When no group sets `pinned`, 3 or fewer groups render inline and more than 3 collapse into Filters.
 */
export function FilterPanel({ groups, onClear, className, align = "end" }: FilterPanelProps) {
  const active = countActiveFilters(groups);
  const hasPinned = groups.some((g) => g.pinned);
  const pinnedGroups = hasPinned
    ? groups.filter((g) => g.pinned).slice(0, MAX_PINNED_DESKTOP)
    : groups.length <= MAX_PINNED_DESKTOP
      ? groups
      : [];
  const pinnedIds = new Set(pinnedGroups.map((g) => g.id));
  const overflowGroups = groups.filter((g) => !pinnedIds.has(g.id));
  const overflowActive = countActiveFilters(overflowGroups);
  const multipleGroups = overflowGroups.length > 1;
  const triggerClass = cn(
    "h-(--control-md) shrink-0 gap-2 rounded-xl border-transparent px-3 text-body text-foreground shadow-none transition-transform duration-hover field-surface bg-field dark:bg-field aria-expanded:[--field-border:var(--field-border-hover)]",
    className
  );

  const clearOverflow = () => {
    if (!hasPinned) {
      onClear();
      return;
    }
    for (const g of overflowGroups) {
      if (g.kind === "single") g.onChange(g.anyValue ?? "all");
      else g.onChange([]);
    }
  };

  return (
    <>
      <MobileFilterSheet groups={groups} active={active} triggerClass={triggerClass} />

      <div className="hidden shrink-0 items-center gap-2 sm:flex">
        {pinnedGroups.map((group) => (
          <InlineFilterTrigger
            key={group.id}
            group={group}
            triggerClass={triggerClass}
            align={align}
          />
        ))}

        {overflowGroups.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="outline"
                  className={triggerClass}
                />
              }
            >
              <SlidersHorizontal size={15} className="text-muted-foreground" aria-hidden="true" />
              <span>Filters</span>
              {overflowActive > 0 && (
                <span className="flex size-3.5 items-center justify-center rounded-full bg-foreground text-caption leading-none text-background tabular">
                  {overflowActive}
                </span>
              )}
            </DropdownMenuTrigger>

      <DropdownMenuContent
        align={align}
        sideOffset={6}
        className={cn(
          "max-w-[calc(100vw-2rem)] rounded-xl p-1",
          multipleGroups ? "w-49 sm:w-52" : "w-56 sm:w-63"
        )}
      >
        {multipleGroups ? (
          /* Multi-group: Linear-style collapsed categories with submenus */
          <div className="flex flex-col">
            {overflowGroups.map((group) => {
              const Icon = getGroupIcon(group);
              const summary = getGroupSummary(group);
              const anyOn = !isActive(group);
              const anyValue = group.kind === "single" ? (group.anyValue ?? "all") : "";
              const anyLabel = group.anyLabel ?? "All";

              const select = (value: string) => {
                if (group.kind === "single") group.onChange(value);
                else group.onChange(toggle(group.value, value));
              };
              const clear = () => {
                if (group.kind === "single") group.onChange(anyValue);
                else group.onChange([]);
              };
              const picked = (value: string) =>
                group.kind === "single" ? group.value === value : group.value.includes(value);

              return (
                <DropdownMenuSub key={group.id}>
                  <DropdownMenuSubTrigger
                    chevron={
                      <span className="ml-auto text-caption text-muted-foreground/45 group-data-popup-open:text-foreground select-none" aria-hidden="true">
                        ▸
                      </span>
                    }
                    className="group gap-2 px-2 py-2 text-body cursor-pointer"
                  >
                    <Icon size={14} strokeWidth={1.8} className="shrink-0 text-muted-foreground/80" />
                    <span className="truncate text-foreground font-medium">{group.label}</span>
                    {summary && (
                      <span className="ml-auto mr-1 max-w-[80px] truncate text-caption text-muted-foreground tabular">
                        {summary}
                      </span>
                    )}
                  </DropdownMenuSubTrigger>

                  <DropdownMenuSubContent
                    side="right"
                    sideOffset={4}
                    align="start"
                    className="w-52 sm:w-59 max-w-[calc(100vw-2rem)] max-h-[min(26rem,75vh)] overflow-y-auto p-1"
                  >
                    {/* "All" reset option */}
                    <DropdownMenuItem
                      onClick={clear}
                      closeOnClick={false}
                      className="justify-between px-2 py-2 text-body cursor-pointer"
                    >
                      <span className="truncate">{anyLabel}</span>
                      {anyOn && (
                        <Check size={14} className="shrink-0 text-foreground" aria-hidden="true" />
                      )}
                    </DropdownMenuItem>

                    <div className="my-1 border-t border-border/40" role="separator" />

                    {/* Group options */}
                    {(group.kind === "single" ? group.options.filter((o) => o.value !== anyValue) : group.options).map((o) => {
                      const isSelected = picked(o.value);
                      return (
                        <DropdownMenuItem
                          key={o.value}
                          onClick={() => select(o.value)}
                          closeOnClick={false}
                          className="justify-between px-2 py-2 text-body cursor-pointer"
                        >
                          <span className="truncate">{o.label}</span>
                          {isSelected && (
                            <Check size={14} className="shrink-0 text-foreground" aria-hidden="true" />
                          )}
                        </DropdownMenuItem>
                      );
                    })}

                    {/* Extra controls (e.g. custom date range inputs) */}
                    {group.kind === "single" &&
                      (() => {
                        const node = group.renderExtra ? group.renderExtra(group.value) : group.extra;
                        return node ? (
                          <div
                            className="mt-2 border-t border-border/40 p-2"
                            onClick={(e) => e.stopPropagation()}
                            onKeyDown={(e) => e.stopPropagation()}
                          >
                            {node}
                          </div>
                        ) : null;
                      })()}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              );
            })}

            {overflowActive > 0 && (
              <>
                <div className="my-1 border-t border-border/50" role="separator" />
                <DropdownMenuItem
                  onClick={clearOverflow}
                  className="gap-2 px-2 py-2 text-caption text-muted-foreground hover:text-foreground justify-center cursor-pointer"
                >
                  <X size={13} aria-hidden="true" />
                  Clear all filters
                </DropdownMenuItem>
              </>
            )}
          </div>
        ) : (
          /* Single group: direct options list */
          <div className="flex flex-col">
            {overflowGroups[0] && (() => {
              const group = overflowGroups[0];
              const anyOn = !isActive(group);
              const anyValue = group.kind === "single" ? (group.anyValue ?? "all") : "";
              const anyLabel = group.anyLabel ?? "All";

              const select = (value: string) => {
                if (group.kind === "single") group.onChange(value);
                else group.onChange(toggle(group.value, value));
              };
              const clear = () => {
                if (group.kind === "single") group.onChange(anyValue);
                else group.onChange([]);
              };
              const picked = (value: string) =>
                group.kind === "single" ? group.value === value : group.value.includes(value);

              return (
                <div className="flex flex-col">
                  {/* "All" reset option */}
                  <DropdownMenuItem
                    onClick={clear}
                    closeOnClick={false}
                    className="justify-between px-2 py-2 text-body cursor-pointer"
                  >
                    <span className="truncate">{anyLabel}</span>
                    {anyOn && (
                      <Check size={14} className="shrink-0 text-foreground" aria-hidden="true" />
                    )}
                  </DropdownMenuItem>

                  <div className="my-1 border-t border-border/40" role="separator" />

                  {/* Options */}
                  {(group.kind === "single" ? group.options.filter((o) => o.value !== anyValue) : group.options).map((o) => {
                    const isSelected = picked(o.value);
                    return (
                      <DropdownMenuItem
                        key={o.value}
                        onClick={() => select(o.value)}
                        closeOnClick={false}
                        className="justify-between px-2 py-2 text-body cursor-pointer"
                      >
                        <span className="truncate">{o.label}</span>
                        {isSelected && (
                          <Check size={14} className="shrink-0 text-foreground" aria-hidden="true" />
                        )}
                      </DropdownMenuItem>
                    );
                  })}

                  {group.kind === "single" &&
                    (() => {
                      const node = group.renderExtra ? group.renderExtra(group.value) : group.extra;
                      return node ? (
                        <div
                          className="mt-2 border-t border-border/40 p-2"
                          onClick={(e) => e.stopPropagation()}
                          onKeyDown={(e) => e.stopPropagation()}
                        >
                          {node}
                        </div>
                      ) : null;
                    })()}

                  {overflowActive > 0 && (
                    <>
                      <div className="my-1 border-t border-border/50" role="separator" />
                      <DropdownMenuItem
                        onClick={clearOverflow}
                        className="gap-2 px-2 py-2 text-caption text-muted-foreground hover:text-foreground justify-center cursor-pointer"
                      >
                        <X size={13} aria-hidden="true" />
                        Clear filter
                      </DropdownMenuItem>
                    </>
                  )}
                </div>
              );
            })()}
          </div>
        )}
          </DropdownMenuContent>
        </DropdownMenu>
        )}
      </div>
    </>
  );
}

const CHIP_IN = { opacity: 1, scale: 1 };
const CHIP_OUT = { opacity: 0, scale: 0.9 };
const CHIP_TRANSITION = { duration: DURATION.entrance, ease: EASE.settle, layout: SPRING.settle };

/**
 * AppliedFilters — one removable chip per active filter. Amber, like the chosen pills in `MultiChoice`.
 *
 * Chips fade and scale in and out, and the rest slide over to close the gap.
 * - `row` (default): its own row under the search bar. The row opens and closes its height, and carries its own 12px
 *   gap above, so the toolbar and the row must share a parent with no gap; the page's gap separates it from the list.
 * - `inline`: chips sit in the toolbar beside the Filters button, so there's no row to open.
 */
export function AppliedFilters({
  groups,
  layout = "row",
  className,
}: {
  groups: FilterGroup[];
  layout?: "row" | "inline";
  className?: string;
}) {
  // Skip the entrance only for chips already on when the page loads; a first chip added later still scales in.
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
  }, []);

  // A lone single-select filter already shows its active value on the FilterPanel trigger, so a chip row duplicates it.
  if (groups.length === 1 && groups[0].kind === "single") return null;

  const chips: { key: string; label: string; remove: () => void }[] = [];
  for (const g of groups) {
    if (!isActive(g)) continue;
    if (g.kind === "single") {
      chips.push({
        key: g.id,
        label: g.chipLabel ? g.chipLabel(g.value) : labelOf(g, g.value),
        remove: () => g.onChange(g.anyValue ?? "all"),
      });
    } else {
      for (const v of g.value) {
        chips.push({
          key: `${g.id}:${v}`,
          label: labelOf(g, v),
          remove: () => g.onChange(g.value.filter((x) => x !== v)),
        });
      }
    }
  }

  const list = (
    <ul className={cn("relative flex flex-wrap items-center gap-2", layout === "row" && "pt-3", className)} aria-label="Applied filters">
      <AnimatePresence mode="popLayout" initial={mounted.current}>
        {chips.map((c) => (
          <motion.li key={c.key} layout initial={CHIP_OUT} animate={CHIP_IN} exit={CHIP_OUT} transition={CHIP_TRANSITION}>
            <button
              type="button"
              onClick={c.remove}
              aria-label={`Remove filter: ${c.label}`}
              className="flex h-6 cursor-pointer items-center gap-2 rounded-full bg-primary pl-2 pr-2 text-caption font-medium text-primary-foreground transition-colors duration-hover hover:bg-primary/85"
            >
              <span>{c.label}</span>
              <X size={12} className="text-primary-foreground/70" aria-hidden="true" />
            </button>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );

  // Inline: the list stays mounted (empty when nothing is on) so the last chip can still animate out.
  if (layout === "inline") return list;

  // Row: always mounted, so the last chip plays its own exit while the row closes. Its height follows the chips in
  // step with their scale (no mask), so a chip arriving or leaving is what moves the list. Closed, it takes no space.
  return (
    <motion.div
      initial={false}
      animate={{ height: chips.length > 0 ? "auto" : 0 }}
      transition={{ duration: DURATION.entrance, ease: EASE.settle }}
    >
      {list}
    </motion.div>
  );
}
