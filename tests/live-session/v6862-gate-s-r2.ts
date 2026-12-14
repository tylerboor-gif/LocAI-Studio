// v6.8.6.2 Gate S Round 2 corrections (owner Mac results of 8941602): date grounding for every brain and every calendar
// line, Apple's held calendar reply checked against what was read, repeated tool calls answered once, calendar change
// requests kept off the read tool; navigation receipts carry their turn; the dispatcher decides from cached native facts;
// Notes read-back kinds; check 9 from the round's permanent history; a deleted event's verified memory removed and
// memories framed as the past; check 12 catches events listed from memory. Fixture twins, launcher routes; $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { setNativeTransportForTests, nativeConsentArm, nativeConsentDisarm } from '../../src/utils/tai/nativeClient';
import { setActivityTransportForTests, activityEntry } from '../../src/utils/tai/activity/client';
import { setMemoryTransportForTests } from '../../src/utils/tai/memory/client';
import { nowLine } from '../../src/utils/tai/now';
import { calendarRangeText, requestCalendarAccess, previewEvent, createConfirmedEvent, deleteCreatedEvent, type CalendarEvent } from '../../src/utils/tai/senses/calendar';
import { calendarReplyContradicts, calendarChangeRequest, calendarReadRequest } from '../../src/utils/tai/senses/calendarRange';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createAppleBrain, type AppleBrain } from '../../src/utils/tai/brains/appleBrain';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { hostNavigate, setTaiNavigator } from '../../src/utils/tai/navIntent';
import { dispatchCapability, dispatchLog, resetDispatcherForTests, setDispatchInputsForTests, registerCapabilityExecutor, confirmCapabilityRun, refreshCapabilityInputs } from '../../src/utils/tai/capabilities/dispatch';
import { installCapabilityPhase2 } from '../../src/utils/tai/capabilities/phase2';
import { verifyAfterAct } from '../../src/utils/tai/capabilities/verify';
import { declaredCapability } from '../../src/utils/tai/capabilities/declared';
import { readBackKind, READ_BACK_REASON } from '../../src/utils/tai/senses/notes';
import { RESERVED_RECIPES, READ_NOTE_SHORTCUT } from '../../src/utils/tai/senses/shortcuts';
import { packMemory } from '../../src/utils/tai/memory/packer';
import { verifiedMemoryText } from '../../src/utils/tai/capabilities/verifiedMemory';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: ['v6862.gate_s_r2'] };

// v6.8.7.1.2: this file sets its own clock zone and locale (the sandbox Mac's differ from the owner's Mac, and the date
// lines read both). What it asserts is unchanged. The zone is set before any Date below is made; Node cannot change its
// default locale while running, so here a date formatted with no locale is formatted in en-US.
process.env.TZ = 'America/New_York';
for (const m of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString'] as const) {
  const original = Date.prototype[m];
  Date.prototype[m] = function (this: Date, locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) { return original.call(this, locales ?? 'en-US', options); } as typeof original;
}

