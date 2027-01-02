// v6.8.8.9 session 3, Gate D3: the `document` tool for whichever brain is in the seat. Proved at the engine's seam (house rule 22):
// the real deep seat (brains/deepSeat.ts) and the real turn path of documents/withDocuments.ts, qwenResponder.ts and turn/deepTools.ts,
// over a stand-in launcher for /launcher/tai/{local,pcc}/* (the private cloud and the seat on this Mac), a stand-in `paid.generate`
// (the paid brain), and a stand-in document service at /launcher/tai/docs/* (documents/inPlay.ts setDocumentTransportForTests) that
// answers as scripts/locai-doc-service.mjs does (its kinds from DOCS_KINDS in that file). Every request body each engine is handed is kept.
// Made-up sentences and files, no Mac, no model, no network. $0.
// Proves: 1 an edit by each seat's path (the private cloud, the paid brain with "your documents" on, the local seat with her tools on):
//   the request body carries the `document` tool and the document's parts block; her call is a `document` edit with one change (and a
//   path of her own, which LocAI ignores); LocAI posts /launcher/tai/docs/edit with the document in play's path and the change;
//   the route's `document` names the copy and partsChanged; the answer after the call is asked for one sentence (documentAddLine of documentDoneLine); and LocAI's line ends the reply (after her one sentence, if she gave one; v6.8.8.9 s4 D1); when she says nothing, LocAI's line is the reply.
//   2 on a turn with no document no seat's tools hold `document` (also the paid brain with its switch on), and the private cloud's and
//   the paid brain's bodies are what tests/support/v6889-s3-bodies-cbd2ad51.json holds.
//   3 with "your documents" off and a document in play the paid brain's body holds DOCUMENT_WITHHELD_LINE, none of the parts' text and no
//   `document` tool, and no document call reaches the service.
//   shelfMatch: one file named in his words matches; two files of one name match none; a name under four letters never matches.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { createDeepSeat, saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { QWEN_TOOLS_KEY, setQwenTools, releaseKeptLocalWorker } from '../../src/utils/tai/brains/localSeat';
import { paidIdentity } from '../../src/utils/tai/brains/paidBrain';
import { paidModelOf, PAID_DEFAULT_MODEL, resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import { paidMaySee, setPaidMaySee } from '../../src/utils/tai/brains/paidSight';
// v6.9.1 s1 (rule 19): the `document` tool is the doc_* actions of `files` in the one list (spineTools, document: a document in play).
import { spineTools } from '../../src/utils/tai/turn/tools';
import { loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
import { documentAddLine } from '../../src/utils/tai/turn/deepTools';
import { withDocuments } from '../../src/utils/tai/documents/withDocuments';
import { documentBlock, documentDoneLine, shelfMatch, setDocumentTransportForTests, DOCUMENT_WITHHELD_LINE, type DocumentInPlay, type DocumentPage, type DocumentResult } from '../../src/utils/tai/documents/inPlay';
import { DOCS_KINDS } from '../../scripts/locai-doc-service.mjs';
import { captureBodies } from '../support/v6889-s3-bodies';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { bodiesDifferOnlyInTheEditedTools } from '../support/v6889-s6-bodies-compare';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Body = Record<string, any>;
type Frame = Record<string, unknown>;
type Seat = 'pcc' | 'paid' | 'local';
const SEATS: readonly Seat[] = ['pcc', 'paid', 'local'];

const PAID = paidModelOf(PAID_DEFAULT_MODEL)!;
const PCC = { id: 'apple-private-cloud-compute', configSha256: 'fm-serve', runtime: 'fm-serve', runtimeVersion: 'macos-27', fixture: false, contextTokens: 0 };
const PROFILE = (JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { profiles: Array<{ key: string; id: string; runtime: string; runtimeVersion: string; contextTokens: number }> }).profiles.find(p => p.key === 'qwen3.5-4b')!;
const LOCAL = { id: PROFILE.id, runtime: PROFILE.runtime, runtimeVersion: PROFILE.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: PROFILE.contextTokens, fixture: false };

// ── the document in play: made-up file and parts ──
const FOLDER = '/Users/made-up/Documents/Reports';
const DOC: DocumentInPlay = { path: `${FOLDER}/Quarterly plan.docx`, name: 'Quarterly plan.docx', source: 'attached' };
const PAGE: DocumentPage = { kind: 'word', total: 3, next: null, parts: [
  { id: 1, kind: 'paragraph', text: 'Pixelburg harbour report for the made-up quarter.', style: 'Heading 1' },
  { id: 2, kind: 'paragraph', text: 'The lighthouse opens at noon on Marzipan Street.' },
  { id: 3, kind: 'paragraph', text: 'Tea is served after the tide table.' }] };
const SENTENCES = PAGE.parts.map(p => p.text);
const COPY = `Quarterly plan v2${DOCS_KINDS.word}`;
const CHANGE = { part: 2, text: 'The lighthouse opens at one on Marzipan Street.' };
const HER_PATH = '/etc/made-up-not-his-file.docx';
const SAY = 'Please change the opening time in my file to one.';

const reply = (text: string): Frame[] => text ? [{ type: 'text', text }] : [];
const callFrame = (name: string, args: Record<string, unknown>, id = 'call_1'): Frame => ({ type: 'tool', id, name, arguments: JSON.stringify(args) });
const ndjson = (id: string, identity: unknown, extra: Frame[]) => [{ type: 'started', identity }, ...extra, { type: 'metrics', outputTokens: 4, promptTokens: 60 }, { type: 'completed', metrics: { completionMs: 3 } }].map(f => JSON.stringify({ ...f, requestId: id })).join('\n') + '\n';
const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'Content-Type': 'application/json' } });
const settle = (ms = 40) => new Promise<void>(r => setTimeout(r, ms));
const until = async (f: () => boolean) => { for (let i = 0; i < 400 && !f(); i++) await settle(5); };
const lastUser = (b: Body): string => String(b.messages.at(-1).content);
const has = (b: Body, s: string) => JSON.stringify(b).includes(JSON.stringify(s).slice(1, -1));
/** The paid brain's reply opens with the deep seat's own "<name> is answering." line; what follows it is the brain's or LocAI's. */
const bare = (kind: Seat, out: string) => kind === 'paid' ? out.replace(/^.{1,60} is answering\. /, '') : out;
const toolNames = (b: Body): string[] => ((b.tools ?? []) as Array<{ function: { name: string } }>).map(t => t.function.name);

