// v6.8.8.9 session 9, Gate 0 (0.5): documents. The real runDeepTool (turn/deepTools.ts, the PDF path) with recording stand-ins for the document
// service (docCall), the page read (readPage), the folder card and the PDF card; the real documents/inPlay.ts (PDF_OFFER_LINE, pdfPartsEdited,
// pdfCopyName, pdfCopyDoneLine, partLine); the real memory/rollingSummary.ts cutOffReply and its two uses, memory/thread.ts carryThread and
// memory/observer.ts endedSession. The Word worker's header, footer and text-box parts are proved over the real worker in
// scripts/locai-doc-headers.test.mjs, the card in tests/mounted-ui/v6889-s9-gate-0-docs-ui.tsx. Made-up files and lines, no Mac, no model, no network. $0.
// Proves:
//   1 a PDF edit says PDF_OFFER_LINE once, asks the one PDF card with his changes, and on his yes makes a Word file named for the PDF with the changes made
//     (`create`, then `export` of that file): ops create then export, the route's document is the .pdf with the .docx beside it (`word`), one folder card at
//     most (with writing off the create is asked again after it), and the line ends pdfCopyDoneLine; on his no nothing is written; a part the PDF does not
//     have, a PDF longer than one read, a failed create and a failed export each end in LocAI's own words with the route saying which.
//   2 pdfPartsEdited: text replaces, insert goes after, remove drops, a part that does not exist is null; pdfCopyName; partLine marks a header, a footer and a
//     text box (with its section) so the brain can name the one he means.
//   3 cutOffReply: a reply that stopped at its output limit with no call and no final mark is not carried (carryThread) and is left out of the observer's
//     summary input; a reply that ended its sentence, ended for another reason, or called a tool is carried.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { runDeepTool } from '../../src/utils/tai/turn/deepTools';
import { PDF_OFFER_LINE, pdfCopyName, pdfCopyDoneLine, pdfPartsEdited, partLine, documentDoneLine, documentSaidLine, DOCUMENT_PDF_COPY_TOOL, type DocumentInPlay, type DocumentResult, type DocumentPart } from '../../src/utils/tai/documents/inPlay';
import { cutOffReply, LIMIT_FINISH_REASONS, leftOutTurns } from '../../src/utils/tai/memory/rollingSummary';
import { carryThread } from '../../src/utils/tai/memory/thread';
import { endedSession, createMemoryObserver } from '../../src/utils/tai/memory/observer';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnV1, TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Body = Record<string, any>;
const FOLDER = '/Users/made-up/Documents/Reports';
const PDF: DocumentInPlay = { path: `${FOLDER}/Made-up report.pdf`, name: 'Made-up report.pdf', source: 'attached' };
const PARTS: DocumentPart[] = [{ id: 1, kind: 'block', text: 'Report dated 12 December 2026.' }, { id: 2, kind: 'block', text: 'The tide table is on page two.' }, { id: 3, kind: 'block', text: 'Signed by the harbour master.' }];
const CHANGES = [{ op: 'text', part: 1, text: 'Report dated 19 December 2026.' }, { op: 'insert', part: 2, text: 'Tea follows the tide table.' }, { op: 'remove', part: 3 }];
const EDITED = [{ kind: 'paragraph', text: 'Report dated 19 December 2026.' }, { kind: 'paragraph', text: 'The tide table is on page two.' }, { kind: 'paragraph', text: 'Tea follows the tide table.' }];
const NAME = pdfCopyName('Made-up report.pdf');
const wordRes = (): DocumentResult => ({ ok: true, path: `${FOLDER}/${NAME}.docx`, name: `${NAME}.docx`, kind: 'word', partsChanged: 3 });
const pdfRes = (): DocumentResult => ({ ok: true, path: `${FOLDER}/${NAME}.pdf`, name: `${NAME}.pdf`, kind: 'pdf', partsChanged: 3 });
const quietSeat = (): TaiResponder => ({ source: 'qwen-local', label: 'seat', streaming: true, model: { requested: 's', resolved: 's' }, async availability() { return { available: true, state: 'ready' }; }, async prepare() {}, async close() {}, async respond() { return ''; } }) as never;

