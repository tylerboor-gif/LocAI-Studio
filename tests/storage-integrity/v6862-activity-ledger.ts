// v6.8.6.2 Gate F — the TAI Activity Ledger store (scripts/tai-store/activity.mjs, node:sqlite + JSONL journal, in a
// temp dir) and the phase-2 recorder that feeds it: append-only entries with folded events, every create/send/delete
// path recorded (ran, refused, declined, duplicate stop; spend refusals too), reads never recorded, links not amounts,
// export JSON/CSV, retention, explicit deletion, the duplicate lookup. Real store, real dispatcher; fixture bindings; $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createActivityStore } from '../../scripts/tai-store/activity.mjs';
import { dispatchCapability, resetDispatcherForTests, setDispatchInputsForTests, type ExecResult } from '../../src/utils/tai/capabilities/dispatch';
import { installCapabilityPhase2, activityEntryFor, duplicateKeyOf } from '../../src/utils/tai/capabilities/phase2';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, recordShortcutListing, resetShortcutPrefsForTests, setShortcutApproval, setShortcutToolCard } from '../../src/utils/tai/shortcutPrefs';
import type { ActivityEntryInput } from '../../src/utils/tai/activity/client';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: ['v6862.activity_ledger'] };
const dir = mkdtempSync(join(tmpdir(), 'locai-activity-test-'));
let clock = Date.UTC(2026, 9, 31, 15, 0);
const store = createActivityStore({ dir, now: () => clock });
const entry = (o: Partial<ActivityEntryInput> = {}): ActivityEntryInput => ({ id: `act-${Math.random().toString(36).slice(2, 10)}`, createdAt: clock, capabilityId: 'minutes.notes-send', title: 'Save to Apple Notes', method: 'shortcut', effect: 'create', status: 'ran', reason: 'ran',
  why: { turnId: 't1', sessionId: 's1', paraphrase: 'Save the note', requestedBy: 'owner-intent' }, where: { app: 'senses', shortcut: 'TAI Save to Notes', module: 'shortcuts' }, approval: { policy: 'free', by: 'policy', at: clock, what: 'text: 20 characters' },
  inputs: 'text: 20 characters', verification: { spec: 'notes.read · text-match', channel: 'independent' }, duplicateKey: 'dk-1', undo: { kind: 'manual', capabilityId: null, instructions: 'Delete the note in Notes.', args: null }, evidence: null, money: null, globalLedgerRefs: [], ...o });

proves({ ...C, id: 'v6862.f.append_only_folding', evidence: 'production-behavior', sourceRef: 'activity.mjs append / event / fold' }, () => {
  const a = store.append(entry({ id: 'act-fold-0001' }));
  assert.equal(a.outcome, 'checking', 'a run starts as Checking…');
  store.event('act-fold-0001', 'verification', { outcome: 'unverified', reason: 'not yet', attempt: 1 });
  const b = store.event('act-fold-0001', 'verification', { outcome: 'verified', reason: 'found', evidenceRefs: ['check:notes.read'], attempt: 2 });
  assert.equal(b.outcome, 'verified', 'the latest verification wins'); assert.equal(b.events.length, 2, 'history is kept'); assert.deepEqual(b.evidenceRefs, ['check:notes.read']);
  assert.throws(() => store.append(entry({ id: 'act-fold-0001' })), /never edited/, 'an entry is never replaced');
  assert.throws(() => store.event('act-fold-0001', 'verification', { outcome: 'great' }), /outcome must be/);
  assert.throws(() => store.event('act-none-0000', 'note', {}), /No such activity entry/);
  assert.equal(store.get('act-fold-0001').title, 'Save to Apple Notes', 'the entry itself is unchanged');
  const journal = readFileSync(store.jsonlPath, 'utf8').trim().split('\n').map(l => JSON.parse(l));
  assert.deepEqual(journal.map(j => j.op), ['append', 'event', 'event']);
});

proves({ ...C, id: 'v6862.f.links_not_amounts', evidence: 'production-behavior', sourceRef: 'activity.mjs validateEntry' }, () => {
  assert.throws(() => store.append(entry({ money: 4.5 as never })), /money is reserved/);
  assert.throws(() => store.append(entry({ globalLedgerRefs: ['$0.42 charge'] })), /never amounts/);
  const ok = store.append(entry({ id: 'act-link-0001', globalLedgerRefs: ['rcpt-hub-123'] }));
  assert.deepEqual(ok.globalLedgerRefs, ['rcpt-hub-123']); assert.equal(ok.money, null);
  assert.throws(() => store.append(entry({ effect: 'read' as never })), /effect must be/, 'reads are not Activity entries');
});

