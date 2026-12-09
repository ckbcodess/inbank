"use client";

/**
 * Bulk Transfer (BRD v2 §13 portal bulk payment, BRL-21, SEC-19). An initiator builds a batch from one account: they
 * upload a CSV in the template's columns, or add payments on screen (`BulkLineDialog`, the single transfer's own
 * fields). On Check Payments every cell is changed where it is (`SheetCells`), never in a pop-up, or both. Lines can go to GCB, another bank or mobile money. A line that needs attention says why under it.
 * Setup takes the account, the batch name and the file; the file then gets its own step, Check Payments (designer),
 * with the total and the way forward docked. Then Review, the code and success.
 * An upload with problems says how many in a toast. Each is fixed here, or "Fix in a spreadsheet" downloads just those
 * and takes the corrected file in their place. They can also go on without them: the button says how many are
 * left out, Review warns how many and how much, and the batch names them and keeps them to send later (`?from=`). Review and success are the single
 * transfer's. Model: `lib/corporate/bulk.ts`.
 */

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle, Bell, CircleMinus, FileSpreadsheet, Plus, ReceiptText, Upload } from "@/components/ui/icons";
import PageHeader from "@/components/layout/PageHeader";
import ActionDock from "@/components/ui/action-dock";
import { BULK_FILE_LABELS, BULK_FILE_STATES, bulkDevGroups, bulkSnapshot, type BulkScenario } from "@/components/corporate/dev/bulk-dev";
import BulkLineDialog, { type LineDraft } from "@/components/corporate/payments/BulkLineDialog";
import { AmountCell, ChoiceCell, TextCell } from "@/components/corporate/payments/SheetCells";
import { RowBones } from "@/components/states/PageSkeletons";
import { StateSwitcher } from "@/components/states/StateSwitcher";
import TransactionOtpModal from "@/components/payments/TransactionOtpModal";
import { PaymentSuccessScreen } from "@/components/payments/PaymentSuccessScreen";
import { BANKS, FromAccountSelector, NETWORKS, ProceedButton } from "@/components/payments/flows/shared";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SearchField } from "@/components/ui/search-field";
import { SegmentedControl } from "@/components/ui/segmented-control";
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

  const [step, setStep] = useState<"setup" | "check" | "review" | "submitted">(() => (source ? "check" : "setup"));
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
    setLines(next);
    setStep("check");
    const bad = next.filter((l) => lineErrors(l, next).length > 0).length;
    if (bad > 0) toast.warning(`${bad} of ${next.length} payments need fixing.`, { id: "bulk-upload" });
    if (!batchName.trim()) setBatchName(f.name.replace(/\.csv$/i, "").replace(/[-_]+/g, " "));
  }

  function addLine(draft: LineDraft) {
    setLines((prev) => renumber([...prev, { ...draft, row: prev.length + 1 }]));
    setAdding(false);
    if (batchName.trim()) setStep("check");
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
          setStep("setup");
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
    return (
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-5">
        {dev}
        <PageHeader title="Review Batch" backTo={{ href: "/business/payments/bulk", label: "Check Payments", onClick: () => setStep("check") }} />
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
        <div className="flex w-full items-center gap-3">
          <Button size="xl" variant="outline" className="flex-1" onClick={() => setStep("check")}>
            Back
          </Button>
          <Button size="xl" className="flex-1" onClick={() => setOtpOpen(true)}>
            {ownRelease ? "Pay Batch" : "Submit for Approval"}
          </Button>
        </div>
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
      </div>
    );
  }

  /* ── Setup and Check Payments ─────────────────────────────────────────────── */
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
    return (
      <div className="mx-auto flex w-full max-w-[960px] flex-col gap-5">
        {dev}
        <PageHeader
          title="Check Payments"
          description={file?.name}
          backTo={{ href: "/business/payments/bulk", label: "Bulk Transfer", onClick: () => setStep("setup") }}
        />

        <div className="flex flex-col">
          {/* The count, actions, filter and search stay under the top bar while the rows scroll, on the bar's own glass. */}
          <div ref={sentinelRef} aria-hidden="true" className="h-px" />
          <div ref={toolbarRef} className={cn("sticky top-0 z-10 -mx-2 flex flex-col gap-3 px-2 py-3", stuck && "bg-[var(--shell-header)] backdrop-blur-xl backdrop-saturate-150")}>
          <div className="flex items-center justify-between gap-3">
            <span className="tabular text-body font-medium text-foreground">{count(lines.length)}</span>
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
                Add payment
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
          width="max-w-[960px]"
          lead={
            <div className="flex flex-col">
              <span className="tabular text-body-lg text-foreground">{formatMoney(sum.amount, "GHS", true)}</span>
              <span className="tabular text-caption text-muted-foreground">
                {needAttention > 0 ? `${ready.length} of ${lines.length} ready` : count(lines.length)}
                {from && ` · from ${from.name}`}
              </span>
            </div>
          }
          end={
            // Leaving out more than goes is allowed, but it isn't the thing to nudge towards.
            <Button size="xl" variant={needAttention > ready.length ? "outline" : "default"} disabled={Boolean(blocked) || reading} onClick={() => setStep("review")}>
              {needAttention > 0 && ready.length > 0 ? `Review ${ready.length}, Leave Out ${needAttention}` : "Review Batch"}
            </Button>
          }
          below={blocked && <p className="text-caption text-muted-foreground">{blocked}</p>}
        />
        <div aria-hidden="true" className="h-40 shrink-0 sm:h-28" />
        {overlays}
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-5">
      {dev}
      <PageHeader title="Bulk Transfer" backTo={{ href: "/business/payments", label: "Send & Pay" }} />

      <FromAccountSelector accounts={accounts} value={fromId} onChange={setFromId} />
      <Field label="Batch Name" htmlFor="batch-name">
        <Input id="batch-name" placeholder="For example, October payroll" value={batchName} onChange={(e) => setBatchName(e.target.value)} />
      </Field>

      {reading ? (
        <Field label="Payments">{skeleton}</Field>
      ) : lines.length === 0 ? (
        <Field label="Payments" error={fileProblem || undefined}>
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <Button variant="outline" size="xl" onClick={upload}>
                <Upload size={16} aria-hidden="true" />
                Upload a CSV
              </Button>
              <Button variant="outline" size="xl" onClick={add}>
                <Plus size={16} aria-hidden="true" />
                Add Payment
              </Button>
            </div>
            <button type="button" onClick={template} className={`${quietLink} self-start text-body`}>
              Download the CSV template
            </button>
          </div>
        </Field>
      ) : (
        <>
          <Field label="Payments">
            <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4">
              <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                {file ? <FileSpreadsheet size={18} /> : <ReceiptText size={18} />}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="tabular text-body font-medium text-foreground">{`${count(lines.length)}, ${formatMoney(totals(lines).amount, "GHS", true)}`}</span>
                {(file || needAttention > 0) && (
                  <span className="flex min-w-0 gap-2 text-caption text-muted-foreground">
                    {file && <span className="truncate">{file.name}</span>}
                    {needAttention > 0 && <span className="tabular shrink-0 text-destructive-text">{`${needAttention} to fix`}</span>}
                  </span>
                )}
              </span>
              <button type="button" onClick={clearPayments} className={`${quietLink} shrink-0 text-caption`}>
                Remove
              </button>
            </div>
          </Field>
          <div className="flex flex-col gap-2">
            <ProceedButton disabled={!from || !batchName.trim()} onClick={() => setStep("check")} label="Check Payments" />
            {(!from || !batchName.trim()) && <p className="text-caption text-muted-foreground">{blocked}</p>}
          </div>
        </>
      )}

      {overlays}
    </div>
  );
}
