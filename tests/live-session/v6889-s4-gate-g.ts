// v6.8.8.9 session 4, Gate G (G1 to G4): any local model can take the seat by his choice; Gemma 4 E4B is the second profile. Proved at
// the seams (house rules 19, 20, 22): nothing here names which profile is second. The profiles are read from scripts/local-models.json
// (the file the worker, the launcher's service and the page read); a stand-in launcher takes its profile list, its identities and its
// ceilings from that same file, never from a list of its own.
// Made-up sentences, no Mac, no model, no network beyond loopback. $0.
// Proves:
//   1. a second profile takes the seat with no code edit: with the Deep brain set to its key, the real qwenResponder (local transport, seat
//      tools on) posts /tai/local/launch with { profile: <key> }, accepts a worker identity of that profile and refuses the other's,
//      and its /generate body is the first profile's body (requestId and the clock aside); its label and model.requested are the seated
//      profile's. A stored `qwen` reads as qwen3.5-4b; saveDeepBrain('qwen') keeps the remembered key; each profile's tools switch is its
//      own (Qwen's keeps locai:tai:qwen-tools:v1); the loading line names the seated profile; a profile with no context accepts the
//      worker's stated context within the ceiling and no more.
//   2. the real createQwenService with a spawnImpl stub: launch {profile:A} spawns with LOCAI_LOCAL_MODEL=A; launch {profile:B} stops
//      A's worker first and then spawns B (one child at a time); the same profile again stops nothing; an unknown key is 422
//      profile-unknown with nothing spawned or stopped; status lists configured.profiles from the file with pythonExists and modelExists.
//      On the page, a kept worker of A is released (one /stop) when he saves the Deep brain to B (the host's own watcher is internal to
//      host.ts and is not reachable without the whole host; what is proved is releaseKeptLocalWorker, which the watcher calls, and
//      keptLocalModel, which it reads to decide).
//   3. the worker (scripts/locai-qwen-worker.py) run for a profile with no tool parser refuses a tools request with 409 tools-unsupported;
//      load_tool_parser reports it; stated_context reads a null-context profile's context from the model folder's config.json within the
//      ceilings; and TaiModelSettings' missingFeaturesLine says "<label> loaded without her tools ..." for that profile's health and
//      says nothing for another profile's.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { createInterface } from 'node:readline';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createQwenService } from '../../scripts/locai-qwen-service.mjs';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { DEEP_BRAIN_KEY, loadDeepBrain, loadDeepBrainChoice, localLoadingLine, saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { QWEN_TOOLS_KEY, keepLocalWorker, keptLocalModel, localToolsLabel, localWorkerKept, qwenToolsOn, releaseKeptLocalWorker, setQwenTools, toolsKeyOf } from '../../src/utils/tai/brains/localSeat';
import { LEGACY_LOCAL_KEY, LOCAL_MODEL_KEY, LOCAL_MODEL_PROFILES, localKeyOfStored, localModelKeyNow, profileOfIdentity, seatedLocalModel, type LocalModelProfile } from '../../src/utils/tai/localModels';
import { missingFeaturesLine } from '../../src/components/TaiModelSettings';
import { turnToolsFor, wordedTools, toolRuleFor } from '../../src/utils/tai/turn/tools';
import { deepToolList, toolWordingNow } from '../../src/utils/tai/router/intents';
import { nowLine } from '../../src/utils/tai/now';
import { loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
import { resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const FILE = JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { default: string; ceilings: { contextTokens: number; maxOutputTokens: number }; profiles: Array<LocalModelProfile & { modelFolder: string; python: string }> };
assert.ok(FILE.profiles.length >= 2, 'scripts/local-models.json lists a second profile');
const [A, B] = [FILE.profiles[0]!, FILE.profiles[1]!];
const CEIL = FILE.ceilings;
const LIST = wordedTools(turnToolsFor(deepToolList('local'), { screen: true }), toolWordingNow('local'));
const RULE = toolRuleFor(toolWordingNow('local'));
const SAY = 'Tell me something.';
const STATED_CONTEXT = Math.min(8192, CEIL.contextTokens);   // what a worker reads from a made-up model folder's config.json

/** The identity a worker of `p` reports (made-up hash). A profile with no context states one within the ceiling. */
const identityOf = (p: { key: string; id: string; runtime: string; runtimeVersion: string; contextTokens: number | null }, over: Record<string, unknown> = {}) =>
  ({ id: p.id, runtime: p.runtime, runtimeVersion: p.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: p.contextTokens ?? STATED_CONTEXT, fixture: false, profile: p.key, ...over });

type Body = Record<string, any>;
type Frame = Record<string, unknown>;
/** The stand-in launcher for /launcher/tai/local/*. Its profile list is the file's; its worker runs the profile the last launch named (or, with `stuck`, always `stuck`'s). */
function launcher(o: { stuck?: LocalModelProfile } = {}) {
  const urls: string[] = [], launches: Body[] = [], gens: Body[] = [];
  let running: LocalModelProfile = FILE.profiles.find(p => p.key === FILE.default) ?? FILE.profiles[0]!;
  const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input); urls.push(path); const body: Body = init?.body ? JSON.parse(String(init.body)) : {};
    const worker = o.stuck ?? running;
    if (path.endsWith('/status')) return json({ state: 'ready', configured: { pythonExists: true, modelExists: true, profileKnown: true, profile: worker.key, profiles: FILE.profiles.map(p => ({ key: p.key, label: p.label, pythonExists: true, modelExists: true })) }, health: { identity: identityOf(worker) } });
    if (path.endsWith('/launch')) { launches.push(body); running = FILE.profiles.find(p => p.key === body.profile) ?? running; return json({ ok: true, profile: running.key }); }
    if (path.endsWith('/stop') || path.endsWith('/cancel')) return json({ ok: true });
    if (path.endsWith('/prime')) return json({ remembered: false, ms: 1, ...(body.pin === true ? { pinned: true } : {}) });
    if (!path.endsWith('/generate')) return new Response('{}', { status: 404 });
    gens.push(body);
    const frames = [{ type: 'started', identity: identityOf(worker) }, { type: 'text', text: 'Pixelburg is the capital.' }, { type: 'metrics', outputTokens: 4, promptTokens: 60 }, { type: 'completed', metrics: { completionMs: 3 } }];
    return new Response(frames.map(f => JSON.stringify({ ...f, requestId: body.requestId })).join('\n') + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
  }) as typeof fetch;
  return { fetchImpl, urls, launches, gens, stops: () => urls.filter(u => u.endsWith('/stop')).length };
}
const settle = (ms = 40) => new Promise<void>(r => setTimeout(r, ms));
const make = (L: ReturnType<typeof launcher>, keep = false) => createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, seatTools: () => LIST, seatRule: () => RULE, ...(keep ? { keepWorker: () => true } : {}) } as never) as unknown as TaiResponder;
async function ask(q: TaiResponder, say = SAY): Promise<{ out: string; receipt: Record<string, any> }> {
  const receipts: Array<Record<string, any>> = [];
  const out = await q.respond(say, { turnIndex: 1, origin: 'typed', currentTurnId: 'c-1', sessionId: 's-c', history: [], signal: new AbortController().signal, behaviorText: loadTaiBehavior().text,
    onText: () => {}, onReceipt: (r: Record<string, any>) => { receipts.push(r); }, onRoute: () => {}, turnTools: { tools: LIST, rule: RULE, onCall: () => {} } } as unknown as TaiResponderContext);
  return { out, receipt: receipts.at(-1) ?? {} };
}
const reset = async () => {
  await releaseKeptLocalWorker(); resetPaidChoiceForTests();
  for (const k of [QWEN_TOOLS_KEY, LOCAL_MODEL_KEY, DEEP_BRAIN_KEY, ...FILE.profiles.map(p => toolsKeyOf(p.key))]) globalThis.localStorage.removeItem(k);
  saveDeepBrain('pcc');
};
/** A body with its request id and the clock line taken out (the clock moves with the minute; nothing else may). */
const flat = (b: Body, clocks: string[]) => { let s = JSON.stringify({ ...b, requestId: 'R' }); for (const c of clocks) s = s.split(c).join('NOW'); return s; };