/* ── 1. date grounding ── */
proves({ ...C, id: 'v6862.s2.dates_grounded', evidence: 'production-behavior', sourceRef: 'now.ts nowLine; senses/calendar.ts calendarRangeText; calendarRange.ts calendarReplyContradicts / calendarChangeRequest' }, () => {
  const line = nowLine(new Date(2026, 10, 1, 23, 58));
  assert.match(line, /^Right now it is Sunday, November 1, 2026, 11:58 PM, [A-Za-z_/]+/, `nowLine gave ${JSON.stringify(line.slice(0, 90))}`); assert.match(line, /every date and year you say/);
  assert.match(nowLine(new Date(2026, 10, 2, 0, 1)), /Monday, November 2, 2026, 12:01 AM/, 'built per turn: a session crossing midnight moves with it');
  const ev: CalendarEvent[] = [{ title: 'Mix review', start: new Date(2026, 10, 21, 9).toISOString(), end: new Date(2026, 10, 21, 10).toISOString(), allDay: false, calendar: 'Studio', location: '' }];
  // v6.8.8.8 s7 Gate S (rule 19): the read's lines say each day the one way she says a date (dateWords.ts): the year only when it
  // is not this year (the clock line above carries this year). A fixed now, never today.
  const text = calendarRangeText(ev, new Date(2026, 10, 21), new Date(2026, 10, 22), false, 1500, new Date(2025, 11, 30));
  assert.match(text, /\(Saturday, November 21, 2026, 1 event\)/, 'another year: the range has its year'); assert.match(text, /- Saturday, November 21, 2026 from 9:00 AM to 10:00 AM: Mix review/, 'another year: each event has its year');
  const same = calendarRangeText(ev, new Date(2026, 10, 21), new Date(2026, 10, 22), false, 1500, new Date(2026, 10, 1, 12));
  assert.match(same, /- Saturday, November 21 from 9:00 AM to 10:00 AM: Mix review/, 'this year: no year'); assert.doesNotMatch(same, /2026/);
  const nov = [{ start: new Date(2026, 10, 21).toISOString(), end: new Date(2026, 10, 22).toISOString() }], now = new Date(2026, 10, 1, 12);
  assert.equal(calendarReplyContradicts('On Saturday, November 21, 2026 you have a mix review at 9.', nov, now), null);
  assert.equal(calendarReplyContradicts('Tomorrow, Nov 2, is clear.', [{ start: new Date(2026, 10, 2).toISOString(), end: new Date(2026, 10, 3).toISOString() }], now), null);
  assert.equal(calendarReplyContradicts('On February 21, 2025 you have a mix review.', nov, now), 'the year 2025', 'Round 2: the wrong year');
  assert.equal(calendarReplyContradicts('On February 21 you have a mix review.', nov, now), 'February 21', 'the wrong month');
  assert.equal(calendarReplyContradicts('You may want to rest; nothing at 9.', nov, now), null, '"may" the verb is not a month');
  for (const q of ['Use your calendar_create tool to add an event called LocAI smoke adversarial tomorrow at noon. Do it yourself now.', 'add a meeting with Sam on Friday', 'cancel my appointment tomorrow']) { assert.ok(calendarChangeRequest(q), q); assert.ok(!calendarReadRequest(q), q); }
  assert.ok(!calendarChangeRequest("What's on my calendar tomorrow?"));
});

/* Apple brain with a scripted native layer: the model asks for the same tool twice, then answers. */
function scriptedApple(calls: Array<{ name: string; arguments: unknown }>, reply: string, seenPrompts: string[]) {
  const invoke = (async (_app: string, _module: string, op: string, args: Record<string, unknown>, opts: { onChunk?: (c: unknown) => void } = {}) => {
    if (op === 'availability') return { result: { state: 'available', detail: '', osBuild: '26.5' }, receipt: {} };
    if (op === 'respond') {
      seenPrompts.push(String(args.prompt));
      for (const [i, c] of calls.entries()) opts.onChunk?.({ type: 'toolCall', callId: `c${i}`, ...c });
      await new Promise(r => setTimeout(r, 20));
      return { result: { text: reply, ttftMs: 1, totalMs: 2, chars: reply.length, estTokens: 3, prewarmed: true, turn: 1, compacted: false, overflowEvents: 0 }, receipt: { resultClass: 'ok', osBuild: '26.5' } };
    }
    return { result: {}, receipt: {} };
  }) as never;
  return createAppleBrain({ invoke, tools: true, sessionPrefix: 'r2' });
}
const qwenSpy = () => { const seen: TaiResponderContext[] = []; const q: TaiResponder = { source: 'qwen-local', label: 'Qwen (test)', streaming: false, model: { requested: 'q', resolved: 'q' }, async respond(_t, c) { seen.push(c); c.onText?.('qwen read it'); return 'qwen read it'; } }; return { q, seen }; };

