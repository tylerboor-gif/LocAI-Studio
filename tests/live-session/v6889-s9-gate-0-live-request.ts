// v6.8.8.9 session 9, Gate 0 (0.10): the probe's request IS the live turn's. Cause (Ty's 12-19 records: in the measure both models called `remember` for
// c1 and l1; in the whole replay neither did): the probe built its own request beside the page's builders and the two disagreed. This holds the two bodies
// equal for five made-up sentences: (a) the generate body the live local seat sends at its fetch seam (the real qwenResponder.ts, transport `qwen-local`,
// her tools and their rule, a stand-in launcher that answers ready and captures the POST to /launcher/tai/local/generate) and (b) liveGenerateBody of
// turn/liveRequest.ts liveLocalRequest for the same text, history, tools and sampling. Messages, tools and sampling fields are equal (only the request's id
// differs; the note's clock line is normalised, as a minute may pass between the two). And the probe's own library keeps no copy of her wording.
// Made-up text, no clock beyond the note's, no Mac, no model, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { liveLocalRequest, liveGenerateBody, liveHistory, liveSeatTools, type LiveAsk } from '../../src/utils/tai/turn/liveRequest';
import { loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
import { QWEN_TOOLS_KEY, releaseKeptLocalWorker } from '../../src/utils/tai/brains/localSeat';
import { resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import { saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { TOOL_WORDINGS } from '../../src/utils/tai/turn/tools';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Body = Record<string, any>;
const PROFILE = (JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { profiles: Array<{ key: string; id: string; runtime: string; runtimeVersion: string; contextTokens: number }> }).profiles.find(p => p.key === 'qwen3.5-4b')!;
const IDENTITY = { id: PROFILE.id, runtime: PROFILE.runtime, runtimeVersion: PROFILE.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: PROFILE.contextTokens, fixture: false };
const CLOCK = /Right now it is [^\n]*?by Ty's Mac clock\./;
const same = (x: unknown) => JSON.stringify(x, (_k, v) => (typeof v === 'string' ? v.replace(CLOCK, 'CLOCK') : v));

/** A launcher that is ready, answers a prime, and captures every generate body; the reply is one made-up sentence. */
function launcher() {
  const generates: Body[] = [];
  const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input); const body: Body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path.endsWith('/status')) return json({ state: 'ready', configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity: IDENTITY } });
    if (path.endsWith('/launch') || path.endsWith('/stop') || path.endsWith('/cancel')) return json({ ok: true });
    if (path.endsWith('/prime')) return json({ ok: true, remembered: false, ms: 1, boundaryTokens: 1 });
    if (!path.endsWith('/generate')) return new Response('{}', { status: 404 });
    generates.push(body);
    const frames = [{ type: 'started', identity: IDENTITY }, { type: 'text', text: 'Fine.' }, { type: 'metrics', outputTokens: 2, promptTokens: 60 }, { type: 'completed', metrics: { completionMs: 3 } }];
    return new Response(frames.map(f => JSON.stringify({ ...f, requestId: body.requestId })).join('\n') + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
  }) as typeof fetch;
  return { fetchImpl, generates };
}
/** The live local seat's generate body for one ask, taken at its fetch seam. */
async function liveBody(a: LiveAsk): Promise<Body> {
  await releaseKeptLocalWorker(); globalThis.localStorage.removeItem(QWEN_TOOLS_KEY); resetPaidChoiceForTests(); saveDeepBrain('pcc');
  const L = launcher(), seat = a.toolsOn ? liveSeatTools(!!a.document, a.wording) : null;
  const q = createQwenResponder({ transport: 'qwen-local', fetchImpl: L.fetchImpl, pollMs: 1, getSampling: () => ({ ...a.sampling, configId: 'live-request' }), ...(seat ? { seatTools: () => seat.tools, seatRule: () => seat.rule } : {}) } as never) as unknown as TaiResponder;
  await q.prepare!(new AbortController().signal);
  const history = liveHistory(a.history);
  await q.respond(a.text, { turnIndex: history.length + 1, origin: 'typed', history, currentTurnId: `live-u${history.length + 1}`, sessionId: 'live-request', signal: new AbortController().signal, behaviorText: loadTaiBehavior().text,
    onText: () => {}, onReceipt: () => {}, onRoute: () => {}, ...(seat ? { turnTools: { tools: seat.tools, rule: seat.rule, onCall: () => {} } } : {}), ...(a.tried ? { tried: a.tried } : {}) } as unknown as TaiResponderContext);
  await q.close!();
  assert.equal(L.generates.length, 1, 'the live seat sent one generate request');
  return L.generates[0]!;
}

