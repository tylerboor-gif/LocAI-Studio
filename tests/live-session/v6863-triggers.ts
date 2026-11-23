// v6.8.6.3 Stage 3 Gate G — triggers and the morning brief. Production code: the launcher's trigger store and scheduler
// (scripts/tai-store/triggers.mjs, its routes driven in-process through the browser client), the runner
// (triggers/runner.ts), the brief (triggers/brief.ts), the next-conversation notice (triggers/nextConversation.ts), the
// REAL governed dispatcher with trigger origin, and Remote TAI's external trigger route (real HTTP listener). A fake
// clock drives the schedule. Capability writes and reads are recording stand-ins. Nothing here is evidence about the
// owner's Mac, macOS notifications, the Apple model, Open-Meteo or the phone.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';
import { createTriggers, lastDue, nextDue, inQuietHours, MORNING_BRIEF_ID } from '../../scripts/tai-store/triggers.mjs';
import { createRemoteTai, REMOTE_ROUTES } from '../../scripts/remote/remote-tai.mjs';
import { dispatchCapability, setDispatchInputsForTests, resetDispatcherForTests, onCapabilityPhase2, registerCapabilityExecutor, type Phase2Record, type ApprovalAnswer } from '../../src/utils/tai/capabilities/dispatch';
import { declaredCapability } from '../../src/utils/tai/capabilities/declared';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { loadShortcutPrefs } from '../../src/utils/tai/shortcutPrefs';
import { loadCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { setTriggersTransportForTests, triggersView, saveTrigger, enableTrigger, nextTriggerRun as nextTriggerRunAPI, postTriggerOutcome, runTriggerNow, resolveTriggerPending } from '../../src/utils/tai/triggers/client';
import { executeTriggerRun, scanCalendarTriggers } from '../../src/utils/tai/triggers/runner';
import { buildMorningBrief } from '../../src/utils/tai/triggers/brief';
import { withTriggerNotices } from '../../src/utils/tai/triggers/nextConversation';
import { decideTriggerPending } from '../../src/utils/tai/triggers/approvals';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6863.g_triggers' } as const;
const MON = new Date(2026, 10, 2, 6, 0).getTime();   // Monday, Nov 2 2026, 06:00 local
let clock = MON;
const dir = mkdtempSync(join(tmpdir(), 'locai-triggers-test-'));
let store = createTriggers({ dir, now: () => clock, autoTick: false });
const shim = (s: ReturnType<typeof createTriggers> | ReturnType<typeof createRemoteTai>, prefix = '/launcher') => (async (input: RequestInfo | URL, init?: RequestInit) => {
  const u = new URL(String(input).replace(prefix, 'http://launcher.invalid'));
  let code = 0, body: unknown = null;
  await s.handleLocal(u, { method: init?.method ?? 'GET' } as never, (c: number, b: unknown) => { code = c; body = b; }, async () => ({ body: init?.body ? JSON.parse(String(init.body)) : {} }));
  return new Response(JSON.stringify(body), { status: code || 404 });
}) as typeof fetch;
setTriggersTransportForTests(shim(store));

// R-24 (owner decision #92): online schedule fixtures maintain the actual runner lease. Outage fixtures do not.
const nextTriggerRun = (wait: number) => nextTriggerRunAPI(wait, 'fixture-runner');
function advanceClock(target: number) { store.runnerHeartbeat('fixture-runner'); while (clock < target) { clock = Math.min(target, clock + 30000); store.runnerHeartbeat('fixture-runner'); } }
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
const inputs = (): ResolverInputs => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [mod('calendar', { operations: ['upcoming', 'create', 'deleteCreated'], permission: { calendar: 'granted' } }), mod('imageSource', { operations: ['look'] })] } } } as never,
  consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed: true }] as never[] }, shortcuts: loadShortcutPrefs(), cloud: { ...loadCloudPrefs(), appleCloud: true }, reserved: { 'TAI Cloud': true }, navigator: true });
