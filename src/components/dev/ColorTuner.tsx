"use client";

import { DevDockItem } from "@/components/dev/DevDock";

/**
 * Dev tool: change the colour tokens live. A floating palette button (bottom right, left of the wave tuner) opens a
 * panel with every colour token the stylesheet defines, found automatically, grouped and searchable. Each has a swatch
 * and a hex field, and see-through ones get an opacity slider. Edits apply to the theme that is on screen, update the
 * whole app as you drag, and persist in this browser; switch theme to edit the other one. "Copy CSS" puts the changed
 * tokens on the clipboard in the shape of globals.css. A Preset row switches between saved palettes
 * (Original is globals.css, Previous is the earlier grey surfaces, Amber is the hero). Hidden in capture mode; only mounted in dev.
 */

import { useEffect, useMemo, useState } from "react";
import {
  Copy,
  Crosshair,
  Palette,
  RotateCcw,
  Search,
} from "@/components/ui/icons";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useCaptureMode } from "@/lib/capture-mode";
import { useDevToolsHidden } from "@/lib/dev-tools-visibility";
import {
  TUNER_PRESETS,
  activeTunerPreset,
  applyTunerPreset,
  discoverTunerGroups,
  hydrateColorTuner,
  locateToken,
  readTunerDefaults,
  readTunerRaw,
  resetTunerAll,
  resetTunerColor,
  setTunerColor,
  setTunerOpen,
  tunerExport,
  useTunerOpen,
  useTunerOverrides,
  type TunerTheme,
} from "@/lib/color-tuner";

