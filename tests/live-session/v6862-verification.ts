// v6.8.6.2 Gate E — verification decides outcomes, not models. Deterministic predicates; the four outcomes (verified,
// unverified with retry, failed, needs-owner-look) and "unverified · no verifier"; TAI's reply arrives before the check
// and never says "verified"; the chip; exactly one follow-up line, only when not Verified; the duplicate guard asks
// instead of acting; the v1 verifiers' independent channels (calendar read, TAI Read Note, Project file read-back,
// verify-with shortcut); verified-outcome memories written only by the verifier (static + behavioral, including the
// launcher memory store's own guard). Real dispatcher, real Activity and memory stores in temp dirs; fixture bindings; $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createActivityStore } from '../../scripts/tai-store/activity.mjs';
import { createMemoryStore } from '../../scripts/tai-store/memory.mjs';
import { dispatchCapability, registerCapabilityExecutor, resetDispatcherForTests, setDispatchInputsForTests, type Executor } from '../../src/utils/tai/capabilities/dispatch';
import { installCapabilityPhase2 } from '../../src/utils/tai/capabilities/phase2';
import { evaluateExpectation, normalizeText, postcheckArgs, followUpLine, onVerificationFollowUp, verificationChipFor, resetVerificationForTests } from '../../src/utils/tai/capabilities/verify';
import { putVerifiedMemory, verifiedMemoryText, setVerifiedMemoryOn } from '../../src/utils/tai/capabilities/verifiedMemory';
import { declaredCapability } from '../../src/utils/tai/capabilities/declared';
import { resolveTaiCapabilities, type ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, recordShortcutListing, resetShortcutPrefsForTests, setShortcutApproval, setShortcutToolCard } from '../../src/utils/tai/shortcutPrefs';
import { notesSaveRequest } from '../../src/utils/tai/senses/notes';
import { withScribe, resetScribeForTests } from '../../src/utils/tai/scribe/scribeSession';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
function inputs(): ResolverInputs {
  return { asOf: 1, native: { apps: { senses: { state: 'ready', modules: [mod('shortcuts', { operations: ['list', 'run'] }), mod('calendar', { operations: ['upcoming', 'create'], permission: { calendar: 'granted' } })] } } },
    consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed: true }] as never[] }, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS },
    reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': true, 'TAI ChatGPT': true }, navigator: true };
}
const C = { claim: ['v6862.verification'] };
const M = { claim: ['v6862.verified_memory'] };

proves({ ...C, id: 'v6862.e.predicates_deterministic', evidence: 'production-behavior', sourceRef: 'capabilities/verify.ts evaluateExpectation' }, () => {
  const ev = { events: [{ title: 'Lunch with Sam', start: '2026-11-05T12:00:00.000Z' }, { title: 'Dentist', start: '2026-11-05T15:00:00.000Z' }] };
  const both = declaredCapability('sense.calendar.create')!.verification!.postcheck.expect;
  assert.equal(evaluateExpectation(both, ev, { title: '  lunch WITH sam', start: '2026-11-05T12:00:30.000Z' }), 'match', 'title and time on the same event');
  assert.equal(evaluateExpectation(both, ev, { title: 'Lunch with Sam', start: '2026-11-05T15:00:00.000Z' }), 'conflict', 'title on one event, time on another: a near match, never a pass');
  assert.equal(evaluateExpectation(both, ev, { title: 'Board meeting', start: '2026-11-06T09:00:00.000Z' }), 'no-match');
  assert.equal(evaluateExpectation({ kind: 'text-match', field: 'text', expectedArg: 'body', mode: 'contains' }, { text: '<div><h1>Design review</h1><p>Decisions: ship it.</p></div>' }, { body: '# Design review\nDecisions: ship it.' }), 'match', 'HTML from Notes and Markdown compare as text');
  assert.equal(evaluateExpectation({ kind: 'text-match', field: 'text', expectedArg: 'body', mode: 'exact' }, { text: 'a' }, { body: '' }), 'no-match', 'an empty expectation never passes');
  assert.equal(evaluateExpectation({ kind: 'identifier', field: 'eventId', pattern: '^[A-Z0-9-]{6,}$' }, { eventId: 'AB12-CD' }, {}), 'match');
  assert.equal(evaluateExpectation({ kind: 'non-empty', field: 'text' }, { text: '   ' }, {}), 'no-match');
  assert.equal(normalizeText('Saved — “Design review”!'), 'saved design review');
});

