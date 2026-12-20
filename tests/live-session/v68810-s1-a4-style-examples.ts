// v6.8.8.10 session 1, Gate A4: his starred replies as examples of tone in the local seat's slow layer, and only there.
// The real teacher/styleExamples.ts (boundedExamples, refreshStyleExamples over a stand-in fetch, subscribeStyleExamples, setStyleExamplesForTests),
// persona.ts (EXAMPLES_HEADER, examplesLayer, personaFor), qwenPrompt.ts (qwenSystemLayers) and qwenResponder.ts (transports qwen-local, pcc,
// paid over a stand-in fetch and a stand-in paid brain). The launcher's side (styleExamples, the route) is proved in
// scripts/tai-store/style-examples.test.mjs. Made-up replies, no model, no network. $0.
// Proves: boundedExamples keeps at most three, 600 characters in all; with no examples the system text is byte for byte what it was (the field
// absent, [] and undefined give the same text); with examples only the slow layer changes (the fixed layer is identical), the layer sits after
// the habits, and it is under 200 tokens (estimated as characters / 4); the local seat's request carries the examples and the private cloud's and
// the paid brain's never do; a refresh that changes the list tells the subscribers once, an identical list tells nobody (so her kept start is read
// again only when a star changed), a failing or refused launcher keeps the list.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { qwenSystemLayers } from '../../src/utils/tai/qwenPrompt';
import { EXAMPLES_HEADER, examplesLayer, personaFor, HABITS_FENCE } from '../../src/utils/tai/persona';
import { BRAIN_MANIFESTS } from '../../src/utils/tai/brains/manifests';
import { boundedExamples, refreshStyleExamples, subscribeStyleExamples, setStyleExamplesForTests, styleExamplesNow, STYLE_EXAMPLES_CHARS } from '../../src/utils/tai/teacher/styleExamples';
import { createQwenResponder, PCC_IDENTITY } from '../../src/utils/tai/qwenResponder';
import { paidIdentity, paidModelOf, PAID_DEFAULT_MODEL } from '../../src/utils/tai/brains/paidBrain';
import type { TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const EX = ['Short and warm, no offers.', 'Dry and brief, then stop.', 'Plain words, one idea.'];
const HABITS = 'Keep answers short.';

proves({ ...C, id: 'v68810.s1.a4.the_launchers_list_is_held_to_three_and_six_hundred_characters_here_too', sourceRef: 'teacher/styleExamples.ts boundedExamples' }, () => {
  assert.equal(STYLE_EXAMPLES_CHARS, 600);
  assert.deepEqual(boundedExamples(EX), EX); assert.deepEqual(boundedExamples(['  a   b\n c  d ']), ['a b c d']);
  assert.equal(boundedExamples([...EX, 'A fourth example here.']).length, 3, 'at most three');
  assert.deepEqual(boundedExamples(['ab', 'Fine example.', 7, null]), ['Fine example.'], 'too short and not text are dropped');
  const big = boundedExamples(['x'.repeat(500), 'y'.repeat(500), 'z'.repeat(500)]); assert.ok(big.join('').length <= 600, `${big.join('').length}`); assert.ok(big.length >= 1);
  assert.deepEqual(boundedExamples(undefined), []); assert.deepEqual(boundedExamples({ not: 'a list' }), []);
});

proves({ ...C, id: 'v68810.s1.a4.with_no_examples_the_system_text_is_byte_for_byte_what_it_was', sourceRef: 'qwenPrompt.ts qwenSystemLayers, persona.ts examplesLayer' }, () => {
  const base = { behaviorText: 'Be brief.', habits: HABITS };
  const without = qwenSystemLayers(base), empty = qwenSystemLayers({ ...base, examples: [] }), undef = qwenSystemLayers({ ...base, examples: undefined });
  assert.deepEqual(empty, without); assert.deepEqual(undef, without);
  assert.equal(examplesLayer([]), ''); assert.equal(examplesLayer(undefined), ''); assert.equal(examplesLayer(['  ', '']), '');
  assert.ok(!without.text.includes(EXAMPLES_HEADER));
  const m = BRAIN_MANIFESTS.qwen; assert.deepEqual(personaFor(m, 'Be brief.', [], undefined, HABITS, []), personaFor(m, 'Be brief.', [], undefined, HABITS), 'personaFor with an empty sixth argument');
});

proves({ ...C, id: 'v68810.s1.a4.with_examples_only_the_slow_layer_changes_after_the_habits_and_under_two_hundred_tokens', sourceRef: 'qwenPrompt.ts qwenSystemLayers, persona.ts examplesLayer, EXAMPLES_HEADER' }, () => {
  const base = { behaviorText: 'Be brief.', habits: HABITS };
  const a = qwenSystemLayers(base), b = qwenSystemLayers({ ...base, examples: EX });
  assert.equal(b.fixed, a.fixed, 'the fixed layer is identical');
  assert.notEqual(b.slow, a.slow); assert.equal(b.text, `${b.fixed}\n\n${b.slow}`);
  assert.ok(b.slow.includes(EXAMPLES_HEADER)); for (const x of EX) assert.ok(b.slow.includes(x));
  assert.ok(b.slow.indexOf(HABITS_FENCE) >= 0 && b.slow.indexOf(HABITS_FENCE) < b.slow.indexOf(EXAMPLES_HEADER), 'the layer sits after the habits');
  assert.equal(b.slow.replace(examplesLayer(EX), '').replace(/\n{3,}/g, '\n\n').trim(), a.slow.trim(), 'removing the layer leaves the slow layer as before');
  // The largest layer the bounds allow: three examples, 600 characters in all. Estimated at 4 characters a token.
  const worst = boundedExamples(['w'.repeat(300), 'v'.repeat(300), 'u'.repeat(300)]), layer = examplesLayer(worst);
  assert.ok(layer.length / 4 < 200, `${Math.ceil(layer.length / 4)} tokens estimated (characters / 4)`);
  assert.ok(examplesLayer(EX).length / 4 < 200);
});

/* ── the responder's requests ── */
const LOCAL_ID = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', configSha256: 'a'.repeat(64), contextTokens: 16384, fixture: false };
type Body = { messages: Array<{ role: string; content: string }>; requestId: string };
async function requestOf(transport: 'qwen-local' | 'pcc' | 'paid'): Promise<string> {
  const bodies: Body[] = [], model = paidModelOf(PAID_DEFAULT_MODEL)!;
  const frames = (id: string, identity: unknown) => [{ type: 'started', identity }, { type: 'text', text: 'Fine.' }, { type: 'completed' }].map(p => JSON.stringify({ requestId: id, ...p })).join('\n') + '\n';
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.endsWith('/status')) return new Response(JSON.stringify(transport === 'pcc' ? { state: 'ready', pccCheck: { available: true } } : { state: 'ready', configured: { pythonExists: true, modelExists: true }, health: { identity: LOCAL_ID } }));
    if (u.endsWith('/generate')) { const body = JSON.parse(String(init?.body)) as Body; bodies.push(body); return new Response(frames(body.requestId, transport === 'pcc' ? PCC_IDENTITY : LOCAL_ID), { status: 200 }); }
    return new Response('{}', { status: 200 });   // a warm read or any other call of the launcher
  }) as typeof fetch;
  const paidGenerate = async (body: Body) => { bodies.push(body); return new Response(frames(body.requestId, paidIdentity(model)), { status: 200 }); };
  const r = createQwenResponder({ fetchImpl, transport, pollMs: 1, ...(transport === 'paid' ? { paid: { generate: paidGenerate as never, readiness: () => ({ ready: true, model }) } } : {}) });
  await r.prepare!(new AbortController().signal);
  await r.respond('How should I start this mix?', { turnIndex: 1 } as TaiResponderContext);
  await r.close?.();
  const sys = bodies.at(-1)?.messages.find(m => m.role === 'system')?.content;
  assert.ok(sys, `${transport}: a system message was sent`); return sys!;
}
await provesAsync({ ...C, id: 'v68810.s1.a4.the_local_seat_carries_the_examples_and_the_private_cloud_and_paid_brain_never_do', sourceRef: "qwenResponder.ts examples() (transport qwen-local vs pcc, paid)" }, async () => {
  setStyleExamplesForTests(EX, async () => new Response(JSON.stringify({ examples: EX })));
  try {
    const local = await requestOf('qwen-local'); assert.ok(local.includes(EXAMPLES_HEADER), 'the local seat\'s system message holds the examples'); for (const x of EX) assert.ok(local.includes(x));
    const pcc = await requestOf('pcc'); assert.ok(!pcc.includes(EXAMPLES_HEADER), 'the private cloud never'); for (const x of EX) assert.ok(!pcc.includes(x));
    const paid = await requestOf('paid'); assert.ok(!paid.includes(EXAMPLES_HEADER), 'the paid brain never'); for (const x of EX) assert.ok(!paid.includes(x));
    setStyleExamplesForTests([], async () => new Response(JSON.stringify({ examples: [] })));
    const none = await requestOf('qwen-local'); assert.ok(!none.includes(EXAMPLES_HEADER), 'none starred, no layer');
  } finally { setStyleExamplesForTests(null, null); }
});