proves({ ...C, id: 'v6862.f.duplicate_lookup', evidence: 'production-behavior', sourceRef: 'activity.mjs duplicate' }, () => {
  store.append(entry({ id: 'act-dup-0001', duplicateKey: 'dk-same' }));
  assert.equal(store.duplicate('minutes.notes-send', 'dk-same', 600000)?.id, 'act-dup-0001');
  assert.equal(store.duplicate('minutes.notes-send', 'dk-other', 600000), null);
  store.event('act-dup-0001', 'verification', { outcome: 'failed', reason: 'gone' });
  assert.equal(store.duplicate('minutes.notes-send', 'dk-same', 600000), null, 'a failed run never blocks a retry');
  store.append(entry({ id: 'act-dup-0002', duplicateKey: 'dk-same' }));
  clock += 11 * 60000;
  assert.equal(store.duplicate('minutes.notes-send', 'dk-same', 600000), null, 'outside its window');
  store.append(entry({ id: 'act-dup-0003', duplicateKey: 'dk-same', status: 'refused', reason: 'off' }));
  assert.equal(store.duplicate('minutes.notes-send', 'dk-same', 600000), null, 'only runs count');
});

proves({ ...C, id: 'v6862.f.export_retention_delete', evidence: 'production-behavior', sourceRef: 'activity.mjs exportAll / setRetention / remove' }, () => {
  const json = store.exportAll('json') as { schema: string; entries: unknown[]; note: string };
  assert.equal(json.schema, 'locai-tai-activity-v1'); assert.ok(json.entries.length >= 5); assert.match(json.note, /Global Ledger/);
  const csv = store.exportAll('csv') as string;
  assert.match(csv.split('\n')[0], /^id,createdAt,capabilityId,title,effect,status,outcome/); assert.ok(csv.includes('act-link-0001'));
  assert.equal(store.retention(), 'forever', 'kept forever by default');
  const before = store.list({ limit: 2000 }).length;
  clock += 100 * 86400000; store.append(entry({ id: 'act-new-0001' }));
  store.setRetention('90-days');
  assert.deepEqual(store.list({ limit: 2000 }).map((e: { id: string }) => e.id), ['act-new-0001'], `90 days: the ${before} older entries are pruned`);
  assert.throws(() => store.setRetention('7-days'), /90-days, 1-year or forever/);
  store.setRetention('forever');
  assert.deepEqual(store.remove(['act-new-0001']), { deleted: 1 }, 'deleting is an explicit owner action');
  const journal = readFileSync(store.jsonlPath, 'utf8');
  const last = JSON.parse(journal.trim().split('\n').filter(l => JSON.parse(l).op === 'delete').at(-1)!);
  assert.equal(last.reason, 'owner'); assert.ok(!('entry' in last) && !JSON.stringify(last).includes('Save to Apple Notes'), 'the journal records a deletion without the entry’s text');
});