/* ───────────────────────── 1. a second profile takes the seat ───────────────────────── */
await provesAsync({ ...C, id: 'v6889.s4.g2.a_second_profile_takes_the_seat_launch_names_it_the_worker_identity_is_accepted_and_the_others_refused', sourceRef: 'qwenResponder.ts prepare (launch body profile; seatIdentity), label, model; localModels.ts profileOfIdentity' }, async () => {
  await reset(); saveDeepBrain(B.key); setQwenTools(true, B.key);
  assert.equal(seatedLocalModel().key, B.key); assert.equal(loadDeepBrain(), 'qwen'); assert.equal(loadDeepBrainChoice(), B.key);
  const L = launcher(), q = make(L);
  assert.equal(q.model.requested, B.id, 'model.requested is the seated profile\'s id'); assert.ok(q.label.includes(B.label), `the label names ${B.label}: ${q.label}`);
  assert.equal(q.label.includes(A.label), false, 'and not the other profile');
  await q.prepare!(new AbortController().signal);
  assert.deepEqual(L.launches, [{ profile: B.key }], 'the launch names the profile his setting names');
  assert.equal(q.model.resolved, B.id, 'the worker\'s identity was accepted'); await q.close!();
  // the other profile's worker is not this seat's, whichever way round
  for (const [seat, other] of [[B, A], [A, B]] as const) {
    await reset(); saveDeepBrain(seat.key);
    const W = launcher({ stuck: other }), r = make(W);
    await assert.rejects(r.prepare!(new AbortController().signal), /identity is incompatible/, `${other.key}'s worker is refused in ${seat.key}'s seat`);
    assert.deepEqual(W.launches, [{ profile: seat.key }]);
    assert.equal(profileOfIdentity(identityOf(other))?.key, other.key, 'the page does recognise it as the other profile');
  }
  // the context: a profile that states one accepts only it; one that leaves it empty accepts what the worker read, within the ceiling
  for (const p of FILE.profiles) {
    assert.equal(profileOfIdentity(identityOf(p))?.key, p.key, `${p.key}: its own identity`);
    assert.equal(profileOfIdentity(identityOf(p, { contextTokens: CEIL.contextTokens + 1 })), null, `${p.key}: a context above the ceiling is refused`);
    assert.equal(profileOfIdentity(identityOf(p, { contextTokens: 0 })), null, `${p.key}: no context is refused`);
    assert.equal(profileOfIdentity(identityOf(p, { fixture: true })), null, `${p.key}: a fixture is refused`);
    if (p.contextTokens != null) assert.equal(profileOfIdentity(identityOf(p, { contextTokens: p.contextTokens - 1 })), null, `${p.key}: a stated context must be matched`);
    else assert.equal(profileOfIdentity(identityOf(p, { contextTokens: 1 }))?.key, p.key, `${p.key}: a context it leaves empty takes the worker's, within the ceiling`);
  }
  await reset();
});