resetDispatcherForTests(); setDispatchInputsForTests(inputs);
const phase2: Phase2Record[] = []; onCapabilityPhase2(r => { phase2.push(r); });
const ran: Array<{ id: string; args: Record<string, unknown> }> = [];
const events = (dayOffset: number, h: number, title: string) => { const d = new Date(clock); return { title, start: new Date(d.getFullYear(), d.getMonth(), d.getDate() + dayOffset, h).toISOString(), end: new Date(d.getFullYear(), d.getMonth(), d.getDate() + dayOffset, h + 1).toISOString(), allDay: false, calendar: 'Home', location: '', eventId: `e-${title}` }; };
let calendar = [events(0, 9, 'Dentist'), events(0, 14, 'Mix review')];
for (const id of ['sense.calendar.read', 'sense.calendar.create', 'sense.calendar.delete-created', 'memory.remember', 'cloud.apple-cloud', 'hub.escalate', 'sense.look']) {
  registerCapabilityExecutor(declaredCapability(id)!.binding.handler!, async (args) => { ran.push({ id, args }); return { value: id === 'sense.calendar.read' ? { events: calendar.filter(e => Date.parse(e.end) > Date.parse(String(args.start)) && Date.parse(e.start) < Date.parse(String(args.end))), ms: 1 } : { created: true, calendar: 'Home' } }; });
}
const notified: string[] = [];
const deps = { notify: (t: string, b: string) => { notified.push(`${t}: ${b}`); return 'requested' as const; }, compose: async () => 'You have the Dentist at 9:00 AM. Have a good day.', activity: async () => [] as never[], now: () => clock };
const claimAndRun = async (d: Partial<typeof deps> = {}) => { const { run, trigger } = await nextTriggerRun(0); if (!run || !trigger) return null; const out = await executeTriggerRun(run, trigger, { ...deps, ...d }); await postTriggerOutcome(out); return out; };
const runs = async () => (await triggersView()).runs;

await provesAsync({ ...C, id: 'v6863.g.schedule_math_quiet_hours_dst', evidence: ['production-behavior'], sourceRef: 'triggers.mjs lastDue / nextDue / inQuietHours' }, async () => {
  const sch = { time: '07:30', days: [1, 2, 3, 4, 5] };
  assert.equal(lastDue(sch, new Date(2026, 10, 2, 7, 29).getTime()), new Date(2026, 9, 30, 7, 30).getTime(), 'before 7:30 Monday → last Friday');
  assert.equal(nextDue(sch, new Date(2026, 10, 6, 8, 0).getTime()), new Date(2026, 10, 9, 7, 30).getTime(), 'Friday after → Monday');
  assert.ok(inQuietHours({ start: '22:00', end: '07:00' }, new Date(2026, 10, 2, 23, 0).getTime())); assert.ok(inQuietHours({ start: '22:00', end: '07:00' }, new Date(2026, 10, 2, 6, 59).getTime()));
  assert.ok(!inQuietHours({ start: '22:00', end: '07:00' }, new Date(2026, 10, 2, 7, 0).getTime()));
  // DST (US, Nov 1 2026): a 07:30 schedule is 07:30 local on both sides.
  assert.equal(new Date(lastDue({ time: '07:30', days: [0, 1, 2, 3, 4, 5, 6] }, new Date(2026, 10, 1, 9, 0).getTime())!).getHours(), 7);
});

await provesAsync({ ...C, id: 'v6863.g.brief_built_in_off_and_schedule_fires_once', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'triggers.mjs MORNING_BRIEF + tick + next/outcome; runner.executeTriggerRun; brief.buildMorningBrief' }, async () => {
  let v = await triggersView(); const brief = v.triggers.find(t => t.id === MORNING_BRIEF_ID)!;
  assert.equal(brief.enabled, false, 'the morning brief is off until the owner turns it on'); assert.equal(brief.action.kind, 'brief');
  await enableTrigger(MORNING_BRIEF_ID, true);
  advanceClock(new Date(2026, 10, 2, 7, 31).getTime()); v = await triggersView();
  assert.deepEqual((await runs()).map(r => r.status), ['queued']);
  const out = (await claimAndRun())!;
  assert.equal(out.status, 'done'); assert.equal(out.composedBy, 'template', 'incomplete model summary cannot replace canonical sections'); assert.match(out.text!, /Dentist/); assert.match(out.text!, /Weather is off for the brief/);
  // Ty's 11-22 ruling (v6.8.8 decision 6): what she shows or says reads TIA.
  assert.deepEqual(notified, ['TIA · Morning brief: Today: 9:00 AM Dentist']);
  v = await triggersView(); assert.equal(v.runs[0].status, 'done'); assert.equal(v.runs[0].delivered?.remote, true); assert.equal(v.runs[0].delivered?.nextConversation, true);
  advanceClock(clock + 60_000); await triggersView(); assert.equal((await runs()).length, 1, 'a later tick does not fire again');
  await new Promise(r => setTimeout(r, 20));
  const calRead = phase2.filter(p => p.capability.id === 'sense.calendar.read').at(-1); assert.equal(calRead?.request.origin, `trigger:${MORNING_BRIEF_ID}`);
});

