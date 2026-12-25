// v6.8.8.13 session 5, Gate A: `locai_code`, her read-only look at LocAI's own source. Real: senses/locaiCode.ts through the governed
// dispatcher; turn/tools.ts; host.ts's own tool lists (the teacher seat hands out the deep seat's list); the real deep seat
// (brains/deepSeat.ts) over the real qwenResponder on the local, private-cloud and paid transports; turn/deepTools.ts; brains/paidBrain.ts
// paidGenerate; brains/realtimeTools.ts; qwenConductor.ts; launcherBase.ts; the launcher's own read routes (scripts/repo-reads.mjs
// repoReadRoute) over a made-up repository on disk with the real index (house rule 22). After the review: the real conductor seats under the
// deep seat, memory/thread.ts, memory/observer.ts and sourcePolicy.ts. Stand-ins: the model launcher and the paid engine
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
import { turnToolsFor, toolRuleFor, TOOL_ACT, LOCAI_CODE_TOOL, LOCAI_CODE_RULE_LINE, RECALL_PAST_TOOL, LOOK_TOOLS, DOCUMENT_TOOL, desktopContextTool } from '../../src/utils/tai/turn/tools';
import { governorAdviceTools } from '../../src/utils/tai/capabilities/governorAdvice';
import { runDeepTool, CODE_READ_NOTE, CODE_LAST_NOTE, CODE_NO_MORE_SAID, CODE_READ_SAID, CODE_OFF_SAID, READ_AGAIN_LINE } from '../../src/utils/tai/turn/deepTools';
import { createTaiController } from '../../src/utils/tai/host';
import { teacherSeat } from '../../src/utils/tai/teacher/seat';
import { createDeepSeat, saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { createQwenResponder, PCC_IDENTITY } from '../../src/utils/tai/qwenResponder';
import { PCC_DEEP_MANIFEST } from '../../src/utils/tai/brains/manifests';
import { setQwenTools, releaseKeptLocalWorker } from '../../src/utils/tai/brains/localSeat';
import { paidModelOf } from '../../src/utils/tai/brains/paidChoice';
import { paidReadiness, paidGenerate, setPaidChoice, setPaidKeysForTests, resetPaidBrainForTests, type PaidEngines } from '../../src/utils/tai/brains/paidBrain';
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
import { endedSession } from '../../src/utils/tai/memory/observer';
import { recallPast } from '../../src/utils/tai/memory/recallPast';
import { recallFor } from '../../src/utils/tai/memory/withMemory';
import { saveEpisode } from '../../scripts/tai-store/noticer.mjs';
import { createMemoryStore } from '../../scripts/tai-store/memory.mjs';
import { noteEligible, OWN_SOURCE_REF } from '../../scripts/tai-store/explicit-screen.mjs';
import { SPOTLIGHT_TOOL_ID } from '../../src/utils/tai/senses/spotlight';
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
const offered = () => (['local', 'pcc', 'paid'] as const).map(b => names(hostSeat.toolsFor(undefined, b)).includes('locai_code'));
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
    cloudAllowed: () => true, offer: () => {}, idleStopMs: 3_600_000, toolList: (c: never, b: never) => hostSeat.toolsFor(c, b) } as never) as unknown as TaiResponder;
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
  for (const b of ['local', 'pcc', 'paid'] as const) assert.ok(names(hostSeat.toolsFor(undefined, b)).includes('look_up'), `${b}: she has tools`);
  assert.ok(!hostSeat.localRule!()!.includes(LOCAI_CODE_RULE_LINE));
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
  assert.ok(hostSeat.localRule!()!.includes(LOCAI_CODE_RULE_LINE));
  for (const w of ['W0', 'W1', 'W2'] as const) { assert.equal(toolRuleFor(w, [LOCAI_CODE_TOOL]), `${toolRuleFor(w)} ${LOCAI_CODE_RULE_LINE}`); assert.ok(!toolRuleFor(w, turnToolsFor('short')).includes('locai_code')); }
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
  assert.ok(names(gens[0]!.body.tools).includes('locai_code') && names(gens[1]!.body.tools).includes('locai_code'), 'asked again with its tools');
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
  for (const i of [0, 1, 2, 3]) assert.ok(names(gens[i]!.body.tools).includes('locai_code'), `ask ${i}`);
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
    context: { turnIndex: 1, currentTurnId: 'st', history: [], signal: stop.signal, turnTools: { tools: [LOCAI_CODE_TOOL], rule: '', onCall: () => {} }, onText: () => {}, onRoute: () => {} } as unknown as TaiResponderContext }), (e: Error) => e.name === 'AbortError');
  assert.deepEqual(repoPaths(), ['/repo/index-search']);
});

