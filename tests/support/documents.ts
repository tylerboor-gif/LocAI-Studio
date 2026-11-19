// Small, real PDF and Word (.docx) files for tests: a one-page PDF whose text pdf.js can extract, a PDF with no text (as a
// scanned page reads), and a .docx with its document body. Built in memory; nothing is read from disk. $0.
import { createZip } from '../../src/utils/zip';
import { setPdfModuleForTests } from '../../src/utils/documentSources';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

/** A valid one-page PDF. Each line becomes one text line; no line means a page with no text (like a scanned page). */
export function pdfBytes(lines: string[]): Uint8Array {
  const esc = (s: string) => s.replace(/[\\()]/g, c => `\\${c}`);
  const stream = lines.length ? `BT /F1 12 Tf 14 TL 72 720 Td ${lines.map(l => `(${esc(l)}) Tj T*`).join(' ')} ET` : '';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${body}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}

/** A minimal .docx: one paragraph per line in word/document.xml. */
export function docxBlob(paragraphs: string[]): Blob {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const body = paragraphs.map(p => `<w:p><w:r><w:t>${esc(p)}</w:t></w:r></w:p>`).join('');
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`;
  const enc = new TextEncoder();
  return createZip([
    { name: '[Content_Types].xml', data: enc.encode('<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>') },
    { name: 'word/document.xml', data: enc.encode(xml) },
  ]);
}

/** Node has no DOMMatrix, which pdf.js reads when it loads; the app's web view has one. Text extraction needs only the
 *  constructor and the six numbers, so tests that read a real PDF install this. */
export function installDomMatrixForPdf(): void {
  const g = globalThis as Record<string, unknown>;
  if (g.DOMMatrix) return;
  g.DOMMatrix = class DOMMatrix {
    a = 1; b = 0; c = 0; d = 1; e = 0; f = 0;
    constructor(init?: number[]) { if (Array.isArray(init) && init.length >= 6) [this.a, this.b, this.c, this.d, this.e, this.f] = init; }
    multiplySelf() { return this; } preMultiplySelf() { return this; } translateSelf() { return this; } scaleSelf() { return this; } invertSelf() { return this; }
  };
}

/** The REAL pdf.js, run in Node. The app points pdf.js at its bundled worker URL, which Node's loader cannot open, so the
 *  test seam (documentSources.setPdfModuleForTests) gets pdf.js's own getDocument with the worker file on disk. Text
 *  extraction is pdf.js's, unchanged. */
export async function useRealPdfJsInNode(): Promise<void> {
  installDomMatrixForPdf();
  const real = await import('pdfjs-dist/legacy/build/pdf.mjs');
  real.GlobalWorkerOptions.workerSrc = pathToFileURL(resolve('node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs')).href;
  setPdfModuleForTests({ GlobalWorkerOptions: {}, getDocument: real.getDocument });
}
