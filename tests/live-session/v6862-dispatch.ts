// v6.8.6.2 Gate B — the one governed dispatcher. Order (resolve → readiness/switch → policy/approval → duplicate guard →
// execute → return; phase 2 after the return), an unknown id fails closed, send/delete ask every run, spend never runs,
// cancellation, the Apple-tool-call limits, one run per id, the phase-1 latency budget (< 20 ms median added overhead
// per migrated capability), calendar date ranges (the 7-day prefetch is gone), and the migrated wrappers really going
// through the dispatcher with their sentences unchanged. Fixture inputs; no launcher, no model, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { dispatchCapability, setDispatchInputsForTests, resetDispatcherForTests, dispatchLog, confirmCapabilityRun, onCapabilityPhase2, setDuplicateGuard, registerCapabilityExecutor, type Executor } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, recordShortcutListing, resetShortcutPrefsForTests, setCapabilitySwitch, setLetTaiDecide, setShortcutApproval, setShortcutToolCard } from '../../src/utils/tai/shortcutPrefs';
import { hostNavigate, setTaiNavigator } from '../../src/utils/tai/navIntent';
import { withMicChoice } from '../../src/utils/tai/micIntent';
import { withMemory } from '../../src/utils/tai/memory/withMemory';
import { calendarRange, defaultCalendarRange } from '../../src/utils/tai/senses/calendarRange';
import { createSenseContext } from '../../src/utils/tai/senses/senseContext';
import '../../src/utils/tai/senses/calendar';
import type { TaiResponder } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: ['v6862.dispatcher'] };
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
let calendarArmed = true;
const inputs = (): ResolverInputs => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [mod('calendar', { operations: ['upcoming', 'create', 'deleteCreated'], permission: { calendar: 'granted' } }), mod('spotlight', { operations: ['search'] }), mod('imageSource', { operations: ['look'] }), mod('shortcuts', { operations: ['list', 'run'] }), mod('language', { operations: ['entities'] })] } } },
  consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed: calendarArmed }, { id: 'spotlight', kind: 'standing', armed: true, scopes: ['/Users/o/Music'] }] as never[] },
  shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': true, 'TAI ChatGPT': true }, navigator: true });
const fresh = () => { resetDispatcherForTests(); resetShortcutPrefsForTests(); setDispatchInputsForTests(inputs); calendarArmed = true; };
const tick = () => new Promise(r => setTimeout(r, 5));
const ok = (v: unknown = 'done'): Executor => async () => ({ value: v });

fresh();
await provesAsync({ ...C, id: 'v6862.b.order_and_phase2_after_reply', evidence: 'production-behavior', sourceRef: 'capabilities/dispatch.ts dispatchCapability' }, async () => {
  const steps: string[] = [];
  onCapabilityPhase2(r => { steps.push(`phase2:${r.status}`); });
  setDuplicateGuard(() => { steps.push('duplicate-guard'); return null; });
  const out = await dispatchCapability({ id: 'sense.calendar.create', args: { title: 'Lunch', start: '2026-11-05T12:00:00Z', end: '2026-11-05T13:00:00Z' }, requestedBy: 'owner-intent',
    approve: async () => { steps.push('approve'); return { approved: true }; }, exec: async () => { steps.push('exec'); return { value: { created: true } }; } });
  steps.push('returned');
  assert.equal(out.status, 'ran'); assert.ok(out.pendingVerification, 'a create hands back pendingVerification');
  assert.deepEqual(steps, ['duplicate-guard', 'approve', 'duplicate-guard', 'exec', 'returned'], 'v6.8.8.8 s10Z (F6): the duplicate guard, the approval, the duplicate guard again, then the binding; phase 2 has not run when TAI can speak');
  await out.pendingVerification; assert.deepEqual(steps.slice(-1), ['phase2:ran'], 'phase 2 runs after the return');
  const read = await dispatchCapability({ id: 'projects.files.list', args: { project: 'Meetings' }, requestedBy: 'owner-intent', exec: ok([]) });
  assert.equal(read.status, 'ran'); assert.ok(read.pendingVerification, 'a read with phase-2 listeners still resolves (receipt-only, nothing written)');
});

