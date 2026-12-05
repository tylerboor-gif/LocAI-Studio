// v6.8.6.4 Gate 4 — carry-forward corrections (#96 and the v6834 speaking regression). Production code: the launcher's
// trigger store (scripts/tai-store/triggers.mjs, driven in-process), the next-conversation notice wrapper
// (triggers/nextConversation.ts), the morning brief (triggers/brief.ts) and the shared runtime projection
// (taiModel.taiRuntimeVisual). The calendar ownership re-key across sessions is proved in v6862-gate-s-r1.ts with the
// fixture twin. A fake clock, recording stand-ins, no provider, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTriggers } from '../../scripts/tai-store/triggers.mjs';
import { setTriggersTransportForTests, saveTrigger, enableTrigger, triggerNotices, nextTriggerRun, postTriggerOutcome } from '../../src/utils/tai/triggers/client';
import { withTriggerNotices } from '../../src/utils/tai/triggers/nextConversation';
import { buildMorningBrief, carriedName } from '../../src/utils/tai/triggers/brief';
import { reduceTaiSession, newTaiSession, type TaiSessionV1, type TaiSessionEvent } from '../../src/utils/tai/sessionProtocol';
import { taiRuntimeVisual } from '../../src/components/tai/taiModel';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6864.g4_corrections' } as const;
let clock = new Date(2026, 10, 9, 7, 0).getTime();
const store = createTriggers({ dir: mkdtempSync(join(tmpdir(), 'locai-g4-triggers-')), now: () => clock, autoTick: false });
setTriggersTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
  const u = new URL(String(input).replace('/launcher', 'http://launcher.invalid'));
  let code = 0, body: unknown = null;
  await store.handleLocal(u, { method: init?.method ?? 'GET' } as never, (c: number, b: unknown) => { code = c; body = b; }, async () => ({ body: init?.body ? JSON.parse(String(init.body)) : {} }));
  return new Response(JSON.stringify(body), { status: code || 404 });
}) as typeof fetch);

const brain = { source: 'qwen-local', streaming: true, respond: async (_t: string, ctx: { onText?: (s: string) => void }) => { ctx.onText?.('It will be 12° and cloudy.'); return 'It will be 12° and cloudy.'; } } as never;

await provesAsync({ ...C, id: 'v6864.g4.weather_never_gets_pending_calendar_delete', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'triggers.mjs outcome → notice kind; nextConversation.withTriggerNotices' }, async () => {
  // An owner automation whose action is a calendar delete waits for approval; its outcome goes to the next conversation.
  const v = await saveTrigger({ name: 'Undo gym', kind: 'external', action: { kind: 'capability', capabilityId: 'sense.calendar.delete-created', args: { eventId: 'e-1' } }, allowEgress: false, delivery: { mac: false, remote: false, nextConversation: true } } as never);
  const t = v.triggers.find(x => x.name === 'Undo gym')!; await enableTrigger(t.id, true);
  assert.equal(store.fireExternal('Undo gym', 'test').code, 202);
  const { run } = await nextTriggerRun(0, 'g4-runner'); assert.ok(run);
  const waiting = 'Delete an event TAI added is waiting for your approval in TAI Activity.';
  await postTriggerOutcome({ runId: run!.id, status: 'waiting-approval', summary: waiting, actions: [], text: waiting, headline: waiting });
  const notices = await triggerNotices('next');
  assert.deepEqual(notices.map(n => n.kind), ['status'], 'a capability outcome is a status notice, not a reminder');

  const chunks: string[] = [];
  const r = withTriggerNotices(brain, { now: () => clock, notices: async () => notices, consume: async () => undefined, present: async () => undefined });
  const answer = await r.respond("What's the temperature gonna be today?", { turnIndex: 1, onText: (s: string) => chunks.push(s) } as never);
  assert.equal(answer, 'It will be 12° and cloudy.'); assert.equal(chunks.join(''), 'It will be 12° and cloudy.', 'only the weather answer');
  assert.doesNotMatch(chunks.join(''), /approval|Delete an event/);
  // The status is still there for the owner: on an explicit "any updates?" and on a greeting.
  assert.equal(await r.respond('Any updates?', { turnIndex: 2 } as never), waiting);
  const r2 = withTriggerNotices(brain, { now: () => clock, notices: async () => notices, consume: async () => undefined, present: async () => undefined });
  assert.equal(await r2.respond('Hey TAI', { turnIndex: 1 } as never), waiting);
  // An owner reminder (instruction trigger) still leads the next answer, as v6.8.6.3 decided (v6.8.8.6 B5: as a "Reminder: …" block when her brain writes no bridge).
  const reminder = { id: 'n2', triggerId: 'stretch', kind: 'reminder', name: 'Stretch', headline: 'Stretch', text: 'Stretch your legs.', at: clock };
  const r3 = withTriggerNotices(brain, { now: () => clock, notices: async () => [notices[0]!, reminder], consume: async () => undefined, present: async () => undefined });
  assert.match(await r3.respond("What's the temperature gonna be today?", { turnIndex: 1 } as never), /^Reminder: Stretch your legs\.\n\nIt will be 12°/);
});

