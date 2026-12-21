// v6.8.8.10 session 1, Gate A3: her thinking is shown, never spoken. The production worker's VisibleText (scripts/locai-qwen-worker.py, loaded as a
// module under python3), sessionProtocol.ts (the reducer), qwenResponder.ts over a stand-in launcher stream, the text adapter and controller over a
// stand-in launcher, brains/paidBrain.ts paidGenerate over stand-in engines, geminiTurn.ts thoughtsOf. The page's pill is proved in
// tests/mounted-ui/v68810-s1-a3-thought-ui.tsx. Made-up thoughts, no model, no provider, no network. $0.
// Proves: VisibleText with the Gemma marks over split chunks gives the reply text without the thought, and the thought apart (the leading "thought"
// channel label dropped); `<think>` likewise; the thought is capped at 4000 characters; a plain reply has none; the reducer appends response.thought
// to thoughtText, never touches generatedText or heardText, caps at 4000 and ignores an unknown response; the responder sends a `thought` frame to
// onThought only (onText gets the text, the returned reply has no thought), bounded per reply; through the text adapter the turn keeps the thinking
// apart and the next turn's request holds none of it; paidBrain turns Claude's onThinking and Gemini's thoughts into `thought` frames before the text,
// never inside a text frame; thoughtsOf picks only thought steps' summary text.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { newTaiSession, reduceTaiSession, THOUGHT_MAX_CHARS, type TaiAssistantTurnV1, type TaiSessionEvent, type TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { createLocalTextAdapter } from '../../src/utils/tai/localTextAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { paidGenerate, paidModelOf, setPaidChoice as choosePaidModel, setPaidKeysForTests, resetPaidBrainForTests, PAID_DEFAULT_MODEL } from '../../src/utils/tai/brains/paidBrain';
import { thoughtsOf } from '../../src/utils/geminiTurn';
import type { TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
// v6.8.8.10 s5 (Z0.2, rule 19): the paid brain answers only while his Paid brain permission is on, so every choice here is made with it on.
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
const setPaidChoice: typeof choosePaidModel = c => { setPaidBrainAllowed(true); choosePaidModel(c); };

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const root = process.cwd(), WORKER = join(root, 'scripts/locai-qwen-worker.py');
const python = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).stdout.trim();

/* ── the worker's filter ── */
const DRIVER = String.raw`
import importlib.util, json, sys
spec = importlib.util.spec_from_file_location("w", sys.argv[1]); w = importlib.util.module_from_spec(spec); spec.loader.exec_module(w)
def run(chunks, marks):
    f = w.VisibleText(None, (), w.THOUGHT_MARKS if marks else None); text = thought = ""
    for c in chunks:
        text += f.feed(c); thought += f.take_thought()
    text += f.feed("", True); thought += f.take_thought()
    return {"text": text, "thought": thought}
cases = json.loads(sys.argv[2])
print(json.dumps({"max": w.THOUGHT_MAX_CHARS, "out": [run(c["chunks"], c["marks"]) for c in cases]}))`;
const filter = (cases: Array<{ chunks: string[]; marks: boolean }>) => {
  const r = spawnSync(python, ['-c', DRIVER, WORKER, JSON.stringify(cases)], { encoding: 'utf8', env: { PATH: process.env.PATH ?? '' } });
  assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout) as { max: number; out: Array<{ text: string; thought: string }> };
};
proves({ ...C, id: 'v68810.s1.a3.the_worker_splits_a_reply_into_text_and_thought_and_never_speaks_the_thought', sourceRef: 'scripts/locai-qwen-worker.py VisibleText.take_thought, THOUGHT_MAX_CHARS' }, () => {
  assert.ok(python, 'python3 is here');
  const big = 'x'.repeat(5000);
  const got = filter([
    { marks: true, chunks: ['<|channel>tho', 'ught\nHe wants the date', 'changed.<channel|>Sure', '— done.'] },
    { marks: false, chunks: ['<think>plan</think>Hi'] },
    { marks: false, chunks: ['<thi', 'nk>pl', 'an</th', 'ink>Hi'] },
    { marks: true, chunks: [`<|channel>thought\n${big}<channel|>Hi`] },
    { marks: true, chunks: ['Plain.', ' Answer.'] },
    { marks: true, chunks: ['<|channel>thought\nnever closed'] },
  ]);
  assert.equal(got.max, 4000); assert.equal(got.max, THOUGHT_MAX_CHARS, 'the page and the worker bound it the same');
  assert.deepEqual(got.out[0], { text: 'Sure— done.', thought: 'He wants the datechanged.' }, 'the channel label "thought" is dropped; the span is the thought');
  assert.deepEqual(got.out[1], { text: 'Hi', thought: 'plan' }); assert.deepEqual(got.out[2], { text: 'Hi', thought: 'plan' }, 'split markup');
  assert.equal(got.out[3]!.thought.length, 4000, 'capped at 4000'); assert.equal(got.out[3]!.text, 'Hi');
  assert.deepEqual(got.out[4], { text: 'Plain. Answer.', thought: '' }, 'a plain reply has no thought');
  assert.equal(got.out[5]!.text, ''); assert.equal(got.out[5]!.thought, 'never closed', 'a span never closed is thought, never text');
  for (const o of got.out) assert.ok(!/channel|thought\n|<think/.test(o.text), 'no thinking, mark or label in the text');
});