/** The stand-in document service: answers /launcher/tai/docs/{read,edit,create,export} as scripts/locai-doc-service.mjs does (ok, path, name, kind, partsChanged, from, document). */
function docService() {
  const posts: Array<{ op: string; body: Body }> = [];
  const transport = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input), op = url.replace('/launcher/tai/docs/', '');
    if (!url.startsWith('/launcher/tai/docs/') || !init?.body) return json({ ok: false, code: 'NOT_FOUND' }, 404);
    const body: Body = JSON.parse(String(init.body)); posts.push({ op, body });
    if (op === 'edit') return json({ ok: true, from: body.path, path: `${FOLDER}/${COPY}`, name: COPY, kind: 'word', partsChanged: (body.changes ?? []).length, partsBefore: 3, partsAfter: 3, document: { id: 'doc_1', versions: 2, original: body.path } });
    if (op === 'read') return json({ ok: true, kind: 'word', parts: PAGE.parts, total: 3, next: null });
    return json({ ok: false, code: 'UNKNOWN_OP' }, 404);
  }) as typeof fetch;
  setDocumentTransportForTests(transport);
  return { posts };
}
const RESULT: DocumentResult = { ok: true, path: `${FOLDER}/${COPY}`, name: COPY, kind: 'word', partsChanged: 1 };
const DONE = documentDoneLine(RESULT, 'edit');

