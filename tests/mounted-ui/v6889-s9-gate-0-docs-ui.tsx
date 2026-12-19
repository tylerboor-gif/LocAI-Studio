// v6.8.8.9 session 9, Gate 0 (0.5) mounted: the document card's Preview and the PDF card. The real TaiDocumentCard beside the real PreviewPane (over
// utils/preview.ts, the store the Roundtable's file preview uses), a stand-in launcher for the file's bytes and its parts; the real
// TaiRetrievalApprovals over the real approvals store, asked by the real documents/writeAsk.ts askPdfCopy. Made-up files and lines, no model,
// no network. $0.
// Proves: Preview opens the slide-out pane with the file (a Word file or a PDF as its original, a Markdown file as its numbered parts) and nothing renders
// inside the transcript card ("Hide preview" is gone, no `data-tai-document-parts`); a copy that cannot be fetched says so in the card and opens nothing;
// the PDF card shows the PDF that stays as it is, both new names and every change as asked, "Make the Word file and the PDF" answers yes with the
// args unchanged and Decline no, and a yes with other changes than shown is not approved.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiDocumentCard } from '../../src/components/TaiDocumentCard';
import { PreviewPane } from '../../src/components/PreviewPane';
import { TaiRetrievalApprovals } from '../../src/components/TaiRetrievalApprovals';
import { closePreview, getPreview } from '../../src/utils/preview';
import { askPdfCopy } from '../../src/utils/tai/documents/writeAsk';
import { pdfCopyName, DOCUMENT_PDF_COPY_TOOL, setDocumentTransportForTests, type DocumentInPlay } from '../../src/utils/tai/documents/inPlay';
import { getPendingApprovals, settleApproval } from '../../src/utils/toolApproval';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const q = (h: ParentNode, s: string) => h.querySelector(s) as HTMLElement | null;
const click = async (el: Element | null, what: string) => { assert.ok(el, what); await act(async () => { (el as HTMLElement).click(); await new Promise(r => setTimeout(r, 0)); }); await settle(); };
const mount = async (node: React.ReactNode) => { const host = document.createElement('div'); document.body.append(host); const root = createRoot(host); await act(async () => root.render(node)); await settle(); return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } }; };

const DOCX_PATH = '/Users/made-up/Documents/Dated v2.docx', MD_PATH = '/Users/made-up/Documents/Notes v2.md';
const DOC = (path: string, name: string) => ({ op: 'edit' as const, ok: true, name, path, partsChanged: 1, line: `Changed 1 part of ${name}.` });

await provesAsync({ ...C, id: 'v6889.s9.0_5.preview_opens_the_slide_out_pane_with_the_file_and_nothing_renders_in_the_transcript_card', sourceRef: 'TaiDocumentCard.tsx preview → utils/preview.ts openPreview → PreviewPane.tsx (target.original)' }, async () => {
  closePreview();
  const calls: string[] = [];
  const fetchImpl = (async (url: string) => { calls.push(String(url)); return String(url).includes('/file?') ? new Response(new Blob(['made-up bytes'], { type: 'application/octet-stream' }), { status: 200 }) : new Response('{}', { status: 404 }); }) as typeof fetch;
  setDocumentTransportForTests((async (url: string) => new Response(JSON.stringify(String(url).endsWith('/read') ? { ok: true, kind: 'markdown', total: 2, next: null, parts: [{ id: 1, kind: 'block', text: 'Made-up heading' }, { id: 2, kind: 'block', text: 'A made-up line.' }] } : { ok: true }), { status: 200 })) as typeof fetch);
  const transcript = await mount(<div data-transcript><TaiDocumentCard doc={DOC(DOCX_PATH, 'Dated v2.docx')} turnId="d1" fetchImpl={fetchImpl} /><TaiDocumentCard doc={DOC(MD_PATH, 'Notes v2.md')} turnId="d2" fetchImpl={fetchImpl} /></div>);
  const pane = await mount(<PreviewPane />);
  try {
    assert.equal(getPreview().target, null, 'nothing is open before he presses Preview'); assert.equal(q(pane.host, '[aria-label="Preview"]'), null);
    // a Word file: the pane opens on its original; the card gains nothing
    await click(q(transcript.host, '[data-tai-document="d1"] [data-tai-document-preview]'), 'the Word card\'s Preview button');
    assert.deepEqual(calls, [`/launcher/tai/docs/file?path=${encodeURIComponent(DOCX_PATH)}`], 'the file\'s bytes were asked of the launcher once');
    const t = getPreview().target as Record<string, any>; assert.equal(t.kind, 'file'); assert.equal(t.name, 'Dated v2.docx'); assert.ok(t.original instanceof Blob, 'the bytes are handed to the pane');
    const aside = q(pane.host, 'aside[aria-label="Preview"]')!; assert.ok(aside, 'the slide-out pane is showing');
    assert.equal(q(aside, '.preview-title')!.textContent, 'Dated v2.docx'); assert.equal(q(aside, '.preview-meta')!.textContent, 'TIA');
    assert.ok(q(aside, '[data-preview-provenance="original"]'), 'it opens on the file as it is (Original), not on extracted text');
    assert.equal(q(transcript.host, '[data-tai-document-parts]'), null, 'nothing renders in the transcript'); assert.ok(!/Hide preview/.test(transcript.host.textContent ?? ''));
    assert.equal(q(transcript.host, '[data-tai-document="d1"] [data-tai-document-preview]')!.textContent, 'Preview');
    assert.equal(transcript.host.querySelectorAll('.docx-wrapper, .docx, iframe, object, embed').length, 0, 'no document view inside the card');
    // a Markdown file: the numbered parts, in the pane
    await click(q(transcript.host, '[data-tai-document="d2"] [data-tai-document-preview]'), 'the Markdown card\'s Preview button');
    const t2 = getPreview().target as Record<string, any>; assert.equal(t2.name, 'Notes v2.md.txt'); assert.equal(t2.text, '[1] Made-up heading\n[2] A made-up line.');
    assert.ok(q(pane.host, 'aside[aria-label="Preview"]')!.textContent!.includes('[2] A made-up line.'), 'the pane shows the parts');
    assert.equal(transcript.host.textContent!.includes('A made-up line.'), false, 'and the transcript does not');
    // the close button closes the pane
    await click(q(pane.host, '.preview-close'), 'the pane\'s close button'); assert.equal(getPreview().target, null);
    // a copy that cannot be fetched: said in the card, nothing opens
    const gone = (async () => new Response('{}', { status: 404 })) as typeof fetch;
    const broken = await mount(<TaiDocumentCard doc={DOC(DOCX_PATH, 'Dated v2.docx')} turnId="d3" fetchImpl={gone} />);
    try { await click(q(broken.host, '[data-tai-document-preview]'), 'Preview'); assert.equal(getPreview().target, null, 'nothing opened'); assert.equal(q(broken.host, '[role="status"]')!.textContent, 'LocAI could not open the copy.'); } finally { await broken.unmount(); }
  } finally { closePreview(); await pane.unmount(); await transcript.unmount(); setDocumentTransportForTests(null); }
});

