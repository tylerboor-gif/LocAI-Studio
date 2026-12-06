// v6.8.7.4 Gate 2 (D2) — Qwen stops re-reading. One prompt layout in three layers: FIXED (identity, rules, what LocAI can
// do for these settings, boundaries) and SLOW (the owner's preferences, then TAI's handover note) are the whole system
// message, byte-identical from turn to turn; everything that changes on its own (working line, date and time, what is not
// available right now, senses, a look instruction, the host read, recalled memory) opens the FINAL user message as LocAI's
// labelled note, so the system message and the earlier turns stay a cacheable prefix. The Governor's contract is sent as
// it is. The warm-up primes exactly the fixed + slow prefix once after readiness and is never awaited by a turn. The
// check-up comparison keeps the pre-Gate-2 text. Production qwenResponder over a scripted launcher; $0, no model.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createQwenResponder, qwenSystemLayers, qwenSystemPrefix, qwenCheckupInstructions, QWEN_TURN_NOTE_HEADER, QWEN_HISTORY_BUDGET_CHARS, QWEN_HISTORY_TRIM_TO } from '../../src/utils/tai/qwenResponder';
import { HANDOVER_HEADER, TAI_PERSONA } from '../../src/utils/tai/persona';
import { LEGACY_NEUTRAL_DATE_LINE } from '../../src/utils/tai/legacyQwenPrompt';
import { nowLine } from '../../src/utils/tai/now';
import { fullCapabilityFacts } from '../../src/utils/tai/capabilities/personaFacts';
import { resolveTaiCapabilities, type ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, recordShortcutListing, resetShortcutPrefsForTests, setShortcutApproval, setShortcutToolCard } from '../../src/utils/tai/shortcutPrefs';
import { loadTaiBehavior, saveTaiProfile, loadTaiProfile } from '../../src/utils/tai/behaviorPrefs';
import { QWEN_GOVERNOR_INSTRUCTIONS } from '../../src/utils/governor/instructions';
import { resetLookForTests } from '../../src/utils/tai/senses/look';
import { __resetDirectLookForTests, type DirectLookDeps } from '../../src/utils/tai/senses/lookDirect';
import type { TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiLocalGenerationReceipt, TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
/** Qwen's fixed text bound for the everything-on fixture below (pre-Gate-2: about 4,900 characters with the date line). */
/* v6.8.8.6 session 3 (Gate N): 3000 and 3400 became 3200 and 3600. The capability list gained two phrases (read Ty's reminders, make one: about 160 characters),
   so the everything-on fixed layer is 3,086 and fixed+slow 3,526. Still far under the 4,900 before Gate 2; the bound guards against growth, not these two lines. */
/* v6.8.8.6 session 4 (S5): 3200 and 3600 became 3300 and 3700. The speech-recognition fact gained one sentence (HEARD_WORD_LINE, about 115 characters),
   so the everything-on fixed layer is 3,203 and fixed+slow about 3,643. Still far under the 4,900 before Gate 2. */
const FIXED_BOUND = 3300, FIXED_SLOW_BOUND = 3700;

// ── a controllable clock (nowLine reads new Date()) ──
const RealDate = Date; let clock = RealDate.UTC(2027, 0, 4, 9, 0, 30);
globalThis.Date = class extends RealDate { constructor(...a: unknown[]) { if (a.length) super(...(a as [number])); else super(clock); } static now() { return clock; } } as DateConstructor;

// ── an everything-on capability snapshot, with one consent we can flip ──
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
let spotlightArmed = true;
resetShortcutPrefsForTests();
recordShortcutListing(['Morning Brief', 'Log Water'], false, 1); setShortcutApproval('Morning Brief', 'free'); setShortcutApproval('Log Water', 'ask');
setShortcutToolCard('Morning Brief', { input: 'none', output: 'text', effect: 'read', description: 'Reads today’s plan.' });
const inputs = (): ResolverInputs => ({ asOf: 1, native: { apps: { senses: { state: 'ready', modules: [mod('calendar', { operations: ['upcoming', 'create', 'deleteCreated'], permission: { calendar: 'granted' } }), mod('spotlight', { operations: ['search'] }), mod('shortcuts', { operations: ['list', 'run'] }), mod('imageSource', { operations: ['look'] }), mod('language', { operations: ['entities'] })] }, voice: { state: 'ready', modules: [] } } } as never,
  consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed: true }, ...(spotlightArmed ? [{ id: 'spotlight', kind: 'standing', armed: true, scopes: ['/Users/o'] }] : [])] as never[] }, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS, appleCloud: true },
  reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': true, 'TAI ChatGPT': true }, navigator: true });