/* ── the reducer ── */
const fresh = () => newTaiSession({ sessionId: 's-a3', mode: 'text', at: 1 });
const step = (s: TaiSessionV1, e: Record<string, unknown>) => reduceTaiSession(s, { epoch: s.epoch, at: 10, ...e } as TaiSessionEvent);
const asst = (s: TaiSessionV1, id = 'r1') => s.turns.find(t => t.role === 'assistant' && (t as TaiAssistantTurnV1).responseId === id) as TaiAssistantTurnV1 | undefined;
proves({ ...C, id: 'v68810.s1.a3.the_reducer_keeps_thoughtText_apart_from_the_reply_and_bounds_it', sourceRef: 'sessionProtocol.ts reduceTaiSession response.thought, THOUGHT_MAX_CHARS' }, () => {
  let s = step(fresh(), { type: 'response.started', responseId: 'r1', source: 'qwen-local' });
  s = step(s, { type: 'response.generated', responseId: 'r1', text: 'Sure.', cumulative: false });
  s = step(s, { type: 'response.thought', responseId: 'r1', text: 'weighing ' }); s = step(s, { type: 'response.thought', responseId: 'r1', text: 'it' });
  assert.equal(asst(s)!.thoughtText, 'weighing it'); assert.equal(asst(s)!.generatedText, 'Sure.', 'generatedText untouched'); assert.equal(asst(s)!.heardText, '', 'heardText untouched');
  s = step(s, { type: 'response.thought', responseId: 'r1', text: '' }); assert.equal(asst(s)!.thoughtText, 'weighing it', 'an empty piece changes nothing');
  const before = s; s = step(s, { type: 'response.thought', responseId: 'nobody', text: 'lost' }); assert.equal(s, before, 'an unknown responseId is ignored');
  s = step(s, { type: 'response.thought', responseId: 'r1', text: 'y'.repeat(9000) }); assert.equal(asst(s)!.thoughtText!.length, THOUGHT_MAX_CHARS);
  const full = s; s = step(s, { type: 'response.thought', responseId: 'r1', text: 'more' }); assert.equal(s, full, 'a full thought takes nothing more');
  assert.equal(asst(s)!.generatedText, 'Sure.'); assert.equal(asst(s)!.heardText, '');
  const plain = step(step(fresh(), { type: 'response.started', responseId: 'r2', source: 'qwen-local' }), { type: 'response.generated', responseId: 'r2', text: 'Hi.', cumulative: false });
  assert.equal(asst(plain, 'r2')!.thoughtText, undefined, 'a reply with no thinking has no thoughtText');
});

