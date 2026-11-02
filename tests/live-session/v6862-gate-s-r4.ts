// v6.8.6.2 Gate S Round 4 final correction FINAL-01 (owner Mac results of 9fea995): verified-memory recall carries LocAI's
// own action provenance (the verified record, its Activity outcome, later stopped repeats), so a declined repeat cannot read
// as "nothing was saved". Fixtures and the real launcher stores; $0. This proves the context TAI receives; it cannot prove
// Qwen's actual reply (accepted on the owner's Mac in Round 5). FINAL-02/03 were smoke-panel defects; their tests left with
// the panel at Gate H (PROGRESS.md rewrites R-15).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setActivityTransportForTests, activityAppend, activityEvent, type ActivityEntry, type ActivityEntryInput } from '../../src/utils/tai/activity/client';
import { setMemoryTransportForTests, memoryPut, memoryRemove } from '../../src/utils/tai/memory/client';
import { recallFor, actionRecords } from '../../src/utils/tai/memory/withMemory';
import { packMemory } from '../../src/utils/tai/memory/packer';
import type { MemoryHit, TaiMemory } from '../../src/utils/tai/contracts';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: ['v6862.gate_s_r4'] };
const mem = (id: string, text: string, source: TaiMemory['source'], refs: string[] = []): MemoryHit => ({ memory: { id, text, kind: 'event', source, sourceRefs: refs, createdAt: 1, updatedAt: 1 } as never, score: 1, basis: 'keyword' });
const entry = (id: string, over: Partial<ActivityEntry>): ActivityEntry => ({ id, createdAt: 1000, capabilityId: 'minutes.notes-send', title: 'Save to Apple Notes', method: 'shortcut', effect: 'create', status: 'ran', reason: '', why: { turnId: null, sessionId: null, paraphrase: '', requestedBy: 'owner-intent' },
  where: { app: 'senses', shortcut: 'TAI Save to Notes', module: null }, approval: null, inputs: '', verification: { spec: null, channel: null }, duplicateKey: 'k-a', undo: null, evidence: null, money: null, globalLedgerRefs: [], outcome: 'verified', outcomeReason: null, evidenceRefs: [], events: [], ...over });

/* ── FINAL-01: the provenance TAI is given ── */
await provesAsync({ ...C, id: 'v6862.s4.verified_action_provenance', evidence: 'production-behavior', sourceRef: 'memory/withMemory.ts actionRecords → memory/packer.ts packMemory (records section) — the memory context every local brain receives' }, async () => {
  const a = mem('m-a', 'Saved “Grocery list” to Apple Notes on Nov 2, 2026, 12:24 PM.', 'tai-verified', ['activity:act-a', 'check:notes.read']);
  const b = mem('m-b', 'Saved “Trip plan” to Apple Notes on Nov 2, 2026, 12:40 PM.', 'tai-verified', ['activity:act-b']);
  const pref = mem('m-p', 'The owner prefers short answers.', 'owner');
  const entries: Record<string, ActivityEntry> = { 'act-a': entry('act-a', { createdAt: 1000, duplicateKey: 'k-a' }), 'act-b': entry('act-b', { createdAt: 2000, duplicateKey: 'k-b' }) };
  const ledger = [entries['act-a'], entries['act-b'], entry('act-a-dup', { createdAt: 1500, status: 'duplicate', duplicateKey: 'k-a', outcome: null }), entry('act-other-dup', { createdAt: 1600, status: 'duplicate', duplicateKey: 'k-zz', outcome: null })];
  const deps = { entry: async (id: string) => { if (!entries[id]) throw new Error('no entry'); return entries[id]; }, list: async () => ledger };
  // (1) verified save → a declined repeat → "did you save it?": the context says it was done and verified, and that the stopped repeat does not undo it.
  const recs = await actionRecords([a, pref], deps);
  assert.equal(recs.length, 1);
  assert.equal(recs[0].line, 'Saved “Grocery list” to Apple Notes on Nov 2, 2026, 12:24 PM. LocAI verified it. Later, a request to do it again was stopped as a duplicate and not repeated; that does not undo this action.');
  const full = packMemory([a, pref], 'full', 'keyword', recs);
  assert.ok(full.text.indexOf('What LocAI did (its own verified action records)') === 0, 'the records come first, under their own header');
  assert.match(full.text, /authoritative about whether LocAI did these things[\s\S]*does not undo an earlier action[\s\S]*do not say what is in Notes or on the calendar right now/);
  assert.ok(full.text.indexOf('What you remember about the owner') > full.text.indexOf('LocAI verified it.'), 'ordinary memories follow, still framed as past notes');
  assert.match(full.text, /The owner prefers short answers\./); assert.equal(full.text.split('Grocery list').length - 1, 1, 'the verified memory appears once, as a record');
  const compact = packMemory([a, pref], 'compact', 'keyword', recs);
  assert.ok(compact.chars <= 600 && compact.ids.includes('m-a'), 'it fits Apple’s memory budget');
  // (2) failed or unverified save: the verifier wrote no memory, so no record claims a verification; a record whose
  //     Activity outcome changed later says so instead of "verified".
  assert.deepEqual(await actionRecords([pref], deps), []);
  assert.doesNotMatch(packMemory([pref], 'full', 'keyword', []).text, /verified/i);
  entries['act-a'] = entry('act-a', { outcome: 'needs-owner-look', duplicateKey: 'k-a' });
  const changed = await actionRecords([a], deps);
  assert.doesNotMatch(changed[0].line, /LocAI verified it/); assert.match(changed[0].line, /Activity record now says: needs-owner-look/);
  entries['act-a'] = entry('act-a', { createdAt: 1000, duplicateKey: 'k-a' });
  // (3) several distinct notes: each record names its own action; repeats are counted only for the matching one.
  const both = await actionRecords([a, b], deps);
  assert.match(both.find(r => r.id === 'm-b')!.line, /^Saved “Trip plan”[^]*LocAI verified it\.$/, 'no repeat attached to the other note');
  assert.match(both.find(r => r.id === 'm-a')!.line, /stopped as a duplicate/);
  // An unavailable ledger never invents facts.
  const blind = await actionRecords([a], { entry: async () => { throw new Error('down'); }, list: async () => [] });
  assert.match(blind[0].line, /Activity record for it is unavailable right now\.\)$/); assert.doesNotMatch(blind[0].line, /verified it|duplicate/);
});

