"use client";

import { Component, useMemo, useState, useEffect, useLayoutEffect, useCallback, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  ReceiptText,
  Repeat,
  RotateCcw,
} from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { haptic } from "@/lib/haptics";

import { motion } from "framer-motion";
import { DistortionWave, type DistortionWaveHandle } from "distortion-waves";
import { captureWithBorders } from "@/lib/wave-capture";
import { WaveSparkles } from "./WaveSparkles";
import { SUCCESS_WAVE_DEFAULTS, waveLaunchAt, wavePalette, waveStyleFor, type SuccessWaveSettings } from "@/lib/success-wave-settings";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogBody,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { GcbEagleEmblem } from "@/components/brand/GcbEagleEmblem";
import { SuccessCheck } from "@/components/success/SuccessCheck";
import { RoundAction } from "@/components/ui/round-action";
import { Switch } from "@/components/ui/switch";
import { DURATION, EASE } from "@/lib/motion";

export interface SuccessActionCard {
  id: string;
  label: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
  onClick?: () => void;
  active?: boolean;
}

/** The short name under each round action; a card the screen doesn't know keeps its own label. */
const ACTION_LABEL: Record<string, string> = {
  feedback: "Feedback",
  schedule: "Schedule",
  receipt: "Receipt",
  download: "Receipt",
};

type FeedbackRating = "great" | "okay" | "bad";

const FEEDBACK_OPTIONS: Array<{
  id: FeedbackRating;
  label: string;
  /** What to ask once they have answered, so the follow-up fits how it went. */
  prompt: string;
  emoji: string;
}> = [
  { id: "great", label: "Great", prompt: "What worked well?", emoji: "😊" },
  { id: "okay", label: "Okay", prompt: "What could be better?", emoji: "😐" },
  { id: "bad", label: "Not good", prompt: "What went wrong?", emoji: "☹️" },
];

const MESSAGE_AMOUNT = "(?:GHS|GH₵|USD|EUR|GBP|NGN|CNY|CAD|AUD|JPY|CHF|ZAR|XOF)\\s?\\d[\\d,]*(?:\\.\\d+)?";