const PDF: DocumentInPlay = { path: '/Users/made-up/Documents/Made-up report.pdf', name: 'Made-up report.pdf', source: 'attached' };
const CHANGES = [{ op: 'text', part: 1, text: 'Report dated 19 December 2026.' }, { op: 'insert', part: 2, text: 'Tea follows the tide table.' }, { op: 'remove', part: 3 }];
const reset = () => { for (const p of [...getPendingApprovals()]) settleApproval(p.id, { approved: false, args: p.args }); };
await provesAsync({ ...C, id: 'v6889.s9.0_5.the_pdf_card_shows_both_names_and_every_change_and_make_answers_yes_decline_no_and_changed_lines_are_not_approved', sourceRef: 'TaiRetrievalApprovals.tsx (DOCUMENT_PDF_COPY_TOOL), documents/writeAsk.ts askPdfCopy' }, async () => {
  reset(); const m = await mount(<TaiRetrievalApprovals />);
  try {
    const name = pdfCopyName(PDF.name);
    for (const yes of [true, false]) {
      let answer: { approved: boolean; name: string } | null = null;
      await act(async () => { void askPdfCopy({ doc: PDF, changes: CHANGES }).then(a => { answer = a; }); await new Promise(r => setTimeout(r, 0)); }); await settle();
      const card = q(m.host, '[data-tai-document-pdf-copy]')!; assert.ok(card, 'the card shows'); assert.equal(card.getAttribute('data-tai-document-pdf-copy'), '3', 'it counts the changes');
      assert.equal(getPendingApprovals().filter(p => p.name === DOCUMENT_PDF_COPY_TOOL).length, 1, 'one card');
      assert.ok(card.textContent!.includes('Copy the PDF into a Word file, make the change, and save a new PDF?'), card.textContent!);
      assert.ok(card.textContent!.includes('Made-up report.pdf stays as it is. The layout may shift.'), 'the PDF is named and stays');
      assert.equal(q(card, '[data-tai-document-pdf-copy-word]')!.textContent, `${name}.docx`); assert.equal(q(card, '[data-tai-document-pdf-copy-pdf]')!.textContent, `${name}.pdf`);
      assert.deepEqual([...card.querySelectorAll('li')].map(l => l.textContent), ['Part 1: Report dated 19 December 2026.', 'After part 2: Tea follows the tide table.', 'Remove part 3'], 'every change, in the order asked');
      assert.equal(card.querySelectorAll('input, textarea').length, 0, 'nothing to edit: his yes is for exactly these changes');
      assert.deepEqual([...card.querySelectorAll('button')].map(b => b.textContent), ['Decline', 'Make the Word file and the PDF']); assert.equal(answer, null);
      await click(yes ? q(card, '[data-tai-document-pdf-copy-approve]') : [...card.querySelectorAll('button')].find(b => b.textContent === 'Decline')!, yes ? 'Make' : 'Decline');
      assert.deepEqual(answer, { approved: yes, name }, yes ? 'yes: approved with the name' : 'no: not approved'); assert.equal(q(m.host, '[data-tai-document-pdf-copy]'), null, 'the card goes');
    }
    // a yes that comes back with other changes than were shown is not approved
    let answer: { approved: boolean } | null = null;
    await act(async () => { void askPdfCopy({ doc: PDF, changes: CHANGES }).then(a => { answer = a; }); await new Promise(r => setTimeout(r, 0)); }); await settle();
    const pending = getPendingApprovals().find(p => p.name === DOCUMENT_PDF_COPY_TOOL)!;
    await act(async () => { settleApproval(pending.id, { approved: true, args: { ...pending.args, changes: [{ op: 'text', part: 1, text: 'Another line.' }] } }); await new Promise(r => setTimeout(r, 0)); }); await settle();
    assert.equal(answer!.approved, false, 'his yes is bound to what was shown');
  } finally { reset(); await m.unmount(); }
});

finishEvidenceSuite('v6889-s9-gate-0-docs-ui');