/* ───────── (d) who may see it, on the request body at the engine's seam ───────── */
const declared = (b: Body) => ((b.functionDeclarations ?? []) as Array<{ name: string }>).map(f => f.name);
await provesAsync({ ...C, id: 'v68813.s5.code.the_paid_brain_without_the_source_switch_is_not_offered_it_and_a_call_anyway_reads_nothing', sourceRef: 'host.ts codeTool; senses/locaiCode.ts locaiCodeOffered(paid)' }, async () => {
  reset(); turnOn(); choosePaid();
  assert.deepEqual(offered().slice(2), [false]);
  script = n => (n ? { text: 'I cannot read it.' } : { call: SEARCH });
  const r = await converse('paid');
  assert.ok(gens.every(g => g.to === 'paid')); assert.ok(declared(gens[0]!.body).includes('look_up'), 'it has tools'); assert.ok(!declared(gens[0]!.body).includes('locai_code'));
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
  assert.ok(declared(gens[0]!.body).includes('locai_code'));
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
    assert.ok(names(gens[0]!.body.tools).includes('locai_code'), who); assert.ok(JSON.stringify(gens[0]!.body).includes('call locai_code'), `${who}: the rule`);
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
  for (const list of ['short', 'full'] as const) {
    const tools = turnToolsFor(list, { shortcuts: twenty, errandQuestion: 'W'.repeat(300), screen: true,
      extra: [DOCUMENT_TOOL, desktopContextTool(['finder', 'browser_tab', 'clipboard'])!, ...LOOK_TOOLS, RECALL_PAST_TOOL, LOCAI_CODE_TOOL, ...governorAdviceTools(true)] });
    assert.ok(names(tools).includes('locai_code'));
    assert.ok(tools.length <= MAX_TOOLS && tools.length <= workerMax, `${list}: ${tools.length} tools`);
    assert.ok(JSON.stringify(tools).length <= MAX_TOOLS_CHARS && JSON.stringify(tools).length <= workerChars, `${list}: ${JSON.stringify(tools).length} of ${MAX_TOOLS_CHARS}`);
  }
});