/** One seat's engine over its stand-in: every generate body kept; `script(n)` is its n-th answer. */
interface Rig { seat: TaiResponder; bodies: Body[]; stop(): Promise<void> }
const other = (name: string): TaiResponder => ({ source: 'qwen-local', label: name, streaming: true, model: { requested: name, resolved: name }, async availability() { return { available: true, state: 'ready' }; }, async prepare() {}, async close() {}, async respond() { throw new Error(`${name} must not be asked here`); } }) as unknown as TaiResponder;
/** The host's rule (host.ts toolsFor): the doc_* actions on a turn with a document in play, for the paid brain only with its switch. */
const toolList = (c: TaiResponderContext | undefined, brain?: 'pcc' | 'paid' | 'local') => spineTools({ screen: true, document: !!c?.document && (brain !== 'paid' || paidMaySee('documents')) });
const filesOf = (tools: readonly unknown[]) => (tools as Array<{ function: { name: string } }>).find(t => t.function.name === 'files');
const offersDocument = (b: Body): boolean => JSON.stringify(b.tools ?? []).includes('"doc_edit"');
async function rig(kind: Seat, script: (n: number) => Frame[]): Promise<Rig> {
  const bodies: Body[] = [];
  let pcc = other('pcc'), qwen = other('qwen'), paid: TaiResponder | undefined, setting = 'pcc';
  if (kind === 'paid') {
    const generate = (async (body: Body) => { bodies.push(JSON.parse(JSON.stringify(body))); return new Response(ndjson(body.requestId, paidIdentity(PAID), script(bodies.length)), { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } }); }) as never;
    paid = createQwenResponder({ transport: 'paid', pollMs: 1, fetchImpl: (async () => new Response('{}', { status: 404 })) as typeof fetch, paid: { generate, readiness: () => ({ ready: true, model: PAID }) } } as never) as unknown as TaiResponder;
  } else {
    const identity = kind === 'pcc' ? PCC : LOCAL;
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input), body: Body = init?.body ? JSON.parse(String(init.body)) : {};
      if (path.endsWith('/status')) return json({ state: 'ready', pccCheck: { available: true }, configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity } });
      if (path.endsWith('/launch') || path.endsWith('/stop') || path.endsWith('/cancel')) return json({ ok: true });
      if (path.endsWith('/prime')) return json({ remembered: false, ms: 1 });
      if (!path.endsWith('/generate')) return new Response('{}', { status: 404 });
      bodies.push(JSON.parse(JSON.stringify(body)));
      return new Response(ndjson(body.requestId, identity, script(bodies.length)), { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
    }) as typeof fetch;
    if (kind === 'pcc') pcc = createQwenResponder({ transport: 'pcc', fetchImpl, pollMs: 1 } as never) as unknown as TaiResponder;
    else {
      setQwenTools(true); saveDeepBrain('qwen'); setting = 'qwen';
      const list = spineTools({ screen: true });
      qwen = createQwenResponder({ fetchImpl, pollMs: 1, seatTools: () => list, seatRule: () => 'Use a tool only when it helps.' } as never) as unknown as TaiResponder;
    }
  }
  const real = createDeepSeat({ pcc, qwen, ...(paid ? { paid, paidState: () => ({ chosen: true, name: PAID.label, ready: true, withheld: null }) } : {}), setting: () => setting, cloudAllowed: () => true, limit: async () => null, preference: () => 'automatic', toolList, idleStopMs: 1 } as never);
  await real.prepare!(new AbortController().signal);
  if (kind === 'local') await settle();
  return { seat: real, bodies, stop: async () => { await real.close!(); } };
}
const reset = async () => { await releaseKeptLocalWorker(); globalThis.localStorage.removeItem(QWEN_TOOLS_KEY); resetPaidChoiceForTests(); saveDeepBrain('pcc'); setPaidMaySee('documents', false); setDocumentTransportForTests(null); };