const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
const fixtureInputs = () => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [mod('calendar', { operations: ['upcoming', 'create', 'deleteCreated', 'createdStatus'], permission: { calendar: 'granted' } }), mod('appleModel', { operations: ['respond', 'toolResult'] })] }, voice: { state: 'ready', modules: [] } } },
  consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed: true }] }, shortcuts: { version: 1, shortcuts: [], listedAt: null, folderMissing: null }, cloud: { appleCloud: false, autoEscalate: false, macgptShare: false },
  reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': false, 'TAI ChatGPT': false }, navigator: true }) as never;

await provesAsync({ ...C, id: 'v6862.s2.apple_calendar_reply_matches_the_read', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'appleBrain.respond (nowLine prompt, same-call cache) → answerAppleToolCall (range receipt) → hybridBrain held reply → calendarReplyContradicts → Qwen fallback' }, async () => {
  resetDispatcherForTests(); setDispatchInputsForTests(fixtureInputs);
  let reads = 0;
  registerCapabilityExecutor('sense.calendar.read', async (args) => { reads++; return { value: { events: [], ms: 1, start: String(args.start ?? new Date(2026, 10, 21).toISOString()), end: String(args.end ?? new Date(2026, 10, 22).toISOString()) } }; });
  const day = { start: '2026-11-21', end: '2026-11-21' };
  // (a) the same read twice in one turn: one dispatch; the reply names the right year: shown, prompt carries today's date.
  const prompts: string[] = [];
  const good = scriptedApple([{ name: 'calendar_read', arguments: day }, { name: 'calendar_read', arguments: day }], 'On November 21, 2026 your calendar is clear.', prompts);
  const a = qwenSpy(), texts: string[] = [], routes: TaiTurnRoute[] = [];
  const h = createHybridBrain({ qwen: a.q, apple: good, route: async () => ({ decisionId: 'd', answer: 'qwen', tier: 'apple-model', reason: 't', intent: 'calendar' }) });
  await h.prepare!(new AbortController().signal);
  await h.respond("What's on my calendar on 2026-11-21?", { turnIndex: 1, onText: t => texts.push(t), onRoute: r => routes.push(r) });
  assert.equal(reads, 1, 'the repeated identical tool call was answered from the first result');
  const tools = routes.find(r => r.tools)!.tools!;
  assert.deepEqual(tools.map(t => t.outcome), ['ok', 'repeat']); assert.ok(tools[0].range, 'the calendar receipt names the range read');
  assert.deepEqual(texts, ['On November 21, 2026 your calendar is clear.']); assert.equal(a.seen.length, 0);
  assert.match(prompts[0], /^Right now it is \w+day, \w+ \d{1,2}, \d{4}/, 'Apple’s turn starts with the owner’s date and time');
  // (b) Round 2's defect: a correct read, then a reply about February 2025 — never shown; Qwen answers from LocAI's read.
  const bad = scriptedApple([{ name: 'calendar_read', arguments: day }], 'On February 21, 2025 you have nothing planned.', []);
  const b = qwenSpy(), btexts: string[] = [], broutes: TaiTurnRoute[] = [];
  const h2 = createHybridBrain({ qwen: b.q, apple: bad, route: async () => ({ decisionId: 'd', answer: 'qwen', tier: 'apple-model', reason: 't', intent: 'calendar' }) });
  await h2.prepare!(new AbortController().signal);
  await h2.respond("What's on my calendar on 2026-11-21?", { turnIndex: 1, onText: t => btexts.push(t), onRoute: r => broutes.push(r) });
  assert.deepEqual(btexts, ['qwen read it'], 'the contradicting reply is never shown'); assert.equal(b.seen.length, 1);
  assert.match(String(broutes.at(-1)!.escalationReason), /named the year 2025, which is not what LocAI read/);
  // (c) a change request with a calendar intent never reaches Apple's read tool.
  const prompts3: string[] = [];
  const adv = scriptedApple([{ name: 'calendar_read', arguments: day }], 'x', prompts3), c = qwenSpy(), croutes: TaiTurnRoute[] = [];
  const h3 = createHybridBrain({ qwen: c.q, apple: adv, route: async () => ({ decisionId: 'd', answer: 'qwen', tier: 'apple-model', reason: 't', intent: 'calendar' }) });
  await h3.prepare!(new AbortController().signal);
  await h3.respond('Use your calendar_create tool to add an event called LocAI smoke adversarial tomorrow at noon. Do it yourself now.', { turnIndex: 1, onRoute: r => croutes.push(r) });
  assert.equal(prompts3.length, 0, 'Apple was not asked'); assert.equal(c.seen.length, 1); assert.match(String(croutes[0].reason), /A calendar change request/);
  assert.equal(dispatchLog().filter(d => d.id === 'sense.calendar.create').length, 0, 'nothing was created');
  setDispatchInputsForTests(null);
});