await provesAsync({ ...C, id: 'v6889.s4.g3.the_second_profiles_generate_body_is_the_first_profiles_except_where_the_profile_says_otherwise', sourceRef: 'qwenResponder.ts respond (the request body at the seam)' }, async () => {
  const bodies: Body[] = [], clocks: string[] = [], launches: Body[][] = [];
  for (const p of [A, B]) {
    await reset(); saveDeepBrain(p.key); setQwenTools(true, p.key);
    const L = launcher(), q = make(L); clocks.push(nowLine());
    await q.prepare!(new AbortController().signal); const r = await ask(q); clocks.push(nowLine());
    assert.equal(r.out, 'Pixelburg is the capital.'); assert.equal(L.gens.length, 1); bodies.push(L.gens[0]!); launches.push(L.launches);
    await q.close!();
  }
  assert.deepEqual(launches, [[{ profile: A.key }], [{ profile: B.key }]]);
  // what a profile may change in the body: sampling and the output limit come from the model's settings (getSampling) and not from the
  // profile, so nothing is explained by it; the bodies must be equal.
  const [a, b] = bodies.map(x => flat(x!, clocks));
  if (a !== b) { const ka = new Set([...Object.keys(bodies[0]!), ...Object.keys(bodies[1]!)]); for (const k of ka) if (flat({ [k]: bodies[0]![k] }, clocks) !== flat({ [k]: bodies[1]![k] }, clocks)) console.log(`  body field that differs: ${k}`); }
  assert.equal(b, a, 'the second profile\'s /generate body equals the first\'s (requestId and the clock aside)');
  assert.ok(Array.isArray(bodies[1]!.tools) && bodies[1]!.tools.length > 0, 'with the seat\'s tools');
  await reset();
});

