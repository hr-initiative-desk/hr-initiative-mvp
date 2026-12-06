// Builds the .docx from the same rendered blocks the preview shows. Loaded only when a person presses Download, so the
// docx library never weighs on the page. Blank slots stay visible as highlighted [Label]; a draft carries DRAFT in its header.
import type { RBlock, Run } from "./render";
import { documents as c } from "@/ui/copy/documents";

export async function toDocx(blocks: RBlock[], o: { draft: boolean; title: string }): Promise<Blob> {
  const d = await import("docx");
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, Header, BorderStyle, ShadingType } = d;
  const FONT = "Calibri";
  const runOf = (r: Run, extra: Record<string, unknown> = {}) => "text" in r
    ? r.text.split("\n").map((t, i) => new TextRun({ text: t, break: i ? 1 : 0, font: FONT, ...extra }))
    : r.blank
      ? [new TextRun({ text: c.studio.blank(r.label), highlight: "yellow", bold: true, font: FONT, ...extra })]
      : r.value.split("\n").map((t, i) => new TextRun({ text: t, break: i ? 1 : 0, font: FONT, ...extra }));
  const children: (InstanceType<typeof Paragraph> | InstanceType<typeof Table>)[] = [];
  const cell = (t: string, head: boolean) => new TableCell({
    children: [new Paragraph({ children: [new TextRun({ text: t, bold: head, font: FONT, size: 20 })] })],
    shading: head ? { type: ShadingType.CLEAR, color: "auto", fill: "F1E6CC" } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
  });
  for (const b of blocks) {
    if (b.kind === "title") children.push(new Paragraph({ spacing: { before: 120, after: 240 }, children: b.runs.flatMap((r) => runOf(r, { bold: true, size: 36, font: "Georgia" })) }));
    else if (b.kind === "meta") children.push(new Paragraph({ spacing: { after: 120 }, children: b.runs.flatMap((r) => runOf(r, { color: "5A5D64", size: 20 })) }));
    else if (b.kind === "h") children.push(new Paragraph({ spacing: { before: 240, after: 80 }, children: b.runs.flatMap((r) => runOf(r, { bold: true, size: 24, color: "5E450A" })) }));
    else if (b.kind === "p") children.push(new Paragraph({ spacing: { after: 160 }, children: b.runs.flatMap((r) => runOf(r, { size: 22 })) }));
    else if (b.kind === "note") children.push(new Paragraph({ spacing: { before: 160, after: 80 }, children: b.runs.flatMap((r) => runOf(r, { italics: true, size: 18, color: "5A5D64" })) }));
    else if (b.kind === "legal") children.push(new Paragraph({
      spacing: { after: 240 }, border: { top: { style: BorderStyle.SINGLE, size: 6, color: "7A5106" }, bottom: { style: BorderStyle.SINGLE, size: 6, color: "7A5106" } },
      children: b.runs.flatMap((r) => runOf(r, { bold: true, size: 20, color: "7A5106" })),
    }));
    else if (b.kind === "list") for (const it of b.items) children.push(new Paragraph({ bullet: { level: 0 }, children: [new TextRun({ text: it, font: FONT, size: 22 })] }));
    else if (b.kind === "table") children.push(new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      // Even columns across the text width (9640 twips), so LibreOffice and Google Docs lay it out like Word.
      columnWidths: b.head.map(() => Math.floor(9640 / b.head.length)),
      rows: [new TableRow({ tableHeader: true, children: b.head.map((h) => cell(h, true)) }), ...b.rows.map((r) => new TableRow({ children: r.map((x) => cell(x, false)) }))],
    }));
    else if (b.kind === "sign") {
      children.push(new Paragraph({ spacing: { before: 360 }, children: [] }));
      for (const l of b.lines) children.push(new Paragraph({ spacing: { before: 360 }, children: [new TextRun({ text: `${l}: ______________________________________`, font: FONT, size: 22 })] }));
    }
  }
  const doc = new Document({
    creator: "HR Initiative Desk", title: o.title, description: o.draft ? "Draft" : "Approved",
    sections: [{
      properties: { page: { margin: { top: 1200, bottom: 1200, left: 1300, right: 1300 } } },
      headers: o.draft ? { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: c.studio.draftMark, bold: true, color: "9E2A1E", font: FONT, size: 20 })] })] }) } : undefined,
      children,
    }],
  });
  return Packer.toBlob(doc);
}