proves({ ...C, id: 'v6862.e.v1_verifiers_independent_channels', evidence: 'production-behavior', sourceRef: 'declared.ts VerificationSpec + verify.ts postcheckArgs' }, () => {
  const cal = declaredCapability('sense.calendar.create')!, notes = declaredCapability('minutes.notes-send')!, proj = declaredCapability('minutes.project-save')!;
  assert.equal(cal.verification!.postcheck.capabilityId, 'sense.calendar.read'); assert.equal(cal.verification!.channel, 'independent');
  assert.equal(notes.verification!.postcheck.capabilityId, 'notes.read'); assert.equal(proj.verification!.postcheck.capabilityId, 'projects.file.read');
  const asCap = (d: typeof cal) => ({ ...d, readiness: 'ready', approval: { policy: 'free', source: '' }, enabled: true }) as never;
  const r = postcheckArgs(asCap(cal), { title: 'Lunch', start: '2026-11-05T12:00:00.000Z' }, {});
  assert.equal(new Date(String(r.end)).getTime() - new Date(String(r.start)).getTime(), 86400000, 'the store is queried for that day, not the create call’s own return');
  assert.deepEqual(postcheckArgs(asCap(notes), { body: '# Design review minutes\n- ship it' }, {}), { title: 'Design review minutes' });
  assert.deepEqual(postcheckArgs(asCap(proj), { text: 'x' }, { fileId: 'f_1' }), { fileId: 'f_1' });
  resetShortcutPrefsForTests(); recordShortcutListing(['Post It', 'Read Back'], false, 1); setShortcutApproval('Post It', 'free'); setShortcutApproval('Read Back', 'free');
  setShortcutToolCard('Read Back', { input: 'text', output: 'text', effect: 'read' });
  setShortcutToolCard('Post It', { input: 'text', output: 'nothing', effect: 'create', verifyWith: { shortcut: 'Read Back', expect: 'contains-input' } });
  const post = resolveTaiCapabilities(inputs()).entries.find(e => e.id === 'shortcut:Post It')!;
  assert.equal(post.verification!.postcheck.capabilityId, 'shortcut:Read Back'); assert.deepEqual(postcheckArgs(post, { input: 'hello' }, {}), { input: 'hello' });
  assert.equal(followUpLine(notes as never, 'verified'), null, 'verified outcomes are silent');
  assert.equal(followUpLine(notes as never, 'unverified'), 'I couldn’t confirm that note landed in Notes. It’s in your Activity list.');
});

/* ── phase 2 over the real stores ── */
const activity = createActivityStore({ dir: mkdtempSync(join(tmpdir(), 'locai-verify-act-')) });
const memory = createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-verify-mem-')), isVerifiedActivity: (id: string) => activity.isVerified(id) });
const remembered: string[] = [];
const fresh = () => {
  resetDispatcherForTests(); resetVerificationForTests(); resetScribeForTests(); setDispatchInputsForTests(inputs);
  return installCapabilityPhase2({ append: async e => activity.append(e), event: async (id, k, d) => activity.event(id, k, d), duplicate: async (c, k, w) => activity.duplicate(c, k, w),
    remember: async (r, res) => { const m = await putVerifiedMemory(r, res, async (mm, o) => memory.put(mm, o)); if (m) remembered.push(m.text); return m; }, sleep: async () => {} });
};
let noteBodies: string[] = [], readBack: () => string = () => '';
registerCapabilityExecutor('minutes.notes-send', async (args) => { noteBodies.push(String(args.body)); return { value: { outcome: 'ok' }, evidence: { outcome: 'ok' } }; });
let releaseRead: () => void = () => {}, readGate: Promise<void> = Promise.resolve(), reads = 0; const readTitles: string[] = [];
registerCapabilityExecutor('notes.read', async (args) => { reads++; readTitles.push(String(args.title)); await readGate; const text = readBack(); return { value: text, evidence: { text } }; });
const brain: TaiResponder = { source: 'qwen-local', label: 'stub', async respond() { return 'brain'; } };
const tai = withScribe(brain);
const say = (text: string, turn: string) => { let reply = ''; return tai.respond(text, { turnIndex: 1, sessionId: 'sv', currentTurnId: turn, onText: d => { reply += d; } } as TaiResponderContext).then(r => ({ r, reply })); };