/** The theme on screen, read from the <html> class so it follows every switch. */
function useShownTheme(): TunerTheme {
  const [theme, setTheme] = useState<TunerTheme>("light");
  useEffect(() => {
    const root = document.documentElement;
    const read = () =>
      setTheme(root.classList.contains("dark") ? "dark" : "light");
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);
  return theme;
}

export function ColorTuner() {
  // Development only: the layout does not mount it in production, and this is the second lock on the door.
  if (process.env.NODE_ENV === "production") return null;
  return <ColorTunerInner />;
}

function ColorTunerInner() {
  const open = useTunerOpen();
  const captureMode = useCaptureMode();
  const devToolsHidden = useDevToolsHidden();

  // Put any saved changes on the page as soon as the app is up, even when the panel is closed.
  useEffect(() => {
    hydrateColorTuner();
  }, []);

  if (captureMode || devToolsHidden) return null;

  return (
    <DevDockItem order={4}>
      {/* data-color-tuner keeps the tuner's own controls out of what it lists as on the page. */}
      <div data-color-tuner>
        {open && (
          <div className="absolute bottom-full left-0 mb-2">
            <TunerPanel />
          </div>
        )}
        <button
          type="button"
          onClick={() => setTunerOpen(!open)}
          aria-expanded={open}
          aria-label={open ? "Close the colour tuner" : "Open the colour tuner"}
          title="Colour tuner"
          className={cn(
            "flex size-10 cursor-pointer items-center justify-center rounded-full border shadow-lg transition-colors",
            open
              ? "border-transparent bg-primary text-primary-foreground hover:bg-primary-hover"
              : "border-border bg-card text-foreground hover:bg-muted",
          )}
        >
          <Palette size={18} />
        </button>
      </div>
    </DevDockItem>
  );
}

function TunerPanel() {
  const theme = useShownTheme();
  const overrides = useTunerOverrides();
  const mine = overrides[theme];
  const [query, setQuery] = useState("");

  // Found in the stylesheet once; the values are read again whenever the theme changes.
  const groups = useMemo(
    () => (typeof document === "undefined" ? [] : discoverTunerGroups()),
    [],
  );
  const defaults = useMemo(
    () =>
      typeof document === "undefined"
        ? {}
        : readTunerDefaults(groups.flatMap((g) => g.tokens.map((t) => t.id))),
    [groups, theme], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const activePreset = activeTunerPreset(overrides);
  const changedCount =
    Object.keys(overrides.light).length + Object.keys(overrides.dark).length;
  const q = query.trim().toLowerCase();
  const allIds = useMemo(
    () => groups.flatMap((g) => g.tokens.map((t) => t.id)),
    [groups],
  );
  const locate = (id: string) => {
    const hit = locateToken(id, allIds);
    if (!hit)
      toast.message(`Nothing on this page uses --${id}`, {
        description: "Try another page, or one with it open.",
      });
  };

  const copy = async () => {
    const css = tunerExport();
    if (!css) {
      toast.message("Nothing changed yet");
      return;
    }
    try {
      await navigator.clipboard.writeText(css);
      toast.success("Colour CSS copied");
    } catch {
      toast.error("Couldn't copy: clipboard blocked");
    }
  };

  return (
    <div
      role="dialog"
      aria-label="Colour tuner"
      className="flex max-h-[calc(100dvh-6.5rem)] w-[340px] flex-col gap-2 overflow-y-auto rounded-2xl border border-border bg-card p-3 shadow-lg"
    >
      <div className="flex flex-col gap-0.5">
        <span className="text-[14px] text-foreground">Colour tuner</span>
        <span className="text-[12px] text-muted-foreground">
          Editing {theme} mode. Switch theme to edit the other.
        </span>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-[12px] text-muted-foreground">Preset</span>
        <div className="flex flex-wrap gap-2">
          {TUNER_PRESETS.map((p) => {
            const on = activePreset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={on}
                onClick={() => applyTunerPreset(p.id)}
                className={cn(
                  "flex-1 cursor-pointer rounded-lg border px-2 py-2 text-[12px] transition-colors",
                  on
                    ? "border-[var(--active-border)] bg-[var(--active-bg)] text-foreground"
                    : "border-border bg-card text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                )}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      <label className="relative block">
        <Search
          size={14}
          className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Find among ${groups.reduce((n, g) => n + g.tokens.length, 0)} colours`}
          aria-label="Find a colour token"
          className="h-7 w-full rounded-lg border border-field-border bg-field pl-6 pr-2 text-[12px] text-foreground outline-none placeholder:text-muted-foreground focus:border-field-border-focus"
        />
      </label>

      {(!q || "panel gradient angle".includes(q)) && (
        <SliderRow
          label="Panel gradient angle"
          token="panel-angle"
          theme={theme}
          mine={mine}
          unit="deg"
          min={0}
          max={360}
          step={5}
          fallback={180}
        />
      )}

      {(!q || "panel gradient height".includes(q)) && (
        <SliderRow
          label="Panel gradient height"
          token="panel-stop"
          theme={theme}
          mine={mine}
          unit="%"
          min={0}
          max={100}
          step={1}
          fallback={70}
        />
      )}

      {groups.map((group) => {
        const tokens = q
          ? group.tokens.filter(
              (t) => t.id.includes(q) || t.label.toLowerCase().includes(q),
            )
          : group.tokens;
        if (tokens.length === 0) return null;
        const changed = group.tokens.filter((t) => t.id in mine).length;
        return (
          <details
            key={group.label}
            open={q ? true : undefined}
            className="group/section"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between border-b border-border pb-2 text-[12px] text-muted-foreground [&::-webkit-details-marker]:hidden">
              <span>
                {group.label}{" "}
                <span className="tabular opacity-70">
                  {group.tokens.length}
                </span>
              </span>
              {changed > 0 && (
                <span className="text-foreground">{changed} changed</span>
              )}
            </summary>
            <div className="flex flex-col gap-2 pt-2">
              {tokens.map((t) => (
                <ColorRow
                  key={t.id}
                  label={t.label}
                  token={t.id}
                  value={mine[t.id] ?? defaults[t.id] ?? "#000000"}
                  changed={t.id in mine}
                  onChange={(v) => setTunerColor(theme, t.id, v)}
                  onReset={() => resetTunerColor(theme, t.id)}
                  onLocate={() => locate(t.id)}
                />
              ))}
            </div>
          </details>
        );
      })}

      <div className="flex items-center gap-2 border-t border-border pt-2">
        <button
          type="button"
          onClick={resetTunerAll}
          disabled={changedCount === 0}
          className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border border-border px-2 py-2 text-[13px] text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RotateCcw size={15} />
          Reset all
        </button>
        <button
          type="button"
          onClick={copy}
          className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg bg-primary px-2 py-2 text-[13px] text-primary-foreground transition-colors hover:bg-primary-hover"
        >
          <Copy size={15} />
          Copy CSS
        </button>
      </div>
    </div>
  );
}

/**
 * A numeric gradient token with a number field and a slider. Angles are in degrees (180 runs top to bottom, 90 left to
 * right); the height is the stop position as a percentage, where the bottom colour is reached.
 */
function SliderRow({
  label,
  token,
  theme,
  mine,
  unit,
  min,
  max,
  step,
  fallback: fallbackValue,
}: {
  label: string;
  token: string;
  theme: TunerTheme;
  mine: Record<string, string>;
  unit: "deg" | "%";
  min: number;
  max: number;
  step: number;
  /** Used when the stylesheet's value can't be read. */
  fallback: number;
}) {
  const fallback = useMemo(() => {
    const parsed = parseFloat(readTunerRaw(token));
    return Number.isNaN(parsed) ? fallbackValue : parsed;
  }, [token, theme, fallbackValue]); // eslint-disable-line react-hooks/exhaustive-deps
  const changed = token in mine;
  const deg = changed ? parseFloat(mine[token]) || 0 : fallback;
  return (
    <div className="flex flex-col gap-2 border-b border-border pb-2">
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 flex-col">
          <span
            className={cn(
              "truncate text-[12px]",
              changed ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {label}
          </span>
          <span className="truncate text-[11px] text-muted-foreground/70">
            --{token}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {changed && (
            <button
              type="button"
              onClick={() => resetTunerColor(theme, token)}
              aria-label={`Reset ${label}`}
              className="flex size-5 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <RotateCcw size={13} aria-hidden="true" />
            </button>
          )}
          <input
            type="number"
            min={min}
            max={max}
            value={deg}
            aria-label={`${label} value`}
            onChange={(e) => {
              const n = Math.min(max, Math.max(min, Number(e.target.value) || 0));
              setTunerColor(theme, token, `${n}${unit}`);
            }}
            className="tabular h-6 w-[60px] rounded-lg border border-field-border bg-field px-2 text-[12px] text-foreground outline-none focus:border-field-border-focus"
          />
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={deg}
        onChange={(e) => setTunerColor(theme, token, `${e.target.value}${unit}`)}
        aria-label={label}
        className="h-1.5 w-full cursor-pointer accent-[var(--primary)]"
      />
    </div>
  );
}

const alphaOf = (v: string) =>
  v.length === 9 ? parseInt(v.slice(7, 9), 16) / 255 : 1;

function ColorRow({
  label,
  token,
  value,
  changed,
  onChange,
  onReset,
  onLocate,
}: {
  label: string;
  token: string;
  /** #rrggbb, or #rrggbbaa for a see-through colour. */
  value: string;
  changed: boolean;
  onChange: (value: string) => void;
  onReset: () => void;
  /** Scroll to something on the page that uses this token. */
  onLocate: () => void;
}) {
  // The text field keeps what is being typed until it is a whole colour.
  const [draft, setDraft] = useState<string | null>(null);
  const base = value.slice(0, 7);
  const alpha = alphaOf(value);
  const seeThrough = alpha < 1 || value.length === 9;
  const withAlpha = (a: number) =>
    a >= 1
      ? base
      : base +
        Math.round(a * 255)
          .toString(16)
          .padStart(2, "0");

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onLocate}
          title="Show where this is used on the page"
          className="flex min-w-0 cursor-pointer flex-col rounded-lg text-left outline-none transition-colors hover:bg-muted/60 focus-visible:ring-1 focus-visible:ring-ring"
        >
          <span
            className={cn(
              "truncate text-[12px]",
              changed ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {label}
          </span>
          <span className="flex items-center gap-1 truncate text-[11px] text-muted-foreground/70">
            <Crosshair size={10} aria-hidden="true" />
            --{token}
          </span>
        </button>
        <span className="flex shrink-0 items-center gap-2">
          {changed && (
            <button
              type="button"
              onClick={onReset}
              aria-label={`Reset ${label}`}
              className="flex size-5 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <RotateCcw size={13} aria-hidden="true" />
            </button>
          )}
          <input
            type="text"
            value={draft ?? value}
            spellCheck={false}
            aria-label={`${label} hex`}
            onChange={(e) => {
              const next = e.target.value.trim();
              setDraft(next);
              const hex = next.startsWith("#") ? next : `#${next}`;
              if (/^#([0-9a-f]{6}|[0-9a-f]{8})$/i.test(hex))
                onChange(hex.toLowerCase());
            }}
            onBlur={() => setDraft(null)}
            className={cn(
              "tabular h-6 rounded-lg border border-field-border bg-field px-2 text-[12px] text-foreground outline-none focus:border-field-border-focus",
              seeThrough ? "w-[84px]" : "w-[76px]",
            )}
          />
          <input
            type="color"
            value={base}
            aria-label={`${label} colour`}
            onChange={(e) => {
              setDraft(null);
              onChange(e.target.value + value.slice(7));
            }}
            className="size-6 shrink-0 cursor-pointer rounded-lg border border-border bg-transparent p-0.5"
          />
        </span>
      </div>
      {seeThrough && (
        <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
          Opacity
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(alpha * 100)}
            onChange={(e) => onChange(withAlpha(Number(e.target.value) / 100))}
            aria-label={`${label} opacity`}
            className="h-1.5 flex-1 cursor-pointer accent-[var(--primary)]"
          />
          <span className="tabular w-7 text-right">
            {Math.round(alpha * 100)}%
          </span>
        </label>
      )}
    </div>
  );
}
