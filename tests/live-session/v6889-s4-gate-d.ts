// v6.8.8.9 session 4, Gate D: a document's result is LocAI's to say (D1), writing off asks for a folder once (D2), the document worker
// starts when a document comes into play (D3), no source label without a web passage (D4), the working caption (D5). Proved at the
// engine's seam (house rule 22): the real deep seat (brains/deepSeat.ts) and the real turn path of documents/withDocuments.ts,
// qwenResponder.ts and turn/deepTools.ts, over a stand-in launcher for the private cloud / the seat on this Mac / the paid brain,
// a stand-in document service at /launcher/tai/docs/* (documents/inPlay.ts setDocumentTransportForTests) and a stand-in native
// consent ledger (nativeClient.ts setNativeTransportForTests). Made-up sentences and files; no Mac, no model, no network. $0.
// Proves: 1 a failed edit (422 READ_BACK_FAILED) ends the turn with LocAI's line as the whole reply, exactly one request reached the
//   brain's engine, and the route says the host's status line.
//   2 write off (403 DOCUMENTS_WRITE_OFF on the first edit): the card tai_documents_folder shows the folder (a Shelf file's own folder;
//   an attached file's: the save folder in the consent ledger); yes posts /tai/native/consent/arm (documents-write, scopes [folder]),
//   turns files.documents on and posts the SAME edit again, and the reply ends with documentDoneLine; no posts no second edit, no arm,
//   and the reply ends "Nothing was written.".
//   3 a document in play: /launcher/tai/docs/warm is posted before the first engine request, and the route has documentWorker.
//   4 a stand-in reply with "[W1]" on a document turn: neither the reply nor the streamed text carries a label; a turn whose route
//   carries web sources keeps it.
//   D5 during the service's edit call currentWork().caption is "Writing the copy"; after the turn it is null.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { createDeepSeat, saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { QWEN_TOOLS_KEY, setQwenTools, releaseKeptLocalWorker } from '../../src/utils/tai/brains/localSeat';
import { paidIdentity } from '../../src/utils/tai/brains/paidBrain';
import { paidModelOf, PAID_DEFAULT_MODEL, resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import { paidMaySee, setPaidMaySee } from '../../src/utils/tai/brains/paidSight';
import { turnToolsFor, DOCUMENT_TOOL } from '../../src/utils/tai/turn/tools';
import { deepToolList } from '../../src/utils/tai/router/intents';
import { loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
import { withDocuments } from '../../src/utils/tai/documents/withDocuments';
import { documentDoneLine, documentSaidLine, writeOffLine, setDocumentTransportForTests, DOCUMENTS_FOLDER_REVIEW_TOOL, type DocumentInPlay, type DocumentPage, type DocumentResult } from '../../src/utils/tai/documents/inPlay';
import { DOCS_KINDS } from '../../scripts/locai-doc-service.mjs';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { getPendingApprovals, settleApproval } from '../../src/utils/toolApproval';
import { setCapabilitySwitch, capabilitySwitchOn } from '../../src/utils/tai/shortcutPrefs';
import { currentWork, resetWorkForTests } from '../../src/utils/tai/hands/events';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Body = Record<string, any>;
type Frame = Record<string, unknown>;
type Seat = 'pcc' | 'paid' | 'local';
const SEATS: readonly Seat[] = ['pcc', 'paid', 'local'];
const TWO: readonly Seat[] = ['local', 'pcc'];
const nameOf = (k: Seat) => k === 'pcc' ? 'private_cloud' : k === 'paid' ? 'paid_brain' : 'local_seat';

const PAID = paidModelOf(PAID_DEFAULT_MODEL)!;
const PCC = { id: 'apple-private-cloud-compute', configSha256: 'fm-serve', runtime: 'fm-serve', runtimeVersion: 'macos-27', fixture: false, contextTokens: 0 };
const PROFILE = (JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { profiles: Array<{ key: string; id: string; runtime: string; runtimeVersion: string; contextTokens: number }> }).profiles.find(p => p.key === 'qwen3.5-4b')!;
const LOCAL = { id: PROFILE.id, runtime: PROFILE.runtime, runtimeVersion: PROFILE.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: PROFILE.contextTokens, fixture: false };

// ── the documents in play: made-up files and parts ──
const FOLDER = '/Users/made-up/Documents/Reports';
const SAVE = '/Users/made-up/Documents/Saved by LocAI';
const SHELF: DocumentInPlay = { path: `${FOLDER}/Quarterly plan.docx`, name: 'Quarterly plan.docx', source: 'shelf' };
const ATTACHED: DocumentInPlay = { path: '/Users/made-up/.locai/tai/documents/abc123/Quarterly plan.docx', name: 'Quarterly plan.docx', source: 'attached' };
const PAGE: DocumentPage = { kind: 'word', total: 3, next: null, parts: [
  { id: 1, kind: 'paragraph', text: 'Pixelburg harbour report for the made-up quarter.', style: 'Heading 1' },
  { id: 2, kind: 'paragraph', text: 'The lighthouse opens at noon on Marzipan Street.' },
  { id: 3, kind: 'paragraph', text: 'Tea is served after the tide table.' }] };
const COPY = `Quarterly plan v2${DOCS_KINDS.word}`;
const CHANGE = { part: 2, text: 'The lighthouse opens at one on Marzipan Street.' };
const SAY = 'Please change the opening time in my file to one.';
const RESULT: DocumentResult = { ok: true, path: `${FOLDER}/${COPY}`, name: COPY, kind: 'word', partsChanged: 1 };
const DONE = documentDoneLine(RESULT, 'edit');
const FAIL_ERROR = 'The saved copy did not read back as written.';
const FAIL = documentSaidLine('READ_BACK_FAILED', FAIL_ERROR);

const callFrame = (name: string, args: Record<string, unknown>, id = 'call_1'): Frame => ({ type: 'tool', id, name, arguments: JSON.stringify(args) });
const reply = (text: string): Frame[] => text ? [{ type: 'text', text }] : [];
const ndjson = (id: string, identity: unknown, extra: Frame[]) => [{ type: 'started', identity }, ...extra, { type: 'metrics', outputTokens: 4, promptTokens: 60 }, { type: 'completed', metrics: { completionMs: 3 } }].map(f => JSON.stringify({ ...f, requestId: id })).join('\n') + '\n';
const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'Content-Type': 'application/json' } });
const settle = (ms = 40) => new Promise<void>(r => setTimeout(r, ms));
const until = async (f: () => boolean) => { for (let i = 0; i < 600 && !f(); i++) await settle(5); };
const bare = (kind: Seat, out: string) => kind === 'paid' ? out.replace(/^.{1,60} is answering\. /, '') : out;
const other = (name: string): TaiResponder => ({ source: 'qwen-local', label: name, streaming: true, model: { requested: name, resolved: name }, async availability() { return { available: true, state: 'ready' }; }, async prepare() {}, async close() {}, async respond() { throw new Error(`${name} must not be asked here`); } }) as unknown as TaiResponder;
const toolList = (c: TaiResponderContext | undefined, brain?: 'pcc' | 'paid' | 'local') => turnToolsFor(deepToolList(brain), { screen: true, ...(c?.document && (brain !== 'paid' || paidMaySee('documents')) ? { extra: [DOCUMENT_TOOL] } : {}) });

