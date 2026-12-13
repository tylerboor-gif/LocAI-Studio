// v6.8.8 U3 — the turn corrective. Eight named causes from Ty's talk-1 and desk-2 runs on 89bc21b6. Real code throughout;
// the models, LocAI Senses and the camera are stand-ins. What only Ty's Mac can show (what Apple's model says under each
// memory header, the waits, the Swift turn engine on a real microphone) is probe stage `talk-1`. $0, no model, no network
// beyond loopback.
//
//   item 2  a desk look's Activity entry is accepted by the ledger, through the route the launcher mounts;
//   item 3  the copy's `ask` refuses with the switch off (a callout too); with the Desk Lab running and the switch off, a
//           turn LocAI's own rule would have looked for is refused by LocAI, on record, with no picture and no model;
//   item 4  the compact memory header says what the notes are for; the light prompt has one builder the probe uses;
//   item 5  one closed class of question openers, read by completeRequest (v6.8.8 P1b: followUpKind, the word-list rule
//           that also read it, is removed; a follow-up is judged by the typed decision);
//   item 6  Qwen's turn note carries the spoken-style line; speech drops emphasis, heading and list marks, map exact;
//   item 7  the desk fact line says when the reply before this turn came from a desk look.
// (Item 1 is Swift: tests/live-session/tai-voice-bargein.ts. Item 8 is the probe: scripts/probe/talk-1.test.mjs.)
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { createActivityStore, RECORDED_READS } from '../../scripts/tai-store/activity.mjs';
import { fixtureCutoutPng } from '../../scripts/tai-native/fixture-senses.mjs';
import { prompts as lightFactPrompts, SYNTHETIC_MEMORIES, FACT_QUESTION, CURRENT_QUESTION } from '../../scripts/probe/probes/light-facts.mjs';
import { setActivityTransportForTests, type ActivityEntryInput } from '../../src/utils/tai/activity/client';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { DeskSense, deskFactLine, AFTER_DESK_LOOK_LINE, SWITCH_OFF_LINE } from '../../src/utils/tai/senses/deskSense';
import { DeskLooks, type LookLimits } from '../../src/utils/tai/senses/deskLook';
import { withDeskFirst } from '../../src/utils/tai/senses/deskFirst';
import { withPointingAsk, POINTING_ASK_LINE } from '../../src/utils/tai/senses/pointingAsk';
import { ReplicaStage, type ReplicaStageDeps, type ReplicaTai } from '../../src/utils/tai/senses/replicaStage';
import { confirmLook, finishLook, lookProgress, resetLookForTests, takeLook, type LookCapture } from '../../src/utils/tai/senses/look';
import { pngDataUri, type LiftResult } from '../../src/utils/tai/senses/objectLift';
import type { DeskObject } from '../../src/utils/tai/senses/deskObjects';
import { packMemory, MEMORY_HEADERS } from '../../src/utils/tai/memory/packer';
import { appleLightPrompt } from '../../src/utils/tai/brains/appleBrain';
import { APPLE_EXIT_LINE, APPLE_EXIT_LINE_BEFORE_U4, APPLE_EXIT_SENTINEL, CURRENT_FACTS_SENTINEL, CONTINUED_TURN_LINE, QUESTION_OPENERS, completeRequest } from '../../src/utils/tai/router/conversation';
import { TAI_PERSONA, personaFor, spokenStyleLine } from '../../src/utils/tai/persona';
import { BRAIN_MANIFESTS } from '../../src/utils/tai/brains/manifests';
import { qwenTurnNote } from '../../src/utils/tai/qwenResponder';
import { speakable, heardAsWritten } from '../../src/utils/tai/speakable';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createTypedRouter, type Decide } from '../../src/utils/tai/router/router';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const tick = (ms = 5) => new Promise(r => setTimeout(r, ms));
const nativeCalls: string[] = [];
setNativeTransportForTests((async (url: RequestInfo | URL) => { nativeCalls.push(new URL(String(url), 'http://x').pathname); return Response.json({ ok: true }); }) as typeof fetch);

