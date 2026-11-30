/**
 * A small Excel (.xlsx) writer and reader, so a template can carry dropdowns (data validation), which a CSV can't,
 * and the filled-in file can be read back without a spreadsheet library.
 *
 * Writing: plain worksheets of text and numbers, a bold header row, column widths, text-formatted columns and list
 * dropdowns, zipped without compression. Reading: the first worksheet's cells as text, whether Excel saved them as
 * shared strings, inline strings or numbers. Inflating uses the browser's `DecompressionStream`, so reading runs in
 * the browser only. Formulas, merged cells and styling on read are out of scope.
 */

/* ── Writing ───────────────────────────────────────────────────────────────── */

export interface SheetColumn {
  header: string;
  /** Width in Excel's character units. */
  width?: number;
  /** Keep what's typed as text, so Excel doesn't turn "14 May 1990" into a date number. */
  text?: boolean;
  /** A dropdown on every row below the header. */
  options?: readonly string[];
  /** What Excel says when a typed value isn't one of the options. */
  optionsError?: string;
  /** False makes the dropdown a suggestion: other values can still be typed. Defaults to true. */
  optionsStrict?: boolean;
}

export interface Sheet {
  name: string;
  columns: SheetColumn[];
  /** Data rows under the header. Numbers are written as numbers. */
  rows: (string | number | null)[][];
  /** How many rows the dropdowns cover. Defaults to 500. */
  validationRows?: number;
}

const MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

