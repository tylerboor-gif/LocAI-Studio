// v6.8.8.13 session 3, Gate A1: what was still in the browser is kept on the Mac: her findings, meeting minutes and five of his
// choices. Real here: the page's modules (macStore.ts, prefsStore.ts, analyst/store.ts, scribe/minutesDelivery.ts, the five choices'
// own readers, cloudPrefs.ts) over the launcher's real store (scripts/tai-store/browser-store.mjs) in temporary folders. Stand-ins:
// the launcher's HTTP routes are an in-process fetch (it can be away, lose a copy, or let another writer in first), the browser is
// the test harness (fake-indexeddb, an in-memory localStorage), and TIA Home is this process with indexedDB taken away. The clock is
// moved only where a copy must count as old. Made-up words. No network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { existsSync, mkdtempSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createBrowserStore } from '../../scripts/tai-store/browser-store.mjs';
import { startMacStore, taiStoreOnMac, recordOnMac, resetMacStoreForTests } from '../../src/utils/tai/macStore';
import { detachMacPrefsForTests, taiPrefGet, taiPrefSet, taiPrefChangedElsewhere } from '../../src/utils/tai/prefsStore';
import { writeFinding, dismissFinding, findingsNow, loadAnalyst, setAnalystBackingForTests } from '../../src/utils/tai/analyst/store';
import type { Finding } from '../../src/utils/tai/analyst/finding';
import { MINUTES_INDEX, minutesKey, loadMinutesIndex, loadMinutes, deliverMinutes, resetMinutesDeliveryForTests } from '../../src/utils/tai/scribe/minutesDelivery';
import { DEEP_BRAIN_KEY, LOCAL_MODEL_KEY, localModelKeyNow } from '../../src/utils/tai/localModels';
import { loadDeepBrain, saveDeepBrain, deepBrainRevision } from '../../src/utils/tai/brains/deepSeat';
import { qwenToolsOn, setQwenTools, toolsKeyOf } from '../../src/utils/tai/brains/localSeat';
import { localListensOn, setLocalListens } from '../../src/utils/tai/heard';
import { commandKindsNow, setCommandKind, resetCommandKindsForTests } from '../../src/utils/tai/router/commandRead';
import { loadCloudPrefs, saveCloudPrefs, subscribeCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { CLOUD_PREFS_KEY, ZERO_EGRESS_ON, zeroEgressReader } from '../../scripts/zero-egress.mjs';
import { idbClear, idbGet, idbPutStrict } from '../../src/utils/idb';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const KINDS = 'locai.tai.commandReadKinds', MODEL = 'qwen3.5-4b';
// v6.9.1 s1 (rule 19): the command read's kinds are kept under a new key, and what the old one held is not carried over (the old
// choice is still one of the five copied). What he lights now is kept on the Mac under KINDS_NOW.
const KINDS_NOW = 'locai.tai.commandReadKinds.v2';
const TOOLS = toolsKeyOf(MODEL), LISTENS = `locai:tai:local-listens:${MODEL}:v1`;
const CHOICES: Record<string, string> = { [DEEP_BRAIN_KEY]: 'qwen', [LOCAL_MODEL_KEY]: MODEL, [TOOLS]: 'on', [LISTENS]: 'on', [KINDS]: '["timer"]' };

type Store = ReturnType<typeof createBrowserStore>;
type Way = { down?: boolean; lose?: (body: any) => any; before?: () => void };
/** The launcher's /tai/store routes over the production store. */
function launcher(store: Store, way: Way = {}) {
  const calls: Array<{ path: string; body: any }> = [];
  const fetch = (async (url: string, init?: { body?: string }) => {
    if (way.down) throw new TypeError('Failed to fetch');
    const path = String(url).replace('/launcher/tai/store/', ''); let body = init?.body ? JSON.parse(init.body) : null;
    calls.push({ path, body });
    const ok = (v: unknown) => ({ ok: true, status: 200, json: async () => v });
    try {
      if (path === 'status') return ok(store.status());
      if (path === 'prefs') return ok({ prefs: store.prefs() });
      if (path === 'kv/read') return ok({ values: store.readMany(body.keys) });
      if (path === 'kv/update') { const b = way.before; way.before = undefined; b?.(); return ok(store.update(body.expect, body.writes)); }
      if (path === 'prefs/set') return ok(store.setPref(body.key, body.value));
      if (path === 'import') return ok(store.importFromBrowser(way.lose ? way.lose(body) : body));
      return { ok: false, status: 404, json: async () => ({ error: 'unknown' }) };
    } catch (e) { const c = (e as { code?: string }).code; return { ok: false, status: c === 'conflict' ? 409 : 422, json: async () => ({ error: String((e as Error).message), code: c }) }; }
  }) as never;
  return { fetch, calls, way };
}
const newStore = () => { const dir = mkdtempSync(join(tmpdir(), 'locai-mac-stores-')); return { dir, store: createBrowserStore({ dir }) }; };
/** The first copy was made in an earlier build: the store is verified, with none of the later sets. */
const earlier = (store: Store) => { assert.equal(store.importFromBrowser({ finish: { prefKeys: [], recordKeys: [] } }).verified, true); };
const restart = () => { resetMacStoreForTests(); detachMacPrefsForTests(); setAnalystBackingForTests(null); resetMinutesDeliveryForTests(); };
const clean = async () => { restart(); await idbClear(); localStorage.clear(); resetCommandKindsForTests(); };
const settle = () => new Promise(r => setTimeout(r, 30));
/** As TIA Home is: a process with no indexedDB. */
async function withNoIndexedDb<T>(f: () => Promise<T>): Promise<T> {
  const g = globalThis as { indexedDB?: unknown }, was = g.indexedDB; delete g.indexedDB;
  try { return await f(); } finally { g.indexedDB = was; }
}

const finding = (id: string, about: string, at = 1000): Finding => ({ id, subject: 'cleanup', kind: 'housekeeping', code: 'stale', about, createdAt: at, state: 'open', title: `Made up ${id}`, summary: `Made up: ${id}`,
  evidence: [{ kind: 'issue', ref: id }], actions: ['dismiss'] });
const onMac = (store: Store) => JSON.parse(store.read('tai:analyst:v1').value as string) as { findings: Finding[]; dismissed: string[] };
const ids = (l: readonly Finding[]) => l.map(f => f.id).sort();
const analystRecord = (fs: Finding[], dismissed: string[] = []) => JSON.stringify({ findings: fs, dismissed, judged: {}, lastCleanupAt: null });
const meeting = (id: string) => ({ version: 1 as const, id, meetingId: id, title: `Made-up meeting ${id}`, startedAt: 1_700_000_000_000, endedAt: 1_700_000_600_000, durationSec: 600, mic: null, summary: 'Made up.', decisions: [], actionItems: [], openQuestions: [], gaps: [],
  provenance: { transcriptId: id, transcriptRetentionDays: 7, brains: [], rolling: { notes: 0, brain: 'apple', failures: 0 }, final: 'rolling', cloudPolish: 'off', ungrounded: { who: 0, when: 0 }, notes: [] } } as never);
const minutesIndex = (id: string) => JSON.stringify({ version: 1, records: [{ id, meetingId: id, title: `Made-up meeting ${id}`, startedAt: 1, sessionId: null, projectId: null, projectName: null, fileId: null, notes: null, savedAt: 2 }] });

async function seedBrowser() {
  await idbPutStrict('tai:analyst:v1', analystRecord([finding('old-1', 'a')], ['never-again']));
  await idbPutStrict(MINUTES_INDEX, minutesIndex('m-old'));
  await idbPutStrict(minutesKey('m-old'), JSON.stringify(meeting('m-old')));
  for (const [k, v] of Object.entries(CHOICES)) localStorage.setItem(k, v);
}

await provesAsync({ ...C, id: 'v68813.s3.a1.findings_minutes_and_five_choices_are_copied_once_then_the_mac_is_read_and_written', sourceRef: 'macStore.startMacStore/importLate → browser-store.importFromBrowser(set); analyst/store.ts; minutesDelivery.ts; the choices’ readers' }, async () => {
  await clean(); await seedBrowser();
  const { dir, store } = newStore(); earlier(store);
  const l = launcher(store), started = await startMacStore({ fetch: l.fetch });
  assert.deepEqual(started, { onMac: true });
  const status = store.status().import as { sets: Record<string, { verified: boolean; records: number; prefs: number }> };
  assert.deepEqual(Object.keys(status.sets).sort(), ['analyst', 'choices', 'minutes']);
  assert.ok(Object.values(status.sets).every(s => s.verified)); assert.equal(status.sets.minutes!.records, 2); assert.equal(status.sets.analyst!.records, 1); assert.equal(status.sets.choices!.prefs, 5);
  for (const k of ['tai:analyst:v1', MINUTES_INDEX, minutesKey('m-old')]) assert.equal(recordOnMac(k), true, k);

  // read from the Mac: clearing the browser loses nothing
  const browserAnalyst = await idbGet('tai:analyst:v1'); await idbClear(); localStorage.clear(); resetCommandKindsForTests();
  restart(); const again = await startMacStore({ fetch: l.fetch }); assert.deepEqual(again, { onMac: true });
  assert.deepEqual(ids((await loadAnalyst()).findings), ['old-1']);
  assert.deepEqual((await loadMinutesIndex()).map(r => r.id), ['m-old']); assert.equal((await loadMinutes('m-old'))?.title, 'Made-up meeting m-old');
  assert.equal(taiPrefGet(DEEP_BRAIN_KEY), 'qwen'); assert.equal(loadDeepBrain(), 'qwen'); assert.equal(localModelKeyNow(), MODEL);
  assert.equal(qwenToolsOn(MODEL), true); assert.equal(localListensOn(MODEL), true); assert.deepEqual([...commandKindsNow()], [], 'v6.9.1 s1: the old key’s kinds are not read');
  assert.equal(l.calls.filter(c => c.path === 'import' && c.body.set).length, 6, 'each kind copied once: three record calls and three closing calls, none again');

  // written to the Mac, and only there
  assert.equal(await writeFinding(finding('new-2', 'b')), true);
  await deliverMinutes(meeting('m-new'));
  setQwenTools(false, MODEL); setLocalListens(false, MODEL); saveDeepBrain('pcc'); setCommandKind('timer', true); setCommandKind('play', true); await settle();
  assert.deepEqual(ids(onMac(store).findings), ['new-2', 'old-1']);
  assert.ok((JSON.parse(store.read(MINUTES_INDEX).value as string).records as Array<{ id: string }>).some(r => r.id === 'm-new')); assert.equal(store.read(minutesKey('m-new')).found, true);
  assert.equal(store.prefs()[TOOLS], undefined); assert.equal(store.prefs()[LISTENS], undefined); assert.equal(store.prefs()[DEEP_BRAIN_KEY], 'pcc'); assert.deepEqual(JSON.parse(store.prefs()[KINDS_NOW]!), ['play', 'timer']); assert.equal(localStorage.getItem(KINDS_NOW), null, 'on the Mac only');
  assert.ok(!await idbGet('tai:analyst:v1'), 'the browser is no longer written'); assert.ok(!await idbGet(minutesKey('m-new')));
  assert.equal(localStorage.getItem(DEEP_BRAIN_KEY), null); assert.ok(browserAnalyst);

  // 0700 folders, 0600 files
  const mode = (p: string) => statSync(p).mode & 0o777;
  assert.equal(mode(dir), 0o700); assert.equal(mode(join(dir, 'kv')), 0o700);
  for (const f of ['import.json', 'prefs.json', 'kv-index.json']) assert.equal(mode(join(dir, f)), 0o600, f);
  for (const f of readdirSync(join(dir, 'kv'))) assert.equal(mode(join(dir, 'kv', f)), 0o600, f);
});

await provesAsync({ ...C, id: 'v68813.s3.a1.his_browser_choice_wins_over_an_older_one_on_the_mac', sourceRef: 'browser-store.importFromBrowser set=choices' }, async () => {
  await clean(); await seedBrowser();
  const { store } = newStore(); earlier(store); store.setPref(DEEP_BRAIN_KEY, 'pcc'); store.setPref(TOOLS, 'on'); localStorage.removeItem(TOOLS);
  await startMacStore({ fetch: launcher(store).fetch });
  assert.equal(store.prefs()[DEEP_BRAIN_KEY], 'qwen'); assert.equal(loadDeepBrain(), 'qwen');
  // a second start does not copy the browser’s again over what he chose since
  saveDeepBrain('pcc'); await settle(); restart(); await startMacStore({ fetch: launcher(store).fetch });
  assert.equal(loadDeepBrain(), 'pcc'); assert.equal(store.prefs()[DEEP_BRAIN_KEY], 'pcc');
});

await provesAsync({ ...C, id: 'v68813.s3.a1.a_copy_that_does_not_verify_leaves_that_kind_in_the_browser_and_the_others_go_on', sourceRef: 'macStore.importLate; recordOnMac' }, async () => {
  await clean(); await seedBrowser();
  const { store } = newStore(); earlier(store); store.setPref(DEEP_BRAIN_KEY, 'pcc');
  const lose = (b: any) => (b.set === 'analyst' && b.kv ? { set: b.set } : b.set === 'choices' ? { ...b, prefs: {} } : b);
  const started = await startMacStore({ fetch: launcher(store, { lose }).fetch });
  assert.deepEqual(started.stillInBrowser?.sort(), ['analyst', 'choices']); assert.equal(started.onMac, true);
  assert.equal(recordOnMac('tai:analyst:v1'), false); assert.equal(recordOnMac(MINUTES_INDEX), true);
  assert.equal(await writeFinding(finding('new-2', 'b')), true);
  assert.deepEqual(ids(JSON.parse(await idbGet('tai:analyst:v1') as string).findings), ['new-2', 'old-1']); assert.equal(store.read('tai:analyst:v1').found, false);
  assert.equal(loadDeepBrain(), 'qwen', 'the choices read as he made them'); assert.equal(qwenToolsOn(MODEL), true); assert.equal(localListensOn(MODEL), true);
});

await provesAsync({ ...C, id: 'v68813.s3.a1.a_choice_made_while_the_choices_copy_had_not_verified_stands_at_the_next_start', sourceRef: 'macStore.startMacStore (stillInBrowser choices) → prefsStore.taiPrefSet → browser-store.importFromBrowser set=choices' }, async () => {
  await clean(); await seedBrowser();
  const { store } = newStore(); earlier(store);
  await startMacStore({ fetch: launcher(store, { lose: b => (b.set === 'choices' ? { ...b, prefs: {} } : b) }).fetch });
  assert.equal(loadDeepBrain(), 'qwen');
  saveDeepBrain('pcc'); await settle();   // he chooses again in this session
  restart(); await startMacStore({ fetch: launcher(store).fetch });   // the next start: the copy succeeds
  assert.equal(loadDeepBrain(), 'pcc', 'his newer choice');
});

await provesAsync({ ...C, id: 'v68813.s3.a1.two_writers_of_findings_lose_neither_and_a_dismissed_one_stays_dismissed', sourceRef: 'analyst/store.ts commit (read–change–write at that moment)' }, async () => {
  await clean();
  const { store } = newStore(); earlier(store);
  const l = launcher(store); await startMacStore({ fetch: l.fetch });
  await writeFinding(finding('a-1', 'a'));
  const other = (change: (s: ReturnType<typeof onMac>) => void) => { const s = onMac(store), rev = store.read('tai:analyst:v1').rev; change(s); store.update({ 'tai:analyst:v1': rev }, { 'tai:analyst:v1': { kind: 'text', value: JSON.stringify(s) } }); };
  other(s => { s.findings.push(finding('other-1', 'o')); });   // TIA Home writes while this window holds an older copy
  await writeFinding(finding('a-2', 'b'));
  assert.deepEqual(ids(onMac(store).findings), ['a-1', 'a-2', 'other-1']); assert.deepEqual(ids(findingsNow()), ['a-1', 'a-2', 'other-1']);
  l.way.before = () => other(s => { s.findings.push(finding('other-2', 'p')); });   // and between this one's read and write
  await writeFinding(finding('a-3', 'c'));
  assert.deepEqual(ids(onMac(store).findings), ['a-1', 'a-2', 'a-3', 'other-1', 'other-2']);
  other(s => { s.findings = s.findings.map(f => f.id === 'a-1' ? { ...f, state: 'dismissed' as const } : f); s.dismissed.push('a-1', 'gone-before-seen'); });
  await writeFinding(finding('gone-before-seen', 'q'));
  assert.ok(!onMac(store).findings.some(f => f.id === 'gone-before-seen'), 'dismissed by the other: not written again');
  assert.equal(onMac(store).findings.find(f => f.id === 'a-1')!.state, 'dismissed', 'this one’s older copy does not reopen it');
  await dismissFinding('a-2'); assert.equal(await writeFinding(finding('a-2', 'b')), false); assert.ok(onMac(store).dismissed.includes('a-2'));
});

await provesAsync({ ...C, id: 'v68813.s3.a1.a_change_made_while_the_launcher_is_away_is_kept_and_saved_with_the_next_one', sourceRef: 'analyst/store.ts unsaved' }, async () => {
  await clean();
  const { store } = newStore(); earlier(store);
  const l = launcher(store); await startMacStore({ fetch: l.fetch });
  await writeFinding(finding('a-1', 'a'));
  l.way.down = true;
  await writeFinding(finding('away-1', 'b')); await dismissFinding('a-1');
  assert.deepEqual(ids(findingsNow()), ['a-1', 'away-1']); assert.deepEqual(ids(onMac(store).findings), ['a-1']);
  l.way.down = false;
  await writeFinding(finding('a-2', 'c'));
  assert.deepEqual(ids(onMac(store).findings), ['a-1', 'a-2', 'away-1']); assert.ok(onMac(store).dismissed.includes('a-1'));
});

await provesAsync({ ...C, id: 'v68813.s3.a1.an_unsaved_dismissal_is_not_undone_when_the_stored_copy_is_read_again', sourceRef: 'analyst/store.ts loadAnalyst after FRESH_MS' }, async () => {
  await clean();
  const { store } = newStore(); earlier(store);
  const l = launcher(store); await startMacStore({ fetch: l.fetch });
  await writeFinding(finding('a-1', 'a'));
  l.way.down = true; await dismissFinding('a-1'); l.way.down = false;
  const realNow = Date.now; Date.now = () => realNow() + 60_000;
  try { assert.equal((await loadAnalyst()).findings.find(f => f.id === 'a-1')?.state, 'dismissed'); } finally { Date.now = realNow; }
});

await provesAsync({ ...C, id: 'v68813.s3.a1.a_process_with_no_indexeddb_imports_nothing_and_says_what_is_still_in_the_browser', sourceRef: 'macStore.startMacStore in TIA Home' }, async () => {
  await clean();
  const { store } = newStore(); earlier(store);
  const l = launcher(store), started = await withNoIndexedDb(() => startMacStore({ fetch: l.fetch }));
  assert.deepEqual(started.stillInBrowser, ['minutes', 'analyst', 'choices']); assert.equal(l.calls.filter(c => c.path === 'import').length, 0);
  assert.equal((store.status().import as { sets?: unknown }).sets, undefined);
});

await provesAsync({ ...C, id: 'v68813.s3.a1.tia_home_on_an_empty_store_copies_nothing_and_the_window_then_brings_his_settings', sourceRef: 'macStore.startMacStore needsWindow (no import posted before a window has made the first copy)' }, async () => {
  await clean(); await seedBrowser();
  localStorage.setItem(CLOUD_PREFS_KEY, JSON.stringify({ zeroEgress: true }));
  const { dir, store } = newStore(), why = () => zeroEgressReader(() => store.prefs())();
  const home = launcher(store), first = await withNoIndexedDb(() => startMacStore({ fetch: home.fetch }));
  assert.equal(first.onMac, false); assert.equal(first.needsWindow, true); assert.equal(taiStoreOnMac(), false);
  assert.deepEqual(home.calls.map(c => c.path), ['status'], 'nothing is posted');
  assert.equal(store.status().import, null); assert.equal(existsSync(join(dir, 'import.json')), false);
  restart(); const window_ = await startMacStore({ fetch: launcher(store).fetch });
  assert.equal(window_.onMac, true); assert.equal(window_.verified, true); assert.equal((store.status().import as { verified?: boolean }).verified, true);
  assert.equal(why(), ZERO_EGRESS_ON, 'the launcher reads his Zero-egress'); assert.equal(loadCloudPrefs().zeroEgress, true); assert.equal(store.prefs()[DEEP_BRAIN_KEY], 'qwen');
});

await provesAsync({ ...C, id: 'v68813.s3.a1.tia_home_does_not_cost_him_findings_that_are_still_in_the_browser', sourceRef: 'macStore.startMacStore: with no indexedDB, minutes and analyst count as on the Mac though their copy never verified' }, async () => {
  await clean(); await seedBrowser();
  const { store } = newStore(); earlier(store);
  // a window: the choices copy verified, the findings copy did not
  const first = await startMacStore({ fetch: launcher(store, { lose: b => (b.set === 'analyst' && b.kv ? { set: b.set } : b) }).fetch });
  assert.deepEqual(first.stillInBrowser, ['analyst']);
  // the window closes; TIA Home starts, and if it takes her, writes a finding
  restart();
  await withNoIndexedDb(async () => {
    const home = await startMacStore({ fetch: launcher(store).fetch });
    if (home.onMac && !home.stillInBrowser?.length) await writeFinding(finding('from-home', 'h'));
  });
  // the next window makes the copy
  restart(); await startMacStore({ fetch: launcher(store).fetch });
  const now = await loadAnalyst();
  assert.ok(now.findings.some(f => f.id === 'old-1'), `his finding from the browser is still there (has: ${ids(now.findings).join(', ')})`);
  assert.ok(now.dismissed.includes('never-again'), 'and what he dismissed stays dismissed');
});

await provesAsync({ ...C, id: 'v68813.s3.a1.a_choice_changed_elsewhere_reaches_the_readers_here', sourceRef: 'prefsStore.taiPrefChangedElsewhere → deepSeat, commandRead, cloudPrefs' }, async () => {
  await clean(); await seedBrowser();
  const { store } = newStore(); earlier(store); store.setPref(KINDS_NOW, '["timer"]');
  const l = launcher(store); await startMacStore({ fetch: l.fetch });
  assert.deepEqual([...commandKindsNow()], ['timer'], 'read again once the Mac’s copy is there');
  const before = deepBrainRevision(); let told = 0; const off = subscribeCloudPrefs(() => { told++; });
  l.calls.length = 0;
  taiPrefChangedElsewhere(DEEP_BRAIN_KEY, 'pcc'); taiPrefChangedElsewhere(KINDS_NOW, '["reminder"]'); taiPrefChangedElsewhere(CLOUD_PREFS_KEY, JSON.stringify({ zeroEgress: true }));
  assert.equal(loadDeepBrain(), 'pcc'); assert.ok(deepBrainRevision() > before); assert.deepEqual([...commandKindsNow()], ['reminder']); assert.equal(loadCloudPrefs().zeroEgress, true); assert.ok(told > 0);
  await settle(); assert.equal(l.calls.length, 0, 'nothing is sent back'); off();
  // with no localStorage at all, the Mac's copy is still honoured (Zero-egress must not read as off)
  const g = globalThis as { localStorage?: Storage }, was = g.localStorage; delete g.localStorage;
  try { assert.equal(loadCloudPrefs().zeroEgress, true); saveCloudPrefs({ zeroEgress: false }); assert.equal(loadCloudPrefs().zeroEgress, false); saveCloudPrefs({ zeroEgress: true }); assert.equal(loadCloudPrefs().zeroEgress, true); assert.equal(taiStoreOnMac(), true); }
  finally { g.localStorage = was; }
});

restart();
finishEvidenceSuite('v6.8.8.13 s3 Gate A1 — findings, minutes and five choices on the Mac');