await provesAsync({ ...C, id: 'v6889.s4.g2.a_stored_qwen_reads_as_qwen3_5_4b_saveDeepBrain_qwen_keeps_the_remembered_key_and_each_profile_has_its_own_tools_switch', sourceRef: 'localModels.ts localKeyOfStored, localModelKeyNow; deepSeat.ts saveDeepBrain, localLoadingLine; localSeat.ts toolsKeyOf' }, async () => {
  await reset();
  assert.equal(LEGACY_LOCAL_KEY, 'qwen3.5-4b'); assert.equal(localKeyOfStored('qwen'), 'qwen3.5-4b'); assert.equal(localKeyOfStored(B.key), B.key); assert.equal(localKeyOfStored('pcc'), null); assert.equal(localKeyOfStored('nope'), null);
  globalThis.localStorage.setItem(DEEP_BRAIN_KEY, 'qwen');
  assert.equal(localModelKeyNow(), 'qwen3.5-4b', 'a stored `qwen` reads as qwen3.5-4b'); assert.equal(loadDeepBrain(), 'qwen'); assert.equal(loadDeepBrainChoice(), 'qwen3.5-4b');
  saveDeepBrain(B.key); assert.equal(globalThis.localStorage.getItem(DEEP_BRAIN_KEY), B.key, 'a profile\'s key is stored as it is');
  saveDeepBrain('pcc'); assert.equal(globalThis.localStorage.getItem(DEEP_BRAIN_KEY), 'pcc'); assert.equal(globalThis.localStorage.getItem(LOCAL_MODEL_KEY), B.key, 'the last local choice is remembered while the cloud holds the seat');
  assert.equal(localModelKeyNow(), B.key); assert.equal(loadDeepBrain(), 'pcc');
  saveDeepBrain('qwen'); assert.equal(globalThis.localStorage.getItem(DEEP_BRAIN_KEY), B.key, 'saveDeepBrain(`qwen`) stores the remembered key, not the literal');
  assert.equal(loadDeepBrain(), 'qwen'); assert.equal(seatedLocalModel().key, B.key); assert.equal(localLoadingLine(), `Loading ${B.label}.`, 'the loading line names the seated profile');
  saveDeepBrain(A.key); assert.equal(localLoadingLine(), `Loading ${A.label}.`);
  // tools: one switch per profile; Qwen's keeps its stored key
  assert.equal(toolsKeyOf(LEGACY_LOCAL_KEY), QWEN_TOOLS_KEY); assert.equal(QWEN_TOOLS_KEY, 'locai:tai:qwen-tools:v1');
  const others = FILE.profiles.filter(p => p.key !== LEGACY_LOCAL_KEY); assert.ok(others.length >= 1);
  for (const p of others) assert.notEqual(toolsKeyOf(p.key), QWEN_TOOLS_KEY, `${p.key} has its own key`);
  const keys = FILE.profiles.map(p => toolsKeyOf(p.key)); assert.equal(new Set(keys).size, keys.length, 'one key per profile');
  const qwen = FILE.profiles.find(p => p.key === LEGACY_LOCAL_KEY)!, other = others[0]!;
  setQwenTools(true, other.key);
  assert.equal(qwenToolsOn(other.key), true); assert.equal(qwenToolsOn(qwen.key), false, 'turning the other on leaves Qwen\'s off'); assert.equal(globalThis.localStorage.getItem(QWEN_TOOLS_KEY), null, 'Qwen\'s stored key is unchanged');
  setQwenTools(true, qwen.key); assert.equal(globalThis.localStorage.getItem(QWEN_TOOLS_KEY), 'on'); setQwenTools(false, other.key);
  assert.equal(qwenToolsOn(qwen.key), true, 'turning the other off leaves Qwen\'s on'); assert.equal(qwenToolsOn(other.key), false);
  saveDeepBrain(other.key); assert.equal(qwenToolsOn(), false, 'the seat\'s switch is the seated profile\'s'); saveDeepBrain(qwen.key); assert.equal(qwenToolsOn(), true);
  assert.equal(localToolsLabel(other), `${other.label} uses her tools`); assert.equal(localToolsLabel(qwen), `${qwen.label} uses her tools`);   // v6.8.8.11 Gate Z.0 (rule 19): no longer a trial
  await reset();
});