/** Every url any stand-in is asked, in order (the engines' as `ENGINE`), so an order can be asserted. */
const urls: string[] = [];
const ENGINE = '/generate';

type EditAnswer = (n: number, body: Body) => Response;
/** The stand-in document service (scripts/locai-doc-service.mjs's answers) and the native consent ledger. `edit(n, body)` is the n-th edit's answer. */
function stand(o: { edit: EditAnswer }) {
  const posts: Array<{ op: string; body: Body }> = [], arms: Body[] = [], captions: Array<string | null> = [];
  let edits = 0;
  setDocumentTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input), op = url.replace('/launcher/tai/docs/', '');
    urls.push(url);
    if (!url.startsWith('/launcher/tai/docs/') || !init?.body) return json({ ok: false, code: 'NOT_FOUND' }, 404);
    const body: Body = JSON.parse(String(init.body)); posts.push({ op, body });
    if (op === 'warm') return json({ ok: true, already: false, ms: 5, startMs: 4 });
    if (op === 'edit') { captions.push(currentWork()?.caption ?? null); await settle(2); return o.edit(++edits, body); }
    return json({ ok: false, code: 'UNKNOWN_OP' }, 404);
  }) as typeof fetch);
  setNativeTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input); urls.push(url);
    if (url === '/launcher/tai/native/consent' && !init?.method) return json({ capabilities: [{ id: 'save-folder', scopes: [SAVE] }], log: [] });
    if (url === '/launcher/tai/native/consent/arm') { arms.push(JSON.parse(String(init!.body))); return json({ ok: true, expiresAt: null, standing: true }); }
    return json({ ok: false, code: 'NOT_FOUND' }, 404);
  }) as typeof fetch);
  return { posts, arms, captions, edits: () => posts.filter(p => p.op === 'edit') };
}
const okEdit: EditAnswer = (_n, body) => json({ ok: true, from: body.path, path: `${FOLDER}/${COPY}`, name: COPY, kind: 'word', partsChanged: (body.changes ?? []).length, partsBefore: 3, partsAfter: 3, document: { id: 'doc_1', versions: 2, original: body.path } });
const failEdit: EditAnswer = () => json({ ok: false, code: 'READ_BACK_FAILED', error: FAIL_ERROR }, 422);
const writeOffThenOk: EditAnswer = (n, body) => n === 1 ? json({ ok: false, code: 'DOCUMENTS_WRITE_OFF', error: 'Writing documents is off.' }, 403) : okEdit(n, body);