/** Amounts, and the payee when we know them, read at full strength; the rest of the sentence stays quiet. */
function emphasise(message: string, name?: string): React.ReactNode {
  const parts = [MESSAGE_AMOUNT];
  const payee = name?.trim();
  if (payee && message.includes(payee)) parts.push(payee.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return message.split(new RegExp(`(${parts.join("|")})`, "g")).map((chunk, i) =>
    i % 2 === 1 ? (
      <span key={i} className="font-medium text-foreground">
        {chunk}
      </span>
    ) : (
      chunk
    ),
  );
}

/**
 * Normalizes confirmation titles to strict Sentence Case with an exclamation mark.
 * Preserves banking acronyms (GCB, PAPSS, QR, ATM, ECG, PIN, USSD).
 */
export function formatSuccessTitle(rawTitle: string): string {
  if (!rawTitle) return "Transfer successful!";
  const trimmed = rawTitle.trim().replace(/[!.]+$/, "");
  const words = trimmed.split(/\s+/);
  const acronyms = new Set(["GCB", "PAPSS", "QR", "ATM", "ECG", "PIN", "USSD", "ID", "GIP", "ACH", "RTGS"]);

  const normalized = words.map((word, idx) => {
    const upper = word.toUpperCase();
    if (acronyms.has(upper)) return upper;
    if (idx === 0) {
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    }
    return word.toLowerCase();
  });

  return `${normalized.join(" ")}!`;
}

export interface PaymentSuccessScreenProps {
  /** Title of the success confirmation (e.g. "Payment submitted", "Group Created Successfully") */
  title: string;
  /** Explanatory message below the title */
  message: string;
  /** Transaction ID or Reference shown in the receipt sheet when the customer taps View Receipt */
  transactionId?: string;
  /** Structured rows for the transaction details breakdown (retained for backward compatibility) */
  receiptRows?: Array<[string, React.ReactNode]>;
  /** Callback when user clicks secondary button (e.g. "Send another") */
  onSecondaryAction?: () => void;
  /** Label for secondary button */
  secondaryActionLabel?: string;
  /** Callback when user clicks primary button (e.g. "Back to Overview") */
  onPrimaryAction: () => void;
  /** Label for primary button */
  primaryActionLabel?: string;
  /** Whether to display the "Save as Beneficiary?" toggle row */
  showSaveBeneficiary?: boolean;
  /** Custom label for the toggle (defaults to "Save as Beneficiary?") */
  saveBeneficiaryLabel?: string;
  /** What the toast says when the toggle flips, where "added to <rail> beneficiaries" is not true (a business supplier waits for approval). */
  saveBeneficiaryToast?: { saved: string; removed: string };
  /** Initial state of the toggle */
  initialSaveBeneficiary?: boolean;
  /** Callback on toggle change */
  onSaveBeneficiaryChange?: (saved: boolean) => void;
  /** Custom action cards */
  customActionCards?: SuccessActionCard[];
  /** Custom schedule handler if standard schedule card is used */
  onSchedulePayment?: () => void;
  /** Leave out the Schedule Payment card (e.g. the payment already is a scheduled payment). */
  hideSchedule?: boolean;
  /** Leave out the Receipt card: nothing has been paid yet (a scheduled payment, or one waiting for approval), so there is no receipt. */
  hideReceipt?: boolean;
  /** Name of the beneficiary to display in the toast notification */
  beneficiaryName?: string;
  /** Rail or category name for the beneficiary toast (e.g. "Send to Wallet", "Bank Transfer") */
  beneficiaryRail?: string;
  /** Tuning for the success wave. Leave out for the shipped defaults; `/sandbox/success-wave` passes its own. */
  waveSettings?: Partial<SuccessWaveSettings>;
  /** "screen" (default): the wave covers the whole viewport. "box": it stays inside the screen's own column (sandbox preview). */
  waveBounds?: "screen" | "box";
  /**
   * The outcome itself, where the check would be (a cash-out code's ticket). It is drawn still, so the wave can carry it
   * in; the eagle holds in its space; and no check lands over it, since the hero already says it worked.
   */
  hero?: ReactNode;
}


// Subtle pleasant Web Audio confirmation chime
export function playDelightChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, startTime: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, startTime);
      gain.gain.setValueAtTime(0.05, startTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + duration);
    };

    // Upward cheerful major chord (D5 -> F#5 -> A5)
    playTone(587.33, now, 0.28);
    playTone(739.99, now + 0.06, 0.35);
    playTone(880.00, now + 0.12, 0.48);
  } catch {
    // Audio contexts may be blocked by browser policy without user gesture; fail silently
  }
}