await provesAsync({ ...C, id: 'v6863.g.downtime_reports_one_missed_never_stacks', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'triggers.mjs tick (grace, dueCount) + load() interrupted/missed' }, async () => {
  clock = new Date(2026, 10, 5, 9, 0).getTime();   // Thursday 09:00: Tue, Wed and Thu 07:30 passed while "down"
  await triggersView();
  const r = (await runs()).filter(x => x.triggerId === MORNING_BRIEF_ID);
  assert.deepEqual(r.map(x => x.status), ['missed', 'done']); assert.match(r[0].summary!, /missed 3 times/); assert.match(r[0].summary!, /not run late/);
  assert.equal((await nextTriggerRun(0)).run, null, 'nothing to run late');
  // A queued run no window picked up becomes missed after the grace.
  advanceClock(new Date(2026, 10, 6, 7, 31).getTime()); await triggersView(); assert.equal((await runs())[0].status, 'queued');
  clock += 11 * 60_000; await triggersView(); assert.equal((await runs())[0].status, 'missed'); assert.match((await runs())[0].summary!, /No LocAI window/);
  // A restart with a run in progress records it as interrupted and never re-runs it.
  advanceClock(new Date(2026, 10, 9, 7, 31).getTime()); await triggersView(); await nextTriggerRun(0);
  store = createTriggers({ dir, now: () => clock, autoTick: false }); setTriggersTransportForTests(shim(store));
  assert.equal((await runs())[0].status, 'interrupted'); assert.equal((await nextTriggerRun(0)).run, null);
  await enableTrigger(MORNING_BRIEF_ID, false);
});

await provesAsync({ ...C, id: 'v6863.g.quiet_hours_hold', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'triggers.mjs tick inQuietHours' }, async () => {
  const v = await saveTrigger({ name: 'Night note', kind: 'schedule', schedule: { time: '23:00', days: [0, 1, 2, 3, 4, 5, 6] }, action: { kind: 'instruction', text: 'Stretch.' }, quietHours: { start: '22:00', end: '07:00' }, enabled: true } as never);
  const t = v.triggers.find(x => x.name === 'Night note')!; await enableTrigger(t.id, true);
  advanceClock(new Date(2026, 10, 9, 23, 1).getTime()); await triggersView();
  const r = (await runs()).find(x => x.triggerId === t.id)!; assert.equal(r.status, 'held-quiet'); assert.equal((await nextTriggerRun(0)).run, null, 'held: nothing runs');
  await enableTrigger(t.id, false);
});

