/**
 * The pieces the Word letter of request and the signatory sheet of the application form share
 * (request-letter-docx.ts). Both are printed outside the app, so they carry their own colours (the app's tokens and theme
 * don't reach paper) and are laid out in fixed twips so Word shows them the same every time.
 *
 * `signatoryPage` is the template page both documents end with (bank call, 2026-12-18): many blank rows, because the
 * form can't know how many people the account's mandate needs. The signatories fill it in by hand.
 */

import {
  AlignmentType,
  BorderStyle,
  HeightRule,
  ImageRun,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
  type ParagraphChild,
} from "docx";

export const FONT = "Arial";
export const INK = "111111";
export const MUTED = "5F5F5F";
export const RULE = "BDBDBD";
export const HEAD_FILL = "F3F3F3";
export const AMBER = "FFC423";
/** The bank's form is printed on its yellow; the lighter tint carries the table headings. */
export const FORM_YELLOW = "FFE04D";
export const FORM_YELLOW_SOFT = "FFF4C2";
export const FORM_GREY = "E4E7EA";
export const FORM_SLATE = "2F3B45";

/** A4 in twips, with 20mm margins. `USABLE` is the width a portrait table shares; `LANDSCAPE_USABLE` the landscape one. */
export const PAGE = { width: 11906, height: 16838, margin: 1134 };
export const USABLE = PAGE.width - PAGE.margin * 2;
export const LANDSCAPE_USABLE = PAGE.height - PAGE.margin * 2;

/** How many blank lines the signatory page has: enough for any mandate seen so far (bank call, 2026-12-18). */
export const SIGNATORY_SLOTS = 20;

type Align = (typeof AlignmentType)[keyof typeof AlignmentType];

const line = { style: BorderStyle.SINGLE, size: 4, color: RULE };
export const cellBorders = { top: line, bottom: line, left: line, right: line };
const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
export const noBorders = { top: none, bottom: none, left: none, right: none };
export const noTableBorders = { ...noBorders, insideHorizontal: none, insideVertical: none };

export function run(
  text: string,
  opts: { bold?: boolean; size?: number; color?: string; italics?: boolean } = {},
): TextRun {
  return new TextRun({
    text,
    font: FONT,
    size: opts.size ?? 20,
    bold: opts.bold,
    italics: opts.italics,
    color: opts.color ?? INK,
  });
}

export function para(
  children: ParagraphChild[] | string,
  opts: { align?: Align; before?: number; after?: number; line?: number; keepNext?: boolean } = {},
): Paragraph {
  return new Paragraph({
    children: typeof children === "string" ? [run(children)] : children,
    alignment: opts.align,
    keepNext: opts.keepNext,
    spacing: { before: opts.before ?? 0, after: opts.after ?? 120, line: opts.line ?? 300 },
  });
}

export function heading(text: string, opts: { before?: number } = {}): Paragraph {
  return new Paragraph({
    children: [run(text, { bold: true, size: 22 })],
    spacing: { before: opts.before ?? 280, after: 120 },
    keepNext: true,
  });
}

export function muted(text: string, after = 120): Paragraph {
  return new Paragraph({ children: [run(text, { size: 17, color: MUTED })], spacing: { before: 60, after } });
}

export interface CellOptions {
  bold?: boolean;
  align?: Align;
  head?: boolean;
  size?: number;
  fill?: string;
  color?: string;
  span?: number;
  /** Row height in twips, at least. */
  vAlignCenter?: boolean;
}

export function cell(text: string, width: number, opts: CellOptions = {}): TableCell {
  const fill = opts.fill ?? (opts.head ? HEAD_FILL : undefined);
  return new TableCell({
    width: { size: width, type: WidthType.DXA },
    borders: cellBorders,
    columnSpan: opts.span,
    shading: fill ? { type: ShadingType.CLEAR, color: "auto", fill } : undefined,
    margins: { top: 60, bottom: 60, left: 80, right: 80 },
    verticalAlign: opts.vAlignCenter ? VerticalAlign.CENTER : undefined,
    children: [
      new Paragraph({
        alignment: opts.align,
        spacing: { before: 0, after: 0 },
        children: [
          run(text, { bold: opts.bold || opts.head, size: opts.size ?? (opts.head ? 16 : 17), color: opts.color }),
        ],
      }),
    ],
  });
}

