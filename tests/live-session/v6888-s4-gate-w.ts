// v6.8.8.8 session 4, Gate W (W1 to W3): a command that is built can run. On Ty's real Mac the launcher's consent ledger refused
// media.play, apps.openURL and apps.browsers (added to LocAI Senses in session 3) while every test passed, because the stand-in
// Senses never asked the ledger. Real here: scripts/tai-native/consent.mjs capabilityFor and the ledger's authorize, native-operations.mjs
// (the one list), the Swift manifests (read as text), the stand-ins (fixture-senses.mjs obeysLedger, fixture-broker.mjs, fixture-shortcuts.mjs),
// the REAL launcher (createTaiServices over a local http server: the real /tai/native/invoke route, ledger and timers, the fixture broker
// obeying the ledger), the real dispatcher (capabilities/dispatch.ts), mac/commands.ts runMacCommands and its executors, the real
// ownerShortcuts / senses/shortcuts path, and the real calendar and reminder create paths. Stubbed: only the owner's own answers (the
// review card's yes, as in v6886-s2-gate-b-reminders.ts) and the clock (a fixed made-up one). Made-up titles and words. No model, no network
// beyond loopback, nothing touches a real Mac. $0.
// Proves: W1 the ledger asks nothing of apps and media for any operation they have (open, find, openURL, browsers; control, play) and
// refuses every other one; W2 the one list equals the Swift manifests both ways (module ids too), every stand-in twin's manifest is the list,
// every twin refuses what the ledger refuses in the ledger's words and never answers it, a seam is never a real operation, and the fixture
// broker as the real launcher reports it lists the same operations (with mail, apps and media in senses); W3 every kind of Mac command
// (open_app, media, play, shortcut, set_timer, cancel_timer, time_left, browser, add_event, add_reminder) runs from runMacCommands through
// the real dispatcher and the real launcher to the stand-in, with her exact line and the native call the launcher received, an operation
// the ledger refuses never reaches the stand-in, and a completeness proof fails, naming the kind, if a kind has no such test.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { readFileSync, readdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { createActivityStore } from '../../scripts/tai-store/activity.mjs';
import { capabilityFor } from '../../scripts/tai-native/consent.mjs';
import { NATIVE_OPERATIONS, LAUNCHER_STEPS, operationsOf, nativeOperationProblem } from '../../scripts/tai-native/native-operations.mjs';
import { createSensesTwins, obeysLedger, FIXTURE_LIBRARY } from '../../scripts/tai-native/fixture-senses.mjs';
import { MAC_COMMAND_KINDS, type MacCommand } from '../../src/utils/tai/mac/macCommand';
import { runMacCommands, resetMacCommandsForTests } from '../../src/utils/tai/mac/commands';
import { readWindow, typeInApp, pressInApp, setTypingChoice, setPressingChoice, resetAppHandsForTests } from '../../src/utils/tai/hands/appHands';
import { setNativeTransportForTests, nativeInvoke, nativeCapabilities, NativeCallError } from '../../src/utils/tai/nativeClient';
import { setTimersTransportForTests, timersNow, leftLine } from '../../src/utils/tai/standing/timers';
import { setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import { installCapabilityPhase2 } from '../../src/utils/tai/capabilities/phase2';
import { resetVerificationForTests } from '../../src/utils/tai/capabilities/verify';
import { resetActionStatesForTests } from '../../src/utils/tai/capabilities/actionState';
import { resetActionRecordsForTests } from '../../src/utils/tai/capabilities/actionRecords';
import { registerActionClaimTransport } from '../../src/utils/tai/capabilities/actionClaims';
import { resetPendingActivityForTests } from '../../src/utils/tai/capabilities/pendingActivity';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests, setShortcutApproval, setShortcutToolCard } from '../../src/utils/tai/shortcutPrefs';
import { discoverTaiShortcuts, resetOwnerShortcutsForTests, pendingShortcutQuestion } from '../../src/utils/tai/ownerShortcuts';
import { addEventFromWords, resetCalendarRequestsForTests } from '../../src/utils/tai/senses/calendarIntent';
import { addReminderFromWords } from '../../src/utils/tai/senses/reminderCreate';
import type { TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const NOW = new Date(2031, 0, 6, 9, 0, 0);   // a made-up fixed Monday morning (never today)
const SWIFT_DIRS = ['Senses', 'Voice', 'Browser', 'Vault', 'Shared'];   // v6.8.8.13 s1 (rule 19): LocAI Vault's manifest
const LIST = NATIVE_OPERATIONS as Record<string, readonly string[]>;

/* ── the Swift manifests, read as text: each BrokerModule class's id and its "operations": [ … ] ── */
const swift: Record<string, Array<{ file: string; ops: string[] }>> = {};
for (const dir of SWIFT_DIRS) for (const f of readdirSync(join('scripts/tai-native', dir)).filter(n => n.endsWith('.swift'))) {
  for (const part of readFileSync(join('scripts/tai-native', dir, f), 'utf8').split(/\n(?=(?:final )?class \w+\s*:\s*BrokerModule)/)) {
    if (!/^(?:final )?class \w+\s*:\s*BrokerModule/.test(part)) continue;
    const id = /let id = "(\w+)"/.exec(part)?.[1], ops = /"operations":\s*\[([^\]]*)\]/.exec(part)?.[1];
    assert.ok(id && ops !== undefined, `${dir}/${f}: a BrokerModule class has no readable id or operations`);
    (swift[id!] ??= []).push({ file: `${dir}/${f}`, ops: [...ops!.matchAll(/"(\w+)"/g)].map(m => m[1]!) });
  }
}