interface Rig { ops: Array<{ op: string; body: Body }>; folderAsks: Array<{ op: string; spokenBefore: string }>; pdfAsks: Array<{ changes: unknown[]; name: string }>; oldCopyAsks: number }
async function turn(o: { approve?: boolean; changes?: unknown[]; page?: unknown; docs?: (n: number, op: string, body: Body) => any; folder?: boolean } = {}) {
  const rig: Rig = { ops: [], folderAsks: [], pdfAsks: [], oldCopyAsks: 0 }, routes: Array<Record<string, any>> = []; let spoken = '';
  const out = await runDeepTool({ text: 'Change the date in the report to the nineteenth.', words: '', calls: [{ id: 'call_1', name: 'document', arguments: JSON.stringify({ kind: 'edit', changes: o.changes ?? CHANGES }) }], seat: quietSeat(),
    context: { turnIndex: 1, origin: 'typed', currentTurnId: 'p-1', sessionId: 's-pdf', history: [], signal: new AbortController().signal, document: { inPlay: PDF, page: null }, onText: (t: string) => { spoken += t; }, onRoute: (r: Record<string, any>) => { routes.push(r); } } as unknown as TaiResponderContext,
    deps: { replay: () => false,
      readPage: (async () => o.page ?? { page: { kind: 'text', parts: PARTS, total: 3, next: null } }) as never,
      docCall: (async (op: string, body: Body) => { rig.ops.push({ op, body }); return (o.docs ?? ((_n: number, p: string) => (p === 'create' ? wordRes() : pdfRes())))(rig.ops.length, op, body); }) as never,
      folderFor: (async () => FOLDER) as never,
      askFolder: (async (a: { op: string }) => { rig.folderAsks.push({ op: a.op, spokenBefore: spoken }); return o.folder ? { approved: true, folder: FOLDER } : { approved: false, folder: FOLDER }; }) as never,
      askPdfCopy: (async (a: { changes: unknown[]; doc: DocumentInPlay }) => { rig.pdfAsks.push({ changes: a.changes, name: pdfCopyName(a.doc.name) }); return { approved: o.approve !== false, name: pdfCopyName(a.doc.name) }; }) as never,
      askNewCopy: (async () => { rig.oldCopyAsks++; return { approved: false, name: '' }; }) as never } });
  return { out, spoken, routes, ...rig };
}
const docOf = (t: { routes: Array<Record<string, any>> }) => t.routes.filter(r => r.document).at(-1)?.document;
const writeOffThen = (res: (op: string) => any) => (n: number, op: string) => (n === 1 ? { ok: false, code: 'DOCUMENTS_WRITE_OFF', error: 'Writing documents is off.' } : res(op));