let pendingCreate = '';
await provesAsync({ ...C, id: 'v6863.g.unattended_authority_reads_run_asks_wait_spend_look_cloud_refused', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'runner.executeTriggerRun → dispatch.ts trigger branch (origin trigger:<id>) + pending approvals' }, async () => {
  const mk = async (name: string, capabilityId: string, args: Record<string, unknown> = {}, allowEgress = false) => {
    const v = await saveTrigger({ name, kind: 'external', action: { kind: 'capability', capabilityId, args }, allowEgress, delivery: { mac: false, remote: false, nextConversation: false } } as never);
    const t = v.triggers.find(x => x.name === name)!; await enableTrigger(t.id, true);
    assert.equal(store.fireExternal(name, 'test').code, 202); return (await claimAndRun())!;
  };
  ran.length = 0;
  const read = await mk('Read today', 'sense.calendar.read', { start: new Date(clock).toISOString(), end: new Date(clock + 86400000).toISOString() });
  assert.equal(read.status, 'done'); assert.deepEqual(ran.map(r => r.id), ['sense.calendar.read'], 'a read runs unattended');
  const free = await mk('Remember', 'memory.remember', { text: 'x', kind: 'fact' }); assert.equal(free.status, 'done', 'a create set to run freely runs');
  ran.length = 0;
  const ev = { title: 'Gym', start: '2026-11-10T18:00:00.000Z', end: '2026-11-10T19:00:00.000Z', notes: '' };
  const create = await mk('Add gym', 'sense.calendar.create', ev);
  assert.equal(create.status, 'waiting-approval'); assert.equal(ran.length, 0, 'a create set to Ask never runs unattended');
  const del = await mk('Undo', 'sense.calendar.delete-created', { eventId: 'e-1' }); assert.equal(del.status, 'waiting-approval'); assert.equal(ran.length, 0, 'a delete never runs unattended');
  const spend = await mk('Escalate', 'hub.escalate'); assert.equal(spend.status, 'refused'); assert.match(spend.summary, /spend|paid|cost|money|Hub/i);
  const look = await mk('Peek', 'sense.look', { source: 'camera' }); assert.equal(look.status, 'refused'); assert.match(look.summary, /never runs unattended/);
  const cloud = await mk('Ask cloud', 'cloud.apple-cloud', { trigger: 'owner' }); assert.equal(cloud.status, 'refused'); assert.match(cloud.summary, /keep everything on this Mac/);
  assert.equal(ran.length, 0, 'nothing ran for create/delete/spend/look/cloud');
  const v = await triggersView(); const p = v.pending.filter(x => x.status === 'waiting');
  assert.deepEqual(p.map(x => x.capabilityId).sort(), ['sense.calendar.create', 'sense.calendar.delete-created']);
  assert.deepEqual(p.find(x => x.capabilityId === 'sense.calendar.create')!.fields.map(f => f.label), ['Title', 'Starts', 'Ends']);
  pendingCreate = p.find(x => x.capabilityId === 'sense.calendar.create')!.id;
  await new Promise(r => setTimeout(r, 20));
  const rec = phase2.filter(r => r.capability.id === 'sense.calendar.create').at(-1)!; assert.equal(rec.status, 'declined'); assert.match(rec.request.origin!, /^trigger:trg-/); assert.match(rec.approval!.by, /pending approval filed/);
  // The owner approves later: one run, through the dispatcher, as the owner's own confirmed request.
  await decideTriggerPending(pendingCreate, true);
  assert.deepEqual(ran.map(x => x.id), ['sense.calendar.create']);
  await assert.rejects(resolveTriggerPending(pendingCreate, 'approved'), /no longer waiting/, 'single use');
  await resolveTriggerPending(p.find(x => x.capabilityId === 'sense.calendar.delete-created')!.id, 'declined'); assert.equal(ran.length, 1, 'declined: nothing ran');
});

await provesAsync({ ...C, id: 'v6863.g.trigger_and_local_turns_never_share_authority', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'origin per turn: runner binds trigger-<run>; a concurrent Mac dispatch keeps its own approval' }, async () => {
  ran.length = 0; const before = (await triggersView()).pending.length;
  assert.equal(store.fireExternal('Add gym', 'test').code, 202);
  const { run, trigger } = await nextTriggerRun(0);
  const macAsked: string[] = [];
  const [trig, mac] = await Promise.all([executeTriggerRun(run!, trigger!, deps),
    dispatchCapability({ id: 'sense.calendar.create', args: { title: 'Mac', start: '2026-11-11T18:00:00.000Z', end: '2026-11-11T19:00:00.000Z', notes: '' }, requestedBy: 'owner-intent', turnId: 'typed-mac', approve: async (c): Promise<ApprovalAnswer> => { macAsked.push(c.id); return { approved: true }; } })]);
  await postTriggerOutcome(trig);
  assert.equal(trig.status, 'waiting-approval'); assert.equal(mac.status, 'ran'); assert.deepEqual(macAsked, ['sense.calendar.create']);
  assert.deepEqual(ran.map(r => r.args.title), ['Mac'], 'only the owner-approved Mac run wrote');
  assert.equal((await triggersView()).pending.length, before + 1);
});