await provesAsync({ ...C, id: 'v6864.g4.brief_never_writes_unnamed_carried_event', evidence: ['production-behavior'], sourceRef: 'brief.ts buildMorningBrief carried events + carriedName' }, async () => {
  assert.equal(carriedName('Add a calendar event', undefined), '', 'no name, no line');
  assert.equal(carriedName('Add a calendar event:', ''), '');
  assert.equal(carriedName('Add a calendar event: Gym', ''), 'Gym');
  assert.equal(carriedName('Add a calendar event', 'Dentist'), 'Dentist', 'the saved title wins');
  const now = new Date(2026, 10, 9, 7, 0);
  const at = (h: number) => new Date(2026, 10, 9, h).toISOString();
  const yesterday = new Date(2026, 10, 8, 18).getTime();
  const created = (id: string, title: string, h: number, savedTitle?: string) => ({ id, capabilityId: 'sense.calendar.create', title, createdAt: yesterday, status: 'ran', outcome: 'verified', evidence: { eventId: id, savedStart: at(h), ...(savedTitle !== undefined ? { savedTitle } : {}) } });
  const b = await buildMorningBrief({ now, turnId: 'g4-brief',
    dispatch: (async () => ({ status: 'ran', result: { value: { events: [{ title: 'Mix review', start: at(16), end: at(17), allDay: false, eventId: 'ev-listed' }] } } })) as never,
    activity: async () => [created('ev-unnamed', 'Add a calendar event', 15), created('ev-named', 'Add a calendar event', 11, 'Gym'), created('ev-listed', 'Add a calendar event', 16, 'Mix review')] as never });
  assert.doesNotMatch(b.full, /You added\s+yesterday|You added {2}/, 'no malformed unnamed line');
  assert.match(b.full, /You added Gym yesterday for 11:00/);
  assert.equal(b.full.split('Mix review').length - 1, 1, 'an event already listed under Today is not repeated');
  assert.match(b.full, /Mix review \(TIA added it yesterday\)/, 'provenance kept on the listed event');
});

await provesAsync({ ...C, id: 'v6864.g4.speaking_holds_through_detected_barge_in', evidence: ['production-behavior'], sourceRef: 'sessionProtocol reducer → taiModel.taiRuntimeVisual' }, async () => {
  let s: TaiSessionV1 = newTaiSession({ sessionId: 'g4', mode: 'apple-local', epoch: 1, at: 0 } as never);
  const apply = (e: Record<string, unknown>) => { s = reduceTaiSession(s, { at: 1, epoch: 1, ...e } as unknown as TaiSessionEvent); };
  apply({ type: 'session.requested', mode: 'apple-local', egress: 'none' }); apply({ type: 'permission.result', microphone: 'granted' }); apply({ type: 'session.connected' });
  apply({ type: 'mic.started' }); apply({ type: 'user.speech-started' });
  apply({ type: 'response.started', responseId: 'r', source: 'local-echo' }); assert.equal(taiRuntimeVisual(s).speaking, false, 'intent is not playback');
  apply({ type: 'playback.started', responseId: 'r' }); assert.equal(taiRuntimeVisual(s).speaking, true);
  apply({ type: 'interruption.detected', by: 'owner' });
  assert.equal(taiRuntimeVisual(s).speaking, true, 'audio still audible until playback ends');
  apply({ type: 'playback.ended', responseId: 'r', heardText: '', heardMs: 10, completed: false });
  assert.equal(taiRuntimeVisual(s).speaking, false);
  // Queued (never started) audio is still not "speaking" (v6.8.6.3 rule kept).
  let q: TaiSessionV1 = newTaiSession({ sessionId: 'g4q', mode: 'apple-local', epoch: 1, at: 0 } as never);
  for (const e of [{ type: 'session.requested', mode: 'apple-local', egress: 'none' }, { type: 'permission.result', microphone: 'granted' }, { type: 'session.connected' }, { type: 'mic.started' },
    { type: 'response.started', responseId: 'q', source: 'local-echo' }, { type: 'interruption.detected', by: 'owner' }]) q = reduceTaiSession(q, { at: 1, epoch: 1, ...e } as unknown as TaiSessionEvent);
  assert.equal(taiRuntimeVisual(q).speaking, false);
});

finishEvidenceSuite('v6.8.6.4 Gate 4 corrections (#96 weather/brief, speaking through barge-in) · deterministic · $0');