/* ── launcher-backed: deleted memory, real store records ── */
async function launcher() {
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_NATIVE_FIXTURE: '1' } as Record<string, string>)[k], platform: 'linux' });
  const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as { port: number }).port;
  const t = ((input: string, init?: RequestInit) => fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch;
  setNativeTransportForTests(t); setActivityTransportForTests(t); setMemoryTransportForTests(t);
  return { close: async () => { setNativeTransportForTests(null); setActivityTransportForTests(null); setMemoryTransportForTests(null); await tai.native.shutdown(); await new Promise<void>(r => server.close(() => r())); } };
}
const notesEntry = (id: string, at: number, extra: Partial<ActivityEntryInput> = {}): ActivityEntryInput => ({ id, createdAt: at, capabilityId: 'minutes.notes-send', title: 'Save to Apple Notes', method: 'shortcut', effect: 'create', status: 'ran', reason: 'ran',
  why: { turnId: null, sessionId: null, paraphrase: 'Save “LocAI smoke note” to Notes', requestedBy: 'owner-intent' }, where: { app: 'senses', shortcut: 'TAI Save to Notes', module: null }, approval: null, inputs: 'body: 60 chars',
  verification: { spec: 'notes.read · text-match', channel: 'independent' }, duplicateKey: `k-${id}`, undo: null, evidence: { outcome: 'ok' }, money: null, globalLedgerRefs: [], ...extra });

const L = await launcher();
try {
  await provesAsync({ ...C, id: 'v6862.s4.deleted_memory_and_real_store_records', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'recallFor → launcher memory search → actionRecords → Activity Ledger (real stores, temp dirs)' }, async () => {
    const stamp = Date.now();
    const e = await activityAppend(notesEntry(`act-r4-${stamp.toString(36)}`, stamp - 5000));
    await activityEvent(e.id, 'verification', { outcome: 'verified', reason: 'Found through notes.read.', evidenceRefs: [], attempt: 1, basis: 'deterministic' });
    await activityAppend({ ...notesEntry(`act-r4-dup-${stamp.toString(36)}`, stamp - 2000), duplicateKey: e.duplicateKey, status: 'duplicate', reason: 'duplicate' });
    const m = (await memoryPut({ text: 'Saved “Harbor smoke memo” to Apple Notes on Nov 2, 2026, 12:24 PM.', kind: 'event', source: 'tai-verified', sourceRefs: [`activity:${e.id}`] }, { by: 'verifier' })).memory!;
    const r = await recallFor('Did you save the Harbor smoke memo to Notes?');
    assert.ok(r, 'recalled'); assert.match(r!.full.text, /^What LocAI did \(its own verified action records\)[^\n]*\n- Saved “Harbor smoke memo”[^\n]*LocAI verified it\. Later, a request to do it again was stopped as a duplicate and not repeated; that does not undo this action\./);
    // (4) the owner deletes the verified memory: nothing is recalled from it (no fabricated recall); the Activity entry stays.
    assert.equal(await memoryRemove(m.id), true);
    const after = await recallFor('Did you save the Harbor smoke memo to Notes?');
    assert.ok(!after || !after.full.text.includes('Harbor smoke memo'), 'no record from a deleted memory');
    // (5) a historical action is never a claim about what exists now: the records header says so in both renderings.
    const m2 = (await memoryPut({ text: 'Saved “Harbor smoke memo two” to Apple Notes on Nov 2, 2026, 12:30 PM.', kind: 'event', source: 'tai-verified', sourceRefs: [`activity:${e.id}`] }, { by: 'verifier' })).memory!;
    const r2 = await recallFor('Is the Harbor smoke memo two still in my Notes?');
    assert.match(r2!.full.text, /They do not say what is in Notes or on the calendar right now/); assert.match(r2!.compact.text, /not about what exists now/);
    await memoryRemove(m2.id);
  });
} finally { await L.close(); }

finishEvidenceSuite('v6.8.6.2 Gate S Round 4 final corrections · fixtures, real launcher stores · $0');
