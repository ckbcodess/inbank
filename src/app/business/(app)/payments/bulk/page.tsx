"use client";

/**
 * Bulk Transfer (BRD v2 §13 portal bulk payment, BRL-21, SEC-19). An initiator builds a batch from one account: they
 * upload a CSV in the template's columns, or add payments on screen (`BulkLineDialog`, the single transfer's own
 * fields). On Check Payments every cell is changed where it is (`SheetCells`), never in a pop-up, or both. Lines can go to GCB, another bank or mobile money. A line that needs attention says why under it.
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
import { AlertTriangle, Bell, CircleMinus, FileSpreadsheet, ReceiptText, Upload, X } from "@/components/ui/icons";
import PageHeader from "@/components/layout/PageHeader";
import ActionDock from "@/components/ui/action-dock";
import { BULK_FILE_LABELS, BULK_FILE_STATES, bulkDevGroups, bulkSnapshot, type BulkScenario } from "@/components/corporate/dev/bulk-dev";
import BulkLineDialog, { type LineDraft } from "@/components/corporate/payments/BulkLineDialog";
import { AmountCell, ChoiceCell, TextCell } from "@/components/corporate/payments/SheetCells";
import { RowBones } from "@/components/states/PageSkeletons";
import { StateSwitcher } from "@/components/states/StateSwitcher";
import TransactionOtpModal from "@/components/payments/TransactionOtpModal";
import { PaymentSuccessScreen } from "@/components/payments/PaymentSuccessScreen";
import { BANKS, FromAccountSelector, NETWORKS } from "@/components/payments/flows/shared";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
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

const count = (n: number) => `${n} ${n === 1 ? "payment" : "payments"}`;

/** The four steps, in order. Success sits outside them, as the business request's does. */
const STEPS = [
  { id: "details", nav: "Details", title: "Batch Details" },
  { id: "payments", nav: "Payments", title: "Add Payments" },
  { id: "check", nav: "Check", title: "Check Payments" },
  { id: "review", nav: "Review", title: "Review Batch" },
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
  const [adding, setAdding] = useState(false);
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
      setAdding(false);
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
    return { line: l, issues, errors: issues.map((i) => i.message) };
  });
  const needAttention = checked.filter((c) => c.errors.length > 0).length;
  // Only the payments that pass are sent, so every figure below is theirs.
  const ready = renumber(checked.filter((c) => c.errors.length === 0).map((c) => c.line));
  const leftOut = checked.filter((c) => c.errors.length > 0).map((c) => ({ ...c.line, problem: c.errors.join(" ") }));
  const leftOutAmount = totals(leftOut).amount;
  const sum = totals(ready);
  const overLimit = limit !== undefined && sum.amount > limit;
  // A Super Admin's batch leaves with the code when their limit and today's room on the account allow.
  const ownRelease = releasesOnSubmit(actor, sum.amount, from?.id);
  const overBalance = from ? sum.debit > from.available : false;
  const blocked = !from
    ? "Choose the account to pay from."
    : !batchName.trim()
      ? "Name the batch."
      : lines.length === 0
        ? ""
        : ready.length === 0
          ? "Fix at least one payment to continue."
          : overLimit && limit !== undefined
            ? `Above your limit of ${formatMoney(limit, "GHS", true)}.`
            : overBalance
              ? "More than the account has available."
              : "";

  /* ── The steps ───────────────────────────────────────────────────────────── */
  const detailsReady = Boolean(from && batchName.trim());
  // How far the answers so far allow: a step opens only once every step before it is complete.
  const open = !detailsReady ? 0 : lines.length === 0 ? 1 : blocked || ready.length === 0 ? 2 : 3;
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
  const frame = (content: ReactNode, wide = false) => {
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
                : { href: "/business/payments", label: "Send & Pay" }
            }
            actions={<StepBar current={at + 1} total={STEPS.length} compact className="xl:hidden" />}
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
    setReading(true);
    const text = await f.text().catch(() => null);
    setReading(false);
    if (text === null) {
      setFileProblem(FILE_UNREADABLE);
      return;
    }
    const hash = fingerprint(text);
    const earlier = duplicateOf(hash);
    if (earlier) {
      setFileProblem(duplicateProblem(earlier));
      return;
    }
    const parsed = parseCsv(text);
    if ("problem" in parsed) {
      setFileProblem(parsed.problem);
      return;
    }
    const corrected = replacing.current;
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

  function addLine(draft: LineDraft) {
    setLines((prev) => renumber([...prev, { ...draft, row: prev.length + 1 }]));
    setAdding(false);
  }

  /** One value on one line. Nothing else about the line moves. */
  const change = (row: number, next: Partial<BulkLine>) => setLines((prev) => prev.map((l) => (l.row === row ? { ...l, ...next } : l)));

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
        <ReviewSummary
          details={[
            { label: "From", value: `${from.name} (•••• ${from.number.replace(/\s/g, "").slice(-4)})` },
            { label: "Batch", value: batchName },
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
            <Button size="xl" className="flex-1 sm:min-w-40 sm:flex-none" onClick={() => setOtpOpen(true)}>
              {ownRelease ? "Pay Batch" : "Submit for Approval"}
            </Button>
          }
        />
        {dockSpacer}
        <TransactionOtpModal
          open={otpOpen}
          onOpenChange={setOtpOpen}
          title="Confirm With Your Code"
          onSuccess={() => {
            setOtpOpen(false);
            if (!actor) return;
            const batch = submitBatch({ name: batchName.trim(), accountId: from.id, lines: ready, leftOut, follows: source?.id, submittedBy: actor.name, fileName: file?.name, fileHash: file?.hash });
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
  const add = () => setAdding(true);
  const template = () => download("bulk-payments-template.csv", CSV_TEMPLATE);
  const quietLink = "cursor-pointer text-foreground underline underline-offset-4 transition-colors duration-hover hover:text-muted-foreground";
  const query = search.trim().toLowerCase();
  const long = lines.length > SEARCH_FROM;
  const filtering = onlyBad && (needAttention > 0 || held !== null);
  const visible = checked.filter(
    (c) =>
      // The row being worked on stays put, whatever it now matches.
      c.line.row === held ||
      ((!filtering || c.errors.length > 0) && (!query || c.line.name.toLowerCase().includes(query) || c.line.account.includes(query))),
  );
  const checking = step === "check" && lines.length > 0;
  // Removing the last line leaves nothing to check, so the flow goes back to adding payments.
  if (step === "check" && lines.length === 0 && !reading) setStep("payments");

  function clearPayments() {
    const before = { lines, file };
    setLines([]);
    setFile(null);
    toast.success(`${count(before.lines.length)} removed.`, {
      id: "bulk-cleared",
      action: {
        label: "Undo",
        onClick: () => {
          setLines(before.lines);
          setFile(before.file);
        },
      },
    });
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

      {adding && <BulkLineDialog onSave={addLine} onClose={() => setAdding(false)} />}
    </>
  );

  if (checking) {
    return frame(
      <>
        <div className="flex flex-col">
          {/* The count, actions, filter and search stay under the top bar while the rows scroll, on the bar's own glass. */}
          <div ref={sentinelRef} aria-hidden="true" className="h-px" />
          <div ref={toolbarRef} className={cn("sticky top-0 z-10 -mx-2 flex flex-col gap-3 px-2 py-3", stuck && "bg-[var(--shell-header)] backdrop-blur-xl backdrop-saturate-150")}>
          <div className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-baseline gap-2">
              <span className="tabular shrink-0 text-body font-medium text-foreground">{count(lines.length)}</span>
              {file && <span className="truncate text-caption text-muted-foreground">{file.name}</span>}
            </span>
            <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
              {needAttention > 0 && (
                <button type="button" onClick={() => setFixing(true)} className={`${quietLink} text-caption`}>
                  Fix in a spreadsheet
                </button>
              )}
              <button type="button" onClick={upload} className={`${quietLink} text-caption`}>
                Upload a CSV
              </button>
              <button type="button" onClick={add} className={`${quietLink} text-caption`}>
                Add payment manually
              </button>
            </div>
          </div>
          {fileProblem && (
            <p role="alert" className="text-body text-destructive-text">
              {fileProblem}
            </p>
          )}

          {(needAttention > 0 || filtering || long) && (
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
              {long && <SearchField value={search} onChange={setSearch} placeholder="Search name or account number" />}
            </div>
          )}
          </div>

          {reading ? (
            skeleton
          ) : (
            // Read like the file it came from (designer): its columns, its line numbers, and the rows to fix tinted.
            // `overflow-clip` keeps the rounded corners without becoming a scroll box, which would stop the pinning.
            <TableCard ref={sheetRef} className={cn("overflow-clip", fits && "[&_[data-slot=table-container]]:overflow-visible")}>
              <Table className="min-w-[640px]">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    {["#", "Name", "Bank", "Account", "Type", "Reference", "Amount (GHS)", "Remove"].map((heading, i) => (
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
                          i === 7 && "w-12",
                        )}
                      >
                        {i === 7 ? <span className="sr-only">{heading}</span> : heading}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.map(({ line, issues }) => {
                    const wrong = (field: LineField) => issues.filter((i) => i.field === field);
                    const who = line.name || `line ${line.row}`;
                    return (
                      <TableRow
                        key={line.row}
                        className={issues.length > 0 ? "bg-destructive/5 hover:bg-destructive/8" : ""}
                        onFocus={() => setHeld(line.row)}
                        onBlur={(e: React.FocusEvent<HTMLTableRowElement>) => {
                          if (!e.currentTarget.contains(e.relatedTarget)) setHeld(null);
                        }}
                      >
                        <TableCell className={cn("tabular text-caption", issues.length > 0 ? "font-medium text-destructive-text" : "text-muted-foreground")}>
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
                        <TableCell className="px-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-10 text-muted-foreground"
                            aria-label={`Remove ${who}`}
                            onClick={() => removeLine(line)}
                          >
                            <CircleMinus size={16} />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {visible.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={8} className="text-muted-foreground">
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
          lead={
            <div className="flex flex-col">
              <span className="tabular text-body-lg text-foreground">{formatMoney(sum.amount, "GHS", true)}</span>
              <span className="tabular text-caption text-muted-foreground">
                {needAttention > 0 ? `${ready.length} of ${lines.length} ready` : count(lines.length)}
                {from && ` · from ${from.name}`}
              </span>
            </div>
          }
          start={previousButton}
          end={
            // Leaving out more than goes is allowed, but it isn't the thing to nudge towards.
            <Button size="xl" variant={needAttention > ready.length ? "outline" : "default"} disabled={Boolean(blocked) || reading} onClick={() => setStep("review")}>
              {needAttention > 0 && ready.length > 0 ? `Review ${ready.length}, Leave Out ${needAttention}` : "Review Batch"}
            </Button>
          }
          below={blocked && <p className="text-caption text-muted-foreground">{blocked}</p>}
        />
        {dockSpacer}
        {overlays}
      </>,
      true,
    );
  }

  /* 1. Details: the account the batch leaves from, and the name approvers will see. A batch that already has its
     payments (a saved group, or a left-out batch to send) goes straight on to Check. */
  if (step === "details") {
    return frame(
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (detailsReady) setStep(lines.length > 0 ? "check" : "payments");
        }}
        id="bulk-details"
        className="flex flex-col gap-5"
      >
        <FromAccountSelector accounts={accounts} value={fromId} onChange={setFromId} />
        <Field label="Batch Name" htmlFor="batch-name">
          <Input id="batch-name" placeholder="For example, October payroll" value={batchName} onChange={(e) => setBatchName(e.target.value)} />
        </Field>
        <ActionDock
          docked
          width={DOCK_NARROW}
          end={
            // Until the step is done, the button says what is still needed, as the business request's does. The dock is
            // outside the form in the page, so the button names it.
            <Button type="submit" form="bulk-details" size="xl" disabled={!detailsReady} className="flex-1 sm:min-w-40 sm:flex-none">
              {!from ? "Choose an Account" : !batchName.trim() ? "Name the Batch" : "Continue"}
            </Button>
          }
        />
      </form>,
    );
  }

  /* 2. Payments: a file in the template's columns, or payments added on screen. A good file waits here as a card until the person chooses Check Payments. */
  return frame(
    <>
      {reading ? (
        skeleton
      ) : (
        <div className="flex flex-col gap-3">
          {/* One dotted field for both states: a drop zone while it is empty, the file's card sitting in it once it is not. */}
          <div
            className={cn(
              "flex min-h-60 w-full rounded-2xl border border-dashed transition-colors duration-hover",
              lines.length === 0
                ? dragging
                  ? "border-primary bg-primary/10"
                  : "border-muted-foreground/60 bg-muted/30 hover:border-foreground hover:bg-muted/50"
                : "border-muted-foreground/60 bg-muted/30",
            )}
            {...(lines.length === 0 && {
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
              {lines.length === 0 ? (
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
                    <span className="text-body font-medium text-foreground">Drop your CSV file here</span>
                    <span className="text-caption text-muted-foreground">
                      or <span className="text-foreground underline underline-offset-4">choose a file</span>
                    </span>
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
              useful before there is a file; adding a payment by hand is useful after one, too. */}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            {lines.length === 0 ? (
              <button type="button" onClick={template} className={`${quietLink} text-body`}>
                Download the CSV template
              </button>
            ) : (
              <span />
            )}
            <button type="button" onClick={add} className={`${quietLink} text-body`}>
              Add payment manually
            </button>
          </div>
        </div>
      )}

      <ActionDock
        docked
        width={DOCK_NARROW}
        start={previousButton}
        end={
          <Button size="xl" disabled={lines.length === 0 || reading} onClick={() => setStep("check")} className="flex-1 sm:min-w-40 sm:flex-none">
            {lines.length === 0 ? "Upload or Add Payments" : "Check Payments"}
          </Button>
        }
      />
      {dockSpacer}

      {overlays}
    </>,
  );
}