const facts = () => fullCapabilityFacts(resolveTaiCapabilities(inputs()));

// ── a scripted launcher that records every request ──
const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', contextTokens: 16384, fixture: false, configSha256: 'a'.repeat(64) };
type Body = { requestId: string; messages: Array<{ role: string; content: string }>; image?: unknown };
const launcher = () => {
  const generates: Body[] = [], primes: Body[] = []; let primeGate: Promise<void> | null = null;
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input), body = init?.body ? JSON.parse(String(init.body)) : undefined;
    if (url.endsWith('/status')) return Response.json({ state: 'ready', configured: { pythonExists: true, modelExists: true }, health: { identity } });
    if (url.endsWith('/prime')) { primes.push(body); if (primeGate) await primeGate; return Response.json({ ok: true, promptTokens: 700, cachedPromptTokens: 0, ms: 5 }); }
    if (url.endsWith('/generate')) { generates.push(body); return new Response([{ type: 'started', identity }, { type: 'context', promptTokens: 9 }, { type: 'text', text: 'Sure.' }, { type: 'completed', metrics: { outputTokens: 1 } }].map(p => JSON.stringify({ ...p, requestId: body.requestId })).join('\n'), { headers: { 'Content-Type': 'application/x-ndjson' } }); }
    return Response.json({ ok: true });
  }) as typeof fetch;
  return { fetchImpl, generates, primes, hold: (p: Promise<void> | null) => { primeGate = p; } };
};
const tick = () => new Promise(r => setTimeout(r, 5));
let at = 0;
const turn = (id: string, role: 'user' | 'assistant', text: string): TaiTurnV1 => (role === 'user'
  ? { id, role, source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: ++at, updatedAt: at, revisions: 0 }
  : { id, role, generatedText: text, heardText: text, delivery: 'completed', startedAt: ++at, updatedAt: at } as unknown as TaiTurnV1);
const memory = (text: string) => ({ full: { text, ids: ['m1'] }, compact: { text, ids: ['m1'] }, ms: 0 }) as unknown as TaiResponderContext['memory'];
const behaviorText = () => loadTaiBehavior().text;