/* ── W1: the ledger asks nothing of apps and media for what they have, and refuses the rest ── */
proves({ ...C, id: 'v6888.s4.w1.apps_and_media_operations_need_nothing_from_the_ledger_and_any_other_is_refused', sourceRef: 'consent.mjs capabilityFor (apps, media); native-operations.mjs' }, () => {
  for (const [m, ops] of [['apps', ['open', 'find', 'openURL', 'browsers']], ['media', ['control', 'play', 'library']]] as const) for (const op of ops) assert.equal(capabilityFor(m, op), null, `${m}.${op} is a real operation and needs nothing from the ledger (the pill decides)`);
  assert.equal(capabilityFor('media', 'play'), null, 'OLD: media.play was refused on a real Mac'); assert.equal(capabilityFor('apps', 'openURL'), null, 'OLD: apps.openURL was refused'); assert.equal(capabilityFor('apps', 'browsers'), null, 'OLD: apps.browsers was refused');
  for (const op of ['quit', 'hide', 'close', 'terminate', 'kill', 'openApp', '']) assert.deepEqual(capabilityFor('apps', op), { refuse: `apps has no governed operation ${op}.` }, `apps ${op}`);
  for (const op of ['volume', 'eject', 'script', 'run', 'stop', 'Play']) assert.deepEqual(capabilityFor('media', op), { refuse: `media has no governed operation ${op}.` }, `media ${op}`);
  // v6.8.8.13 s1 (A1): LocAI Vault's operations are in the one list and no page reaches one
  for (const op of LIST.vault!) assert.deepEqual(capabilityFor('vault', op), { refuse: 'LocAI Vault answers the launcher only, never a page.' }, `vault ${op}`);
  assert.deepEqual(capabilityFor('toaster', 'pop'), { refuse: 'There is no native module toaster.' }, 'a module no Mac app has');
});

/* ── W2: one source ── */
proves({ ...C, id: 'v6888.s4.w2.the_one_list_equals_the_swift_manifests_both_ways', sourceRef: 'native-operations.mjs NATIVE_OPERATIONS; scripts/tai-native/{Senses,Voice,Browser,Vault,Shared}/*.swift manifests' }, () => {
  assert.ok(Object.keys(swift).length >= 20, 'the Swift sources were read');
  assert.deepEqual(Object.keys(swift).sort(), Object.keys(LIST).sort(), 'the module ids are the same set: a module only the Swift has, or only the list has');
  for (const [id, ops] of Object.entries(LIST)) {
    const all = new Set((swift[id] ?? []).flatMap(s => s.ops));
    for (const op of all) assert.ok(ops.includes(op), `Swift module ${id} (${swift[id]!.map(s => s.file).join(', ')}) has operation ${op}, and native-operations.mjs does not list it: add it there`);
    for (const op of ops) assert.ok(all.has(op), `native-operations.mjs lists ${id}.${op}, and no Swift manifest of ${id} has it: remove it from the list`);
  }
  // the launcher's own steps are never a Mac app's operation under these names, and the problem line is the ledger's words
  assert.equal(nativeOperationProblem('media', 'play'), null); assert.equal(nativeOperationProblem('files', 'saveMarkdown'), null, 'a launcher step the ledger decides'); assert.equal(nativeOperationProblem('imageSource', 'give'), null);
  assert.equal(nativeOperationProblem('media', 'volume'), 'media has no governed operation volume.'); assert.equal(nativeOperationProblem('nope', 'x'), 'There is no native module nope.');
  assert.deepEqual(Object.keys(LAUNCHER_STEPS).filter(m => LAUNCHER_STEPS[m as keyof typeof LAUNCHER_STEPS].some(op => LIST[m]?.includes(op))), [], 'a launcher step is not also a Mac operation');
});

const TWINS = createSensesTwins({ now: () => NOW.getTime() }) as unknown as Record<string, { manifest(): { id: string; operations: string[] }; invoke(call: unknown): unknown; seams: readonly string[] }>;
const REAL_OPS = Object.values(LIST).flat();
const MADE_UP = ['quit', 'delete', 'volume', 'recognizeTables', 'openApp', 'zzz-not-an-op'];