let made = 0;
function lift(): LiftResult {
  const png = new Uint8Array(fixtureCutoutPng(48, 32, ++made)), sha256 = createHash('sha256').update(png).digest('hex');
  return { found: true, png, dataUri: pngDataUri(png), sha256, width: 48, height: 32, bytes: png.length, box: { x: 0, y: 0, w: 1, h: 1 }, analyzeMs: 3, stillWidth: 1920, stillHeight: 1080, hands: 0, stillMs: 0, totalMs: 4, warm: false, camera: 'desk-memory' };
}
function obj(number: number): DeskObject {
  const box = { x: 0.1 * number, y: 0.5, w: 0.08, h: 0.06 };
  return { number, pictureId: 500 + number, picture: true, outline: [[box.x, box.y], [box.x + box.w, box.y], [box.x + box.w, box.y + box.h], [box.x, box.y + box.h]], box, state: 'resting',
    signals: { region: true, instance: true, movement: true }, agreement: 1, instanceScore: 0.9, share: 0.01, dashed: false, name: null, bornAt: 1, awayAt: null };
}
const FAST: Partial<LookLimits> = { picture: 40, pictureRead: 40, vision: 40, hold: 40, confirm: 40, prepared: 5000, visionTick: 10, visionRetry: 50, visionRecheck: 100_000, visionTrustNo: 30 };

/** The Desk Lab's looks on stand-ins for LocAI Senses. `activity` left out: the real Activity client. */
function looks(o: { activity?: (e: ActivityEntryInput) => Promise<unknown> } = {}) {
  resetLookForTests();
  const state = { allowed: true };
  const calls = { lift: 0, deskPicture: 0, hold: 0, flash: 0, records: [] as Array<Record<string, unknown>> };
  let refs = 0;
  const L = new DeskLooks({
    objects: () => [obj(1), obj(2)], indicatedHow: () => 'pointing', suggest: () => undefined, highlight: () => true,
    conversation: () => ({ live: true, cantSee: null }), say: async () => undefined, bubble: () => undefined, flash: () => { calls.flash++; },
    record: (event, m) => { if (event === 'desk-look') calls.records.push(m as unknown as Record<string, unknown>); },
    allowed: () => state.allowed, limits: FAST, ready: async () => undefined,
    lift: async () => { calls.lift++; return lift(); }, deskPicture: async () => { calls.deskPicture++; return 900001; },
    hold: async side => { calls.hold++; return { imageRef: `img-${++refs}`, expiresAt: Date.now() + 120_000, sha256: side.sha256, preview: side.dataUri, source: 'camera', width: side.width, height: side.height, bytes: side.bytes, captureMs: null, meanLuminance: null, luminanceSpread: null, kept: false, fixture: true } satisfies LookCapture; },
    confirm: opts => confirmLook(opts, async () => ({ ok: true, confirmed: true })),
    discard: async () => ({ ok: true as const, discarded: true }),
    ...(o.activity ? { activity: (async (e: ActivityEntryInput) => o.activity!(e)) as never } : {}),
  });
  const sense = new DeskSense(() => 1000, () => state.allowed);
  sense.setLive(true, L.looker, null, () => L.whyNot); sense.setObjects([{ number: 1, name: null }, { number: 2, name: null }]);
  return { L, sense, calls, state };
}