/* ───────── (h) LocAI does not also read it by his words ───────── */
await provesAsync({ ...C, id: 'v68813.s5.code.no_source_card_on_a_turn_whose_tools_hold_it_and_the_card_as_before_without', sourceRef: 'qwenConductor.ts offersLocaiCode' }, async () => {
  reset(); saveDeepBrain('qwen');
  let searched = 0;
  setRepoTransport({ async status() { throw Error('unused'); }, async search(query: string) { searched++; return { snapshot: 'x', indexedAt: 1, query, files: 0, lines: 0, hits: [], readOnly: true }; }, async list() { return { snapshot: 'x', paths: [], readOnly: true }; }, async read() { throw Error('unused'); } } as never);
  try {
    const turn = async (tools: unknown[] | null, hostData?: unknown) => {
      await releaseKeptLocalWorker();
      const c = createQwenConductor({ getEvidenceContext: () => ({}) as never, fetchImpl: launcher }); await c.prepare!(new AbortController().signal);
      const cards: string[] = []; const watch = setInterval(() => { for (const p of getPendingApprovals()) { cards.push(p.name); settleApproval(p.id, { approved: true, args: p.args }); } }, 3);
      try { await c.respond('LocAI source: where is the approval card implementation?', { turnIndex: 1, currentTurnId: 'h', history: [], signal: new AbortController().signal, ...(tools ? { turnTools: { tools, rule: toolRuleFor('W0', tools as never), onCall: () => {} } } : {}), ...(hostData ? { hostData } : {}) } as unknown as TaiResponderContext); }
      finally { clearInterval(watch); await c.close!(); await releaseKeptLocalWorker(); }
      return cards;
    };
    assert.deepEqual(await turn([LOCAI_CODE_TOOL]), []); assert.equal(searched, 0);
    assert.deepEqual(await turn([RECALL_PAST_TOOL]), ['locai_source_search']); assert.equal(searched, 1);
    assert.deepEqual(await turn(null), ['locai_source_search']); assert.equal(searched, 2);
    /* what locai_code gave is in the turn: an ask with no tools raises no card either */
    assert.deepEqual(await turn(null, { text: 'x', items: [{ id: 'locai-code', kind: 'locai-source', revision: 'live', chars: 1, extent: 'partial' }] }), []); assert.equal(searched, 2);
  } finally { setRepoTransport(null); }
});

/* ───────── (i) its row ───────── */
proves({ ...C, id: 'v68813.s5.code.its_row_is_under_mac_and_files_with_its_switch_and_cloud_may_see', sourceRef: 'TaiCapabilitiesView abilityPlaceOf; paidSight.ts PAID_SIGHT_OF_CAPABILITY' }, () => {
  const cap = DECLARED_CAPABILITIES.find(c => c.id === LOCAI_CODE_CAPABILITY)!;
  assert.equal(cap.title, "Read LocAI's source code"); assert.equal(cap.switchFrom, 'capability'); assert.equal(abilityPlaceOf(cap), 'files'); assert.equal(PAID_SIGHT_OF_CAPABILITY[cap.id], 'locaiCode');
});

/* ───────── (j) after the review: the window's conductor seats, what a brain may still do between reads, and what outlives the turn ───────── */
const SOURCE_Q = "Where in LocAI's own code is the budget decided?";
const NOTE_ONLY = 'LocAI runs only locai_code from here on this turn';
/** Every approval card raised while `run` goes, each answered yes; the older source card reads through this made-up search. */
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