proves({ ...C, id: 'v6888.s4.w2.every_senses_twin_lists_the_one_lists_operations', sourceRef: 'fixture-senses.mjs createSensesTwins, obeysLedger' }, () => {
  const ids = Object.values(TWINS).map(t => t.manifest().id);
  assert.ok(ids.length >= 15 && ids.includes('apps') && ids.includes('media') && ids.includes('mail'), 'the twins include apps, media and mail');
  for (const [key, t] of Object.entries(TWINS)) { const m = t.manifest(); assert.deepEqual(m.operations, LIST[m.id], `twin ${key} (module ${m.id}): its manifest operations are the list's`); assert.deepEqual(t.seams, [], `twin ${key} has no seam`); }
});

await provesAsync({ ...C, id: 'v6888.s4.w2.a_twin_answers_an_operation_it_lacks_with_its_own_refusal_and_never_finishes', sourceRef: 'fixture-senses.mjs obeysLedger (an operation outside the list); the Swift modules\' own unknown-op words' }, async () => {
  let checked = 0;
  for (const t of Object.values(TWINS)) {
    const id = t.manifest().id;
    for (const op of MADE_UP) {
      if (LIST[id]!.includes(op)) continue;
      assert.ok(capabilityFor(id, op, {}) && typeof capabilityFor(id, op, {}) === 'object', `${id}.${op} is not a real operation: the ledger refuses it at the launcher`);
      const seen: unknown[] = [];
      await t.invoke({ op, args: {}, finish: () => seen.push('finished'), fail: (code: string, message: string, cls: string) => seen.push([code, message, cls]) });
      assert.equal(seen.length, 1, `twin ${id} on ${op}: answers exactly once`);
      assert.notEqual(seen[0], 'finished', `twin ${id} on ${op}: never finishes an operation it lacks`);
      assert.equal((seen[0] as string[])[0] === 'policy', false, `twin ${id} on ${op}: its own refusal, not the ledger's policy (the ledger refuses at the launcher)`); checked++;
    }
  }
  assert.ok(checked >= 40, `many refusals were exercised (${checked})`);
  const media = TWINS.media!, played: unknown[] = [];
  await media.invoke({ op: 'volume', args: { level: 100 }, finish: () => played.push('finished'), fail: (code: string) => played.push(code) });
  assert.equal(played.length, 1); assert.notEqual(played[0], 'finished', 'media volume is never completed by the twin');
});

await provesAsync({ ...C, id: 'v6888.s4.w2.a_twin_answers_an_operation_it_has_whose_arguments_the_ledger_refuses_with_policy', sourceRef: 'fixture-senses.mjs obeysLedger → consent.mjs capabilityFor (vision source, imageSource look source)' }, async () => {
  const cases: [string, string, Record<string, unknown>][] = [['vision', 'recognizeText', { source: 'elsewhere' }], ['vision', 'recognizeTable', { source: 'elsewhere' }], ['imageSource', 'look', { source: 'drop' }]];
  const twin = (id: string) => Object.values(TWINS).find(t => t.manifest().id === id)!;
  for (const [id, op, args] of cases) {
    const need = capabilityFor(id, op, args) as { refuse: string }; assert.ok(LIST[id]!.includes(op) && need?.refuse, `${id}.${op} is a real operation whose arguments the ledger refuses`);
    const seen: unknown[] = [];
    await twin(id).invoke({ op, args, finish: () => seen.push('finished'), fail: (code: string, message: string, cls: string) => seen.push([code, message, cls]) });
    assert.deepEqual(seen, [['policy', need.refuse, 'refused']], `twin ${id} on ${op} ${JSON.stringify(args)}: failed 'policy' with the ledger's exact words, and never finished`);
  }
  assert.equal((capabilityFor('vision', 'recognizeText', { source: 'elsewhere' }) as { refuse: string }).refuse, 'Unknown image source elsewhere.');
});

proves({ ...C, id: 'v6888.s4.w2.a_twin_can_never_complete_an_operation_outside_the_list', sourceRef: 'fixture-senses.mjs obeysLedger (finish becomes unknown-op)' }, () => {
  const made = { manifest: () => ({ id: 'media', version: '1', operations: [] as string[] }), invoke: (c: { finish(v: unknown): void }) => c.finish({ ran: true }) };
  const twin = obeysLedger(made, {}) as unknown as { invoke(c: unknown): void };
  const run = (op: string) => { const seen: unknown[] = []; twin.invoke({ op, args: {}, finish: (v: unknown) => seen.push(['finished', v]), fail: (code: string, message: string, cls: string) => seen.push(['failed', code, message, cls]) }); return seen; };
  assert.deepEqual(run('volume'), [['failed', 'unknown-op', 'media has no operation volume.', 'invalid']], 'a made-up twin that always finishes still cannot complete an operation outside the list');
  assert.deepEqual(run('control'), [['finished', { ran: true }]], 'an operation the module has (and the ledger lets through) passes to the twin');
});