await provesAsync({ ...C, id: 'v6874.d2.system_and_history_byte_stable_across_turns', sourceRef: 'qwenResponder.respond: qwenSystemLayers (fixed+slow) as messages[0]; qwenTurnNote + memory at the start of the final user message' }, async () => {
  spotlightArmed = true; clock = RealDate.UTC(2027, 0, 4, 9, 0, 30);
  const L = launcher(); let receipt: TaiLocalGenerationReceipt | null = null;
  const q = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, capabilityFacts: facts });
  await q.prepare!(new AbortController().signal); await tick();
  const h0 = [turn('u0', 'user', 'Hi there.'), turn('a0', 'assistant', 'Hello! What can I do?')];
  await q.respond('Tell me about minor chords.', { turnIndex: 1, currentTurnId: 'u1', history: h0, behaviorText: behaviorText(), memory: memory('What you remember: the owner plays guitar.'), onReceipt: r => { receipt = r; } });
  const A = L.generates[0], timeA = nowLine();
  // one minute later, a different memory, a readiness flip (finding files loses its consent) and a working-mode keyword
  clock += 60_000; spotlightArmed = false;
  const h1 = [...h0, turn('u1', 'user', 'Tell me about minor chords.'), turn('a1', 'assistant', 'Sure.')];
  // v6.8.8 P1a (item 4): planning comes from the typed decision's intent (LocAI's state), not from the word "plan".
  await q.respond("Let's plan the next build.", { turnIndex: 2, currentTurnId: 'u2', history: h1, behaviorText: behaviorText(), memory: memory('What you remember: the owner builds LocAI.'), routeIntent: 'planning' });
  const B = L.generates[1], timeB = nowLine();
  assert.notEqual(timeA, timeB, 'the clock moved a minute');
  assert.equal(B.messages[0].role, 'system'); assert.equal(B.messages[0].content, A.messages[0].content, 'messages[0] byte-identical');
  assert.deepEqual(B.messages.slice(0, A.messages.length - 1), A.messages.slice(0, -1), 'system + earlier history byte-identical');
  assert.deepEqual(B.messages.slice(A.messages.length - 1, -1), [{ role: 'user', content: 'Tell me about minor chords.' }, { role: 'assistant', content: 'Sure.' }], 'the last turn is rendered as said and as generated');
  const a = A.messages.at(-1)!.content, b = B.messages.at(-1)!.content, sys = B.messages[0].content;
  for (const [text, time, mem] of [[a, timeA, 'plays guitar'], [b, timeB, 'builds LocAI']] as const) {
    assert.ok(text.startsWith(QWEN_TURN_NOTE_HEADER), 'the final user message opens with LocAI\'s labelled note');
    assert.ok(text.includes(time), 'the date and time (minute precision) are in the request'); assert.ok(text.includes(mem), 'this turn\'s memory is in the request');
  }
  assert.ok(a.endsWith('Ty asks: Tell me about minor chords.') && b.endsWith("Ty asks: Let's plan the next build."));
  assert.match(b, /Working state: planning\./); assert.doesNotMatch(a, /Working state/, 'plain conversation adds no working line');
  assert.match(b, /Not available right now, so do not offer them or say you will do them: [^\n]*finding files \(not turned on today\)/, 'the readiness flip is said this turn');
  assert.doesNotMatch(sys, /Right now it is|Working state|Not available|plays guitar|builds LocAI/, 'nothing per-turn in the system message');
  assert.doesNotMatch(sys, /\b\d{1,2}:\d{2}\b|\b20\d\d\b|\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January)\b/, 'the fixed text has no date or time');
  const layers = qwenSystemLayers({ behaviorText: behaviorText(), capabilityFacts: facts() });
  assert.equal(sys, layers.text); assert.equal(sys, `${layers.fixed}\n\n${layers.slow}`);
  assert.ok(layers.fixed.length < FIXED_BOUND, `fixed ${layers.fixed.length} < ${FIXED_BOUND}`); assert.ok(sys.length < FIXED_SLOW_BOUND, `fixed+slow ${sys.length} < ${FIXED_SLOW_BOUND}`);
  const r = receipt as TaiLocalGenerationReceipt | null;
  assert.deepEqual(r?.promptLayers, { fixedChars: layers.fixed.length, slowChars: layers.slow.length, turnChars: a.length }, 'the receipt carries the layer sizes');
  await q.close!();
});

