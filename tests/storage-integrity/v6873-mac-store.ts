// v6.8.7.3 D3 — TAI's saved conversations and preferences live on the Mac, not in the browser. The production page
// modules (transcriptStore, lookMedia's substrate, the preference modules) against the production launcher store in a
// temp folder, reached through a stand-in for the launcher's HTTP routes. One-time import: copy, verify counts, then
// read from the Mac; the browser copy is left untouched and no longer written; clearing site data loses nothing.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createBrowserStore } from '../../scripts/tai-store/browser-store.mjs';
import { startMacStore, taiStoreOnMac, taiStoreAtomicUpdate, taiStoreGetStrict, resetMacStoreForTests } from '../../src/utils/tai/macStore';
import { detachMacPrefsForTests, taiPrefGet, taiPrefSet } from '../../src/utils/tai/prefsStore';
import { saveTaiTranscript, loadTaiTranscript, taiHistoryIndex, deleteTaiTranscripts } from '../../src/utils/tai/transcriptStore';
import { loadInterruptionPolicy, saveInterruptionPolicy } from '../../src/utils/tai/interruptionPolicy';
import { loadCloudPrefs, saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { idbClear, idbGetAll, idbPutStrict } from '../../src/utils/idb';
import { newTaiSession, reduceTaiSession, type TaiSessionEvent, type TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
/* v6.8.8.11 s5 (rule 19): the Local brain switch is gone; its saved value stays one of TIA's preferences and must still move with the rest. */
const BRAIN_PREF = 'locai:tai:local-brain:v1';
/** The launcher's /tai/store routes over the production store (the route guard and HTTP framing are the launcher's). */
function launcher(store: ReturnType<typeof createBrowserStore>, o: { down?: () => boolean; onUpdate?: () => void } = {}) {
  const calls: string[] = [];
  const fetch = (async (url: string, init?: { method?: string; body?: string }) => {
    if (o.down?.()) throw new TypeError('Failed to fetch');
    const path = String(url).replace('/launcher/tai/store/', ''), body = init?.body ? JSON.parse(init.body) : null;
    calls.push(path);
    const ok = (v: unknown) => ({ ok: true, status: 200, json: async () => v });
    try {
      if (path === 'status') return ok(store.status());
      if (path === 'prefs') return ok({ prefs: store.prefs() });
      if (path === 'kv/read') return ok({ values: store.readMany(body.keys) });
      if (path === 'kv/update') { o.onUpdate?.(); return ok(store.update(body.expect, body.writes)); }
      if (path === 'prefs/set') return ok(store.setPref(body.key, body.value));
      if (path === 'import') return ok(store.importFromBrowser(body));
      return { ok: false, status: 404, json: async () => ({ error: 'unknown' }) };
    } catch (e) { const c = (e as { code?: string }).code; return { ok: false, status: c === 'conflict' ? 409 : 422, json: async () => ({ error: String((e as Error).message), code: c }) }; }
  }) as never;
  return { fetch, calls };
}
function session(id: string, said: string): TaiSessionV1 {
  let s = newTaiSession({ sessionId: id, mode: 'qwen-text', at: Date.now() - 1000 });
  const send = (e: Record<string, unknown>) => { s = reduceTaiSession(s, { epoch: s.epoch, at: Date.now(), ...e } as TaiSessionEvent); };
  send({ type: 'session.requested', mode: 'qwen-text', egress: 'none' }); send({ type: 'session.connected' });
  send({ type: 'user.final', turnId: 'u1', text: said, source: 'typed' });
  send({ type: 'response.started', responseId: 'r1', source: 'qwen-local' }); send({ type: 'response.generated', responseId: 'r1', text: 'A reply.', cumulative: true }); send({ type: 'response.completed', responseId: 'r1', audible: false });
  return s;
}
const fresh = () => { resetMacStoreForTests(); detachMacPrefsForTests(); };

await provesAsync({ ...C, id: 'v6873.d3.import_once_verified_then_read_from_the_mac', sourceRef: 'macStore.startMacStore → browser-store.importFromBrowser (copy, verify counts) → transcriptStore / preference modules on the Mac' }, async () => {
  fresh(); await idbClear(); localStorage.clear();
  // Before this build: conversations in IndexedDB, preferences in localStorage.
  await saveTaiTranscript(session('tai-old-1', 'The first saved conversation.')); await saveTaiTranscript(session('tai-old-2', 'The second saved conversation.'));
  await idbPutStrict('tai:media:tai-old-1:abc123', new Blob([new Uint8Array([1, 2, 3, 4, 5])], { type: 'image/jpeg' }));
  await idbPutStrict('out:not-tais', 'someone else’s record');
  saveInterruptionPolicy('immediate'); taiPrefSet(BRAIN_PREF, 'qwen-first'); saveCloudPrefs({ autoEscalate: false });
  localStorage.setItem('locai:other:setting', 'stays in the browser');
  const browserRecords = (await idbGetAll('tai:transcript')).length + (await idbGetAll('tai:media:')).length;
  assert.equal(browserRecords, 4, 'two conversations, their index and one retained look image');

  const dir = mkdtempSync(join(tmpdir(), 'locai-store-')), store = createBrowserStore({ dir }), l = launcher(store);
  const started = await startMacStore({ fetch: l.fetch });
  assert.deepEqual(started, { onMac: true, imported: { prefs: 3, records: 4 }, verified: true }, 'copied, counts verified');
  assert.equal(taiStoreOnMac(), true); assert.equal(store.status().import.verified, true); assert.equal(store.status().records, 4); assert.equal(store.status().prefs, 3);
  assert.ok(!store.keys('').some((k: string) => k.startsWith('out:')), 'only TAI’s records were taken'); assert.equal(store.prefs()['locai:other:setting'], undefined);
  assert.equal(readdirSync(join(dir, 'kv')).length, 4);
  const image = await taiStoreGetStrict('tai:media:tai-old-1:abc123') as Blob;
  assert.equal(image.type, 'image/jpeg'); assert.deepEqual([...new Uint8Array(await image.arrayBuffer())], [1, 2, 3, 4, 5], 'a retained look image arrives byte for byte');

  // From here on the Mac side is read and written; the browser copy is left untouched and is no longer written.
  await saveTaiTranscript(session('tai-new-3', 'Saved after the move.'));
  saveInterruptionPolicy('conversational');
  assert.equal((await idbGetAll('tai:transcript')).length + (await idbGetAll('tai:media:')).length, browserRecords, 'the browser copy is no longer written');
  assert.equal(localStorage.getItem('locai.tai.interruptionPolicy.v1'), 'immediate', 'nor are the browser’s preferences');
  assert.equal(store.prefs()['locai.tai.interruptionPolicy.v1'], 'conversational');
  assert.deepEqual((await taiHistoryIndex()).entries.map(e => e.id).sort(), ['tai-new-3', 'tai-old-1', 'tai-old-2']);

  // Clearing site data must not lose a conversation or a setting.
  await idbClear(); localStorage.clear(); fresh();
  assert.equal(taiPrefGet(BRAIN_PREF), null, 'a cleared browser alone knows nothing');
  const again = await startMacStore({ fetch: l.fetch });
  assert.deepEqual(again, { onMac: true }, 'already imported: nothing is copied again');
  assert.equal(taiPrefGet(BRAIN_PREF), 'qwen-first'); assert.equal(loadInterruptionPolicy(), 'conversational'); assert.equal(loadCloudPrefs().autoEscalate, false);
  assert.equal((await loadTaiTranscript('tai-old-1'))?.session.turns[0]?.role === 'user' && (await loadTaiTranscript('tai-old-1'))!.session.turns[0]!.role === 'user', true);
  assert.equal(((await loadTaiTranscript('tai-new-3'))!.session.turns[0] as { text: string }).text, 'Saved after the move.');
  assert.equal((await taiHistoryIndex()).entries.length, 3, 'every conversation is still there');
  // Retention and deletion keep working on the Mac side (a delete removes the file).
  await deleteTaiTranscripts(['tai-old-2']);
  assert.equal(await loadTaiTranscript('tai-old-2'), null); assert.ok(!store.keys('tai:transcript').some((k: string) => k.endsWith('tai-old-2')));
});

await provesAsync({ ...C, id: 'v6873.d3.atomic_updates_and_an_unreachable_mac_store', sourceRef: 'macStore.taiStoreAtomicUpdate (compare-and-swap, retried) ; startMacStore fallback to the browser copy' }, async () => {
  fresh(); await idbClear(); localStorage.clear();
  const store = createBrowserStore({ dir: mkdtempSync(join(tmpdir(), 'locai-store-')) });
  let raced = false;
  const l = launcher(store, { onUpdate: () => { if (!raced) { raced = true; store.update({}, { 'tai:transcripts:index:v1': { kind: 'text', value: 'written-by-another-tab' } }); } } });
  assert.equal((await startMacStore({ fetch: l.fetch })).onMac, true);
  const seen: Array<string | undefined> = [];
  await taiStoreAtomicUpdate(['tai:transcripts:index:v1'], v => { seen.push(v['tai:transcripts:index:v1'] as string | undefined); return { 'tai:transcripts:index:v1': `${v['tai:transcripts:index:v1'] ?? ''}+mine` }; });
  assert.deepEqual(seen, [undefined, 'written-by-another-tab'], 'a write that lost the race is decided again from the new value');
  assert.equal(await taiStoreGetStrict('tai:transcripts:index:v1'), 'written-by-another-tab+mine');
  // Ty's 11-22 ruling (v6.8.8 decision 6): what she shows or says reads TIA.
  assert.throws(() => store.update({}, { 'out:not-tais': { kind: 'text', value: 'x' } }), /Not one of TIA’s records/);
  assert.throws(() => store.setPref('locai:other:setting', 'x'), /Not one of TIA’s preferences/);
  // No launcher: TAI keeps using the browser copy and says so; nothing is lost and nothing throws.
  fresh(); taiPrefSet(BRAIN_PREF, 'apple-first');
  const down = await startMacStore({ fetch: launcher(store, { down: () => true }).fetch });
  assert.equal(down.onMac, false); assert.match(down.reason!, /not reachable .* using the browser copy for now/);
  assert.equal(taiStoreOnMac(), false); assert.equal(taiPrefGet(BRAIN_PREF), 'apple-first');
  await saveTaiTranscript(session('tai-offline', 'Saved in the browser while the Mac store is away.'));
  assert.equal((await taiHistoryIndex()).entries[0]?.id, 'tai-offline');
  fresh();
});

finishEvidenceSuite('v6.8.7.3 D3 — transcripts and TAI’s preferences on the Mac: one-time verified import, compare-and-swap writes, nothing lost when site data is cleared');