interface Turned { out: string; routes: Array<Record<string, any>>; streamed: string }
/** One turn through the real document wrapper: `doc` is what is in play (null: nothing), read as the service reads it. */
async function turn(r: Rig, say: string, doc: DocumentInPlay | null): Promise<Turned> {
  const routes: Array<Record<string, any>> = []; let streamed = '';
  const seat = withDocuments(r.seat, { inPlay: async () => doc, read: async () => ({ page: PAGE }) });
  const out = await seat.respond(say, { turnIndex: 1, origin: 'typed', currentTurnId: 'c-1', sessionId: 's-c', history: [], signal: new AbortController().signal, behaviorText: loadTaiBehavior().text,
    onText: (t: string) => { streamed += t; }, onReceipt: () => {}, onRoute: (x: Record<string, any>) => { routes.push(x); } } as unknown as TaiResponderContext);
  return { out, routes, streamed };
}
const editCall = (): Frame[] => [callFrame('files', { action: 'doc_edit', path: HER_PATH, changes: [CHANGE] })];

/* ───────────────────────── 1: an edit by each seat's path ───────────────────────── */
for (const kind of SEATS) {
  await provesAsync({ ...C, id: `v6889.s3.d3.an_edit_by_the_${kind === 'pcc' ? 'private_cloud' : kind === 'paid' ? 'paid_brain' : 'local_seat'}s_path_is_posted_for_the_document_in_play_and_the_answer_after_it_is_told_what_was_done`,
    sourceRef: 'documents/withDocuments.ts, host.ts toolsFor (mirrored by toolList), qwenResponder.ts docBlock/documentDone, turn/deepTools.ts runDocument' }, async () => {
    await reset(); setPaidMaySee('documents', true); assert.equal(paidMaySee('documents'), true);
    const svc = docService(), r = await rig(kind, n => n === 1 ? editCall() : reply('Done: the lighthouse now opens at one.'));
    const t = await turn(r, SAY, DOC); await r.stop();
    assert.equal(r.bodies.length, 2, 'her call, then her answer after it');
    const [first, second] = r.bodies as [Body, Body];
    // the request body at the engine's seam
    assert.ok(offersDocument(first), `the request body's tools hold the document actions (${toolNames(first).join(', ')})`);
    assert.equal(JSON.stringify(filesOf(first.tools)), JSON.stringify(filesOf(spineTools({ screen: true, document: true }))), 'the tool as LocAI defines it');
    const block = documentBlock({ inPlay: DOC, page: PAGE });
    assert.ok(lastUser(first).includes(block), 'the turn\'s message carries the document\'s parts block');
    for (const s of SENTENCES) assert.ok(lastUser(first).includes(s), `the block holds part: ${s}`);
    // what LocAI posted
    const edits = svc.posts.filter(p => p.op === 'edit'); assert.equal(edits.length, 1, 'one edit posted');
    assert.equal(edits[0]!.body.path, DOC.path, 'the document in play\'s path'); assert.notEqual(edits[0]!.body.path, HER_PATH, 'never the path in her arguments');
    assert.deepEqual(edits[0]!.body.changes, [CHANGE], 'and the change');
    assert.equal(svc.posts.some(p => JSON.stringify(p.body).includes(HER_PATH)), false, 'her path reached the service in no call');
    // the route
    const doc = t.routes.find(x => x.document)?.document; assert.ok(doc, 'the route records the document call');
    assert.equal(doc.op, 'edit'); assert.equal(doc.ok, true); assert.equal(doc.name, COPY, 'it names the copy'); assert.equal(doc.partsChanged, 1); assert.equal(doc.line, DONE);
    assert.equal(t.routes.find(x => x.deepTool?.ran === 'document')?.deepTool.outcome, 'done');
    // the answer after the call (v6.8.8.9 s4 D1: she said nothing before her call, so she is asked once for one sentence of her own, told what LocAI said; hers comes first, LocAI's line ends the reply)
    assert.ok(has(second, DONE), `the answer after the call is told what LocAI said: ${DONE}`);
    assert.ok(has(second, documentAddLine(DONE)), 'and is asked for one sentence (documentAddLine)');
    assert.equal(bare(kind, t.out), `Done: the lighthouse now opens at one. ${DONE}`);
    await reset();
  });
  await provesAsync({ ...C, id: `v6889.s3.d3.when_the_${kind === 'pcc' ? 'private_cloud' : kind === 'paid' ? 'paid_brain' : 'local_seat'}_says_nothing_after_the_edit_LocAIs_line_is_the_reply`, sourceRef: 'turn/deepTools.ts runDocument (orLine: tell(line, line))' }, async () => {
    await reset(); setPaidMaySee('documents', true);
    const svc = docService(), r = await rig(kind, n => n === 1 ? editCall() : reply(''));
    const t = await turn(r, SAY, DOC); await r.stop();
    assert.equal(svc.posts.filter(p => p.op === 'edit').length, 1); assert.equal(r.bodies.length, 2);
    assert.ok(has(r.bodies[1]!, documentAddLine(DONE)), 'she was told the line and asked for one sentence');
    assert.equal(bare(kind, t.out), DONE, 'her reply is LocAI\'s line'); assert.ok(t.streamed.includes(DONE), 'and it was spoken as the reply');
    assert.ok(t.out.includes(COPY), 'it names the copy'); assert.ok(t.out.includes('the original is unchanged'));
    assert.equal(t.routes.some(x => x.answeredBy === 'none'), true, 'the route marks it LocAI\'s own line');
    await reset();
  });
}