/** A table whose columns are fixed in twips, so Word lays it out the same way every time. */
export function grid(
  headers: { label: string; width: number; align?: Align }[],
  rows: string[][],
  aligns: Align[] = [],
  opts: { headFill?: string } = {},
): Table {
  const widths = headers.map((h) => h.width);
  return new Table({
    width: { size: widths.reduce((a, b) => a + b, 0), type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: widths,
    rows: [
      new TableRow({
        tableHeader: true,
        children: headers.map((h) => cell(h.label, h.width, { head: true, align: h.align, fill: opts.headFill })),
      }),
      ...rows.map(
        (r) =>
          new TableRow({
            cantSplit: true,
            children: r.map((text, i) => cell(text, widths[i], { align: aligns[i] })),
          }),
      ),
    ],
  });
}

/** Scales relative column widths to a page width, so adding a column can never push a table past the margin. */
export function scaleWidths<T extends { width: number }>(cols: T[], total: number): T[] {
  const sum = cols.reduce((a, c) => a + c.width, 0);
  return cols.map((c) => ({ ...c, width: Math.floor((c.width * total) / sum) }));
}

/** The GCB mark as PNG bytes, drawn from the app's own SVG. Null where it can't be (a document is still made without it). */
export async function loadLogoPng(): Promise<{ data: Uint8Array; width: number; height: number } | null> {
  try {
    const res = await fetch("/brands/gcb.svg");
    const svg = await res.text();
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    // Drawn at four times the printed size, so it stays sharp on paper.
    const width = 200;
    const height = Math.round((width * 43.0555) / 50);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d")?.drawImage(img, 0, 0, width, height);
    URL.revokeObjectURL(url);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return null;
    return { data: new Uint8Array(await blob.arrayBuffer()), width, height };
  } catch {
    return null;
  }
}

/** The logo as a paragraph child at a printed width in pixels (about 0.75pt each), or nothing. */
export function logoRun(logo: { data: Uint8Array; width: number; height: number } | null, printedWidth = 56): ImageRun | null {
  if (!logo) return null;
  return new ImageRun({
    type: "png",
    data: logo.data,
    transformation: { width: printedWidth, height: Math.round((printedWidth * logo.height) / logo.width) },
  });
}

/**
 * The signatory page: a title, one line of instruction and `SIGNATORY_SLOTS` blank rows. Both documents end with it.
 * It carries no names, because nothing about the mandate is looked up online; the signatories write them.
 */
export function signatoryPage(opts: { title: string; intro: string; business: string; reference: string }): (Paragraph | Table)[] {
  const cols = scaleWidths(
    [
      { label: "No.", width: 520, align: AlignmentType.CENTER },
      { label: "Name", width: 2900 },
      { label: "Position", width: 2000 },
      { label: "Signature", width: 2700 },
      { label: "Date", width: 1300 },
    ],
    USABLE,
  );
  const blank = Array.from({ length: SIGNATORY_SLOTS }, (_, i) => String(i + 1));
  return [
    new Paragraph({
      spacing: { before: 0, after: 80 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 18, color: AMBER, space: 6 } },
      children: [run(opts.title, { bold: true, size: 28 })],
    }),
    para([run(`${opts.business} · ${opts.reference}`, { size: 17, color: MUTED })], { after: 80 }),
    para(opts.intro, { after: 160, line: 280 }),
    new Table({
      width: { size: USABLE, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: cols.map((c) => c.width),
      rows: [
        new TableRow({
          tableHeader: true,
          children: cols.map((c) => cell(c.label, c.width, { head: true, align: c.align })),
        }),
        ...blank.map(
          (n) =>
            new TableRow({
              cantSplit: true,
              height: { value: 520, rule: HeightRule.ATLEAST },
              children: cols.map((c, i) => cell(i === 0 ? n : "", c.width, { align: c.align, color: MUTED })),
            }),
        ),
      ],
    }),
  ];
}