await provesAsync({ ...C, id: 'v6874.d2.look_turn_keeps_the_system_message', sourceRef: 'qwenResponder.respond: lookInstruction goes in the turn note; the image rides on the final user turn' }, async () => {
  resetLookForTests(); __resetDirectLookForTests(); clock = RealDate.UTC(2027, 0, 4, 9, 5, 0);
  const still = readFileSync('scripts/tai-native/fixture-look/camera.jpg'), sha = createHash('sha256').update(still).digest('hex');
  const deps: DirectLookDeps = { cameras: async () => [], displays: async () => [{ id: 'display-1', label: 'Studio Display' }], ready: async () => ({ passed: true }), bind: async () => ({ ok: true, confirmed: true }),
    capture: async o => ({ imageRef: `img-${'1'.padStart(18, '0')}`, expiresAt: Date.now() + 120_000, sha256: sha, preview: `data:image/jpeg;base64,${still.toString('base64')}`, source: o.source, width: 320, height: 240, bytes: still.length, captureMs: 1, cameraStopped: true, meanLuminance: 100, luminanceSpread: 40, kept: false, fixture: true }) };
  const L = launcher();
  const q = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, capabilityFacts: facts, lookDeps: deps });
  await q.prepare!(new AbortController().signal);
  await q.respond('What time is it?', { turnIndex: 1, currentTurnId: 'u1', origin: 'typed', sessionId: 's1', behaviorText: behaviorText() });
  await q.respond('Look at my screen. What do you see?', { turnIndex: 2, currentTurnId: 'u2', origin: 'typed', sessionId: 's1', behaviorText: behaviorText() });
  assert.equal(L.generates.length, 2, 'the look turn reached the model'); const [plain, look] = L.generates;
  assert.ok(look.image, 'the look turn carries the image');
  assert.equal(look.messages[0].content, plain.messages[0].content, 'a look turn keeps the same system message');
  assert.ok(look.messages.at(-1)!.content.startsWith(QWEN_TURN_NOTE_HEADER) && /LOOK/.test(look.messages.at(-1)!.content), 'the look instruction is in the turn note');
  await q.close!(); resetLookForTests(); __resetDirectLookForTests();
});

proves({ ...C, id: 'v6874.d2.slow_layer_changes_only_with_a_preference_or_the_note', sourceRef: 'qwenSystemLayers → persona.renderPersona fixed/slow; HANDOVER_HEADER last in the slow layer' }, () => {
  const base = qwenSystemLayers({ behaviorText: 'Be terse.', capabilityFacts: facts() });
  const other = qwenSystemLayers({ behaviorText: 'Be playful.', capabilityFacts: facts() });
  assert.equal(other.fixed, base.fixed, 'a style change leaves the fixed layer alone'); assert.notEqual(other.slow, base.slow);
  spotlightArmed = false; const flipped = qwenSystemLayers({ behaviorText: 'Be terse.', capabilityFacts: facts() }); spotlightArmed = true;
  assert.equal(flipped.text, base.text, 'a readiness flip changes neither stable layer');
  const noted = qwenSystemLayers({ behaviorText: 'Be terse.', capabilityFacts: facts(), handoverNote: 'The owner is building LocAI 6.8.7.4.' });
  assert.equal(noted.fixed, base.fixed); assert.ok(noted.slow.startsWith(base.slow) && noted.slow.endsWith(`${HANDOVER_HEADER}\nThe owner is building LocAI 6.8.7.4.`), 'the note closes the slow layer, labelled as TAI\'s');
  assert.ok(!base.text.includes(HANDOVER_HEADER) && qwenSystemLayers({ behaviorText: 'Be terse.', capabilityFacts: facts(), handoverNote: '  ' }).text === base.text, 'no note: nothing emitted');
});

// v6.8.8 U3 (item 6): Qwen's rendering never carried the spoken-style line, so replies read aloud came with lists and
// emphasis marks. A turn Ty spoke carries it in the turn note; the system message (fixed + slow) is the same bytes.
await provesAsync({ ...C, id: 'v688.u3.a_spoken_turn_carries_the_spoken_style_line_and_the_system_message_does_not_change', sourceRef: 'qwenResponder.respond: context.origin other than typed → qwenTurnNote({ spoken: spokenStyleLine() })' }, async () => {
  const L = launcher();
  const q = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, capabilityFacts: facts });
  await q.prepare!(new AbortController().signal); await tick();
  await q.respond('Tell me about minor chords.', { turnIndex: 1, currentTurnId: 'u1', origin: 'typed', sessionId: 's1', behaviorText: behaviorText() });
  const h = [turn('u1', 'user', 'Tell me about minor chords.'), turn('a1', 'assistant', 'Sure.')];
  await q.respond('And the major ones?', { turnIndex: 2, currentTurnId: 'u2', origin: 'active-speech', sessionId: 's1', history: h, behaviorText: behaviorText() });
  await q.respond('Thanks.', { turnIndex: 3, currentTurnId: 'u3', sessionId: 's1', history: h, behaviorText: behaviorText() });
  const [typed, spoken, unknown] = L.generates, line = TAI_PERSONA.spokenStyle;
  assert.ok(spoken.messages.at(-1)!.content.startsWith(QWEN_TURN_NOTE_HEADER) && spoken.messages.at(-1)!.content.includes(line), 'the spoken turn’s note carries the line');
  assert.ok(!typed.messages.at(-1)!.content.includes(line), 'a typed turn does not');
  assert.ok(!unknown.messages.at(-1)!.content.includes(line), 'nor a turn that does not say how it was made');
  assert.equal(spoken.messages[0].content, typed.messages[0].content, 'the system message is byte-identical: the warm read is kept');
  assert.ok(!spoken.messages[0].content.includes(line), 'never in the fixed or slow layer');
  const layers = qwenSystemLayers({ behaviorText: behaviorText(), capabilityFacts: facts() });
  assert.ok(layers.fixed.length < FIXED_BOUND, `fixed ${layers.fixed.length} < ${FIXED_BOUND}`);
  await q.close!();
});