interface Rig { seat: TaiResponder; bodies: Body[]; stop(): Promise<void> }
async function rig(kind: Seat, script: (n: number) => Frame[]): Promise<Rig> {
  const bodies: Body[] = [];
  let pcc = other('pcc'), qwen = other('qwen'), paid: TaiResponder | undefined, setting = 'pcc';
  if (kind === 'paid') {
    const generate = (async (body: Body) => { urls.push(ENGINE); bodies.push(JSON.parse(JSON.stringify(body))); return new Response(ndjson(body.requestId, paidIdentity(PAID), script(bodies.length)), { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } }); }) as never;
    paid = createQwenResponder({ transport: 'paid', pollMs: 1, fetchImpl: (async () => new Response('{}', { status: 404 })) as typeof fetch, paid: { generate, readiness: () => ({ ready: true, model: PAID }) } } as never) as unknown as TaiResponder;
  } else {
    const identity = kind === 'pcc' ? PCC : LOCAL;
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input), body: Body = init?.body ? JSON.parse(String(init.body)) : {};
      if (path.endsWith('/status')) return json({ state: 'ready', pccCheck: { available: true }, configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity } });
      if (path.endsWith('/launch') || path.endsWith('/stop') || path.endsWith('/cancel')) return json({ ok: true });
      if (path.endsWith('/prime')) return json({ remembered: false, ms: 1 });
      if (!path.endsWith('/generate')) return new Response('{}', { status: 404 });
      urls.push(ENGINE); bodies.push(JSON.parse(JSON.stringify(body)));
      return new Response(ndjson(body.requestId, identity, script(bodies.length)), { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
    }) as typeof fetch;
    if (kind === 'pcc') pcc = createQwenResponder({ transport: 'pcc', fetchImpl, pollMs: 1 } as never) as unknown as TaiResponder;
    else {
      setQwenTools(true); saveDeepBrain('qwen'); setting = 'qwen';
      const list = turnToolsFor(deepToolList('local'), { screen: true });
      qwen = createQwenResponder({ fetchImpl, pollMs: 1, seatTools: () => list, seatRule: () => 'Use a tool only when it helps.' } as never) as unknown as TaiResponder;
    }
  }
  const real = createDeepSeat({ pcc, qwen, ...(paid ? { paid, paidState: () => ({ chosen: true, name: PAID.label, ready: true, withheld: null }) } : {}), setting: () => setting, cloudAllowed: () => true, limit: async () => null, preference: () => 'automatic', toolList, idleStopMs: 1 } as never);
  await real.prepare!(new AbortController().signal);
  if (kind === 'local') await settle();
  return { seat: real, bodies, stop: async () => { await real.close!(); } };
}
const reset = async () => {
  await releaseKeptLocalWorker(); globalThis.localStorage.removeItem(QWEN_TOOLS_KEY); resetPaidChoiceForTests(); saveDeepBrain('pcc'); setPaidMaySee('documents', false);
  setDocumentTransportForTests(null); setNativeTransportForTests(null); resetWorkForTests(); setCapabilitySwitch('files.documents', false); urls.length = 0;
  for (const p of [...getPendingApprovals()]) settleApproval(p.id, { approved: false, args: p.args });
};