/* ── the responder ── */
const IDENTITY = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', configSha256: 'a'.repeat(64), contextTokens: 16384, fixture: false };
type Frame = Record<string, unknown>;
function launcher(frames: () => Frame[]) {
  const bodies: Array<{ requestId: string; messages: Array<{ role: string; content: string }> }> = [];
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.endsWith('/status')) return Response.json({ state: 'ready', configured: { pythonExists: true, modelExists: true }, health: { identity: IDENTITY } });
    if (!u.endsWith('/generate')) return Response.json({ ok: true });
    const body = JSON.parse(String(init?.body)); bodies.push(body);
    return new Response(frames().map(f => JSON.stringify({ requestId: body.requestId, ...f })).join('\n') + '\n', { status: 200 });
  }) as typeof fetch;
  return { fetchImpl, bodies };
}
const THOUGHT = 'He asks the date, so I check today against the calendar.';
await provesAsync({ ...C, id: 'v68810.s1.a3.a_thought_frame_goes_to_onThought_only_and_is_bounded', sourceRef: 'qwenResponder.ts packet (thought frames) → context.onThought' }, async () => {
  const run = async (frames: Frame[], ctx: Partial<TaiResponderContext> = {}) => {
    const { fetchImpl } = launcher(() => frames), text: string[] = [], thought: string[] = [];
    const r = createQwenResponder({ fetchImpl, pollMs: 1 }); await r.prepare!(new AbortController().signal);
    const out = await r.respond('What day is it?', { turnIndex: 1, onText: d => text.push(d), onThought: d => thought.push(d), ...ctx } as TaiResponderContext); await r.close?.();
    return { out: String(out), text: text.join(''), thought: thought.join('') };
  };
  const a = await run([{ type: 'started', identity: IDENTITY }, { type: 'thought', text: THOUGHT }, { type: 'text', text: 'It is ' }, { type: 'text', text: 'the sixth.' }, { type: 'completed' }]);
  assert.equal(a.thought, THOUGHT, 'onThought got the thought'); assert.equal(a.text, 'It is the sixth.', 'onText got only the text'); assert.equal(a.out, 'It is the sixth.'); assert.ok(!a.out.includes('calendar'), 'the returned reply has no thought');
  const b = await run([{ type: 'started', identity: IDENTITY }, { type: 'thought', text: 'a'.repeat(3000) }, { type: 'thought', text: 'b'.repeat(3000) }, { type: 'thought', text: 'c' }, { type: 'text', text: 'Done.' }, { type: 'completed' }]);
  assert.equal(b.thought.length, THOUGHT_MAX_CHARS, 'bounded per reply'); assert.equal(b.text, 'Done.');
  const c = await run([{ type: 'started', identity: IDENTITY }, { type: 'thought', text: 'never heard' }, { type: 'text', text: 'Fine.' }, { type: 'completed' }], { onThought: undefined });
  assert.equal(c.out, 'Fine.', 'with no onThought (a background ask) the thought is dropped and nothing breaks'); assert.equal(c.text, 'Fine.');
  const d = await run([{ type: 'started', identity: IDENTITY }, { type: 'thought', text: 5 }, { type: 'thought' }, { type: 'text', text: 'Ok.' }, { type: 'completed' }]); assert.equal(d.thought, ''); assert.equal(d.out, 'Ok.');
});

/* ── the whole turn through the text adapter ── */
await provesAsync({ ...C, id: 'v68810.s1.a3.the_turn_keeps_the_thinking_apart_and_the_next_request_holds_none_of_it', sourceRef: 'localTextAdapter.ts onThought → response.thought; deepHistory.ts qwenHistory' }, async () => {
  const { fetchImpl, bodies } = launcher(() => [{ type: 'started', identity: IDENTITY }, { type: 'thought', text: THOUGHT }, { type: 'text', text: 'It is the sixth.' }, { type: 'completed', metrics: { completionMs: 5 } }]);
  const c = new TaiSessionController({ adapters: { 'qwen-text': () => createLocalTextAdapter(createQwenResponder({ fetchImpl })) } });
  await c.start('qwen-text'); await c.say('What day is it?');
  const a = c.getSnapshot().turns.find(t => t.role === 'assistant') as TaiAssistantTurnV1;
  assert.equal(a.thoughtText, THOUGHT); assert.equal(a.generatedText, 'It is the sixth.'); assert.equal(a.heardText.includes('calendar'), false);
  await c.say('And tomorrow?');
  assert.equal(bodies.length, 2); const sent = JSON.stringify(bodies[1]!.messages);
  assert.ok(sent.includes('It is the sixth.'), 'the earlier reply is in the next turn\'s history'); assert.ok(!sent.includes('check today against the calendar'), 'its thinking is not'); assert.ok(!sent.includes('He asks the date'));
  await c.stop();
});