/* ───────────────────────── 2: the tool is absent from a turn with no document ───────────────────────── */
await provesAsync({ ...C, id: 'v6889.s3.d3.no_seats_request_holds_the_document_tool_on_a_turn_with_no_document_even_with_the_paid_switch_on', sourceRef: 'host.ts toolsFor (c?.document), qwenResponder.ts docBlock' }, async () => {
  for (const kind of SEATS) {
    await reset(); setPaidMaySee('documents', true);
    const svc = docService(), r = await rig(kind, () => reply('The lighthouse opens at noon.'));
    const t = await turn(r, 'When does the lighthouse open?', null); await r.stop();
    assert.equal(bare(kind, t.out), 'The lighthouse opens at noon.'); assert.equal(r.bodies.length, 1, kind);
    assert.equal(offersDocument(r.bodies[0]!), false, `${kind}: no document tool (${toolNames(r.bodies[0]!).join(', ')})`);
    assert.ok(toolNames(r.bodies[0]!).length > 0, `${kind}: her other tools are offered`);
    assert.equal(has(r.bodies[0]!, DOCUMENT_WITHHELD_LINE), false); assert.equal(has(r.bodies[0]!, 'His file "'), false, `${kind}: no document block`);
    assert.equal(svc.posts.length, 0, 'nothing reached the document service');
  }
  await reset();
});
await provesAsync({ ...C, id: 'v6889.s3.d3.the_private_clouds_and_the_paid_brains_bodies_for_a_turn_with_no_document_are_still_what_cbd2ad51_sent', sourceRef: 'tests/support/v6889-s3-bodies.ts captureBodies; tests/support/v6889-s3-bodies-cbd2ad51.json' }, async () => {
  await reset();
  const then = JSON.parse(readFileSync('tests/support/v6889-s3-bodies-cbd2ad51.json', 'utf8')) as Record<string, Body[]>, now = await captureBodies();
  assert.deepEqual(Object.keys(now), Object.keys(then));
  // v6.9.1 s1 (rule 19): byte for byte, but the tools and their rule, which changed on purpose and are read from the tools module
  assert.deepEqual(bodiesDifferOnlyInTheEditedTools(now, then), ['calendar', 'errand', 'mac_hands', 'memory', 'reminders_timers', 'wait', 'web'], 'only the tools and their rule (the one list, v6.9.1 s1) differ from what cbd2ad51 sent');
  await reset();
});

