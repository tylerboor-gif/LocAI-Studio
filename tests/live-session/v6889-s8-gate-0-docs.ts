// v6.8.8.9 session 8, item 0.5: documents, fixed at their causes. Proved at the seams (house rules 13, 19, 22): the real runDeepTool
// (turn/deepTools.ts runDocument) with recording stand-ins for the document service, the folder card and the new-copy card; the real
// documents/inPlay.ts (said lines, cannotChange, the file held for a conversation); the real consent ledger (scripts/tai-native/consent.mjs)
// and the real document service (scripts/locai-doc-service.mjs) over it; the real qwenResponder with a stand-in launcher that records
// /prime and /generate. The worker's codes are read from scripts/locai-doc-worker.py and the service's from scripts/locai-doc-service.mjs.
// Made-up files and lines, no Mac, no model, no network. $0.
// Proves:
//   1 an edit of a PDF is answered first in LocAI's words (s9: PDF_OFFER_LINE; before, cannotChangeLine), with no folder card and no document call, and the worker's
//     sentence is never said; a file with macros or another kind is the same; with no change lines no offer is made.
//   2 on his yes to the new-copy card the same path runs a `create` of a Word file named newCopyName with her lines as paragraphs; with
//     writing off the folder card is asked once, create runs again, and the reply ends with documentDoneLine for create (writeOffLine is not said).
//   3 a .docx edit with writing off: the folder card is asked with nothing said before it; after his yes one answer is said
//     (documentDoneLine for edit); on his no the reply is documentSaidLine('DOCUMENTS_WRITE_OFF_DECLINED').
//   4 every code the worker raises and the service gives for a document call is in DOCUMENT_CODES_SAID, and documentSaidLine never says
//     the worker's text (nor does an unknown code's line).
//   5 the folder read leaves the ledger as it was (standingScopes: null with nothing armed, the scope when armed; no row, no lastUse), and
//     the document service reading its folders with nothing armed adds no `refuse` row.
//   6 a file attached with "+" stays in play for that conversation (a draft wins), and another conversation lets it go.
//   7 an attach makes the local seat's warm read again with the tools of the document turn that follows.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync, mkdtempSync, mkdirSync, existsSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { runDeepTool } from '../../src/utils/tai/turn/deepTools';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { releaseKeptLocalWorker, QWEN_TOOLS_KEY } from '../../src/utils/tai/brains/localSeat';
import { saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
// v6.9.1 s1 (rule 19): the `document` tool is the doc_* actions of `files` in the one list (spineTools, document: a document in play).
import { spineTools } from '../../src/utils/tai/turn/tools';
import { loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
import { documentDoneLine, documentSaidLine, cannotChange, cannotChangeLine, PDF_OFFER_LINE, newCopyName, writeOffLine, DOCUMENT_CODES_SAID, documentInPlayFor, documentHeld, attachDocument,
  resetDocumentsInPlayForTests, setDocumentTransportForTests, subscribeAttachedDocument, type DocumentInPlay, type DocumentResult } from '../../src/utils/tai/documents/inPlay';
import { createConsentLedger } from '../../scripts/tai-native/consent.mjs';
import { createDocService } from '../../scripts/locai-doc-service.mjs';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Body = Record<string, any>;

const FOLDER = '/Users/made-up/Documents/Reports';
const PDF: DocumentInPlay = { path: '/x/made-up.pdf', name: 'made-up.pdf', source: 'attached' };
/** v6.8.8.9 s9 (0.5): a PDF has its own path now (PDF_OFFER_LINE, askPdfCopy; tests/live-session/v6889-s9-gate-0-docs.ts), so the new-copy card here is proved on a file kind with no path of its own. */
const ZIP: DocumentInPlay = { path: '/x/made-up.zip', name: 'made-up.zip', source: 'attached' };
const DOCX: DocumentInPlay = { path: `${FOLDER}/Quarterly plan.docx`, name: 'Quarterly plan.docx', source: 'shelf' };
const TWO = [{ part: 1, text: 'The lighthouse opened at noon.' }, { part: 2, text: 'Tea was served after the tide table.' }];
const WORKER_SAYS = 'A PDF is read by the page, not this worker.';
const doneRes = (name: string, n: number): DocumentResult => ({ ok: true, path: `${FOLDER}/${name}.docx`, name: `${name}.docx`, kind: 'word', partsChanged: n });
const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'Content-Type': 'application/json' } });