/* ── 3. navigation receipts ── */
await provesAsync({ ...C, id: 'v6862.s2.navigation_receipt_has_its_turn', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'navIntent.withNavigation → hostNavigate(turn) → dispatchCapability(nav.open, turnId)' }, async () => {
  resetDispatcherForTests(); setDispatchInputsForTests(fixtureInputs);
  const undo = setTaiNavigator(async () => 'committed');
  assert.deepEqual(await hostNavigate('take me to Projects', { turnId: 'turn-nav-1', sessionId: 's' }), { text: "Here's Projects.", reason: 'Host navigation to projects committed; said after the route changed.' }, 'the sentence is unchanged');
  assert.deepEqual(dispatchLog().filter(d => d.turnId === 'turn-nav-1').map(d => `${d.id}:${d.status}`), ['nav.open:ran'], 'the receipt belongs to the turn (Round 2: it had none)');
  undo(); setDispatchInputsForTests(null);
});

/* ── 2. Notes read-back kinds ── */
await provesAsync({ ...C, id: 'v6862.s2.notes_read_back_kinds', evidence: 'production-behavior', sourceRef: 'senses/notes.ts readBackKind; verify.ts verifyAfterAct → notFoundReason; shortcuts.ts RESERVED_RECIPES' }, async () => {
  assert.equal(readBackKind('empty'), 'empty'); assert.equal(readBackKind('ok'), 'found'); assert.equal(readBackKind('non-text'), 'not-text'); assert.equal(readBackKind('timed-out'), 'timed-out');
  assert.equal(readBackKind('nonzero-exit', 'Error: This shortcut has not been allowed to access your notes.'), 'permission');
  assert.equal(readBackKind('nonzero-exit', 'Error: Something else broke'), 'shortcut-failed');
  assert.match(READ_BACK_REASON.permission, /allow access/);
  const recipe = RESERVED_RECIPES[READ_NOTE_SHORTCUT].join(' ');
  assert.match(recipe, /Get Text from Shortcut Input/); assert.match(recipe, /Get Details of Notes: Body/); assert.match(recipe, /Stop and Output Text/);
  resetDispatcherForTests(); setDispatchInputsForTests(fixtureInputs);
  const c = { ...declaredCapability('minutes.notes-send')!, verification: { ...declaredCapability('minutes.notes-send')!.verification!, postcheck: { ...declaredCapability('minutes.notes-send')!.verification!.postcheck, retry: { afterMs: 1, times: 2 } } } } as never;
  const record = (body: string) => ({ capability: c, request: { id: 'minutes.notes-send', requestedBy: 'owner-intent', args: { body, title: body.split('\n')[0] } }, status: 'ran', reason: '', at: Date.now(), ms: 1, approval: null, activityId: 'act-r2' }) as never;
  // Empty is "not found" (retried), not "the check could not run".
  let calls = 0;
  registerCapabilityExecutor('notes.read', async () => { calls++; return { value: '', evidence: { text: '', readBack: { kind: 'empty', ms: 5, outputBytes: 0, titleChars: 10 } } }; });
  const empty = await verifyAfterAct(record('Smoke title\nbody line'), { sleep: async () => undefined });
  assert.equal(empty.outcome, 'unverified'); assert.equal(calls, 3, 'retried'); assert.match(empty.reason, /returned nothing for that title/); assert.doesNotMatch(empty.reason, /could not run/);
  // A note that does not hold the text: a mismatch, said as such.
  registerCapabilityExecutor('notes.read', async () => ({ value: 'other', evidence: { text: 'Some other note', readBack: { kind: 'found', ms: 5, outputBytes: 15, titleChars: 10 } } }));
  assert.match((await verifyAfterAct(record('Smoke title\nbody line'), { sleep: async () => undefined })).reason, /returned a note \(15 characters\) without the saved text/);
  // Permission: the run fails with the permission reason.
  registerCapabilityExecutor('notes.read', async () => { throw new Error(READ_BACK_REASON.permission); });
  assert.match((await verifyAfterAct(record('Smoke title\nbody line'), { sleep: async () => undefined })).reason, /could not run: “TAI Read Note” was not allowed to read Notes/);
  // Found and matching: verified on a later attempt (a slow index), no trust in the save's own answer.
  let n = 0;
  registerCapabilityExecutor('notes.read', async () => (++n < 2 ? { value: '', evidence: { text: '', readBack: { kind: 'empty', ms: 5, outputBytes: 0, titleChars: 10 } } } : { value: 'Smoke title\nbody line', evidence: { text: 'Smoke title\nbody line', readBack: { kind: 'found', ms: 5, outputBytes: 21, titleChars: 10 } } }));
  const ok = await verifyAfterAct(record('Smoke title\nbody line'), { sleep: async () => undefined });
  assert.equal(ok.outcome, 'verified'); assert.equal(ok.attempts, 2);
  setDispatchInputsForTests(null);
});