export function PaymentSuccessScreen({
  title,
  message,
  transactionId,
  receiptRows = [],
  onSecondaryAction,
  secondaryActionLabel = "Send another",
  onPrimaryAction,
  primaryActionLabel = "Back to Overview",
  showSaveBeneficiary = true,
  hideSchedule = false,
  hideReceipt = false,
  saveBeneficiaryLabel = "Save as Beneficiary?",
  initialSaveBeneficiary = false,
  onSaveBeneficiaryChange,
  saveBeneficiaryToast,
  customActionCards,
  onSchedulePayment,
  beneficiaryName,
  beneficiaryRail,
  waveSettings,
  waveBounds = "screen",
  hero,
}: PaymentSuccessScreenProps) {
  const router = useRouter();
  const [saveBeneficiary, setSaveBeneficiary] = useState(initialSaveBeneficiary);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [feedbackRating, setFeedbackRating] = useState<FeedbackRating | null>(null);
  const [feedbackComment, setFeedbackComment] = useState("");
  const waveRef = useRef<DistortionWaveHandle>(null);
  const badgeRef = useRef<HTMLDivElement>(null);
  const wave = useMemo(() => ({ ...SUCCESS_WAVE_DEFAULTS, ...waveSettings }), [waveSettings]);
  const wavePal = useMemo(() => wavePalette(wave.palette), [wave.palette]);
  const waveStyle = useMemo(() => waveStyleFor(wave.type, wave.feel, wave.squeezeAngle), [wave.type, wave.feel, wave.squeezeAngle]);
  // The package's particles are white and vanish on a light page; `WaveSparkles` draws them in the palette instead.
  const waveStyleNoDots = useMemo(() => ({ ...waveStyle, particleCount: 0 }), [waveStyle]);
  // Every type's sparkles fly as the centre wave's do: a ring out from the start point.
  const sparkleStyle = useMemo(() => waveStyleFor("center", wave.feel, wave.squeezeAngle), [wave.feel, wave.squeezeAngle]);
  // Read when a run starts, so the sandbox can change timing without restarting the screen.
  const waveCfg = useRef({ wave, waveStyle });
  useEffect(() => {
    waveCfg.current = { wave, waveStyle };
  }, [wave, waveStyle]);

  // Set once for the life of the screen; the sandbox's switch does not swap the tree mid-run. The one way it turns off is
  // `fallBack`: if the wave cannot finish, for any reason, the finished page is shown plainly. An outcome is never hidden.
  const [waveOn, setWaveOn] = useState(wave.enabled);
  const fallBack = useCallback(() => setWaveOn(false), []);

  // The sequence: the still GCB eagle (the splash) shows first, with the success page already mounted, unseen, beneath it.
  // Both are pictured, then the wave carries the splash into the page. Nothing in either view moves, so the picture the
  // wave ends on is exactly the page left behind: no layout drift at the hand-off. The check is the one live thing: it
  // springs in, in the overlay above the wave, the moment the front leaves the eagle.
  const [done, setDone] = useState(!waveOn);
  const doneRef = useRef(!waveOn);
  const [checkIn, setCheckIn] = useState(!waveOn);
  const [runKey, setRunKey] = useState(0);
  // Bumped each time the wave is played, to start the sparkles with it.
  const [sparkRun, setSparkRun] = useState(0);

  // Full screen covers the shell's content pane (the scroll area under the header), so the sidebar and header stay visible.
  // Outside the shell there is no pane, and the wave covers the viewport.
  const [frame, setFrame] = useState<{ top: number; left: number; width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    if (waveBounds !== "screen") return;
    const measure = () => {
      const pane = document.querySelector<HTMLElement>("[data-scroll-root]");
      if (pane) {
        const r = pane.getBoundingClientRect();
        setFrame({ top: r.top, left: r.left, width: r.width, height: r.height });
      } else {
        setFrame({ top: 0, left: 0, width: window.innerWidth, height: window.innerHeight });
      }
    };
    measure();
    // The pane changes size without the window doing so, when the sidebar folds.
    const pane = document.querySelector<HTMLElement>("[data-scroll-root]");
    const observer = pane && typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    if (pane) observer?.observe(pane);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [waveBounds]);

  const normalizedTitle = useMemo(() => formatSuccessTitle(title), [title]);

  // Determine effective beneficiary name and rail for notification
  const effectiveBenName = useMemo(() => {
    if (beneficiaryName && beneficiaryName.trim()) {
      return beneficiaryName.trim();
    }
    // Try finding in receiptRows
    const nameRow = receiptRows?.find(([k]) => {
      const lk = k.toLowerCase();
      return (
        lk.includes("beneficiary") ||
        lk.includes("recipient") ||
        lk.includes("account name") ||
        lk.includes("wallet name") ||
        lk.includes("group name") ||
        lk.includes("to account")
      );
    });
    if (nameRow && typeof nameRow[1] === "string" && nameRow[1].trim()) {
      const raw = nameRow[1].trim();
      const cleaned = raw.replace(/^Yes\s*—\s*/i, "").replace(/\s*\(∗∗.*?\)$/, "").trim();
      if (cleaned) return cleaned;
    }
    // Try matching "to <Name>" in message
    const match = message.match(/\bto\s+([A-Z][a-zA-Z0-9\s&.'-]+?)(?:\s+(?:is|has|was|will)\b|[.,\n]|$)/i);
    if (match && match[1]?.trim()) {
      return match[1].trim();
    }
    return "Beneficiary";
  }, [beneficiaryName, receiptRows, message]);

  const effectiveRail = useMemo(() => {
    if (beneficiaryRail && beneficiaryRail.trim()) {
      return beneficiaryRail.trim();
    }
    const combined = `${title} ${message} ${receiptRows.map(([k, v]) => `${k} ${typeof v === "string" ? v : ""}`).join(" ")}`.toLowerCase();
    if (combined.includes("wallet") || combined.includes("mobile money") || combined.includes("momo")) {
      return "Send to Wallet";
    }
    if (combined.includes("group")) {
      return "Group Payment";
    }
    if (combined.includes("bank") || combined.includes("gcb")) {
      return "Bank Transfer";
    }
    if (combined.includes("airtime") || combined.includes("data") || combined.includes("bundle")) {
      return "Airtime & Data";
    }
    if (combined.includes("bill") || combined.includes("ecg") || combined.includes("utility")) {
      return "Bill Payment";
    }
    return "Send to Wallet";
  }, [beneficiaryRail, title, message, receiptRows]);

  // The check lands: it springs in with the chime and the haptic. Called once a run, when the front leaves the eagle.
  const landedRef = useRef(false);
  const land = useCallback(() => {
    if (landedRef.current) return;
    landedRef.current = true;
    setCheckIn(true);
    playDelightChime();
    haptic("success");
  }, []);

  // The page takes focus and clicks: once the front has cleared the screen, or when the run ends, whichever is first.
  const release = useCallback(() => {
    doneRef.current = true;
    setDone(true);
  }, []);

  // No wave (turned off, or fallen back): the page is there and the check lands, once.
  useEffect(() => {
    if (!waveOn) land();
  }, [waveOn, land]);

  // The splash title animates in the splash itself, so the wave can bend it; it calls this when its last word lands.
  const titleLanded = useRef<(() => void) | null>(null);
  const handleTitleLanded = useCallback(() => titleLanded.current?.(), []);

  // Picture both views, let the title land, picture the splash again, hold, then run the wave. Repeats on Replay.
  useEffect(() => {
    if (!waveOn) return undefined;
    const handle = waveRef.current;
    if (!handle) {
      fallBack();
      return undefined;
    }
    let cancelled = false;
    let raf = 0;
    let watchdog = 0;
    const started = performance.now();
    const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));
    const landed = new Promise<void>((resolve) => {
      titleLanded.current = resolve;
    });
    // A capture that hangs, or a title that never reports, must not strand the customer on the splash.
    const picture = () => Promise.race([handle.prepare().catch(() => undefined), wait(2500)]);
    const run = async () => {
      // Both views while the title is still arriving: the page's picture is the large one, and it is done now.
      await picture();
      await Promise.race([landed, wait(1500)]);
      const { wave: cfg, waveStyle: style } = waveCfg.current;
      const rest = cfg.holdMs - (performance.now() - started);
      if (rest > 0) await wait(rest);
      if (cancelled) return;
      // The title moved since the first picture, so the splash is pictured again, settled. Only it is retaken.
      await picture();
      if (cancelled) return;
      const el = handle.element;
      const source =
        cfg.origin.mode === "point" && el
          ? { x: cfg.origin.x * el.clientWidth, y: cfg.origin.y * el.clientHeight, w: 1, h: 1 }
          : badgeRef.current;
      handle.play({ source, focus: el ? { x: el.clientWidth / 2, y: el.clientHeight / 2 } : null });
      setSparkRun((n) => n + 1);
      // A wave that has not finished well after its own length (a stalled frame loop, a lost context) gives way.
      const length = (handle.controller?.debug.duration ?? 3) * 1000;
      watchdog = window.setTimeout(() => {
        if (!doneRef.current) fallBack();
      }, length + 5000);
      // Both moments are read off the wave itself rather than a parallel timer. The check comes in as the front leaves
      // its source. The page takes clicks as soon as the front has cleared the screen (`clearAt`, when the package
      // itself shows the page), not when the colour tail has faded and `onFinish` fires.
      const launch = waveLaunchAt(cfg.type, style);
      const watch = () => {
        if (cancelled) return;
        const state = handle.controller?.debug;
        const over = !state || !state.running;
        if (over || state.progress >= launch) land();
        if (over || state.progress >= (state.clearAt ?? 1)) {
          release();
          return;
        }
        raf = requestAnimationFrame(watch);
      };
      raf = requestAnimationFrame(watch);
    };
    run().catch(() => {
      if (!cancelled) fallBack();
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(watchdog);
      titleLanded.current = null;
    };
  }, [waveOn, runKey, land, release, fallBack]);

  const handleWaveFinish = useCallback(
    (revealed: boolean) => {
      if (!revealed) return;
      land();
      release();
    },
    [land, release],
  );

  // Dev only: back to the splash and run it all again.
  const handleReplay = useCallback(() => {
    if (!waveOn) return;
    waveRef.current?.reset();
    landedRef.current = false;
    doneRef.current = false;
    setCheckIn(false);
    setDone(false);
    setRunKey((k) => k + 1);
  }, [waveOn]);

  const handleToggleBeneficiary = () => {
    const next = !saveBeneficiary;
    setSaveBeneficiary(next);
    onSaveBeneficiaryChange?.(next);
    if (next) {
      toast.success(saveBeneficiaryToast?.saved ?? `${effectiveBenName} has been added to ${effectiveRail} beneficiaries`);
    } else {
      toast.info(saveBeneficiaryToast?.removed ?? `${effectiveBenName} has been removed from ${effectiveRail} beneficiaries`);
    }
  };

  const handleFeedbackClick = () => {
    // Fresh each time it opens; clearing on submit would collapse the dialog while it fades out.
    setFeedbackRating(null);
    setFeedbackComment("");
    setShowFeedbackModal(true);
  };

  // Determine effective transaction ID for receipt routing
  const effectiveTxnId = useMemo(() => {
    if (transactionId) return transactionId;
    const refRow = receiptRows?.find(([k]) => {
      const lk = k.toLowerCase();
      return lk.includes("reference") || lk.includes("transaction id") || lk.includes("trn");
    });
    if (refRow && typeof refRow[1] === "string") {
      return refRow[1].trim();
    }
    return "txn-ret-020";
  }, [transactionId, receiptRows]);

  // The receipt is its own page; it comes back here through `from=success`.
  const handleViewReceipt = () => router.push(`/transactions/${effectiveTxnId}?from=success`);

  const handleSchedule = () => {
    if (onSchedulePayment) {
      onSchedulePayment();
    } else {
      router.push("/payments/standing-orders/new");
    }
  };

  // Default Action Cards
  const defaultActionCards: SuccessActionCard[] = [
    {
      id: "feedback",
      label: "Share Feedback",
      icon: Bell,
      onClick: handleFeedbackClick,
    },
    {
      id: "schedule",
      label: "Schedule Payment",
      icon: Repeat,
      onClick: handleSchedule,
    },
    {
      id: "receipt",
      label: "View Receipt",
      icon: ReceiptText,
      onClick: handleViewReceipt,
    },
  ];

  const actionCards = (customActionCards || defaultActionCards.filter((c) => !(hideSchedule && c.id === "schedule"))).map((card) => {
    if ((card.id === "receipt" || card.id === "download") && !card.onClick) {
      return {
        ...card,
        label: card.label === "Download Receipt" ? "View Receipt" : card.label,
        icon: ReceiptText,
        onClick: handleViewReceipt,
      };
    }
    if (card.id === "feedback" && !card.onClick) {
      return {
        ...card,
        onClick: handleFeedbackClick,
      };
    }
    if (card.id === "schedule" && !card.onClick) {
      return {
        ...card,
        onClick: handleSchedule,
      };
    }
    return card;
  }).filter((card) => !(hideReceipt && (card.id === "receipt" || card.id === "download")));

  /**
   * One layout, drawn three ways so the three layers line up to the pixel:
   * - "splash": the still eagle and the title; everything else holds its place unseen.
   * - "page": the finished success page with an empty badge slot (the check is in the overlay).
   * - "overlay": only the badge slot, where the check springs in, plus the dev Replay control.
   * The title is the one thing that animates inside a view, in the splash, and the splash is pictured again once it has
   * landed. Everything else's entrance is the wave.
   */
  const renderLayout = (variant: "splash" | "page" | "overlay", hidden = false) => {
    const restHidden = variant !== "page";
    // The title animates in where it first shows: the splash (pictured once it has landed, so the wave bends it), or
    // the page when there is no wave. The page under a wave shows it still; the overlay holds only its place.
    const titleAnimates = waveOn ? variant === "splash" : variant === "page";
    return (
      <div
        // The view not showing is out of reach: no focus, no screen reader.
        inert={hidden}
        aria-hidden={hidden || variant === "overlay" ? true : undefined}
        // Inline, not a class: distortion-waves injects an unlayered `:where([data-dw-layer="overlay"]) > * { pointer-events:
        // auto }`, which beats Tailwind's layered `pointer-events-none`. Without this the clear overlay, covering the whole
        // page, swallows every click on the buttons beneath it. The Replay button opts back in with its own class.
        style={variant === "overlay" ? { pointerEvents: "none" } : undefined}
        className={cn(
          // Full width, so each layer is opaque edge to edge; the blocks inside cap themselves at 460px.
          "relative flex w-full flex-col items-center justify-center gap-6 px-3 py-10 text-center",
          waveBounds === "screen" ? "min-h-full pt-[84px] sm:pt-[88px]" : "min-h-[75vh]",
          // Both views are opaque so the wave carries one picture into the other; the overlay stays clear.
          variant === "overlay" ? "pointer-events-none" : "bg-background",
        )}
      >
        {variant === "overlay" && process.env.NODE_ENV !== "production" && waveOn && (
          <button
            type="button"
            onClick={handleReplay}
            aria-label="Replay animation"
            className="pointer-events-auto absolute right-1 top-1 z-30 flex cursor-pointer items-center gap-2 rounded-full border border-border/70 bg-card/80 px-2 py-2 text-caption text-muted-foreground shadow-xs backdrop-blur transition-colors hover:bg-muted/60 hover:text-foreground"
          >
            <RotateCcw size={13} />
            <span>Replay</span>
          </button>
        )}

        {/* ── 1. Badge and message ── */}
        <div className="relative flex w-full flex-col items-center gap-3 text-center">
          <div
            ref={variant === "splash" ? badgeRef : undefined}
            className={cn("relative my-1 flex select-none items-center justify-center", !hero && "size-[112px] sm:size-[116px]")}
          >
            {/* A hero sets the slot's size in every layer, and shows only on the page. */}
            {hero && <div className={cn("flex justify-center", variant !== "page" && "invisible")}>{hero}</div>}
            {variant === "splash" && (
              <span title="GCB Bank" className={cn("flex items-center justify-center", hero ? "absolute inset-0" : "relative size-full")}>
                <GcbEagleEmblem still className="relative z-10 h-auto w-[104px] sm:w-[114px]" />
              </span>
            )}
            {!hero && (variant === "overlay" || (variant === "page" && !waveOn)) && checkIn && (
              <>
                <motion.div
                  key={`pulse-ring-1-${runKey}`}
                  initial={{ scale: 0.85, opacity: 0.45 }}
                  animate={{ scale: 1.55, opacity: 0 }}
                  transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
                  className="pointer-events-none absolute inset-0 rounded-full border border-success/40"
                />
                <motion.div
                  key={`pulse-ring-2-${runKey}`}
                  initial={{ scale: 0.85, opacity: 0.25 }}
                  animate={{ scale: 2.0, opacity: 0 }}
                  transition={{ duration: 1.1, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                  className="pointer-events-none absolute inset-0 rounded-full border border-success/20"
                />
                <SuccessCheck key={`check-${runKey}`} />
              </>
            )}
          </div>

          <div className="flex w-full max-w-[460px] flex-col items-center gap-2 text-center">
            <h1 className={cn("text-center text-h1 font-medium tracking-[var(--ls-heading)] text-foreground", variant === "overlay" && "invisible")}>
              {titleAnimates ? (
                <RisingTitle key={`title-${runKey}`} text={normalizedTitle} onDone={variant === "splash" ? handleTitleLanded : undefined} />
              ) : (
                normalizedTitle
              )}
            </h1>
            <p
              className={cn(
                "max-w-[440px] text-center text-body leading-[23px] text-muted-foreground sm:text-h4 sm:leading-[25px]",
                restHidden && "invisible",
              )}
            >
              {emphasise(message, beneficiaryName)}
            </p>
          </div>
        </div>

        {/* ── 2. Actions ── */}
        {actionCards.length > 0 && (
          <div className={cn("mt-2 flex w-full max-w-[460px] justify-center gap-6", restHidden && "invisible")}>
            {actionCards.map((card) => (
              <RoundAction
                key={card.id}
                icon={card.icon}
                label={ACTION_LABEL[card.id] ?? card.label}
                onClick={card.onClick}
                chipClassName={cn("bg-action-chip text-foreground group-hover:bg-action-chip-hover", card.active && "bg-primary/15 ring-1 ring-primary/40")}
                labelClassName="text-caption leading-[17px]"
              />
            ))}
          </div>
        )}

        {/* ── 3. Save as beneficiary, beneath the actions ── */}
        {showSaveBeneficiary && (
          <div
            className={cn(
              "mt-2 flex w-full max-w-[460px] items-center justify-between rounded-xl border border-border bg-tile px-[18px] py-[16px] shadow-xs dark:border-border dark:bg-card",
              restHidden && "invisible",
            )}
          >
            <span id={variant === "page" ? "save-beneficiary-label" : undefined} className="text-body font-normal text-foreground">
              {saveBeneficiaryLabel}
            </span>
            <Switch checked={saveBeneficiary} onCheckedChange={handleToggleBeneficiary} aria-labelledby={variant === "page" ? "save-beneficiary-label" : undefined} />
          </div>
        )}

        {/* ── 4. Buttons ── */}
        <div className={cn("flex w-full max-w-[460px] items-stretch gap-3 pt-2", restHidden && "invisible")}>
          {onSecondaryAction && (
            <Button size="xl" type="button" variant="outline" onClick={onSecondaryAction} className="flex-1">
              {secondaryActionLabel}
            </Button>
          )}
          <Button size="xl" type="button" onClick={onPrimaryAction} className="flex-1">
            <span className="relative z-10">{primaryActionLabel}</span>
          </Button>
        </div>
      </div>
    );
  };

  const rootStyle = waveBounds === "screen" && frame ? ({ position: "fixed", ...frame } as const) : undefined;
  const rootClass = cn(waveBounds === "screen" ? "z-[60] overflow-y-auto bg-background" : "relative mx-auto w-full max-w-[500px] bg-background");

  return (
    <>
      {waveOn ? (
        <WaveBoundary onFail={fallBack}>
          <DistortionWave
            ref={waveRef}
            type={wave.type}
            palette={wavePal}
            waveStyle={waveStyleNoDots}
            cornerRadius={wave.radius}
            // Pictures are taken on purpose, once both views are still: never mid-run, never on idle.
            prewarm={false}
            live={false}
            // Our own capture: the package's drops zero border widths and draws grey boxes (see wave-capture.ts).
            capture={wave.bend ? captureWithBorders : false}
            onFinish={handleWaveFinish}
            style={rootStyle}
            className={rootClass}
            // The page is mounted from the start, so it is laid out and pictured before the wave leaves.
            revealedContent={renderLayout("page", !done)}
            overlay={
              <>
                <WaveSparkles
                  wave={waveRef}
                  waveType={wave.type}
                  waveStyle={waveStyle}
                  sparkleStyle={sparkleStyle}
                  colors={wave.palette.colors}
                  run={sparkRun}
                />
                {renderLayout("overlay")}
              </>
            }
          >
            {renderLayout("splash", done)}
          </DistortionWave>
        </WaveBoundary>
      ) : (
        <div style={rootStyle} className={rootClass}>
          {renderLayout("page")}
        </div>
      )}

      {/* ── Share Feedback: one question first, the follow-up opens once they have answered ── */}
      <Dialog open={showFeedbackModal} onOpenChange={setShowFeedbackModal}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>How was your payment experience today?</DialogTitle>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-8 pb-4 pt-2">
            <div role="radiogroup" aria-label="Payment experience" className="flex justify-center gap-6">
                {FEEDBACK_OPTIONS.map((opt) => {
                  const selected = feedbackRating === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setFeedbackRating(opt.id)}
                      className="group flex w-[88px] cursor-pointer flex-col items-center gap-2 outline-none"
                    >
                      <span
                        className={cn(
                          "flex size-14 items-center justify-center rounded-full border transition-colors duration-hover group-focus-visible:ring-1 group-focus-visible:ring-ring",
                          selected
                            ? "border-[var(--active-border)] bg-[var(--active-bg)] text-foreground"
                            : "border-transparent bg-muted group-hover:bg-muted/70"
                        )}
                      >
                        {/* eslint-disable-next-line no-restricted-syntax -- emoji glyph */}
                        <span className="text-[26px] leading-none" aria-hidden="true">
                          {opt.emoji}
                        </span>
                      </span>
                      <span className={cn("text-body", selected ? "font-medium text-foreground" : "text-muted-foreground")}>
                        {opt.label}
                      </span>
                    </button>
                  );
                })}
              </div>

            {feedbackRating && (
              <motion.div
                key={feedbackRating}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: DURATION.reveal, ease: EASE.settle }}
              >
                <Field
                  label={FEEDBACK_OPTIONS.find((o) => o.id === feedbackRating)?.prompt}
                  htmlFor="feedback-comment"
                  optional
                >
                  <Textarea
                    id="feedback-comment"
                    value={feedbackComment}
                    onChange={(e) => setFeedbackComment(e.target.value)}
                    placeholder="Add a note"
                    rows={3}
                  />
                </Field>
              </motion.div>
            )}
          </DialogBody>
          {feedbackRating && (
            <DialogFooter>
              <Button
                size="xl"
                type="button"
                onClick={() => {
                  setShowFeedbackModal(false);
                  toast.success("Thank you! Your feedback helps us improve GCB Internet Banking.");
                }}
                className="w-full"
              >
                Submit Feedback
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * The title arrives: it rises a little, sharpens and fades in. It moves as one piece, not word by word: the page is
 * translated by swapping whole text nodes (`dom-translator.ts`), and a title split into words would no longer match.
 */
function RisingTitle({ text, onDone }: { text: string; onDone?: () => void }) {
  return (
    <motion.span
      className="inline-block"
      // Opacity, filter and a whole transform run on the compositor, so the page being pictured on the main thread
      // at the same moment cannot make the title stutter. (`y` would run on the main thread.)
      initial={{ opacity: 0, transform: "translateY(8px)", filter: "blur(4px)" }}
      animate={{ opacity: 1, transform: "translateY(0px)", filter: "blur(0px)" }}
      transition={{ duration: DURATION.reveal, ease: EASE.settle }}
      onAnimationComplete={onDone}
    >
      {text}
    </motion.span>
  );
}

/** If anything in the wave throws while rendering, the boundary hands over to the plain page. */
class WaveBoundary extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
