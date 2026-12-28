/**
 * Dev Mode states for Bulk Transfer. Line states are written as CSV and read by the real parser, and file states take
 * their message from it too, so what shows here is what an upload of that file would show.
 */

import type { DevStateGroup } from "@/components/providers/DevStateProvider";
import { CSV_HEADER, duplicateProblem, FILE_NOT_CSV, FILE_TOO_LARGE, FILE_UNREADABLE, findBatch, parseCsv, type BulkLine } from "@/lib/corporate/bulk";

const FILE_STATES = [
  { id: "empty", label: "Nothing uploaded" },
  { id: "uploading", label: "Uploading the file" },
  { id: "checking", label: "Running checks" },
  { id: "checks-failed", label: "Some records failed checks" },
  { id: "checks-all-failed", label: "Every record failed checks" },
  { id: "not-csv", label: "Not a CSV or Excel file" },
  { id: "too-large", label: "File too large (over 5 MB)" },
  { id: "unreadable", label: "Couldn't be read" },
  { id: "file-empty", label: "Empty file" },
  { id: "columns", label: "Missing columns" },
  { id: "header-only", label: "Header, no payments" },
  { id: "duplicate", label: "Already submitted" },
  { id: "second-file", label: "A second file failed" },
] as const;

const LINE_STATES = [
  { id: "clean", label: "All payments good" },
  { id: "name-mismatch", label: "Name check mismatch" },
  { id: "one-error", label: "One needs attention" },
  { id: "all-errors", label: "Every line error" },
  { id: "hundred", label: "100 payments" },
  { id: "hundred-errors", label: "100 payments, 6 need attention" },
] as const;

const BATCH_STATES = [
  { id: "over-limit", label: "Above your limit" },
  { id: "short", label: "Not enough in the account" },
] as const;

const AFTER_STATES = [
  { id: "review", label: "Review" },
  { id: "review-scheduled", label: "Review (scheduled)" },
  { id: "review-left-out", label: "Review, some left out" },
  { id: "waiting", label: "Submitted for approval" },
  { id: "released", label: "Batch on its way" },
] as const;

export type BulkScenario = (
  | (typeof FILE_STATES)[number]
  | (typeof LINE_STATES)[number]
  | (typeof BATCH_STATES)[number]
  | (typeof AFTER_STATES)[number]
)["id"];

export const BULK_FILE_STATES = FILE_STATES.map((s) => s.id);
export const BULK_FILE_LABELS = Object.fromEntries(FILE_STATES.map((s) => [s.id, s.label])) as Record<(typeof FILE_STATES)[number]["id"], string>;

/** The other groups of states. They share one selection with the file states. */
export function bulkDevGroups(value: BulkScenario, onChange: (id: string) => void): DevStateGroup[] {
  return [
    { label: "Lines", states: [...LINE_STATES], value, onChange },
    { label: "Batch can't go yet", states: [...BATCH_STATES], value, onChange },
    { label: "Review and after", states: [...AFTER_STATES], value, onChange },
  ];
}

const GOOD = [
  "Ama Darko,Absa Bank Ghana Limited,030104,0119223477120,ACH,3800.00,October salary",
  "Yaw Mensah,Ecobank Ghana Ltd,080101,1441009873311,GIP,4100.00,October salary",
  "Akua Boakye,GCB Bank PLC,,1001223477990,GCB,3950.00,October salary",
  "Kofi Boateng,AT Money,,0277456789,MOMO,1200.00,October salary",
];

/** One line for each thing that can be wrong with a payment. The last repeats the first. */
const BROKEN = [
  GOOD[0],
  ",Ecobank Ghana Ltd,080101,1441009873311,GIP,4100.00,October salary",
  "Kofi Nyarko,,,9040007712345,ACH,4400.00,October salary",
  "Efua Owusu,Fidelity Bank Limited,,,GIP,3650.00,October salary",
  "Yaw Darko,Stanbic Bank,,12345,GIP,2900.00,October salary",
  "Akua Boakye,GCB Bank PLC,,10012234779,GCB,3950.00,October salary",
  "Abena Sarpong,GCB Bank PLC,,1001223478011,GIP,3100.00,October salary",
  "Kwame Asante,,,0221234567,MOMO,900.00,October salary",
  "Kofi Boateng,AT Money,,02774567,MOMO,1200.00,October salary",
  "Esi Quaye,Absa Bank Ghana Limited,030104,0119223477333,WIRE,1500.00,October salary",
  "Adjoa Frimpong,Stanbic Bank,,9040007712399,ACH,2750.00,October salary",
  "Kwesi Amoah,Absa Bank Ghana Limited,030104,0119223477810,ACH,-500,October salary",
  "Kojo Mensah,GCB Bank PLC,,1.00123E+12,GCB,2100.00,October salary",
  GOOD[0],
];

const FIRST = ["Ama", "Yaw", "Akua", "Kofi", "Efua", "Kwesi", "Abena", "Kwame", "Esi", "Fiifi"];
const LAST = ["Darko", "Mensah", "Boakye", "Nyarko", "Owusu", "Amoah", "Sarpong", "Asante", "Quaye", "Ofori"];

/** A payroll of a hundred, each with their own name and account. */
const HUNDRED = Array.from({ length: 100 }, (_, i) => {
  const name = `${FIRST[i % 10]} ${LAST[(i + Math.floor(i / 10)) % 10]}`;
  return `${name},Absa Bank Ghana Limited,030104,0119223${String(100000 + i)},ACH,${3200 + (i % 12) * 100}.00,October salary`;
});

