// v6.8.8.13 session 5, Gate A: `locai_code`, her read-only look at LocAI's own source. Real: senses/locaiCode.ts through the governed
// dispatcher; turn/tools.ts; host.ts's own tool lists (the teacher seat hands out the deep seat's list); the real deep seat
// (brains/deepSeat.ts) over the real qwenResponder on the local, private-cloud and paid transports; turn/deepTools.ts; brains/paidBrain.ts
// paidGenerate; brains/realtimeTools.ts; qwenConductor.ts; launcherBase.ts; the launcher's own read routes (scripts/repo-reads.mjs
// repoReadRoute) over a made-up repository on disk with the real index (house rule 22). After the review: the real conductor seats under the
// deep seat, memory/thread.ts, memory/observer.ts, sourcePolicy.ts, the noticer's saveEpisode, the memory store and brains/hybridBrain.ts's
// summary. Stand-ins (Apple's summary and the noticer's model among them): the model launcher and the paid engine
// (scripted), the address the launcher routes are served at. Made-up files; no model, no Mac, no network beyond loopback. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { refreshIndex } from '../../scripts/heal/repoIndex.mjs';
import { repoReadRoute, readable, READ_EXT } from '../../scripts/repo-reads.mjs';
import { MAX_TOOLS, MAX_TOOLS_CHARS } from '../../scripts/locai-pcc-service.mjs';
import { readLocaiCode, locaiCodeOffered, locaiCodePath, LOCAI_CODE_CAPABILITY, LOCAI_CODE_MAX_CHARS, LOCAI_CODE_OFF_TEXT, LOCAI_CODE_READS } from '../../src/utils/tai/senses/locaiCode';
// v6.9.1 s1 (rule 19): locai_code is the `files` tool's action; its words stand in the tool and the Capability Card's files line.
import { spineTools, spineRule, TOOL_ACT, CODE_ONLY_TOOLS, SPINE_RULE } from '../../src/utils/tai/turn/tools';
import { offeredActions, offersOperation } from '../../src/utils/tai/turn/spine';
import { governorAdviceTools } from '../../src/utils/tai/capabilities/governorAdvice';
import { runDeepTool, CODE_READ_NOTE, CODE_LAST_NOTE, CODE_NO_MORE_SAID, CODE_READ_SAID, CODE_OFF_SAID, READ_AGAIN_LINE } from '../../src/utils/tai/turn/deepTools';
import { createTaiController } from '../../src/utils/tai/host';
import { teacherSeat } from '../../src/utils/tai/teacher/seat';
import { createDeepSeat, saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { createQwenResponder, PCC_IDENTITY } from '../../src/utils/tai/qwenResponder';
import { PCC_DEEP_MANIFEST } from '../../src/utils/tai/brains/manifests';
import { setQwenTools, releaseKeptLocalWorker } from '../../src/utils/tai/brains/localSeat';
import { paidModelOf } from '../../src/utils/tai/brains/paidChoice';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { paidReadiness, paidGenerate, paidIdentity, setPaidChoice, selectPaidCard, setPaidKeysForTests, resetPaidBrainForTests, type PaidEngines } from '../../src/utils/tai/brains/paidBrain';
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
import { setPaidMaySee, setZeroEgress, PAID_SIGHT_OF_CAPABILITY } from '../../src/utils/tai/brains/paidSight';
import { PAID_SEEABLE, cloudSafeHistory } from '../../src/utils/tai/sourcePolicy';
import { paidSourcesOfRoute, type TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { setCapabilitySwitch, resetShortcutPrefsForTests, capabilityOptedIn } from '../../src/utils/tai/shortcutPrefs';
import { DECLARED_CAPABILITIES } from '../../src/utils/tai/capabilities/declared';
import { dispatchLog, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import { abilityPlaceOf } from '../../src/components/TaiCapabilitiesView';
import { realtimeToolList, runRealtimeTool, realtimeSourcesNow, NOT_OFFERED_LINE } from '../../src/utils/tai/brains/realtimeTools';
import { realtimeConsentTools, saveRealtimePrefs } from '../../src/utils/tai/realtimePrefs';
import { createQwenConductor } from '../../src/utils/tai/qwenConductor';
import { setRepoTransport } from '../../src/utils/repoIntel';
import { getPendingApprovals, settleApproval, subscribeApprovals } from '../../src/utils/toolApproval';
import { carryThread } from '../../src/utils/tai/memory/thread';
import { endedSession, createMemoryObserver, CODE_ANSWER_KEPT } from '../../src/utils/tai/memory/observer';
import { noteRollingSummary } from '../../src/utils/tai/memory/rollingSummary';
import { noteSources } from '../../src/utils/tai/memory/handoverNote';
import { recallPast } from '../../src/utils/tai/memory/recallPast';
import { saveEpisode, episodeTranscript, screenTurns } from '../../scripts/tai-store/noticer.mjs';
import { createMemoryStore } from '../../scripts/tai-store/memory.mjs';
import { noteEligible } from '../../scripts/tai-store/explicit-screen.mjs';
import { SPOTLIGHT_TOOL_ID, fileSearchRequest } from '../../src/utils/tai/senses/spotlight';
import { installLauncherBase } from '../../src/utils/launcherBase';
import { loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Body = Record<string, any>;

/* ───────── the made-up repository, and what was read from the real one before any check ───────── */
const MARK = 'zzforbiddenmarker';
const base = mkdtempSync(join(tmpdir(), 'locai-code-test-')), repo = join(base, 'repo');
process.on('exit', () => rmSync(base, { recursive: true, force: true }));
const put = (rel: string, text: string) => { mkdirSync(dirname(join(repo, rel)), { recursive: true }); writeFileSync(join(repo, rel), text); };
put('src/money.ts', ['// made-up money', 'export function madeUpBudget() {', '  return 25; // the cap', '}', ''].join('\n'));
put('src/big.ts', Array.from({ length: 400 }, (_, i) => `export const bigName${i + 1} = () => '${'wideword '.repeat(8)}';`).join('\n'));
put('src/short.ts', Array.from({ length: 400 }, (_, i) => `// s${i + 1}`).join('\n'));
put('src/long.ts', `// ${'longline '.repeat(2500)}\n// second\n// third`);
for (let i = 0; i < 20; i++) put(`src/many/hit${i}.ts`, Array.from({ length: 8 }, (_, k) => `const walrusHit${i}_${k} = 'walrus ${'walrus detail '.repeat(30)}';`).join('\n'));
for (const f of ['.env', 'scripts/.env', 'scripts/keys.env', 'src/id_rsa', '.locai/x.json', '.git/config', 'node_modules/p/i.js', 'tests/t.ts']) put(f, `const ${MARK} = "${MARK}";\n`);
writeFileSync(join(base, 'outside.ts'), `const ${MARK} = 1;\n`);
symlinkSync('../.env', join(repo, 'src/link.ts')); symlinkSync(join(base, 'outside.ts'), join(repo, 'src/out.ts')); symlinkSync('money.ts', join(repo, 'src/inside.ts'));

const paidBrainLine = readFileSync('src/utils/tai/brains/paidBrain.ts', 'utf8').split('\n').findIndex(l => /\b(function|const|let)\s+paidBudget\b/.test(l)) + 1;

/* ───────── the launcher: the real read routes over a root, for a window's addresses ───────── */
const repoAsked: Array<{ method: string; path: string; query: string; client: string | null }> = [];
const otherAsked: Array<{ url: string; body: string }> = [];
let root = { id: 'self', label: 'Made up', path: repo, self: true }, previous: unknown = null;
let onRepo: (path: string) => void = () => {};
let repoDown = false;
const serveRepo = (address: URL, method: string, client: string | null) => {
  repoAsked.push({ method, path: address.pathname.replace(/^\/launcher/, ''), query: address.search, client });
  const at = root, sub = address.pathname.replace(/^(\/launcher)?\/repo\//, '');
  const out = repoReadRoute(sub, (n: string) => address.searchParams.get(n), at, () => { const r = refreshIndex(at.path, { previous: previous as never, id: at.id, readable: (rel: string) => readable(at, rel) && READ_EXT.test(rel) }); previous = r.index; return r; })
    ?? { code: 404, body: { error: 'no such route' } };
  onRepo(address.pathname);
  return out;
};
const PROFILE = (JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { profiles: Array<{ key: string; id: string; runtime: string; runtimeVersion: string; contextTokens: number }> }).profiles.find(p => p.key === 'qwen3.5-4b')!;
const IDENTITY = { id: PROFILE.id, runtime: PROFILE.runtime, runtimeVersion: PROFILE.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: PROFILE.contextTokens, fixture: false };

interface Step { text?: string; call?: Record<string, unknown>; tool?: string; before?: () => void }
let script: (n: number) => Step = () => ({ text: 'Done.' });
const gens: Array<{ to: 'local' | 'pcc' | 'paid'; body: Body }> = [];
const step = () => { const s = script(gens.length - 1); s.before?.(); return s; };
const frames = (id: string, who: unknown, s: Step) => new Response([{ type: 'started', identity: who }, ...(s.text ? [{ type: 'text', text: s.text }] : []),
  ...(s.call ? [{ type: 'tool', id: `call-${gens.length}`, name: s.tool ?? 'locai_code', arguments: JSON.stringify(s.call) }] : []), { type: 'metrics', outputTokens: 2 }, { type: 'completed', metrics: {} }]
  .map(f => JSON.stringify({ ...f, requestId: id })).join('\n') + '\n', { headers: { 'Content-Type': 'application/x-ndjson' } });
const launcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input), sent = init?.body ? String(init.body) : '';
  if (url.startsWith('/launcher/repo/')) { if (init?.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    const r = serveRepo(new URL(url, 'http://127.0.0.1'), init?.method ?? 'GET', new Headers(init?.headers).get('X-LocAI-Client')); if (repoDown) return Response.json({ error: 'made-up failure' }, { status: 500 }); return Response.json(r.body as never, { status: r.code }); }
  otherAsked.push({ url, body: sent });
  if (url.endsWith('/status')) return Response.json({ state: 'ready', configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity: IDENTITY }, pccCheck: { available: true } });
  if (url.endsWith('/generate') || url.endsWith('/pcc/chat')) { const to = url.includes('/pcc/') ? 'pcc' as const : 'local' as const, body = JSON.parse(sent) as Body; gens.push({ to, body }); return frames(body.requestId, to === 'pcc' ? PCC_IDENTITY : IDENTITY, step()); }
  if (url.startsWith('/launcher/tai/local/') || url.startsWith('/launcher/tai/pcc/')) return Response.json({ ok: true });
  return Response.json({ ok: false }, { status: 404 });
}) as typeof fetch;
const realFetch = globalThis.fetch;
globalThis.fetch = launcher;

/* ───────── helpers ───────── */
const reset = () => { localStorage.clear(); resetShortcutPrefsForTests(); resetDispatcherForTests(); resetPaidBrainForTests(); setPaidKeysForTests(() => 'made-up-key'); repoAsked.length = 0; otherAsked.length = 0; gens.length = 0; script = () => ({ text: 'Done.' }); onRepo = () => {}; repoDown = false; root = { id: 'self', label: 'Made up', path: repo, self: true }; previous = null; };
const turnOn = () => setCapabilitySwitch(LOCAI_CODE_CAPABILITY, true);
const names = (tools: unknown) => ((tools ?? []) as Array<{ function: { name: string } }>).map(t => t.function.name);
createTaiController({});
const hostSeat = teacherSeat()!;
const localRule = () => hostSeat.ruleFor!(hostSeat.toolsFor(undefined, 'local'), 'local');
const offered = () => (['local', 'pcc', 'paid'] as const).map(b => offersOperation(hostSeat.toolsFor(undefined, b), 'locai_code'));
const lastText = (b: Body) => String(b.messages.at(-1).content);
const gemini = () => paidModelOf('gemini-4-hydrogen')!;
const choosePaid = () => { setPaidBrainAllowed(true); const m = gemini(); setPaidChoice({ model: m.id, level: m.defaultLevel, maxOutput: 2048 }); };

interface Ran { out: string; said: string; routes: Body[]; route: Body; receipts: unknown[] }
/** One turn through the real deep seat: `who` answers it (the paid brain, the private cloud, or the model on this Mac). */
async function converse(who: 'paid' | 'pcc' | 'local', o: { say?: string; history?: TaiTurnV1[]; signal?: AbortSignal; id?: string; /** each brain is the window's conductor seat (host.ts responderOf), not the bare responder */ conductor?: boolean } = {}): Promise<Ran> {
  await releaseKeptLocalWorker();
  const setting = who === 'local' ? 'qwen' : 'pcc';
  saveDeepBrain(setting); setQwenTools(true);
  const make = (t: Record<string, unknown>) => (o.conductor ? createQwenConductor : createQwenResponder)({ getEvidenceContext: () => ({}) as never, fetchImpl: launcher, pollMs: 1, loadBriefing: async () => undefined, ...t } as never) as unknown as TaiResponder;
  const qwen = make({}), pcc = make({ transport: 'pcc', brain: PCC_DEEP_MANIFEST });
  const engines = { gemini: async (a: Body) => { gens.push({ to: 'paid', body: a }); const s = step(); if (s.text) a.onChunk(s.text); if (s.call && a.onFunctionCall) await a.onFunctionCall(s.tool ?? 'locai_code', s.call);
    return { text: s.text ?? '', streamed: !!s.text, usage: { inputTokens: 1, outputTokens: 1 }, costUsd: 0 }; } } as unknown as PaidEngines;
  const paid = who === 'paid' ? make({ transport: 'paid', brain: PCC_DEEP_MANIFEST, paid: { readiness: paidReadiness, generate: (b: never, s: AbortSignal, r: never) => paidGenerate(b, s, engines, r) } }) : undefined;
  const seat = createDeepSeat({ pcc, qwen, ...(paid ? { paid, paidState: () => ({ chosen: true, ready: true, name: 'Made-up paid', withheld: null }) } : {}), setting: () => setting, preference: () => 'automatic', limit: async () => null,
    cloudAllowed: () => true, offer: () => {}, idleStopMs: 3_600_000, toolList: (c: never, b: never) => hostSeat.toolsFor(c, b), toolRule: (t: never, b: never) => hostSeat.ruleFor!(t, b) } as never) as unknown as TaiResponder;
  const r: Ran = { out: '', said: '', routes: [], route: {}, receipts: [] };
  try {
    await seat.prepare!(new AbortController().signal);
    r.out = await seat.respond(o.say ?? 'Where is the made-up budget decided?', { turnIndex: 1, origin: 'typed', currentTurnId: o.id ?? 'turn-code', sessionId: 's-code', history: o.history ?? [], signal: o.signal ?? new AbortController().signal, behaviorText: loadTaiBehavior().text,
      onText: (t: string) => { r.said += t; }, onRoute: (x: Body) => { r.routes.push(x); r.route = { ...r.route, ...x }; }, onReceipt: (x: unknown) => { r.receipts.push(x); } } as unknown as TaiResponderContext);
  } finally { await seat.close?.(); await releaseKeptLocalWorker(); }
  return r;
}
const repoPaths = () => repoAsked.map(a => a.path);
const SEARCH = { action: 'search', query: 'madeUpBudget' }, RANGE = { action: 'read_range', path: 'src/money.ts', from: 1, to: 4 };
const noTrace = (x: unknown, what: string) => assert.doesNotMatch(JSON.stringify(x), /src\/|money|\.ts\b|madeUpBudget|return 25|walrus/, what);

/* ───────── (a) off until he turns it on ───────── */
await provesAsync({ ...C, id: 'v68813.s5.code.off_by_default_no_seat_is_offered_it_and_a_call_reads_nothing', sourceRef: 'capabilities/declared.ts locai.code.read; host.ts codeTool; senses/locaiCode.ts readLocaiCode' }, async () => {
  reset(); setQwenTools(true);
  const cap = DECLARED_CAPABILITIES.find(c => c.id === LOCAI_CODE_CAPABILITY)!;
  assert.equal(cap.defaultOff, true); assert.equal(cap.effect, 'read'); assert.equal(capabilityOptedIn(cap.id), false);
  setPaidMaySee('locaiCode', true);
  assert.deepEqual(offered(), [false, false, false]);
  for (const b of ['local', 'pcc', 'paid'] as const) assert.ok(offersOperation(hostSeat.toolsFor(undefined, b), 'look_up'), `${b}: she has tools`);
  assert.ok(!localRule().includes('LocAI’s own code'));
  for (const lane of ['local', 'pcc', 'paid'] as const) {
    assert.equal(locaiCodeOffered(lane), false);
    const r = await readLocaiCode(SEARCH, { lane });
    assert.deepEqual(r, { action: null, outcome: 'refused-off', files: [], text: LOCAI_CODE_OFF_TEXT });
  }
  const forced = await readLocaiCode(SEARCH, { lane: 'local' }, { offered: () => true });   // the dispatcher holds the switch too
  assert.equal(forced.outcome, 'refused-off');
  assert.equal(repoAsked.length, 0);
  turnOn(); assert.equal(TOOL_ACT.locai_code, 'answer');
  setQwenTools(true); assert.deepEqual(offered(), [true, true, true]);
  assert.match(localRule(), /^- files: LocAI’s own code /m);
  const files = (code: boolean) => spineTools({ code }).find(t => t.function.name === 'files')?.function.description ?? '';
  assert.match(files(true), /^locai_code: read LocAI's own source, .*name the file and the line\./m); assert.equal(files(false), ''); assert.ok(!SPINE_RULE.includes('locai_code'));
});

/* ───────── (b) the three reads ───────── */
await provesAsync({ ...C, id: 'v68813.s5.code.search_outline_and_read_range_go_through_the_dispatcher_to_the_launchers_own_routes', sourceRef: 'senses/locaiCode.ts run; scripts/repo-reads.mjs repoReadRoute' }, async () => {
  reset(); turnOn();
  const s = await readLocaiCode(SEARCH, { lane: 'local', turnId: 't' });
  assert.equal(s.outcome, 'read'); assert.equal(s.action, 'search'); assert.match(s.text.split('\n')[1]!, /^src\/money\.ts:2: export function madeUpBudget/); assert.ok(s.files.includes('src/money.ts'));
  const o = await readLocaiCode({ action: 'outline', path: 'src/money.ts' }, { lane: 'local' });
  assert.equal(o.outcome, 'read'); assert.match(o.text, /\n2: export function madeUpBudget/); assert.deepEqual(o.files, ['src/money.ts']);
  const r = await readLocaiCode(RANGE, { lane: 'pcc' });
  assert.equal(r.outcome, 'read'); assert.match(r.text, /lines 1 to 4 of 5/); assert.match(r.text, / 3\t  return 25; \/\/ the cap/);
  assert.equal((await readLocaiCode({ path: 'src/money.ts' }, { lane: 'local' })).action, 'outline');
  assert.equal((await readLocaiCode({ path: 'src/money.ts', from: 2 }, { lane: 'local' })).action, 'read_range');
  assert.equal((await readLocaiCode({ action: 'read', path: 'src/inside.ts' }, { lane: 'local' })).outcome, 'read');
  assert.equal((await readLocaiCode({ query: 'quixoticnothing' }, { lane: 'local' })).outcome, 'empty');
  assert.equal((await readLocaiCode({ action: 'read_range', path: 'src/none.ts' }, { lane: 'local' })).outcome, 'not-found');
  assert.equal((await readLocaiCode({ action: 'read_range', path: 'src/money.ts', from: 900 }, { lane: 'local' })).outcome, 'empty');
  assert.equal((await readLocaiCode({}, { lane: 'local' })).outcome, 'not-understood');
  assert.ok(repoAsked.every(a => a.method === 'GET' && a.client === 'locai-app' && /root=self/.test(a.query)));
  assert.equal(dispatchLog().filter(e => e.id === LOCAI_CODE_CAPABILITY && e.status === 'ran').length, repoAsked.length + 1, 'every read went through the dispatcher (one asked for nothing)');
});

await provesAsync({ ...C, id: 'v68813.s5.code.at_most_160_lines_and_6000_characters_each_with_a_way_to_go_on', sourceRef: 'senses/locaiCode.ts fit, codeRangeText, codeOutlineText, codeSearchText' }, async () => {
  reset(); turnOn();
  const lines = (t: string) => t.split('\n').filter(l => /^\s*\d+\t/.test(l)).length;
  const short = await readLocaiCode({ action: 'read_range', path: 'src/short.ts', from: 1, to: 400 }, { lane: 'local' });
  assert.equal(lines(short.text), 160); assert.match(short.text, /read_range from 161\./); assert.equal(new URLSearchParams(repoAsked.at(-1)!.query).get('to'), '160');
  assert.equal(lines((await readLocaiCode({ action: 'read_range', path: 'src/short.ts', from: 100 }, { lane: 'local' })).text), 160);
  const wide = await readLocaiCode({ action: 'read_range', path: 'src/big.ts', from: 1, to: 400 }, { lane: 'local' });
  assert.ok(wide.text.length <= LOCAI_CODE_MAX_CHARS, `${wide.text.length}`);
  const next = Number(/read_range from (\d+)\./.exec(wide.text)![1]);
  assert.equal(next, lines(wide.text) + 1); assert.match((await readLocaiCode({ action: 'read_range', path: 'src/big.ts', from: next }, { lane: 'local' })).text, new RegExp(`\\b${next}\\texport const bigName${next} `));
  const out = await readLocaiCode({ action: 'outline', path: 'src/big.ts' }, { lane: 'local' });
  assert.ok(out.text.length <= LOCAI_CODE_MAX_CHARS, `${out.text.length}`);
  const more = Number(/outline again with from (\d+)\./.exec(out.text)![1]);
  assert.match((await readLocaiCode({ action: 'outline', path: 'src/big.ts', from: more }, { lane: 'local' })).text, new RegExp(`\n${more}: export const bigName${more}\\b`));
  const found = await readLocaiCode({ action: 'search', query: 'walrus detail' }, { lane: 'local' });
  assert.equal(found.outcome, 'read'); assert.ok(found.text.length <= LOCAI_CODE_MAX_CHARS, `${found.text.length}`); assert.match(found.text, /a more exact name finds fewer/);
  for (const l of found.text.split('\n').slice(1)) { assert.match(l, /^src\/many\/hit\d+\.ts:\d+: /); assert.ok(l.length < 270, `${l.length}`); }
  const long = await readLocaiCode({ action: 'read_range', path: 'src/long.ts' }, { lane: 'local' });
  assert.ok(long.text.length <= LOCAI_CODE_MAX_CHARS, `${long.text.length}`); assert.match(long.text, /\[line cut here\]/); assert.match(long.text, /read_range from 2\./);
});

await provesAsync({ ...C, id: 'v68813.s5.code.a_path_refused_by_its_letters_never_reaches_the_launcher_and_the_launcher_refuses_the_rest', sourceRef: 'senses/locaiCode.ts locaiCodePath; scripts/repo-reads.mjs readable, insideFor' }, async () => {
  reset(); turnOn();
  for (const path of ['../outside.ts', 'src/../.env', '.env', 'scripts/.env', 'scripts/keys.env', '.locai/x.json', '.git/config', 'node_modules/p/i.js', 'src/node_modules/a.ts', '/etc/passwd', '~/x.ts', 'file:///etc/passwd', 'C:\\x', 'src\\money.ts', 'src//money.ts', 'src/.hidden.ts', `src/${'a'.repeat(300)}.ts`]) {
    assert.equal(locaiCodePath(path), null, path);
    for (const action of ['read_range', 'outline']) { const r = await readLocaiCode({ action, path }, { lane: 'local' }); assert.equal(r.outcome, 'refused-path', path); assert.deepEqual(r.files, []); }
  }
  assert.equal(repoAsked.length, 0, 'none of them was asked for');
  assert.equal(locaiCodePath('./src/money.ts'), 'src/money.ts');
  for (const path of ['tests/t.ts', 'src/id_rsa', 'src/link.ts', 'src/out.ts']) for (const action of ['read_range', 'outline']) {
    const r = await readLocaiCode({ action, path }, { lane: 'local' });
    assert.equal(r.outcome, 'refused-path', `${action} ${path}`); assert.ok(!r.text.includes(MARK));
  }
  const s = await readLocaiCode({ action: 'search', query: MARK }, { lane: 'local' });
  assert.equal(s.outcome, 'empty'); assert.ok(!s.text.includes(`const ${MARK}`));
});

/* ───────── (c) more than one read on a turn ───────── */
await provesAsync({ ...C, id: 'v68813.s5.code.on_a_private_cloud_turn_a_search_then_the_lines_then_one_answer', sourceRef: 'turn/deepTools.ts runDeepTool (locai_code); brains/deepSeat.ts askDeep' }, async () => {
  reset(); turnOn();
  script = n => [{ call: SEARCH }, { call: RANGE }, { text: 'It is 25, at src/money.ts line 3.' }][n] ?? { text: 'UNEXPECTED' };
  const r = await converse('pcc');
  assert.deepEqual(gens.map(g => g.to), ['pcc', 'pcc', 'pcc']); assert.deepEqual(repoPaths(), ['/repo/index-search', '/repo/read']);
  assert.ok(offersOperation(gens[0]!.body.tools, 'locai_code') && offersOperation(gens[1]!.body.tools, 'locai_code'), 'asked again with its tools');
  assert.match(lastText(gens[1]!.body), /searched now for "madeUpBudget"/); assert.ok(lastText(gens[1]!.body).includes(CODE_READ_NOTE));
  const both = lastText(gens[2]!.body);
  assert.match(both, /searched now for "madeUpBudget"/); assert.match(both, /\[src\/money\.ts, lines 1 to 4 of 5/);
  assert.equal(r.out, 'It is 25, at src/money.ts line 3.'); assert.equal(r.said, r.out);
  assert.deepEqual({ ran: r.route.deepTool.ran, outcome: r.route.deepTool.outcome, action: r.route.deepTool.action, count: r.route.deepTool.count }, { ran: 'locai_code', outcome: 'read', action: 'search+read_range', count: r.route.deepTool.count });
  assert.ok(r.route.deepTool.count >= 1);
  for (const x of r.routes) noTrace(x, 'route'); noTrace(dispatchLog(), 'dispatch log'); noTrace(r.receipts, 'receipts');
  for (const a of otherAsked.filter(a => !a.url.endsWith('/generate') && !a.url.endsWith('/pcc/chat'))) assert.doesNotMatch(a.body, /src\/|money|madeUpBudget|return 25/, a.url);
});

await provesAsync({ ...C, id: 'v68813.s5.code.after_four_reads_the_last_ask_carries_no_tools', sourceRef: 'turn/deepTools.ts (LOCAI_CODE_READS)' }, async () => {
  reset(); turnOn(); assert.equal(LOCAI_CODE_READS, 4);
  script = n => (n < 4 ? { call: { action: 'read_range', path: 'src/short.ts', from: n * 10 + 1, to: n * 10 + 5 } } : { text: 'That is what I read.' });
  const r = await converse('pcc');
  assert.equal(repoAsked.length, 4); assert.equal(gens.length, 5);
  for (const i of [0, 1, 2, 3]) assert.ok(offersOperation(gens[i]!.body.tools, 'locai_code'), `ask ${i}`);
  assert.ok(!gens[4]!.body.tools?.length, 'no tools'); assert.ok(lastText(gens[4]!.body).includes(CODE_LAST_NOTE));
  assert.equal(r.out, 'That is what I read.'); assert.equal(r.route.deepTool.action, 'read_range+read_range+read_range+read_range'); assert.equal(r.route.deepTool.count, 1);
});

await provesAsync({ ...C, id: 'v68813.s5.code.the_same_call_again_is_not_run_again_and_she_is_asked_once_for_words', sourceRef: 'turn/deepTools.ts (locai_code: did, READ_AGAIN_LINE)' }, async () => {
  for (const who of ['pcc', 'local'] as const) {
    reset(); turnOn();
    script = n => (n < 2 ? { call: SEARCH } : { text: 'It is in the money file.' });
    const r = await converse(who);
    assert.deepEqual(repoPaths(), ['/repo/index-search'], who); assert.equal(gens.length, 3, who); assert.ok(gens.every(g => g.to === who));
    assert.ok(lastText(gens[2]!.body).includes(READ_AGAIN_LINE), who);
    assert.equal(r.out, 'It is in the money file.', who);
  }
});

await provesAsync({ ...C, id: 'v68813.s5.code.words_said_before_a_later_call_are_kept_and_spaced', sourceRef: 'turn/deepTools.ts (locai_code: spoken, apart)' }, async () => {
  for (const who of ['pcc', 'paid'] as const) {
    reset(); turnOn(); setPaidMaySee('locaiCode', true); choosePaid();
    script = n => [{ text: 'Let me look.', call: SEARCH }, { text: 'Found the file.', call: RANGE }, { text: 'The cap is 25.' }][n]!;
    const r = await converse(who);
    assert.ok(r.out.endsWith('Let me look. Found the file. The cap is 25.'), `${who}: ${r.out}`);
    assert.ok(r.said.endsWith('Let me look. Found the file. The cap is 25.'), `${who} streamed: ${r.said}`);
  }
});

await provesAsync({ ...C, id: 'v68813.s5.code.when_she_says_nothing_after_a_read_locai_says_its_own_line', sourceRef: 'turn/deepTools.ts (CODE_READ_SAID)' }, async () => {
  reset(); turnOn(); script = n => (n ? {} : { call: SEARCH });
  const r = await converse('pcc');
  assert.equal(r.out, CODE_READ_SAID); assert.equal(r.said, CODE_READ_SAID); assert.equal(r.route.host?.kind, 'status');
});

await provesAsync({ ...C, id: 'v68813.s5.code.stop_between_reads_ends_it', sourceRef: 'senses/locaiCode.ts readLocaiCode (signal); turn/deepTools.ts' }, async () => {
  reset(); turnOn();
  const ctl = new AbortController();
  script = n => (n === 0 ? { call: SEARCH } : { call: RANGE, before: () => ctl.abort() });
  await assert.rejects(converse('pcc', { signal: ctl.signal }), (e: Error) => e.name === 'AbortError');
  assert.deepEqual(repoPaths(), ['/repo/index-search']); assert.equal(gens.length, 2);
  /* and when the seat itself returns after Stop, the next read is not made */
  reset(); turnOn();
  const stop = new AbortController();
  const seat = { respond: async (_t: string, c: TaiResponderContext) => { c.turnTools!.onCall({ id: 'n', name: 'locai_code', arguments: JSON.stringify(RANGE) }); stop.abort(); return 'Looking.'; } } as unknown as TaiResponder;
  await assert.rejects(runDeepTool({ text: 'x', words: '', calls: [{ id: 'c', name: 'locai_code', arguments: JSON.stringify(SEARCH) }], seat,
    context: { turnIndex: 1, currentTurnId: 'st', history: [], signal: stop.signal, turnTools: { tools: [...CODE_ONLY_TOOLS], rule: '', onCall: () => {} }, onText: () => {}, onRoute: () => {} } as unknown as TaiResponderContext }), (e: Error) => e.name === 'AbortError');
  assert.deepEqual(repoPaths(), ['/repo/index-search']);
});

/* ───────── (d) who may see it, on the request body at the engine's seam ───────── */
/** Whether the paid engine's declarations offer an operation. */
const declares = (b: Body, operation: string) => offersOperation(((b.functionDeclarations ?? []) as unknown[]).map(f => ({ function: f })), operation);
await provesAsync({ ...C, id: 'v68813.s5.code.the_paid_brain_without_the_source_switch_is_not_offered_it_and_a_call_anyway_reads_nothing', sourceRef: 'host.ts codeTool; senses/locaiCode.ts locaiCodeOffered(paid)' }, async () => {
  reset(); turnOn(); choosePaid();
  assert.deepEqual(offered().slice(2), [false]);
  script = n => (n ? { text: 'I cannot read it.' } : { call: SEARCH });
  const r = await converse('paid');
  assert.ok(gens.every(g => g.to === 'paid')); assert.ok(declares(gens[0]!.body, 'look_up'), 'it has tools'); assert.ok(!declares(gens[0]!.body, 'locai_code'));
  assert.doesNotMatch(JSON.stringify(gens.map(g => [g.body.contents, g.body.systemInstruction, g.body.functionDeclarations])), /locai_code|src\/money|return 25/);
  assert.equal(repoAsked.length, 0);
  assert.equal(r.route.deepTool.outcome, 'refused-off'); assert.equal(r.route.deepTool.count, 0);
  assert.deepEqual(paidSourcesOfRoute(r.route), []);
});

await provesAsync({ ...C, id: 'v68813.s5.code.a_brain_refused_the_read_is_not_told_locai_read_its_source', sourceRef: 'turn/deepTools.ts (locai_code: hostRead CODE_READ_NOTE whatever the outcome)' }, async () => {
  reset(); turnOn(); choosePaid();
  script = n => (n ? { text: 'I cannot read it.' } : { call: SEARCH });
  await converse('paid');
  assert.doesNotMatch(JSON.stringify(gens[1]!.body.contents), /LocAI read its own source for this turn/);
});

await provesAsync({ ...C, id: 'v68813.s5.code.with_both_switches_on_the_turn_is_marked_and_a_later_paid_turn_without_one_is_not_sent_her_answer', sourceRef: 'sessionProtocol.ts paidSourcesOfRoute; sourcePolicy.ts PAID_SEEABLE locaiCode; qwenResponder.ts paid packing' }, async () => {
  reset(); turnOn(); setPaidMaySee('locaiCode', true); choosePaid();
  assert.deepEqual(offered().slice(2), [true]);
  script = n => [{ call: SEARCH }, { text: 'The made-up cap is twenty-five quibbles.' }][n]!;
  const r = await converse('paid');
  assert.ok(declares(gens[0]!.body, 'locai_code'));
  assert.match(JSON.stringify(gens[1]!.body.contents), /searched now for/);
  assert.deepEqual(paidSourcesOfRoute(r.route), ['locaiCode']);
  const history = [
    { id: 'u-1', role: 'user', text: 'Where is it decided?', status: 'final', origin: 'typed', startedAt: 1, updatedAt: 1 },
    { id: 'a-1', role: 'assistant', responseId: 'r-1', source: 'qwen-local', generatedText: r.out, heardText: '', status: 'final', delivery: 'heard', route: r.route, paidSources: paidSourcesOfRoute(r.route), startedAt: 2, updatedAt: 2 }] as unknown as TaiTurnV1[];
  const sentLater = async () => { gens.length = 0; script = () => ({ text: 'Fine.' }); const later = await converse('paid', { say: 'And now?', history, id: 'turn-later' }); return { later, body: JSON.stringify(gens[0]!.body.contents) }; };
  assert.match((await sentLater()).body, /twenty-five quibbles/, 'the control: with the switch on it goes');
  setPaidMaySee('locaiCode', false);
  const off = await sentLater();
  assert.doesNotMatch(off.body, /twenty-five quibbles/);
  assert.ok(off.later.route.paidSent.turnsLeftOut >= 1); assert.ok(off.later.route.paidSent.withheld.includes('locaiCode'));
  assert.ok(!cloudSafeHistory(history, {}, { paid: true }).history.some(t => t.id === 'a-1'));
  assert.equal(PAID_SEEABLE.find(s => s.source === 'locaiCode')!.label, "LocAI's own source code");
});

await provesAsync({ ...C, id: 'v68813.s5.code.this_mac_and_the_private_cloud_are_offered_it_with_the_ability_alone', sourceRef: 'host.ts codeTool' }, async () => {
  for (const who of ['pcc', 'local'] as const) {
    reset(); turnOn(); script = n => [{ call: SEARCH }, { text: 'Found.' }][n]!;
    const r = await converse(who);
    assert.ok(offersOperation(gens[0]!.body.tools, 'locai_code'), who); assert.ok(JSON.stringify(gens[0]!.body).includes("locai_code: read LocAI's own source") && JSON.stringify(gens[0]!.body).includes('LocAI’s own code'), `${who}: its words and the card`);
    assert.equal(r.route.deepTool.outcome, 'read', who); assert.equal(repoAsked.length, 1, who);
  }
});

const voice = () => saveRealtimePrefs({ voices: true, tools: true });
const rtNames = () => realtimeToolList(realtimeSourcesNow({ vision: true })).map(t => t.name);
const rt = (offeredNames: readonly string[], args: Record<string, unknown> = SEARCH) => runRealtimeTool({ id: 'rt', name: 'locai_code', args }, { offered: offeredNames, text: 'where is it?', turnId: 'rt-turn' });
await provesAsync({ ...C, id: 'v68813.s5.code.a_cloud_voice_needs_both_switches_in_its_list_its_consent_list_and_its_call', sourceRef: 'brains/realtimeTools.ts; realtimePrefs.ts realtimeConsentTools' }, async () => {
  for (const [ability, source] of [[false, false], [true, false], [false, true]] as const) {
    reset(); voice(); if (ability) turnOn(); if (source) setPaidMaySee('locaiCode', true);
    assert.ok(!rtNames().includes('locai_code'), `${ability} ${source}`); assert.ok(!realtimeConsentTools({ vision: true }).includes('locai_code'));
    assert.ok(rtNames().includes('look_up'));
    const no = await rt(rtNames()); assert.equal(no.outcome, 'not-offered'); assert.equal(no.output, NOT_OFFERED_LINE);
    const stale = await rt(['locai_code']);   // a list declared before he switched it off
    assert.equal(stale.ok, false); assert.equal(stale.outcome, 'refused-off'); assert.ok(stale.output.includes(LOCAI_CODE_OFF_TEXT));
    assert.equal(repoAsked.length, 0);
  }
  reset(); voice(); turnOn(); setPaidMaySee('locaiCode', true);
  assert.ok(rtNames().includes('locai_code')); assert.ok(realtimeConsentTools({ vision: true }).includes('locai_code'));
  const on = await rt(rtNames());
  assert.equal(on.ok, true); assert.equal(on.outcome, 'read'); assert.match(on.output, /src\/money\.ts:2: export function madeUpBudget/); assert.equal(repoAsked.length, 1);
  assert.equal((on.route as Body).deepTool.action, 'search'); noTrace(on.route, 'realtime route'); assert.deepEqual(paidSourcesOfRoute(on.route), ['locaiCode']);
  const two = await rt(rtNames(), RANGE); assert.match(two.output, /lines 1 to 4 of 5/); assert.equal(repoAsked.length, 2);
  const bad = await rt(rtNames(), { action: 'read_range', path: '.env' }); assert.equal(bad.ok, false); assert.equal(bad.outcome, 'refused-path');
});

await provesAsync({ ...C, id: 'v68813.s5.code.a_cloud_voice_is_not_told_this_is_the_last_read', sourceRef: 'turn/deepTools.ts (locai_code: onward false without turnTools adds CODE_LAST_NOTE)' }, async () => {
  reset(); voice(); turnOn(); setPaidMaySee('locaiCode', true);
  assert.ok(!(await rt(['locai_code'])).output.includes(CODE_LAST_NOTE));
});

await provesAsync({ ...C, id: 'v68813.s5.code.zero_egress_asks_no_cloud_and_this_mac_still_reads', sourceRef: 'paidSight.ts setZeroEgress; brains/deepSeat.ts askQwen' }, async () => {
  reset(); voice(); turnOn(); setPaidMaySee('locaiCode', true); choosePaid(); setZeroEgress(true);
  assert.equal(locaiCodeOffered('paid'), false); assert.equal(locaiCodeOffered('local'), true);
  assert.deepEqual(realtimeConsentTools({ vision: true }), []); assert.ok(!rtNames().includes('locai_code'));
  script = n => [{ call: SEARCH }, { call: RANGE }, { text: 'It is 25.' }][n]!;
  const r = await converse('local');
  assert.deepEqual(gens.map(g => g.to), ['local', 'local', 'local']); assert.equal(repoAsked.length, 2); assert.equal(r.out, 'It is 25.');
  assert.ok(otherAsked.every(a => !a.url.includes('/pcc/')), 'the private cloud was not asked');
});

await provesAsync({ ...C, id: 'v68813.s5.code.switched_off_she_says_locais_own_line_about_turning_it_on', sourceRef: 'turn/deepTools.ts CODE_OFF_SAID' }, async () => {
  reset(); script = n => (n ? {} : { call: SEARCH });
  const r = await converse('pcc');
  assert.equal(r.out, CODE_OFF_SAID); assert.equal(repoAsked.length, 0); assert.equal(r.route.deepTool.outcome, 'refused-off');
});

/* ───────── (g) the size of the longest list ───────── */
proves({ ...C, id: 'v68813.s5.code.the_longest_lists_with_it_fit_the_private_clouds_and_the_local_workers_bounds', sourceRef: 'scripts/locai-pcc-service.mjs MAX_TOOLS, MAX_TOOLS_CHARS; scripts/locai-qwen-worker.py TOOLS_MAX' }, () => {
  const py = readFileSync('scripts/locai-qwen-worker.py', 'utf8'), workerMax = Number(/^TOOLS_MAX = (\d+)/m.exec(py)![1]), workerChars = Number(/^TOOLS_MAX_CHARS = (\d+)/m.exec(py)![1]);
  const twenty = Array.from({ length: 20 }, (_, i) => ({ name: `A made-up scene with a long name to fill the list out, number ${i} of twenty`, approval: 'ask' as const }));
  // v6.9.1 s1 (rule 19): one list for every brain; its longest forms, with his screen readable and not.
  for (const screen of [true, false]) {
    const tools = spineTools({ shortcuts: twenty, screen, vision: true, document: true, code: true, webErrands: true, desktop: ['finder', 'browser_tab', 'clipboard'], extra: governorAdviceTools(true) as never });
    assert.ok(offersOperation(tools, 'locai_code'));
    assert.ok(tools.length <= MAX_TOOLS && tools.length <= workerMax, `screen ${screen}: ${tools.length} tools`);
    assert.ok(JSON.stringify(tools).length <= MAX_TOOLS_CHARS && JSON.stringify(tools).length <= workerChars, `screen ${screen}: ${JSON.stringify(tools).length} of ${MAX_TOOLS_CHARS}`);
  }
});

/* ───────── (h) LocAI does not also read it by his words ───────── */
/* v6.8.8.13 Gate Z.0.2 (Ty, 12-25): the older read, started by a match of his words and asked for on a card, is gone. */
await provesAsync({ ...C, id: 'v68813.z0.source.his_words_raise_no_source_card_and_read_nothing_with_or_without_the_tool', sourceRef: 'qwenConductor.ts respond (no LocAI Source branch)' }, async () => {
  reset(); saveDeepBrain('qwen');
  const turn = async (tools: unknown[] | null, hostData?: unknown) => {
    await releaseKeptLocalWorker();
    const c = createQwenConductor({ getEvidenceContext: () => ({}) as never, fetchImpl: launcher }); await c.prepare!(new AbortController().signal);
    try { await c.respond('LocAI source: where is the approval card implementation in src/money.ts?', { turnIndex: 1, currentTurnId: 'h', history: [], signal: new AbortController().signal, ...(tools ? { turnTools: { tools, rule: spineRule(), onCall: () => {} } } : {}), ...(hostData ? { hostData } : {}) } as unknown as TaiResponderContext); }
    finally { await c.close!(); await releaseKeptLocalWorker(); }
  };
  for (const [what, tools, data] of [['her tool offered', [...CODE_ONLY_TOOLS]], ['another tool', spineTools().filter(t => t.function.name === 'memory')], ['no tools', null],
    ['what her tool gave is in the turn', null, { text: 'x', items: [{ id: 'locai-code', kind: 'locai-source', revision: 'live', chars: 1, extent: 'partial' }] }]] as const) {
    const before = gens.length, w = await watched(() => turn(tools as unknown[] | null, data));
    assert.deepEqual(w.cards, [], what); assert.equal(w.searched, 0, what); assert.equal(repoAsked.length, 0, what); assert.equal(gens.length, before + 1, `${what}: answered`);
    assert.doesNotMatch(JSON.stringify(gens.at(-1)!.body.messages), /APPLICATION-RETRIEVED EVIDENCE|older card|source inspection was declined|Nothing was retrieved/, what);
  }
});

/* ───────── (i) its row ───────── */
proves({ ...C, id: 'v68813.s5.code.its_row_is_under_mac_and_files_with_its_switch_and_cloud_may_see', sourceRef: 'TaiCapabilitiesView abilityPlaceOf; paidSight.ts PAID_SIGHT_OF_CAPABILITY' }, () => {
  const cap = DECLARED_CAPABILITIES.find(c => c.id === LOCAI_CODE_CAPABILITY)!;
  assert.equal(cap.title, "Read LocAI's source code"); assert.equal(cap.switchFrom, 'capability'); assert.equal(abilityPlaceOf(cap), 'files'); assert.equal(PAID_SIGHT_OF_CAPABILITY[cap.id], 'locaiCode');
});

/* ───────── (j) after the review: the window's conductor seats, what a brain may still do between reads, and what outlives the turn ───────── */
const SOURCE_Q = "Where in LocAI's own code is the budget decided?";
const NOTE_ONLY = 'LocAI runs only files with action locai_code from here on this turn';   // v6.9.1 s1 (rule 19): named as she calls it
/** Every approval card raised while `run` goes, each answered yes; a read of LocAI's source by his words would go through this made-up search. */
async function watched(run: () => Promise<unknown>) {
  const cards: Array<{ name: string; label: string }> = [], seen = new Set<string>(); let searched = 0;
  setRepoTransport({ async status() { throw Error('unused'); }, async search(query: string) { searched++; return { snapshot: 'x', indexedAt: 1, query, files: 1, lines: 1, hits: [{ path: 'src/money.ts', hash: 'h', startLine: 2, endLine: 3, reason: 'x', text: 'return 25; // older card' }], readOnly: true }; }, async list() { return { snapshot: 'x', paths: [], readOnly: true }; }, async read() { throw Error('unused'); } } as never);
  const stop = subscribeApprovals(() => { for (const p of getPendingApprovals()) { if (seen.has(p.id)) continue; seen.add(p.id); cards.push({ name: p.name, label: p.providerLabel }); queueMicrotask(() => settleApproval(p.id, { approved: true, args: p.args })); } });
  try { await run(); } finally { stop(); setRepoTransport(null); }
  return { cards, searched };
}

await provesAsync({ ...C, id: 'v68813.s5.code.on_the_conductor_seats_no_older_source_card_follows_her_own_reads', sourceRef: 'qwenConductor.ts (LOCAI_CODE_ITEM); turn/deepTools.ts (locai_code last ask and retry)' }, async () => {
  const four = (n: number): Step => (n < 4 ? { call: { action: 'read_range', path: 'src/short.ts', from: n * 10 + 1, to: n * 10 + 5 } } : { text: 'That is what I read.' });
  const same = (n: number): Step => (n < 2 ? { call: SEARCH } : { text: 'It is 25.' });
  const failed = (n: number): Step => (n ? { text: 'I could not.' } : { call: SEARCH });
  for (const who of ['pcc', 'local'] as const) for (const [what, steps] of [['four reads', four], ['the same read twice', same], ['a failed read', failed]] as const) {
    reset(); turnOn(); script = steps; repoDown = what === 'a failed read';
    const w = await watched(() => converse(who, { say: SOURCE_Q, conductor: true }));
    assert.deepEqual(w.cards, [], `${who}, ${what}`); assert.equal(w.searched, 0, `${who}, ${what}`);
    assert.doesNotMatch(JSON.stringify(gens.map(g => g.body.messages)), /source inspection was declined|older card|Nothing was retrieved/, `${who}, ${what}`);
  }
});

const paidRequests = () => otherAsked.filter(a => /\/(gemini|anthropic|openai)\//.test(a.url));
const choosePaidConductor = () => { choosePaid(); localStorage.setItem('locai:gemini:key-tier:v1', 'paid'); };
const paidConductor = () => createQwenConductor({ getEvidenceContext: () => ({}) as never, transport: 'paid', brain: PCC_DEEP_MANIFEST, fetchImpl: launcher });
const askSource = async (c: ReturnType<typeof paidConductor>, routes: Body[]) => {
  await c.prepare!(new AbortController().signal);
  try { await c.respond(SOURCE_Q, { turnIndex: 1, currentTurnId: 'src', sessionId: 's-src', history: [], signal: new AbortController().signal, onRoute: (x: Body) => routes.push(x) } as unknown as TaiResponderContext); }
  finally { await c.close?.(); await releaseKeptLocalWorker(); }
};

/** Claude's stream, made up, in place of the launcher's way to it; every other address is the launcher's as before. */
async function claudeAnswers(run: (sent: string[]) => Promise<void>) {
  const sent: string[] = [], before = globalThis.fetch;
  const ev = (type: string, d: object) => `event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (!String(input).includes('/anthropic/v1/messages')) return before(input, init);
    sent.push(String(init?.body ?? ''));
    return new Response(ev('message_start', { message: { id: 'm1', type: 'message', role: 'assistant', model: 'x', content: [], usage: { input_tokens: 5, output_tokens: 1 } } })
      + ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }) + ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'Claude answers this.' } })
      + ev('content_block_stop', { index: 0 }) + ev('message_delta', { delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 4 } }) + ev('message_stop', {}), { headers: { 'Content-Type': 'text/event-stream' } });
  }) as typeof fetch;
  try { await run(sent); } finally { globalThis.fetch = before; }
}

await provesAsync({ ...C, id: 'v68813.s5.code.a_paid_brain_without_the_source_switch_answers_with_no_card_and_none_of_the_source', sourceRef: 'qwenConductor.ts respond (no LocAI Source branch); a paid brain is never sent the source by his words' }, async () => {
  for (const ability of [true, false]) for (const say of [SOURCE_Q, 'Why does LocAI keep asking for my microphone?']) {
    reset(); if (ability) turnOn(); setPaidBrainAllowed(true);
    const claude = paidModelOf('claude-sonnet-5-6')!; setPaidChoice({ model: claude.id, level: claude.defaultLevel, maxOutput: 2048 });
    const what = `ability ${ability}: ${say}`, routes: Body[] = [];
    let said = '';
    await claudeAnswers(async sent => {
      const w = await watched(async () => { const c = paidConductor(); await c.prepare!(new AbortController().signal);
        try { said = await c.respond(say, { turnIndex: 1, currentTurnId: 'src', sessionId: 's-src', history: [], signal: new AbortController().signal, onRoute: (x: Body) => routes.push(x) } as unknown as TaiResponderContext); }
        finally { await c.close?.(); await releaseKeptLocalWorker(); } });
      assert.deepEqual(w.cards, [], what); assert.equal(w.searched, 0, what); assert.equal(repoAsked.length, 0, what);
      assert.equal(sent.length, 1, what); assert.doesNotMatch(sent[0]!, /older card|src\/money|return 25/, what);
    });
    assert.equal(said, 'Claude answers this.', what); assert.deepEqual(routes.flatMap(r => r.paidSources ?? []), [], what);
  }
});

await provesAsync({ ...C, id: 'v68813.z0.source.a_source_question_is_an_ordinary_turn_on_this_mac_the_private_cloud_and_a_paid_brain_with_both_switches_on', sourceRef: 'qwenConductor.ts respond (no LocAI Source branch)' }, async () => {
  for (const who of ['local', 'pcc', 'paid'] as const) {
    reset(); turnOn(); saveDeepBrain('qwen'); setPaidMaySee('locaiCode', true); setPaidBrainAllowed(true);
    const claude = paidModelOf('claude-sonnet-5-6')!; setPaidChoice({ model: claude.id, level: claude.defaultLevel, maxOutput: 2048 });
    script = () => ({ text: 'An ordinary answer.' });
    const routes: Body[] = []; let said = '', sentText = '';
    await claudeAnswers(async sent => {
      const w = await watched(async () => {
        const c = who === 'paid' ? paidConductor() : createQwenConductor({ getEvidenceContext: () => ({}) as never, fetchImpl: launcher, pollMs: 1, ...(who === 'pcc' ? { transport: 'pcc' as const, brain: PCC_DEEP_MANIFEST } : {}) } as never);
        await c.prepare!(new AbortController().signal);
        try { said = await c.respond(SOURCE_Q, { turnIndex: 1, currentTurnId: 'src', sessionId: 's-src', history: [], signal: new AbortController().signal, onRoute: (x: Body) => routes.push(x) } as unknown as TaiResponderContext); }
        finally { await c.close?.(); await releaseKeptLocalWorker(); }
      });
      assert.deepEqual(w.cards, [], who); assert.equal(w.searched, 0, who); assert.equal(repoAsked.length, 0, who);
      sentText = who === 'paid' ? sent.join('') : JSON.stringify(gens.map(g => g.body.messages));
    });
    assert.equal(said, who === 'paid' ? 'Claude answers this.' : 'An ordinary answer.', who);
    if (who !== 'paid') assert.deepEqual(gens.map(g => g.to), [who]);
    assert.ok(sentText.includes('budget decided'), `${who}: the question went`); assert.doesNotMatch(sentText, /APPLICATION-RETRIEVED EVIDENCE|older card|src\/money|return 25/, who);
    assert.deepEqual(routes.flatMap(r => r.paidSources ?? []), [], who);
  }
});

await provesAsync({ ...C, id: 'v68813.s5.code.between_reads_a_cloud_brain_is_offered_locai_code_alone_and_a_dropped_call_is_on_the_record', sourceRef: 'turn/deepTools.ts (locai_code: tools, CODE_ONLY_NOTE, afterCalls)' }, async () => {
  for (const who of ['pcc', 'paid', 'local'] as const) {
    reset(); turnOn(); setPaidMaySee('locaiCode', true); choosePaid();
    script = n => (n ? { text: 'The cap is 25.', tool: 'reminders_timers', call: { action: 'set_timer', amount: 5, unit: 'minutes' } } : { call: SEARCH });
    const r = await converse(who);
    const then = (who === 'paid' ? ((gens[1]!.body.functionDeclarations ?? []) as unknown[]).map(f => ({ function: f })) : gens[1]!.body.tools) as Array<{ function: { name: string } }>;
    if (who === 'local') { assert.ok(names(then).includes('mac_hands') && offersOperation(then, 'locai_code'), 'the Mac keeps its list'); assert.ok(lastText(gens[1]!.body).includes(NOTE_ONLY)); }
    else { assert.deepEqual(names(then), ['files'], `${who}: ${names(then)}`); assert.deepEqual([...offeredActions(then, 'files')], ['locai_code'], who); }
    assert.ok(r.routes.some(x => x.afterToolCalls?.includes('set_timer')), `${who}: ${JSON.stringify(r.route)}`);
    assert.equal(gens.length, 2, who); assert.ok(r.out.endsWith('The cap is 25.'), `${who}: ${r.out}`);
  }
});

await provesAsync({ ...C, id: 'v68813.s5.code.a_lead_in_before_a_later_read_does_not_stand_in_for_an_answer', sourceRef: 'turn/deepTools.ts (locai_code: answered, tailChars)' }, async () => {
  for (const who of ['pcc', 'paid', 'local'] as const) {
    reset(); turnOn(); setPaidMaySee('locaiCode', true); choosePaid();
    script = n => [{ call: SEARCH }, { text: 'Let me read those lines.', call: RANGE }][n] ?? {};
    const r = await converse(who);
    const want = `Let me read those lines. ${CODE_NO_MORE_SAID}`;
    assert.ok(r.out.endsWith(want), `${who}: ${r.out}`); assert.ok(r.said.endsWith(want), `${who} streamed: ${r.said}`);
    assert.equal(r.route.host?.kind, 'status', who); assert.equal(r.route.host?.tailChars, CODE_NO_MORE_SAID.length + 1, who); assert.ok(!r.route.host?.whole, who);
  }
});

await provesAsync({ ...C, id: 'v68813.s5.code.what_she_said_between_reads_is_not_said_again_and_the_next_ask_is_told_it', sourceRef: 'turn/deepTools.ts (locai_code: told, once, saidThisTurn)' }, async () => {
  const line = 'It is in src/money.ts at line 2.';
  for (const who of ['pcc', 'paid', 'local'] as const) {
    reset(); turnOn(); setPaidMaySee('locaiCode', true); choosePaid();
    script = n => [{ call: SEARCH }, { text: line, call: RANGE }, { text: `${line} The cap is 25.` }][n] ?? { text: 'UNEXPECTED' };
    const r = await converse(who);
    for (const [what, got] of [['returned', r.out], ['streamed', r.said]] as const) { assert.equal(got.split(line).length - 1, 1, `${who} ${what}: ${got}`); assert.ok(got.endsWith(`${line} The cap is 25.`), `${who} ${what}: ${got}`); }
    if (who === 'local') assert.ok(JSON.stringify(gens[2]!.body).includes(line), 'the third ask is told what she already said');
  }
});

await provesAsync({ ...C, id: 'v68813.s5.code.when_nothing_was_looked_at_locais_line_does_not_say_it_looked', sourceRef: 'turn/deepTools.ts (CODE_COULD_NOT_SAID)' }, async () => {
  const COULD_NOT = "I couldn't read that in my own code.", NOT_FOUND = "I looked in my own code and couldn't find that.";
  const rows: Array<[string, Record<string, unknown>, string, boolean]> = [['failed', SEARCH, COULD_NOT, true], ['refused-path', { action: 'read_range', path: '.env' }, COULD_NOT, false],
    ['not-understood', {}, COULD_NOT, false], ['not-found', { action: 'read_range', path: 'src/none.ts' }, NOT_FOUND, false], ['empty', { action: 'search', query: 'quixoticnothing' }, NOT_FOUND, false]];
  for (const [outcome, call, line, down] of rows) {
    reset(); turnOn(); repoDown = down; script = n => (n ? {} : { call });
    const r = await converse('pcc');
    assert.equal(r.route.deepTool.outcome, outcome); assert.equal(r.out, line, outcome); assert.equal(r.said, line, outcome); assert.equal(r.route.host?.kind, 'status', outcome);
  }
});

/** The read loop itself over a seat scripted in pieces: the first search is made already, `steps` are the asks after it. */
type Piece = { chunks?: string[]; call?: Record<string, unknown>; fail?: boolean };
async function drive(steps: Piece[], lane: 'local' | 'pcc' | 'paid' = 'pcc') {
  let n = 0, said = ''; const routes: Body[] = [], asks: TaiResponderContext[] = [];
  const seat = { respond: async (_t: string, c: TaiResponderContext) => { asks.push(c); const s = steps[n++] ?? {}; let o = ''; for (const x of s.chunks ?? []) { o += x; c.onText?.(x); }
    if (s.fail) throw new Error('made-up loss'); if (s.call) c.turnTools?.onCall({ id: `p${n}`, name: 'locai_code', arguments: JSON.stringify(s.call) }); return o; } } as unknown as TaiResponder;
  const out = await runDeepTool({ text: 'q', words: '', lane, calls: [{ id: 'c', name: 'locai_code', arguments: JSON.stringify(SEARCH) }], seat, ...(lane === 'local' ? { keepTools: true } : {}),
    context: { turnIndex: 1, currentTurnId: 't', sessionId: 's', history: [], signal: new AbortController().signal, turnTools: { tools: [...CODE_ONLY_TOOLS], rule: '', onCall: () => {} }, onText: (t: string) => { said += t; }, onRoute: (r: Body) => routes.push(r) } as unknown as TaiResponderContext,
    deps: { locaiCode: (async (a: Body) => ({ action: a.action, outcome: 'read', files: ['src/money.ts'], text: '[data] return 25' })) as never } });
  return { out, said, asks, host: routes.map(r => r.host).filter(Boolean).at(-1) as Body | undefined };
}
const ANSWER = 'The cap is 25, set in src/money.ts at line 3.';

await provesAsync({ ...C, id: 'v68813.s5.code.the_same_call_again_after_words_and_an_empty_extra_ask_ends_with_locais_line', sourceRef: 'turn/deepTools.ts (locai_code: the extra ask, CODE_NO_MORE_SAID)' }, async () => {
  for (const lane of ['pcc', 'local', 'paid'] as const) for (const first of [ANSWER, 'Let me read those lines.']) for (const [what, second] of [['says nothing', {}], ['is lost', { fail: true }], ['is only the call again', { call: SEARCH }]] as const) {
    const r = await drive([{ chunks: [first], call: SEARCH }, second], lane), at = `${lane}, “${first}”, the extra ask ${what}`;
    assert.equal(r.asks.length, 2, `${at}: asked once more`);
    assert.equal(r.out, `${first} ${CODE_NO_MORE_SAID}`, at); assert.equal(r.said, r.out, at);
    assert.equal(r.host?.tailChars, CODE_NO_MORE_SAID.length + 1, at); assert.ok(!r.host?.whole, at);
    assert.ok(String(r.asks[1]!.hostRead).includes(`You already said to him: "${first}" Do not say it again`), `${at}: ${r.asks[1]!.hostRead}`);
  }
  /* and on the real seats */
  for (const who of ['pcc', 'paid', 'local'] as const) {
    reset(); turnOn(); setPaidMaySee('locaiCode', true); choosePaid();
    script = n => [{ call: SEARCH }, { text: 'Let me read those lines.', call: SEARCH }][n] ?? {};
    const r = await converse(who), want = `Let me read those lines. ${CODE_NO_MORE_SAID}`;
    assert.equal(gens.length, 3, who); assert.ok(r.out.endsWith(want), `${who}: ${r.out}`); assert.ok(r.said.endsWith(want), `${who} streamed: ${r.said}`);
  }
});

await provesAsync({ ...C, id: 'v68813.s5.code.an_answer_that_broke_off_stays_hers_and_only_locais_line_is_marked', sourceRef: 'turn/deepTools.ts (locai_code: ask, lost)' }, async () => {
  const pieces = ['The cap is decided in src/money.ts at line 3. ', 'The errand cap is separ'], half = pieces.join('');
  const r = await drive([{ chunks: pieces, fail: true }]);
  assert.equal(r.said, `${half} ${CODE_NO_MORE_SAID}`); assert.equal(r.out, `${half} ${CODE_NO_MORE_SAID}`);
  assert.equal(r.host?.tailChars, CODE_NO_MORE_SAID.length + 1); assert.ok(!r.host?.whole, 'her words are not marked as LocAI\'s');
});

await provesAsync({ ...C, id: 'v68813.s5.code.a_list_number_or_a_second_yes_is_not_taken_for_a_sentence_already_said', sourceRef: 'turn/deepTools.ts (locai_code: repeated, three words at least)' }, async () => {
  for (const [first, second] of [
    ['Two places hold it:\n\n1. The turn cap in money.ts.\n2. The day cap in host.ts.\n', 'In the order they run:\n\n1. The turn cap stops one answer.\n2. The day cap stops the day.\n3. Neither one asks you first.'],
    ['Is it in money? Yes. ', 'Is it per day? Yes.'],
  ] as const) {
    const r = await drive([{ chunks: [first], call: RANGE }, { chunks: [second] }]);
    assert.ok(r.said.endsWith(second), `streamed: ${r.said}`); assert.ok(r.out.endsWith(second), `returned: ${r.out}`);
  }
});

/* ───────── (j) finding 1: a sentence about finding a file, while her tool is offered ───────── */
/** `run` with his file folders chosen (or not) on a made-up Mac: the approval cards raised, and how many searches were made. */
async function withFolders(armed: boolean, run: () => Promise<unknown>) {
  const before = globalThis.fetch; let searches = 0;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/tai/native/consent')) return Response.json({ capabilities: armed ? [{ id: 'spotlight', armed: true, scopes: ['/made-up/folder'] }] : [], log: [] });
    if (url.includes('/tai/native/invoke')) { searches++; return new Response(`${JSON.stringify({ t: 'result', result: { results: [{ path: '/made-up/folder/budget.xlsx', name: 'budget.xlsx' }], complete: true }, receipt: { ms: 1 } })}\n`); }
    return before(input, init);
  }) as typeof fetch;
  try { const w = await watched(run); return { cards: w.cards.filter(c => c.name === SPOTLIGHT_TOOL_ID).length, searches }; }
  finally { globalThis.fetch = before; }
}
const FILE_EVIDENCE = /File search is off|Nothing was searched|Spotlight on this Mac|budget\.xlsx/;
const reads = (n: number): Step => [{ call: SEARCH }, { call: RANGE }, { text: 'It is 25.' }][n] ?? { text: 'UNEXPECTED' };

await provesAsync({ ...C, id: 'v68813.s5.code.a_file_sentence_about_her_own_code_searches_none_of_his_files', sourceRef: 'qwenConductor.ts (offersLocaiCode && HER_CODE)' }, async () => {
  const say = 'Find the file where madeUpBudget is defined in your code.';
  for (const who of ['pcc', 'local'] as const) for (const armed of [true, false]) {
    reset(); turnOn(); script = reads;
    const what = `${who}, folders ${armed ? 'chosen' : 'not chosen'}`;
    let r!: Ran;
    const files = await withFolders(armed, async () => { r = await converse(who, { say, conductor: true }); });
    assert.deepEqual(files, { cards: 0, searches: 0 }, what);
    assert.deepEqual(gens.map(g => g.to), [who, who, who], `${what}: the brain asked answers it: ${r.out}`); assert.equal(repoAsked.length, 2, what); assert.ok(r.out.endsWith('It is 25.'), `${what}: ${r.out}`);
    for (const g of gens) assert.doesNotMatch(JSON.stringify(g.body.messages), FILE_EVIDENCE, what);
  }
  /* the paid brain, with both switches on, is the one that answers: it is asked, with her tool, and nothing is withheld from it */
  for (const armed of [true, false]) {
    reset(); turnOn(); setPaidMaySee('locaiCode', true); setPaidBrainAllowed(true);
    const claude = paidModelOf('claude-sonnet-5-6')!; setPaidChoice({ model: claude.id, level: claude.defaultLevel, maxOutput: 2048 });
    const what = `paid, folders ${armed ? 'chosen' : 'not chosen'}`;
    await claudeAnswers(async sent => {
      let r!: Ran;
      const files = await withFolders(armed, async () => { r = await converse('paid', { say, conductor: true }); });
      assert.deepEqual(files, { cards: 0, searches: 0 }, what); assert.equal(gens.length, 0, `${what}: no other brain was asked`);
      assert.equal(sent.length, 1, what); assert.ok((JSON.parse(sent[0]!) as Body).tools.some((t: Body) => t.name === 'files' && t.input_schema.properties.action.enum.includes('locai_code')), what); assert.doesNotMatch(sent[0]!, FILE_EVIDENCE, what);
      assert.ok(r.out.endsWith('Claude answers this.'), `${what}: ${r.out}`); assert.equal(r.route.paidError, undefined, what);
    });
  }
});

await provesAsync({ ...C, id: 'v68813.s5.code.an_ordinary_file_search_is_as_before_with_her_tool_offered', sourceRef: 'qwenConductor.ts (fileSearchRequest)' }, async () => {
  for (const who of ['pcc', 'local'] as const) for (const armed of [true, false]) {
    reset(); turnOn(); script = () => ({ text: 'Done.' });
    const what = `${who}, folders ${armed ? 'chosen' : 'not chosen'}`;
    const files = await withFolders(armed, () => converse(who, { say: 'Find the file called budget.xlsx', conductor: true }));
    assert.deepEqual(files, { cards: armed ? 1 : 0, searches: armed ? 1 : 0 }, what);
    assert.ok(offersOperation(gens[0]!.body.tools, 'locai_code'), `${what}: her tool was offered`);
    assert.match(lastText(gens[0]!.body), armed ? /budget\.xlsx[\s\S]*budget\.xlsx/ : /File search is off/, what); assert.equal(repoAsked.length, 0, what);
  }
});

await provesAsync({ ...C, id: 'v68813.s5.code.after_her_first_read_a_file_finding_sentence_searches_no_more', sourceRef: 'qwenConductor.ts (readHerCode: fileSearchRequest)' }, async () => {
  const say = 'Find the file where madeUpBudget is defined.';   // does not say whose code
  for (const who of ['pcc', 'local'] as const) for (const armed of [true, false]) {
    reset(); turnOn(); script = reads;
    const what = `${who}, folders ${armed ? 'chosen' : 'not chosen'}`;
    const files = await withFolders(armed, () => converse(who, { say, conductor: true }));
    assert.equal(gens.length, 3, what); assert.equal(repoAsked.length, 2, what);
    assert.deepEqual(files, { cards: armed ? 1 : 0, searches: armed ? 1 : 0 }, what);
    assert.doesNotMatch(lastText(gens[2]!.body), /File search is off|Nothing was searched|Spotlight on this Mac/, what);
  }
});

await provesAsync({ ...C, id: 'v68813.s5.code.her_own_code_is_told_by_whose_code_the_sentence_names', sourceRef: 'qwenConductor.ts HER_CODE' }, async () => {
  const hers = ['Find the file where madeUpBudget is set in your codebase.', 'Where is the file in your repo that sets madeUpBudget?', 'Search your own wake word code for the file that matches it.',
    "Show me which of LocAI's source files sets madeUpBudget.", 'Find the file where LocAI decides the budget.', 'Find the file in LocAI that decides the budget.'];
  const his = ['Find the document called Source Notes with your file search.', 'Find the file called Budget in LocAI.', 'Find the song I exported in LocAI yesterday.', 'Find my tax code document.'];
  for (const [mine, say] of [...hers.map(x => [false, x] as const), ...his.map(x => [true, x] as const)]) {
    reset(); turnOn(); script = () => ({ text: 'Done.' });
    assert.ok(fileSearchRequest(say), `${say}: reads as a file search by itself`);
    const files = await withFolders(true, () => converse('local', { say, conductor: true }));
    assert.deepEqual(files, { cards: mine ? 1 : 0, searches: mine ? 1 : 0 }, say);
  }
});

proves({ ...C, id: 'v68813.s5.code.an_answer_from_her_read_keeps_its_mark_into_the_next_conversation', sourceRef: 'memory/thread.ts carryThread marks; sourcePolicy.ts cloudSafeHistory' }, () => {
  const now = 1_800_000_000_000, said = 'The made-up cap is twenty-five quibbles.';
  const turn = (id: string, extra: Record<string, unknown>) => (id.startsWith('u') ? { id, role: 'user', source: 'typed', recognizedOn: 'none', status: 'final', revisions: 0, startedAt: now - 7e5, updatedAt: now - 7e5, ...extra }
    : { id, role: 'assistant', responseId: `r-${id}`, source: 'typed', heardText: '', heardMs: 0, delivery: 'heard', startedAt: now - 6e5, updatedAt: now - 6e5, ...extra }) as unknown as TaiTurnV1;
  const prior = [turn('u1', { text: 'How does the made-up file work?' }), turn('a1', { generatedText: said, heardText: said, paidSources: ['locaiCode'] })];
  const carried = carryThread({ sessionId: 's0', mode: 'qwen-apple', endedAt: now - 6e5, turns: prior, restrictionsKnown: true } as never, 'They found the cap: twenty-five quibbles.', now)!.turns;
  assert.deepEqual(carried.map(t => t.id), ['carried-summary:s0', 'carried:u1', 'carried:a1']);
  const sent = (may: Record<string, boolean>) => JSON.stringify(cloudSafeHistory(carried, may, { paid: true }).history);
  assert.match(sent({ memory: true, locaiCode: true }), /twenty-five quibbles/, 'the control: with both on it goes');
  assert.doesNotMatch(sent({ memory: true }), /quibbles/, 'neither her answer nor the summary of it');
  assert.ok(cloudSafeHistory(carried, { memory: true }, { paid: true }).history.some(t => t.id === 'carried:u1'), 'his own words still go');
});

const spoken = (id: string, extra: Record<string, unknown>) => (id.startsWith('u') ? { id, role: 'user', source: 'typed', recognizedOn: 'none', status: 'final', revisions: 0, startedAt: 1, updatedAt: 1, ...extra }
  : { id, role: 'assistant', responseId: `r-${id}`, source: 'typed', heardText: extra.generatedText, heardMs: 0, delivery: 'heard', startedAt: 1, updatedAt: 1, ...extra }) as unknown as TaiTurnV1;
/** Her reply as the conversation keeps it: by her tool (the route names it) or by the older card (only the turn's mark). */
const byTool = (id: string, text: string, outcome = 'read', deepBrain = 'pcc') => { const route = { answeredBy: 'qwen', deepBrain, deepTool: { called: ['locai_code'], ran: 'locai_code', outcome, count: outcome === 'read' ? 1 : 0 } };
  const paid = paidSourcesOfRoute(route as never); return spoken(id, { generatedText: text, route, ...(paid.length ? { paidSources: paid } : {}) }); };
const byCard = (id: string, text: string, deepBrain = 'pcc') => spoken(id, { generatedText: text, route: { answeredBy: 'qwen', deepBrain, paidSources: ['locaiCode'] }, paidSources: ['locaiCode'] });

/* What she answered straight from the source is never kept word for word; the memory switch governs the rest, as for any conversation. */
const CODE = 'The made-up quibbleMatch is in src/wake.ts at line 12.', CARD_CODE = 'The older card showed wobbleCap in src/caps.ts at line 40.';
const CODE_WORDS = /quibbleMatch|wobbleCap|src\/|line (12|40)/;
const SONG = [spoken('u1', { text: 'The chorus of Glass Harbor should be slower than the verse.' }), spoken('a1', { generatedText: 'A slower chorus gives Glass Harbor room.', route: { answeredBy: 'qwen', deepBrain: 'pcc' } })];
/** The noticer's model, made up: its summary is the conversation it was given, so anything that reaches it reaches the store. */
const echo = async (prompt: string) => ({ values: { summary: prompt.slice(prompt.indexOf('\n\n') + 2), title: 'Glass Harbor', labels: '' } });

await provesAsync({ ...C, id: 'v68813.s5.code.an_answer_straight_from_her_source_is_saved_as_locais_line_and_the_rest_is_saved_as_ever', sourceRef: 'memory/observer.ts CODE_ANSWER_KEPT; noticer.mjs saveEpisode' }, async () => {
  for (const lane of ['pcc', 'qwen', 'paid'] as const) {
    reset();
    const turns = [...SONG, spoken('u2', { text: 'Which file holds the matcher?' }), byTool('a2', CODE, 'read', lane), spoken('u3', { text: 'And the second one?' }), byCard('a3', CARD_CODE, lane), spoken('u4', { text: 'Fine, and after that?' }), byTool('a4', 'A made-up refusal.', 'refused-off', lane)];
    const session = endedSession({ sessionId: 's1', mode: 'qwen-apple', startedAt: 1_800_000_000_000, turns } as never);
    assert.deepEqual(session.turns.map(t => [t.id, t.text === CODE_ANSWER_KEPT, !!t.restricted]), turns.map(t => [t.id, t.id === 'a2' || t.id === 'a3', false]), lane);
    assert.equal(session.turns.at(-1)!.text, 'A made-up refusal.', `${lane}: nothing was read, so her words are kept`);
    assert.doesNotMatch(JSON.stringify(session), CODE_WORDS, lane);
    const store = createMemoryStore({ dir: mkdtempSync(join(base, 'mem-')) }) as unknown as { search: (o: unknown) => unknown };
    assert.equal((await saveEpisode(session as never, { store, decide: echo } as never)).saved, true, lane);
    let kept: any;
    const search = async (o: unknown) => { const v: any = await store.search(o); const found = Array.isArray(v) ? { hits: v } : v; kept ??= found.hits[0]?.memory; return found; };
    for (const by of ['local', 'pcc'] as const) assert.equal((await recallPast({ query: 'Glass Harbor', scope: 'conversations' }, { said: 'Glass Harbor', lane: by, replay: false, search: search as never, maySee: () => true })).count, 1, `${lane}, recalled by ${by}`);
    assert.match(kept.text, /chorus of Glass Harbor should be slower/, lane); assert.ok(kept.text.includes(CODE_ANSWER_KEPT), lane); assert.doesNotMatch(JSON.stringify(kept), CODE_WORDS, lane);
    assert.equal(noteEligible(kept), true, lane);
    assert.match(noteSources([kept]).lately[0]?.text ?? '', /Glass Harbor/, `${lane}: on the handover note`);
  }
});

await provesAsync({ ...C, id: 'v68813.s5.code.a_rolling_summary_made_over_such_an_answer_is_not_saved', sourceRef: 'memory/observer.ts session.stopped (summaryToSave)' }, async () => {
  const run = async (sessionId: string, covers: string[]) => {
    let got: any;
    const obs = createMemoryObserver({ ended: async (x: unknown) => { got = x; return { queued: 1 } as never; }, active: (async () => ({})) as never, learn: async () => null, handover: async () => undefined } as never);
    noteRollingSummary({ ids: covers, summary: 'SUMMARY: Glass Harbor, and quibbleMatch in src/wake.ts.' });
    obs.observe({ type: 'session.stopped', epoch: 1, at: 2, reason: 'x' } as never, { sessionId, mode: 'qwen-apple', startedAt: 1, state: 'stopped', turns: [...SONG, spoken('u2', { text: 'Which file holds the matcher?' }), byTool('a2', CODE)] } as never);
    for (let i = 0; i < 200 && !got; i++) await new Promise(r => setTimeout(r, 1));
    assert.ok(got, 'the conversation ended'); return got;
  };
  const over = await run('tai-roll-code', ['u1', 'a1', 'u2', 'a2']);
  assert.equal(over.summary, undefined); assert.doesNotMatch(JSON.stringify(over), CODE_WORDS);
  const before = await run('tai-roll-song', ['u1', 'a1']);   // the control: one made before the read is used
  assert.match(before.summary, /^SUMMARY: Glass Harbor/); assert.match(before.summary, /After that: Ty: Which file holds the matcher\?/);
});

await provesAsync({ ...C, id: 'v68813.s5.code.an_echo_of_such_an_answer_is_still_known_as_her_own_words_and_one_with_no_words_is_not_saved', sourceRef: 'memory/observer.ts asKept (put in as the turns are sent)' }, async () => {
  const heard = 'I match the quibble in lower case in source utils wake and I allow one letter of difference before I start listening';
  const answer = 'I match the quibble in lower case in src/utils/wake.ts, and I allow one letter of difference before I start listening.';
  const session = (turns: TaiTurnV1[]) => endedSession({ sessionId: 's-echo', mode: 'qwen-apple', startedAt: 1, turns } as never);
  const back = (first: TaiTurnV1) => [spoken('u1', { text: 'How strict is your matching?' }), first, spoken('u2', { text: heard }),
    spoken('a2', { generatedText: 'Right, that is how I match it.', route: { answeredBy: 'qwen', deepBrain: 'pcc' } }), spoken('u3', { text: 'Thanks, that is all for today then.' }), spoken('a3', { generatedText: 'You are welcome.', route: { answeredBy: 'qwen' } })];
  const ended = session(back(byTool('a1', answer)));
  assert.deepEqual(ended.turns.map(t => t.id), ['u1', 'a1', 'u3', 'a3']); assert.equal(ended.turns[1]!.text, CODE_ANSWER_KEPT); assert.ok(!('fromCode' in ended.turns[1]!));
  assert.doesNotMatch(episodeTranscript(ended).text, /quibble/); assert.doesNotMatch(JSON.stringify(screenTurns(ended).turns), /quibble/);
  const control = session(back(spoken('a1', { generatedText: 'A made-up reply about something else entirely.', route: { answeredBy: 'qwen', deepBrain: 'pcc' } })));
  assert.match(JSON.stringify(screenTurns(control).turns), /quibble/, 'the control: words that echo nothing are noticed as his');
  /* no words of hers delivered: Stop before a word, and a turn where only LocAI's own line was said */
  const read = byTool('a1', answer) as unknown as Body;
  for (const [what, reply] of [['stopped before a word', { ...read, heardText: '', delivery: 'cancelled' }], ['only LocAI\u2019s line', { ...read, generatedText: CODE_READ_SAID, heardText: CODE_READ_SAID, route: { ...read.route, host: { kind: 'status', whole: true } } }]] as const) {
    const none = session([spoken('u1', { text: 'How strict is your matching, in your own code, exactly?' }), reply as unknown as TaiTurnV1]);
    assert.deepEqual(none.turns.map(t => t.id), ['u1'], what); assert.equal(episodeTranscript(none).hasReply, false, what);
    assert.doesNotMatch(JSON.stringify(none), /Answered him/, what);
  }
});

/* ───────── in one long conversation: Apple's summary of the older turns keeps the mark ───────── */
await provesAsync({ ...C, evidence: 'provider-request-shape', id: 'v68813.s5.code.apples_summary_over_an_answer_from_her_source_is_not_sent_to_a_paid_brain_without_the_switch', sourceRef: 'brains/hybridBrain.ts assisted (assist-summary sourceMarks)' }, async () => {
  reset(); saveDeepBrain('pcc');
  const HEAD = 'a summary prepared by Apple Intelligence';
  const long = (i: number) => `[T${i}] ${'made-up words '.repeat(128)}`;
  const history = Array.from({ length: 30 }, (_, i) => (i === 1 ? byTool('a1', `${CODE} ${long(i)}`) : i % 2 ? spoken(`a${i}`, { generatedText: long(i), route: {} }) : spoken(`u${i}`, { text: long(i) })));
  const sent: Array<{ to: string; body: string }> = [];
  const answer = (to: string, requestId: string, who: unknown, body: string) => { sent.push({ to, body }); return frames(requestId, who, { text: 'Fine.' }); };
  const fetchFor = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/status')) return Response.json({ state: 'ready', configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity: IDENTITY }, pccCheck: { available: true } });
    if (url.endsWith('/generate')) { const to = url.includes('/pcc/') ? 'pcc' : 'local'; return answer(to, JSON.parse(String(init!.body)).requestId, to === 'pcc' ? PCC_IDENTITY : IDENTITY, String(init!.body)); }
    return Response.json({ ok: true, remembered: true });
  }) as typeof fetch;
  const qwen = createQwenResponder({ fetchImpl: fetchFor, pollMs: 1 }), pcc = createQwenResponder({ fetchImpl: fetchFor, transport: 'pcc', pollMs: 1 });
  const paid = createQwenResponder({ fetchImpl: fetchFor, transport: 'paid', pollMs: 1, paid: { readiness: paidReadiness, generate: (async (b: { requestId: string }) => answer('paid', b.requestId, paidIdentity(gemini()), JSON.stringify(b))) as never } });
  const seat = createDeepSeat({ pcc, qwen, paid, paidState: () => ({ chosen: true, ready: paidReadiness().ready, name: 'Made-up paid', withheld: null }), preference: () => 'automatic', limit: async () => null, cloudAllowed: () => true, offer: () => {}, idleStopMs: 3_600_000 } as never);
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], lastReplyRef: () => ({ id: 'r' }), discardReply: () => {}, respond: async () => assert.fail('Apple answers nothing here'),
    summarize: async () => ({ summary: 'TIA said the made-up quibbleMatch is in the wake file.', ms: 1 }) };
  const brain = createHybridBrain({ qwen: seat as never, apple: apple as never, route: async () => ({ decisionId: 'd', answer: 'qwen', tier: 'rules', reason: 'test' }), qwenHeadStart: () => false, decisionHoldMs: 0, lateDecisionCapMs: 0, commandFirst: (async () => null) as never, deepFirstReady: async () => true } as never) as unknown as TaiResponder & { prepare(s: AbortSignal): Promise<void>; close(): Promise<void> };
  let n = 0;
  const turn = async () => {
    n++; const routes: Body[] = [];
    await brain.respond('And what should I try next?', { turnIndex: n, history, currentTurnId: `now-${n}`, sessionId: 'sum', origin: 'typed', signal: new AbortController().signal, onRoute: (r: Body) => routes.push(r), onText: () => {}, onReceipt: () => {} } as unknown as TaiResponderContext);
    for (let i = 0; i < 4; i++) await new Promise<void>(r => setImmediate(r));
    return { ...sent.at(-1)!, routes };
  };
  try {
    await brain.prepare(new AbortController().signal);
    selectPaidCard(false); saveDeepBrain('qwen'); for (let i = 0; i < 4; i++) await turn();   // the summary catches up
    saveDeepBrain('pcc'); choosePaid(); setPaidMaySee('memory', true);   // what was said earlier goes; her source has its own switch
    const off = await turn();
    assert.equal(off.to, 'paid'); assert.doesNotMatch(off.body, /quibbleMatch/); assert.ok(!off.body.includes(HEAD), 'the summary stays behind');
    assert.ok(off.routes.some(r => r.paidSent?.withheld.includes('locaiCode') && r.paidSent.turnsLeftOut >= 1), 'and the record says so');
    setPaidMaySee('locaiCode', true);
    const on = await turn();
    assert.equal(on.to, 'paid'); assert.ok(on.body.includes(HEAD), 'the control: with the switch on it goes'); assert.match(on.body, /quibbleMatch/);
  } finally { await brain.close(); await releaseKeptLocalWorker(); }
});

/* ───────── (b, last) over this repository. It stays after the other window checks: indexing it hands every source file to the evidence harness's
   watchers (tests/support/evidence.ts), after which each match in each later check is looked for in all of them. ───────── */
await provesAsync({ ...C, id: 'v68813.s5.code.over_this_repository_where_paidbudget_is_defined_is_the_first_line_found', sourceRef: 'senses/locaiCode.ts codeSearchText; scripts/heal/repoIndex.mjs searchIndex' }, async () => {
  reset(); turnOn(); root = { id: 'self', label: 'LocAI', path: process.cwd(), self: true };
  assert.ok(paidBrainLine > 0);
  const want = new RegExp(`^src/utils/tai/brains/paidBrain\\.ts:${paidBrainLine}: .*paidBudget`);
  for (const query of ['paidBudget', 'where is paidBudget defined']) {
    const s = await readLocaiCode({ action: 'search', query }, { lane: 'local' });
    assert.equal(s.outcome, 'read'); assert.match(s.text.split('\n')[1]!, want, `${query}\n${s.text.split('\n').slice(1, 5).join('\n')}`);
  }
  const r = await readLocaiCode({ action: 'read_range', path: 'src/utils/tai/brains/paidBrain.ts', from: paidBrainLine, to: paidBrainLine + 2 }, { lane: 'local' });
  assert.match(r.text, new RegExp(`\\b${paidBrainLine}\\t.*paidBudget`));
});

/* ───────── (f) TIA Home: a process with no window (kept last: launcherBase is installed once and stays) ───────── */
await provesAsync({ ...C, id: 'v68813.s5.code.tia_homes_bundle_holds_the_executor', sourceRef: 'scripts/tai-home/bundle.mjs bundleHome; tai/home/homeMind.ts → senses/locaiCode.ts' }, async () => {
  const out = join(base, 'home-bundle');
  const run = spawnSync(process.execPath, ['--input-type=module', '-e', `import { bundleHome } from './scripts/tai-home/bundle.mjs'; const r = await bundleHome({ selfRoot: process.cwd(), outDir: ${JSON.stringify(out)} }); process.stdout.write(JSON.stringify(r.inputs)); process.exit(0);`], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  assert.equal(run.status, 0, run.stderr);
  const inputs = JSON.parse(run.stdout) as string[];
  assert.ok(inputs.includes('src/utils/tai/senses/locaiCode.ts')); assert.ok(inputs.includes('src/utils/tai/turn/deepTools.ts'));
});

await provesAsync({ ...C, id: 'v68813.s5.code.with_no_window_the_same_reads_go_to_the_launcher_on_loopback', sourceRef: 'launcherBase.ts installLauncherBase; senses/locaiCode.ts launcherUrl' }, async () => {
  reset(); turnOn();
  const server = createServer((req, res) => {
    const client = String(req.headers['x-locai-client'] ?? '') || null;
    const r = client === 'locai-app' ? serveRepo(new URL(req.url || '/', 'http://127.0.0.1'), req.method ?? '', client) : { code: 403, body: { error: 'no client' } };
    res.writeHead(r.code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(r.body));
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', () => done()));
  try {
    globalThis.fetch = realFetch;
    installLauncherBase(`http://127.0.0.1:${(server.address() as { port: number }).port}`);
    const s = await readLocaiCode(SEARCH, { lane: 'local' }), o = await readLocaiCode({ action: 'outline', path: 'src/money.ts' }, { lane: 'local' }), r = await readLocaiCode(RANGE, { lane: 'local' });
    assert.deepEqual([s.outcome, o.outcome, r.outcome], ['read', 'read', 'read']); assert.match(r.text, /return 25/);
    assert.deepEqual(repoPaths(), ['/repo/index-search', '/repo/index-summary', '/repo/read']); assert.ok(repoAsked.every(a => a.method === 'GET' && a.client === 'locai-app'));
  } finally { server.close(); }
});

await releaseKeptLocalWorker();
finishEvidenceSuite('v68813-s5-locai-code');