/* ── item 2: a look reaches Activity ── */
await provesAsync({ ...C, id: 'v688.u3.a_desk_look_is_written_to_activity_through_the_launcher_route', sourceRef: 'deskLook.ts toActivity → activity/client.ts activityAppend → POST /tai/activity/append → activity.mjs handle → validateEntry (RECORDED_READS)' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-u3-activity-')), store = createActivityStore({ dir });
  // The launcher's own mount (scripts/locai-tai-services.mjs): every /tai/activity/ request goes to the store's handler.
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1'), json = (code: number, body: unknown) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
    if (url.pathname.startsWith('/tai/activity/')) void store.handle(url, req, json); else json(404, { error: 'not found' });
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as AddressInfo).port, statuses: number[] = [];
  setActivityTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => { const r = await fetch(`http://127.0.0.1:${port}${String(input).replace(/^\/launcher/, '')}`, init); statuses.push(r.status); return r; }) as typeof fetch);
  try {
    const R = looks();
    assert.equal(await R.sense.look('desk', 'Where do I start?', 'router'), true, 'the look is armed');
    for (let i = 0; i < 100 && !R.calls.records.length; i++) await tick();
    assert.deepEqual(statuses, [200], 'the launcher route accepted the entry (it answered 422 before)');
    assert.equal(R.calls.records.length, 1); assert.equal(R.calls.records[0].activity, true, 'the look’s row says it is in Activity'); assert.equal(R.calls.records[0].attached, true);
    const entries = store.list({ limit: 10 });
    assert.equal(entries.length, 1); const e = entries[0];
    assert.deepEqual([e.capabilityId, e.method, e.effect, e.status, e.title], ['sense.desk.look', 'native-sense', 'read', 'ran', 'Looked at your desk']);
    assert.match(String(e.evidence?.sha256), /^[0-9a-f]{64}$/, 'the picture’s hash is the proof; the picture itself is not in the entry');
    assert.ok(!JSON.stringify(e).includes('data:image'), 'no picture in the ledger');
    // The ledger still keeps every other read out: the set is named, not "any read".
    // v6.8.8 Gate A2 (A2-5): a voice start that could not start is recorded too (locai-voice, voice.mic.start).
    assert.deepEqual(RECORDED_READS.map(r => r.method), ["native-sense", "locai-browser", "native-sense", "locai-voice"]);
    const other = (o: Partial<ActivityEntryInput>) => ({ ...e, id: `act-u3-${Math.random().toString(36).slice(2, 10)}`, ...o });
    assert.throws(() => store.append(other({ capabilityId: 'sense.calendar.read' })), /effect must be one of/, 'a calendar read is not recorded');
    assert.throws(() => store.append(other({ method: 'shortcut' })), /effect must be one of/);
    assert.equal(store.append(other({})).effect, 'read');
  } finally { setActivityTransportForTests(null); await new Promise(r => server.close(r)); store.close(); rmSync(dir, { recursive: true, force: true }); }
});

/* ── item 3a: the copy's ask checks the switch itself ── */
await provesAsync({ ...C, id: 'v688.u3.the_copys_ask_refuses_with_the_switch_off_a_callout_too', sourceRef: 'replicaStage.ts ask(): deskSeeAllowed() before anything else; sayMore() → ask()' }, async () => {
  resetLookForTests();
  let allowed = true, clock = 10_000, refs = 0;
  const calls = { look: 0, asked: [] as string[], records: [] as Array<{ event: string; metrics: Record<string, number | boolean> }> };
  const deps: ReplicaStageDeps = {
    lift: async () => { clock += 50; await tick(1); return { ...lift(), camera: 'external' }; },
    look: async side => { calls.look++; return { imageRef: `img-r${++refs}`, expiresAt: Date.now() + 120_000, sha256: side.sha256, preview: side.dataUri, source: 'camera', width: side.width, height: side.height, bytes: side.bytes, captureMs: null, meanLuminance: null, luminanceSpread: null, kept: false, fixture: true } satisfies LookCapture; },
    confirm: opts => confirmLook(opts, async () => ({ ok: true, confirmed: true })), readText: async () => ['KYSER'],
    record: (event, metrics) => { calls.records.push({ event, metrics }); }, now: () => clock, momentMs: 20, allowed: () => allowed,
  };
  const stage = new ReplicaStage(deps);
  const tai: ReplicaTai = { unavailable: () => null, ask: async text => { calls.asked.push(text); const look = takeLook(text); if (!look) return; lookProgress('examining', look.operationId); finishLook('answered', { source: 'camera', outcome: 'answered', discarded: true } as never, null, { answer: 'This is a guitar capo. Parts: a spring, a rubber pad, and a lever.', operationId: look.operationId }); } };
  stage.setTai(tai); stage.runStarted('desk', null);
  await stage.liftObject({ number: 1, pictureId: 101, box: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, name: null }, 'button', { mirror: false }); stage.expand();
  // Switch on: one look, and the copy gains callouts.
  await stage.ask('What is this?'); await tick(30);
  assert.equal(calls.look, 1); assert.equal(calls.asked.length, 1);
  const callout = stage.state().stage!.callouts[0];
  assert.ok(callout, 'a callout to press');
  // Switch off: a pressed callout looks at nothing and says why.
  allowed = false;
  stage.sayMore(callout.id); await tick(30);
  assert.equal(calls.look, 1, 'no picture was handed over'); assert.equal(calls.asked.length, 1, 'TAI was not asked');
  assert.deepEqual(stage.state().stage!.look, { phase: 'unavailable', detail: SWITCH_OFF_LINE });
  await stage.ask('What does the label say?'); await tick(10);
  assert.equal(calls.look, 1); assert.equal(calls.asked.length, 1);
  const refused = calls.records.filter(r => r.event === 'replica-look' && r.metrics.sent === false);
  assert.equal(refused.length, 2, 'each refusal is on record'); assert.ok(refused.every(r => r.metrics.unavailable === true));
  resetLookForTests();
});