const SENTENCES: Array<{ ask: LiveAsk; why: string }> = [
  { why: 'a plain question, no history, Qwen\'s sampling', ask: { text: 'What time does the made-up harbour ferry leave?', toolsOn: true, sampling: { temperature: 0.6, topP: 0.95, topK: null, maxTokens: 512 } } },
  { why: 'a thing to keep (the sentence that went wrong in the measure), temperature 0', ask: { text: 'Remember that my sister Mara likes oolong tea.', toolsOn: true, sampling: { temperature: 0, topP: 0.95, topK: null, maxTokens: 512 } } },
  { why: 'with two earlier exchanges, one reply blank, Gemma\'s sampling with a top-k', ask: { text: 'And what about the evening one?', history: [{ said: 'When is the morning ferry?', reply: 'At 8:15.' }, { said: 'Thanks.', reply: '  ' }], toolsOn: true, sampling: { temperature: 1, topP: 0.95, topK: 64, maxTokens: 512 } } },
  { why: 'with an earlier turn that LocAI acted on (its route is in the history), 0.3', ask: { text: 'Pause it again.', history: [{ said: 'Play something calm.', reply: 'Playing it.', route: { macCommand: { kind: 'play', outcome: 'done', by: 'deep-brain', steps: [{ cmd: { kind: 'play' }, line: 'Playing it in Music.', outcome: 'done' }] } } as never }], toolsOn: true, sampling: { temperature: 0.3, topP: 0.9, topK: null, maxTokens: 512 } } },
  { why: 'her tools off (his switch), a short ask, 256 tokens', ask: { text: 'Say hello in one short sentence.', toolsOn: false, sampling: { temperature: 0.6, topP: 0.95, topK: 64, maxTokens: 256 } } },
];