await provesAsync({ ...C, id: 'v6889.s9.0_5.a_pdf_edit_on_his_yes_makes_a_word_copy_with_the_changes_then_a_pdf_from_it', sourceRef: 'turn/deepTools.ts runDocument (cannot === pdf): askPdfCopy, create, export' }, async () => {
  const t = await turn();
  assert.deepEqual(t.ops.map(o => o.op), ['create', 'export'], 'create the Word copy, then export it as the PDF');
  assert.equal(t.pdfAsks.length, 1, 'one PDF card'); assert.equal(t.oldCopyAsks, 0, 'the old new-Word-file card is not used for a PDF'); assert.equal(t.folderAsks.length, 0, 'writing was on: no folder card');
  assert.deepEqual(t.pdfAsks[0]!.changes, CHANGES.map(c => ({ op: c.op, part: c.part, ...(c.text ? { text: c.text } : {}) })), 'the card shows his changes exactly');
  const c = t.ops[0]!.body; assert.equal(c.kind, 'word'); assert.equal(c.name, NAME); assert.deepEqual(c.parts, EDITED, 'the PDF\'s text with the three changes made, as paragraphs'); assert.equal('path' in c, false, 'the PDF itself is never sent');
  assert.equal(t.ops[1]!.body.path, `${FOLDER}/${NAME}.docx`, 'the PDF is made from the Word copy just written');
  assert.ok(t.spoken.startsWith(PDF_OFFER_LINE), 'LocAI said the whole path first: ' + t.spoken); assert.ok(t.out.endsWith(pdfCopyDoneLine(wordRes(), pdfRes())), t.out);
  assert.ok(t.out.includes('the original is unchanged'));
  const d = docOf(t); assert.equal(d.op, 'export'); assert.equal(d.ok, true); assert.ok(String(d.path).endsWith('.pdf'), 'the route\'s document is the new PDF'); assert.ok(String(d.word.path).endsWith('.docx'), 'and the Word file is beside it');
  assert.equal(d.name, `${NAME}.pdf`); assert.equal(d.partsChanged, 3);
});
await provesAsync({ ...C, id: 'v6889.s9.0_5.with_writing_off_one_folder_card_is_asked_then_the_create_runs_again_and_the_pdf_follows', sourceRef: 'turn/deepTools.ts runDocument (PDF path, DOCUMENTS_WRITE_OFF)' }, async () => {
  const t = await turn({ folder: true, docs: writeOffThen(op => (op === 'create' ? wordRes() : pdfRes())) });
  assert.deepEqual(t.ops.map(o => o.op), ['create', 'create', 'export']); assert.equal(JSON.stringify(t.ops[1]!.body), JSON.stringify(t.ops[0]!.body), 'the same create again');
  assert.equal(t.folderAsks.length, 1, 'at most one folder card'); assert.equal(t.folderAsks[0]!.op, 'create'); assert.ok(t.folderAsks[0]!.spokenBefore.includes(PDF_OFFER_LINE), 'asked after the offer was said, with nothing of the worker\'s');
  assert.ok(t.out.endsWith(pdfCopyDoneLine(wordRes(), pdfRes()))); assert.equal(docOf(t).asked, 'yes'); assert.ok(String(docOf(t).path).endsWith('.pdf'));
  const no = await turn({ folder: false, docs: writeOffThen(() => wordRes()) });
  assert.deepEqual(no.ops.map(o => o.op), ['create'], 'on his no to the folder nothing more is made'); assert.equal(docOf(no).code, 'DOCUMENTS_WRITE_OFF'); assert.equal(docOf(no).asked, 'no'); assert.ok(!('pdf' in (docOf(no) ?? {})));
});
await provesAsync({ ...C, id: 'v6889.s9.0_5.on_his_no_nothing_is_written_and_a_part_the_pdf_does_not_have_or_a_long_pdf_or_a_failed_step_is_said_in_locais_words', sourceRef: 'turn/deepTools.ts runDocument (PDF path: declined, NO_SUCH_PART, PDF_TOO_LONG, create and export failures)' }, async () => {
  const no = await turn({ approve: false });
  assert.equal(no.ops.length, 0, 'declined: no document call'); assert.equal(no.out, PDF_OFFER_LINE, 'only the offer was said'); assert.equal(docOf(no).code, 'PDF_READ_IN_PAGE'); assert.equal(docOf(no).asked, 'no'); assert.equal(no.folderAsks.length, 0);
  const none = await turn({ changes: [] }); assert.equal(none.pdfAsks.length, 0, 'no change named: no card'); assert.equal(none.ops.length, 0);
  const bad = await turn({ changes: [{ op: 'text', part: 9, text: 'Nowhere.' }] });
  assert.equal(bad.ops.length, 0, 'a part the PDF does not have makes nothing'); assert.equal(docOf(bad).code, 'NO_SUCH_PART'); assert.equal(docOf(bad).ok, false);
  const long = await turn({ page: { page: { kind: 'text', parts: PARTS, total: 40, next: 4 } } });
  assert.equal(long.ops.length, 0); assert.equal(docOf(long).code, 'PDF_TOO_LONG'); assert.ok(long.out.includes(documentSaidLine('PDF_TOO_LONG', 'worker words')), long.out); assert.ok(!long.out.includes('worker words'));
  const unreadable = await turn({ page: { code: 'PDF_READ_FAILED', error: 'a worker sentence' } });
  assert.equal(unreadable.ops.length, 0); assert.equal(docOf(unreadable).code, 'PDF_READ_FAILED'); assert.ok(!unreadable.out.includes('a worker sentence'));
  const failCreate = await turn({ docs: () => ({ ok: false, code: 'OUTSIDE_APPROVED_FOLDER', error: 'worker says no' }) });
  assert.deepEqual(failCreate.ops.map(o => o.op), ['create']); assert.equal(docOf(failCreate).ok, false); assert.equal(docOf(failCreate).code, 'OUTSIDE_APPROVED_FOLDER'); assert.ok(!failCreate.out.includes('worker says no'), 'the worker\'s sentence is never said');
  const failExport = await turn({ docs: (_n: number, op: string) => (op === 'create' ? wordRes() : { ok: false, code: 'EXPORT_FAILED', error: 'worker export words' }) });
  assert.deepEqual(failExport.ops.map(o => o.op), ['create', 'export']);
  assert.ok(failExport.out.includes(documentDoneLine(wordRes(), 'create')) && failExport.out.includes(documentSaidLine('EXPORT_FAILED', 'worker export words')), 'both are said: the Word file was made, the PDF was not: ' + failExport.out);
  assert.ok(!failExport.out.includes('worker export words')); const d = docOf(failExport); assert.equal(d.ok, true); assert.equal(d.pdf.ok, false); assert.ok(String(d.path).endsWith('.docx'), 'the route keeps the Word file that was made');
});