/* ── item 3b: Desk Lab running, switch off ── */
await provesAsync({ ...C, id: 'v688.u3.switch_off_a_turn_the_rule_would_look_for_is_refused_by_locai_on_record', sourceRef: 'deskFirst.ts withDeskFirst → DeskSense.switchOffRefusal → looker.refuse (deskLook.ts): one refused row, no picture, no model; ahead of pointingAsk' }, async () => {
  const inner: string[] = [];
  const brain: TaiResponder = { source: 'qwen-local', label: 'b', streaming: true, model: { requested: 'b', resolved: 'b' }, respond: async (t: string) => { inner.push(t); return `model: ${t}`; } } as never;
  const reader = { about: async () => true, refersTo: async () => 'nothing' as const };
  const run = async (R: ReturnType<typeof looks>, text: string, n: number) => {
    const routes: Array<Record<string, unknown>> = [], shown: string[] = [];
    const wrapped = withDeskFirst(withPointingAsk(brain, { desk: R.sense, reader: reader as never }), R.sense);
    const out = await wrapped.respond(text, { turnIndex: n, currentTurnId: `u3b-${n}`, sessionId: 's3b', origin: 'active-speech', onRoute: (r: never) => { routes.push(r); }, onText: (d: string) => shown.push(d) } as unknown as TaiResponderContext);
    return { out, route: Object.assign({}, ...routes) as Record<string, unknown>, shown: shown.join('') };
  };
  nativeCalls.length = 0;
  const R = looks(); R.state.allowed = false; R.sense.indicate(1, 'pointing');
  assert.equal(R.sense.fact(), null, 'switch off: no fact for any turn code');
  const t = await run(R, 'What is this?', 1);
  assert.equal(t.out, SWITCH_OFF_LINE); assert.equal(t.shown, SWITCH_OFF_LINE);
  assert.notEqual(t.out, POINTING_ASK_LINE, 'not the Desk-Lab-off clarifying question');
  assert.deepEqual([t.route.answeredBy, t.route.tier, t.route.intent], ['none', 'rules', 'look'], 'LocAI answered; no model');
  assert.deepEqual(inner, [], 'the brain was never asked');
  assert.equal(R.calls.records.length, 1, 'one row');
  const row = R.calls.records[0];
  assert.deepEqual([row.refused, row.attached, row.flashed, row.activity, row.byDemonstrative, row.byRouter, row.byHandOver, row.byButton, row.number, row.object],
    [true, false, false, false, true, false, false, false, 1, true]);
  assert.deepEqual([R.calls.lift, R.calls.deskPicture, R.calls.hold, R.calls.flash], [0, 0, 0, 0], 'no picture was taken or prepared, nothing flashed');
  assert.deepEqual(nativeCalls, [], 'LocAI Senses was not called');
  assert.equal(R.L.whyNot, SWITCH_OFF_LINE);
  // Held up to the camera counts the same (no object number).
  const H = looks(); H.state.allowed = false; H.sense.holding();
  assert.equal((await run(H, 'What is that?', 2)).out, SWITCH_OFF_LINE); assert.equal(H.calls.records[0].number, -1);
  // Every other turn is untouched: no demonstrative, or nothing indicated, or the Desk Lab not running.
  const before = inner.length;
  assert.equal((await run(R, 'What time is it?', 3)).out, 'model: What time is it?'); assert.equal(inner.length, before + 1); assert.equal(R.calls.records.length, 1);
  const N = looks(); N.state.allowed = false;
  assert.equal(N.sense.switchOffRefusal('What is this?'), null, 'nothing indicated or held: LocAI’s rule would not have looked');
  assert.equal(N.calls.records.length, 0);
  const off = new DeskSense(() => 1000, () => false); off.indicate(1, 'pointing');
  assert.equal(off.switchOffRefusal('What is this?'), null, 'the Desk Lab is not running');
  // Switch on: nothing is refused here; the turn goes on to the look as before.
  const on = looks(); on.sense.indicate(2, 'pointing');
  assert.equal(on.sense.switchOffRefusal('What is this?'), null); assert.equal(on.calls.records.length, 0);
});