/** A seat that says nothing, so the reply is LocAI's own line. */
const quietSeat = (): TaiResponder & { asked: number } => { const s = { asked: 0, source: 'qwen-local', label: 'seat', streaming: true, model: { requested: 's', resolved: 's' }, async availability() { return { available: true, state: 'ready' }; }, async prepare() {}, async close() {}, async respond() { s.asked++; return ''; } }; return s as never; };
interface Turn { out: string; spoken: string; routes: Array<Record<string, any>>; seat: ReturnType<typeof quietSeat> }
type Ans = { ok: true } & Partial<DocumentResult> | { ok: false; code: string; error: string };
interface Rig { docCalls: Array<{ op: string; body: Body }>; folderAsks: Array<{ spokenBefore: string; op: string }>; copyAsks: Array<{ lines: readonly string[]; name: string }>; pdfAsks: number }
async function turn(doc: DocumentInPlay, args: Record<string, unknown>, o: { doc?: (n: number, op: string, body: Body) => Ans; folder?: boolean; copy?: boolean } = {}): Promise<Turn & Rig> {
  const rig: Rig = { docCalls: [], folderAsks: [], copyAsks: [], pdfAsks: 0 }, routes: Array<Record<string, any>> = [], seat = quietSeat(); let spoken = '';
  const out = await runDeepTool({ text: 'Make it past tense.', words: '', calls: [{ id: 'call_1', name: 'files', arguments: JSON.stringify((({ kind, ...rest }) => ({ action: `doc_${String(kind)}`, ...rest }))(args)) }], seat,
    context: { turnIndex: 1, origin: 'typed', currentTurnId: 'c-1', sessionId: 's-docs', history: [], signal: new AbortController().signal, document: { inPlay: doc, page: null },
      onText: (t: string) => { spoken += t; }, onRoute: (r: Record<string, any>) => { routes.push(r); } } as unknown as TaiResponderContext,
    deps: {
      replay: () => false,
      docCall: (async (op: string, body: Body) => { rig.docCalls.push({ op, body }); return (o.doc ?? (() => ({ ok: true })))(rig.docCalls.length, op, body); }) as never,
      folderFor: (async () => FOLDER) as never,
      askFolder: (async (a: { op: string }) => { rig.folderAsks.push({ spokenBefore: spoken, op: a.op }); return o.folder ? { approved: true, folder: FOLDER } : { approved: false, folder: FOLDER }; }) as never,
      askPdfCopy: (async () => { rig.pdfAsks++; return { approved: false, name: '' }; }) as never,   // s9: a PDF is offered the whole path; declined here
      askNewCopy: (async (a: { doc: DocumentInPlay; lines: readonly string[] }) => { rig.copyAsks.push({ lines: a.lines, name: newCopyName(a.doc.name) }); return { approved: !!o.copy, name: newCopyName(a.doc.name) }; }) as never,
    } });
  return { out, spoken, routes, seat, ...rig };
}
const writeOffThen = (res: (op: string, body: Body) => Ans) => (n: number, op: string, body: Body): Ans => n === 1 ? { ok: false, code: 'DOCUMENTS_WRITE_OFF', error: 'Writing documents is off.' } : res(op, body);