{ const off = fresh();
  await provesAsync({ ...C, ...M, claim: ['v6862.verification', 'v6862.verified_memory'], id: 'v6862.e.notes_verified_after_reply_silently', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'withScribe notes save → dispatcher → phase 2 → notes.read (TAI Read Note) → activity + chip + verified memory' }, async () => {
    const lines: string[] = []; const unsub = onVerificationFollowUp(f => lines.push(f.text));
    readGate = new Promise(r => { releaseRead = r; }); readBack = () => 'Smoke test note\nLocAI fixed text 42.';
    assert.deepEqual(notesSaveRequest('TAI, save this to Notes: Smoke test note\nLocAI fixed text 42.'), { body: 'Smoke test note\nLocAI fixed text 42.', title: 'Smoke test note' });
    const { r } = await say('TAI, save this to Notes: Smoke test note\nLocAI fixed text 42.', 'turn-n1');
    assert.equal(r, 'Saved it to Notes.', 'the reply describes the act'); assert.doesNotMatch(r, /verif|confirm/i, 'never “verified” before the check');
    assert.equal(reads, 0, 'the reply arrived before the check started (phase 2 runs after the reply)');
    await new Promise(r2 => setTimeout(r2, 15));
    assert.equal(verificationChipFor('turn-n1')?.state, 'checking', 'Checking… while the read-back is running');
    releaseRead(); await new Promise(r2 => setTimeout(r2, 30));
    assert.equal(verificationChipFor('turn-n1')?.state, 'verified'); assert.equal(reads, 1);
    assert.deepEqual(lines, [], 'Verified: no second spoken line');
    const e = activity.list({ limit: 5 })[0]; assert.equal(e.capabilityId, 'minutes.notes-send'); assert.equal(e.outcome, 'verified');
    assert.match(remembered.at(-1)!, /^Saved “Smoke test note” to Apple Notes on /, 'a verified-outcome memory');
    const mem = memory.list({ limit: 10 }).find((m: { source: string }) => m.source === 'tai-verified');
    assert.ok(mem.sourceRefs.includes(`activity:${e.id}`)); assert.equal(memory.learnedLog(5)[0].by, 'verifier', 'it appears in the TAI learned log, by the verifier');
    unsub();
  });

  await provesAsync({ ...C, id: 'v6862.e.duplicate_guard_asks', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'withScribe notes save → dispatcher duplicate guard (Activity Ledger lookup)' }, async () => {
    noteBodies = [];
    const { r } = await say('save a note: Smoke test note\nLocAI fixed text 42.', 'turn-n2');
    assert.match(r, /^You already have “Smoke test note” from .+\. Do it again\?$/); assert.deepEqual(noteBodies, [], 'asked instead of acting');
    assert.equal((await say('no', 'turn-n3')).r, 'Okay, I won’t save it again.'); assert.deepEqual(noteBodies, []);
    await say('save a note: Smoke test note\nLocAI fixed text 42.', 'turn-n4');
    assert.equal((await say('yes', 'turn-n5')).r, 'Saved it to Notes.'); assert.equal(noteBodies.length, 1, 'the owner’s yes saves it again, once');
    await new Promise(r2 => setTimeout(r2, 20));
    assert.ok(activity.list({ limit: 50 }).some((x: { status: string }) => x.status === 'duplicate'), `the stop is in the Activity Ledger (${activity.list({ limit: 50 }).map((x: { status: string }) => x.status).join(',')})`);
  });

  await provesAsync({ ...C, id: 'v6862.e.unverified_retry_then_one_line', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'verify.ts retry + phase2 follow-up' }, async () => {
    const lines: string[] = []; const unsub = onVerificationFollowUp(f => { if (f.turnId === 'turn-u1') lines.push(f.text); });
    readBack = () => 'some other note'; readGate = Promise.resolve(); readTitles.length = 0;
    const { r } = await say('save this to Notes: Unique smoke note 7', 'turn-u1');
    assert.equal(r, 'Saved it to Notes.');
    await new Promise(r2 => setTimeout(r2, 40));
    assert.equal(readTitles.filter(t => t === 'Unique smoke note 7').length, 3, 'checked, then re-checked twice (the declared retry)');
    const chip = verificationChipFor('turn-u1')!; assert.equal(chip.state, 'unverified'); assert.equal(chip.followUp, 'I couldn’t confirm that note landed in Notes. It’s in your Activity list.');
    assert.deepEqual(lines, ['I couldn’t confirm that note landed in Notes. It’s in your Activity list.'], 'exactly one follow-up line');
    const e = activity.list({ limit: 1 })[0]; assert.equal(e.outcome, 'unverified'); assert.equal(e.events.filter((x: { kind: string }) => x.kind === 'verification').length, 1);
    assert.ok(!remembered.some(t => t.includes('Unique smoke note 7')), 'unverified never becomes a memory');
    unsub();
  });

  await provesAsync({ ...C, id: 'v6862.e.failed_conflict_and_no_verifier', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'dispatcher → phase2 → verify (calendar read postcheck)' }, async () => {
    const lines: string[] = []; const unsub = onVerificationFollowUp(f => lines.push(f.text));
    registerCapabilityExecutor('sense.calendar.read', async () => ({ value: {}, evidence: { events: [{ title: 'Lunch with Sam', start: '2026-11-05T15:00:00.000Z' }] } }));
    const create: Executor = async () => ({ value: { created: true }, evidence: { eventId: 'e9' } });
    const near = await dispatchCapability({ id: 'sense.calendar.create', args: { title: 'Lunch with Sam', start: '2026-11-05T12:00:00.000Z', end: '2026-11-05T13:00:00.000Z' }, requestedBy: 'owner-intent', turnId: 'turn-c1', approve: async () => ({ approved: true }), exec: create });
    await near.pendingVerification; await new Promise(r2 => setTimeout(r2, 10));
    assert.equal(verificationChipFor('turn-c1')!.state, 'needs-owner-look'); assert.equal(activity.get(near.activityId).outcome, 'needs-owner-look');
    const bad = await dispatchCapability({ id: 'sense.calendar.create', args: { title: 'Other', start: '2026-11-06T12:00:00.000Z', end: '2026-11-06T13:00:00.000Z' }, requestedBy: 'owner-intent', turnId: 'turn-c2', approve: async () => ({ approved: true }), exec: async () => { throw new Error('The event could not be saved.'); } });
    await bad.pendingVerification;
    assert.equal(bad.status, 'failed'); assert.equal(verificationChipFor('turn-c2')!.state, 'failed'); assert.equal(activity.get(bad.activityId).status, 'failed');
    // v6.8.6.3 (PROGRESS R-04): mic.choose is now `configure` (not recorded); scribe.start is the create with no verifier.
    const mic = await dispatchCapability({ id: 'scribe.start', args: { title: 'x' }, requestedBy: 'owner-intent', turnId: 'turn-m1', exec: async () => ({ value: 'x' }) });
    await mic.pendingVerification;
    assert.equal(verificationChipFor('turn-m1'), null, 'no verifier: no chip'); assert.equal(activity.get(mic.activityId).outcome, 'unverified', 'recorded as unverified · no verifier');
    const setting = await dispatchCapability({ id: 'mic.choose', args: { uid: 'x' }, requestedBy: 'owner-intent', turnId: 'turn-m2', exec: async () => ({ value: 'x' }) });
    await setting.pendingVerification;
    assert.equal(verificationChipFor('turn-m2'), null); assert.equal(activity.get(setting.activityId), null, 'a settings change (configure) is not recorded');
    assert.deepEqual(lines, ['Something about Add a calendar event needs your look: what I found isn’t exactly what you asked for. It’s in your Activity list.'], 'one line for the near match; none for the failure TAI already said, none for the unverifiable mic change');
    unsub();
  });
  off(); setDispatchInputsForTests(null);
}