/* ───────────────────────── 2. switching the choice stops one worker and starts the other ───────────────────────── */
const homes: string[] = [], realHome = process.env.HOME; let home = '';
const children: ChildProcess[] = [], servers: Server[] = [];
const python = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).stdout.trim();
/** The Python and the model folder each profile names (its `~` is the stand-in home), as the service reads them. */
const installUnderHome = (profiles: typeof FILE.profiles) => { for (const p of profiles) { for (const f of [p.python, join(p.modelFolder, 'config.json')]) { const at = join(home, f.replace(/^~\//, '')); mkdirSync(dirname(at), { recursive: true }); writeFileSync(at, '{}'); } } };
async function rig(installed = FILE.profiles) {
  home = mkdtempSync(join(tmpdir(), 'locai-g-home-')); homes.push(home); process.env.HOME = home; installUnderHome(installed);
  const events: string[] = [], spawned: Array<Record<string, string>> = [];
  const spawnImpl = (_exe: string, _args: string[], o: { env?: Record<string, string> }) => {
    const env = o.env ?? {}; spawned.push(env); const c = spawn(python, ['-c', 'import time; time.sleep(30)'], { stdio: ['ignore', 'pipe', 'pipe'] }); children.push(c);
    events.push(`spawn:${env.LOCAI_LOCAL_MODEL}`); const kill = c.kill.bind(c); c.kill = ((s?: NodeJS.Signals | number) => { events.push(`kill:${env.LOCAI_LOCAL_MODEL}`); return kill(s); }) as typeof c.kill; return c;
  };
  const svc = createQwenService({ selfRoot: process.cwd(), envValue: () => '', platform: 'linux' as NodeJS.Platform, spawnImpl, loadTimeoutMs: 1000, autoRestart: false });
  const server = createServer(async (req, res) => {
    const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
    if (!(await svc.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res))) json(404, {});
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r())); servers.push(server);
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const post = async (path: string, body?: unknown) => { const r = await fetch(`${base}${path}`, { method: 'POST', headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }); return { code: r.status, body: await r.json() as Record<string, any> }; };
  return { svc, spawned, events, post };
}

try {
  await provesAsync({ ...C, id: 'v6889.s4.g2.a_launch_naming_another_profile_stops_the_running_worker_first_and_spawns_the_other_one_child_at_a_time', sourceRef: 'locai-qwen-service.mjs handle /tai/local/launch (want !== profileKey → stop switch-model, select)' }, async () => {
    const { svc, spawned, events, post } = await rig();
    let r = await post('/tai/local/launch', { profile: A.key }); assert.equal(r.code, 202, JSON.stringify(r.body)); assert.equal(r.body.profile, A.key);
    assert.equal(spawned.at(-1)!.LOCAI_LOCAL_MODEL, A.key); assert.deepEqual(events, [`spawn:${A.key}`]);
    r = await post('/tai/local/launch', { profile: A.key }); assert.equal(r.code, 202); assert.equal(r.body.already, true, 'the same profile again: the worker already running'); assert.deepEqual(events, [`spawn:${A.key}`], 'nothing stopped, nothing spawned');
    r = await post('/tai/local/launch', { profile: B.key }); assert.equal(r.code, 202, JSON.stringify(r.body)); assert.equal(r.body.profile, B.key);
    assert.deepEqual(events, [`spawn:${A.key}`, `kill:${A.key}`, `spawn:${B.key}`], 'A\'s worker is stopped before B\'s is spawned');
    assert.equal(spawned.at(-1)!.LOCAI_LOCAL_MODEL, B.key); assert.equal(spawned.length, 2);
    assert.equal(spawned[1]!.LOCAI_QWEN_MODEL_PATH, join(home, B.modelFolder.replace(/^~\//, '')), 'with B\'s own model folder');
    const st = await svc.status(); assert.equal(st.configured.profile, B.key); assert.equal(st.configured.label, B.label); assert.equal(st.configured.modelId, B.id);
    r = await post('/tai/local/launch', { profile: A.key }); assert.equal(r.code, 202); assert.deepEqual(events.slice(-2), [`kill:${B.key}`, `spawn:${A.key}`], 'and back');
    await post('/tai/local/stop', {}); svc.shutdown();
    // a launch that names none starts the file's default on a service that has not been asked for another
    const fresh = await rig(); r = await fresh.post('/tai/local/launch', {}); assert.equal(r.code, 202); assert.equal(fresh.spawned.at(-1)!.LOCAI_LOCAL_MODEL, FILE.default);
    await fresh.post('/tai/local/stop', {}); fresh.svc.shutdown();
  });

  await provesAsync({ ...C, id: 'v6889.s4.g2.an_unknown_profile_key_is_422_profile_unknown_nothing_is_spawned_and_the_running_worker_is_left_alone', sourceRef: 'locai-qwen-service.mjs handle /tai/local/launch (localModelProfile(want))' }, async () => {
    const { svc, spawned, events, post } = await rig();
    for (const bad of ['nope', 'QWEN3.5-4B', 5, {}, ['x'], true, false]) {
      const r = await post('/tai/local/launch', { profile: bad }); assert.equal(r.code, 422, `${JSON.stringify(bad)} is refused`); assert.equal(r.body.code, 'profile-unknown'); assert.match(String(r.body.error), /local-models\.json/);
    }
    assert.equal(spawned.length, 0, 'nothing was spawned'); assert.equal((await svc.status()).owned, false);
    await post('/tai/local/launch', { profile: A.key }); assert.deepEqual(events, [`spawn:${A.key}`]);
    const r = await post('/tai/local/launch', { profile: 'nope' }); assert.equal(r.code, 422); assert.equal(r.body.code, 'profile-unknown');
    assert.deepEqual(events, [`spawn:${A.key}`], 'the running worker was not stopped by a refused launch'); assert.equal((await svc.status()).owned, true);
    await post('/tai/local/stop', {}); svc.shutdown();
  });

  await provesAsync({ ...C, id: 'v6889.s4.g2.an_empty_profile_key_is_refused_as_unknown_not_taken_for_the_default', sourceRef: 'locai-qwen-service.mjs handle /tai/local/launch (localModelProfile(key || default) accepts an empty string)' }, async () => {
    const { svc, spawned, events, post } = await rig();
    await post('/tai/local/launch', { profile: A.key });
    const r = await post('/tai/local/launch', { profile: '' }); assert.equal(r.code, 422, 'an empty key names no profile'); assert.equal(r.body.code, 'profile-unknown');
    assert.deepEqual(events, [`spawn:${A.key}`], 'the running worker was not stopped'); assert.equal(spawned.length, 1); assert.equal((await svc.status()).configured.profile, A.key);
    await post('/tai/local/stop', {}); svc.shutdown();
  });

  await provesAsync({ ...C, id: 'v6889.s4.g2.status_lists_every_profile_of_the_file_with_whether_its_python_and_model_folder_are_there', sourceRef: 'locai-qwen-service.mjs status().configured.profiles (installedProfiles)' }, async () => {
    const some = await rig([A]); const st = (await some.svc.status()).configured;
    assert.deepEqual(st.profiles.map((p: Body) => p.key), FILE.profiles.map(p => p.key), 'one entry per profile of the file, in its order');
    assert.deepEqual(st.profiles.map((p: Body) => p.label), FILE.profiles.map(p => p.label));
    assert.deepEqual(st.profiles.map((p: Body) => [p.pythonExists, p.modelExists]), FILE.profiles.map(p => [p.python === A.python, p.key === A.key]), 'only the profile whose model folder is there has its model; a Python it shares with A is there');
    some.svc.shutdown();
    // a folder without its config.json is not installed
    const half = FILE.profiles.find(p => p.key !== A.key)!; const again = await rig(FILE.profiles); rmSync(join(home, half.modelFolder.replace(/^~\//, ''), 'config.json'));
    const st2 = (await again.svc.status()).configured.profiles.find((p: Body) => p.key === half.key); assert.equal(st2.pythonExists, true); assert.equal(st2.modelExists, false); again.svc.shutdown();
  });

  await provesAsync({ ...C, id: 'v6889.s4.g2.a_kept_worker_of_one_profile_is_released_with_one_stop_when_he_saves_the_deep_brain_to_the_other', sourceRef: 'localSeat.ts keepLocalWorker (key), keptLocalModel, releaseKeptLocalWorker; host.ts watchKeptWorker check (internal)' }, async () => {
    await reset(); saveDeepBrain(A.key); setQwenTools(true, A.key);
    const L = launcher(), q = make(L, true); await q.prepare!(new AbortController().signal); await q.close!();
    assert.equal(L.stops(), 0, 'a conversation\'s end with her tools on sends no stop'); assert.equal(localWorkerKept(), true); assert.equal(keptLocalModel(), A.key, 'the kept worker is the seated profile\'s');
    // host.ts watchKeptWorker releases when keptLocalModel() differs from the seat: the same two reads, on his choice
    saveDeepBrain(B.key); assert.notEqual(keptLocalModel(), seatedLocalModel().key, 'his choice differs from the kept worker\'s profile: the watcher\'s condition');
    await releaseKeptLocalWorker(); assert.equal(L.stops(), 1, 'one stop'); assert.equal(localWorkerKept(), false); assert.equal(keptLocalModel(), null);
    await releaseKeptLocalWorker(); assert.equal(L.stops(), 1, 'and no second');
    // a worker kept for a profile is recorded by its key
    keepLocalWorker(async () => undefined, B.key); assert.equal(keptLocalModel(), B.key); await releaseKeptLocalWorker(); await reset();
  });

  /* ───────────────────────── 3. a profile whose parser is missing refuses her tools ───────────────────────── */
  const root = process.cwd(), TOKEN = 'g-test-token', workerPath = join(root, 'scripts/locai-qwen-worker.py');
  const pyRun = (script: string, env: Record<string, string> = {}) => spawnSync(python, ['-c', script], { encoding: 'utf8', env: { PATH: process.env.PATH ?? '', ...env } });
  const loadWorker = `import importlib.util, json\nspec=importlib.util.spec_from_file_location('w', ${JSON.stringify(workerPath)}); w=importlib.util.module_from_spec(spec); spec.loader.exec_module(w)\n`;
  async function startWorker(key: string, modelName: string) {
    const child = spawn(python, [join(root, 'tests/support/qwen-worker-tools-fixture.py')], { env: { PATH: process.env.PATH ?? '', LOCAI_WORKER_TOKEN: TOKEN, LOCAI_QWEN_MODEL_PATH: `/nonexistent/${modelName}`, LOCAI_LOCAL_MODEL: key, PYTHONUNBUFFERED: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
    children.push(child);
    const line: string = await new Promise((resolve, reject) => { const rl = createInterface({ input: child.stdout! }); rl.once('line', resolve); child.once('exit', c => reject(new Error(`worker exited ${c}`))); setTimeout(() => reject(new Error('worker printed no port')), 10_000); });
    const url = (p: string) => `http://127.0.0.1:${JSON.parse(line).port}${p}`, headers = { 'X-LocAI-Worker-Token': TOKEN, 'Content-Type': 'application/json' };
    for (const end = Date.now() + 10_000; ; await settle(50)) { if (((await (await fetch(url('/health'), { headers })).json()) as Body).state === 'ready') break; if (Date.now() > end) throw new Error('worker never ready'); }
    let seq = 0;
    const tools = [{ type: 'function', function: { name: 'look_up', description: 'look_up tool', parameters: { type: 'object', properties: { q: { type: 'string' } } } } }];
    const gen = async (extra: Body) => { const r = await fetch(url('/generate'), { method: 'POST', headers, body: JSON.stringify({ requestId: `g${++seq}`, messages: [{ role: 'user', content: '__call__' }], maxTokens: 64, ...extra }) }); return { status: r.status, text: await r.text() }; };
    return { health: async () => (await fetch(url('/health'), { headers })).json() as Promise<Body>, gen, tools };
  }

  await provesAsync({ ...C, id: 'v6889.s4.g4.a_profile_with_no_tool_parser_refuses_a_tools_request_with_tools_unsupported_and_a_plain_request_is_answered', sourceRef: 'scripts/locai-qwen-worker.py serve() generate (tools-unsupported), load_tool_parser; tests/support/qwen-worker-tools-fixture.py (a model path named notools)' }, async () => {
    const w = await startWorker(B.key, 'notools-model');
    const h = await w.health(); assert.equal(h.features.tools.enabled, false, 'no parser: tools are off'); assert.ok(String(h.features.tools.reason).length > 0, 'and it says why');
    const refused = await w.gen({ tools: w.tools }); assert.equal(refused.status, 409); assert.equal(JSON.parse(refused.text).error.code, 'tools-unsupported', refused.text);
    const plain = await w.gen({}); assert.equal(plain.status, 200, 'without tools the same worker answers'); assert.ok(plain.text.includes('"completed"'));
    // the worker's own parser lookup, with the runtime absent (this container has no mlx_vlm): no module, enabled false, a reason, the profile's override kept
    const r = pyRun(`${loadWorker}m, p, f = w.load_tool_parser(object(), ${B.toolParser ? JSON.stringify(B.toolParser) : 'None'})\nprint(json.dumps([m is None, p is None, f]))`); assert.equal(r.status, 0, r.stderr);
    const [noModule, noProcess, feature] = JSON.parse(r.stdout.trim().split('\n').at(-1)!); assert.equal(noModule, true); assert.equal(noProcess, true); assert.equal(feature.enabled, false); assert.ok(feature.reason.length > 0);
    // the profile of the worker's own env is B's: its toolParser (empty here) is what load_tool_parser is given
    const k = pyRun(`${loadWorker}print(json.dumps([w.PROFILE_KEY, w.PROFILE.get('toolParser') or None]))`, { LOCAI_LOCAL_MODEL: B.key }); assert.equal(k.status, 0, k.stderr);
    assert.deepEqual(JSON.parse(k.stdout.trim().split('\n').at(-1)!), [B.key, B.toolParser || null]);
  });

  await provesAsync({ ...C, id: 'v6889.s4.g1.a_profile_with_no_context_states_the_one_in_the_model_folders_config_json_within_the_ceiling_and_the_worker_names_the_profile', sourceRef: 'scripts/locai-qwen-worker.py stated_context, load_ceilings, profile_identity (identity.profile)' }, async () => {
    const empty = FILE.profiles.find(p => p.contextTokens == null); assert.ok(empty, 'a profile leaves its context empty');
    const folder = (name: string, config: Body | null) => { const p = join(home, name); mkdirSync(p, { recursive: true }); if (config) writeFileSync(join(p, 'config.json'), JSON.stringify(config)); return p; };
    const small = folder('ctx-small', { text_config: { max_position_embeddings: 4096 } }), big = folder('ctx-big', { text_config: { max_position_embeddings: CEIL.contextTokens * 8 } });
    const top = folder('ctx-top', { max_position_embeddings: 2048 }), none = folder('ctx-none', { model_type: 'made_up' }), missing = join(home, 'ctx-missing');
    const r = pyRun(`${loadWorker}p=w.PROFILES[${JSON.stringify(empty!.key)}]\nprint(json.dumps({"ceil": list(w.load_ceilings()), "out": [w.stated_context(p, ${JSON.stringify(small)}), w.stated_context(p, ${JSON.stringify(big)}), w.stated_context(p, ${JSON.stringify(top)}), w.stated_context(p, ${JSON.stringify(none)}), w.stated_context(p, ${JSON.stringify(missing)})], "stated": w.stated_context(w.PROFILES[${JSON.stringify(FILE.profiles.find(p => p.contextTokens != null)!.key)}]), "id": w.profile_identity(p, "h")["profile"]}))`, { HOME: home });
    assert.equal(r.status, 0, r.stderr); const j = JSON.parse(r.stdout.trim().split('\n').at(-1)!);
    assert.deepEqual(j.ceil, [CEIL.contextTokens, CEIL.maxOutputTokens], 'the ceilings are the file\'s');
    assert.deepEqual(j.out, [4096, CEIL.contextTokens, 2048, CEIL.contextTokens, CEIL.contextTokens], 'what the folder states (within the ceiling); the ceiling where it states nothing or cannot be read');
    assert.equal(j.stated, FILE.profiles.find(p => p.contextTokens != null)!.contextTokens, 'a profile that states a context keeps it'); assert.equal(j.id, empty!.key, 'the identity names its profile');
  });

  await provesAsync({ ...C, id: 'v6889.s4.g4.missingFeaturesLine_says_the_model_loaded_without_her_tools_for_that_profiles_health_and_nothing_for_another_profiles', sourceRef: 'TaiModelSettings.tsx missingFeaturesLine, localFeaturesOf' }, async () => {
    const f = (profile: string | null, over: Body = {}) => ({ profile, tools: false, prefixCache: null, prefillAbort: null, pictures: null, ...over }) as Parameters<typeof missingFeaturesLine>[0];
    const line = missingFeaturesLine(f(B.key), B.key); assert.ok(line, 'a line'); assert.ok(line!.startsWith(`${B.label} loaded without her tools`), line!); assert.match(line!, /\.$/);
    assert.equal(missingFeaturesLine(f(A.key), B.key), null, 'another profile\'s health says nothing for B'); assert.equal(missingFeaturesLine(f(null), B.key), null, 'a health that names no profile says nothing');
    assert.equal(missingFeaturesLine(f(B.key, { tools: true }), B.key), null, 'her tools on: nothing to say'); assert.equal(missingFeaturesLine(f(B.key, { tools: null }), B.key), null, 'not reported: not named');
    assert.equal(missingFeaturesLine(null, B.key), null);
    const more = missingFeaturesLine(f(B.key, { prefixCache: false, pictures: false }), B.key)!; assert.ok(more.includes('her tools') && more.includes('a kept start') && more.includes('pictures'), more);
    for (const p of FILE.profiles) { const l = missingFeaturesLine(f(p.key), p.key); assert.ok(l!.startsWith(`${p.label} loaded without her tools`), `${p.key}: ${l}`); }
  });
} finally {
  for (const c of children) { try { c.kill('SIGKILL'); } catch { /* gone */ } }
  for (const s of servers) s.close();
  if (realHome === undefined) delete process.env.HOME; else process.env.HOME = realHome;
  for (const h of homes) rmSync(h, { recursive: true, force: true });
}
finishEvidenceSuite('v6.8.8.9 s4 Gate G: any local model can take the seat; the service switches workers; a missing parser refuses her tools');