await provesAsync({ ...C, id: 'v68813.s5.code.a_paid_brain_without_the_source_switch_answers_with_no_card_and_none_of_the_source', sourceRef: 'qwenConductor.ts (source.enabled: paidMaySee(locaiCode))' }, async () => {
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

await provesAsync({ ...C, id: 'v68813.s5.code.with_the_switch_on_the_older_cards_read_names_the_paid_brain_and_marks_the_turn', sourceRef: 'qwenConductor.ts (card label; readFiles locaiCode)' }, async () => {
  reset(); choosePaidConductor(); setPaidMaySee('locaiCode', true);
  const routes: Body[] = [];
  const w = await watched(() => askSource(paidConductor(), routes).catch(() => {}));   // the made-up launcher answers no paid request
  assert.deepEqual(w.cards.map(c => c.name), ['locai_source_search']);
  assert.match(w.cards[0]!.label, /then sent to .+ on your own key/); assert.doesNotMatch(w.cards[0]!.label, /\$0|on this Mac$/);
  assert.match(JSON.stringify(paidRequests()), /older card/);
  assert.ok(routes.some(r => r.paidSources?.includes('locaiCode')), JSON.stringify(routes));
  /* on this Mac: the card as it was, and the turn marked the same way */
  reset(); saveDeepBrain('qwen');
  const local: Body[] = [];
  const here = await watched(() => askSource(createQwenConductor({ getEvidenceContext: () => ({}) as never, fetchImpl: launcher }), local));
  assert.match(here.cards[0]!.label, /on this Mac · read only \/ \$0 model charge$/);
  assert.deepEqual(local.flatMap(r => r.paidSources ?? []), ['locaiCode']);
});

await provesAsync({ ...C, id: 'v68813.s5.code.between_reads_a_cloud_brain_is_offered_locai_code_alone_and_a_dropped_call_is_on_the_record', sourceRef: 'turn/deepTools.ts (locai_code: tools, CODE_ONLY_NOTE, afterCalls)' }, async () => {
  for (const who of ['pcc', 'paid', 'local'] as const) {
    reset(); turnOn(); setPaidMaySee('locaiCode', true); choosePaid();
    script = n => (n ? { text: 'The cap is 25.', tool: 'on_this_mac', call: { request: 'set a five minute timer' } } : { call: SEARCH });
    const r = await converse(who);
    const offeredThen = who === 'paid' ? declared(gens[1]!.body) : names(gens[1]!.body.tools);
    if (who === 'local') { assert.ok(offeredThen.includes('on_this_mac') && offeredThen.includes('locai_code'), 'the Mac keeps its list'); assert.ok(lastText(gens[1]!.body).includes(NOTE_ONLY)); }
    else { assert.deepEqual(offeredThen.filter(n => n !== 'locai_code'), [], `${who}: ${offeredThen}`); assert.ok(offeredThen.includes('locai_code'), who); }
    assert.ok(r.routes.some(x => x.afterToolCalls?.includes('on_this_mac')), `${who}: ${JSON.stringify(r.route)}`);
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
    context: { turnIndex: 1, currentTurnId: 't', sessionId: 's', history: [], signal: new AbortController().signal, turnTools: { tools: [LOCAI_CODE_TOOL], rule: '', onCall: () => {} }, onText: (t: string) => { said += t; }, onRoute: (r: Body) => routes.push(r) } as unknown as TaiResponderContext,
    deps: { locaiCode: (async (a: Body) => ({ action: a.action, outcome: 'read', files: ['src/money.ts'], text: '[data] return 25' })) as never } });
  return { out, said, asks, host: routes.map(r => r.host).filter(Boolean).at(-1) as Body | undefined };
}
const ANSWER = 'The cap is 25, set in src/money.ts at line 3.';

await provesAsync({ ...C, id: 'v68813.s5.code.after_an_answer_the_same_call_again_adds_no_line_that_she_had_none', sourceRef: 'turn/deepTools.ts (locai_code: answered kept, saidAlready)' }, async () => {
  for (const lane of ['pcc', 'local', 'paid'] as const) for (const [what, second] of [['says nothing', {}], ['is lost', { fail: true }]] as const) {
    const r = await drive([{ chunks: [ANSWER], call: SEARCH }, second], lane);
    assert.equal(r.asks.length, 2, `${lane}: asked once more`);
    assert.equal(r.out, ANSWER, `${lane}, the extra ask ${what}`); assert.equal(r.said, ANSWER, `${lane}, the extra ask ${what}`); assert.equal(r.host, undefined, lane);
    assert.ok(String(r.asks[1]!.hostRead).includes(`You already said to him: "${ANSWER}" Do not say it again`), `${lane}: ${r.asks[1]!.hostRead}`);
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

/* ───────── (j) finding 1: once her code was read, his words are not matched again to search his files ───────── */
await provesAsync({ ...C, id: 'v68813.s5.code.after_her_first_read_a_file_finding_sentence_searches_no_more', sourceRef: 'qwenConductor.ts (readHerCode: fileSearchRequest)' }, async () => {
  const say = 'Find the file where madeUpBudget is defined in your code.';
  for (const who of ['pcc', 'local'] as const) for (const armed of [true, false]) {
    reset(); turnOn(); script = n => [{ call: SEARCH }, { call: RANGE }, { text: 'It is 25.' }][n] ?? { text: 'UNEXPECTED' };
    const before = globalThis.fetch; let searches = 0;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/tai/native/consent')) return Response.json({ capabilities: armed ? [{ id: 'spotlight', armed: true, scopes: ['/made-up/folder'] }] : [], log: [] });
      if (url.includes('/tai/native/invoke')) { searches++; return new Response(`${JSON.stringify({ t: 'result', result: { results: [{ path: '/made-up/folder/budget.txt', name: 'budget.txt' }], complete: true }, receipt: { ms: 1 } })}\n`); }
      return before(input, init);
    }) as typeof fetch;
    try {
      const what = `${who}, folders ${armed ? 'chosen' : 'not chosen'}`;
      const w = await watched(() => converse(who, { say, conductor: true }));
      assert.equal(gens.length, 3, what); assert.equal(repoAsked.length, 2, what);
      assert.equal(w.cards.filter(c => c.name === SPOTLIGHT_TOOL_ID).length, armed ? 1 : 0, `${what}: ${JSON.stringify(w.cards)}`); assert.equal(searches, armed ? 1 : 0, what);
      assert.doesNotMatch(lastText(gens[2]!.body), /File search is off|Nothing was searched|Spotlight on this Mac/, what);
    } finally { globalThis.fetch = before; }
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
const byTool = (id: string, text: string, outcome = 'read') => { const route = { answeredBy: 'qwen', deepBrain: 'pcc', deepTool: { called: ['locai_code'], ran: 'locai_code', outcome, count: outcome === 'read' ? 1 : 0 } };
  const paid = paidSourcesOfRoute(route as never); return spoken(id, { generatedText: text, route, ...(paid.length ? { paidSources: paid } : {}) }); };
const byCard = (id: string, text: string) => spoken(id, { generatedText: text, route: { answeredBy: 'qwen', paidSources: ['locaiCode'] }, paidSources: ['locaiCode'] });

proves({ ...C, id: 'v68813.s5.code.an_answer_from_her_source_is_marked_ownsource_not_restricted_by_tool_or_by_card', sourceRef: 'memory/observer.ts endedTurns (paidSources locaiCode)' }, () => {
  const ended = endedSession({ sessionId: 's0', mode: 'qwen-apple', turns: [spoken('u1', { text: 'Where is it?' }), byTool('a1', 'Made-up answer one.'), byTool('a2', 'Made-up answer two.', 'refused-off'), byCard('a3', 'Made-up answer three.')] } as never).turns;
  assert.deepEqual(ended.map(t => [t.id, !!t.restricted, !!t.ownSource]), [['u1', false, false], ['a1', false, true], ['a2', false, false], ['a3', false, true]]);
});

await provesAsync({ ...C, id: 'v68813.s5.code.that_conversation_is_saved_and_recalled_here_and_by_the_private_cloud_and_by_a_paid_brain_only_with_the_switch', sourceRef: 'noticer.mjs saveEpisode (OWN_SOURCE_REF); explicit-screen.mjs noteEligible; memory/recallPast.ts recallAllowed' }, async () => {
  const CODE = 'The made-up wake word is matched in src/wake.ts at line 12.';
  for (const [what, turns] of [
    ['a song, then one read by her tool', [spoken('u1', { text: 'The chorus of Glass Harbor should be slower than the verse.' }), spoken('a1', { generatedText: 'A slower chorus gives Glass Harbor room.', route: { answeredBy: 'qwen', deepBrain: 'pcc' } }), spoken('u2', { text: 'Where is the wake word matched?' }), byTool('a2', CODE)]],
    ['the older card alone', [spoken('u1', { text: 'Where is the wake word matched, for Glass Harbor?' }), byCard('a1', CODE)]],
  ] as const) {
    reset();
    const dir = mkdtempSync(join(base, 'mem-')), store = createMemoryStore({ dir }) as unknown as { put: unknown; search: (o: unknown) => unknown };
    const saved = await saveEpisode(endedSession({ sessionId: 's1', mode: 'qwen-apple', startedAt: 1_800_000_000_000, turns } as never) as never, { store, decide: async () => ({ values: { summary: 'The chorus of Glass Harbor should be slower, and the wake word lives in one made-up file.', title: 'Glass Harbor', labels: '' } }) } as never);
    assert.equal(saved.saved, true, what);
    let kept: any;
    const search = async (o: unknown) => { const v: any = await store.search(o); const found = Array.isArray(v) ? { hits: v } : v; kept ??= found.hits[0]?.memory; return found; };
    const recall = async (lane: 'local' | 'pcc' | 'paid') => (await recallPast({ query: 'Glass Harbor', scope: 'conversations' }, { said: 'Glass Harbor', lane, replay: false, search: search as never, maySee: () => true })).count;
    assert.equal(await recall('local'), 1, what); assert.equal(await recall('pcc'), 1, what);
    assert.equal(await recall('paid'), 0, `${what}: the paid brain may not see the source`);
    assert.ok(kept.sourceRefs.includes(OWN_SOURCE_REF), what); assert.ok(kept.sourceRefs.includes('restricted:none'), what);
    assert.equal(noteEligible(kept), false, `${what}: not on the handover note or the Briefing Card`);
    setPaidMaySee('locaiCode', true);
    assert.equal(await recall('paid'), 1, `${what}: with the switch on`);
    assert.equal(noteEligible(kept), false, what);
  }
});

await provesAsync({ ...C, id: 'v68813.s5.code.a_paid_brain_without_the_switch_is_not_sent_that_conversation_by_the_turns_own_memory_either', sourceRef: 'memory/withMemory.ts recallFor; qwenResponder.ts paid packing (context.memory)' }, async () => {
  reset();
  const SUMMARY = 'The chorus of Glass Harbor should be slower, and the wake word lives in one made-up file.';
  const store = createMemoryStore({ dir: mkdtempSync(join(base, 'mem-')) }) as unknown as { search: (o: unknown) => any };
  await saveEpisode(endedSession({ sessionId: 's1', mode: 'qwen-apple', startedAt: 1_800_000_000_000, turns: [spoken('u1', { text: 'Where is the wake word matched?' }), byTool('a1', 'It is matched in the made-up wake file.')] } as never) as never,
    { store, decide: async () => ({ values: { summary: SUMMARY, title: 'Glass Harbor', labels: '' } }) } as never);
  /* both ways an episode rides a turn: a question about an earlier conversation, and one plainly about its subject */
  const sentTo = async (say: string) => {
    const memory = await recallFor(say, undefined, (async (o: unknown) => store.search(o)) as never);
    let body = '';
    await claudeAnswers(async sent => {
      setPaidBrainAllowed(true); const claude = paidModelOf('claude-sonnet-5-6')!; setPaidChoice({ model: claude.id, level: claude.defaultLevel, maxOutput: 2048 });
      const c = paidConductor(); await c.prepare!(new AbortController().signal);
      try { await c.respond(say, { turnIndex: 1, currentTurnId: 'mem', sessionId: 's2', history: [], memory: memory ?? undefined, signal: new AbortController().signal } as unknown as TaiResponderContext); }
      finally { await c.close?.(); await releaseKeptLocalWorker(); }
      assert.equal(sent.length, 1); body = sent[0]!;
    });
    return body;
  };
  setPaidMaySee('memory', true);
  const sent: string[] = [];
  for (const say of ['Tell me about the chorus of Glass Harbor.', 'What did we talk about last time?']) {
    setPaidMaySee('locaiCode', true);
    assert.match(await sentTo(say), /wake word lives in one made-up file/, `the control, with the switch on it goes: ${say}`);
    setPaidMaySee('locaiCode', false);
    if (/wake word lives in one made-up file/.test(await sentTo(say))) sent.push(say);
  }
  assert.deepEqual(sent, [], 'the summary of a conversation answered from the source went to the paid brain with the switch off');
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