proves({ ...C, id: 'v6888.s4.w2.a_seam_is_never_a_real_operation_and_the_ledger_refuses_it_through_the_launcher', sourceRef: 'fixture-senses.mjs obeysLedger (seams); consent.mjs capabilityFor' }, () => {
  const fake = (id: string) => ({ manifest: () => ({ id, version: '1', operations: [] as string[] }), invoke: () => undefined });
  assert.throws(() => obeysLedger(fake('voice'), { seams: ['start'] }), /start is a real operation, not a seam/, 'a real name cannot be a seam');
  assert.throws(() => obeysLedger(fake('browser'), { seams: ['simulate', 'open'] }), /open is a real operation, not a seam/);
  assert.throws(() => obeysLedger(fake('invented'), {}), /No Mac app has a module invented/);
  const twin = obeysLedger(fake('voice'), { seams: ['simulate'] }); assert.deepEqual(twin.seams, ['simulate']); assert.deepEqual(twin.manifest().operations, LIST.voice);
  assert.deepEqual(capabilityFor('voice', 'simulate'), { refuse: 'voice has no governed operation simulate.' }, 'the ledger refuses the voice seam: it stands for the owner speaking, never a call');
  assert.ok((capabilityFor('browser', 'fixture-owner-input') as { refuse: string }).refuse, 'the ledger refuses the browser seam (his own click on the page)');
});

/* ── the REAL launcher with the fixture broker (as v6886-s2-gate-b-reminders.ts realLauncher) ── */
async function realLauncher() {
  const env: Record<string, string> = { LOCAI_TAI_NATIVE_FIXTURE: '1' };
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => env[k], platform: 'linux' });
  const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
  server.keepAliveTimeout = 0; await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as { port: number }).port;
  const log: string[] = [], statuses: number[] = [];
  const direct = (path: string, init?: RequestInit) => fetch(`http://127.0.0.1:${port}${path}`, init);
  setNativeTransportForTests((async (input: string, init?: RequestInit) => {
    const path = String(input).replace(/^\/launcher/, '');
    if (path === '/tai/native/invoke' && init?.body) { const b = JSON.parse(String(init.body)) as { module: string; op: string }; log.push(`${b.module}.${b.op}`); }
    const r = await direct(path, init); if (path === '/tai/native/invoke') statuses.push(r.status); return r;
  }) as typeof fetch);
  setTimersTransportForTests(((input: string, init?: RequestInit) => direct(String(input).replace(/^\/launcher/, ''), init)) as typeof fetch);
  const ledger = (tai.native as unknown as { consent: { log(): Array<Record<string, unknown>> } }).consent;
  return { ledger, log, statuses, port, close: async () => { setNativeTransportForTests(null); setTimersTransportForTests(null); await tai.native.shutdown(); await new Promise<void>(r => server.close(() => r())); } };
}

