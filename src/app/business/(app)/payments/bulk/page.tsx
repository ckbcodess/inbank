"use client";

/**
 * Bulk Transfer (BRD v2 §13 portal bulk payment, BRL-21, SEC-19). An initiator builds a batch from one account: they
 * upload a CSV in the template's columns (payments are never added on screen, designer 2026-12-09). On Review Payments every cell is changed where it is (`SheetCells`), never in a pop-up, or both. Lines can go to GCB, another bank or mobile money. A line that needs attention says why under it.
 * It runs as one linear flow in four steps, the way the business request does (designer, 2026-12-09: "like the
 * onboarding", as the old portal's file workflow did): Details (the account and the batch name), Payments (the file or
 * lines on screen), Check (every line, the total and the way forward docked) and Review, then the code and success.
 * On a wide screen the steps run down the left (`StepRail`); narrower, the header carries `StepBar`. A done step can
 * be reopened, and Previous sits beside each step's button. Then Review, the code and success.
 * An upload with problems says how many in a toast. Each is fixed here, or "Fix in a spreadsheet" downloads just those
 * and takes the corrected file in their place. They can also go on without them: the button says how many are
 * left out, Review warns how many and how much, and the batch names them and keeps them to send later (`?from=`). Review and success are the single
 * transfer's. Model: `lib/corporate/bulk.ts`.
 */

import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { AnimatePresence, motion } from "framer-motion";
import { StepSwipe } from "@/components/ui/step-swipe";
import { DURATION, EASE, type StepDirection } from "@/lib/motion";
import { AlertTriangle, Bell, Check, CircleMinus, FileSpreadsheet, ReceiptText, Upload, X } from "@/components/ui/icons";
import PageHeader from "@/components/layout/PageHeader";
import ActionDock from "@/components/ui/action-dock";
import { BULK_FILE_LABELS, BULK_FILE_STATES, bulkDevGroups, bulkSnapshot, type BulkScenario } from "@/components/corporate/dev/bulk-dev";
import { AmountCell, ChoiceCell, TextCell } from "@/components/corporate/payments/SheetCells";
import { RowBones } from "@/components/states/PageSkeletons";
import { StateSwitcher } from "@/components/states/StateSwitcher";
import TransactionOtpModal from "@/components/payments/TransactionOtpModal";
import { PaymentSuccessScreen } from "@/components/payments/PaymentSuccessScreen";
import { BANKS, FromAccountSelector, NETWORKS } from "@/components/payments/flows/shared";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { SearchField } from "@/components/ui/search-field";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { StepBar } from "@/components/ui/step-bar";
import { StepRail } from "@/components/ui/step-rail";
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ReviewSummary } from "@/components/ui/review-summary";
import { businessAccounts } from "@/lib/corporate/accounts";
import { destinationOf, findGroup, findSupplier, type SupplierGroup } from "@/lib/corporate/beneficiaries";
import {
  BULK_RAILS,
  CSV_TEMPLATE,
  duplicateOf,
  duplicateProblem,
  errorReportCsv,
  FILE_NOT_CSV,
  FILE_UNREADABLE,
  findBatch,
  fingerprint,
  lineErrors,
  lineIssues,
  parseCsv,
  railLabel,
  renumber,
  submitBatch,
  toDrafts,
  totals,
  type BulkBatch,
  type BulkLine,
  type LeftOutLine,
  type LineField,
} from "@/lib/corporate/bulk";
import { approvalPath, describePath, paymentLimitFor } from "@/lib/corporate/controls";
import { authoriseOwn, releasesOnSubmit } from "@/lib/corporate/payments";
import { canInitiate } from "@/lib/corporate/roles";
import { formatMoney } from "@/lib/mock-data";
import { useSession } from "@/lib/session-store";
import { cn } from "@/lib/utils";

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** A saved group as batch lines. Only approved suppliers go in, each on the way its bank takes. */
function groupLines(group: SupplierGroup | undefined): BulkLine[] {
  const lines = (group?.members ?? []).flatMap((m) => {
    const s = findSupplier(m.supplierId);
    if (s?.status !== "approved") return [];
    const to = destinationOf(s.bank);
    return [{ row: 0, name: s.name, bank: s.bank, account: s.account, rail: to === "bank" ? "gip" : to, amount: m.amount, reference: "" }];
  });
  return renumber(lines);
}

/** A long batch gets a search box above its amounts, and a way to see only the payments that need attention. */
const SEARCH_FROM = 8;

/** Where each field's cell sits in a row, counting the line number as the first. */
const FIELD_CELL: Record<LineField, number> = { name: 1, bank: 2, account: 3, rail: 4, reference: 5, amount: 6 };

/** Presses the cell a reason is about, as if it had been tapped, which opens its editor. */
function openCell(from: HTMLElement, field: LineField) {
  const cell = from.closest("tr")?.children[FIELD_CELL[field]];
  cell?.querySelector<HTMLButtonElement>("button")?.click();
}