interface Turned { out: string; routes: Array<Record<string, any>>; streamed: string }
function turnP(r: Rig, say: string, doc: DocumentInPlay, wrap?: (s: TaiResponder) => TaiResponder): Promise<Turned> {
  const routes: Array<Record<string, any>> = []; let streamed = '';
  const seat = withDocuments(wrap ? wrap(r.seat) : r.seat, { inPlay: async () => doc, read: async () => ({ page: PAGE }) });
  return seat.respond(say, { turnIndex: 1, origin: 'typed', currentTurnId: 'c-1', sessionId: 's-c', history: [], signal: new AbortController().signal, behaviorText: loadTaiBehavior().text,
    onText: (t: string) => { streamed += t; }, onReceipt: () => {}, onRoute: (x: Record<string, any>) => { routes.push(x); } } as unknown as TaiResponderContext).then(out => ({ out, routes, streamed }));
}
const editCall = (): Frame[] => [callFrame('document', { kind: 'edit', changes: [CHANGE] })];
const cardOf = () => getPendingApprovals().find(a => a.name === DOCUMENTS_FOLDER_REVIEW_TOOL);
const answerCard = async (approved: boolean) => { await until(() => !!cardOf()); const c = cardOf()!; settleApproval(c.id, { approved, args: c.args }); return c; };

/* ───────────────────────── 1: a failed edit is LocAI's line, and the brain is not asked again ───────────────────────── */
for (const kind of SEATS) {
  await provesAsync({ ...C, id: `v6889.s4.d1.a_failed_edit_by_the_${nameOf(kind)}_ends_the_turn_with_LocAIs_line_and_one_request_to_the_engine`, sourceRef: 'turn/deepTools.ts runDocument (fail), documents/inPlay.ts documentSaidLine' }, async () => {
    await reset(); setPaidMaySee('documents', true);
    const svc = stand({ edit: failEdit }), r = await rig(kind, n => n === 1 ? editCall() : reply('Let me shorten it.'));
    const t = await turnP(r, SAY, SHELF); await r.stop();
    assert.equal(svc.edits().length, 1, 'one edit posted');
    assert.equal(r.bodies.length, 1, 'exactly one request reached the engine: she was not asked again');
    assert.equal(bare(kind, t.out), FAIL, 'LocAI\'s line is the whole reply'); assert.ok(t.out.endsWith(FAIL));
    // v6.8.8.9 s8 (0.5), rule 19: the worker's own sentence is never said (it was "it says why"); LocAI's line says what became of the file.
    assert.equal(t.out.includes(FAIL_ERROR.replace(/\.$/, '')), false, 'the worker\'s sentence is not said'); assert.ok(t.out.endsWith('Nothing was changed.'));
    assert.equal(t.out.includes('shorten'), false); assert.ok(t.streamed.includes(FAIL), 'and it was spoken');
    const status = t.routes.filter(x => x.host?.kind === 'status').at(-1); assert.ok(status, 'the route says the host\'s status line'); const lead = 0;   // the paid seat's own "<name> is answering. " lead (its space inside it) comes first; nothing of hers came before the call, so no extra space
    assert.equal(status.host.whole, undefined, 'never the whole reply: a seat\'s own lead may precede LocAI\'s line'); assert.equal(status.host.tailChars, FAIL.length + lead, 'the last status route marks exactly LocAI\'s line (no extra leading space: nothing of hers came before)');
    assert.equal(t.out.slice(-status.host.tailChars), FAIL, 'the reply\'s last tailChars characters are LocAI\'s line');
    if (kind === 'paid') { assert.ok(t.out.length > status.host.tailChars, 'the seat\'s lead is before it'); assert.ok(t.out.slice(0, -status.host.tailChars).trimEnd().endsWith('is answering.'), 'and the lead is not inside the marked tail'); } assert.equal(status.answeredBy, 'none');
    const doc = t.routes.find(x => x.document)?.document; assert.equal(doc.ok, false); assert.equal(doc.code, 'READ_BACK_FAILED'); assert.equal(doc.op, 'edit');
    await reset();
  });
}

