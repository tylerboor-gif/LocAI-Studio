// v6.8.6.2 Gates E/F/H0 — the owner-facing surfaces, mounted: the turn's verification chip inside the existing turn row
// (with its one follow-up line beside it and a tap that opens the Activity entry); TAI Activity through the real launcher
// route (grouped by day, effect and outcome chips, filters, the expanded row's why/approval/verification/links/undo,
// undo that always asks, delete that confirms, export); "What TAI can do" (Let TAI decide, per-capability switches stored
// in their existing settings, refused/unready rows say why, read-only otherwise); the Verified badge in TAI memory with
// no Correct and the "Activity entry stays" note. Fixture launcher; $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createServer } from 'node:http';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { TaiConversation } from '../../src/components/tai/TaiConversation';
import { TaiVerificationChip } from '../../src/components/TaiVerificationChip';
import { TaiActivityLedger } from '../../src/components/TaiActivityLedger';
import { TaiCapabilitiesView } from '../../src/components/TaiCapabilitiesView';
import { TaiMemoryPanel } from '../../src/components/TaiMemoryPanel';
import { newTaiSession, type TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { setVerificationChip, resetVerificationForTests } from '../../src/utils/tai/capabilities/verify';
import { setActivityTransportForTests, activityAppend, activityEvent, type ActivityEntryInput } from '../../src/utils/tai/activity/client';
import { setMemoryTransportForTests, memoryPut } from '../../src/utils/tai/memory/client';
import { setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS, loadCloudPrefs, saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests, letTaiDecide } from '../../src/utils/tai/shortcutPrefs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const host = document.createElement('div'); document.body.appendChild(host);
const root = createRoot(host);
const q = (sel: string) => host.querySelector(sel) as HTMLElement | null;
const qa = (sel: string) => Array.from(host.querySelectorAll(sel)) as HTMLElement[];
const button = (label: string, within: ParentNode = host) => (Array.from(within.querySelectorAll('button')) as HTMLButtonElement[]).find(b => b.textContent?.trim() === label)!;
/* v6.8.8.5 session 3 (flake): the Activity, memory and capability views load over a real HTTP round trip to the fixture launcher, and a
   fixed 40 ms `settle()` after render raced it (a loaded machine answered later, so the chip count, the memory row or the status was not
   there yet: "Cannot read properties of null/undefined"). Wait for what the next line reads, in act so React flushes, with the default bound. */
const waitFor = async (pred: () => boolean, label: string, timeoutMs = 4000) => {
  const start = Date.now();
  while (!pred()) { if (Date.now() - start > timeoutMs) throw new Error(`timed out waiting for ${label}`); await act(async () => { await new Promise(r => setTimeout(r, 10)); }); }
};
const choose = async (sel: string, value: string) => { await act(async () => { (q(sel)!.querySelector('button') as HTMLButtonElement).click(); }); await act(async () => { (q(sel)!.querySelector(`[role="option"][data-value="${value}"]`) as HTMLElement).click(); }); };
/** v6.8.8 U1 (item 5): What TAI can do's switches are the shared Toggle (a button, role="switch"). */
const toggle = (sel: string) => act(async () => { const el = q(sel) as HTMLButtonElement; assert.ok(el, sel); assert.equal(el.getAttribute('role'), 'switch'); el.click(); });

await provesAsync({ claim: ['v6862.verification'], id: 'v6862.e.chip_inside_turn_row', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiConversation renderTurnChip → TaiVerificationChip' }, async () => {
  resetVerificationForTests();
  const s: TaiSessionV1 = { ...newTaiSession({ sessionId: 'sv', mode: 'qwen-apple', at: 1 }), state: 'listening', turns: [
    { id: 'u1', role: 'user', source: 'typed', recognizedOn: 'none', text: 'Save this to Notes: smoke', status: 'final', startedAt: 1, updatedAt: 1, revisions: 0 },
    { id: 'a1', role: 'assistant', responseId: 'r1', source: 'qwen-apple', generatedText: 'Saved it to Notes.', heardText: 'Saved it to Notes.', heardMs: 1, startedAt: 2, updatedAt: 2, status: 'done' } as never] };
  const opened: string[] = [];
  await act(async () => root.render(<TaiConversation session={s} transports={[]} voices={{}} voiceIds={{}} onVoice={() => {}} onLoadVoices={() => {}} onStart={() => {}} onStop={() => {}} onInterrupt={() => {}} composer={null}
    renderTurnChip={id => <TaiVerificationChip turnId={id} onOpen={a => opened.push(a)} />} />));
  assert.equal(qa('[data-tai-verify]').length, 0, 'no chip before an action');
  await act(async () => setVerificationChip({ turnId: 'u1', activityId: 'act-chip-0001', capabilityId: 'minutes.notes-send', title: 'Save to Apple Notes', state: 'checking', reason: 'Checking…', retrying: false, followUp: null }));
  const row = () => qa('li').find(li => li.textContent?.includes('Saved it to Notes.'))!;
  assert.ok(row().querySelector('[data-tai-verify="checking"]'), 'the chip lives inside the reply’s own row'); assert.equal(row().querySelector('.tai-verify-chip')!.textContent, 'Checking…');
  await act(async () => setVerificationChip({ turnId: 'u1', activityId: 'act-chip-0001', capabilityId: 'minutes.notes-send', title: 'Save to Apple Notes', state: 'unverified', reason: 'Not found', retrying: false, followUp: 'I couldn’t confirm that note landed in Notes. It’s in your Activity list.' }));
  assert.equal(row().querySelector('.tai-verify-chip')!.textContent, 'Unverified');
  assert.match(row().querySelector('[data-tai-verify-line]')!.textContent!, /couldn’t confirm/, 'the follow-up line sits beside the chip, in the same row');
  await act(async () => (row().querySelector('.tai-verify-chip') as HTMLButtonElement).click());
  assert.deepEqual(opened, ['act-chip-0001'], 'tapping the chip opens the Activity entry');
  await act(async () => root.render(<></>));
});

/* ── a fixture launcher for the Activity and memory routes ── */
const realFetch = globalThis.fetch;
const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_SPEECH_FIXTURE: '1' } as Record<string, string>)[k] });
const server = createServer(async (req, res) => {
  const json = (code: number, body: unknown) => { if (!res.headersSent) { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); } res.end(JSON.stringify(body)); };
  if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {});
});
await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
const port = (server.address() as { port: number }).port;
const localFetch = ((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch;
setActivityTransportForTests(localFetch); setMemoryTransportForTests(localFetch);
const base = (o: Partial<ActivityEntryInput>): ActivityEntryInput => ({ id: `act-${Math.random().toString(36).slice(2, 10)}`, capabilityId: 'minutes.notes-send', title: 'Save to Apple Notes', method: 'shortcut', effect: 'create', status: 'ran', reason: 'ran',
  why: { turnId: 'turn-1', sessionId: 's', paraphrase: 'Save “Smoke” to Notes', requestedBy: 'owner-intent' }, where: { app: 'senses', shortcut: 'TAI Save to Notes', module: 'shortcuts' }, approval: { policy: 'free', by: 'policy', at: Date.now(), what: 'text: 5 characters' },
  inputs: 'text: 5 characters', verification: { spec: 'notes.read · text-match', channel: 'independent' }, duplicateKey: null, undo: { kind: 'manual', capabilityId: null, instructions: 'Delete the note in Notes.', args: null }, evidence: null, money: null, globalLedgerRefs: [], ...o });

try {
  await provesAsync({ claim: ['v6862.activity_ledger'], id: 'v6862.f.activity_view', evidence: ['mounted-ui', 'production-callsite', 'production-behavior'], sourceRef: 'TaiActivityLedger → /launcher/tai/activity/* → activity.mjs' }, async () => {
    const notes = await activityAppend(base({}));
    await activityEvent(notes.id, 'verification', { outcome: 'verified', reason: 'Found through notes.read.', evidenceRefs: ['check:notes.read'] });
    const cal = await activityAppend(base({ capabilityId: 'sense.calendar.create', title: 'Add a calendar event', method: 'native-sense', where: { app: 'senses', shortcut: null, module: 'calendar' }, undo: { kind: 'capability', capabilityId: 'sense.calendar.delete-created', instructions: null, args: { eventId: 'fixture-event-9' } }, verification: { spec: 'sense.calendar.read · all', channel: 'independent' } }));
    await activityAppend(base({ capabilityId: 'shortcut:Buy Coffee', title: 'Buy Coffee', effect: 'spend', status: 'refused', reason: 'Spending arrives in a later build.', approval: null, verification: { spec: null, channel: null }, undo: null }));
    await act(async () => root.render(<TaiActivityLedger />));
    await waitFor(() => q('[data-chip="all"] .ui-chip-count')?.textContent === '3', 'the Activity list to load');
    assert.equal(q('[data-chip="all"] .ui-chip-count')!.textContent, '3', 'the All chip counts every entry');
    assert.equal(qa('[data-tai-activity-day]').length, 1, 'grouped by day');
    const outcomes = qa('[data-tai-activity-outcome]').map(e => e.textContent);
    assert.deepEqual([...outcomes].sort(), ['Checking…', 'Refused', 'Verified']);
    assert.equal(q('[data-tai-activity-inspector]'), null, 'no inspector until an action is picked');
    await act(async () => (q(`[data-tai-activity-entry="${notes.id}"] .tai-activity-summary`) as HTMLButtonElement).click());
    const fields = q('[data-tai-activity-inspector] .tai-activity-fields')!.textContent!;
    await act(async () => (q('[data-tai-activity-receipt]') as HTMLButtonElement).click());   // the full receipt opens on demand
    const detail = q(`[data-tai-activity-detail="${notes.id}"]`)!;
    assert.match(detail.textContent!, /Save “Smoke” to Notes/); assert.match(fields, /Approvaltext/, 'the inspector names the approval'); assert.match(detail.textContent!, /checked through notes\.read · text-match \(independent channel\)/); assert.match(detail.textContent!, /No model cost/);
    await act(async () => (q('[data-tai-activity-receipt-popover] button[aria-label="Close"]') as HTMLButtonElement).click());
    await act(async () => (q(`[data-tai-activity-entry="${cal.id}"] .tai-activity-summary`) as HTMLButtonElement).click());
    await act(async () => (q(`[data-tai-activity-undo="${cal.id}"]`) as HTMLButtonElement).click());
    assert.match(q('[data-tai-activity-undo-confirm]')!.textContent!, /Delete “Add a calendar event” from your calendar\?/, 'undo of a create asks first, every time');
    await act(async () => button('Keep', q('[data-tai-activity-undo-confirm]')!).click());
    assert.equal(q('[data-tai-activity-undo-confirm]'), null);
    // v6.8.8.3 corrective G2: one chip row (with counts), shown only for what is in the list.
    const chip = (id: string) => q(`[role="radiogroup"][aria-label="Show"] [data-chip="${id}"]`) as HTMLButtonElement | null;
    assert.deepEqual(qa('[role="radiogroup"][aria-label="Show"] [data-chip]').map(e => e.dataset.chip), ['all', 'create', 'spend'], 'the chips are only the kinds present');
    assert.equal(chip('delete'), null);
    await act(async () => chip('spend')!.click());
    assert.deepEqual(qa('[data-tai-activity-outcome]').map(e => e.textContent), ['Refused'], 'filter by kind');
    await act(async () => chip('all')!.click());
    await act(async () => button('Delete shown…').click());
    // v6.8.8 Gate A item 9 (Ty's ruling, 11-22: her spaces read TIA): the place is TIA Activity.
    assert.match(q('[data-tai-activity-confirm]')!.textContent!, /Delete 3 entries from TIA Activity\? This cannot be undone\. Memories and Global Ledger receipts are not affected\./);
    await act(async () => button('Keep', q('[data-tai-activity-confirm]')!).click());
    assert.equal(qa('[data-tai-activity-entry]').length, 3, 'nothing deleted without the confirmation');
    assert.ok(q('[data-tai-activity-export="json"]') && q('[data-tai-activity-export="csv"]'));
    await act(async () => root.render(<></>));
  });

  await provesAsync({ claim: ['v6862.verified_memory'], id: 'v6862.e.memory_verified_badge', evidence: ['mounted-ui', 'production-callsite', 'production-behavior'], sourceRef: 'TaiMemoryPanel → /launcher/tai/memory (tai-verified guarded by /tai/activity)' }, async () => {
    const e = await activityAppend(base({}));
    await assert.rejects(memoryPut({ text: 'Saved “Smoke” to Apple Notes on Oct 31.', kind: 'event', source: 'tai-verified', sourceRefs: [`activity:${e.id}`] }, { by: 'verifier' }), /verified/, 'refused while the entry is not verified');
    await activityEvent(e.id, 'verification', { outcome: 'verified', reason: 'found' });
    await memoryPut({ text: 'Saved “Smoke” to Apple Notes on Oct 31.', kind: 'event', source: 'tai-verified', sourceRefs: [`activity:${e.id}`] }, { by: 'verifier' });
    await act(async () => root.render(<TaiMemoryPanel />));
    // v6.8.8.11 s5 (Gate C3, rule 19): the row carries the badge; its actions are in the inspector beside it
    // v6.8.8.11 Gate Z.0 (rule 19): what LocAI verified she did is a receipt: not in All, and under its own chip
    await waitFor(() => !!host.querySelector('[data-chip="receipts"]'), 'the Receipts chip');
    assert.equal(qa('[data-memory]').some(x => x.textContent?.includes('Saved “Smoke”')), false, 'not among what she knows of him');
    await act(async () => (host.querySelector('[data-chip="receipts"]') as HTMLButtonElement).click());
    await waitFor(() => qa('[data-memory]').some(x => x.textContent?.includes('Saved “Smoke” to Apple Notes') && !!x.querySelector('[data-tai-memory-verified]')), 'the verified memory to load');
    const li = qa('[data-memory]').find(x => x.textContent?.includes('Saved “Smoke” to Apple Notes'))!;
    assert.ok(li.querySelector('[data-tai-memory-verified]'), 'a Verified badge');
    await act(async () => (li.querySelector('button') as HTMLButtonElement).click());
    const insp = qa('[data-tai-memory-inspector]')[0]!;
    assert.equal(insp.querySelector('[data-tai-memory-edit]'), null, 'a verified outcome is deleted, not corrected');
    await act(async () => (insp.querySelector('[data-tai-memory-delete]') as HTMLButtonElement).click());
    await waitFor(() => host.textContent!.includes('The action stays in TIA Activity'), 'the delete to finish and the note to show');
    assert.ok(host.textContent!.includes('The action stays in TIA Activity'), 'the UI says the audit trail stays');   // v6.8.8 Gate A item 9 (Ty's ruling, 11-22: her spaces read TIA)
    await act(async () => root.render(<></>));
  });
} finally { setActivityTransportForTests(null); setMemoryTransportForTests(null); services.shutdown(); await services.tai?.native.shutdown(); await new Promise<void>(r => server.close(() => r())); }

await provesAsync({ claim: ['v6862.capability_contract'], id: 'v6862.h0.what_tai_can_do', evidence: ['mounted-ui', 'production-behavior'], sourceRef: 'TaiCapabilitiesView → resolver snapshot + switches (shortcutPrefs, cloudPrefs)' }, async () => {
  resetShortcutPrefsForTests(); resetDispatcherForTests(); saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS });
  const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
  setDispatchInputsForTests((): ResolverInputs => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [mod('calendar', { operations: ['upcoming', 'create', 'deleteCreated'], permission: { calendar: 'granted' } }), mod('spotlight', { operations: ['search'] }), mod('shortcuts', { operations: ['list', 'run'] }), mod('imageSource', { operations: ['look'] }), mod('language', { operations: ['entities'] })] } } },
    consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed: true }] as never[] }, shortcuts: loadShortcutPrefs(), cloud: loadCloudPrefs(), reserved: { 'TAI Save to Notes': true, 'TAI Read Note': false, 'TAI Cloud': true, 'TAI ChatGPT': false }, navigator: true }));
  await act(async () => root.render(<TaiCapabilitiesView />));
  await waitFor(() => !!q('[data-tai-let-tai-decide]') && !!q('[data-tai-capability="cloud.apple-cloud"]') && !!q('[data-tai-capability="retrieval.weather"]'), 'What TAI can do to load');
  const decide = q('[data-tai-let-tai-decide]')!;
  assert.equal(decide.getAttribute('data-tai-let-tai-decide'), 'on', 'Let TAI decide is on by default, at the top');
  assert.ok(q('[data-tai-capability="sense.calendar.read"][data-tai-callable]'), 'calendar read: TAI can call it');
  await toggle('[data-tai-let-tai-decide] [role="switch"]');
  await waitFor(() => q('[data-tai-let-tai-decide]')?.getAttribute('data-tai-let-tai-decide') === 'off', 'Let TAI decide to read off');
  assert.equal(letTaiDecide(), false); assert.equal(q('[data-tai-let-tai-decide]')!.getAttribute('data-tai-let-tai-decide'), 'off'); assert.equal(qa('[data-tai-callable]').length, 0, 'off: no tools at all');
  await toggle('[data-tai-let-tai-decide] [role="switch"]');
  await waitFor(() => q('[data-tai-let-tai-decide]')?.getAttribute('data-tai-let-tai-decide') === 'on' && !!q('[data-tai-capability="sense.calendar.read"] .tai-capability-switch'), 'Let TAI decide to read on again');
  await toggle('[data-tai-capability="sense.calendar.read"] .tai-capability-switch');
  await waitFor(() => q('[data-tai-capability="sense.calendar.read"]')?.getAttribute('data-enabled') === 'off', 'the calendar switch to read off');
  assert.equal(q('[data-tai-capability="sense.calendar.read"]')!.getAttribute('data-enabled'), 'off'); assert.deepEqual(loadShortcutPrefs().capabilitiesOff, ['sense.calendar.read'], 'stored with TAI’s action approvals');
  await toggle('[data-tai-capability="cloud.apple-cloud"] .tai-capability-switch');
  await waitFor(() => loadCloudPrefs().appleCloud === false, 'Apple Cloud\'s switch to be stored');
  assert.equal(loadCloudPrefs().appleCloud, false, 'Apple Cloud’s switch is its existing setting');
  // v6.8.8 K2 (item 9f): "Cannot run" is kept for macOS refusing access; LocAI's own refusals say "Needs setting up".
  assert.match(q('[data-tai-capability="hub.escalate"]')!.textContent!, /Not ready[\s\S]*not loaded in this window/, 'a refused row says why (v6.8.7.5 Gate 8: the Hub is real now, and off until switched on); its one status chip says Not ready, never Cannot run');
  assert.doesNotMatch(q('[data-tai-capability="hub.escalate"]')!.textContent!, /Cannot run/);
  assert.match(q('[data-tai-capability="notes.read"]')!.textContent!, /Not set up[\s\S]*TAI Read Note/, 'an unready row says why');
  assert.match(q('[data-tai-capability="memory.recall"]')!.textContent!, /Always on/, 'no switch where LocAI needs it');
  assert.match(q('[data-tai-capability="retrieval.weather"]')!.textContent!, /coordinates you approve go to the weather service/, 'what leaves the Mac, in plain words');
  saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS }); resetShortcutPrefsForTests(); setDispatchInputsForTests(null);
  await act(async () => root.unmount());
});

finishEvidenceSuite('v6.8.6.2 capability surfaces (chip, TAI Activity, What TAI can do, Verified memories) · mounted · fixture launcher · $0');