/* ───────────────────────── 1: a file LocAI cannot change is refused first ───────────────────────── */
await provesAsync({ ...C, id: 'v6889.s8.0_5.an_edit_of_a_pdf_is_answered_first_in_LocAIs_words_with_no_folder_card_and_no_call_and_the_workers_sentence_is_never_said', sourceRef: 'turn/deepTools.ts runDocument (cannotChange), documents/inPlay.ts PDF_OFFER_LINE' }, async () => {
  // v6.8.8.9 s9 (0.5), rule 19: the refusal line "I can't change a PDF ... a new Word file" is now PDF_OFFER_LINE (the whole path in one line, one card);
  // the path itself is proved in tests/live-session/v6889-s9-gate-0-docs.ts. What stays true here: LocAI's words first, nothing written, the worker's sentence never said.
  const t = await turn(PDF, { kind: 'edit', changes: TWO }, { doc: () => ({ ok: false, code: 'PDF_READ_IN_PAGE', error: WORKER_SAYS }) });
  assert.equal(t.docCalls.length, 0, 'no document call on a decline'); assert.equal(t.folderAsks.length, 0, 'no folder card');
  assert.equal(t.out, PDF_OFFER_LINE, 'the reply is LocAI\'s offer line'); assert.equal(t.spoken, t.out, 'and it was spoken');
  assert.equal(t.out.includes('read by the page'), false); assert.equal(t.spoken.includes('read by the page'), false);
  assert.equal(t.pdfAsks, 1, 'the PDF card is asked once'); assert.equal(t.copyAsks.length, 0, 'the old new-Word-file card is not used for a PDF');
  const d = t.routes.find(r => r.document)?.document; assert.equal(d.ok, false); assert.equal(d.code, 'PDF_READ_IN_PAGE'); assert.equal(d.asked, 'no');
  assert.equal(t.seat.asked, 0, 'she is not asked again');
});
await provesAsync({ ...C, id: 'v6889.s8.0_5.a_file_with_macros_or_another_kind_is_refused_the_same_way_and_with_no_change_lines_no_offer_is_made', sourceRef: 'documents/inPlay.ts cannotChange (CHANGEABLE_EXTS, MACRO_EXTS); turn/deepTools.ts runDocument' }, async () => {
  assert.equal(cannotChange('/x/A.PDF'), 'pdf'); assert.equal(cannotChange('/x/a.docm'), 'macros'); assert.equal(cannotChange('/x/a.xlsm'), 'macros'); assert.equal(cannotChange('/x/a.zip'), 'unsupported'); assert.equal(cannotChange('/x/noext'), 'unsupported');
  for (const f of ['.docx', '.pptx', '.xlsx', '.md', '.markdown', '.txt']) assert.equal(cannotChange(`/x/a${f}`), null, f);
  const m = await turn({ path: '/x/a.docm', name: 'a.docm', source: 'attached' }, { kind: 'edit', changes: TWO });
  assert.equal(m.out, cannotChangeLine('macros')); assert.equal(m.docCalls.length + m.folderAsks.length, 0);
  assert.equal(m.routes.find(r => r.document)?.document.code, 'MACRO_REFUSED');
  const u = await turn({ path: '/x/a.zip', name: 'a.zip', source: 'attached' }, { kind: 'edit', changes: TWO });
  assert.equal(u.out, cannotChangeLine('unsupported')); assert.equal(u.routes.find(r => r.document)?.document.code, 'UNSUPPORTED_TYPE');
  const none = await turn(ZIP, { kind: 'edit', changes: [] });
  assert.equal(none.out, cannotChangeLine('unsupported')); assert.equal(none.copyAsks.length, 0, 'nothing to put in a new file: no card');
  const nonePdf = await turn(PDF, { kind: 'edit', changes: [] }); assert.equal(nonePdf.out, PDF_OFFER_LINE); assert.equal(nonePdf.pdfAsks, 0, 'no change lines: no PDF card');
});