function xmlEscape(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** 0 → "A", 26 → "AA". */
function columnLetter(index: number): string {
  let n = index + 1;
  let out = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    out = String.fromCharCode(65 + r) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

/** Styles: 0 normal, 1 bold header, 2 text format ("@"). */
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="${MAIN_NS}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

function cellXml(ref: string, value: string | number | null, style: number): string {
  const s = style ? ` s="${style}"` : "";
  if (value === null || value === "") return style ? `<c r="${ref}"${s}/>` : "";
  if (typeof value === "number") return `<c r="${ref}"${s}><v>${value}</v></c>`;
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
}

function sheetXml(sheet: Sheet): string {
  const cols = sheet.columns
    .map(
      (c, i) =>
        `<col min="${i + 1}" max="${i + 1}" width="${c.width ?? 14}" customWidth="1"${c.text ? ` style="2"` : ""}/>`,
    )
    .join("");
  const header = `<row r="1">${sheet.columns.map((c, i) => cellXml(`${columnLetter(i)}1`, c.header, 1)).join("")}</row>`;
  const body = sheet.rows
    .map((row, r) => {
      const n = r + 2;
      const cells = sheet.columns
        .map((c, i) => cellXml(`${columnLetter(i)}${n}`, row[i] ?? null, c.text ? 2 : 0))
        .join("");
      return `<row r="${n}">${cells}</row>`;
    })
    .join("");
  const last = (sheet.validationRows ?? 500) + 1;
  const validations = sheet.columns
    .map((c, i) => ({ c, col: columnLetter(i) }))
    .filter(({ c }) => c.options && c.options.length > 0)
    .map(
      ({ c, col }) =>
        `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="${c.optionsStrict === false ? 0 : 1}" errorTitle="${xmlEscape(c.header)}" error="${xmlEscape(c.optionsError ?? `Please choose from the list.`)}" sqref="${col}2:${col}${last}"><formula1>"${xmlEscape(c.options!.join(","))}"</formula1></dataValidation>`,
    );
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="${MAIN_NS}" xmlns:r="${REL_NS}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${header}${body}</sheetData>${
    validations.length ? `<dataValidations count="${validations.length}">${validations.join("")}</dataValidations>` : ""
  }</worksheet>`;
}

/** The workbook as .xlsx bytes. */
export function buildXlsx(sheets: Sheet[]): Uint8Array {
  const files: [string, string][] = [
    [
      "[Content_Types].xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets
        .map(
          (_, i) =>
            `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
        )
        .join("")}</Types>`,
    ],
    [
      "_rels/.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL_NS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ],
    [
      "xl/workbook.xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="${MAIN_NS}" xmlns:r="${REL_NS}"><sheets>${sheets
        .map((s, i) => `<sheet name="${xmlEscape(s.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
        .join("")}</sheets></workbook>`,
    ],
    [
      "xl/_rels/workbook.xml.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
        .map(
          (_, i) =>
            `<Relationship Id="rId${i + 1}" Type="${REL_NS}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
        )
        .join("")}<Relationship Id="rId${sheets.length + 1}" Type="${REL_NS}/styles" Target="styles.xml"/></Relationships>`,
    ],
    ["xl/styles.xml", STYLES],
    ...sheets.map((s, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)]),
  ];
  return zipStored(files.map(([name, text]) => [name, new TextEncoder().encode(text)]));
}

/** Downloads a workbook. */
export function downloadXlsx(fileName: string, sheets: Sheet[]): void {
  const bytes = buildXlsx(sheets);
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/* ── Zip (stored, no compression) ──────────────────────────────────────────── */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function zipStored(files: [string, Uint8Array][]): Uint8Array {
  const encoder = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const [name, data] of files) {
    const nameBytes = encoder.encode(name);
    const crc = crc32(data);
    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 0, true); // stored
    lv.setUint16(12, 0x21, true); // 1980-01-01
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(14, 0x21, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);

    locals.push(local, data);
    centrals.push(central);
    offset += local.length + data.length;
  }
  const centralSize = centrals.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const parts = [...locals, ...centrals, end];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/* ── Reading ───────────────────────────────────────────────────────────────── */

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** The files in a zip, by name. Only stored and deflated entries, which is all Excel writes. */
async function unzip(buffer: ArrayBuffer): Promise<Map<string, Uint8Array>> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65_557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new Error("not a zip");
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const decoder = new TextDecoder();
  const files = new Map<string, Uint8Array>();
  for (let n = 0; n < count; n++) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error("bad zip");
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const raw = bytes.subarray(start, start + size);
    if (method === 0) files.set(name, raw);
    else if (method === 8) files.set(name, await inflateRaw(raw));
    at += 46 + nameLength + extraLength + commentLength;
  }
  return files;
}

/** One row of the first worksheet: its row number as Excel shows it, and its cells as text, left to right. */
export interface SheetRow {
  row: number;
  cells: string[];
}

/** "AB12" → 27. */
function columnIndex(ref: string): number {
  const letters = /^[A-Z]+/.exec(ref)?.[0] ?? "A";
  return [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
}

/** Every <t> under an element, joined: a shared or inline string with rich-text runs. */
function textOf(el: Element): string {
  return Array.from(el.getElementsByTagNameNS(MAIN_NS, "t"))
    .map((t) => t.textContent ?? "")
    .join("");
}

/** The first worksheet's non-empty rows. Numbers come back as Excel stored them ("50000", "33007" for a date). */
export async function readXlsxRows(buffer: ArrayBuffer): Promise<SheetRow[]> {
  const files = await unzip(buffer);
  const decoder = new TextDecoder();
  const parse = (name: string) => {
    const file = files.get(name);
    return file ? new DOMParser().parseFromString(decoder.decode(file), "application/xml") : null;
  };

  // The first sheet in the workbook, wherever Excel filed it.
  let sheetPath = "xl/worksheets/sheet1.xml";
  const workbook = parse("xl/workbook.xml");
  const rels = parse("xl/_rels/workbook.xml.rels");
  const firstSheet = workbook?.getElementsByTagNameNS(MAIN_NS, "sheet")[0];
  const relId = firstSheet?.getAttributeNS(REL_NS, "id");
  const target = rels
    ? Array.from(rels.getElementsByTagName("Relationship")).find((r) => r.getAttribute("Id") === relId)?.getAttribute("Target")
    : null;
  if (target) sheetPath = target.startsWith("/") ? target.slice(1) : `xl/${target}`;

  const shared = parse("xl/sharedStrings.xml");
  const strings = shared ? Array.from(shared.getElementsByTagNameNS(MAIN_NS, "si")).map(textOf) : [];
  const sheet = parse(sheetPath);
  if (!sheet) throw new Error("no worksheet");

  const rows: SheetRow[] = [];
  for (const rowEl of Array.from(sheet.getElementsByTagNameNS(MAIN_NS, "row"))) {
    const cells: string[] = [];
    Array.from(rowEl.getElementsByTagNameNS(MAIN_NS, "c")).forEach((c, i) => {
      const ref = c.getAttribute("r");
      const col = ref ? columnIndex(ref) : i;
      const type = c.getAttribute("t");
      const v = c.getElementsByTagNameNS(MAIN_NS, "v")[0]?.textContent ?? "";
      cells[col] =
        type === "s" ? (strings[Number(v)] ?? "") : type === "inlineStr" ? textOf(c) : type === "b" ? (v === "1" ? "TRUE" : "FALSE") : v;
    });
    const filled = Array.from(cells, (c) => (c ?? "").trim());
    if (filled.some(Boolean)) rows.push({ row: Number(rowEl.getAttribute("r")) || rows.length + 1, cells: filled });
  }
  return rows;
}

/** An Excel date serial ("33007") as "14 May 1990", for a date column where Excel stored a typed date as a number. */
export function excelSerialToText(serial: string): string {
  if (!/^\d+(\.\d+)?$/.test(serial)) return serial;
  const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(serial)) * 86_400_000);
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(date);
}