await provesAsync({ ...C, id: 'v6889.s9.0_10.the_probes_request_body_equals_the_live_seats_for_five_sentences', sourceRef: 'turn/liveRequest.ts liveLocalRequest, liveGenerateBody; qwenResponder.ts samplingFields, the generate body' }, async () => {
  for (const { ask, why } of SENTENCES) {
    const live = await liveBody(ask), probe = liveGenerateBody(await liveLocalRequest(ask), 'rid');
    assert.deepEqual(JSON.parse(same(probe.messages)), JSON.parse(same(live.messages)), `${why}: the messages are the live turn's, word for word`);
    assert.deepEqual(probe.tools ?? null, live.tools ?? null, `${why}: the tools are the live turn's`);
    for (const k of ['maxTokens', 'temperature', 'topP', 'topK'] as const) assert.equal((probe as Body)[k], live[k], `${why}: ${k} (the sampling fields) equal: probe ${(probe as Body)[k]} live ${live[k]}`);
    assert.deepEqual(Object.keys(probe).filter(k => k !== 'requestId').sort(), Object.keys(live).filter(k => k !== 'requestId').sort(), `${why}: the same fields and no others (the probe adds no field of its own, the live turn none the probe lacks)`);
    assert.equal(probe.requestId, 'rid'); assert.ok(typeof live.requestId === 'string' && live.requestId !== 'rid', 'only the id differs');
    assert.equal(ask.toolsOn, Array.isArray(live.tools) && live.tools.length > 0, `${why}: tools on exactly when his switch is on`);
    assert.ok(String(live.messages.at(-1).content).endsWith(ask.text), `${why}: his words end the last message`);
  }
});
await provesAsync({ ...C, id: 'v6889.s9.0_10.another_wording_changes_only_the_tools_rule_and_descriptions_in_both_the_live_builder_and_the_probe', sourceRef: 'turn/liveRequest.ts (wording)' }, async () => {
  const base: LiveAsk = { text: 'Do you remember me?', toolsOn: true, sampling: { temperature: 0, topP: 0.95, topK: null, maxTokens: 512 } };
  const [w0, w2] = [TOOL_WORDINGS[0], TOOL_WORDINGS[2]] as [never, never];
  const a = liveGenerateBody(await liveLocalRequest({ ...base, wording: w0 }), 'r'), b = liveGenerateBody(await liveLocalRequest({ ...base, wording: w2 }), 'r');
  assert.notEqual(JSON.stringify(a.tools), JSON.stringify(b.tools), 'the wording reaches the tools'); assert.ok(!String(a.messages[0]!.content).includes('You act by calling your tools') && String(b.messages[0]!.content).includes('You act by calling your tools'), 'and the rule in her system message');
  assert.equal(same(a.messages.slice(1)), same(b.messages.slice(1)), 'everything after the system message is the same');
  const live = await liveBody({ ...base, wording: w2 }); assert.equal(same(live.messages), same(b.messages), 'the live seat given the same wording builds the same messages'); assert.deepEqual(live.tools, b.tools);
  const noTools = liveGenerateBody(await liveLocalRequest({ ...base, toolsOn: false }), 'r'); assert.ok(!('tools' in noTools), 'tools off: no tools field');
  const didThis = liveGenerateBody(await liveLocalRequest({ ...base, didThis: 'Paused Music.' }), 'r'); assert.notEqual(same(didThis.messages), same(a.messages), 'a "did this" slot reaches her note');
});

proves({ ...C, evidence: 'source-static', id: 'v6889.s9.0_10.the_probe_library_holds_no_copy_of_her_wording_and_builds_its_request_through_liveLocalRequest', sourceRef: 'scripts/probe/probes/replay-readers-lib.mjs seatCode, seatRequest' }, () => {
  const lib = readFileSync('scripts/probe/probes/replay-readers-lib.mjs', 'utf8');
  assert.ok(/export \{ liveLocalRequest, liveGenerateBody \} from '\.\/src\/utils\/tai\/turn\/liveRequest'/.test(lib), 'the probe\'s bundle takes the live builder');
  assert.ok(/seatRequest = \(s, wording, text, before, sampling\) => s\.liveLocalRequest\(/.test(lib), 'seatRequest goes through liveLocalRequest');
  // the seat's bundle and its request builder (other steps of this file, the private cloud's, still use the app's tool list: not the local seat's wording)
  const seat = lib.slice(lib.indexOf('export const seatCode'), lib.indexOf('/** One ask: the tools she called'));
  assert.ok(seat.length > 200 && seat.includes('liveLocalRequest'), 'found the seat\'s block');
  for (const gone of ['qwenSystemLayers', 'qwenTurnNote', 'toolRuleFor', 'BRAIN_MANIFESTS', 'QWEN_OWNER_LABEL', 'wordedTools', 'turnToolsFor']) assert.ok(!new RegExp(`\\b${gone}\\b`).test(seat), `${gone}: the old assembly is gone from the seat's block of the probe library`);
  assert.ok(/s\.liveGenerateBody\(req, /.test(lib), 'the ask\'s body is the live generate body');
  const live = readFileSync('src/utils/tai/qwenResponder.ts', 'utf8'); assert.ok(/\.\.\.samplingFields\(sampling, opts\.maxTokens\)/.test(live), 'the live turn builds its sampling fields with the same function');
});

finishEvidenceSuite('v6889-s9-gate-0-live-request');