/** The column a reason belongs to, said before the reason in the Fix column. */
const FIELD_NAME: Record<LineField, string> = {
  name: "Name",
  bank: "Bank",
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
  /** Dev Mode holds a phase still so it can be looked at. */
  hold?: boolean;
}

/** How far along the bar is in each phase. It moves, rather than jumping, between them. */
const INTAKE_BAR = { uploading: 45, checking: 90, result: 100 } as const;
const INTAKE_STEP_MS = 900;

/** The three steps, in order: Upload, Review and Summary (designer, 2026-12-09). Details and Upload are one step; Check is Review; Review Batch is Summary. Success sits outside them, as the business request's does. */
const STEPS = [
  { id: "details", nav: "Upload", title: "Upload Payments" },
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
  // `?group=` is "Pay Group" from Beneficiaries: the batch opens filled in, and every line can still be changed.
  const params = useSearchParams();
  const group = findGroup(params.get("group") ?? "");
  // `?from=` is a batch's left-out payments, to fix and send.
  const [source] = useState(() => {
    const batch = findBatch(params.get("from") ?? "");
    return batch?.leftOut && !batch.leftOutSentAs ? batch : undefined;
  });
  const router = useRouter();
  const actor = useSession((s) => s.actor);
  const accounts = useMemo(() => (actor ? businessAccounts().filter((a) => a.status === "Active" && a.currency === "GHS") : []), [actor]);
  const limit = paymentLimitFor(actor);

  const [step, setStep] = useState<Step>(() => (source ? "check" : "details"));
  // The furthest step opened; any step before it can be reopened from the list.
  const [reached, setReached] = useState(0);
  // A file is over the drop zone on the empty Payments step.
  const [dragging, setDragging] = useState(false);
  const at = ORDER.indexOf(step);
  // Forward or back, from the step before: set while rendering, so the swap uses the new direction on its first frame.
  const [swipe, setSwipe] = useState<{ at: number; dir: StepDirection }>({ at, dir: 1 });
  if (swipe.at !== at) setSwipe({ at, dir: at > swipe.at ? 1 : -1 });
  if (at > reached) setReached(at);
  const [fromId, setFromId] = useState(() => (accounts.find((a) => a.id === source?.accountId) ?? accounts[0])?.id ?? "");
  const [batchName, setBatchName] = useState(source ? `${source.name} (left out)` : (group?.name ?? ""));
  const [lines, setLines] = useState<BulkLine[]>(() => (source?.leftOut ? toDrafts(source.leftOut) : groupLines(group)));
  const [file, setFile] = useState<{ name: string; hash: string } | null>(null);
  const [fileProblem, setFileProblem] = useState("");
  const [otpOpen, setOtpOpen] = useState(false);
  const [submitted, setSubmitted] = useState<BulkBatch | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  // The next file is the corrected one: it takes the place of the payments that need fixing.
  const replacing = useRef(false);
  const [search, setSearch] = useState("");
  const [reading, setReading] = useState(false);
  const [onlyBad, setOnlyBad] = useState(false);
  // The row being worked on stays in the filtered list, so fixing an amount doesn't pull it away mid-typing.
  const [held, setHeld] = useState<number | null>(null);
  const [fixing, setFixing] = useState(false);
  // The file being sent and checked on the first step, and the records of an earlier file that failed its checks and were
  // set aside when the person went on with the rest (designer, 2026-12-09). They travel with the batch as left out.
  const [intake, setIntake] = useState<Intake | null>(null);
  const [aside, setAside] = useState<LeftOutLine[]>([]);
  useEffect(() => {
    if (!intake || intake.hold || intake.phase === "result") return;
    const timer = window.setTimeout(() => {
      if (intake.phase === "uploading") {
        setIntake({ ...intake, phase: "checking" });
        return;
      }
      const failed = intake.incoming.filter((l) => lineErrors(l, intake.incoming).length > 0);
      if (failed.length > 0) {
        setIntake({ ...intake, phase: "result" });
        return;
      }
      // Nothing failed: straight on to the sheet, with no question to answer.
      setFile({ name: intake.name, hash: intake.hash });
      setLines((prev) => renumber([...prev, ...intake.incoming]));
      setBatchName((prev) => prev.trim() || intake.name.replace(/\.csv$/i, "").replace(/[-_]+/g, " "));
      setIntake(null);
      setStep("check");
    }, INTAKE_STEP_MS);
    return () => window.clearTimeout(timer);
  }, [intake]);
  // A fix is never taken for the person (designer, 2026-12-09). A line that needed attention and now passes goes green
  // and waits for Accept; only then does it leave Needs Attention. `flagged` remembers which lines were at fault.
  const [flagged, setFlagged] = useState<Set<number>>(new Set());
  const [accepted, setAccepted] = useState<Set<number>>(new Set());
  // Remember each line that has been at fault, and forget the sets when lines are added or removed (rows renumber).
  useEffect(() => {
    const bad = lines.filter((l) => lineIssues(l, lines).length > 0).map((l) => l.row);
    setFlagged((prev) => (bad.every((r) => prev.has(r)) ? prev : new Set([...prev, ...bad])));
  }, [lines]);
  const lineCount = lines.length;
  useEffect(() => {
    setFlagged(new Set());
    setAccepted(new Set());
  }, [lineCount]);
  // Column headings pin under the toolbar, so they need its height, and only while the table fits: a table that has to
  // scroll sideways can't also pin to the page.
  const [toolbarHeight, setToolbarHeight] = useState(0);
  const [fits, setFits] = useState(false);
  const toolbarRef = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const observer = new ResizeObserver(() => setToolbarHeight(el.offsetHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  // The toolbar only takes the header's glass once it has reached it; at rest it is just part of the page.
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
  // Closing or reloading the tab would lose the file and every fix, so the browser asks first.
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
      setHeld(null);
      setFixing(false);
      setAside([]);
      setIntake(next.intake ? { name: "August_Salary.csv", hash: "", incoming: next.intake.lines, phase: next.intake.phase, hold: true } : null);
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
      section="Bulk Transfer"
      label="File"
      states={BULK_FILE_STATES}
      labels={BULK_FILE_LABELS}
      value={scenario}
      onChange={showScenario}
      groups={devGroups}
    />
  );

  const from = accounts.find((a) => a.id === fromId);
  const checked = lines.map((l) => {
    const issues = lineIssues(l, lines);
    const pending = issues.length === 0 && flagged.has(l.row) && !accepted.has(l.row);
    return { line: l, issues, errors: issues.map((i) => i.message), pending };
  });
  // The Fix column is there as soon as anything needs fixing, and stays for the session, so it never moves the sheet.
  const showFix = checked.some((c) => c.errors.length > 0) || flagged.size > 0;
  const awaiting = checked.filter((c) => c.pending).length;
  const needAttention = checked.filter((c) => c.errors.length > 0 || c.pending).length;
  // Only the payments that pass are sent, so every figure below is theirs.
  const ready = renumber(checked.filter((c) => c.errors.length === 0).map((c) => c.line));
  const leftOut: LeftOutLine[] = [...aside, ...checked.filter((c) => c.errors.length > 0).map((c) => ({ ...c.line, problem: c.errors.join(" ") }))];
  const leftOutAmount = totals(leftOut).amount;
  const sum = totals(ready);
  const overLimit = limit !== undefined && sum.amount > limit;
  // A Super Admin's batch leaves with the code when their limit and today's room on the account allow.
  const ownRelease = releasesOnSubmit(actor, sum.amount, from?.id);
  const overBalance = from ? sum.debit > from.available : false;
  // What stops the sheet going on, and what stops the batch going out. The account is chosen on Summary, so the limit and
  // the balance are answered there, beside the account that can be changed.
  const sheetBlocked = lines.length === 0 ? "" : awaiting > 0 ? "Accept your fixes to continue." : ready.length === 0 ? "Fix at least one payment to continue." : "";
  const payBlocked = !from
    ? "Choose the account to pay from."
    : overLimit && limit !== undefined
      ? `Above your limit of ${formatMoney(limit, "GHS", true)}.`
      : overBalance
        ? "More than the account has available."
        : "";
  // The batch is named after its file; one added by hand, or from a group, has no file to borrow from.
  const name = batchName.trim() || group?.name || `Bulk payments, ${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`;

  /* ── The steps ───────────────────────────────────────────────────────────── */
  // How far the answers so far allow: a step opens only once every step before it is complete.
  const open = lines.length === 0 ? 0 : sheetBlocked ? 1 : 2;
  const reachable = Math.max(Math.min(reached, open), at);
  const goTo = (i: number) => {
    if (i <= reachable) setStep(ORDER[i]);
  };
  const previous = at > 0 ? () => setStep(ORDER[at - 1]) : undefined;
  const previousButton = previous && (
    <Button variant="outline" size="xl" onClick={previous} className="flex-1 sm:min-w-40 sm:flex-none">
      Previous
    </Button>
  );

  /**
   * Every step's way forward is docked at the bottom (`ActionDock docked`), as Check's always was, so the buttons sit in
   * one place however long the step is. The dock repeats the page's column: the whole width for the sheet, and for the
   * narrow steps the centred 560px column (plus the page's side padding), so the buttons line up with the form above.
   */
  const DOCK_WIDE = "max-w-[1440px] xl:pl-52";
  const DOCK_NARROW = "max-w-[584px] sm:max-w-[608px] lg:max-w-[640px]";
  const dockSpacer = <div aria-hidden="true" className="h-40 shrink-0 sm:h-28" />;

  /**
   * One step: the list down the left on a wide screen, the page header with the step bar beside the content. The
   * column is narrow for the forms and wide for the sheet, which needs every column of the file (the shell is 1440px wide
   * on this route for it). The step list is at the left edge on every step, and a narrow step is centred..
   */
  const frame = (content: ReactNode, wide = false, headerAction?: ReactNode) => {
    const head = STEPS[at];
    return (
      // The step list stays at the shell's left edge on every step, drawn outside the swipe. The width each step takes
      // belongs to the step itself (the swiped box below), not to this frame: if the frame changed width the moment the
      // step changed, the step still leaving would be stretched to the new one's width mid-swipe. The sheet takes
      // the width beside the list; a narrow step sits in the middle of the page.
      <div className="relative w-full">
        {/* Starts level with the content: past the page header (a 36px row) and the gap under it. */}
        <div className="absolute inset-y-0 left-0 hidden w-32 xl:block">
          <StepRail steps={STEPS.map((s) => s.nav)} current={at} reached={reachable} onGoTo={goTo} className="sticky top-0 pt-[calc(var(--spacing)*9+var(--page-header-gap)+var(--spacing)*1.5)]" />
        </div>
        {dev}
        {/* The step's header and content swipe together, as the business request's steps do (`stepSwipe`). `mode="wait"`
            mounts one step at a time. */}
        <StepSwipe stepKey={step} direction={swipe.dir} className={cn("mx-auto flex w-full min-w-0 flex-col gap-5", wide ? "xl:pl-[168px]" : "max-w-[560px]")}>
          <PageHeader
            title={head.title}
            backTo={
              previous
                ? { href: "/business/payments/bulk", label: STEPS[at - 1].title, onClick: previous }
                : intake
                  ? // Mid-upload, back drops the file and returns to the empty drop zone rather than leaving the flow.
                    { href: "/business/payments/bulk", label: "Upload", onClick: () => setIntake(null) }
                  : { href: "/business/payments", label: "Send & Pay" }
            }
            actions={
              <>
                {headerAction}
                <StepBar current={at + 1} total={STEPS.length} compact className="xl:hidden" />
              </>
            }
          />
          {content}
        </StepSwipe>
      </div>
    );
  };

  if (actor && !canInitiate(actor)) {
    return (
      <div className="mx-auto flex w-full max-w-[640px] flex-col gap-6">
        <PageHeader title="Bulk Transfer" backTo={{ href: "/business/overview", label: "Home" }} />
        <p className="text-body text-muted-foreground">Payments are prepared by initiators. You authorise them in Tasks.</p>
      </div>
    );
  }

  async function onFile(f: File) {
    setFileProblem("");
    if (!/\.csv$/i.test(f.name)) {
      setFileProblem(FILE_NOT_CSV);
      return;
    }
    const corrected = replacing.current;
    // On the first step the file is sent and checked on its own panel; on the sheet it is read in place.
    const onUpload = step === "details" && !corrected;
    const stop = (problem: string) => {
      setFileProblem(problem);
      setIntake(null);
    };
    if (onUpload) setIntake({ name: f.name, hash: "", incoming: [], phase: "uploading", hold: true });
    else setReading(true);
    const text = await f.text().catch(() => null);
    setReading(false);
    if (text === null) return stop(FILE_UNREADABLE);
    const hash = fingerprint(text);
    const earlier = duplicateOf(hash);
    if (earlier) return stop(duplicateProblem(earlier));
    const parsed = parseCsv(text);
    if ("problem" in parsed) return stop(parsed.problem);
    if (onUpload) {
      setIntake({ name: f.name, hash, incoming: parsed.lines, phase: "uploading" });
      return;
    }
    // A corrected file keeps the original's fingerprint, so the original still can't be submitted twice.
    if (!corrected || !file) setFile({ name: f.name, hash });
    setOnlyBad(false);
    const next = renumber([...(corrected ? lines.filter((l) => lineErrors(l, lines).length === 0) : lines), ...parsed.lines]);
    // A good file stays on this step as a card, for the person to confirm before checking it.
    setLines(next);
    const bad = next.filter((l) => lineErrors(l, next).length > 0).length;
    if (bad > 0) toast.warning(`${bad} of ${next.length} payments need fixing.`, { id: "bulk-upload" });
    if (!batchName.trim()) setBatchName(f.name.replace(/\.csv$/i, "").replace(/[-_]+/g, " "));
  }

  /** One value on one line. Nothing else about the line moves. */
  const accept = (row: number) => setAccepted((prev) => new Set(prev).add(row));
  const change = (row: number, next: Partial<BulkLine>) => {
    setAccepted((prev) => {
      if (!prev.has(row)) return prev;
      const n = new Set(prev);
      n.delete(row);
      return n;
    });
    setLines((prev) => prev.map((l) => (l.row === row ? { ...l, ...next } : l)));
  };

  /* ── Submitted ────────────────────────────────────────────────────────────── */
  if (step === "submitted" && submitted) {
    const released = submitted.status === "released";
    // Read from the batch: on screen, its lines now count as already sent.
    const what = `${count(submitted.lines.length)}, ${formatMoney(totals(submitted.lines).amount, "GHS", true)}`;
    const notSent = submitted.leftOut ? ` ${count(submitted.leftOut.length)} left out.` : "";
    const open = () => router.push(`/business/payments/bulk/${submitted.id}`);
    return (
      <>
      {dev}
      <PaymentSuccessScreen
        title={released ? "Batch on its way" : "Submitted for approval"}
        message={(released ? `${what} from ${from?.name ?? "your account"}.` : `${what} waiting for ${describePath(approvalPath())}.`) + notSent}
        showSaveBeneficiary={false}
        customActionCards={[
          { id: "feedback", label: "Share Feedback", icon: Bell },
          { id: "view", label: "View Batch", icon: ReceiptText, onClick: open },
        ]}
        onSecondaryAction={() => {
          setSubmitted(null);
          setLines([]);
          setBatchName("");
          setFile(null);
          setAside([]);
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

  /* ── Review ───────────────────────────────────────────────────────────────── */
  if (step === "review" && from) {
    const byRail = BULK_RAILS.map((r) => ({ r, n: ready.filter((l) => l.rail === r).length })).filter((x) => x.n > 0);
    return frame(
      <>
        {/* The account is chosen here, with the total beside it, not before the file: what it must cover is known by now. */}
        <FromAccountSelector accounts={accounts} value={fromId} onChange={setFromId} />
        <ReviewSummary
          details={[
            { label: "From", value: `${from.name} (•••• ${from.number.replace(/\s/g, "").slice(-4)})` },
            { label: "Batch", value: name },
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
        {leftOut.length > 0 && (
          <p className="flex items-start gap-3 rounded-2xl bg-warning/10 p-4 text-body text-warning-text">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span className="tabular">{`${count(leftOut.length)} left out, ${formatMoney(leftOutAmount, "GHS", true)}. You can send them later from the batch.`}</span>
          </p>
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
            const batch = submitBatch({ name, accountId: from.id, lines: ready, leftOut, follows: source?.id, submittedBy: actor.name, fileName: file?.name, fileHash: file?.hash });
            if (ownRelease && batch.approvalId) authoriseOwn(batch.approvalId, actor.name);
            setSubmitted(batch);
            setStep("submitted");
          }}
        />
      </>,
    );
  }

  /* ── Payments and Check ───────────────────────────────────────────────────── */
  const upload = () => {
    replacing.current = false;
    fileInput.current?.click();
  };
  const uploadCorrected = () => {
    replacing.current = true;
    fileInput.current?.click();
  };
  const template = () => download("bulk-payments-template.csv", CSV_TEMPLATE);
  const quietLink = "cursor-pointer text-foreground underline underline-offset-4 transition-colors duration-hover hover:text-muted-foreground";
  const query = search.trim().toLowerCase();
  const long = lines.length > SEARCH_FROM;
  const filtering = onlyBad && (needAttention > 0 || held !== null);
  const visible = checked.filter(
    (c) =>
      // The row being worked on stays put, whatever it now matches.
      c.line.row === held ||
      ((!filtering || c.errors.length > 0 || c.pending) && (!query || c.line.name.toLowerCase().includes(query) || c.line.account.includes(query))),
  );
  const checking = step === "check" && lines.length > 0;
  // Removing the last line leaves nothing to check, so the flow goes back to adding payments.
  if (step === "check" && lines.length === 0 && !reading) setStep("details");

  function clearPayments() {
    const before = { lines, file, aside };
    setLines([]);
    setFile(null);
    setAside([]);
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

  /** The file's failed records are set aside, and the ones that passed go on to the sheet. */
  const intakeFailed = intake ? intake.incoming.filter((l) => lineErrors(l, intake.incoming).length > 0) : [];
  const intakePassed = intake ? intake.incoming.filter((l) => !intakeFailed.includes(l)) : [];
  function proceedWithPassed() {
    if (!intake) return;
    const failed = intake.incoming
      .map((l) => ({ l, errors: lineErrors(l, intake.incoming) }))
      .filter((x) => x.errors.length > 0)
      .map(({ l, errors }): LeftOutLine => ({ ...l, problem: errors.join(" ") }));
    setFile({ name: intake.name, hash: intake.hash });
    setLines((prev) => renumber([...prev, ...intakePassed]));
    setAside((prev) => [...prev, ...failed]);
    if (!batchName.trim()) setBatchName(intake.name.replace(/\.csv$/i, "").replace(/[-_]+/g, " "));
    setIntake(null);
    setStep("check");
  }

  /** One payment out, with a way back to where it was. */
  function removeLine(line: BulkLine) {
    setHeld(null);
    setLines((prev) => renumber(prev.filter((l) => l.row !== line.row)));
    toast.success(`${line.name || "Payment"} removed.`, {
      action: {
        label: "Undo",
        onClick: () => setLines((prev) => renumber([...prev.slice(0, line.row - 1), line, ...prev.slice(line.row - 1)])),
      },
    });
  }

  const skeleton = (
    <div role="status" aria-busy="true">
      <span className="sr-only">Reading the file</span>
      <RowBones rows={4} />
    </div>
  );

  // The file picker and the two dialogs serve both screens.
  const overlays = (
    <>
      <input
        ref={fileInput}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void onFile(f);
          e.target.value = "";
        }}
      />

      <Modal
        open={fixing}
        onOpenChange={setFixing}
        title="Fix in a Spreadsheet"
        footer={
          <div className="flex w-full gap-3">
            <Button size="xl" variant="outline" className="flex-1" onClick={() => download("payments-to-fix.csv", errorReportCsv(lines))}>
              Download
            </Button>
            <Button
              size="xl"
              className="flex-1"
              onClick={() => {
                setFixing(false);
                uploadCorrected();
              }}
            >
              Upload Fixed File
            </Button>
          </div>
        }
      >
        <p className="text-body leading-relaxed text-muted-foreground">
          Download the payments with problems, fix them and save as CSV. The file you upload replaces only those.
        </p>
      </Modal>
    </>
  );

  if (checking) {
    return frame(
      <>
        <div className="flex flex-col">
          {/* The count, actions, filter and search stay under the top bar while the rows scroll, on the bar's own glass. */}
          <div ref={sentinelRef} aria-hidden="true" className="h-px" />
          <div ref={toolbarRef} className={cn("sticky top-0 z-10 -mx-2 flex flex-col gap-3 px-2 py-3", stuck && "bg-[var(--shell-header)] backdrop-blur-xl backdrop-saturate-150")}>
          <div className="flex items-end justify-between gap-3">
            <span className="flex min-w-0 flex-col">
              {file && <span className="truncate text-caption text-muted-foreground">{file.name}</span>}
              <span className="tabular text-body font-medium text-foreground">Total Records: {lines.length}</span>
            </span>
            <span className="flex shrink-0 flex-col items-end">
              <span className="text-caption text-muted-foreground">Bulk Amount</span>
              <span className="tabular text-body font-medium text-foreground">{formatMoney(sum.amount, "GHS", true)}</span>
            </span>
          </div>
          {fileProblem && (
            <p role="alert" className="text-body text-destructive-text">
              {fileProblem}
            </p>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            {(needAttention > 0 || filtering) && (
              <div className="sm:w-80 sm:shrink-0">
                <SegmentedControl
                  options={[
                    { value: "all", label: "All", count: lines.length },
                    { value: "bad", label: "Needs Attention", count: needAttention, alert: needAttention > 0 },
                  ]}
                  value={filtering ? "bad" : "all"}
                  onChange={(v) => setOnlyBad(v === "bad")}
                  aria-label="Which payments to show"
                  fullWidth
                />
              </div>
            )}
            {long ? <SearchField value={search} onChange={setSearch} placeholder="Search name or account number" /> : <div className="hidden flex-1 sm:block" />}
            {/* The secondary actions sit in line with the filter and search, one row for everything that acts on the list. */}
            <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 sm:shrink-0">
              {awaiting > 1 && (
                <button
                  type="button"
                  onClick={() => setAccepted((prev) => new Set([...prev, ...checked.filter((c) => c.pending).map((c) => c.line.row)]))}
                  className={`${quietLink} text-caption`}
                >
                  Accept all {awaiting}
                </button>
              )}
              {needAttention > 0 && (
                <button type="button" onClick={() => setFixing(true)} className={`${quietLink} text-caption`}>
                  Fix in a spreadsheet
                </button>
              )}
            </div>
          </div>
          </div>

          {reading ? (
            skeleton
          ) : (
            // Read like the file it came from (designer): its columns, its line numbers, and the rows to fix tinted.
            // `overflow-clip` keeps the rounded corners without becoming a scroll box, which would stop the pinning.
            <TableCard ref={sheetRef} className={cn("overflow-clip", fits && "[&_[data-slot=table-container]]:overflow-visible")}>
              {/* Gridlines on every cell, tighter rows, a grey row-number gutter, and an outline on the cell being used, as in a spreadsheet (designer, 2026-12-09). */}
              <Table
                className={cn(
                  "min-w-[640px] border-collapse",
                  "[&_td]:border-r [&_td]:border-border [&_td]:py-1 [&_td:last-child]:border-r-0",
                  "[&_th]:border-r [&_th]:border-border [&_th]:py-2 [&_th:last-child]:border-r-0",
                  "[&_td:focus-within]:outline-2 [&_td:focus-within]:-outline-offset-2 [&_td:focus-within]:outline-[var(--active-border)]",
                  "[&_td:first-child]:bg-[var(--table-head)] [&_td:first-child]:text-center",
                )}
              >
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    {["#", "Name", "Bank", "Account", "Type", "Reference", "Amount (GHS)", ...(showFix ? ["Fix"] : []), "Remove"].map((heading, i, all) => (
                      <TableHead
                        key={heading}
                        style={{ top: toolbarHeight }}
                        className={cn(
                          // A pinned cell carries its own rule: the row's doesn't travel with it.
                          "shadow-[inset_0_-1px_0_var(--border)]",
                          fits && "sticky z-[9]",
                          i === 0 && "w-10",
                          i > 0 && "px-2",
                          i === 6 && "text-right",
                          heading === "Fix" && "w-56 text-center",
                          i === all.length - 1 && "w-12",
                        )}
                      >
                        {i === all.length - 1 ? <span className="sr-only">{heading}</span> : heading}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.map(({ line, issues, pending }) => {
                    const wrong = (field: LineField) => issues.filter((i) => i.field === field);
                    const who = line.name || `line ${line.row}`;
                    return (
                      <TableRow
                        key={line.row}
                        className={cn(
                          // Red to green is a slow cross-fade, not a snap, so a fix reads as something that happened.
                          "transition-colors duration-reveal ease-settle",
                          // A line that has been at fault keeps room for its reason, so fixing it doesn't shrink the row.
                          flagged.has(line.row) && "h-[68px]",
                          issues.length > 0 ? "bg-destructive/5 hover:bg-destructive/8" : pending ? "bg-success/10 hover:bg-success/15" : "",
                        )}
                        onFocus={() => setHeld(line.row)}
                        onBlur={(e: React.FocusEvent<HTMLTableRowElement>) => {
                          if (!e.currentTarget.contains(e.relatedTarget)) setHeld(null);
                        }}
                      >
                        <TableCell className={cn("tabular text-caption", issues.length > 0 ? "font-medium text-destructive-text" : pending ? "font-medium text-success-text" : "text-muted-foreground")}>
                          {line.row}
                        </TableCell>
                        <TextCell
                          className="max-w-[140px] min-w-[120px] px-2"
                          label={`Name for ${who}`}
                          value={line.name}
                          issues={wrong("name")}
                          onChange={(name) => change(line.row, { name })}
                        />
                        <ChoiceCell
                          className="max-w-[200px] min-w-[120px] px-2"
                          label={`Bank for ${who}`}
                          value={line.bank}
                          options={(line.rail === "momo" ? NETWORKS : BANKS).map((v) => ({ value: v, label: v }))}
                          issues={wrong("bank")}
                          // The bank says how the money travels, so the type follows where there is only one answer.
                          onChange={(bank) =>
                            change(line.row, {
                              bank,
                              rail: line.rail === "momo" ? "momo" : destinationOf(bank) === "gcb" ? "gcb" : line.rail === "gcb" ? "gip" : line.rail,
                            })
                          }
                        />
                        <TextCell
                          className="min-w-[132px] px-2"
                          inputMode="numeric"
                          label={`Account for ${who}`}
                          value={line.account}
                          issues={wrong("account")}
                          onChange={(account) => change(line.row, { account })}
                        />
                        <ChoiceCell
                          className="px-2"
                          label={`Type for ${who}`}
                          value={line.rail}
                          options={BULK_RAILS.map((r) => ({ value: r, label: railLabel(r) }))}
                          issues={wrong("rail")}
                          onChange={(rail) => change(line.row, { rail })}
                        />
                        <TextCell
                          className="max-w-[130px] min-w-[110px] px-2"
                          label={`Reference for ${who}`}
                          value={line.reference}
                          issues={wrong("reference")}
                          onChange={(reference) => change(line.row, { reference })}
                        />
                        <AmountCell
                          className="min-w-[112px] px-2"
                          label={`Amount for ${who}`}
                          amount={line.amount}
                          issues={wrong("amount")}
                          onChange={(amount) => change(line.row, { amount })}
                        />
                        {showFix && (
                          // Its own column, always the same width, so a reason or an Accept button never moves a cell.
                          <TableCell className="px-2">
                            {issues.length > 0 ? (
                              <ul className="flex flex-col items-center gap-0.5 text-center">
                                {issues.map((i) => (
                                  <li key={i.field + i.short} className="max-w-full">
                                    {/* Opens the cell at fault where it is, so the fix starts in one tap. */}
                                    <button
                                      type="button"
                                      title={i.message}
                                      onClick={(e) => openCell(e.currentTarget, i.field)}
                                      className="block max-w-full cursor-pointer truncate text-caption font-medium text-foreground underline decoration-destructive-text underline-offset-4 transition-colors duration-hover hover:text-muted-foreground"
                                    >
                                      {FIELD_NAME[i.field]}: {i.short}
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            ) : pending ? (
                              <div className="flex items-center justify-center gap-3">
                                <span className="text-caption font-medium text-success-text">Ready</span>
                                <Button variant="outline" size="sm" onClick={() => accept(line.row)} aria-label={`Accept the change to ${who}`}>
                                  <Check size={14} aria-hidden="true" />
                                  Accept
                                </Button>
                              </div>
                            ) : null}
                          </TableCell>
                        )}
                        <TableCell className="px-1">
                          <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-10 text-muted-foreground"
                            aria-label={`Remove ${who}`}
                            onClick={() => removeLine(line)}
                          >
                            <CircleMinus size={16} />
                          </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {visible.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={showFix ? 9 : 8} className="text-muted-foreground">
                        No payment matches that.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableCard>
          )}
        </div>

        {/* The total and the way forward stay on screen however long the file is. */}
        <ActionDock
          docked
          // The shell's content box, less the step list's column on a wide screen, so the dock lines up with the sheet.
          width={DOCK_WIDE}
          start={previousButton}
          end={
            // Leaving out more than goes is allowed, but it isn't the thing to nudge towards.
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
      // Another file joins the payments already here, so the way to add one stays beside the title.
      <Button variant="outline" size="md" onClick={upload}>
        Upload File
      </Button>,
    );
  }

  /* 1. Upload: the account the batch leaves from, the name approvers will see, and a file in the template's columns or
     payments added on screen. A good file waits here as a card until the person chooses Review Payments. A batch that
     already has its payments (a saved group, or a left-out batch to send) goes straight on to Check. */
  return frame(
    <>
    <form
      id="bulk-details"
      onSubmit={(e) => {
        e.preventDefault();
        if (lines.length > 0 && !reading && !intake) setStep("check");
      }}
      className="flex flex-col gap-5"
    >
      {/* The file is the whole step: no account and no name to ask for first. The account is chosen on Summary and the
          batch takes its name from the file (designer, 2026-12-09). */}
        <div className="flex flex-col gap-3">
          {/* One dotted field for every state: a drop zone while it is empty, the file travelling through it as it is sent and checked, its card once it is in. */}
          <div
            className={cn(
              "flex min-h-60 w-full rounded-2xl border border-dashed transition-colors duration-hover",
              lines.length === 0 && !intake
                ? dragging
                  ? "border-primary bg-primary/10"
                  : "border-muted-foreground/60 bg-muted/30 hover:border-foreground hover:bg-muted/50"
                : "border-muted-foreground/60 bg-muted/30",
            )}
            {...(lines.length === 0 && !intake && {
              onDragOver: (e: React.DragEvent) => {
                e.preventDefault();
                setDragging(true);
              },
              onDragLeave: () => setDragging(false),
              onDrop: (e: React.DragEvent) => {
                e.preventDefault();
                setDragging(false);
                const dropped = e.dataTransfer.files[0];
                replacing.current = false;
                if (dropped) void onFile(dropped);
              },
            })}
          >
            {/* The card grows in when a file lands and shrinks out when it is removed; the prompt gives way to it. */}
            <AnimatePresence mode="wait">
              {intake ? (
                <motion.div
                  key="intake"
                  className="flex w-full flex-col items-center justify-center gap-3 px-6 py-10 text-center"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: DURATION.hover, ease: EASE.standard }}
                >
                  <span aria-hidden="true" className="flex size-10 items-center justify-center rounded-lg bg-muted text-foreground">
                    <Upload size={18} />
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
                  ) : (
                    <>
                      {/* Sent, then checked: the bar moves between the two rather than jumping. */}
                      <div role="progressbar" aria-label={intake.phase === "uploading" ? "Uploading file" : "Running checks"} className="h-2 w-40 overflow-hidden rounded-full bg-muted">
                        <motion.div
                          className="h-full rounded-full bg-primary"
                          initial={{ width: "8%" }}
                          animate={{ width: `${INTAKE_BAR[intake.phase]}%` }}
                          transition={{ duration: DURATION.move, ease: EASE.settle }}
                        />
                      </div>
                      <span className="text-body text-muted-foreground">{intake.phase === "uploading" ? "Uploading file…" : "Running checks…"}</span>
                    </>
                  )}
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
                    onClick={upload}
                    className="flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl px-6 py-14 text-center focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <span className="mb-1 flex size-10 items-center justify-center rounded-lg bg-muted text-foreground">
                      <Upload size={18} aria-hidden="true" />
                    </span>
                    <span className="text-body font-medium text-foreground">Upload File</span>
                    <span className="text-caption text-muted-foreground">Accepts CSV files</span>
                    <span className="text-caption text-muted-foreground">Drag and drop a file here</span>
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
                    {/* A file is named by its name and nothing more; payments added by hand have no file, so they are counted. */}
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
          {/* The ways round the file, quiet: the field above is the one action on this step. The template is only
              useful before there is a file. */}
          {!intake && (
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              {lines.length === 0 ? (
                <button type="button" onClick={template} className={`${quietLink} text-body`}>
                  Download the CSV template
                </button>
              ) : (
                <span />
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
            // The answer to what failed. With nothing left to send, downloading them is the way on.
            <div className="flex flex-1 gap-3 sm:flex-none">
              <Button
                size="xl"
                variant={intakePassed.length === 0 ? "default" : "outline"}
                className="flex-1 sm:flex-none"
                onClick={() => download("failed-records.csv", errorReportCsv(intake.incoming))}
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
            // Until the step is done, the button says what is still needed.
            <Button type="submit" form="bulk-details" size="xl" disabled={lines.length === 0 || Boolean(intake) || reading} className="flex-1 sm:min-w-40 sm:flex-none">
              {lines.length === 0 ? "Upload a File" : "Review Payments"}
            </Button>
          )
        }
      />
      {dockSpacer}

      {overlays}
    </>,
  );
}
