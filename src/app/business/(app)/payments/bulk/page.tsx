"use client";

/**
 * Bulk Transfer (BRD v2 §13 portal bulk payment, BRL-21, SEC-19). An initiator builds a batch from one account: they
 * upload a CSV in the template's columns (payments are never added on screen, designer 2026-12-09). It runs as three
 * steps: Upload, Review and Summary, then the code and success. On a wide screen the steps run down the left
 * (`StepRail`); narrower, the header carries `StepBar`.
 * Review Payments is read-only (designer, 2026-12-09): no cell is edited and no row removed. A payment with a problem
 * says why in the Issue column and is left out; the button says how many go on and how many are left out, Summary warns
 * how many and how much, and the batch keeps them to send later (`?from=`). Cancel clears the records, after a
 * confirmation, and returns to Upload for a new file. Summary and success are the single
 * transfer's. Model: `lib/corporate/bulk.ts`.
 */

import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { AnimatePresence, motion } from "framer-motion";
import { StepSwipe } from "@/components/ui/step-swipe";
import { DURATION, EASE, type StepDirection } from "@/lib/motion";
import {
  AlertTriangle,
  Bell,
  ChevronDown,
  Download,
  FileSpreadsheet,
  ReceiptText,
  Upload,
  X,
} from "@/components/ui/icons";
import PageHeader from "@/components/layout/PageHeader";
import ActionDock from "@/components/ui/action-dock";
import { BULK_FILE_LABELS, BULK_FILE_STATES, bulkDevGroups, bulkSnapshot, type BulkScenario } from "@/components/corporate/dev/bulk-dev";
import { RowBones } from "@/components/states/PageSkeletons";
import { StateSwitcher } from "@/components/states/StateSwitcher";
import TransactionOtpModal from "@/components/payments/TransactionOtpModal";
import { PaymentSuccessScreen } from "@/components/payments/PaymentSuccessScreen";
import { FromAccountSelector } from "@/components/payments/flows/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Modal } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ReviewSummary } from "@/components/ui/review-summary";
import { Pagination } from "@/components/ui/pagination";
import { SearchField } from "@/components/ui/search-field";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StepBar } from "@/components/ui/step-bar";
import { StepRail } from "@/components/ui/step-rail";
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { businessAccounts } from "@/lib/corporate/accounts";
import { destinationOf, findGroup, findBeneficiary, type BeneficiaryGroup } from "@/lib/corporate/beneficiaries";
import {
  bankCodesReferenceRows,
  BULK_RAILS,
  clearDraft,
  CSV_TEMPLATE_ROWS,
  duplicateOf,
  duplicateProblem,
  errorReportRows,
  FILE_NOT_CSV,
  FILE_TOO_LARGE,
  FILE_UNREADABLE,
  findBatch,
  fingerprint,
  formatSchedule,
  leftOutReportRows,
  lineErrors,
  lineIssues,
  lineWarnings,
  loadDraft,
  MAX_FILE_BYTES,
  parseCsv,
  railLabel,
  renumber,
  saveDraft,
  submitBatch,
  toDrafts,
  totals,
  verifyLineName,
  type BatchRepeatFrequency,
  type BatchSchedule,
  type BatchScheduleKind,
  type BulkBatch,
  type BulkDraft,
  type BulkLine,
  type LeftOutLine,
  type LineField,
} from "@/lib/corporate/bulk";
import { approvalPath, describePath, paymentLimitFor } from "@/lib/corporate/controls";
import { authoriseOwn, releasesOnSubmit } from "@/lib/corporate/payments";
import { canInitiate } from "@/lib/corporate/roles";
import { downloadCsv } from "@/lib/csv";
import { downloadExcelTemplate, isExcelFile, isSupportedSpreadsheet, parseExcelFile, SPREADSHEET_ACCEPT } from "@/lib/corporate/bulk-xlsx";
import { formatMoney } from "@/lib/mock-data";
import { useSession } from "@/lib/session-store";
import { cn } from "@/lib/utils";

/** A saved group as batch lines. Only approved beneficiaries go in, each on the way its bank takes. */
function groupLines(group: BeneficiaryGroup | undefined): BulkLine[] {
  const lines = (group?.members ?? []).flatMap((m) => {
    const s = findBeneficiary(m.beneficiaryId);
    if (s?.status !== "approved") return [];
    const to = destinationOf(s.bank);
    return [{ row: 0, name: s.name, bank: s.bank, sortCode: s.sortCode, account: s.account, rail: to === "bank" ? s.method || "gip" : to, amount: m.amount, reference: "" }];
  });
  return renumber(lines);
}

/** A long batch gets a search box above its amounts, and a way to see only the payments that need attention. */
const SEARCH_FROM = 8;
/** Keep DOM light on large payrolls (up to 2,000 rows). */
const PAGE_SIZE = 50;

/** Tomorrow as YYYY-MM-DD in local time. */
function tomorrowIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** The column a reason belongs to, said before the reason in the Issue column. */
const FIELD_NAME: Record<LineField, string> = {
  name: "Name",
  bank: "Bank",
  sortCode: "Branch code",
  account: "Account",
  rail: "Type",
  reference: "Reference",
  amount: "Amount",
};

const count = (n: number) => `${n} ${n === 1 ? "payment" : "payments"}`;
const records = (n: number) => `${n} ${n === 1 ? "record" : "records"}`;

/** A file on its way in: sent up, then checked, then either through or waiting on the person's answer about what failed. */
interface Intake {
  name: string;
  hash: string;
  incoming: BulkLine[];
  phase: "uploading" | "checking" | "result";
  /** Percentage complete (0–100) for the progress bar. */
  progress?: number;
  /** Number of records checked so far out of `incoming.length`. */
  checked?: number;
  mode?: "replace" | "append";
  /** Dev Mode holds a phase still so it can be looked at. */
  hold?: boolean;
}

const INTAKE_TICK_MS = 60;

/** The three steps, in order: Upload, Review and Summary (designer, 2026-12-09). */
const STEPS = [
  { id: "details", nav: "Upload", title: "Bulk Upload" },
  { id: "check", nav: "Review", title: "Review Payments" },
  { id: "review", nav: "Summary", title: "Summary" },
] as const;
type Step = (typeof STEPS)[number]["id"] | "submitted";
const ORDER: Step[] = STEPS.map((s) => s.id);

export default function BulkPaymentPage() {
  return (
    <Suspense fallback={null}>
      <BulkPayment />
    </Suspense>
  );
}