proves({ ...C, id: 'v6889.s9.0_5.pdfPartsEdited_replaces_inserts_after_removes_and_refuses_a_part_that_is_not_there', sourceRef: 'documents/inPlay.ts pdfPartsEdited, pdfCopyName, partLine' }, () => {
  assert.deepEqual(pdfPartsEdited(PARTS, CHANGES), EDITED); assert.deepEqual(pdfPartsEdited(PARTS, []), PARTS.map(p => ({ kind: 'paragraph', text: p.text })), 'no change: the PDF\'s text as it is');
  assert.deepEqual(pdfPartsEdited(PARTS, [{ op: 'insert', part: 1, text: 'A' }, { op: 'insert', part: 1, text: 'B' }]).map(p => p!.text).slice(0, 3), ['Report dated 12 December 2026.', 'A', 'B'], 'two inserts after one part keep their order');
  assert.equal(pdfPartsEdited(PARTS, [{ op: 'text', part: 4, text: 'x' }]), null); assert.equal(pdfPartsEdited(PARTS, [{ op: 'remove', part: 0 }]), null);
  assert.equal(pdfCopyName('Plan v2.final.pdf'), 'Plan v2.final edited'); assert.equal(pdfCopyName('.pdf'), 'Document edited'); assert.ok(pdfCopyName('x'.repeat(300) + '.pdf').length <= 107);
  assert.equal(partLine({ id: 1, kind: 'paragraph', text: 'Dated 12 December', where: 'header', section: 1 } as DocumentPart), '[1] (header) Dated 12 December');
  assert.equal(partLine({ id: 2, kind: 'paragraph', text: 'First page header', where: 'header', section: 2, which: 'first page' } as DocumentPart), '[2] (header of section 2, first page) First page header');
  assert.equal(partLine({ id: 3, kind: 'paragraph', text: 'Page 1', where: 'footer', section: 1 } as DocumentPart), '[3] (footer) Page 1');
  assert.equal(partLine({ id: 4, kind: 'paragraph', text: 'Boxed', where: 'text box', in: 'body' } as DocumentPart), '[4] (text box) Boxed'); assert.equal(partLine({ id: 5, kind: 'paragraph', text: 'In header box', where: 'text box', in: 'header', section: 3 } as DocumentPart), '[5] (text box in the header of section 3) In header box');
  assert.equal(partLine({ id: 6, kind: 'paragraph', text: 'Body', style: 'Heading 1' }), '[6] (Heading 1) Body', 'a body part reads as before'); assert.equal(partLine({ id: 7, kind: 'paragraph', text: 'Plain', style: 'Normal' }), '[7] Plain');
  assert.equal(DOCUMENT_PDF_COPY_TOOL, 'tai_document_pdf_copy');
});