await provesAsync({ ...C, id: 'v6874.d2.governor_contract_sent_as_is', sourceRef: 'qwenResponder.respond with opts.systemPrompt (governor/qwen.ts sendQwen): no working line, no date line, no note' }, async () => {
  const L = launcher();
  const q = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, systemPrompt: QWEN_GOVERNOR_INSTRUCTIONS });
  await q.prepare!(new AbortController().signal); await tick();
  const evidence = JSON.stringify({ questions: ['route'], evidence: 'plan the next build and verify it' });
  await q.respond(evidence, { turnIndex: 1 });
  const body = L.generates[0];
  assert.equal(body.messages[0].content, QWEN_GOVERNOR_INSTRUCTIONS, 'the locked contract, exactly');
  assert.equal(body.messages.at(-1)!.content, evidence, 'the evidence, exactly');
  assert.doesNotMatch(JSON.stringify(body.messages), /directly and briefly|Right now it is|Working state|LocAI note/);
  assert.equal(L.primes.length, 0, 'the Governor is not primed with a persona');
  await q.close!();
});

await provesAsync({ ...C, id: 'v6874.d2.prime_once_after_readiness_never_awaited', sourceRef: 'qwenResponder.prepare → void prime() (POST prime, fixed+slow); respond never waits for it; idle re-prime on a preference change' }, async () => {
  const L = launcher(); let release!: () => void; L.hold(new Promise<void>(r => { release = r; }));
  const before = loadTaiProfile();
  const q = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, capabilityFacts: facts });
  await q.prepare!(new AbortController().signal); await tick();
  assert.equal(L.primes.length, 1, 'one prime after readiness');
  assert.deepEqual(L.primes[0].messages, [{ role: 'system', content: qwenSystemPrefix({ behaviorText: behaviorText(), capabilityFacts: facts() }) }], 'it primes exactly the fixed + slow prefix');
  // the prime is still hanging: a turn does not wait for it
  const reply = await Promise.race([q.respond('Hello?', { turnIndex: 1, currentTurnId: 'u1', behaviorText: behaviorText() }), new Promise<string>(r => setTimeout(() => r('timed out'), 2000))]);
  assert.equal(reply, 'Sure.', 'the turn answered while the prime was in flight'); assert.equal(L.generates[0].messages[0].content, L.primes[0].messages[0].content);
  assert.equal(L.primes.length, 1, 'no prime while a reply runs');
  release(); L.hold(null); await tick(); await tick();
  // after the reply, in idle time: the next turn's prefix (system + earlier turns including this one, without its note)
  assert.equal(L.primes.length, 2, 'one history prime after the reply');
  assert.deepEqual(L.primes[1].messages, [L.generates[0].messages[0], { role: 'user', content: 'Hello?' }, { role: 'assistant', content: 'Sure.' }]);
  await q.respond('And then?', { turnIndex: 2, currentTurnId: 'u2', behaviorText: behaviorText(), history: [turn('u1', 'user', 'Hello?'), turn('a1', 'assistant', 'Sure.')] });
  assert.deepEqual(L.generates[1].messages.slice(0, -1), L.primes[1].messages, 'the prime is a byte prefix of the next turn up to its final message');
  await tick(); await tick();
  assert.equal(L.primes.length, 3, 'and again after the second reply');
  saveTaiProfile(before === 'professional' ? 'family' : 'professional'); await tick(); await tick();
  assert.equal(L.primes.length, 4, 'a preference edit re-primes in idle time');
  assert.deepEqual(L.primes[3].messages, [{ role: 'system', content: qwenSystemPrefix({ behaviorText: behaviorText(), capabilityFacts: facts() }) }]);
  await q.close!(); saveTaiProfile(before);
  assert.equal(L.primes.length, 4, 'closed: no more primes');
});