function BulkPayment() {
  // `?group=` is "Pay Group" from Beneficiaries: the batch opens filled in.
  const params = useSearchParams();
  const group = findGroup(params.get("group") ?? "");
  const onlyFailed = params.get("only") === "failed";
  // `?from=` is a batch's left-out payments (or bank-failed payments with `only=failed`), to fix and send.
  const [source] = useState(() => {
    const batch = findBatch(params.get("from") ?? "");
    if (!batch) return undefined;
    if (onlyFailed) {
      const hasFailed = batch.lines.some((l) => l.status === "failed");
      return hasFailed && !batch.failedRetriedAs ? batch : undefined;
    }
    return batch.leftOut && !batch.leftOutSentAs ? batch : undefined;
  });
  const sourceLines = useMemo(() => {
    if (!source) return [];
    if (onlyFailed) return toDrafts(source.lines.filter((l) => l.status === "failed"));
    return source.leftOut ? toDrafts(source.leftOut) : [];
  }, [source, onlyFailed]);

  const router = useRouter();
  const actor = useSession((s) => s.actor);
  const accounts = useMemo(() => (actor ? businessAccounts().filter((a) => a.status === "Active" && a.currency === "GHS") : []), [actor]);
  const limit = paymentLimitFor(actor);

  const [step, setStep] = useState<Step>(() => (source ? "check" : "details"));
  const [reached, setReached] = useState(0);
  const [dragging, setDragging] = useState(false);
  const at = ORDER.indexOf(step);
  const [swipe, setSwipe] = useState<{ at: number; dir: StepDirection }>({ at, dir: 1 });
  if (swipe.at !== at) setSwipe({ at, dir: at > swipe.at ? 1 : -1 });
  if (at > reached) setReached(at);
  const [fromId, setFromId] = useState(() => (accounts.find((a) => a.id === source?.accountId) ?? accounts[0])?.id ?? "");
  const [batchName, setBatchName] = useState(
    source ? `${source.name} (${onlyFailed ? "retry failed" : "left out"})` : (group?.name ?? ""),
  );
  const [lines, setLines] = useState<BulkLine[]>(() => (source ? sourceLines : groupLines(group)));
  const [file, setFile] = useState<{ name: string; hash: string } | null>(null);
  const [fileProblem, setFileProblem] = useState("");
  const [otpOpen, setOtpOpen] = useState(false);
  const [submitted, setSubmitted] = useState<BulkBatch | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploadMode, setUploadMode] = useState<"replace" | "append">("replace");
  const [addFileModal, setAddFileModal] = useState(false);
  const [search, setSearch] = useState("");
  const [reading, setReading] = useState(false);
  const [onlyBad, setOnlyBad] = useState(false);
  const [page, setPage] = useState(1);
  const [cancelling, setCancelling] = useState(false);
  const [intake, setIntake] = useState<Intake | null>(null);
  const [aside, setAside] = useState<LeftOutLine[]>([]);
  const [schedule, setSchedule] = useState<BatchSchedule>({ kind: "now", frequency: "Monthly" });
  const [savedDraft, setSavedDraft] = useState<BulkDraft | null>(null);
  const [draftChecked, setDraftChecked] = useState(false);

  // Check for a saved draft on first mount when starting clean.
  useEffect(() => {
    if (draftChecked) return;
    setDraftChecked(true);
    if (!source && !group) {
      setSavedDraft(loadDraft());
    }
  }, [draftChecked, source, group]);

  // Auto-save progress as a draft so leaving via an in-app sidebar link doesn't lose the batch.
  useEffect(() => {
    if (step === "submitted" || lines.length === 0 || source) return;
    saveDraft({ batchName, fromId, file, lines, aside, schedule });
  }, [step, lines, batchName, fromId, file, aside, schedule, source]);

  useEffect(() => {
    if (!intake || intake.hold || intake.phase === "result") return;
    const total = intake.incoming.length;
    const timer = window.setTimeout(() => {
      if (intake.phase === "uploading") {
        const nextPct = Math.min(100, (intake.progress ?? 0) + 12);
        if (nextPct < 40) {
          setIntake({ ...intake, progress: nextPct, checked: 0 });
        } else {
          setIntake({ ...intake, phase: "checking", progress: 40, checked: Math.max(1, Math.ceil(total * 0.1)) });
        }
        return;
      }
      const step = Math.max(1, Math.ceil(total / 14));
      const nextChecked = Math.min(total, (intake.checked ?? 0) + step);
      if (nextChecked < total) {
        const pct = Math.min(99, Math.round(40 + (nextChecked / Math.max(1, total)) * 60));
        setIntake({ ...intake, progress: pct, checked: nextChecked });
        return;
      }
      const failed = intake.incoming.filter((l) => lineErrors(l, intake.incoming).length > 0);
      if (failed.length > 0) {
        setIntake({ ...intake, phase: "result", progress: 100, checked: total });
        return;
      }
      // Nothing failed: straight on to the sheet, with no question to answer.
      setFile({ name: intake.name, hash: intake.hash });
      if (intake.mode === "append") {
        setLines((prev) => renumber([...prev, ...intake.incoming]));
      } else {
        setLines(renumber(intake.incoming));
        setAside([]);
      }
      setBatchName((prev) => prev.trim() || intake.name.replace(/\.(csv|xlsx|xls)$/i, "").replace(/[-_]+/g, " "));
      setPage(1);
      setIntake(null);
      setStep("check");
    }, INTAKE_TICK_MS);
    return () => window.clearTimeout(timer);
  }, [intake]);

  const [toolbarHeight, setToolbarHeight] = useState(0);
  const [fits, setFits] = useState(false);
  const toolbarRef = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const observer = new ResizeObserver(() => setToolbarHeight(el.offsetHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const [stuck, setStuck] = useState(false);
  const sentinelRef = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setStuck(!entry.isIntersecting), {
      root: el.closest("[data-scroll-root]"),
      rootMargin: "-49px 0px 0px 0px",
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const unsent = lines.length > 0 && step !== "submitted";
  useEffect(() => {
    if (!unsent) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsent]);

  const sheetRef = useCallback((el: HTMLDivElement | null) => {
    const table = el?.querySelector("table");
    if (!el || !table) return;
    const observer = new ResizeObserver(() => setFits(table.offsetWidth <= el.clientWidth));
    observer.observe(el);
    observer.observe(table);
    return () => observer.disconnect();
  }, []);

  // Dev Mode: put the whole screen into one state.
  const [scenario, setScenario] = useState<BulkScenario>("empty");
  const showScenario = useCallback(
    (id: string) => {
      const next = bulkSnapshot(id as BulkScenario, accounts, limit);
      setScenario(id as BulkScenario);
      setFromId(next.fromId);
      setBatchName(next.batchName);
      setLines(next.lines);
      setFileProblem(next.fileProblem);
      setReading(next.reading);
      setFile(null);
      setSearch("");
      setOnlyBad(false);
      setPage(1);
      setAside([]);
      setSchedule(
        next.scheduled
          ? { kind: "repeat", frequency: "Monthly", startDate: tomorrowIso(), status: "active" }
          : { kind: "now", frequency: "Monthly" },
      );
      setIntake(
        next.intake
          ? {
              name: "August_Salary.csv",
              hash: "",
              incoming: next.intake.lines,
              phase: next.intake.phase,
              progress: next.intake.phase === "uploading" ? 28 : next.intake.phase === "checking" ? 72 : 100,
              checked:
                next.intake.phase === "uploading"
                  ? 0
                  : next.intake.phase === "checking"
                    ? Math.max(1, Math.round(next.intake.lines.length * 0.6))
                    : next.intake.lines.length,
              hold: true,
            }
          : null,
      );
      setOtpOpen(false);
      setSubmitted(
        next.outcome
          ? {
              id: "batch-0090",
              name: next.batchName,
              accountId: next.fromId,
              submittedBy: "",
              submittedAt: "",
              status: next.outcome,
              lines: next.lines.map((l) => ({ ...l, status: "waiting" })),
            }
          : null,
      );
      setStep(next.step);
      setReached(Math.max(0, ORDER.indexOf(next.step)));
    },
    [accounts, limit],
  );
  const devGroups = useMemo(() => bulkDevGroups(scenario, showScenario), [scenario, showScenario]);
  const dev = (
    <StateSwitcher
      section="Bulk Upload"
      label="File"
      states={BULK_FILE_STATES}
      labels={BULK_FILE_LABELS}
      value={scenario}
      onChange={showScenario}
      groups={devGroups}
    />
  );

  const from = accounts.find((a) => a.id === fromId);
  const checked = useMemo(
    () =>
      lines.map((l) => {
        const issues = lineIssues(l, lines);
        const warnings = lineWarnings(l, lines);
        const nameCheck = verifyLineName(l);
        return { line: l, issues, warnings, nameCheck, errors: issues.map((i) => i.message) };
      }),
    [lines],
  );
  const showIssues = checked.some((c) => c.errors.length > 0 || c.warnings.length > 0);
  const needAttention = checked.filter((c) => c.errors.length > 0).length;
  const readyChecked = checked.filter((c) => c.errors.length === 0);
  const ready = useMemo(() => renumber(readyChecked.map((c) => c.line)), [readyChecked]);
  const nameMismatches = readyChecked.filter((c) => c.nameCheck.status === "mismatch").length;
  const leftOut: LeftOutLine[] = useMemo(
    () => [...aside, ...checked.filter((c) => c.errors.length > 0).map((c) => ({ ...c.line, problem: c.errors.join(" ") }))],
    [aside, checked],
  );
  const leftOutAmount = totals(leftOut).amount;
  const sum = totals(ready);
  const byRail = BULK_RAILS.map((r) => ({ r, n: ready.filter((l) => l.rail === r).length })).filter((x) => x.n > 0);
  const overLimit = limit !== undefined && sum.amount > limit;
  const ownRelease = releasesOnSubmit(actor, sum.amount, from?.id);
  const overBalance = from ? sum.debit > from.available : false;

  const scheduleProblem =
    schedule.kind === "later" && (!schedule.startDate || !schedule.startTime)
      ? "Choose the date and time to send this batch."
      : schedule.kind === "repeat" && !schedule.startDate
        ? "Choose the start date for this repeating batch."
        : "";

  const sheetBlocked = lines.length === 0 ? "" : ready.length === 0 ? "None of these payments can be sent. Cancel to upload a corrected file." : "";
  const payBlocked = !from
    ? "Choose the account to pay from."
    : scheduleProblem
      ? scheduleProblem
      : overLimit && limit !== undefined
        ? `Above your limit of ${formatMoney(limit, "GHS", true)}.`
        : overBalance && schedule.kind === "now"
          ? "More than the account has available."
          : "";

  const name = batchName.trim() || group?.name || `Bulk payments, ${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`;

  /* ── The steps ───────────────────────────────────────────────────────────── */
  const open = lines.length === 0 ? 0 : sheetBlocked ? 1 : 2;
  const reachable = Math.max(Math.min(reached, open), at);
  const goTo = (i: number) => {
    if (i <= reachable) setStep(ORDER[i]);
  };
  const previous = at > 0 ? () => setStep(ORDER[at - 1]) : undefined;
  const leaveSheet = step === "check" ? () => setCancelling(true) : previous;
  const previousButton = previous && (
    <Button variant="outline" size="xl" onClick={previous} className="flex-1 sm:min-w-40 sm:flex-none">
      Previous
    </Button>
  );

  const DOCK_WIDE = "max-w-[1440px] xl:pl-52";
  const DOCK_NARROW = "max-w-[584px] sm:max-w-[608px] lg:max-w-[640px]";
  const dockSpacer = <div aria-hidden="true" className="h-40 shrink-0 sm:h-28" />;

  const frame = (content: ReactNode, wide = false, headerAction?: ReactNode) => {
    const head = STEPS[at];
    return (
      <div className="relative w-full">
        <div className="absolute inset-y-0 left-0 hidden w-32 xl:block">
          <StepRail steps={STEPS.map((s) => s.nav)} current={at} reached={reachable} onGoTo={goTo} className="sticky top-0 pt-[calc(var(--spacing)*9+var(--page-header-gap)+var(--spacing)*1.5)]" />
        </div>
        {dev}
        <StepSwipe stepKey={step} direction={swipe.dir} className={cn("mx-auto flex w-full min-w-0 flex-col gap-5", wide ? "xl:pl-[168px]" : "max-w-[560px]")}>
          <StepBar current={at + 1} total={STEPS.length} className="mb-3 w-full xl:hidden" />
          <PageHeader
            title={head.title}
            backTo={
              at === 0
                ? { href: "/business/overview", label: "Home" }
                : leaveSheet
                  ? { href: "/business/payments/bulk", label: STEPS[at - 1].title, onClick: leaveSheet }
                  : intake
                    ? { href: "/business/payments/bulk", label: "Upload", onClick: () => setIntake(null) }
                    : { href: "/business/payments", label: "Send & Pay" }
            }
            actions={headerAction}
          />
          {content}
        </StepSwipe>
      </div>
    );
  };

  if (actor && !canInitiate(actor)) {
    return (
      <div className="mx-auto flex w-full max-w-[640px] flex-col gap-6">
        <PageHeader title="Bulk Upload" backTo={{ href: "/business/overview", label: "Home" }} />
        <p className="text-body text-muted-foreground">Payments are prepared by initiators. You authorise them in Tasks.</p>
      </div>
    );
  }

  async function onFile(f: File, mode: "replace" | "append" = "replace") {
    setFileProblem("");
    if (!isSupportedSpreadsheet(f.name)) {
      setFileProblem(FILE_NOT_CSV);
      return;
    }
    if (f.size > MAX_FILE_BYTES) {
      setFileProblem(FILE_TOO_LARGE);
      return;
    }
    const stop = (problem: string) => {
      setFileProblem(problem);
      setIntake(null);
    };
    setIntake({ name: f.name, hash: "", incoming: [], phase: "uploading", mode, hold: true });

    if (isExcelFile(f.name)) {
      const parsed = await parseExcelFile(f).catch(() => null);
      if (!parsed) return stop(FILE_UNREADABLE);
      if ("problem" in parsed) return stop(parsed.problem);
      const earlier = duplicateOf(parsed.hash);
      if (earlier) return stop(duplicateProblem(earlier));
      setIntake({ name: f.name, hash: parsed.hash, incoming: parsed.lines, phase: "uploading", mode });
      return;
    }

    const text = await f.text().catch(() => null);
    if (text === null) return stop(FILE_UNREADABLE);
    const hash = fingerprint(text);
    const earlier = duplicateOf(hash);
    if (earlier) return stop(duplicateProblem(earlier));
    const parsed = parseCsv(text);
    if ("problem" in parsed) return stop(parsed.problem);
    setIntake({ name: f.name, hash, incoming: parsed.lines, phase: "uploading", mode });
  }

  function downloadLeftOut() {
    if (leftOut.length === 0) return;
    downloadCsv("failed-records.csv", leftOutReportRows(leftOut));
  }

  function resumeDraft() {
    if (!savedDraft) return;
    setFromId(accounts.some((a) => a.id === savedDraft.fromId) ? savedDraft.fromId : (accounts[0]?.id ?? ""));
    setBatchName(savedDraft.batchName);
    setFile(savedDraft.file);
    setLines(savedDraft.lines);
    setAside(savedDraft.aside ?? []);
    if (savedDraft.schedule) setSchedule(savedDraft.schedule);
    setSavedDraft(null);
    setPage(1);
    setStep("check");
    toast.success("Draft restored.");
  }

  function discardDraft() {
    clearDraft();
    setSavedDraft(null);
    toast.success("Draft discarded.");
  }

  /* ── Submitted ────────────────────────────────────────────────────────────── */
  if (step === "submitted" && submitted) {
    const released = submitted.status === "released";
    const what = `${count(submitted.lines.length)}, ${formatMoney(totals(submitted.lines).amount, "GHS", true)}`;
    const notSent = submitted.leftOut ? ` ${count(submitted.leftOut.length)} left out.` : "";
    const timing = submitted.schedule && submitted.schedule.kind !== "now" ? ` Scheduled: ${formatSchedule(submitted.schedule)}.` : "";
    const openBatch = () => router.push(`/business/payments/bulk/${submitted.id}`);
    return (
      <>
        {dev}
        <PaymentSuccessScreen
          title={released ? "Batch on its way" : "Submitted for approval"}
          message={(released ? `${what} from ${from?.name ?? "your account"}.` : `${what} waiting for ${describePath(approvalPath(actor?.name))}.`) + timing + notSent}
          showSaveBeneficiary={false}
          customActionCards={[
            { id: "feedback", label: "Share Feedback", icon: Bell },
            { id: "view", label: "View Batch", icon: ReceiptText, onClick: openBatch },
          ]}
          onSecondaryAction={() => {
            setSubmitted(null);
            setLines([]);
            setBatchName("");
            setFile(null);
            setAside([]);
            setSchedule({ kind: "now", frequency: "Monthly" });
            setIntake(null);
            setReached(0);
            setStep("details");
          }}
          secondaryActionLabel="Send another"
          onPrimaryAction={() => router.push("/business/overview")}
          primaryActionLabel="Back to Home"
        />
      </>
    );
  }

  /* ── Summary ──────────────────────────────────────────────────────────────── */
  if (step === "review" && from) {
    return frame(
      <>
        <FromAccountSelector accounts={accounts} value={fromId} onChange={setFromId} />

        <Field label="Batch Name" htmlFor="bulk-batch-name">
          <Input
            id="bulk-batch-name"
            value={batchName}
            onChange={(e) => setBatchName(e.target.value)}
            placeholder="For example, October payroll"
            className="h-(--control-xl) rounded-xl bg-field px-3 text-body text-foreground"
          />
        </Field>

        {/* When step: send immediately, on a specific date/time, or repeat on a schedule. */}
        <div className="flex flex-col gap-3">
          <span className="text-caption font-medium text-foreground">When</span>
          <SegmentedControl
            options={[
              { value: "now", label: "Now" },
              { value: "later", label: "On a Date" },
              { value: "repeat", label: "Repeat" },
            ]}
            value={schedule.kind}
            onChange={(v) => {
              const kind = v as BatchScheduleKind;
              setSchedule((prev) => ({
                ...prev,
                kind,
                startDate: kind === "now" ? "" : prev.startDate,
                startTime: kind === "later" ? prev.startTime : "",
                frequency: prev.frequency ?? "Monthly",
              }));
            }}
            aria-label="When to send this batch"
            fullWidth
          />
          {schedule.kind === "later" && (
            <div className="grid grid-cols-1 gap-3 rounded-2xl border border-border bg-card p-3 sm:grid-cols-2">
              <Field label="Date">
                <DatePicker
                  value={schedule.startDate ?? ""}
                  placeholder="Pick a date"
                  min={tomorrowIso()}
                  onChange={(startDate) => setSchedule((prev) => ({ ...prev, startDate }))}
                  className="tabular h-(--control-xl) rounded-xl bg-field px-3 text-body text-foreground"
                />
              </Field>
              <Field label="Time" htmlFor="bulk-schedule-time">
                <Input
                  id="bulk-schedule-time"
                  type="time"
                  step={60}
                  value={schedule.startTime ?? ""}
                  onChange={(e) => setSchedule((prev) => ({ ...prev, startTime: e.target.value }))}
                  className="tabular h-(--control-xl) rounded-xl bg-field px-3 text-body text-foreground"
                />
              </Field>
            </div>
          )}
          {schedule.kind === "repeat" && (
            <div className="grid grid-cols-1 gap-3 rounded-2xl border border-border bg-card p-3 sm:grid-cols-3">
              <Field label="Frequency">
                <Select
                  value={schedule.frequency ?? "Monthly"}
                  onValueChange={(v) => setSchedule((prev) => ({ ...prev, frequency: v as BatchRepeatFrequency }))}
                >
                  <SelectTrigger size="md" className="h-(--control-xl) w-full rounded-xl bg-field">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Weekly">Weekly</SelectItem>
                    <SelectItem value="Monthly">Monthly</SelectItem>
                    <SelectItem value="Quarterly">Quarterly</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Start Date">
                <DatePicker
                  value={schedule.startDate ?? ""}
                  placeholder="Pick a date"
                  min={tomorrowIso()}
                  onChange={(startDate) => setSchedule((prev) => ({ ...prev, startDate }))}
                  className="tabular h-(--control-xl) rounded-xl bg-field px-3 text-body text-foreground"
                />
              </Field>
              <Field label="End Date" optional>
                <DatePicker
                  value={schedule.endDate ?? ""}
                  placeholder="No end date"
                  min={schedule.startDate || tomorrowIso()}
                  onChange={(endDate) => setSchedule((prev) => ({ ...prev, endDate }))}
                  className="tabular h-(--control-xl) rounded-xl bg-field px-3 text-body text-foreground"
                />
              </Field>
            </div>
          )}
        </div>

        <ReviewSummary
          details={[
            { label: "From", value: `${from.name} (•••• ${from.number.replace(/\s/g, "").slice(-4)})` },
            { label: "Batch", value: name },
            { label: "When", value: formatSchedule(schedule) },
            { label: "Payments", value: String(ready.length), tabular: true },
            { label: "Payment Method", value: byRail.map(({ r, n }) => `${n} ${railLabel(r)}`).join(" · ") },
          ]}
          breakdown={[
            { label: "Transfer Amount", value: formatMoney(sum.amount, "GHS", true), tabular: true },
            ...(sum.fees > 0 ? [{ label: "Fees", value: formatMoney(sum.fees, "GHS", true), tabular: true }] : []),
          ]}
          total={formatMoney(sum.debit, "GHS", true)}
          totalLabel={ownRelease ? "Total Debit" : "Total Once Approved"}
        />

        {nameMismatches > 0 && (
          <p className="flex items-start gap-3 rounded-2xl bg-warning/10 p-4 text-body text-warning-text">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              {`${count(nameMismatches)} ${nameMismatches === 1 ? "has a name that does" : "have names that do"} not match the bank's record. Confirm the account numbers before submitting.`}
            </span>
          </p>
        )}

        {leftOut.length > 0 && (
          <div className="flex flex-col gap-2 rounded-2xl bg-warning/10 p-4 text-body text-warning-text">
            <p className="flex items-start gap-3">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span className="tabular">{`${count(leftOut.length)} left out, ${formatMoney(leftOutAmount, "GHS", true)}. You can send them later from the batch.`}</span>
            </p>
            <button
              type="button"
              onClick={downloadLeftOut}
              className="ml-7 cursor-pointer self-start text-body text-foreground underline underline-offset-4 transition-colors duration-hover hover:text-muted-foreground"
            >
              Download failed records
            </button>
          </div>
        )}

        {ownRelease && <p className="px-3 text-center text-caption text-muted-foreground">You are also authorising this batch.</p>}

        <ActionDock
          docked
          width={DOCK_NARROW}
          start={previousButton}
          end={
            <Button size="xl" className="flex-1 sm:min-w-40 sm:flex-none" disabled={Boolean(payBlocked)} onClick={() => setOtpOpen(true)}>
              {ownRelease ? "Pay Batch" : "Submit for Approval"}
            </Button>
          }
          below={payBlocked && <p className="text-right text-caption text-muted-foreground">{payBlocked}</p>}
        />
        {dockSpacer}
        <TransactionOtpModal
          open={otpOpen}
          onOpenChange={setOtpOpen}
          title="Confirm With Your Code"
          onSuccess={() => {
            setOtpOpen(false);
            if (!actor) return;
            const batch = submitBatch({
              name,
              accountId: from.id,
              lines: ready,
              leftOut,
              follows: source && !onlyFailed ? source.id : undefined,
              followsFailed: source && onlyFailed ? source.id : undefined,
              schedule,
              submittedBy: actor.name,
              fileName: file?.name,
              fileHash: file?.hash,
            });
            clearDraft();
            if (ownRelease && batch.approvalId) authoriseOwn(batch.approvalId, actor.name);
            setSubmitted(batch);
            setStep("submitted");
          }}
        />
      </>,
    );
  }

  /* ── Upload and Review ────────────────────────────────────────────────────── */
  const triggerUpload = (mode: "replace" | "append" = "replace") => {
    setUploadMode(mode);
    fileInput.current?.click();
  };
  const downloadTemplate = () => downloadCsv("bulk-payments-template.csv", CSV_TEMPLATE_ROWS);
  const downloadBankCodes = () => downloadCsv("gcb-bank-branch-codes.csv", bankCodesReferenceRows());
  const query = search.trim().toLowerCase();
  const long = lines.length > SEARCH_FROM;
  const filtering = onlyBad && needAttention > 0;
  const visible = checked.filter(
    (c) =>
      (!filtering || c.errors.length > 0) &&
      (!query ||
        c.line.name.toLowerCase().includes(query) ||
        c.line.account.includes(query) ||
        c.line.reference.toLowerCase().includes(query)),
  );
  const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const pageRows = visible.slice(pageStart, pageStart + PAGE_SIZE);
  const checking = step === "check" && lines.length > 0;
  if (step === "check" && lines.length === 0 && !reading) setStep("details");

  function cancelUpload() {
    setCancelling(false);
    setLines([]);
    setFile(null);
    setAside([]);
    setBatchName("");
    setSchedule({ kind: "now", frequency: "Monthly" });
    setPage(1);
    clearDraft();
    setReached(0);
    setStep("details");
  }

  function clearPayments() {
    const before = { lines, file, aside };
    setLines([]);
    setFile(null);
    setAside([]);
    clearDraft();
    toast.success(`${count(before.lines.length)} removed.`, {
      id: "bulk-cleared",
      action: {
        label: "Undo",
        onClick: () => {
          setLines(before.lines);
          setFile(before.file);
          setAside(before.aside);
        },
      },
    });
  }

  const intakeFailed = intake ? intake.incoming.filter((l) => lineErrors(l, intake.incoming).length > 0) : [];
  const intakePassed = intake ? intake.incoming.filter((l) => !intakeFailed.includes(l)) : [];
  function proceedWithPassed() {
    if (!intake) return;
    const failed = intake.incoming
      .map((l) => ({ l, errors: lineErrors(l, intake.incoming) }))
      .filter((x) => x.errors.length > 0)
      .map(({ l, errors }): LeftOutLine => ({ ...l, problem: errors.join(" ") }));
    setFile({ name: intake.name, hash: intake.hash });
    if (intake.mode === "append") {
      setLines((prev) => renumber([...prev, ...intakePassed]));
      setAside((prev) => [...prev, ...failed]);
    } else {
      setLines(renumber(intakePassed));
      setAside(failed);
    }
    if (!batchName.trim()) setBatchName(intake.name.replace(/\.(csv|xlsx|xls)$/i, "").replace(/[-_]+/g, " "));
    setPage(1);
    setIntake(null);
    setStep("check");
  }

  const skeleton = (
    <div role="status" aria-busy="true">
      <span className="sr-only">Reading the file</span>
      <RowBones rows={4} />
    </div>
  );

  const overlays = (
    <>
      <input
        ref={fileInput}
        type="file"
        accept={SPREADSHEET_ACCEPT}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void onFile(f, uploadMode);
          e.target.value = "";
        }}
      />

      <Modal
        open={cancelling}
        onOpenChange={setCancelling}
        title="Cancel This Upload?"
        footer={
          <div className="flex w-full gap-3">
            <Button size="xl" variant="outline" className="flex-1" onClick={() => setCancelling(false)}>
              Keep Records
            </Button>
            <Button size="xl" className="flex-1" onClick={cancelUpload}>
              Clear Records
            </Button>
          </div>
        }
      >
        <p className="text-body leading-relaxed text-muted-foreground">
          The {count(lines.length)} you uploaded will be cleared so you can upload a new file. Would you like to clear the records?
        </p>
      </Modal>

      <Modal
        open={addFileModal}
        onOpenChange={setAddFileModal}
        title="Upload Another CSV"
        footer={
          <div className="flex w-full flex-col gap-3 sm:flex-row">
            <Button
              size="xl"
              variant="outline"
              className="flex-1"
              onClick={() => {
                setAddFileModal(false);
                triggerUpload("replace");
              }}
            >
              Replace Current File
            </Button>
            <Button
              size="xl"
              className="flex-1"
              onClick={() => {
                setAddFileModal(false);
                triggerUpload("append");
              }}
            >
              Append Payments
            </Button>
          </div>
        }
      >
        <p className="text-body leading-relaxed text-muted-foreground">
          Replace all {count(lines.length)} currently loaded, or add the new CSV’s payments onto this batch.
        </p>
      </Modal>
    </>
  );

  if (checking) {
    const sheetHeaderActions = (
      <div className="flex items-center gap-2">
        {leftOut.length > 0 && (
          <Button variant="outline" size="md" onClick={downloadLeftOut}>
            <Download size={15} aria-hidden="true" />
            Failed CSV ({leftOut.length})
          </Button>
        )}
        <Button variant="outline" size="md" onClick={() => setAddFileModal(true)}>
          <Upload size={15} aria-hidden="true" />
          Add or Replace
        </Button>
      </div>
    );
    const showSheetControls = needAttention > 0 || filtering || long;
    return frame(
      <>
        <div className="flex flex-col">
          <div ref={sentinelRef} aria-hidden="true" className="h-px" />
          <div
            ref={toolbarRef}
            className={cn(
              "sticky top-0 z-10 -mx-2 flex flex-col gap-3 px-2 py-3",
              stuck && "bg-[var(--shell-header)] backdrop-blur-xl backdrop-saturate-150",
            )}
          >
            <div className="flex flex-wrap items-end justify-between gap-3">
              <span className="flex min-w-0 flex-col gap-0.5">
                {file && <span className="truncate text-caption text-muted-foreground">{file.name}</span>}
                <span className="tabular text-body font-medium text-foreground">
                  Total Records: {lines.length}
                  {byRail.length > 0 && (
                    <span className="ml-2 font-normal text-caption text-muted-foreground">
                      {byRail.map(({ r, n }) => `${n} ${railLabel(r)}`).join(" · ")}
                    </span>
                  )}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-0.5">
                <span className="text-caption text-muted-foreground">
                  {sum.fees > 0 ? `Fees ${formatMoney(sum.fees, "GHS", true)} · Total Debit` : "Bulk Amount"}
                </span>
                <span className="tabular text-body font-medium text-foreground">
                  {formatMoney(sum.fees > 0 ? sum.debit : sum.amount, "GHS", true)}
                </span>
              </span>
            </div>

            {fileProblem && (
              <p role="alert" className="text-body text-destructive-text">
                {fileProblem}
              </p>
            )}

            {showSheetControls && (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                {(needAttention > 0 || filtering) && (
                  <div className="sm:w-80 sm:shrink-0">
                    <SegmentedControl
                      options={[
                        { value: "all", label: "All", count: lines.length },
                        { value: "bad", label: "Needs Attention", count: needAttention, alert: needAttention > 0 },
                      ]}
                      value={filtering ? "bad" : "all"}
                      onChange={(v) => {
                        setOnlyBad(v === "bad");
                        setPage(1);
                      }}
                      aria-label="Which payments to show"
                      fullWidth
                    />
                  </div>
                )}
                {long && (
                  <SearchField
                    value={search}
                    onChange={(v) => {
                      setSearch(v);
                      setPage(1);
                    }}
                    placeholder="Search name, account or reference"
                  />
                )}
              </div>
            )}
          </div>

          {reading ? (
            skeleton
          ) : (
            <TableCard ref={sheetRef} className={cn("overflow-clip", fits && "[&_[data-slot=table-container]]:overflow-visible")}>
              <Table
                className={cn(
                  "min-w-[720px] border-collapse",
                  "[&_td]:border-r [&_td]:border-border [&_td]:py-3 [&_td:last-child]:border-r-0",
                  "[&_th]:border-r [&_th]:border-border [&_th]:py-3 [&_th:last-child]:border-r-0",
                  "[&_td:focus-within]:outline-2 [&_td:focus-within]:-outline-offset-2 [&_td:focus-within]:outline-[var(--active-border)]",
                  "[&_td:first-child]:text-center",
                )}
              >
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    {["#", "Name", "Bank", "Branch Code", "Account", "Type", "Reference", "Amount (GHS)", ...(showIssues ? ["Issue"] : [])].map((heading, i) => (
                      <TableHead
                        key={heading}
                        style={{ top: toolbarHeight }}
                        className={cn(
                          "shadow-[inset_0_-1px_0_var(--border)]",
                          fits && "sticky z-[9]",
                          i === 0 && "w-10",
                          i > 0 && "px-3",
                          heading === "Amount (GHS)" && "text-right",
                          heading === "Issue" && "w-56",
                        )}
                      >
                        {heading}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageRows.map(({ line, issues, warnings, nameCheck }) => (
                    <TableRow key={line.row} className={issues.length > 0 ? "bg-destructive/5 hover:bg-destructive/8" : ""}>
                      <TableCell className={cn("tabular text-caption", issues.length > 0 ? "font-medium text-destructive-text" : "text-muted-foreground")}>{line.row}</TableCell>
                      <TableCell className="min-w-[140px] max-w-[200px] whitespace-normal px-3">
                        <div className="flex flex-col gap-1">
                          <span className="truncate">{line.name}</span>
                          {nameCheck.status === "mismatch" && (
                            <Badge variant="warning" title={`Bank record: ${nameCheck.resolvedName}`}>
                              Bank: {nameCheck.resolvedName}
                            </Badge>
                          )}
                          {nameCheck.status === "unverified" && (
                            <Badge variant="secondary">Not verified</Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="min-w-[130px] max-w-[200px] truncate px-3">{line.bank}</TableCell>
                      <TableCell className="tabular px-3">{line.sortCode}</TableCell>
                      <TableCell className="tabular min-w-[132px] px-3">{line.account}</TableCell>
                      <TableCell className="px-3">{railLabel(line.rail)}</TableCell>
                      <TableCell className="min-w-[110px] max-w-[140px] truncate px-3">{line.reference}</TableCell>
                      <TableCell className="tabular min-w-[112px] px-3 text-right">
                        {line.rawAmount ? line.rawAmount : line.amount.toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </TableCell>
                      {showIssues && (
                        <TableCell className="whitespace-normal px-3">
                          <ul className="flex flex-col gap-0.5">
                            {issues.map((i) => (
                              <li key={i.field + i.short} title={i.message} className="text-caption text-destructive-text">
                                {FIELD_NAME[i.field]}: {i.short}
                              </li>
                            ))}
                            {warnings.map((w) => (
                              <li key={w.field + w.short} title={w.message} className="text-caption text-warning-text">
                                {FIELD_NAME[w.field]}: {w.short}
                              </li>
                            ))}
                          </ul>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                  {pageRows.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={showIssues ? 9 : 8} className="text-muted-foreground">
                        No payment matches that.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableCard>
          )}

          <Pagination
            page={safePage}
            pageSize={PAGE_SIZE}
            total={visible.length}
            onPageChange={setPage}
            className="mt-3"
          />
        </div>

        <ActionDock
          docked
          width={DOCK_WIDE}
          start={
            <Button variant="outline" size="xl" onClick={() => setCancelling(true)} className="flex-1 sm:min-w-40 sm:flex-none">
              Cancel
            </Button>
          }
          end={
            <Button size="xl" variant={needAttention > ready.length ? "outline" : "default"} disabled={Boolean(sheetBlocked) || reading} onClick={() => setStep("review")}>
              {needAttention > 0 && ready.length > 0 ? `Continue with ${ready.length}, Leave Out ${needAttention}` : "Continue to Summary"}
            </Button>
          }
          below={sheetBlocked && <p className="text-right text-caption text-muted-foreground">{sheetBlocked}</p>}
        />
        {dockSpacer}
        {overlays}
      </>,
      true,
      sheetHeaderActions,
    );
  }

  /* ── Upload ───────────────────────────────────────────────────────────────── */
  const pastBatchesAction =
    !intake && lines.length === 0 ? (
      <Button variant="outline" size="md" nativeButton={false} render={<Link href="/business/payments/bulk/history" />}>
        Past Batches
      </Button>
    ) : undefined;
  return frame(
    <>
      {savedDraft && lines.length === 0 && !intake && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="truncate text-body font-medium text-foreground">{savedDraft.batchName || savedDraft.file?.name || "Saved draft"}</span>
            <span className="tabular text-caption text-muted-foreground">
              {`${count(savedDraft.lines.length)} · ${formatMoney(totals(savedDraft.lines).amount, "GHS", true)}`}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="outline" size="sm" onClick={discardDraft}>
              Discard
            </Button>
            <Button size="sm" onClick={resumeDraft}>
              Resume Draft
            </Button>
          </div>
        </div>
      )}

      <form
        id="bulk-details"
        onSubmit={(e) => {
          e.preventDefault();
          if (lines.length > 0 && !reading && !intake) setStep("check");
        }}
        className="flex flex-col gap-5"
      >
        <div className="flex flex-col gap-3">
          <div
            className={cn(
              "flex min-h-60 w-full rounded-2xl border border-dashed transition-colors duration-hover",
              lines.length === 0 && !intake
                ? dragging
                  ? "border-primary bg-primary/10"
                  : "border-muted-foreground/60 bg-muted/30 hover:border-foreground hover:bg-muted/50"
                : "border-muted-foreground/60 bg-muted/30",
            )}
            {...(lines.length === 0 &&
              !intake && {
                onDragOver: (e: React.DragEvent) => {
                  e.preventDefault();
                  setDragging(true);
                },
                onDragLeave: () => setDragging(false),
                onDrop: (e: React.DragEvent) => {
                  e.preventDefault();
                  setDragging(false);
                  const dropped = e.dataTransfer.files[0];
                  if (dropped) void onFile(dropped, "replace");
                },
              })}
          >
            <AnimatePresence mode="wait">
              {intake ? (
                <motion.div
                  key="intake"
                  className="flex w-full flex-col items-center justify-center gap-4 px-6 py-10 text-center"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: DURATION.hover, ease: EASE.standard }}
                >
                  <span aria-hidden="true" className="flex size-10 items-center justify-center rounded-lg bg-muted text-foreground">
                    <FileSpreadsheet size={18} />
                  </span>
                  <span className="max-w-full truncate text-body font-medium text-foreground" title={intake.name}>
                    {intake.name}
                  </span>
                  {intake.phase === "result" ? (
                    <div role="alert" className="flex flex-col items-center gap-3">
                      <p className="tabular rounded-lg bg-destructive/5 px-3 py-2 text-body text-destructive-text">
                        {intakePassed.length === 0
                          ? `None of the ${records(intakeFailed.length)} passed the checks`
                          : `${records(intakeFailed.length)} failed ${intakeFailed.every((l) => lineIssues(l, intake.incoming).every((i) => i.field === "account" || i.field === "bank")) ? "the wallet or account number check" : "the checks"}`}
                      </p>
                      <p className="tabular text-body text-foreground">
                        {intakePassed.length === 0
                          ? "Download them, fix them and upload the file again."
                          : `Continue with the remaining ${records(intakePassed.length)}? The others stay out of this batch, and you can send them later from it.`}
                      </p>
                    </div>
                  ) : (() => {
                    const total = intake.incoming.length;
                    const pct = Math.min(100, Math.max(0, Math.round(intake.progress ?? (intake.phase === "uploading" ? 18 : 65))));
                    const done = Math.min(total, intake.checked ?? 0);
                    return (
                      <div className="flex w-full max-w-80 flex-col gap-2">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-body text-muted-foreground">
                            {intake.phase === "uploading" ? "Uploading file…" : "Checking payments…"}
                          </span>
                          <span className="tabular text-body font-medium text-foreground">{`${pct}%`}</span>
                        </div>
                        <div
                          role="progressbar"
                          aria-valuenow={pct}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label={intake.phase === "uploading" ? "Uploading file" : "Checking payments"}
                          className="h-2 w-full overflow-hidden rounded-full bg-muted"
                        >
                          <motion.div
                            className="h-full rounded-full bg-primary"
                            initial={{ width: "4%" }}
                            animate={{ width: `${pct}%` }}
                            transition={{ duration: DURATION.hover, ease: EASE.settle }}
                          />
                        </div>
                        <span className="tabular text-caption text-muted-foreground">
                          {total > 0
                            ? `${done.toLocaleString("en-GH")} of ${total.toLocaleString("en-GH")} ${total === 1 ? "record" : "records"} checked`
                            : "Reading file…"}
                        </span>
                      </div>
                    );
                  })()}
                </motion.div>
              ) : lines.length === 0 ? (
                <motion.div
                  key="empty"
                  className="flex w-full"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: DURATION.hover, ease: EASE.standard }}
                >
                  <button
                    type="button"
                    onClick={() => triggerUpload("replace")}
                    className="flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl px-6 py-14 text-center focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <span className="mb-1 flex size-10 items-center justify-center rounded-lg bg-muted text-foreground">
                      <Upload size={18} aria-hidden="true" />
                    </span>
                    <span className="text-body font-medium text-foreground">Upload File</span>
                    <span className="text-caption text-muted-foreground">CSV or .xlsx · up to 5 MB</span>
                  </button>
                </motion.div>
              ) : (
                <motion.div
                  key="card"
                  className="flex w-full items-center p-6"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: DURATION.reveal, ease: EASE.settle }}
                >
                  <div className="flex w-full items-center gap-3 rounded-xl border border-border bg-background p-4 shadow-[0_1px_2px_color-mix(in_srgb,var(--black)_5%,transparent),0_6px_14px_-4px_color-mix(in_srgb,var(--black)_8%,transparent),0_16px_32px_-8px_color-mix(in_srgb,var(--black)_8%,transparent)]">
                    <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                      {file ? <FileSpreadsheet size={18} /> : <ReceiptText size={18} />}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-body font-medium text-foreground" title={file?.name}>
                      {file ? file.name : `${count(lines.length)}, ${formatMoney(totals(lines).amount, "GHS", true)}`}
                    </span>
                    <Button variant="ghost" size="md" aria-label="Remove" title="Remove" onClick={clearPayments} className="aspect-square shrink-0 px-0">
                      <X size={16} aria-hidden="true" />
                    </Button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          {lines.length === 0 && fileProblem && (
            <p role="alert" className="text-body text-destructive-text">
              {fileProblem}
            </p>
          )}
          {!intake && (
            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
              {lines.length === 0 && (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button variant="outline" size="md" className="gap-2">
                        <Download size={15} aria-hidden="true" className="text-muted-foreground" />
                        <span>Download template</span>
                        <ChevronDown size={14} aria-hidden="true" className="text-muted-foreground" />
                      </Button>
                    }
                  />
                  <DropdownMenuContent align="center" sideOffset={6} className="w-56">
                    <DropdownMenuItem onClick={downloadTemplate} className="cursor-pointer">
                      CSV template
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => void downloadExcelTemplate()} className="cursor-pointer">
                      Excel template
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={downloadBankCodes} className="cursor-pointer">
                      Bank &amp; branch codes
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          )}
        </div>
      </form>

      <ActionDock
        docked
        width={DOCK_NARROW}
        start={intake?.phase === "result" ? undefined : previousButton}
        end={
          intake?.phase === "result" ? (
            <div className="flex flex-1 gap-3 sm:flex-none">
              <Button
                size="xl"
                variant={intakePassed.length === 0 ? "default" : "outline"}
                className="flex-1 sm:flex-none"
                onClick={() => downloadCsv("failed-records.csv", errorReportRows(intake.incoming))}
              >
                Download Failed Records
              </Button>
              {intakePassed.length > 0 && (
                <Button size="xl" className="flex-1 sm:flex-none" onClick={proceedWithPassed}>
                  Proceed with Passed Records
                </Button>
              )}
            </div>
          ) : (
            <Button type="submit" form="bulk-details" size="xl" disabled={lines.length === 0 || Boolean(intake) || reading} className="flex-1 sm:min-w-40 sm:flex-none">
              {lines.length === 0 ? "Upload a File" : "Review Payments"}
            </Button>
          )
        }
      />
      {dockSpacer}

      {overlays}
    </>,
    false,
    pastBatchesAction,
  );
}