/** The same payroll with a few bad rows spread through it, where they are hard to find by scrolling. */
const HUNDRED_BROKEN = HUNDRED.map((row, i) => {
  const c = row.split(",");
  if (i === 13) c[0] = "";
  if (i === 28) c[1] = "";
  if (i === 46) c[3] = "12345";
  if (i === 62) c[4] = "WIRE";
  if (i === 77) c[5] = "0";
  if (i === 94) return HUNDRED[0];
  return c.join(",");
});

function read(rows: string[]): BulkLine[] {
  const parsed = parseCsv([CSV_HEADER, ...rows].join("\n"));
  return "lines" in parsed ? parsed.lines : [];
}

function problemOf(text: string): string {
  const parsed = parseCsv(text);
  return "problem" in parsed ? parsed.problem : "";
}

/** Two payments that add up to `total`, for the states that depend on how much the batch is. */
function worth(total: number): BulkLine[] {
  const half = Math.floor(total / 2);
  return read([
    `Accra Steel Works,Absa Bank Ghana Limited,030104,0119223477120,ACH,${half},Invoice 2041`,
    `Tema Logistics,Ecobank Ghana Ltd,080101,1441009873311,GIP,${total - half},Invoice 2042`,
  ]);
}

export interface BulkSnapshot {
  step: "details" | "check" | "review" | "submitted";
  fromId: string;
  batchName: string;
  lines: BulkLine[];
  fileProblem: string;
  reading: boolean;
  /** A file part-way through being sent and checked, held still: its lines and where it has got to. */
  intake?: { phase: "uploading" | "checking" | "result"; lines: BulkLine[] };
  /** For the success screen: whether the batch left or is waiting. */
  outcome?: "awaiting-approval" | "released";
  /** Optional pre-filled schedule for Dev Mode preview. */
  scheduled?: boolean;
}

export function bulkSnapshot(id: BulkScenario, accounts: { id: string; available: number }[], limit: number | undefined): BulkSnapshot {
  const richest = [...accounts].sort((a, b) => b.available - a.available)[0];
  const poorest = [...accounts].sort((a, b) => a.available - b.available)[0];
  const base: BulkSnapshot = { step: "details", fromId: accounts[0]?.id ?? "", batchName: "October payroll", lines: [], fileProblem: "", reading: false };
  const filled: BulkSnapshot = { ...base, step: "check", lines: read(GOOD) };
  const earlier = findBatch("batch-0091");

  switch (id) {
    case "empty":
      return { ...base, step: "details", batchName: "" };
    case "uploading":
      return { ...base, intake: { phase: "uploading", lines: read(GOOD) } };
    case "checking":
      return { ...base, intake: { phase: "checking", lines: read(GOOD) } };
    case "checks-failed":
      return { ...base, intake: { phase: "result", lines: read(HUNDRED_BROKEN) } };
    case "checks-all-failed":
      return { ...base, intake: { phase: "result", lines: read(BROKEN.slice(1, 5)) } };
    case "not-csv":
      return { ...base, fileProblem: FILE_NOT_CSV };
    case "too-large":
      return { ...base, fileProblem: FILE_TOO_LARGE };
    case "unreadable":
      return { ...base, fileProblem: FILE_UNREADABLE };
    case "file-empty":
      return { ...base, fileProblem: problemOf("") };
    case "columns":
      return { ...base, fileProblem: problemOf("name,account,amount\nAma Darko,0119223477120,3800") };
    case "header-only":
      return { ...base, fileProblem: problemOf(CSV_HEADER) };
    case "duplicate":
      return { ...base, fileProblem: earlier ? duplicateProblem(earlier) : "" };
    case "second-file":
      return { ...filled, fileProblem: problemOf(CSV_HEADER) };
    case "clean":
      return filled;
    case "name-mismatch":
      return {
        ...filled,
        lines: read([
          GOOD[0],
          "Yaw Mensah,Ecobank Ghana Ltd,080101,1441009879999,GIP,4100.00,October salary",
          GOOD[2],
          "Kwame Osei,Absa Bank Ghana Limited,030104,0119223470000,ACH,2500.00,October salary",
        ]),
      };
    case "one-error":
      return { ...filled, lines: read([...GOOD.slice(0, 3), BROKEN[8]]) };
    case "all-errors":
      return { ...filled, lines: read(BROKEN) };
    case "hundred":
      return { ...filled, lines: read(HUNDRED) };
    case "hundred-errors":
      return { ...filled, lines: read(HUNDRED_BROKEN) };
    case "over-limit":
      return { ...filled, fromId: richest?.id ?? "", lines: worth((limit ?? 1_000_000) + 50_000) };
    case "short":
      return { ...filled, fromId: poorest?.id ?? "", lines: worth(Math.round(poorest?.available ?? 0) + 5_000) };
    case "review":
      return { ...filled, step: "review" };
    case "review-scheduled":
      return { ...filled, step: "review", scheduled: true };
    case "review-left-out":
      return { ...filled, step: "review", lines: read([...GOOD, BROKEN[8], BROKEN[10]]) };
    case "waiting":
      return { ...filled, step: "submitted", outcome: "awaiting-approval" };
    case "released":
      return { ...filled, step: "submitted", outcome: "released" };
  }
}