/* ── the phase-2 recorder over the real store ── */
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
resetShortcutPrefsForTests();
recordShortcutListing(['Text Sam', 'Wipe Cache', 'Buy Coffee'], false, 1);
for (const n of ['Text Sam', 'Wipe Cache', 'Buy Coffee']) setShortcutApproval(n, 'free');
setShortcutToolCard('Text Sam', { input: 'text', output: 'nothing', effect: 'send' }); setShortcutToolCard('Wipe Cache', { input: 'none', output: 'nothing', effect: 'delete' }); setShortcutToolCard('Buy Coffee', { input: 'none', output: 'nothing', effect: 'spend' });
const inputs = (): ResolverInputs => ({ asOf: 1, native: { apps: { senses: { state: 'ready', modules: [mod('shortcuts', { operations: ['list', 'run'] }), mod('calendar', { operations: ['upcoming', 'create'], permission: { calendar: 'granted' } })] } } }, consent: { capabilities: [] }, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': true, 'TAI ChatGPT': true }, navigator: true });
resetDispatcherForTests(); setDispatchInputsForTests(inputs);
const rec = createActivityStore({ dir: mkdtempSync(join(tmpdir(), 'locai-activity-rec-')), now: () => Date.now() });
const uninstall = installCapabilityPhase2({ append: async e => rec.append(e), event: async (id, k, d) => rec.event(id, k, d), duplicate: async (c, k, w) => rec.duplicate(c, k, w), remember: async () => null, sleep: async () => {} });
const exec = (v: unknown = 'ok') => async (): Promise<ExecResult> => ({ value: v, evidence: { outcome: 'ok' } });

await provesAsync({ ...C, id: 'v6862.f.every_effect_path_recorded', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'dispatcher phase 2 → phase2.ts recorder → activity.mjs' }, async () => {
  const runs = [
    // v6.8.6.3 Gate A §3.3 (PROGRESS R-01): mic.choose is now `configure` (LocAI's own settings) and is not recorded.
    await dispatchCapability({ id: 'mic.choose', args: { uid: 'x' }, requestedBy: 'owner-intent', turnId: 'turn-a', exec: exec() }),                                  // configure, ran, not recorded
    await dispatchCapability({ id: 'shortcut:Text Sam', args: { input: 'hi' }, requestedBy: 'owner-intent', exec: exec() }),                                          // send without confirmation: refused
    await dispatchCapability({ id: 'shortcut:Wipe Cache', requestedBy: 'owner-intent', exec: exec(), approve: async () => ({ approved: false }) }),                   // delete, declined
    await dispatchCapability({ id: 'shortcut:Buy Coffee', requestedBy: 'owner-intent', exec: exec(), approve: async () => ({ approved: true }) }),                     // spend, refused
    await dispatchCapability({ id: 'projects.files.list', args: { project: 'Meetings' }, requestedBy: 'owner-intent', exec: exec([]) }),                              // read
    // R-01: the create that carries the "why / approval / honestly unverified" assertions (formerly mic.choose).
    await dispatchCapability({ id: 'scribe.start', args: { title: 'x' }, requestedBy: 'owner-intent', turnId: 'turn-a', exec: exec() }),                              // create, ran
  ];
  await Promise.all(runs.map(r => r.pendingVerification));
  const got = rec.list({ limit: 50 }).map((e: { capabilityId: string; status: string; effect: string }) => `${e.capabilityId}:${e.effect}:${e.status}`).sort();
  assert.deepEqual(got, ['scribe.start:create:ran', 'shortcut:Buy Coffee:spend:refused', 'shortcut:Text Sam:send:refused', 'shortcut:Wipe Cache:delete:declined'], 'creates, sends, deletes and their refusals; spend refusals; never reads or settings changes');
  assert.equal(rec.get(runs[0].activityId), null, 'the mic change (configure) is not in TAI Activity');
  const mic = rec.get(runs[5].activityId);
  assert.equal(mic.why.turnId, 'turn-a'); assert.equal(mic.why.requestedBy, 'owner-intent'); assert.equal(mic.approval.policy, 'free');
  assert.equal(mic.outcome, 'unverified'); assert.equal(mic.verification.spec, null, 'no verifier: honestly unverified');
  assert.match(rec.get(runs[3].activityId).reason, /Spending arrives in a later build/);
});

await provesAsync({ ...C, id: 'v6862.f.duplicate_stop_recorded', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'dispatcher duplicate guard → phase2 → activity.mjs' }, async () => {
  const args = { title: 'Lunch with Sam', start: '2026-11-05T12:00:00.000Z', end: '2026-11-05T13:00:00.000Z', notes: '' };
  const first = await dispatchCapability({ id: 'sense.calendar.create', args, requestedBy: 'owner-intent', approve: async () => ({ approved: true }), exec: async () => ({ value: { created: true }, evidence: { eventId: 'e1' } }) });
  await first.pendingVerification;
  let ran = 0;
  const again = await dispatchCapability({ id: 'sense.calendar.create', args: { ...args, title: '  lunch with SAM ' }, requestedBy: 'owner-intent', approve: async () => ({ approved: true }), exec: async () => { ran++; return { value: { created: true } }; } });
  assert.equal(again.status, 'duplicate'); assert.equal(ran, 0, 'a double request within the window asks instead of acting');
  assert.match(again.reason, /^You already have “ {2}lunch with SAM ” from .+\. Do it again\?$/);
  await again.pendingVerification;
  assert.equal(rec.get(again.activityId).status, 'duplicate', 'the stop is recorded');
  assert.equal(rec.get(first.activityId).undo.args.eventId, 'e1', 'the undo path keeps the event id');
  const yes = await dispatchCapability({ id: 'sense.calendar.create', args, requestedBy: 'owner-intent', approve: async () => ({ approved: true }), duplicateConfirmed: true, exec: async () => { ran++; return { value: { created: true } }; } });
  assert.equal(yes.status, 'ran'); assert.equal(ran, 1, 'the owner’s “do it again” runs it');
  assert.equal(duplicateKeyOf(first.capability!, args), duplicateKeyOf(first.capability!, { ...args, title: 'LUNCH with sam' }), 'normalized key');
  assert.equal(activityEntryFor({ capability: first.capability!, request: { id: 'x', requestedBy: 'owner-intent', args: { body: 'secret text here' } }, status: 'ran', reason: '', at: 1, ms: 1, approval: null, activityId: 'act-x-0000' }, null).inputs, 'text: 16 characters', 'bodies are summarized by length, never stored');
});
uninstall(); setDispatchInputsForTests(null);
rec.close(); store.close(); rmSync(dir, { recursive: true, force: true });
finishEvidenceSuite('v6.8.6.2 Gate F — TAI Activity Ledger store and recorder · temp store · $0');