await provesAsync({ ...C, id: 'v6863.g.brief_bounded_truthful_and_egress_gated', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'brief.buildMorningBrief (sections, bounds, compose check) + dispatch trigger egress + standing read approval' }, async () => {
  calendar = Array.from({ length: 12 }, (_, i) => events(0, 8 + (i % 10), `Session ${i + 1}`));
  const turnId = 'trigger-brief-test';
  const { bindTurnOrigin, closeTurnOrigin } = await import('../../src/utils/tai/origin/turnOrigin');
  const standing = { latitude: 41.9, longitude: -87.6, nonCommercial: true };
  const approve = async (c: { id: string; effect: string }, args: Record<string, unknown>) => c.effect === 'read' && JSON.stringify(args) === JSON.stringify(standing) ? { approved: true, by: 'owner standing approval (trigger Morning brief)' } : { approved: false, by: 'unattended (trigger): pending approval filed' };
  // Zero egress by default: weather is refused even with the owner's coordinates saved.
  bindTurnOrigin(turnId, { kind: 'trigger', triggerId: MORNING_BRIEF_ID, name: 'Morning brief', allowCloud: false, approve: approve as never });
  const b1 = await buildMorningBrief({ dispatch: dispatchCapability, turnId, now: new Date(clock), weather: { latitude: 41.9, longitude: -87.6 },
    activity: async () => [{ id: 'a', createdAt: clock - 3600000, title: 'Add a calendar event', status: 'ran', outcome: 'unverified', capabilityId: 'sense.calendar.create', verification: { spec: 'calendar readback' } }] as never, pendingApprovals: 2,
    compose: async () => 'You start at 6:15 AM with Session 1.' });
  closeTurnOrigin(turnId);
  assert.equal(b1.composedBy, 'template', 'a model time not in the facts is never used'); assert.match(b1.notes.join(' '), /named something not in the facts/);
  assert.equal(b1.sections.find(s => s.id === 'calendar')!.lines.length, 8); assert.match(b1.sections[0].lines[7], /^and 5 more$/);
  assert.match(b1.sections.find(s => s.id === 'weather')!.lines[0], /^Weather not included: .*keep everything on this Mac/);
  assert.deepEqual(b1.sections.find(s => s.id === 'follow-ups')!.lines, ['Check: Add a calendar event (unverified)', '2 trigger actions waiting for your approval in TIA Activity']);
  assert.ok(b1.facts.length <= 3000);
  // Allowed for this trigger + the owner's saved coordinates: one weather read (stand-in Open-Meteo response).
  bindTurnOrigin('trigger-brief-test-2', { kind: 'trigger', triggerId: MORNING_BRIEF_ID, name: 'Morning brief', allowCloud: true, approve: approve as never });
  const now = Date.now(), iso = new Date(now).toISOString().slice(0, 16);
  const fake = (async () => new Response(JSON.stringify({ current: { time: iso, temperature_2m: 9.4, relative_humidity_2m: 80, weather_code: 61, wind_speed_10m: 12 }, current_units: { time: 'iso8601', temperature_2m: '°C', relative_humidity_2m: '%', weather_code: 'wmo code', wind_speed_10m: 'km/h' } }))) as unknown as typeof fetch;
  const b2 = await buildMorningBrief({ dispatch: dispatchCapability, turnId: 'trigger-brief-test-2', now: new Date(clock), weather: { latitude: 41.9, longitude: -87.6 }, fetchImpl: fake });
  closeTurnOrigin('trigger-brief-test-2');
  assert.match(b2.sections.find(s => s.id === 'weather')!.lines[0], /^Now 9°, light rain/);
  await new Promise(r => setTimeout(r, 20));
  assert.match(phase2.filter(p => p.capability.id === 'retrieval.weather').at(-1)!.approval!.by, /owner standing approval/);
  // Apple unavailable: LocAI's own wording, said so.
  const b3 = await buildMorningBrief({ dispatch: dispatchCapability, turnId: 'x', now: new Date(clock), compose: async () => { throw new Error('model not ready'); } });
  assert.equal(b3.composedBy, 'template'); assert.match(b3.full, /Apple Intelligence was not available/);
});

await provesAsync({ ...C, id: 'v6863.g.next_conversation_and_remote_delivery', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'triggers.mjs notices + nextConversation.withTriggerNotices + GET /remote/api/notices' }, async () => {
  const brain = { source: 'qwen-local', streaming: false, respond: async (t: string) => `brain: ${t}` } as unknown as TaiResponder;
  // v6.8.7.3 (owner, question 8): the reminder held in quiet hours above is told at the next conversation; hear it first.
  const held = withTriggerNotices(brain, { refreshMs: 0, now: () => clock });
  assert.match(await held.respond('Hello TAI', { turnIndex: 1 } as TaiResponderContext), /It was your quiet time at 11:00\s?PM, so I held this reminder: “Stretch\.”/);
  calendar = [events(0, 9, 'Dentist')]; await runTriggerNow(MORNING_BRIEF_ID); await claimAndRun();
  const r = withTriggerNotices(brain, { refreshMs: 0, now: () => clock });
  const ctx = { turnIndex: 1 } as TaiResponderContext;
  assert.match(await r.respond('Good morning TAI', ctx), /Dentist.*Want the rest\?/);
  assert.match(await r.respond('yes', ctx), /Dentist/);
  assert.equal(await r.respond('what is 2 plus 2', ctx), 'brain: what is 2 plus 2', 'said once');
});