await provesAsync({ ...M, id: 'v6862.e.memory_store_guard', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'scripts/tai-store/memory.mjs put (tai-verified) ↔ activity.mjs isVerified' }, async () => {
  const id = 'act-guard-0001';
  activity.append({ id, capabilityId: 'minutes.notes-send', title: 'Save to Apple Notes', method: 'shortcut', effect: 'create', status: 'ran', reason: 'ran', why: { turnId: null, sessionId: null, paraphrase: '', requestedBy: 'owner-intent' }, where: { app: null, shortcut: null, module: null }, approval: null, inputs: '', verification: { spec: 'notes.read', channel: 'independent' }, duplicateKey: null, undo: null, evidence: null, money: null, globalLedgerRefs: [] });
  const m = { text: 'Saved “Guard test” to Apple Notes.', kind: 'event', source: 'tai-verified', sourceRefs: [`activity:${id}`] };
  assert.throws(() => memory.put(m, { by: 'tai' }), /Only LocAI’s verifier/, 'TAI (a model path) cannot write one');
  assert.throws(() => memory.put(m, { by: 'owner' }), /Only LocAI’s verifier/);
  assert.throws(() => memory.put(m, { by: 'verifier' }), /must cite an Activity entry that was verified/, 'not yet verified');
  assert.throws(() => memory.put({ ...m, sourceRefs: [] }, { by: 'verifier' }), /must cite/);
  activity.event(id, 'verification', { outcome: 'verified', reason: 'found' });
  const ok = memory.put(m, { by: 'verifier' }); assert.equal(ok.memory.source, 'tai-verified');
  assert.throws(() => memory.update(ok.memory.id, { text: 'changed' }), /not edited; delete it/);
  assert.throws(() => memory.put({ ...m, text: 'x y z', source: 'tai-learned' }, { by: 'verifier' }), /only verified-outcome memories/);
  assert.equal(memory.remove(ok.memory.id).removed, true, 'the owner can delete it');
  assert.equal(activity.get(id).capabilityId, 'minutes.notes-send', 'deleting the memory keeps the Activity entry (the audit trail)');
  setVerifiedMemoryOn('minutes.notes-send', false);
  const { verifiedMemoryOn } = await import('../../src/utils/tai/capabilities/verifiedMemory');
  assert.equal(verifiedMemoryOn('minutes.notes-send'), false, 'opt-out per capability'); setVerifiedMemoryOn('minutes.notes-send', true);
  assert.match(verifiedMemoryText({ capability: { id: 'sense.calendar.create', title: 'Add' } as never, request: { id: 'x', requestedBy: 'owner-intent', args: { title: 'Lunch', start: '2026-11-05T12:00:00.000Z' } }, status: 'ran', reason: '', at: Date.UTC(2026, 9, 30, 21, 41), ms: 1, approval: null, activityId: id }), /^Added “Lunch” to the calendar for /);
});