/* ───────────────────────── 3: the paid switch off sends no document text ───────────────────────── */
await provesAsync({ ...C, id: 'v6889.s3.d3.with_your_documents_off_the_paid_brains_body_holds_the_withheld_line_none_of_the_parts_and_no_document_tool', sourceRef: 'qwenResponder.ts docBlock (paid && !paidMaySee), host.ts toolsFor; sourcePolicy.ts PAID_SEEABLE documents' }, async () => {
  await reset(); assert.equal(paidMaySee('documents'), false, 'off by default');
  const svc = docService(), r = await rig('paid', () => reply('I cannot read it.'));
  const t = await turn(r, SAY, DOC); await r.stop();
  assert.equal(r.bodies.length, 1); const b = r.bodies[0]!;
  assert.ok(lastUser(b).includes(DOCUMENT_WITHHELD_LINE), 'the body holds the withheld line');
  for (const s of SENTENCES) assert.equal(has(b, s), false, `none of the parts' text is sent: ${s}`);
  assert.equal(has(b, 'Marzipan'), false); assert.equal(has(b, 'Pixelburg harbour'), false);
  assert.equal(offersDocument(b), false, 'no document tool'); assert.equal(has(b, 'His file "'), false, 'no document block');
  assert.equal(JSON.stringify(b).includes(DOC.path), false, 'and not its path');
  assert.equal(svc.posts.filter(p => p.op !== 'read' && p.op !== 'warm').length, 0, 'nothing was changed (the worker\'s warm-up, v6.8.8.9 s4 D3, changes no file)'); assert.equal(bare('paid', t.out), 'I cannot read it.');
  assert.equal(t.routes.some(x => (x.paidSources ?? []).includes('documents')), false, 'the turn is not marked as a document\'s for the paid lane');
  // the switch on: the same turn sends the parts (the line is gone)
  setPaidMaySee('documents', true);
  const on = await rig('paid', () => reply('I can.')); await turn(on, SAY, DOC); await on.stop();
  assert.equal(has(on.bodies[0]!, DOCUMENT_WITHHELD_LINE), false); assert.ok(has(on.bodies[0]!, SENTENCES[1]!)); assert.ok(offersDocument(on.bodies[0]!));
  await reset();
});

/* ───────────────────────── shelfMatch ───────────────────────── */
await provesAsync({ ...C, id: 'v6889.s3.d3.shelfMatch_matches_one_file_named_in_his_words_none_for_two_of_one_name_and_never_a_name_under_four_letters', sourceRef: 'documents/inPlay.ts shelfMatch' }, async () => {
  const files = [{ path: '/made/up/Harbour notes.docx', name: 'Harbour notes.docx' }, { path: '/made/up/Tide table.md', name: 'Tide table.md' }, { path: '/made/up/a.txt', name: 'a.txt' }, { path: '/made/up/Plan.md', name: 'Plan.md' }];
  assert.equal(shelfMatch('please tidy my Harbour notes for Friday', files)?.path, '/made/up/Harbour notes.docx', 'one file named matches');
  assert.equal(shelfMatch('open tide table.md and add a row', files)?.path, '/made/up/Tide table.md', 'by its whole name too');
  assert.equal(shelfMatch('what is in the lighthouse file', files), null, 'no name, no match');
  const twin = [...files, { path: '/other/Harbour notes.docx', name: 'Harbour notes.docx' }];
  assert.equal(shelfMatch('please tidy my Harbour notes', twin), null, 'two files of one name match none');
  assert.equal(shelfMatch('look at a and a.txt', files), null, 'a name under four letters never matches');
  assert.equal(shelfMatch('look at the Map', [{ path: '/m/Map.md', name: 'Map.md' }]), null, 'three letters: never');
});

await reset();
finishEvidenceSuite('v6.8.8.9 s3 Gate D3: the document tool by each seat\'s path, absent without a document, nothing sent to a paid brain with the switch off, shelfMatch');