/* ───────────────────────── 2: his yes makes the new Word file ───────────────────────── */
await provesAsync({ ...C, id: 'v6889.s8.0_5.on_his_yes_the_same_path_creates_a_new_word_file_named_newCopyName_with_her_lines_as_paragraphs_and_on_his_no_nothing_else_happens', sourceRef: 'turn/deepTools.ts runDocument (newCopy), documents/writeAsk.ts askNewWordCopy' }, async () => {
  const no = await turn(ZIP, { kind: 'edit', changes: TWO }, { copy: false });
  assert.equal(no.docCalls.length, 0); assert.equal(no.out, cannotChangeLine('unsupported'), 'on no, only the refusal');
  const yes = await turn(ZIP, { kind: 'edit', changes: TWO }, { copy: true, doc: (_n, _op, b) => ({ ...doneRes(String(b.name), 2), ok: true }) });
  assert.equal(yes.docCalls.length, 1, 'one document call'); const c = yes.docCalls[0]!;
  assert.equal(c.op, 'create'); assert.equal(c.body.kind, 'word'); assert.equal(c.body.name, newCopyName('made-up.zip'));
  assert.deepEqual(c.body.parts, TWO.map(x => ({ kind: 'paragraph', text: x.text })), 'her two lines as paragraphs'); assert.equal('path' in c.body, false, 'the ZIP\'s path is never sent');
  assert.equal(yes.folderAsks.length, 0, 'writing was on: no folder card');
  assert.ok(yes.out.startsWith(cannotChangeLine('unsupported')), 'LocAI said what it could not do first'); assert.ok(yes.out.endsWith(documentDoneLine(doneRes(newCopyName('made-up.zip'), 2), 'create')), yes.out);
});
await provesAsync({ ...C, id: 'v6889.s8.0_5.with_writing_off_the_new_copy_asks_the_folder_once_then_creates_and_the_write_off_line_is_not_said', sourceRef: 'turn/deepTools.ts runDocument (newCopy then DOCUMENTS_WRITE_OFF), documents/inPlay.ts writeOffLine' }, async () => {
  const t = await turn(ZIP, { kind: 'edit', changes: TWO }, { copy: true, folder: true, doc: writeOffThen((_op, b) => ({ ...doneRes(String(b.name), 2), ok: true })) });
  assert.deepEqual(t.docCalls.map(c => c.op), ['create', 'create']); assert.equal(JSON.stringify(t.docCalls[1]!.body), JSON.stringify(t.docCalls[0]!.body), 'the same create runs again');
  assert.equal(t.folderAsks.length, 1, 'the folder card is asked once'); assert.equal(t.folderAsks[0]!.op, 'create');
  const done = documentDoneLine(doneRes(newCopyName('made-up.zip'), 2), 'create');
  assert.ok(t.out.endsWith(done), t.out); assert.equal(t.out.includes(writeOffLine(FOLDER)), false); assert.equal(t.out.includes('until you approve a folder'), false);
  assert.equal(t.spoken.includes('until you approve a folder'), false, 'nor was it spoken');
  assert.equal(t.routes.find(r => r.document?.ok === true)?.document.asked, 'yes');
});

/* ───────────────────────── 3: writing off: the card says it, one answer after ───────────────────────── */
await provesAsync({ ...C, id: 'v6889.s8.0_5.a_docx_edit_with_writing_off_shows_the_folder_card_with_no_line_before_it_and_one_answer_after_his_yes', sourceRef: 'turn/deepTools.ts runDocument (DOCUMENTS_WRITE_OFF)' }, async () => {
  const t = await turn(DOCX, { kind: 'edit', changes: TWO }, { folder: true, doc: writeOffThen((op, b) => ({ ok: true, path: `${FOLDER}/Quarterly plan v2.docx`, name: 'Quarterly plan v2.docx', kind: 'word', partsChanged: (b.changes ?? []).length })) });
  assert.equal(t.folderAsks.length, 1); assert.equal(t.folderAsks[0]!.spokenBefore, '', 'nothing was said before the card');
  assert.deepEqual(t.docCalls.map(c => c.op), ['edit', 'edit']); assert.equal(JSON.stringify(t.docCalls[1]!.body), JSON.stringify(t.docCalls[0]!.body));
  const done = documentDoneLine({ ok: true, path: `${FOLDER}/Quarterly plan v2.docx`, name: 'Quarterly plan v2.docx', kind: 'word', partsChanged: 2 }, 'edit');
  assert.equal(t.out, done, 'exactly one answer'); assert.equal(t.spoken, done, 'and exactly one was spoken');
  assert.equal(t.out.includes('card asks'), false);
});
await provesAsync({ ...C, id: 'v6889.s8.0_5.on_his_no_to_the_folder_card_the_reply_is_the_declined_line_alone', sourceRef: 'turn/deepTools.ts runDocument (DOCUMENTS_WRITE_OFF declined), documents/inPlay.ts documentSaidLine' }, async () => {
  const t = await turn(DOCX, { kind: 'edit', changes: TWO }, { folder: false, doc: writeOffThen(() => ({ ok: true })) });
  assert.equal(t.docCalls.length, 1, 'no second edit'); assert.equal(t.folderAsks[0]!.spokenBefore, '');
  assert.equal(t.out, documentSaidLine('DOCUMENTS_WRITE_OFF_DECLINED')); assert.equal(t.spoken, t.out);
  assert.equal(t.routes.find(r => r.document)?.document.asked, 'no');
});