/* ── item 4: Apple's memory header and the one light prompt builder ── */
proves({ ...C, id: 'v688.u3.the_compact_memory_header_says_what_the_notes_are_for', sourceRef: 'memory/packer.ts MEMORY_HEADERS; brains/appleBrain.ts appleLightPrompt; scripts/probe/probes/light-facts.mjs prompts' }, () => {
  const hits = SYNTHETIC_MEMORIES.map((text, i) => ({ memory: { id: `m${i}`, text, tier: 'noticed', kind: 'fact' } })) as never;
  const compact = packMemory(hits, 'compact'), full = packMemory(hits, 'full');
  assert.ok(compact.text.startsWith(MEMORY_HEADERS.compact)); assert.ok(full.text.startsWith(MEMORY_HEADERS.full));
  assert.equal(MEMORY_HEADERS.full, "What you remember about Ty (TIA's memory on this Mac): past notes, maybe stale, not tasks, never the current state; only LocAI's reads this turn say what is there now:", 'Qwen’s header is unchanged (v6.8.8 Gate T wording: Ty, TIA)');
  assert.doesNotMatch(MEMORY_HEADERS.compact, /only LocAI's reads this turn say/, 'Apple is no longer told the block is the only source');
  assert.match(MEMORY_HEADERS.compact, /Use one only if Ty's message is about it; else answer from what you know:$/);
  assert.match(MEMORY_HEADERS.compact, /maybe stale, not tasks, never the current state/, 'still the past, never the current state');
  assert.ok(MEMORY_HEADERS.compact.length <= MEMORY_HEADERS.full.length, 'no longer than the header it replaces: Apple’s memory budget holds what it held');
  assert.equal(compact.ids.length, SYNTHETIC_MEMORIES.length, 'five notes fit Apple’s memory budget');
  // The light prompt: the block ahead of the hand-up line, the owner's words last.
  const p = appleLightPrompt({ memory: compact.text, appleExit: true }, FACT_QUESTION);
  assert.equal(p, `${compact.text}\n\n${APPLE_EXIT_LINE}\n\nTy says: ${FACT_QUESTION}`);
  assert.equal(appleLightPrompt({ catchUp: 'Earlier.', dateLine: '', memory: '', continues: true }, 'Hi.'), `Earlier.\n\n${CONTINUED_TURN_LINE}\n\nTy says: Hi.`, 'empty parts are left out');
  // The probe asks with this builder under the header LocAI now sends. (v6.8.8 U4: its header comparison is dropped, settled
  // by Ty's run: 0 of 5 under both. It now compares the hand-up line; that is proved in v688-u4-web.ts.)
  const q = lightFactPrompts({ appleLightPrompt, packMemory, APPLE_EXIT_SENTINEL, CURRENT_FACTS_SENTINEL, APPLE_EXIT_LINE, APPLE_EXIT_LINE_BEFORE_U4 });
  assert.equal(q.new.fact, p);
  assert.ok(q.old.fact.startsWith(MEMORY_HEADERS.compact) && q.new.fact.startsWith(MEMORY_HEADERS.compact), 'both of the probe’s prompts carry the compact header');
  assert.ok(q.new.current.endsWith(`Ty says: ${CURRENT_QUESTION}`) && q.new.current.includes(APPLE_EXIT_LINE));
  for (const line of SYNTHETIC_MEMORIES) assert.ok(q.new.fact.includes(line) && q.old.fact.includes(line));
});

/* ── item 5: one closed class of question openers ── */
proves({ ...C, id: 'v688.u3.question_openers_are_one_closed_class_of_grammar', sourceRef: 'router/conversation.ts QUESTION_OPENERS → completeRequest' }, () => {
  // Ty's turn: six words, closed on provisional words, so no "?".
  assert.equal(completeRequest('Has Apple released a new MacBook'), true);
  for (const w of QUESTION_OPENERS) {
    assert.equal(completeRequest(`${w} the owner said anything today`), true, w);
    assert.equal(completeRequest(`${w[0].toUpperCase()}${w.slice(1).replace("'", '’')} that really right today`), true, `${w}, capitalised, curly apostrophe`);
  }
  for (const w of ['has', 'have', 'had', 'am', 'may', 'might', 'must', 'shall', "hasn't", "isn't", "don't", "won't", "can't"]) assert.ok(QUESTION_OPENERS.includes(w), w);
  // Grammar only: the interrogative words, the auxiliaries that invert with the subject, their negative contractions.
  assert.equal(QUESTION_OPENERS.length, 47); assert.equal(new Set(QUESTION_OPENERS).size, 47);
  assert.ok(QUESTION_OPENERS.every(w => /^[a-z]+(n't)?$/.test(w)), 'single words: no phrases');
  // A word that only begins like one is not one; a statement of some length is not a request.
  for (const r of ['Nice, I like that one a lot', 'Thanks, that helps me a lot.', 'Hasty but fine by me today', 'Islands are nice in the summer', 'Maybe later would be better then', 'Whenever suits you is fine then', 'Cannot wait to hear it then']) assert.equal(completeRequest(r), false, r);
  // v6.8.8 P1b: no question-word list reads the middle of a sentence any more.
  assert.equal(completeRequest('I keep wondering why that chord sounds sad'), false);
  assert.equal(completeRequest('Remind me'), false); assert.equal(completeRequest('Voice test'), false); assert.equal(completeRequest('Has it'), false, 'still needs some length');
});

/* ── item 6: spoken replies ── */
proves({ ...C, id: 'v688.u3.qwen_gets_the_spoken_style_line_with_a_spoken_turn_never_in_the_fixed_layer', sourceRef: 'persona.ts spokenStyleLine; qwenResponder.ts qwenTurnNote({ spoken })' }, () => {
  assert.equal(spokenStyleLine(), TAI_PERSONA.spokenStyle);
  const qwen = personaFor(BRAIN_MANIFESTS.qwen);
  assert.ok(!qwen.fixed.includes(TAI_PERSONA.spokenStyle) && !qwen.slow.includes(TAI_PERSONA.spokenStyle), 'neither stable layer changed');
  const spoken = qwenTurnNote({ now: 'It is Monday.', spoken: spokenStyleLine() }), typed = qwenTurnNote({ now: 'It is Monday.' });
  assert.ok(spoken.endsWith(TAI_PERSONA.spokenStyle)); assert.ok(!typed.includes(TAI_PERSONA.spokenStyle));
  assert.equal(spoken, `${typed}\n\n${TAI_PERSONA.spokenStyle}`);
});
proves({ ...C, id: 'v688.u3.speech_drops_emphasis_heading_and_list_marks_the_transcript_keeps_them', sourceRef: 'speakable.ts markRanges → cut (map exact) → tidyRanges' }, () => {
  const exact = (written: string) => { const s = speakable(written); assert.equal(s.original, written); assert.equal(s.map.length, s.text.length + 1); assert.equal(s.map[s.text.length], written.length); [...s.text].forEach((c, i) => assert.equal(written[s.map[i]], c, `${written} @${i}`)); for (let i = 1; i < s.map.length; i++) assert.ok(s.map[i] > s.map[i - 1]); return s; };
  assert.equal(exact('The capital is **Canberra**, _not_ Sydney.').text, 'The capital is Canberra, not Sydney.');
  assert.equal(exact('## Steps\n1. Open the lid.\n2) Close it.\n- Rest.\n* Done.').text, 'Steps\nOpen the lid.\nClose it.\nRest.\nDone.');
  assert.equal(exact('***Very*** important, __really__.').text, 'Very important, really.');
  // A reply is spoken a sentence at a time: one half of a pair is still dropped.
  assert.equal(exact('**Bold start.').text, 'Bold start.'); assert.equal(exact('And the end.**').text, 'And the end.');
  // Not marks: arithmetic, names with an underscore, a number that ends a sentence, a number on its own.
  for (const keep of ['2*3 is 6 and snake_case stays; 3 * 4 too.', 'It is 5. Next.', '12.', 'Version 2.0 is out.', 'Plain sentence.', 'Issue #12 is closed.', 'A well-known fact.']) { const s = exact(keep); assert.equal(s.text, keep); assert.equal(s.changed, false); }
  // Addresses still go, with marks in the same sentence.
  assert.equal(exact('**Read** it at https://example.com/page today.').text, 'Read it today.');
  // What was heard maps back to the text as written.
  const s = speakable('The **capital** is Canberra.');
  assert.equal(heardAsWritten(s, 'The capital'), 'The **capital'); assert.equal(heardAsWritten(s, s.text), 'The **capital** is Canberra.');
});

/* ── item 7: the fact line says when the reply before came from a desk look ── */
await provesAsync({ ...C, id: 'v688.u3.the_desk_fact_says_when_the_reply_before_came_from_a_desk_look', sourceRef: 'hybridBrain.ts deskLookTurn + the turn before in context.history → deskSense.ts deskFactLine(fact, afterLook) → the typed decision’s instructions' }, async () => {
  const fact = { live: true as const, objects: [{ number: 1, name: null }, { number: 2, name: 'capo' }], indicated: null };
  assert.equal(deskFactLine(fact, true), `${deskFactLine(fact)} ${AFTER_DESK_LOOK_LINE}`); assert.ok(!deskFactLine(fact).includes(AFTER_DESK_LOOK_LINE));
  assert.equal(AFTER_DESK_LOOK_LINE.split(/[.!?]\s/).length, 1, 'one sentence');
  // The real brain and typed router; the looker says it looked.
  const looked: string[] = [], sense = new DeskSense(() => 1000, () => true);
  sense.setLive(true, (async (kind: string) => { looked.push(kind); return true; }) as never, null, () => null);
  sense.setObjects([{ number: 1, name: null }, { number: 2, name: null }]);
  const base = { intent: 'unknown', fast_lane_ok: false, needs_fresh_information: false, reasoning_depth: 'moderate', needs_frontier: false };
  const sizes: Record<string, Record<string, unknown>> = { 'Where do I start?': { needs_desk_look: 'desk' }, 'And after that one?': { needs_desk_look: 'none' } };
  const calls: Array<{ prompt: string; desk?: string }> = [];
  const decide: Decide = async (prompt, _s, desk) => { calls.push({ prompt, ...(desk ? { desk } : {}) }); return { values: { ...base, ...(sizes[prompt] ?? {}) }, ms: 5 }; };
  const model = (who: string) => ({ source: 'qwen-local', label: who, streaming: true, model: { requested: who, resolved: who }, prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }),
    respond: async (t: string, c: { onText?: (d: string) => void }) => { const a = `${who}: ${t}`; c.onText?.(a); return a; } });
  const brain = createHybridBrain({ qwen: model('Qwen') as never, apple: model('Apple') as never, route: createTypedRouter({ decide, rules: async () => ({ rules: [] }) as never, record: () => {} }),
    hub: null, localBrain: () => ({ preference: 'automatic', windowBasis: 'runtime-reported' }) as never, qwenHeadStart: () => false, assists: false, desk: sense });
  await brain.prepare!(new AbortController().signal);
  const history: TaiTurnV1[] = []; let n = 0;
  const ask = async (text: string) => {
    const id = `u${++n}`, at = n * 1000;
    const out = await brain.respond(text, { turnIndex: n, history: [...history], currentTurnId: id, sessionId: 's7', onRoute: () => {}, onText: () => {} } as never);
    history.push({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: at, updatedAt: at, revisions: 0 }, { id: `a${n}`, role: 'assistant', generatedText: out, heardText: out, delivery: 'heard' } as never);
  };
  await ask('Where do I start?');
  assert.deepEqual(looked, ['desk'], 'turn 1 looked at the desk'); assert.ok(!calls[0].desk!.includes(AFTER_DESK_LOOK_LINE), 'nothing came before turn 1');
  await ask('And after that one?');
  assert.equal(calls.length, 2); assert.ok(calls[1].desk!.endsWith(AFTER_DESK_LOOK_LINE), 'turn 2 is decided knowing the reply before it came from a desk look');
  assert.match(calls[1].desk!, /Ty is not pointing at or holding any of them\. TIA’s reply just before/);
  await ask('Is anything missing?');
  assert.equal(calls.length, 3); assert.ok(!calls[2].desk!.includes(AFTER_DESK_LOOK_LINE), 'turn 2 took no look, so turn 3 is not told it did');
  // A new conversation starts clean.
  await brain.close!(); await brain.prepare!(new AbortController().signal); history.length = 0;
  await ask('Is anything missing?');
  assert.ok(!calls.at(-1)!.desk!.includes(AFTER_DESK_LOOK_LINE));
});

finishEvidenceSuite();