/* ───────────── 3: a reply cut at its limit is not carried ───────────── */
let at = 0;
const u = (id: string, text: string) => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', revisions: 0, startedAt: ++at, updatedAt: at }) as unknown as TaiTurnV1;
const r = (id: string, text: string, extra: Record<string, unknown> = {}) => ({ id, role: 'assistant', responseId: `resp-${id}`, source: 'qwen-local', generatedText: text, heardText: text, heardMs: 1, delivery: 'completed', status: 'final', startedAt: ++at, updatedAt: at, ...extra }) as unknown as TaiTurnV1;
const CUT = 'Let me think about what the made-up harbour master would say if the tide table were';
const LEN = { generationReceipt: { finishReason: 'length' } };
proves({ ...C, id: 'v6889.s9.0_5.cutOffReply_reads_the_generations_finish_reason_the_route_and_the_last_mark_never_the_meaning', sourceRef: 'memory/rollingSummary.ts cutOffReply' }, () => {
  assert.deepEqual([...LIMIT_FINISH_REASONS], ['length', 'max_tokens', 'MAX_TOKENS', 'max_output_tokens']);
  assert.equal(cutOffReply(r('a', CUT, LEN) as never), true, 'stopped at the limit, no final mark, no call');
  assert.equal(cutOffReply(r('a', CUT, { generationReceipt: { pccCall: { finishReason: 'MAX_TOKENS' } } }) as never), true, 'the private cloud\'s own finish reason');
  for (const reason of ['max_tokens', 'max_output_tokens']) assert.equal(cutOffReply(r('a', CUT, { generationReceipt: { finishReason: reason } }) as never), true, reason);
  assert.equal(cutOffReply(r('a', 'It would say the tide table is right.', LEN) as never), false, 'it ended its sentence: carried even though it hit the limit');
  assert.equal(cutOffReply(r('a', 'Is that the tide table?', LEN) as never), false); assert.equal(cutOffReply(r('a', 'Is that the "tide table?"', LEN) as never), false, 'a closing quote after the mark');
  assert.equal(cutOffReply(r('a', CUT, { generationReceipt: { finishReason: 'stop' } }) as never), false, 'it ended for another reason'); assert.equal(cutOffReply(r('a', CUT) as never), false, 'no receipt, no claim');
  assert.equal(cutOffReply(r('a', CUT, { ...LEN, route: { deepTool: { ran: 'look_up', outcome: 'done' } } }) as never), false, 'a reply that called a tool is not cut off');
  assert.equal(cutOffReply(r('a', CUT, { ...LEN, route: { macCommand: { outcome: 'done' } } }) as never), false);
  assert.equal(cutOffReply(u('x', CUT) as never), false, 'a user turn is never one');
});
const prior = (turns: TaiTurnV1[]) => ({ sessionId: 'z-run', mode: 'qwen-local', endedAt: 10_000, turns, restrictionsKnown: true });
const carried = (turns: TaiTurnV1[]) => carryThread(prior(turns), null, 10_000 + 60_000)?.turns.map(t => t.id) ?? [];
proves({ ...C, id: 'v6889.s9.0_5.carryThread_leaves_out_a_cut_off_reply_and_the_ask_it_answered_and_carries_the_rest', sourceRef: 'memory/thread.ts carryThread (cutOffReply)' }, () => {
  assert.deepEqual(carried([u('u1', 'Where does the shelf go?'), r('r1', 'Above the desk.'), u('u2', 'What would the harbour master say?'), r('r2', CUT, LEN)]), ['carried:u1', 'carried:r1'], 'the 616 tokens of reasoning that were cut off do not become the next conversation');
  assert.equal(carryThread(prior([u('u2', 'What would the harbour master say?'), r('r2', CUT, LEN)]), null, 70_000), null, 'nothing else to carry: no thread');
  assert.deepEqual(carried([u('u1', 'Where does the shelf go?'), r('r1', 'Above the desk.', LEN)]), ['carried:u1', 'carried:r1'], 'a limit that ended on a full sentence is carried');
  assert.deepEqual(carried([u('u1', 'Where does the shelf go?'), r('r1', CUT, { generationReceipt: { finishReason: 'stop' } })]), ['carried:u1', 'carried:r1']);
  assert.deepEqual(carried([u('u2', 'What would the harbour master say?'), r('r2', CUT, LEN), u('u3', 'What is 15% of 80?'), r('r3', 'It is 12.')]), ['carried:u3', 'carried:r3']);
  const turns = [{ id: 'a', role: 'user' }, { id: 'b', role: 'assistant' }];
  assert.deepEqual([...leftOutTurns(turns, () => 'words', t => t.id === 'b')].sort(), ['a', 'b']);
});
const session = (turns: unknown[]) => ({ sessionId: 'sess-z', mode: 'qwen-local', startedAt: 1, turns }) as unknown as TaiSessionV1;
const asTurn = (t: TaiTurnV1) => ({ ...(t as object), text: (t as { text?: string }).text ?? '' }) as unknown;
await provesAsync({ ...C, id: 'v6889.s9.0_5.the_observers_summary_input_leaves_out_a_cut_off_reply_and_its_ask', sourceRef: 'memory/observer.ts leftOutOf (cutOffReply), endedSession' }, async () => {
  const s = session([u('u1', 'Where should the shelf go?'), r('a1', 'Above the desk.'), u('u2', 'What would the harbour master say?'), r('a2', CUT, LEN), u('u3', 'What is 15% of 80?'), r('a3', 'It is 12.')].map(asTurn));
  assert.deepEqual(endedSession(s).turns.map(t => t.id), ['u1', 'a1', 'u3', 'a3'], 'the noticer\'s input and the episode have the whole exchanges only');
  const ended: Array<{ turns: Array<{ id: string }> }> = [];
  const obs = createMemoryObserver({ learn: async () => null, used: (async () => []) as never, ended: (async (x: never) => { ended.push(x); return { queued: 1 }; }) as never, active: (async () => ({})) as never, handover: async () => null });
  obs.observe({ type: 'session.stopped', at: 3, epoch: 1 } as never, s);
  for (let i = 0; i < 400 && !ended.length; i++) await new Promise(res => setTimeout(res, 5));
  assert.deepEqual(ended[0]!.turns.map(t => t.id), ['u1', 'a1', 'u3', 'a3'], 'what the observer hands the noticer at the end of the session');
});

finishEvidenceSuite('v6889-s9-gate-0-docs');