/* ───────────────────────── 2: writing off: one card, then the same edit or nothing ───────────────────────── */
for (const kind of TWO) {
  for (const [label, doc, folder] of [['a_shelf_file', SHELF, FOLDER], ['an_attached_file', ATTACHED, SAVE]] as const) {
    await provesAsync({ ...C, id: `v6889.s4.d2.writing_off_for_${label}_by_the_${nameOf(kind)}_asks_for_its_folder_and_on_yes_posts_the_same_edit_again`, sourceRef: 'turn/deepTools.ts runDocument (D2), documents/writeAsk.ts askDocumentsFolder, documents/inPlay.ts folderToApprove' }, async () => {
      await reset();
      const svc = stand({ edit: writeOffThenOk }), r = await rig(kind, n => n === 1 ? editCall() : reply(''));
      assert.equal(capabilitySwitchOn('files.documents'), false, 'off at the start');
      const p = turnP(r, SAY, doc);
      const card = await answerCard(true);
      assert.equal(card.name, 'tai_documents_folder'); assert.equal(card.args.folder, folder, `the card names the folder: ${folder}`); assert.equal(card.args.file, doc.name); assert.equal(card.args.op, 'edit');
      const t = await p; await r.stop();
      assert.equal(svc.arms.length, 1, 'one consent armed'); assert.equal(svc.arms[0]!.capability, 'documents-write'); assert.deepEqual(svc.arms[0]!.scopes, [folder]); assert.equal(svc.arms[0]!.standing, true);
      assert.equal(capabilitySwitchOn('files.documents'), true, 'the capability switch is on');
      const edits = svc.edits(); assert.equal(edits.length, 2, 'the edit, then the same edit');
      assert.equal(JSON.stringify(edits[1]!.body), JSON.stringify(edits[0]!.body), 'same path and same changes'); assert.equal(edits[1]!.body.path, doc.path); assert.deepEqual(edits[1]!.body.changes, [CHANGE]);
      assert.ok(urls.indexOf('/launcher/tai/native/consent/arm') > urls.indexOf('/launcher/tai/docs/edit'), 'the arm came after the refused edit');
      assert.equal(urls.filter(u => u === '/launcher/tai/docs/edit').length, 2);
      // v6.8.8.9 s8 (0.5), rule 19: the card says what is needed; the line was said and stayed said once he answered it. Now one answer is said.
      assert.equal(t.out.includes(writeOffLine(folder)), false, 'the card\'s line is not said'); assert.equal(t.streamed.includes('until you approve a folder'), false, 'nor spoken'); assert.equal(t.out, DONE, `the reply is one answer, documentDoneLine: ${t.out}`);
      const d = t.routes.find(x => x.document?.ok === true)?.document; assert.ok(d); assert.equal(d.asked, 'yes'); assert.equal(d.line, DONE);
      await reset();
    });
  }
  await provesAsync({ ...C, id: `v6889.s4.d2.on_no_the_${nameOf(kind)}_writes_nothing_arms_nothing_and_says_nothing_was_written`, sourceRef: 'turn/deepTools.ts runDocument (D2 decline), documents/inPlay.ts documentSaidLine' }, async () => {
    await reset();
    const svc = stand({ edit: writeOffThenOk }), r = await rig(kind, n => n === 1 ? editCall() : reply('Let me shorten it.'));
    const p = turnP(r, SAY, SHELF); await answerCard(false);
    const t = await p; await r.stop();
    assert.equal(svc.edits().length, 1, 'no second edit'); assert.equal(svc.arms.length, 0, 'no arm'); assert.equal(urls.includes('/launcher/tai/native/consent/arm'), false);
    assert.equal(capabilitySwitchOn('files.documents'), false, 'the switch stays off');
    assert.equal(r.bodies.length, 1, 'the brain was not asked again'); assert.equal(t.out, documentSaidLine('DOCUMENTS_WRITE_OFF_DECLINED'), t.out); assert.equal(t.out.includes(writeOffLine(FOLDER)), false);   // s8 (0.5): the declined line alone
    assert.equal(t.routes.find(x => x.document)?.document.asked, 'no'); assert.equal(t.routes.find(x => x.document)?.document.code, 'DOCUMENTS_WRITE_OFF');
    assert.equal(getPendingApprovals().length, 0, 'the card is gone');
    await reset();
  });
}