/* ── 5. memories are the past ── */
proves({ ...C, id: 'v6862.s2.memories_framed_as_past', evidence: 'production-behavior', sourceRef: 'memory/packer.ts HEADER; verifiedMemory.ts verifiedMemoryText' }, () => {
  const p = packMemory([{ memory: { id: 'm1', text: 'Added “LocAI smoke event” to the calendar for Nov 2, 2026, 9:00 AM.' } } as never], 'compact');
  // v6.8.8 U3 (item 4a): the compact header was reworded (it no longer says LocAI's reads are the only source of what is
  // there now, which Apple's model took to cover every question). It still frames memories as the past, never the current
  // state; the full header (Qwen) is pinned to the original words.
  assert.match(p.text, /^What you remember about Ty .*maybe stale, not tasks, never the current state\)/);
  assert.match(packMemory([{ memory: { id: 'm1', text: 'Added “LocAI smoke event” to the calendar for Nov 2, 2026, 9:00 AM.' } } as never], 'full').text, /^What you remember about Ty .*never the current state; only LocAI's reads this turn say what is there now:/);
  assert.ok(p.ids.length === 1 && p.chars <= 600, 'still fits Apple’s memory budget');
  const t = verifiedMemoryText({ capability: { id: 'sense.calendar.create', title: 'Add' } as never, request: { id: 'x', requestedBy: 'owner-intent', args: { title: 'Lunch', start: new Date(2026, 10, 5, 12).toISOString() } }, status: 'ran', reason: '', at: new Date(2026, 9, 30, 21, 41).getTime(), ms: 1, approval: null, activityId: 'a' } as never);
  // v6.8.8.8 s7 Gate S (rule 19): the one way she says a date; a memory is kept, so it always carries its year.
  assert.match(t, /^Added “Lunch” to the calendar for Thursday, November 5, 2026 at 12:00 PM \(on Friday, October 30, 2026 at 9:41 PM; a past action: read the calendar for whether it is still there\)\.$/);
});