/* ───────────────────────── 4: every code is LocAI's to say ───────────────────────── */
await provesAsync({ ...C, id: 'v6889.s8.0_5.every_code_the_worker_raises_and_the_service_gives_has_a_line_of_LocAIs_and_the_workers_text_is_never_said', sourceRef: 'documents/inPlay.ts SAID_FOR_CODE, DOCUMENT_CODES_SAID, documentSaidLine; scripts/locai-doc-worker.py DocError; scripts/locai-doc-service.mjs' }, async () => {
  const worker = readFileSync('scripts/locai-doc-worker.py', 'utf8'), service = readFileSync('scripts/locai-doc-service.mjs', 'utf8');
  const workerCodes = [...new Set([...worker.matchAll(/DocError\("([A-Z][A-Z_]+)"/g)].map(m => m[1]!))];
  // Service codes reach the document tool as `code` (a refusal, a status or a failure); the rest are routes the tool never calls
  // (the folder chooser, a malformed request body, the reveal route, an unknown op: LocAI's tool only sends read, edit, create, export) or names that are not codes.
  const NOT_FOR_THE_TOOL = new Set(['CHOOSER_FAILED', 'BAD_JSON', 'BAD_REQUEST', 'FAILED', 'UNKNOWN_OP', 'SIGTERM']);
  const serviceCodes = [...new Set([...service.matchAll(/['"]([A-Z]{2,}(?:_[A-Z]+)+)['"]/g)].map(m => m[1]!))].filter(c => !c.startsWith('LOCAI_') && !NOT_FOR_THE_TOOL.has(c));
  assert.ok(workerCodes.length >= 15, `the worker's codes were read: ${workerCodes.length}`); assert.ok(serviceCodes.includes('DOCUMENTS_WRITE_OFF') && serviceCodes.includes('OUTSIDE_APPROVED_FOLDER'), 'the service\'s codes were read');
  const worker_codes_not_for_tool = new Set(['UNKNOWN_OP']);
  const all = [...new Set([...workerCodes.filter(c => !worker_codes_not_for_tool.has(c)), ...serviceCodes])];
  const missing = all.filter(c => !DOCUMENT_CODES_SAID.includes(c));
  assert.deepEqual(missing, [], `these codes have no line of LocAI's in DOCUMENT_CODES_SAID: ${missing.join(', ')}`);
  const TEXT = 'the worker said this exact sentence about a-made-up-file';
  for (const code of [...all, 'A_CODE_NOBODY_KNOWS']) {
    const line = documentSaidLine(code, TEXT);
    assert.equal(line.includes(TEXT), false, `${code}: the worker's text is said`); assert.equal(line.includes('worker'), false, `${code}: ${line}`);
    assert.ok(line.length > 10 && !/\bTypeError|Traceback|undefined\b/.test(line), `${code}: ${line}`);
  }
  assert.equal(documentSaidLine('PDF_READ_IN_PAGE', WORKER_SAYS).includes('read by the page'), false);
  assert.notEqual(documentSaidLine('A_CODE_NOBODY_KNOWS'), '', 'an unknown code still gets a line');
});

/* ───────────────────────── 5: a look at the folders writes nothing in the ledger ───────────────────────── */
const tmp = realpathSync(mkdtempSync(join(tmpdir(), 'locai-s8-0docs-')));
const FOLDER_A = join(tmp, 'Docs'), FOLDER_B = join(tmp, 'Saved'); mkdirSync(FOLDER_A); mkdirSync(FOLDER_B);
await provesAsync({ ...C, id: 'v6889.s8.0_5.standingScopes_reads_the_folders_without_a_row_or_a_last_use_and_follows_the_arming', sourceRef: 'scripts/tai-native/consent.mjs standingScopes' }, async () => {
  const dir = join(tmp, 'ledger-1'), file = join(dir, '.locai', 'tai', 'consent', 'ledger.jsonl');
  const ledger = createConsentLedger({ selfRoot: dir, write: true, persist: false, now: () => Date.UTC(2026, 11, 18, 9, 0, 0) });
  assert.equal(ledger.standingScopes('documents', 'write'), null, 'nothing armed: null'); assert.equal(ledger.standingScopes('files', 'saveMarkdown'), null);
  assert.equal(ledger.standingScopes('documents', 'delete'), null, 'an operation with no consent: null, not a throw');
  assert.equal(ledger.log().length, 0, 'no row in the recent log'); assert.equal(existsSync(file), false, 'and no ledger file');
  assert.equal(ledger.state().find(s => s.id === 'documents-write')!.lastUse, null);
  assert.equal(ledger.arm('documents-write', { scopes: [FOLDER_A], standing: true }).error, undefined);
  const after = ledger.log().length, bytes = readFileSync(file, 'utf8');
  assert.deepEqual(ledger.standingScopes('documents', 'write'), [FOLDER_A], 'armed: the scope');
  assert.equal(ledger.arm('save-folder', { scopes: [FOLDER_B], standing: true }).error, undefined);
  const afterSave = ledger.log().length, bytesSave = readFileSync(file, 'utf8');
  assert.deepEqual(ledger.standingScopes('files', 'saveMarkdown'), [FOLDER_B]);
  for (let i = 0; i < 3; i++) { ledger.standingScopes('documents', 'write'); ledger.standingScopes('files', 'saveMarkdown'); }
  assert.equal(ledger.log().length, afterSave); assert.equal(readFileSync(file, 'utf8'), bytesSave, 'a look appended nothing to ledger.jsonl'); assert.ok(bytesSave.length > bytes.length && after >= 1);
  assert.equal(ledger.state().find(s => s.id === 'documents-write')!.lastUse, null, 'and no lastUse'); assert.equal(ledger.state().find(s => s.id === 'save-folder')!.lastUse, null);
  const copy = ledger.standingScopes('documents', 'write')!; copy.push('/elsewhere'); assert.deepEqual(ledger.standingScopes('documents', 'write'), [FOLDER_A], 'the answer is a copy');
  ledger.disarm('documents-write'); assert.equal(ledger.standingScopes('documents', 'write'), null, 'disarmed: null again');
});
const python = (process.env.PATH ?? '').split(delimiter).map(d => join(d, 'python3')).find(p => existsSync(p));
await provesAsync({ ...C, id: 'v6889.s8.0_5.the_document_service_reading_its_folders_with_nothing_armed_adds_no_refuse_row_and_with_one_armed_it_reads', sourceRef: 'scripts/locai-doc-service.mjs writeFolders, saveFolder' }, async () => {
  const selfRoot = resolve('.'), ledger = createConsentLedger({ selfRoot: join(tmp, 'ledger-2'), write: false, persist: false });
  const svc = createDocService({ selfRoot, envValue: (k: string) => (k === 'LOCAI_DOCS_PYTHON' ? python : undefined), consent: ledger, workDir: join(tmp, 'work') } as never);
  try {
    const before = ledger.log().length;
    const off = await svc.run('read', { path: join(FOLDER_A, 'Letter.docx') });
    assert.equal(off.body.code, 'DOCUMENTS_WRITE_OFF', 'writing is off'); assert.equal(off.status, 403);
    const made = await svc.run('create', { kind: 'text', name: 'x', parts: [{ text: 'y' }] }); assert.equal(made.body.code, 'DOCUMENTS_WRITE_OFF');
    await svc.status();
    assert.equal(ledger.log().length, before, 'no row at all: no `refuse … not-armed` for a look');
    assert.equal(ledger.log().some((r: { action: string }) => r.action === 'refuse'), false);
    assert.equal(ledger.state().find(s => s.id === 'documents-write')!.lastUse, null); assert.equal(ledger.state().find(s => s.id === 'save-folder')!.lastUse, null);
    ledger.arm('documents-write', { scopes: [FOLDER_A], standing: true });
    const out = await svc.run('read', { path: join(FOLDER_B, 'Far.docx') }); assert.equal(out.body.code, 'OUTSIDE_APPROVED_FOLDER', 'armed: a file outside the folder is refused as that, not as off');
    assert.equal(ledger.log().some((r: { action: string }) => r.action === 'refuse'), false, 'still no refuse row');
  } finally { svc.stop(); }
});
rmSync(tmp, { recursive: true, force: true });

/* ───────────────────────── 6: a file attached with "+" stays in play for the conversation ───────────────────────── */
const noShelf = async () => [];
await provesAsync({ ...C, id: 'v6889.s8.0_5.a_file_attached_with_plus_stays_in_play_for_that_conversation_a_draft_wins_and_another_conversation_lets_it_go', sourceRef: 'documents/inPlay.ts documentInPlayFor (held), documentHeld, attachDocument' }, async () => {
  resetDocumentsInPlayForTests();
  setDocumentTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/docs/attach')) return json({ ok: true, path: '/Users/made-up/.locai/tai/documents/abc/Plan.docx', name: 'Plan.docx' });
    if (url.endsWith('/docs/warm')) return json({ ok: true, already: false, startMs: 3 });
    void init; return json({ ok: false, code: 'NOT_FOUND' }, 404);
  }) as typeof fetch);
  try {
    assert.equal(documentHeld(), false);
    const att = await attachDocument({ name: 'Plan.docx', arrayBuffer: async () => new TextEncoder().encode('made-up bytes').buffer }) as DocumentInPlay;
    assert.equal(att.source, 'attached'); assert.equal(documentHeld(), true, 'attached: held for the next turn');
    const first = await documentInPlayFor({ text: 'Make it shorter.', sessionId: 'A' }, { shelf: noShelf, draft: async () => null });
    assert.equal(first?.path, att.path, 'the first call in conversation A returns it');
    assert.equal(documentHeld(), true, 'taken for the turn, held for the conversation');
    const again = await documentInPlayFor({ text: 'Now the second bullet.', sessionId: 'A' }, { shelf: noShelf, draft: async () => null });
    assert.equal(again?.path, att.path, 'no attach, no draft: held'); assert.equal(again?.source, 'attached');
    const draft: DocumentInPlay = { path: '/Users/made-up/Documents/Plan v2.docx', name: 'Plan v2.docx', source: 'draft', id: 'doc_1' };
    const withDraft = await documentInPlayFor({ text: 'Again.', sessionId: 'A' }, { shelf: noShelf, draft: async () => draft });
    assert.equal(withDraft?.path, draft.path, 'a draft is the newer copy and wins'); assert.equal(withDraft?.source, 'draft');
    const stillHeld = await documentInPlayFor({ text: 'And again.', sessionId: 'A' }, { shelf: noShelf, draft: async () => null });
    assert.equal(stillHeld?.path, att.path, 'when the draft is gone the attached file is still held');
    let told = 0; const off = subscribeAttachedDocument(() => { told++; });
    const other = await documentInPlayFor({ text: 'Hello there.', sessionId: 'B' }, { shelf: noShelf, draft: async () => null });
    assert.equal(other, null, 'another conversation has no document'); assert.equal(documentHeld(), false, 'and the file is let go'); assert.ok(told >= 1, 'the seat\'s tools are told');
    off();
    const back = await documentInPlayFor({ text: 'Back in A.', sessionId: 'A' }, { shelf: noShelf, draft: async () => null });
    assert.equal(back, null, 'it does not come back');
    const named = await documentInPlayFor({ text: 'Open the quarterly plan please.', sessionId: 'B' }, { shelf: async () => [{ path: `${FOLDER}/Quarterly plan.docx`, name: 'Quarterly plan.docx' }], draft: async () => null });
    assert.equal(named?.source, 'shelf', 'a file named in his words is still found');
  } finally { setDocumentTransportForTests(null); resetDocumentsInPlayForTests(); }
});

/* ───────────────────────── 7: an attach makes the warm read again with the document turn's tools ───────────────────────── */
const PROFILE = (JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { profiles: Array<{ key: string; id: string; runtime: string; runtimeVersion: string; contextTokens: number }> }).profiles.find(p => p.key === 'qwen3.5-4b')!;
const IDENTITY = { id: PROFILE.id, runtime: PROFILE.runtime, runtimeVersion: PROFILE.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: PROFILE.contextTokens, fixture: false };
function launcher() {
  const primes: Body[] = [], gens: Body[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input), body: Body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path.endsWith('/status')) return json({ state: 'ready', pccCheck: { available: true }, configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity: IDENTITY } });
    if (path.endsWith('/launch') || path.endsWith('/stop') || path.endsWith('/cancel')) return json({ ok: true });
    if (path.endsWith('/prime')) { primes.push(body); return json({ remembered: false, ms: 1 }); }
    if (!path.endsWith('/generate')) return new Response('{}', { status: 404 });
    gens.push(body);
    const frames = [{ type: 'started', identity: IDENTITY }, { type: 'text', text: 'Done.' }, { type: 'metrics', outputTokens: 4, promptTokens: 60 }, { type: 'completed', metrics: { completionMs: 3 } }];
    return new Response(frames.map(f => JSON.stringify({ ...f, requestId: body.requestId })).join('\n') + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
  }) as typeof fetch;
  return { fetchImpl, primes, gens };
}
const settle = (ms = 40) => new Promise<void>(r => setTimeout(r, ms));
const until = async (f: () => boolean) => { for (let i = 0; i < 400 && !f(); i++) await settle(5); };
await provesAsync({ ...C, id: 'v6889.s8.0_5.attaching_a_file_makes_the_local_seats_warm_read_again_with_the_tools_the_document_turn_will_carry', sourceRef: 'qwenResponder.ts subscribeSeatTools, prime; host.ts localSeatTools (documentHeld), documents/inPlay.ts subscribeAttachedDocument' }, async () => {
  await releaseKeptLocalWorker(); globalThis.localStorage.removeItem(QWEN_TOOLS_KEY); resetPaidChoiceForTests(); saveDeepBrain('pcc'); resetDocumentsInPlayForTests();
  setDocumentTransportForTests((async (input: RequestInfo | URL) => String(input).endsWith('/docs/attach') ? json({ ok: true, path: '/Users/made-up/.locai/tai/documents/abc/Plan.docx', name: 'Plan.docx' }) : json({ ok: true, already: true })) as typeof fetch);
  // the seat's tools as host.ts localSeatTools builds them: the document tool is added while a document is held
  const tools = () => spineTools({ screen: true, document: documentHeld() }) as readonly unknown[];
  const offersDocument = (list: unknown) => JSON.stringify(list).includes('"doc_edit"');
  const L = launcher(); let unsub = 0;
  const q = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, seatTools: tools, seatRule: () => 'Use a tool only when it helps.', subscribeSeatTools: (f: () => void) => { const off = subscribeAttachedDocument(f); return () => { unsub++; off(); }; } } as never) as unknown as TaiResponder;
  try {
    await q.prepare!(new AbortController().signal); await until(() => L.primes.length >= 1); await settle();
    assert.equal(L.primes.length, 1, 'one warm read at the start'); assert.equal(offersDocument(L.primes[0]!.tools), false, 'with no document: no document tool');
    await attachDocument({ name: 'Plan.docx', arrayBuffer: async () => new TextEncoder().encode('made-up bytes').buffer });
    await until(() => L.primes.length >= 2); await settle();
    assert.equal(L.primes.length, 2, 'the attach made the warm read again'); const warm = L.primes[1]!;
    assert.ok(offersDocument(warm.tools), 'its tools carry the document tool'); assert.equal(JSON.stringify(warm.messages[0]), JSON.stringify(L.primes[0]!.messages[0]), 'under the same start');
    // the document turn: the deep seat offers the same list as the one in the warm read
    const out = await q.respond('Shorten the second bullet.', { turnIndex: 1, origin: 'typed', currentTurnId: 'c-1', sessionId: 's-c', history: [], signal: new AbortController().signal, behaviorText: loadTaiBehavior().text,
      document: { inPlay: { path: '/Users/made-up/.locai/tai/documents/abc/Plan.docx', name: 'Plan.docx', source: 'attached' }, page: null },
      turnTools: { tools: tools(), rule: 'Use a tool only when it helps.', onCall: () => {} }, onText: () => {}, onReceipt: () => {}, onRoute: () => {} } as unknown as TaiResponderContext);
    assert.equal(out, 'Done.'); assert.equal(L.gens.length, 1);
    assert.equal(JSON.stringify(L.gens[0]!.tools), JSON.stringify(warm.tools), 'the turn\'s request tools equal the warm read\'s, byte for byte');
    assert.equal(JSON.stringify(L.gens[0]!.messages[0]), JSON.stringify(warm.messages[0]), 'and its system message');
    await close(q); assert.equal(unsub, 1, 'closing the conversation lets go of the subscription'); const n = L.primes.length;
    await attachDocument({ name: 'Plan.docx', arrayBuffer: async () => new TextEncoder().encode('more').buffer }); await settle(60);
    assert.equal(L.primes.length, n, 'a closed seat is not warmed again');
  } finally { await releaseKeptLocalWorker(); setDocumentTransportForTests(null); resetDocumentsInPlayForTests(); }
});
async function close(q: TaiResponder) { await q.close!(); }

finishEvidenceSuite('v6.8.8.9 s8 item 0.5: a file LocAI cannot change is refused first in its words, writing off says its line once, every code is LocAI\'s to say, a look leaves the ledger as it was, an attached file stays in play, an attach re-warms the seat with the document turn\'s tools');