/* ───────────────────────── 3: the worker warms when a document is in play ───────────────────────── */
for (const kind of TWO) {
  await provesAsync({ ...C, id: `v6889.s4.d3.the_document_worker_is_warmed_before_the_${nameOf(kind)}_is_asked_and_the_route_says_so`, sourceRef: 'documents/withDocuments.ts (warm), documents/inPlay.ts warmDocumentWorker' }, async () => {
    await reset();
    const svc = stand({ edit: okEdit }), r = await rig(kind, () => reply('The lighthouse opens at noon.'));
    const t = await turnP(r, 'When does the lighthouse open?', SHELF); await r.stop();
    const warm = urls.indexOf('/launcher/tai/docs/warm'), first = urls.indexOf(ENGINE);
    assert.ok(warm >= 0, 'warm was posted'); assert.ok(first >= 0); assert.ok(warm < first, `warm before the first engine request (${urls.join(', ')})`);
    assert.equal(urls.filter(u => u.endsWith('/docs/warm')).length, 1); assert.equal(svc.posts.filter(p => p.op === 'warm').length, 1);
    const w = t.routes.find(x => x.documentWorker)?.documentWorker; assert.ok(w, 'the route has documentWorker'); assert.equal(w.ok, true); assert.equal(w.already, false); assert.equal(w.startMs, 4); assert.equal(typeof w.ms, 'number');
    await reset();
  });
}

/* ───────────────────────── 4: no source label without a web passage ───────────────────────── */
for (const kind of SEATS) {
  await provesAsync({ ...C, id: `v6889.s4.d4.a_label_in_the_${nameOf(kind)}s_reply_on_a_document_turn_is_left_out_of_the_reply_and_the_spoken_text`, sourceRef: 'documents/withDocuments.ts labelFilter, withoutLabels' }, async () => {
    await reset(); setPaidMaySee('documents', true);
    stand({ edit: okEdit }); const r = await rig(kind, () => reply('The lighthouse opens at noon on Marzipan Street. [W1] Tea follows [W1, W2].'));
    const t = await turnP(r, 'When does the lighthouse open?', SHELF); await r.stop();
    assert.ok(r.bodies.length >= 1);
    assert.ok(bare(kind, t.out).startsWith('The lighthouse opens at noon on Marzipan Street.'), t.out);
    assert.equal(/\[W\d/.test(t.out), false, `no label in the reply: ${t.out}`); assert.equal(/\[W\d/.test(t.streamed), false, `no label in the streamed text: ${t.streamed}`);
    assert.ok(t.out.includes('Tea follows.')); assert.ok(t.streamed.includes('Tea follows.'));
    await reset();
  });
}
await provesAsync({ ...C, id: 'v6889.s4.d4.a_turn_whose_route_carries_web_sources_keeps_its_labels', sourceRef: 'documents/withDocuments.ts (web)' }, async () => {
  await reset();
  stand({ edit: okEdit }); const r = await rig('local', () => reply('The lighthouse opens at noon [W1].'));
  const t = await turnP(r, 'When does the lighthouse open?', SHELF, s => { const w = Object.create(s) as TaiResponder; w.respond = (text, c) => { c.onRoute?.({ webLookup: { sources: [{ id: 'W1' }] } } as never); return s.respond(text, c); }; return w; }); await r.stop();
  assert.ok(t.out.includes('[W1]'), `kept: ${t.out}`); assert.ok(t.streamed.includes('[W1]'), `kept in the streamed text: ${t.streamed}`);
  await reset();
});

/* ───────────────────────── D5: the working caption ───────────────────────── */
await provesAsync({ ...C, id: 'v6889.s4.d5.during_the_edit_the_working_caption_is_Writing_the_copy_and_after_the_turn_there_is_none', sourceRef: 'turn/deepTools.ts runDocument (work), hands/events.ts whileWorking' }, async () => {
  await reset();
  assert.equal(currentWork(), null);
  const svc = stand({ edit: okEdit }), r = await rig('local', n => n === 1 ? editCall() : reply(''));
  await turnP(r, SAY, SHELF); await r.stop();
  assert.deepEqual(svc.captions, ['Writing the copy'], 'the caption while the service edits');
  assert.equal(currentWork(), null, 'and none after the turn');
  await reset();
});

await reset();
finishEvidenceSuite('v6.8.8.9 s4 Gate D: a document result is LocAI\'s to say, writing off asks for a folder once, the worker warms, no label without a web passage, the working caption');