fresh();
await provesAsync({ ...C, id: 'v6862.b.fail_closed_and_refusals', evidence: 'production-behavior', sourceRef: 'dispatch.ts refusalFor' }, async () => {
  let ran = 0; const exec: Executor = async () => { ran++; return { value: 1 }; };
  assert.equal((await dispatchCapability({ id: 'no.such.capability', requestedBy: 'owner-intent', exec })).status, 'refused');
  assert.match((await dispatchCapability({ id: 'no.such.capability', requestedBy: 'owner-intent', exec })).reason, /no capability called/);
  setCapabilitySwitch('nav.open', false);
  const off = await dispatchCapability({ id: 'nav.open', args: { destination: 'projects' }, requestedBy: 'owner-intent', exec });
  assert.equal(off.status, 'refused'); assert.match(off.reason, /switched off/); setCapabilitySwitch('nav.open', true);
  calendarArmed = false;
  assert.equal((await dispatchCapability({ id: 'sense.calendar.read', requestedBy: 'owner-intent', exec })).status, 'refused', 'consent not in place: refused');
  calendarArmed = true;
  const hub = await dispatchCapability({ id: 'hub.escalate', requestedBy: 'owner-intent', exec, approve: async () => ({ approved: true }) });
  // v6.8.7.5 Gate 8: the Hub is a real capability now, off until the owner switches it on. Off refuses with its own sentence;
  // the blanket spend refusal for everything else is covered in tests/hub-execution/v6875-gate8.ts.
  assert.equal(hub.status, 'refused'); assert.equal(hub.reason, 'The Hub is switched off in What TIA can do.');
  assert.equal(ran, 0, 'nothing refused ever reached its binding');
});

fresh();
await provesAsync({ ...C, id: 'v6862.b.send_delete_always_ask_spend_refused', evidence: 'production-behavior', sourceRef: 'dispatch.ts approval + confirmCapabilityRun; policy.ts' }, async () => {
  recordShortcutListing(['Text Sam', 'Buy Coffee', 'Clean Downloads'], false, 1);
  for (const n of ['Text Sam', 'Buy Coffee', 'Clean Downloads']) setShortcutApproval(n, 'free');
  setShortcutToolCard('Text Sam', { input: 'text', output: 'nothing', effect: 'send' });
  setShortcutToolCard('Buy Coffee', { input: 'none', output: 'nothing', effect: 'spend' });
  setShortcutToolCard('Clean Downloads', { input: 'none', output: 'nothing', effect: 'delete' });
  let asked = 0, ran = 0; const exec: Executor = async () => { ran++; return { value: 'ok' }; };
  const approve = async () => { asked++; return { approved: true }; };
  for (const id of ['shortcut:Text Sam', 'shortcut:Clean Downloads']) {
    assert.equal((await dispatchCapability({ id, args: { input: 'hi' }, requestedBy: 'owner-intent', exec })).status, 'refused', `${id}: no confirmation, no run (Run freely does not apply)`);
    await dispatchCapability({ id, args: { input: 'hi' }, requestedBy: 'owner-intent', exec, approve });
    await dispatchCapability({ id, args: { input: 'hi' }, requestedBy: 'owner-intent', exec, approve });
  }
  assert.equal(asked, 4, 'asked every run, no remembered consent'); assert.equal(ran, 4);
  const token = confirmCapabilityRun('shortcut:Text Sam', { input: 'hi' });
  assert.equal((await dispatchCapability({ id: 'shortcut:Text Sam', args: { input: 'hi' }, requestedBy: 'owner-intent', exec, confirmation: token })).status, 'ran');
  const again = await dispatchCapability({ id: 'shortcut:Text Sam', args: { input: 'hi' }, requestedBy: 'owner-intent', exec, confirmation: token });
  // v6.8.6.6 Gate 2a: the reused confirmation names an action that already ran: it reads that record and runs nothing.
  assert.equal(again.status, 'duplicate', 'a confirmation is single use'); assert.equal(again.existingAction?.outcome, 'completed'); assert.equal(ran, 5, 'not executed twice');
  const other = confirmCapabilityRun('shortcut:Text Sam', { input: 'hi' });
  assert.equal((await dispatchCapability({ id: 'shortcut:Text Sam', args: { input: 'something else' }, requestedBy: 'owner-intent', exec, confirmation: other })).status, 'refused', 'bound to the exact arguments');
  const spend = await dispatchCapability({ id: 'shortcut:Buy Coffee', requestedBy: 'owner-intent', exec, approve });
  assert.equal(spend.status, 'refused'); assert.match(spend.reason, /later build/); assert.equal(ran, 5);
});