/* ── the cache: read again only when a star changed ── */
await provesAsync({ ...C, id: 'v68810.s1.a4.a_changed_list_tells_the_subscribers_once_and_an_identical_list_tells_nobody', sourceRef: 'teacher/styleExamples.ts refreshStyleExamples, subscribeStyleExamples' }, async () => {
  let answer: unknown = { examples: EX }, status = 200, throws = false, calls = 0; const urls: string[] = [];
  const f = (async (u: RequestInfo | URL) => { calls++; urls.push(String(u)); if (throws) throw new Error('no launcher'); return new Response(JSON.stringify(answer), { status }); }) as typeof fetch;
  setStyleExamplesForTests(null, f);
  try {
    let told = 0; const off = subscribeStyleExamples(() => { told++; });
    assert.deepEqual(styleExamplesNow(), [], 'none until read');
    assert.deepEqual(await refreshStyleExamples(), EX); assert.equal(told, 1, 'first list: told once'); assert.equal(urls[0], '/launcher/tai/sleep/style-examples');
    await refreshStyleExamples(); await refreshStyleExamples(); assert.equal(told, 1, 'the same list: nobody told, her kept start is not read again');
    answer = { examples: [...EX] }; await refreshStyleExamples(); assert.equal(told, 1, 'an equal copy is the same list');
    answer = { examples: [...EX.slice(1), 'A newly starred reply.'] }; await refreshStyleExamples(); assert.equal(told, 2, 'a star changed: told once'); assert.equal(styleExamplesNow().at(-1), 'A newly starred reply.');
    answer = { examples: [] }; await refreshStyleExamples(); assert.equal(told, 3, 'the last star removed: told once'); assert.deepEqual(styleExamplesNow(), []);
    answer = { examples: EX }; status = 500; await refreshStyleExamples(); assert.equal(told, 3, 'a refused launcher changes nothing');
    status = 200; throws = true; await refreshStyleExamples(); assert.equal(told, 3, 'no launcher changes nothing'); assert.deepEqual(styleExamplesNow(), []);
    throws = false; answer = { examples: ['x', 'y'.repeat(900)] }; await refreshStyleExamples(); assert.ok(styleExamplesNow().join('').length <= 600, 'what comes back is held to the bounds');
    off(); answer = { examples: EX }; const before = told; await refreshStyleExamples(); assert.equal(told, before, 'an unsubscribed listener is not told');
    assert.ok(calls > 5);
  } finally { setStyleExamplesForTests(null, null); }
});

finishEvidenceSuite('v68810-s1-a4-style-examples');