const walk = (d: string): string[] => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx|mjs)$/.test(f) ? [p] : []; });
provesStatic({ ...M, id: 'v6862.e.no_model_path_writes_verified', sourceRef: 'src/** + scripts/** static call graph' }, () => {
  const files = [...walk('src'), ...walk('scripts')];
  const writers = files.filter(f => /source:\s*'tai-verified'/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(writers, ['src/utils/tai/capabilities/verifiedMemory.ts'], 'exactly one module writes source tai-verified');
  const importers = files.filter(f => /capabilities\/verifiedMemory'|from '\.\/verifiedMemory'/.test(readFileSync(f, 'utf8')));
  for (const f of importers) assert.ok(['src/utils/tai/capabilities/phase2.ts', 'src/components/TaiCapabilitiesView.tsx'].includes(f), `${f} must not import the verified-memory writer`);
  for (const f of ['src/utils/tai/qwenConductor.ts', 'src/utils/tai/brains/cloudLane.ts', 'src/utils/tai/capabilities/appleTools.ts', 'src/utils/tai/memory/learner.ts', 'src/utils/tai/memory/observer.ts', 'src/utils/tai/brains/appleBrain.ts', 'src/utils/tai/qwenResponder.ts'])
    assert.doesNotMatch(readFileSync(f, 'utf8'), /verifiedMemory|putVerifiedMemory|'tai-verified'|by:\s*'verifier'/, `${f} (a model-output path) has no route to a verified memory`);
  assert.match(readFileSync('src/utils/tai/capabilities/phase2.ts', 'utf8'), /result\.outcome === 'verified'[\s\S]{0,240}await remember\(/, 'the only call is behind a verified outcome');
});

finishEvidenceSuite('v6.8.6.2 Gate E — verification and verified-outcome memory · temp stores · fixtures · $0');