await provesAsync({ ...C, id: 'v6863.g.calendar_relative_fires_once_per_event', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'runner.scanCalendarTriggers → POST /tai/triggers/fire (dedupe by event)' }, async () => {
  clock = new Date(2026, 10, 10, 8, 35).getTime(); calendar = [events(0, 9, 'Dentist'), events(0, 9, 'Lunch')];
  const v = await saveTrigger({ name: 'Before dentist', kind: 'calendar', calendar: { minutesBefore: 30, match: 'dentist' }, action: { kind: 'instruction', text: 'Leave for the dentist.' }, delivery: { mac: true, remote: false, nextConversation: false } } as never);
  const t = v.triggers.find(x => x.name === 'Before dentist')!; await enableTrigger(t.id, true);
  assert.equal(await scanCalendarTriggers(await triggersView(), deps), 1);
  assert.equal(await scanCalendarTriggers(await triggersView(), deps), 0, 'the same event never fires twice');
  const out = (await claimAndRun({ compose: async () => { throw new Error('unavailable'); } }))!; assert.equal(out.status, 'done'); assert.equal(out.text, 'Leave for the dentist.'); assert.equal(out.composedBy, 'owner-text');
});

await provesAsync({ ...C, id: 'v6863.g.external_trigger_over_remote_and_fail_closed_store', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'remote-tai.mjs POST /remote/api/trigger → triggers.fireExternal; triggers.mjs load() fail closed' }, async () => {
  assert.ok(REMOTE_ROUTES.includes('POST /remote/api/trigger') && REMOTE_ROUTES.includes('GET /remote/api/notices'));
  const RP = 30000 + Math.floor(Math.random() * 3000);
  const remote = createRemoteTai({ dir: mkdtempSync(join(tmpdir(), 'locai-trg-remote-')), port: RP, triggers: store });
  const loc = shim(remote, '/launcher');
  const L = (p: string, body?: unknown) => loc(`/launcher/tai/remote/${p}`, body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }).then(r => r.json());
  await L('settings', { ownerLogin: 'owner@example.com' }); await L('settings', { enabled: true });
  const { code } = await L('pair/start', {});
  const http = (path: string, body: unknown, token?: string) => new Promise<{ status: number; json: any }>((res, rej) => { const b = JSON.stringify(body); const r = request({ host: '127.0.0.1', port: RP, path, method: 'POST', headers: { Host: 'mac.tailnet.ts.net', 'Tailscale-User-Login': 'owner@example.com', 'Content-Type': 'application/json', 'Content-Length': String(Buffer.byteLength(b)), ...(token ? { Authorization: `Bearer ${token}` } : {}) } }, x => { let s = ''; x.on('data', c => { s += c; }); x.on('end', () => res({ status: x.statusCode ?? 0, json: JSON.parse(s) })); }); r.on('error', rej); r.write(b); r.end(); });
  const token = (await http('/remote/api/pair', { code, name: 'Shortcut' })).json.token as string;
  assert.equal((await http('/remote/api/trigger', { trigger: 'Remember' })).json.reason, 'device', 'needs the paired credential');
  await L('inbox?wait=0');   // the Mac relay is present
  const ok = await http('/remote/api/trigger', { trigger: 'Remember' }, token); assert.equal(ok.status, 202); assert.equal(ok.json.status, 'queued');
  assert.equal((await http('/remote/api/trigger', { trigger: 'Remember' }, token)).json.status, 'busy', 'no stacking');
  assert.equal((await http('/remote/api/trigger', { trigger: 'Nope' }, token)).status, 404);
  assert.equal((await http('/remote/api/trigger', { trigger: 'Morning brief' }, token)).status, 404, 'only owner-made shortcut triggers');
  await remote.shutdown();
  // A damaged store runs nothing.
  const bad = mkdtempSync(join(tmpdir(), 'locai-trg-bad-')); writeFileSync(join(bad, 'triggers.json'), '{not json');
  const broken = createTriggers({ dir: bad, now: () => clock, autoTick: false });
  assert.match(broken.view().loadError!, /could not be read/); assert.equal(broken.view().triggers.length, 0); assert.equal(broken.fireExternal('x', 'y').code, 404);
});

setDispatchInputsForTests(null); setTriggersTransportForTests(null);
finishEvidenceSuite('v6.8.6.3 Stage 3 Gate G — triggers and the morning brief (launcher store + runner + real dispatcher + Remote TAI route on Linux, fake clock, stand-in capabilities; macOS notifications, the Apple model and Open-Meteo not claimed): all production assertions passed. $0 — no provider, no network.');