await provesAsync({ ...C, id: 'v6874.d2.history_trim_keeps_a_stable_prefix', sourceRef: `qwenResponder.respond: over ${QWEN_HISTORY_BUDGET_CHARS} characters, trim to ${QWEN_HISTORY_TRIM_TO * 100}% and keep the cut point` }, async () => {
  const L = launcher();
  const q = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, capabilityFacts: facts });
  await q.prepare!(new AbortController().signal);
  const pair = (i: number) => [turn(`u${i}`, 'user', `Question ${i} ${'x'.repeat(400)}`), turn(`a${i}`, 'assistant', `Answer ${i} ${'y'.repeat(400)}`)];
  let history = Array.from({ length: 10 }, (_, i) => pair(i)).flat();   // about 8,200 characters: over the budget
  const sizes: number[] = [];
  for (let t = 10; t < 13; t++) {
    await q.respond(`Question ${t}`, { turnIndex: t, currentTurnId: `u${t}`, history, behaviorText: behaviorText() });
    const m = L.generates.at(-1)!.messages; sizes.push(m.slice(1, -1).reduce((n, x) => n + x.content.length, 0));
    history = [...history, ...pair(t)];
  }
  const [x, y, z] = L.generates.slice(-3).map(g => g.messages);
  assert.ok(sizes[0] <= QWEN_HISTORY_BUDGET_CHARS * QWEN_HISTORY_TRIM_TO, `trimmed to 70% (${sizes[0]})`);
  assert.equal(y[1].content, x[1].content, 'the next turn starts from the same earlier turn'); assert.equal(z[1].content, x[1].content);
  assert.deepEqual(y.slice(0, x.length - 1), x.slice(0, -1), 'system + kept history byte-identical turn to turn');
  await q.close!();
});

proves({ ...C, id: 'v6874.d2.checkup_old_and_new_layouts', sourceRef: "qwenResponder.qwenCheckupInstructions('old' | 'new') (legacyQwenPrompt.ts frozen)" }, () => {
  const snapshot = resolveTaiCapabilities(inputs());
  const old = qwenCheckupInstructions('old', { snapshot }), nw = qwenCheckupInstructions('new', { snapshot });
  assert.equal(old, qwenCheckupInstructions('old', { snapshot }), 'deterministic'); assert.ok(old.endsWith(LEGACY_NEUTRAL_DATE_LINE));
  for (const removed of ['Tools remain off inside the model itself', 'If the owner interrupts, stop', 'Never emit internal thinking or tool markup', 'Acknowledge only actions actually performed', 'Working state: conversation', ', after the owner says yes.', 'Communication style:'])
    { assert.ok(old.includes(removed), `old keeps: ${removed}`); assert.ok(!nw.includes(removed), `new drops: ${removed}`); }
  assert.equal(nw, qwenSystemPrefix({ behaviorText: behaviorText(), capabilityFacts: fullCapabilityFacts(snapshot) }), "'new' is what the warm-up primes");
  assert.ok(nw.length < FIXED_SLOW_BOUND && old.length > 4500, `old ${old.length}, new ${nw.length}`);
});

globalThis.Date = RealDate;
finishEvidenceSuite('v6.8.7.4 Gate 2 (D2) — prompt layers: a stable system prefix and history, per-turn text in the final message, warm-up');