/* ── the paid brain ── */
const KEYS = { gemini: 'made-up-gemini-key', anthropic: 'made-up-anthropic-key' };
const read = async (res: Response) => { assert.equal(res.status, 200); return (await res.text()).split('\n').filter(Boolean).map(l => JSON.parse(l) as { type: string; text?: string }); };
const body = { requestId: 'req-a3', messages: [{ role: 'system', content: 'You are TIA.' }, { role: 'user', content: 'What day is it?' }] };
await provesAsync({ ...C, id: 'v68810.s1.a3.the_paid_brain_sends_claudes_thinking_and_geminis_thoughts_as_thought_frames_never_text', sourceRef: 'brains/paidBrain.ts paidGenerate (onThinking, result.thoughts)' }, async () => {
  resetPaidBrainForTests(); setPaidKeysForTests(p => KEYS[p]);
  try {
    const claudeModel = paidModelOf('claude-sonnet-5-5')!; setPaidChoice({ model: claudeModel.id, level: claudeModel.defaultLevel, maxOutput: 1024 });
    const claude = (async (_k: string, _m: unknown, opts: { onThinking?: (t: string) => void }, onChunk: (t: string) => void, _t: unknown, onUsage: (u: unknown) => void) => {
      opts.onThinking?.('weighing it'); onChunk('Answer.'); onUsage({ inputTokens: 5, outputTokens: 5, cost: 0.001 });
    }) as never;
    const c = await read(await paidGenerate(body, undefined, { claude }));
    const types = c.map(l => l.type); assert.ok(types.indexOf('thought') >= 0 && types.indexOf('thought') < types.indexOf('text'), `a thought frame, then the text: ${types}`);
    assert.equal(c.filter(l => l.type === 'thought').map(l => l.text).join(''), 'weighing it'); assert.equal(c.filter(l => l.type === 'text').map(l => l.text).join(''), 'Answer.', 'the text frames hold only the answer');
    const big = (async (_k: string, _m: unknown, opts: { onThinking?: (t: string) => void }, onChunk: (t: string) => void) => { opts.onThinking?.('q'.repeat(3000)); opts.onThinking?.('r'.repeat(3000)); onChunk('Ok.'); }) as never;
    assert.equal((await read(await paidGenerate(body, undefined, { claude: big }))).filter(l => l.type === 'thought').map(l => l.text).join('').length, THOUGHT_MAX_CHARS, 'bounded per reply');
    const quiet = (async (_k: string, _m: unknown, _o: unknown, onChunk: (t: string) => void) => { onChunk('Ok.'); }) as never;
    assert.ok(!(await read(await paidGenerate(body, undefined, { claude: quiet }))).some(l => l.type === 'thought'), 'no thinking, no frame');

    const geminiModel = paidModelOf(PAID_DEFAULT_MODEL)!; setPaidChoice({ model: geminiModel.id, level: geminiModel.defaultLevel, maxOutput: 1024 });
    const gemini = (async (a: { onChunk?: (t: string) => void }) => { a.onChunk?.('Sum is four.'); return { text: 'Sum is four.', streamed: true, thoughts: ['sum'], usage: { inputTokens: 5, outputTokens: 5 }, costUsd: 0.001 }; }) as never;
    const g = await read(await paidGenerate(body, undefined, { gemini }));
    assert.deepEqual(g.filter(l => l.type === 'thought').map(l => l.text), ['sum']); assert.equal(g.filter(l => l.type === 'text').map(l => l.text).join(''), 'Sum is four.');
    const none = (async (a: { onChunk?: (t: string) => void }) => { a.onChunk?.('Hi.'); return { text: 'Hi.', streamed: true, usage: { inputTokens: 1, outputTokens: 1 }, costUsd: 0 }; }) as never;
    assert.ok(!(await read(await paidGenerate(body, undefined, { gemini: none }))).some(l => l.type === 'thought'));
  } finally { resetPaidBrainForTests(); }
});

proves({ ...C, id: 'v68810.s1.a3.thoughtsOf_picks_only_the_summary_text_of_thought_steps', sourceRef: 'geminiTurn.ts thoughtsOf' }, () => {
  const steps = [{ type: 'user_input', content: [{ type: 'text', text: 'not a thought' }] }, { type: 'thought', summary: [{ type: 'text', text: 'First idea.' }, { type: 'image', text: 'no' }, { type: 'text', text: '   ' }, { type: 'text', text: 'Second idea.' }], signature: 'sig' },
    { type: 'model_output', content: [{ type: 'text', text: 'The answer.' }] }, { type: 'thought', summary: 'not a list' }, { type: 'thought' }, null, 7];
  assert.deepEqual(thoughtsOf(steps), ['First idea.', 'Second idea.']);
  assert.deepEqual(thoughtsOf(undefined), []); assert.deepEqual(thoughtsOf('x'), []); assert.deepEqual(thoughtsOf([]), []);
});

finishEvidenceSuite('v68810-s1-a3-thought');
