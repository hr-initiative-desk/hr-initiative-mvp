// Builds the .docx from the same rendered blocks the preview shows. Loaded only when a person presses Download, so the
// docx library never weighs on the page. Blank slots stay visible as highlighted [Label]; a draft carries DRAFT in its header.
// Layout follows common practice for HR documents: a centered title block, a label and value facts table, numbered sections,
// keep-with-next headings, signature blocks that do not split, and a footer with the title, Confidential and "Page 1 of 4".
import type { RBlock, Run } from "./render";
import { plain } from "./render";
import { documents as c } from "@/ui/copy/documents";

const INK = "1F1A14", GREEN = "1D3B2A", GOLD = "8A6A2F", SAND = "F5F0E8", HAIR = "DED1BA", GREY = "5A5D64";

export async function toDocx(blocks: RBlock[], o: { draft: boolean; title: string; company?: string }): Promise<Blob> {
  const d = await import("docx");
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, Header, Footer, BorderStyle, ShadingType, PageNumber, TabStopType, LevelFormat, Tab } = d;
  const FONT = "Calibri";
  const WIDTH = 9360;
  const runOf = (r: Run, extra: Record<string, unknown> = {}) => "text" in r
    ? r.text.split("\n").map((t, i) => new TextRun({ text: t, break: i ? 1 : 0, font: FONT, ...extra }))
    : r.blank
      ? [new TextRun({ text: c.studio.blank(r.label), highlight: "yellow", bold: true, font: FONT, ...extra })]
      : r.value.split("\n").map((t, i) => new TextRun({ text: t, break: i ? 1 : 0, font: FONT, ...extra }));
  const runsOf = (rs: Run[], extra: Record<string, unknown> = {}) => rs.flatMap((r) => runOf(r, extra));
  const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  const line = (color = HAIR, size = 4) => ({ style: BorderStyle.SINGLE, size, color });
  const children: (InstanceType<typeof Paragraph> | InstanceType<typeof Table>)[] = [];
  let pageBreak = false;
  const para = (opts: ConstructorParameters<typeof Paragraph>[0] & object) => {
    const p = new Paragraph({ ...(opts as object), pageBreakBefore: pageBreak || undefined } as ConstructorParameters<typeof Paragraph>[0]);
    pageBreak = false;
    return p;
  };
  const cellP = (rs: Run[], extra: Record<string, unknown> = {}) => new Paragraph({ spacing: { before: 20, after: 20 }, children: runsOf(rs, { size: 20, ...extra }) });
  const cell = (rs: Run[], o2: { head?: boolean; label?: boolean; w?: number } = {}) => new TableCell({
    children: [cellP(rs, o2.head || o2.label ? { bold: true, color: GREEN, size: o2.label ? 18 : 18, allCaps: true } : {})],
    shading: o2.head || o2.label ? { type: ShadingType.CLEAR, color: "auto", fill: SAND } : undefined,
    width: o2.w ? { size: o2.w, type: WidthType.DXA } : undefined,
    margins: { top: 60, bottom: 60, left: 110, right: 110 },
  });
  const sigLine = (label: string) => new Paragraph({ spacing: { before: 320 }, tabStops: [{ type: TabStopType.RIGHT, position: 4300, leader: "underscore" }], children: [new TextRun({ text: `${label}\t`, font: FONT, size: 20, color: GREY })] });
  let title = "";

  for (const b of blocks) {
    switch (b.kind) {
      case "break": pageBreak = true; break;
      case "title": title = title || plain(b.runs);
        children.push(para({ alignment: AlignmentType.CENTER, spacing: { before: 120, after: 80 }, children: runsOf(b.runs, { bold: true, size: 34, font: "Georgia", color: GREEN, allCaps: true }) })); break;
      case "subtitle":
        children.push(para({ alignment: AlignmentType.CENTER, spacing: { after: 240 }, border: { bottom: line("B9975B", 6) }, children: runsOf(b.runs, { size: 20, color: GOLD, allCaps: true, characterSpacing: 30, bold: true }) })); break;
      case "meta": children.push(para({ spacing: { after: 120 }, children: runsOf(b.runs, { color: GREY, size: 20 }) })); break;
      case "h": children.push(para({ keepNext: true, spacing: { before: 280, after: 100 }, children: b.num
        ? [new TextRun({ text: `${b.num}  `, bold: true, font: "Georgia", size: 26, color: GOLD }), ...runsOf(b.runs, { bold: true, font: "Georgia", size: 26, color: GREEN })]
        : runsOf(b.runs, { bold: true, size: 22, color: GREEN, allCaps: true, characterSpacing: 20 }) })); break;
      case "p": children.push(para({ spacing: { before: 60, after: 140, line: 276 }, children: [
        ...(b.num ? [new TextRun({ text: `${b.num}  `, bold: true, font: FONT, size: 22, color: GOLD })] : []),
        ...(b.lead ? [new TextRun({ text: `${b.lead}. `, bold: true, font: FONT, size: 22, color: GREEN })] : []),
        ...runsOf(b.runs, { size: 22, color: INK }),
      ] })); break;
      case "note": children.push(para({ spacing: { before: 160, after: 80 }, children: runsOf(b.runs, { italics: true, size: 18, color: GREY }) })); break;
      case "legal": children.push(para({
        spacing: { after: 240 }, border: { top: line("7A5106", 6), bottom: line("7A5106", 6) },
        children: runsOf(b.runs, { bold: true, size: 20, color: "7A5106" }),
      })); break;
      case "notice": children.push(new Table({
        width: { size: WIDTH, type: WidthType.DXA }, columnWidths: [WIDTH],
        borders: { top: line(INK), bottom: line(INK), left: line(INK), right: line(INK), insideHorizontal: none, insideVertical: none },
        rows: [new TableRow({ cantSplit: true, children: [new TableCell({
          shading: { type: ShadingType.CLEAR, color: "auto", fill: SAND }, margins: { top: 140, bottom: 140, left: 200, right: 200 },
          children: [new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: b.title, bold: true, allCaps: true, font: FONT, size: 18, color: GREEN, characterSpacing: 20 })] }), new Paragraph({ children: runsOf(b.runs, { size: 20 }) })],
        })] })],
      }), new Paragraph({ spacing: { after: 120 }, children: [] })); break;
      case "facts": children.push(new Table({
        width: { size: WIDTH, type: WidthType.DXA }, columnWidths: [3000, WIDTH - 3000],
        borders: { top: line(INK), bottom: line(INK), left: line(INK), right: line(INK), insideHorizontal: line(HAIR, 2), insideVertical: none },
        rows: b.rows.map((r) => new TableRow({ cantSplit: true, children: [cell([{ text: r.label }], { label: true, w: 3000 }), cell(r.runs, { w: WIDTH - 3000 })] })),
      }), new Paragraph({ spacing: { after: 160 }, children: [] })); break;
      case "grid": {
        const w = Math.floor(WIDTH / b.head.length);
        const widths = b.head.length === 4 ? [900, 4660, 1900, 1900] : b.head.length === 2 ? [3000, WIDTH - 3000] : b.head.map(() => w);
        children.push(new Table({
          width: { size: WIDTH, type: WidthType.DXA }, columnWidths: widths,
          rows: [new TableRow({ tableHeader: true, children: b.head.map((h, j) => cell([{ text: h }], { head: true, w: widths[j] })) }),
            ...b.rows.map((r) => new TableRow({ cantSplit: true, children: r.map((x, j) => cell(x, { w: widths[j] })) }))],
        }), new Paragraph({ spacing: { after: 120 }, children: [] }));
        break;
      }
      case "items": for (const it of b.items) children.push(para(b.check
        ? { spacing: { before: 40, after: 60 }, indent: { left: 360, hanging: 360 }, children: [new TextRun({ text: "☐  ", font: "Segoe UI Symbol", size: 22 }), ...runsOf(it, { size: 22 })] }
        : b.ordered
          ? { numbering: { reference: "steps", level: 0 }, spacing: { before: 40, after: 60 }, children: runsOf(it, { size: 22 }) }
          : { bullet: { level: 0 }, spacing: { before: 40, after: 60 }, children: runsOf(it, { size: 22 }) })); break;
      case "qa": children.push(
        para({ keepNext: true, spacing: { before: 160, after: 40 }, children: runsOf(b.q, { bold: true, size: 22, color: GREEN }) }),
        new Paragraph({ spacing: { after: 120 }, children: runsOf(b.a, { size: 22 }) }),
      ); break;
      case "rule": for (let j = 0; j < b.count; j++) children.push(para({ spacing: { before: 280 }, border: { bottom: line("C9C1B1", 4) }, children: [] })); break;
      case "list": for (const it of b.items) children.push(para({ bullet: { level: 0 }, children: [new TextRun({ text: it, font: FONT, size: 22 })] })); break;
      case "table": children.push(new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        // Even columns across the text width, so LibreOffice and Google Docs lay it out like Word.
        columnWidths: b.head.map(() => Math.floor(WIDTH / b.head.length)),
        rows: [new TableRow({ tableHeader: true, children: b.head.map((h) => cell([{ text: h }], { head: true })) }), ...b.rows.map((r) => new TableRow({ children: r.map((x) => cell([{ text: x }])) }))],
      })); break;
      case "sign":
        children.push(para({ spacing: { before: 240 }, children: [] }));
        for (const l of b.lines) children.push(sigLine(l));
        break;
      case "sign2": {
        const w = Math.floor(WIDTH / b.cols.length);
        children.push(new Table({
          width: { size: WIDTH, type: WidthType.DXA }, columnWidths: b.cols.map(() => w),
          borders: { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none },
          rows: [new TableRow({ cantSplit: true, children: b.cols.map((col) => new TableCell({
            width: { size: w, type: WidthType.DXA }, margins: { right: 240 },
            children: [new Paragraph({ spacing: { before: 200 }, children: [new TextRun({ text: col.head, bold: true, allCaps: true, font: FONT, size: 18, color: GREEN, characterSpacing: 20 })] }), ...col.lines.map(sigLine)],
          })) })],
        }));
        break;
      }
    }
  }
  const foot = [o.company, title || o.title, "Confidential"].filter(Boolean).join("  |  ");
  const doc = new Document({
    creator: "HR Initiative Desk", title: o.title, description: o.draft ? "Draft" : "Approved",
    styles: { default: { document: { run: { font: FONT, size: 22, color: INK } } } },
    numbering: { config: [{ reference: "steps", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.START, style: { paragraph: { indent: { left: 420, hanging: 300 } } } }] }] },
    sections: [{
      properties: { page: { margin: { top: 1100, bottom: 1000, left: 1440, right: 1440 } } },
      headers: o.draft ? { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: c.studio.draftMark, bold: true, color: "9E2A1E", font: FONT, size: 20 })] })] }) } : undefined,
      footers: { default: new Footer({ children: [new Paragraph({
        border: { top: line("B9975B", 4) }, tabStops: [{ type: TabStopType.RIGHT, position: WIDTH }],
        children: [
          new TextRun({ text: foot, font: FONT, size: 16, color: "888888" }),
          new TextRun({ children: [new Tab(), "Page ", PageNumber.CURRENT, " of ", PageNumber.TOTAL_PAGES], font: FONT, size: 16, color: GREY, bold: true }),
        ],
      })] }) },
      children,
    }],
  });
  return Packer.toBlob(doc);
}