fresh();
await provesAsync({ ...C, id: 'v6862.b.cancellation', evidence: 'production-behavior', sourceRef: 'dispatch.ts signal handling' }, async () => {
  const records: string[] = []; onCapabilityPhase2(r => { records.push(r.status); });
  const ac = new AbortController(); ac.abort();
  let ran = 0;
  assert.equal((await dispatchCapability({ id: 'scribe.start', requestedBy: 'owner-intent', signal: ac.signal, exec: async () => { ran++; return { value: 1 }; } })).status, 'cancelled');
  assert.equal(ran, 0, 'cancelling a turn cancels phase 1');
  const ac2 = new AbortController();
  const out = await dispatchCapability({ id: 'scribe.start', requestedBy: 'owner-intent', signal: ac2.signal, exec: async () => { ran++; ac2.abort(); throw new DOMException('stopped', 'AbortError'); } });
  // v6.8.6.6 Gate 2a: cancelled after the action started, its effect cannot be confirmed: uncertain, never "cancelled".
  assert.equal(out.status, 'uncertain'); assert.match(out.reason, /can't confirm whether/); await out.pendingVerification;
  assert.ok(records.includes('uncertain'), 'an action that started is still recorded in phase 2');
});

fresh();
await provesAsync({ ...C, id: 'v6862.b.apple_tool_call_limits', evidence: 'production-behavior', sourceRef: 'dispatch.ts refusalFor (apple-tool-call)' }, async () => {
  let ran = 0;
  registerCapabilityExecutor('projects.files.list', async () => { ran++; return { value: 'Minutes – Design review.md' }; });
  assert.equal((await dispatchCapability({ id: 'projects.files.list', args: { project: 'Meetings' }, requestedBy: 'apple-tool-call' })).status, 'ran', 'a model-callable read runs');
  for (const id of ['sense.calendar.create', 'minutes.notes-send', 'mic.choose', 'nav.open', 'retrieval.weather', 'cloud.apple-cloud', 'hub.escalate'])
    assert.equal((await dispatchCapability({ id, args: {}, requestedBy: 'apple-tool-call', approve: async () => ({ approved: true }) })).status, 'refused', `${id} is refused whatever the model names`);
  assert.equal((await dispatchCapability({ id: 'projects.files.list', requestedBy: 'apple-tool-call', exec: async () => ({ value: 'x' }) })).status, 'refused', 'a model cannot supply an implementation');
  setLetTaiDecide(false);
  const off = await dispatchCapability({ id: 'projects.files.list', requestedBy: 'apple-tool-call' });
  assert.equal(off.status, 'refused'); assert.match(off.reason, /Let TIA decide is off/); setLetTaiDecide(true);
  assert.equal((await dispatchCapability({ id: 'projects.files.list', args: { project: 'Meetings' }, requestedBy: 'owner-intent' })).status, 'ran', 'the owner can still ask');
  assert.equal(ran, 2);
});

fresh();
await provesAsync({ ...C, id: 'v6862.b.one_run_per_id', evidence: 'production-behavior', sourceRef: 'dispatch.ts running map' }, async () => {
  const order: string[] = []; let release: () => void = () => {};
  const slow: Executor = async () => { order.push('a-start'); await new Promise<void>(r => { release = r; }); order.push('a-end'); return { value: 1 }; };
  const a = dispatchCapability({ id: 'mic.choose', requestedBy: 'owner-intent', exec: slow });
  await tick();
  const b = dispatchCapability({ id: 'mic.choose', requestedBy: 'owner-intent', exec: async () => { order.push('b'); return { value: 2 }; } });
  await tick(); assert.deepEqual(order, ['a-start'], 'the second run waits'); release();
  await Promise.all([a, b]); assert.deepEqual(order, ['a-start', 'a-end', 'b']);
});

fresh();
await provesAsync({ ...C, id: 'v6862.b.phase1_latency_budget', evidence: 'production-behavior', sourceRef: 'dispatch.ts overheadMs (fixture inputs; excludes approval wait and the binding)', detail: 'median added phase-1 overhead per migrated capability, 25 runs each, vs the binding alone' }, async () => {
  recordShortcutListing(['Morning Brief'], false, 1); setShortcutApproval('Morning Brief', 'free'); setShortcutToolCard('Morning Brief', { input: 'none', output: 'text', effect: 'read' });
  const ids = ['nav.open', 'mic.choose', 'shortcut:Morning Brief', 'shortcuts.refresh', 'cloud.apple-cloud', 'cloud.macgpt', 'memory.recall', 'memory.remember', 'scribe.start', 'minutes.project-save', 'minutes.notes-send',
    'retrieval.weather', 'retrieval.locai-source', 'retrieval.governor-advice', 'sense.spotlight.search', 'sense.calendar.read', 'sense.calendar.create', 'sense.look'];
  const medians: Record<string, number> = {};
  for (const id of ids) {
    const xs: number[] = [];
    for (let i = 0; i < 25; i++) {
      const out = await dispatchCapability({ id, args: { n: i }, requestedBy: id.startsWith('cloud.') ? 'system' : 'owner-intent', exec: ok(), approve: async () => ({ approved: true }), readinessCheckedByBinding: true });
      assert.equal(out.status, 'ran', `${id}: ${out.reason}`); xs.push(out.overheadMs);
    }
    xs.sort((a, b) => a - b); medians[id] = xs[12];
    assert.ok(medians[id] < 20, `${id}: median added overhead ${medians[id]} ms`);
  }
  console.log(`phase-1 overhead medians (ms): ${JSON.stringify(medians)}`);
});

fresh();
proves({ ...C, id: 'v6862.b.calendar_ranges', evidence: 'production-behavior', sourceRef: 'senses/calendarRange.ts calendarRange' }, () => {
  const now = new Date(2026, 9, 29, 10, 0);   // Thursday Oct 29, 2026
  const day = (t: string) => { const r = calendarRange(t, now); return [r.start.toDateString(), Math.round((r.end.getTime() - r.start.getTime()) / 86400000)]; };
  assert.deepEqual(day("what's on my calendar tomorrow?"), [new Date(2026, 9, 30).toDateString(), 1]);
  assert.deepEqual(day('anything on the 14th?'), [new Date(2026, 10, 14).toDateString(), 1], 'the 14th: next month when this month’s has passed');
  assert.deepEqual(day("what's on Thursday?"), [new Date(2026, 9, 29).toDateString(), 1], 'Thursday is today on a Thursday');
  assert.deepEqual(day("what's on next Thursday?"), [new Date(2026, 10, 5).toDateString(), 1]);
  assert.deepEqual(day('do I have anything on November 20?'), [new Date(2026, 10, 20).toDateString(), 1], 'more than 7 days out: the old prefetch could not answer this');
  assert.deepEqual(day('what about next week?'), [new Date(2026, 10, 2).toDateString(), 7]);
  assert.deepEqual(day("what's coming up?"), [new Date(2026, 9, 29).toDateString(), 7], 'no day named: the v6.8.5 window');
  assert.equal(calendarRange("what's coming up?", now).isDefault, true);
  assert.deepEqual(day('in 30 days'), [new Date(2026, 10, 28).toDateString(), 1]);
  assert.equal(defaultCalendarRange(now).label, 'the next 7 days');
});

fresh();
await provesAsync({ ...C, id: 'v6862.b.calendar_read_replaces_prefetch', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'senseContext.forTurn → dispatcher → sense.calendar.read binding' }, async () => {
  const asked: Array<{ start: string; end: string }> = [];
  registerCapabilityExecutor('sense.calendar.read', async (args) => { asked.push({ start: String(args.start), end: String(args.end) }); return { value: { events: [{ title: 'Chicago trip', start: new Date(2026, 10, 14, 9).toISOString(), end: new Date(2026, 10, 14, 11).toISOString(), allDay: false, calendar: 'Travel', location: '' }], ms: 3 } }; });
  const senses = createSenseContext();
  const s = await senses.forTurn('calendar', undefined, 'anything on the 14th?');
  assert.deepEqual(s.facts.map(f => f.id), ['calendar-read']); assert.equal(asked.length, 1);
  const days = (Date.parse(asked[0].end) - Date.parse(asked[0].start)) / 86400000;
  assert.equal(new Date(asked[0].start).getDate(), 14); assert.ok(days >= 0.95 && days <= 1.05, 'one named day, not a fixed 7-day window');
  assert.match(s.context!.text, /Chicago trip/); assert.equal(s.context!.count, 1);
  assert.ok(dispatchLog().some(e => e.id === 'sense.calendar.read' && e.status === 'ran'), 'through the dispatcher');
  assert.equal((await senses.forTurn('math', undefined, '2+2')).context, undefined, 'events only on calendar turns'); assert.equal(asked.length, 1);
  calendarArmed = false;
  // Gate S R1 (PROGRESS R-05): off, no read and no ability fact; TAI is told it cannot see the calendar (and not to offer).
  const off = await senses.forTurn('calendar', undefined, 'tomorrow?');
  assert.deepEqual(off.facts.map(f => f.id), ['calendar-not-read'], 'off: no read, an explicit cannot-see fact'); assert.equal(off.context, undefined); assert.equal(asked.length, 1);
  assert.deepEqual(await senses.forTurn('math', undefined, '2+2'), { facts: [] }, 'off, and not a calendar question: nothing at all');
});

fresh();
await provesAsync({ ...C, id: 'v6862.b.wrappers_through_dispatcher', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'navIntent / micIntent / withMemory → dispatchCapability' }, async () => {
  const went: string[] = [];
  const undo = setTaiNavigator(async d => { went.push(d); return 'committed'; });
  assert.deepEqual(await hostNavigate('take me to Projects'), { text: "Here's Projects.", reason: 'Host navigation to projects committed; said after the route changed.' }, 'the sentence is unchanged');
  assert.deepEqual(went, ['projects']);
  setCapabilitySwitch('nav.open', false);
  const off = await hostNavigate('take me to the gallery'); assert.match(off!.text, /switched off/); assert.deepEqual(went, ['projects'], 'switched off: nothing opened');
  setCapabilitySwitch('nav.open', true); undo();
  const brain: TaiResponder = { source: 'qwen-local', label: 'stub', async respond() { return 'brain'; } };
  const mic = withMicChoice(brain, { list: async () => ({ inputs: [{ uid: 'iphone-1', name: 'Ty’s iPhone Microphone', kind: 'iphone', isDefault: false } as never] }) as never });
  const said = await mic.respond('use my iPhone mic', { turnIndex: 1 });
  assert.match(said, /^Okay, I’ll use Ty’s iPhone Microphone from the next time the mic starts\./);
  const mem = withMemory(brain, { search: async () => ({ basis: 'keyword', model: null, hits: [] }) });
  // TEST-R3-01 (rewrite R-17, Stage 3): "hello" is a simple turn, which recalls nothing since Gate S round 3 (TOOLS-01,
  // claim v6863.r3_tool_relevance). The property kept: a turn that does recall goes through the dispatcher.
  const before = dispatchLog().filter(e => e.id === 'memory.recall').length;
  assert.equal(await mem.respond('hello', { turnIndex: 2 }), 'brain');
  assert.equal(dispatchLog().filter(e => e.id === 'memory.recall').length, before, 'a simple turn recalls nothing');
  assert.equal(await mem.respond('what did I decide about the garden studio last week?', { turnIndex: 3 }), 'brain');
  const ids = dispatchLog().map(e => `${e.id}:${e.status}`);
  for (const want of ['nav.open:ran', 'nav.open:refused', 'mic.choose:ran', 'memory.recall:ran']) assert.ok(ids.includes(want), `${want} in ${ids.join(', ')}`);
});

setDispatchInputsForTests(null);
finishEvidenceSuite('v6.8.6.2 Gate B — the governed dispatcher, migrated capabilities and calendar ranges · fixtures · $0');