const L = await realLauncher();
try {
  const caps = await nativeCapabilities(true);
  const senses = (caps as unknown as { apps: { senses: { modules: Array<{ id: string; operations: string[] }> } } }).apps.senses.modules;

  await provesAsync({ ...C, id: 'v6888.s4.w2.the_fixture_broker_as_the_real_launcher_reports_it_lists_the_one_lists_operations', sourceRef: 'fixture-broker.mjs FIXTURE_MODULES (obeysLedger) → launcher nativeCapabilities' }, async () => {
    assert.ok(senses.length >= 15, 'senses reported its modules');
    for (const m of senses) assert.deepEqual(m.operations, LIST[m.id], `senses module ${m.id}: operations as the list has them`);
    for (const id of ['apps', 'media', 'mail', 'hands', 'handsExecutor']) assert.ok(senses.some(m => m.id === id), `the fixture senses app registers ${id}, as LocAI Senses has it`);
    assert.deepEqual(senses.find(m => m.id === 'media')!.operations, [...NATIVE_OPERATIONS.media]);   // v6.8.8.9 s6 (rule 19, 22): the list LocAI holds (it gained 'state'), not a copy   // s9 (Y3, rule 19): media.library, his Music library's counts, whether a name is his and its top names (read-only) assert.deepEqual(senses.find(m => m.id === 'apps')!.operations, ['open', 'find', 'openURL', 'browsers']);
    const browserCaps = (caps as unknown as { apps: Record<string, { modules?: Array<{ id: string; operations: string[] }> }> }).apps.browser?.modules ?? [];
    for (const m of browserCaps) assert.deepEqual(m.operations, LIST[m.id], `browser app module ${m.id}`);
  });

  /* ── W3: every kind of Mac command, through the real route to the native boundary ── */
  const COVERED: Partial<Record<(typeof MAC_COMMAND_KINDS)[number], string>> = {};
  const covered = new Set<string>();   // browser counts only when both open and search passed
  const activity = createActivityStore({ dir: mkdtempSync(join(tmpdir(), 'locai-gatew-act-')) });
  let phase2Off: (() => void) | null = null;
  let liveCaps = caps;
  const inputs = (): ResolverInputs => ({ asOf: NOW.getTime(), native: liveCaps as never, consent: { capabilities: [] as never[] }, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true });
  const fresh = () => { phase2Off?.(); registerActionClaimTransport(null); resetDispatcherForTests(); resetVerificationForTests();
    phase2Off = installCapabilityPhase2({ append: async e => activity.append(e), event: async (id, k, d) => activity.event(id, k, d), duplicate: async (c, k, w) => activity.duplicate(c, k, w), remember: async () => null, sleep: async () => {} });
    resetShortcutPrefsForTests(); resetActionRecordsForTests(); resetPendingActivityForTests(); resetActionStatesForTests(); resetMacCommandsForTests(); resetOwnerShortcutsForTests(); resetCalendarRequestsForTests(); setDispatchInputsForTests(inputs); L.log.length = 0; };
  const ctx = (turn: string, sessionId = 's-w') => { const routes: Array<Record<string, any>> = [], said: string[] = []; const c = { turnIndex: 1, currentTurnId: turn, sessionId, onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: (t: string) => { said.push(t); } } as unknown as TaiResponderContext; return { c, routes, said }; };
  const approve = (async (q: { args: Record<string, unknown> }) => ({ approved: true, args: q.args })) as never;
  const natives = () => L.log.filter(x => !x.startsWith('notify.'));   // the timer's backup notification is the launcher's own, said where it is asserted
  const run = async (cmd: MacCommand, turn: string, deps = {}) => { const d = ctx(turn); const line = await runMacCommands([cmd], d.c, 'owner-intent', deps); assert.equal(d.said.join(''), line, 'she says exactly the returned line'); return { line, route: d.routes[d.routes.length - 1]!.macCommand as { kind: string; outcome: string } }; };
  const cover = (kind: (typeof MAC_COMMAND_KINDS)[number], id: string, part?: string) => { if (part) { covered.add(`${kind}:${part}`); if (kind === 'browser' && !(covered.has('browser:open') && covered.has('browser:search'))) return; } COVERED[kind] = id; };

  fresh();
  await provesAsync({ ...C, id: 'v6888.s4.w3.open_app_reaches_apps_open_and_she_says_it_is_open', sourceRef: 'runMacCommands open_app → dispatcher → /tai/native/invoke → ledger → apps.open' }, async () => {
    const r = await run({ kind: 'open_app', name: 'Music' }, 'w3-open');
    assert.deepEqual([r.route.kind, r.route.outcome], ['open_app', 'done']); assert.equal(r.line, 'Music is open.'); assert.deepEqual(natives(), ['apps.open']);
    cover('open_app', 'v6888.s4.w3.open_app_reaches_apps_open_and_she_says_it_is_open');
  });

  fresh();
  await provesAsync({ ...C, id: 'v6888.s4.w3.pause_reaches_media_control_and_she_says_paused', sourceRef: 'runMacCommands media → dispatcher → launcher → ledger → media.control' }, async () => {
    const r = await run({ kind: 'media', app: 'music', action: 'pause' }, 'w3-pause');
    assert.deepEqual([r.route.kind, r.route.outcome], ['media', 'done']); assert.equal(r.line, 'Paused Music.'); assert.deepEqual(natives(), ['media.control']);
    cover('media', 'v6888.s4.w3.pause_reaches_media_control_and_she_says_paused');
  });

  fresh();
  await provesAsync({ ...C, id: 'v6888.s4.w3.play_a_named_song_reaches_media_play_and_a_miss_opens_the_search', sourceRef: 'runMacCommands play → dispatcher → launcher → ledger → media.play (the twin library FIXTURE_LIBRARY)' }, async () => {
    const lib = FIXTURE_LIBRARY[0]!;
    const hit = await run({ kind: 'play', app: 'music', what: lib.title, whatIs: 'song' }, 'w3-play');
    assert.deepEqual([hit.route.kind, hit.route.outcome], ['play', 'done']); assert.equal(hit.line, `Playing “${lib.title}” by ${lib.artist} in Music.`); assert.deepEqual(natives(), ['media.play']);
    assert.equal(lib.title, 'Paper Lanterns'); assert.equal(lib.artist, 'The Quiet Harbors');
    L.log.length = 0;
    const miss = await run({ kind: 'play', app: 'music', what: 'Salt Meadow Hymns', whatIs: 'song' }, 'w3-play-miss');
    assert.equal(miss.route.outcome, 'not-done', 'T2 (v6.8.8.8 s6): a play that opened Music\'s search did not start, so it is not done'); assert.equal(miss.line, 'I couldn\'t start “Salt Meadow Hymns” myself, so I opened Music\'s search for it.'); assert.doesNotMatch(miss.line, /^Playing/); assert.deepEqual(natives(), ['media.play']);
    cover('play', 'v6888.s4.w3.play_a_named_song_reaches_media_play_and_a_miss_opens_the_search');
  });

  fresh();
  await provesAsync({ ...C, id: 'v6888.s4.w3.browser_open_reaches_apps_openurl_in_safari_and_a_search_in_the_browser_he_named', sourceRef: 'runMacCommands browser → dispatcher → launcher → ledger → apps.openURL' }, async () => {
    const open = await run({ kind: 'browser', browser: null, action: 'open', target: 'example.com', engine: null }, 'w3-browser-open');
    assert.deepEqual([open.route.kind, open.route.outcome], ['browser', 'done']); assert.equal(open.line, 'Opened example.com in Safari.'); assert.deepEqual(natives(), ['apps.openURL']); cover('browser', 'x', 'open');
    L.log.length = 0;
    const search = await run({ kind: 'browser', browser: 'Chrome', action: 'search', target: 'projectors', engine: null }, 'w3-browser-search');
    assert.equal(search.route.outcome, 'done'); assert.equal(search.line, 'Searched Google for “projectors” in Google Chrome.'); assert.deepEqual(natives(), ['apps.openURL']); cover('browser', 'v6888.s4.w3.browser_open_reaches_apps_openurl_in_safari_and_a_search_in_the_browser_he_named', 'search');
  });

  fresh();
  await provesAsync({ ...C, id: 'v6888.s4.w3.timers_set_time_left_and_cancel_run_on_the_launchers_timers', sourceRef: 'runMacCommands set_timer, time_left, cancel_timer → dispatcher timer.set, timer.cancel → /tai/standing/timer*' }, async () => {
    const none = await run({ kind: 'cancel_timer' }, 'w3-cancel-none'); assert.equal(none.line, 'No timer is running.'); assert.deepEqual(natives(), [], 'a timer is the launcher\'s own: no Mac app is asked');
    const set = await run({ kind: 'set_timer', ms: 30_000, amount: 30, unit: 'seconds', label: null }, 'w3-timer');
    assert.deepEqual([set.route.kind, set.route.outcome], ['set_timer', 'done']); assert.equal(set.line, 'Timer set for 30 seconds.'); assert.deepEqual(natives(), []);
    cover('set_timer', 'v6888.s4.w3.timers_set_time_left_and_cancel_run_on_the_launchers_timers');
    const t = timersNow(); assert.equal(t.length, 1, 'the launcher holds one timer'); assert.equal(t[0]!.endsAt - t[0]!.setAt, 30_000);
    const at = t[0]!.setAt, left = await run({ kind: 'time_left' }, 'w3-left', { now: () => at });
    assert.equal(left.route.outcome, 'done'); assert.equal(left.line, leftLine(timersNow(), at)); assert.equal(left.line, '30 seconds left on the timer.'); cover('time_left', 'v6888.s4.w3.timers_set_time_left_and_cancel_run_on_the_launchers_timers');
    const cancel = await run({ kind: 'cancel_timer' }, 'w3-cancel'); assert.deepEqual([cancel.route.kind, cancel.route.outcome], ['cancel_timer', 'done']); assert.equal(cancel.line, 'Cancelled the timer.'); assert.equal(timersNow().length, 0);
    cover('cancel_timer', 'v6888.s4.w3.timers_set_time_left_and_cancel_run_on_the_launchers_timers');
    const again = await run({ kind: 'cancel_timer' }, 'w3-cancel-again'); assert.equal(again.line, 'No timer is running.'); assert.equal(natives().length, 0);
  });

  fresh();
  await provesAsync({ ...C, id: 'v6888.s4.w3.a_shortcut_he_lets_run_freely_runs_through_senses_shortcuts_run', sourceRef: 'runMacCommands shortcut → ownerShortcuts.askOrRunShortcut → senses/shortcuts.ts → launcher → shortcuts.run (fixture-shortcuts.mjs)' }, async () => {
    const NAME = 'Morning Brief';   // a made-up name in the stand-in's TAI folder
    const listed = await discoverTaiShortcuts(); assert.equal(listed.ok, true); assert.ok(listed.fresh.includes(NAME), 'the stand-in lists it');
    liveCaps = await nativeCapabilities(true);
    // he approves it to run freely, and its card says it only looks something up (shortcutPrefs.ts shortcutRunsFreely)
    setShortcutApproval(NAME, 'free'); assert.equal(setShortcutToolCard(NAME, { input: 'none', output: 'text', effect: 'read' }), true); L.log.length = 0;
    const r = await run({ kind: 'shortcut', name: NAME, input: null }, 'w3-shortcut');
    assert.deepEqual([r.route.kind, r.route.outcome], ['shortcut', 'done']); assert.equal(r.line, 'Fixture output from Morning Brief. No input.'); assert.deepEqual(natives(), ['shortcuts.run']);
    // a shortcut with no card always asks first: her question, then his yes runs exactly it, once
    fresh(); await discoverTaiShortcuts(); liveCaps = await nativeCapabilities(true); setShortcutApproval('Log Water', 'free'); L.log.length = 0;
    const d = ctx('w3-shortcut-ask'), asked = await runMacCommands([{ kind: 'shortcut', name: 'Log Water', input: null }], d.c, 'owner-intent', {});
    assert.match(asked, /^Run Log Water with no input\? Say yes, or tap Run\.$/); assert.equal(d.routes[d.routes.length - 1]!.macCommand.outcome, 'asked'); assert.equal(pendingShortcutQuestion('s-w'), 'Log Water'); assert.deepEqual(natives(), [], 'asking reached nothing');
    cover('shortcut', 'v6888.s4.w3.a_shortcut_he_lets_run_freely_runs_through_senses_shortcuts_run');
  });

  fresh();
  await provesAsync({ ...C, id: 'v6888.s4.w3.add_event_asks_the_ledger_for_the_calendar_create_grant_and_writes_through_calendar_create', sourceRef: 'runMacCommands add_event → addEventFromWords → dispatcher sense.calendar.create → nativeConsentGrant(calendar-create) → launcher → calendar.create' }, async () => {
    await nativeInvoke('senses', 'calendar', 'requestAccess', {}); liveCaps = await nativeCapabilities(true); L.log.length = 0;
    const r = await run({ kind: 'add_event', said: 'Add dinner with Sam to my calendar tomorrow at 7 PM' }, 'w3-event', { addEvent: (said: string, c: TaiResponderContext) => addEventFromWords(said, c, { review: approve, now: () => NOW, verifyWaitMs: 4000 }) });
    assert.deepEqual([r.route.kind, r.route.outcome], ['add_event', 'done']); assert.match(r.line, /^Added “Dinner with Sam”/); assert.match(r.line, /7:00 PM/);
    assert.ok(natives().includes('calendar.create'), `the create reached the stand-in through the launcher (${natives().join(', ')})`); assert.equal(natives().filter(x => x === 'calendar.create').length, 1, 'once');
    cover('add_event', 'v6888.s4.w3.add_event_asks_the_ledger_for_the_calendar_create_grant_and_writes_through_calendar_create');
  });

  fresh();
  await provesAsync({ ...C, id: 'v6888.s4.w3.add_reminder_asks_the_ledger_for_the_reminders_create_grant_and_writes_through_reminders_create', sourceRef: 'runMacCommands add_reminder → addReminderFromWords → dispatcher sense.reminders.create → launcher → reminders.create' }, async () => {
    await nativeInvoke('senses', 'reminders', 'requestAccess', {}); liveCaps = await nativeCapabilities(true); L.log.length = 0;
    const r = await run({ kind: 'add_reminder', said: 'Remind me to call the venue tomorrow at 3 PM' }, 'w3-reminder', { addReminder: (said: string, c: TaiResponderContext) => addReminderFromWords(said, c, { review: approve, now: () => NOW, verifyWaitMs: 4000 }) });
    assert.deepEqual([r.route.kind, r.route.outcome], ['add_reminder', 'done']); assert.match(r.line, /^Made “Call the venue” in Home, due .*3:00 PM\. I read it back: it’s in Reminders\.$/);
    assert.equal(natives().filter(x => x === 'reminders.create').length, 1, `one create (${natives().join(', ')})`);
    cover('add_reminder', 'v6888.s4.w3.add_reminder_asks_the_ledger_for_the_reminders_create_grant_and_writes_through_reminders_create');
  });

  /* v6.8.8.8 s9 (H1, H2): the two kinds her hands in his apps add. read_window is not run as a command (the deep brain's tool reads
     it, turn/deepTools.ts): the read is hands.readFront through the launcher, which needs nothing from the ledger. type_text runs
     typeInApp: its acquire, insert and release each go through the ledger's hands-app-type grant (his pill on "On her own" here). */
  fresh();
  await provesAsync({ ...C, id: 'v6888.s4.w3.read_window_is_hands_read_front_through_the_launcher_and_a_command_never_runs_it', sourceRef: 'runMacCommands read_window → not-run; appHands.ts readWindow → /tai/native/invoke → ledger (no grant) → hands.readFront' }, async () => {
    const r = await run({ kind: 'read_window', app: null }, 'w3-read');
    assert.deepEqual([r.route.kind, r.route.outcome], ['read_window', 'not-run']); assert.deepEqual(natives(), [], 'a command never reads the window');
    const w = await readWindow('TextEdit');
    assert.equal(w.ok, true); assert.equal(w.ok && w.read.app, 'TextEdit'); assert.deepEqual(natives(), ['hands.readFront']);
    cover('read_window', 'v6888.s4.w3.read_window_is_hands_read_front_through_the_launcher_and_a_command_never_runs_it');
  });
  fresh();
  await provesAsync({ ...C, id: 'v6888.s4.w3.type_text_runs_the_typing_lease_through_the_launcher_with_its_own_grant_and_reads_it_back', sourceRef: 'runMacCommands type_text → typeInApp → handsExecutor.acquire/insert/release → ledger hands-app-type' }, async () => {
    resetAppHandsForTests(); setTypingChoice('free');
    const said = 'A made-up sentence for the gate.';
    const r = await run({ kind: 'type_text', app: 'TextEdit', text: said }, 'w3-type', { typeIn: (a: string | null, t: string, c: Record<string, unknown>) => typeInApp(a, t, c) });
    assert.deepEqual([r.route.kind, r.route.outcome], ['type_text', 'done']); assert.equal(r.line, 'Typed it in TextEdit.');
    assert.deepEqual(natives(), ['hands.target', 'handsExecutor.acquire', 'handsExecutor.insert', 'handsExecutor.release']);
    assert.equal(L.statuses.filter(x => x !== 200).length, 0, 'the launcher refused none of them');
    resetAppHandsForTests();
    cover('type_text', 'v6888.s4.w3.type_text_runs_the_typing_lease_through_the_launcher_with_its_own_grant_and_reads_it_back');
  });

  /* v6.8.8.8 s10 (H1, H2): press runs pressInApp: its acquire and its press each go through the ledger's hands-app-press grant
     (his pill on "On her own" here; a send would add its own card, proven in v6888-s10-gate-h.ts). */
  fresh();
  await provesAsync({ ...C, id: 'v6888.s4.w3.press_runs_the_press_lease_through_the_launcher_with_its_own_grant', sourceRef: 'runMacCommands press → pressInApp → hands.target, handsExecutor.acquire/press/release → ledger hands-app-press' }, async () => {
    resetAppHandsForTests(); setPressingChoice('free');
    const r = await run({ kind: 'press', app: 'Google Chrome', control: 'Next' }, 'w3-press', { pressIn: (a: string | null, c: string, x: Record<string, unknown>) => pressInApp(a, c, x) });
    assert.deepEqual([r.route.kind, r.route.outcome], ['press', 'done']); assert.equal(r.line, 'Pressed Next in Google Chrome. Harbour Lights (made-up title) is in front.');
    assert.deepEqual(natives(), ['hands.target', 'handsExecutor.acquire', 'handsExecutor.press', 'handsExecutor.release']);
    assert.equal(L.statuses.filter(x => x !== 200).length, 0, 'the launcher refused none of them');
    resetAppHandsForTests();
    cover('press', 'v6888.s4.w3.press_runs_the_press_lease_through_the_launcher_with_its_own_grant');
  });

  fresh();
  await provesAsync({ ...C, id: 'v6888.s4.w3.an_operation_the_ledger_refuses_is_refused_at_the_launcher_and_reaches_nothing', sourceRef: 'services.mjs /tai/native/invoke → consent.authorize → { code: policy } 403' }, async () => {
    L.statuses.length = 0;
    await assert.rejects(nativeInvoke('senses', 'media', 'volume', {}), (e: unknown) => e instanceof NativeCallError && e.code === 'policy' && e.message === 'media has no governed operation volume.', 'the ledger refuses it in its own words, with code policy');
    await assert.rejects(nativeInvoke('senses', 'apps', 'quit', { name: 'Music' }), (e: unknown) => e instanceof NativeCallError && e.code === 'policy' && /^apps has no governed operation quit\./.test(e.message));
    assert.deepEqual(L.statuses, [403, 403], 'both were refused with 403 at the launcher');
    const rows = L.ledger.log().filter(r => r.module === 'media' && r.op === 'volume'); assert.deepEqual(rows.map(r => r.action), ['refuse'], 'the ledger recorded the refusal and no use');
    assert.deepEqual(L.ledger.log().filter(r => r.module === 'apps' && r.op === 'quit').map(r => r.action), ['refuse']);
    const sent = await nativeInvoke<{ done: boolean }>('senses', 'media', 'control', { app: 'music', action: 'pause' }); assert.equal(sent.result.done, true, 'the same route answers a real operation');
  });

  /* ── completeness: every kind of Mac command has a proof above ── */
  proves({ ...C, id: 'v6888.s4.w3.every_mac_command_kind_has_a_test_through_the_real_launcher', sourceRef: 'macCommand.ts MAC_COMMAND_KINDS' }, () => {
    for (const kind of MAC_COMMAND_KINDS) assert.ok(COVERED[kind], `Mac command kind "${kind}" has no test that runs it through the real launcher (W3): add one in v6888-s4-gate-w.ts`);
    assert.deepEqual(Object.keys(COVERED).sort(), [...MAC_COMMAND_KINDS].sort(), 'no proof for a kind that does not exist, none missing');
    assert.ok(covered.has('browser:open') && covered.has('browser:search'), 'a browser is covered by both its open and its search');
  });
} finally { phase2OffAll(); await L.close(); }

function phase2OffAll() { setDispatchInputsForTests(null); resetDispatcherForTests(); }

finishEvidenceSuite('v6.8.8.8 session 4 Gate W — a command that is built can run (the ledger and every stand-in take their operations from one list; every Mac command through the real launcher)');