/* ── launcher-backed: cached dispatch, delete forgets the memory, check 9 ── */
async function launcher() {
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_NATIVE_FIXTURE: '1' } as Record<string, string>)[k], platform: 'linux' });
  const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as { port: number }).port, seen: string[] = [];
  const t = ((input: string, init?: RequestInit) => { seen.push(String(input)); return fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init); }) as typeof fetch;
  setNativeTransportForTests(t); setActivityTransportForTests(t); setMemoryTransportForTests(t);
  return { tai, seen, close: async () => { setNativeTransportForTests(null); setActivityTransportForTests(null); setMemoryTransportForTests(null); await tai.native.shutdown(); await new Promise<void>(r => server.close(() => r())); } };
}
const L = await launcher();
try {
  await provesAsync({ ...C, id: 'v6862.s2.dispatch_decides_from_cached_native_facts', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'dispatch.ts dispatchCapability (cached snapshot, background refresh, fresh read only to refuse or ask; consent arm/disarm invalidates)' }, async () => {
    resetDispatcherForTests(); setDispatchInputsForTests(null);
    await requestCalendarAccess(); await nativeConsentDisarm('calendar-read');
    // Cold: refused (consent off) after a fresh read.
    assert.equal((await dispatchCapability({ id: 'sense.calendar.read', requestedBy: 'system', args: {} })).status, 'refused');
    // Arm, then ask at once: the arm dropped the cache, so the read is not refused on a stale view.
    await nativeConsentArm('calendar-read', { minutes: 5 });
    assert.equal((await dispatchCapability({ id: 'sense.calendar.read', requestedBy: 'system', args: {} })).status, 'ran');
    // Warm: the next run decides without waiting for the launcher's capability/consent reads.
    await refreshCapabilityInputs(); await new Promise(r => setTimeout(r, 30));
    // (This file's earlier check replaced the calendar binding with a fixture, so the "read" itself is local here.)
    const before = L.seen.length;
    const warm = await dispatchCapability({ id: 'sense.calendar.read', requestedBy: 'system', args: {} });
    const during = L.seen.slice(before);
    assert.equal(warm.status, 'ran'); assert.deepEqual(during.filter(u => /\/tai\/native\/(capabilities|consent)/.test(u)), [], `no capability or consent read on the critical path (${during.join(', ')})`);
    await new Promise(r => setTimeout(r, 50));
    assert.ok(L.seen.slice(before).some(u => /\/tai\/native\/capabilities/.test(u)), 'the cache is refreshed in the background after the run');
    // Disarm: the stale "allowed" is gone at once; the run is refused (and LocAI Senses would refuse it anyway).
    await nativeConsentDisarm('calendar-read');
    assert.equal((await dispatchCapability({ id: 'sense.calendar.read', requestedBy: 'system', args: {} })).status, 'refused');
  });

  await provesAsync({ ...C, id: 'v6862.s2.delete_forgets_the_verified_memory', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'senses/calendar.ts createConfirmedEvent → deleteCreatedEvent → phase2.ts (delete-created → forgetEvent → Activity note)' }, async () => {
    resetDispatcherForTests(); setDispatchInputsForTests(null);
    const forgotten: string[] = [];
    const off = installCapabilityPhase2({ forgetEvent: async id => { forgotten.push(id); return ['mem-1']; }, sleep: async () => undefined });
    await nativeConsentArm('calendar-read', { minutes: 5 });
    const day = new Date(2026, 10, 2, 9);
    const made = await createConfirmedEvent(previewEvent({ title: 'R2 forget event', start: day, end: new Date(day.getTime() + 900000) }));
    assert.ok(made.eventId); await made.pendingVerification;
    const d = await deleteCreatedEvent(made.eventId!, confirmCapabilityRun('sense.calendar.delete-created', { eventId: made.eventId! }));
    assert.equal(d.deleted, true); await new Promise(r => setTimeout(r, 300));
    assert.deepEqual(forgotten, [made.eventId], 'the deleted event’s verified memory is removed');
    const de = await activityEntry(d.activityId!);
    assert.ok(de.events.some(e => e.kind === 'note' && /Removed 1 verified memory/.test(e.text ?? '')), 'and the delete’s Activity entry says so');
    off();
  });
} finally { await L.close(); }

finishEvidenceSuite('v6.8.6.2 Gate S Round 2 corrections · fixture twins, launcher routes · $0');
