// v6.8.8.9 session 10, Lane W, Z5 — her thinking is never spoken. $0: no model, no provider, no network beyond loopback; recorded
// token streams made up here. Cause (his conversation tai-mxulvgcu-mxxm51): Gemma 4 writes its thinking as `<|channel>thought … <channel|>`,
// even with thinking off; VisibleText dropped the two marks and kept what lay between, so a reply began "thought" and 512 tokens were spoken.
// The PRODUCTION worker (scripts/locai-qwen-worker.py, loaded as a module) is driven with a stand-in runtime `stream` that obeys the real gate:
// with skip_special_tokens it drops the tokenizer's special tokens, from the same list the worker reads (`special_tokens`), as mlx-vlm's
// detokenizer does. Proves:
//   1 a model without the marks: six recorded streams (plain, a <think> block, the marks' text on a model that has no such tokens, tools, tools
//     with that text, the probe's rawMarks) give the stream call and every frame byte for byte as before (recorded from the code before Z5);
//     thought_marks says None without both marks and the marks with both (special tokens or the vocabulary);
//   2 a closed span, no tools: the raw stream keeps its special tokens (skip_special_tokens false), the span is hidden, no other special token
//     is spoken, metrics.thought {spans 1, hiddenChars, unclosed 0}; the same stream cut into 3-character pieces says the same;
//   3 an open span is hidden to the reply's end and counted unclosed;
//   4 a span before a tool call (tools offered): the call is still parsed and nothing is said;
//   5 the probe's spokenChars (rawMarks) is measured from the raw text, not by the hider: 0 when it works, and with the hider's thought switch
//     taken out (the hole Z5 closed) the leaked thought is counted;
//   6 the worker's HTTP /generate (serve()) over the stand-in: a reply that is only her thinking goes the way an empty reply goes (an `error`
//     frame, code empty-response) and says thoughtOnly on the frame and its metrics; a model without the marks keeps the old frames.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const root = process.cwd();
const python = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).stdout.trim();
const WORKER = join(root, 'scripts/locai-qwen-worker.py'), TOOLS_FIXTURE = join(root, 'tests/support/qwen-worker-tools-fixture.py');
const ENV = { PATH: process.env.PATH ?? '', PYTHONHASHSEED: '0' };
const MARKS = ['<|channel>', '<channel|>'];
const GEMMA_SPECIALS = ['<|channel>', '<channel|>', '<turn|>', '<eos>', '<|tool_call>', '<tool_call|>'];

/** The worker loaded as a module; its MlxRuntime.generate driven with a stand-in `stream` over one recorded token stream per case. */
const DRIVER = String.raw`
import importlib.util, json, threading, sys
WORKER, TOOLS_FIXTURE, CASES = sys.argv[1], sys.argv[2], json.loads(sys.argv[3])
spec = importlib.util.spec_from_file_location("w", WORKER); w = importlib.util.module_from_spec(spec); spec.loader.exec_module(w)
tspec = importlib.util.spec_from_file_location("tf", TOOLS_FIXTURE); tf = importlib.util.module_from_spec(tspec); tspec.loader.exec_module(tf)
class Packet:
    def __init__(self, text, n, finish):
        self.text, self.generation_tokens, self.finish_reason = text, n, finish
        self.prompt_tokens, self.prompt_tps, self.generation_tps, self.peak_memory, self.cached_tokens = 7, 100.0, 50.0, 1.5, 0
class Mx:
    def clear_cache(self): pass
    def get_active_memory(self): return 0
class NoThoughtSwitch(w.VisibleText):
    # the hole Z5 closed: the marks dropped as control tokens, the span between them kept
    def __init__(self, tool=None, drop=(), thought=None):
        super().__init__(tool, drop)
def run(case):
    if case.get("hole"):
        w.VisibleText = NoThoughtSwitch
    rt = w.MlxRuntime.__new__(w.MlxRuntime)
    calls = []
    def stream(*a, **k):
        calls.append({"skip_special_tokens": k.get("skip_special_tokens")})
        toks = case["tokens"]
        for i, t in enumerate(toks):
            yield Packet("" if (k.get("skip_special_tokens") and t in rt.special_tokens) else t, i + 1, "stop" if i == len(toks) - 1 else None)
    rt.stream = stream
    rt.mx = Mx(); rt.model = object(); rt.processor = object(); rt.apc = None; rt.prefill_abort = False
    rt.special_tokens = tuple(sorted(case["specials"]))
    if case.get("thoughtMarks") is not None:
        rt.thought_marks = tuple(case["thoughtMarks"]) if case["thoughtMarks"] else None
    if case.get("tools"):
        rt.tool_module = tf.make_tool_module(case.get("form", "gemma")); rt.process_tool_calls = tf.process_tool_calls
        rt.features = {"tools": {"enabled": True, "parser": "fixture-" + case.get("form", "gemma")}}
    else:
        rt.tool_module = None; rt.features = {"tools": {}}
    rt.prompt = lambda messages, mt, imgtok, keep, tools, audio=False: ("p", 3, {"dropped": 0, "retainedIndexes": [0], "keptDropped": []})
    rt._arm_warm_abort = lambda *a, **k: None
    tools = [{"type": "function", "function": {"name": "look_up", "parameters": {"type": "object", "properties": {}}}}] if case.get("tools") else None
    marks = {} if case.get("rawMarks") else None
    kw = {}
    if tools: kw["tools"] = tools
    if marks is not None: kw["marks"] = marks
    frames = []
    for f in rt.generate([{"role": "user", "content": "hi"}], 64, threading.Event(), sampling={"temperature": 0.3, "topP": 0.95}, _abort=False, _apc=False, **kw):
        if f.get("type") == "metrics":
            f = {k: v for k, v in f.items() if k != "firstGeneratedTokenMs"}
        if f.get("type") == "context" and f.get("contextTokens") == w.CONTEXT_TOKENS:
            f = {**f, "contextTokens": "CTX"}
        frames.append(f)
    return {"calls": calls, "frames": frames}
print(json.dumps([run(c) for c in CASES]))
`;
type Frame = Record<string, any> & { type: string };
type Case = { tokens: string[]; specials: string[]; thoughtMarks?: string[] | null; tools?: boolean; rawMarks?: boolean; hole?: boolean };
const drive = (cases: Case[]): Array<{ calls: Array<{ skip_special_tokens: boolean }>; frames: Frame[] }> => {
  const r = spawnSync(python, ['-c', DRIVER, WORKER, TOOLS_FIXTURE, JSON.stringify(cases)], { encoding: 'utf8', env: ENV });
  assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout.trim().split('\n').at(-1)!);
};
const said = (frames: Frame[]) => frames.filter(f => f.type === 'text').map(f => f.text).join('');
const metricsOf = (frames: Frame[]) => frames.find(f => f.type === 'metrics')!;

/* The six streams of a model without the marks, and what the worker gave for each before Z5 (recorded from the code at 9a44b53+d21f988,
   PYTHONHASHSEED 0 for the stand-in parser's call ids; contextTokens written as "CTX"). */
const QWEN_SPECIALS = ['<|im_end|>', '<|endoftext|>'];
const BEFORE_CASES: Case[] = [
  { specials: QWEN_SPECIALS, tokens: ['Hello', ' <think>secret</think>', ' there', '<|im_end|>'] },
  { specials: QWEN_SPECIALS, tokens: ['<|channel>', 'thought\nhidden?', '<channel|>', 'Hi.'] },
  { specials: QWEN_SPECIALS, tools: true, tokens: ['Let me check. ', '<|tool_call>', 'call:look_up{q:rain}', '<tool_call|>', '<|im_end|>'] },
  { specials: QWEN_SPECIALS, tools: true, tokens: ['<|channel>', 'thought\nx', '<channel|>', 'Sure. ', '<|tool_call>', 'call:look_up{q:rain}', '<tool_call|>'] },
  { specials: QWEN_SPECIALS, rawMarks: true, tokens: ['Hi', ' <|im_end|>', '<|endoftext|>'] },
  { specials: QWEN_SPECIALS, rawMarks: true, tokens: ['<|channel>', 'thought\nx', '<channel|>', 'Hi.'] },
];
const BEFORE = [
  {"calls": [{"skip_special_tokens": true}], "frames": [{"type": "context", "promptTokens": 3, "droppedMessages": 0, "retainedIndexes": [0], "keptDropped": [], "contextTokens": "CTX"}, {"type": "phase", "phase": "decode"}, {"type": "text", "text": "Hello"}, {"type": "text", "text": " "}, {"type": "text", "text": " there"}, {"type": "metrics", "promptTokens": 7, "outputTokens": 4, "promptTokensPerSecond": 100.0, "outputTokensPerSecond": 50.0, "mlxPeakMemoryGb": 1.5, "mlxActiveMemoryGb": 0.0, "promptProcessingMs": 70.0, "cachedPromptTokens": 0, "finishReason": "stop"}]},
  {"calls": [{"skip_special_tokens": true}], "frames": [{"type": "context", "promptTokens": 3, "droppedMessages": 0, "retainedIndexes": [0], "keptDropped": [], "contextTokens": "CTX"}, {"type": "phase", "phase": "decode"}, {"type": "text", "text": "thought\nhidden?"}, {"type": "text", "text": "<channel|>"}, {"type": "text", "text": "Hi."}, {"type": "metrics", "promptTokens": 7, "outputTokens": 4, "promptTokensPerSecond": 100.0, "outputTokensPerSecond": 50.0, "mlxPeakMemoryGb": 1.5, "mlxActiveMemoryGb": 0.0, "promptProcessingMs": 70.0, "cachedPromptTokens": 0, "finishReason": "stop"}]},
  {"calls": [{"skip_special_tokens": false}], "frames": [{"type": "context", "promptTokens": 3, "droppedMessages": 0, "retainedIndexes": [0], "keptDropped": [], "contextTokens": "CTX"}, {"type": "phase", "phase": "decode"}, {"type": "text", "text": "Let me check. "}, {"type": "tool", "id": "call_0_24179699", "name": "look_up", "arguments": "{\"q\": \"rain\"}"}, {"type": "metrics", "promptTokens": 7, "outputTokens": 5, "promptTokensPerSecond": 100.0, "outputTokensPerSecond": 50.0, "mlxPeakMemoryGb": 1.5, "mlxActiveMemoryGb": 0.0, "promptProcessingMs": 70.0, "cachedPromptTokens": 0, "finishReason": "stop", "toolCalls": 1, "toolDropped": 0, "toolUnparsed": 0, "toolParser": "fixture-gemma"}]},
  {"calls": [{"skip_special_tokens": false}], "frames": [{"type": "context", "promptTokens": 3, "droppedMessages": 0, "retainedIndexes": [0], "keptDropped": [], "contextTokens": "CTX"}, {"type": "phase", "phase": "decode"}, {"type": "text", "text": "thought\nx"}, {"type": "text", "text": "<channel|>"}, {"type": "text", "text": "Sure. "}, {"type": "tool", "id": "call_0_24179699", "name": "look_up", "arguments": "{\"q\": \"rain\"}"}, {"type": "metrics", "promptTokens": 7, "outputTokens": 7, "promptTokensPerSecond": 100.0, "outputTokensPerSecond": 50.0, "mlxPeakMemoryGb": 1.5, "mlxActiveMemoryGb": 0.0, "promptProcessingMs": 70.0, "cachedPromptTokens": 0, "finishReason": "stop", "toolCalls": 1, "toolDropped": 0, "toolUnparsed": 0, "toolParser": "fixture-gemma"}]},
  {"calls": [{"skip_special_tokens": false}], "frames": [{"type": "context", "promptTokens": 3, "droppedMessages": 0, "retainedIndexes": [0], "keptDropped": [], "contextTokens": "CTX"}, {"type": "phase", "phase": "decode"}, {"type": "text", "text": "Hi"}, {"type": "text", "text": " "}, {"type": "metrics", "promptTokens": 7, "outputTokens": 3, "promptTokensPerSecond": 100.0, "outputTokensPerSecond": 50.0, "mlxPeakMemoryGb": 1.5, "mlxActiveMemoryGb": 0.0, "promptProcessingMs": 70.0, "cachedPromptTokens": 0, "finishReason": "stop", "rawMarks": {"seen": {"<|im_end|>": 1, "<|endoftext|>": 1}, "beforeText": false}}]},
  {"calls": [{"skip_special_tokens": false}], "frames": [{"type": "context", "promptTokens": 3, "droppedMessages": 0, "retainedIndexes": [0], "keptDropped": [], "contextTokens": "CTX"}, {"type": "phase", "phase": "decode"}, {"type": "text", "text": "thought\nx"}, {"type": "text", "text": "<channel|>"}, {"type": "text", "text": "Hi."}, {"type": "metrics", "promptTokens": 7, "outputTokens": 4, "promptTokensPerSecond": 100.0, "outputTokensPerSecond": 50.0, "mlxPeakMemoryGb": 1.5, "mlxActiveMemoryGb": 0.0, "promptProcessingMs": 70.0, "cachedPromptTokens": 0, "finishReason": "stop", "rawMarks": {"seen": {}, "beforeText": false}}]},
];

proves({ ...C, id: 'v6889.s10.z5.a_model_without_the_thinking_marks_is_byte_for_byte_as_before', sourceRef: 'scripts/locai-qwen-worker.py MlxRuntime.generate, VisibleText, ToolCatcher, thought_marks' }, () => {
  assert.ok(python, 'python3 is here');
  /* The stand-in parser (tests/support/qwen-worker-tools-fixture.py) names its calls with Python's hash(), which differs between
     Python versions (run 50549466179 on the CI Mac); the worker passes such an id through unchanged. Every frame is compared byte
     for byte with that stand-in's own id set aside. */
  // v6.8.8.10 s1 (A3) rewrite: a `<think>` block on such a model is now sent as its own `thought` frame (shown, never spoken); every other frame, and the
  // visible text, are byte for byte as before. The thought frames are set aside here and proved in v68810-s1-a3-thought.ts.
  const same = (x: unknown) => JSON.stringify(x).replace(/"id":"call_\d+_\d+"/g, '"id":"call_<stand-in>"');
  const noThought = (x: unknown) => JSON.parse(JSON.stringify(x), (_k, v) => (Array.isArray(v) ? v.filter(f => !(f && typeof f === 'object' && (f as { type?: string }).type === 'thought')) : v));
  const now = drive(BEFORE_CASES);
  assert.equal(same(noThought(now)), same(BEFORE), 'the stream call and every frame but a thought frame, byte for byte');
  const thoughts = (JSON.parse(JSON.stringify(now)) as Array<{ frames: Array<{ type: string; text?: string }> }>).flatMap(c => c.frames.filter(f => f.type === 'thought'));
  assert.deepEqual(thoughts, [{ type: 'thought', text: 'secret' }], 'the one <think> block is a thought frame, nothing else is');
  // and with the runtime saying so itself (thought_marks None, as MlxRuntime sets it for such a tokenizer)
  assert.equal(same(noThought(drive(BEFORE_CASES.map(c => ({ ...c, thoughtMarks: null }))))), same(BEFORE));
  const r = spawnSync(python, ['-c', `import importlib.util, json
spec=importlib.util.spec_from_file_location('w', ${JSON.stringify(WORKER)}); w=importlib.util.module_from_spec(spec); spec.loader.exec_module(w)
class Tok:
    def __init__(self, vocab): self.vocab = vocab
    def get_vocab(self): return self.vocab
class NoVocab:
    def get_vocab(self): raise RuntimeError("no vocabulary")
print(json.dumps([w.thought_marks(Tok({}), ("<|im_end|>",)), w.thought_marks(Tok({}), ("<|channel>",)), w.thought_marks(Tok({}), ("<|channel>", "<channel|>")),
  w.thought_marks(Tok({"<|channel>": 1, "<channel|>": 2}), ()), w.thought_marks(Tok({"<channel|>": 2}), ("<|channel>",)), w.thought_marks(NoVocab(), ("<|channel>",)), w.thought_marks(NoVocab(), ("<|channel>", "<channel|>"))]))`], { encoding: 'utf8', env: ENV });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), [null, null, MARKS, MARKS, MARKS, null, MARKS], 'both marks, as special tokens or in the vocabulary; one alone is none');
});

proves({ ...C, id: 'v6889.s10.z5.a_closed_thought_span_is_hidden_and_counted_and_no_other_special_token_is_spoken', sourceRef: 'scripts/locai-qwen-worker.py MlxRuntime.generate (skip_special_tokens), VisibleText thought' }, () => {
  const tokens = ['<|channel>', 'thought', '\nI should greet him warmly.', '<channel|>', 'Hello', ' there.', '<turn|>'];
  const inSpan = 'thought\nI should greet him warmly.';
  const split = tokens.join('').match(/[\s\S]{1,3}/g)!;
  const [whole, pieces, probed] = drive([{ specials: GEMMA_SPECIALS, thoughtMarks: MARKS, tokens }, { specials: GEMMA_SPECIALS, thoughtMarks: MARKS, tokens: split }, { specials: GEMMA_SPECIALS, thoughtMarks: MARKS, tokens, rawMarks: true }]);
  assert.deepEqual(whole.calls, [{ skip_special_tokens: false }], 'the raw stream keeps its special tokens on the no-tools path, so the marks reach the filter');
  assert.equal(said(whole.frames), 'Hello there.', 'her words only: no "thought", no span, no <turn|>');
  assert.deepEqual(metricsOf(whole.frames).thought, { spans: 1, hiddenChars: inSpan.length, unclosed: 0 });
  assert.equal(said(pieces.frames), 'Hello there.', 'the marks cut across pieces are still found');
  assert.deepEqual(metricsOf(pieces.frames).thought, { spans: 1, hiddenChars: inSpan.length, unclosed: 0 });
  assert.equal(said(probed.frames), 'Hello there.', 'the probe\'s measure changes nothing she says');
  assert.deepEqual(metricsOf(probed.frames).thought, { spans: 1, hiddenChars: inSpan.length, unclosed: 0, spokenChars: 0 });
  assert.deepEqual(metricsOf(probed.frames).rawMarks.seen, { '<|channel>': 1, '<channel|>': 1, '<turn|>': 1 });
});

proves({ ...C, id: 'v6889.s10.z5.a_span_never_closed_is_hidden_to_the_replys_end', sourceRef: 'scripts/locai-qwen-worker.py VisibleText (final), MlxRuntime.generate' }, () => {
  const body = 'thought\nLet me think about the calendar and the weather and what he asked before.';
  const [open, openWords] = drive([{ specials: GEMMA_SPECIALS, thoughtMarks: MARKS, rawMarks: true, tokens: ['<|channel>', body.slice(0, 20), body.slice(20)] },
    { specials: GEMMA_SPECIALS, thoughtMarks: MARKS, tokens: ['Sure. ', '<|channel>', 'thought\nnow I wonder'] }]);
  assert.equal(said(open.frames), '', 'nothing of an open span is said');
  assert.deepEqual(metricsOf(open.frames).thought, { spans: 1, hiddenChars: body.length, unclosed: 1, spokenChars: 0 });
  assert.equal(said(openWords.frames), 'Sure. ', 'words before an open span are said, the span is not');
  assert.equal(metricsOf(openWords.frames).thought.unclosed, 1);
});

proves({ ...C, id: 'v6889.s10.z5.a_thought_span_before_a_tool_call_hides_the_thought_and_the_call_is_still_parsed', sourceRef: 'scripts/locai-qwen-worker.py ToolCatcher (thought), VisibleText, MlxRuntime.generate' }, () => {
  const tokens = ['<|channel>', 'thought\nHe wants the weather; I will look it up.', '<channel|>', '<|tool_call>', 'call:look_up{q:rain}', '<tool_call|>', '<turn|>'];
  const [withTools] = drive([{ specials: GEMMA_SPECIALS, thoughtMarks: MARKS, tools: true, rawMarks: true, tokens }]);
  assert.deepEqual(withTools.calls, [{ skip_special_tokens: false }]);
  assert.equal(said(withTools.frames), '', 'nothing said');
  const calls = withTools.frames.filter(f => f.type === 'tool');
  assert.equal(calls.length, 1); assert.equal(calls[0].name, 'look_up'); assert.deepEqual(JSON.parse(calls[0].arguments), { q: 'rain' });
  const m = metricsOf(withTools.frames);
  assert.equal(m.toolCalls, 1); assert.equal(m.toolUnparsed, 0);
  assert.deepEqual(m.thought, { spans: 1, hiddenChars: 'thought\nHe wants the weather; I will look it up.'.length, unclosed: 0, spokenChars: 0 });
});

proves({ ...C, id: 'v6889.s10.z5.spoken_thought_is_measured_from_the_raw_text_not_by_the_hider', sourceRef: 'scripts/locai-qwen-worker.py thought_spoken, MlxRuntime.generate (rawMarks)' }, () => {
  const tokens = ['<|channel>', 'thought', '\nI should greet him warmly.', '<channel|>', 'Hello', ' there.', '<turn|>'];
  const [hole, holeTools] = drive([{ specials: GEMMA_SPECIALS, thoughtMarks: MARKS, rawMarks: true, hole: true, tokens },
    { specials: GEMMA_SPECIALS, thoughtMarks: MARKS, rawMarks: true, hole: true, tools: true, tokens: ['<|channel>', 'thought\nweather', '<channel|>', 'On it. ', '<|tool_call>', 'call:look_up{q:rain}', '<tool_call|>'] }]);
  assert.equal(said(hole.frames), 'thought\nI should greet him warmly.Hello there.', 'with the thought switch taken out, the hole speaks the span');
  assert.equal(metricsOf(hole.frames).thought.spokenChars, 'thought\nI should greet him warmly.'.length, 'and the probe counts exactly what leaked');
  assert.ok(metricsOf(holeTools.frames).thought.spokenChars >= 'thought\nweather'.length - 1, JSON.stringify(metricsOf(holeTools.frames).thought));
  const r = spawnSync(python, ['-c', `import importlib.util, json
spec=importlib.util.spec_from_file_location('w', ${JSON.stringify(WORKER)}); w=importlib.util.module_from_spec(spec); spec.loader.exec_module(w)
m=w.THOUGHT_MARKS
print(json.dumps([w.thought_spoken("<|channel>thought\\nHi there<channel|>Hi there", "Hi there", m), w.thought_spoken("<|channel>thought\\nabc<channel|>Hello", "", m),
  w.thought_spoken("<|channel>thought\\nabc", "thought\\nabc", m), w.thought_spoken("Hi<turn|><|channel>x<channel|> you", "Hi you", m, ("<turn|>",))]))`], { encoding: 'utf8', env: ENV });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), [0, 0, 'thought\nabc'.length, 0], 'the same words inside and after a span are not counted as spoken thought; an open span leaked is');
});

/* ───────────── 6: the worker's /generate (serve) over the stand-in ───────────── */
const SERVE = String.raw`
import importlib.util, json, os, sys
spec = importlib.util.spec_from_file_location("w", sys.argv[1]); w = importlib.util.module_from_spec(spec); spec.loader.exec_module(w)
tspec = importlib.util.spec_from_file_location("tf", sys.argv[2]); tf = importlib.util.module_from_spec(tspec); tspec.loader.exec_module(tf)
SCRIPTS = {"__thought_only__": ["<|channel>", "thought\nJust thinking it over.", "<channel|>", "\n", "<turn|>"],
           "__thought_open__": ["<|channel>", "thought\nand on and on"],
           "__hello__": ["<|channel>", "thought\nGreet him.", "<channel|>", "Hello", " there.", "<turn|>"],
           "__empty__": ["<turn|>"]}
MARKS_ON = os.environ.get("STANDIN_MARKS") == "1"
class Packet:
    def __init__(self, text, n, finish):
        self.text, self.generation_tokens, self.finish_reason = text, n, finish
        self.prompt_tokens, self.prompt_tps, self.generation_tps, self.peak_memory, self.cached_tokens = 7, 100.0, 50.0, 1.5, 0
class Mx:
    def clear_cache(self): pass
    def get_active_memory(self): return 0
class Tok:
    def get_vocab(self): return {}
class StandIn(w.MlxRuntime):
    """The production generate over a stand-in stream (the detokenizer drops the tokenizer's special tokens when asked)."""
    def __init__(self, path):
        self.profile = w._P
        self.identity = {"id": w.MODEL, "runtime": "stand-in", "runtimeVersion": "test-only", "fixture": True, "contextTokens": w.CONTEXT_TOKENS}
        self.mx, self.model, self.processor, self.apc, self.prefill_abort = Mx(), object(), object(), None, False
        self.special_tokens = tuple(sorted(("<|channel>", "<channel|>", "<turn|>", "<eos>") if MARKS_ON else ("<turn|>", "<eos>")))
        self.thought_marks = w.thought_marks(Tok(), self.special_tokens)
        self.tool_module, self.process_tool_calls = None, None
        self.features = {"prefillAbort": {"enabled": False, "reason": "stand-in"}, "prefixCache": {"enabled": False, "reason": "stand-in"}, "tools": {"enabled": False, "reason": "stand-in"}}
        def stream(model, processor, prompt=None, **k):
            toks = SCRIPTS.get(prompt) or ["Fine."]
            for i, t in enumerate(toks):
                yield Packet("" if (k.get("skip_special_tokens") and t in self.special_tokens) else t, i + 1, "stop" if i == len(toks) - 1 else None)
        self.stream = stream
    def self_check(self): pass
    def probe_features(self): pass
    def probe_audio(self): pass
    def prompt(self, messages, max_tokens, image_tokens=0, keep=(), tools=None, audio=False):
        return messages[-1]["content"], 3, {"dropped": 0, "retainedIndexes": list(range(len(messages))), "keptDropped": []}
w.serve(os.environ["LOCAI_WORKER_TOKEN"], "/nonexistent/model", 0, StandIn)
`;
const TOKEN = 'lane-w-thought-token';
const children: ChildProcess[] = [];
const delay = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
async function until<T>(fn: () => Promise<T> | T, test: (v: T) => boolean, label: string, ms = 8000): Promise<T> {
  for (const end = Date.now() + ms; ; await delay(20)) { const v = await fn(); if (test(v)) return v; if (Date.now() > end) throw new Error(`Timed out: ${label}`); }
}
async function standInWorker(marks: boolean) {
  const child = spawn(python, ['-c', SERVE, WORKER, TOOLS_FIXTURE], { env: { ...ENV, LOCAI_WORKER_TOKEN: TOKEN, PYTHONUNBUFFERED: '1', STANDIN_MARKS: marks ? '1' : '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(child);
  const line: string = await new Promise((resolve, reject) => { const rl = createInterface({ input: child.stdout! }); rl.once('line', resolve); child.once('exit', c => reject(new Error(`worker exited ${c}`))); });
  const port = JSON.parse(line).port, headers = { 'X-LocAI-Worker-Token': TOKEN, 'Content-Type': 'application/json' };
  const health = async () => (await fetch(`http://127.0.0.1:${port}/health`, { headers })).json() as Promise<any>;
  await until(health, h => h.state === 'ready', 'stand-in worker ready');
  let n = 0;
  const ask = async (content: string): Promise<Frame[]> => {
    const r = await fetch(`http://127.0.0.1:${port}/generate`, { method: 'POST', headers, body: JSON.stringify({ requestId: `t-${++n}`, messages: [{ role: 'user', content }], maxTokens: 64 }) });
    return (await r.text()).split('\n').filter(Boolean).map(l => JSON.parse(l));
  };
  return { ask, health };
}

try {
  await provesAsync({ ...C, id: 'v6889.s10.z5.a_reply_that_is_only_her_thinking_goes_the_empty_reply_way_and_says_thought_only', sourceRef: 'scripts/locai-qwen-worker.py serve() do_POST /generate (empty-response, thoughtOnly)' }, async () => {
    const g = await standInWorker(true);
    const only = await g.ask('__thought_only__');
    assert.equal(only.some(f => f.type === 'completed'), false, 'no completed frame: the empty reply\'s way');
    const err = only.find(f => f.type === 'error')!;
    assert.equal(err.code, 'empty-response'); assert.equal(err.thoughtOnly, true); assert.equal(err.metrics.thoughtOnly, true);
    assert.deepEqual(err.metrics.thought, { spans: 1, hiddenChars: 'thought\nJust thinking it over.'.length, unclosed: 0 });
    assert.equal(said(only).trim(), '', 'nothing of her thinking was said (a blank line at most)');
    const open = await g.ask('__thought_open__');
    const e2 = open.find(f => f.type === 'error')!;
    assert.equal(e2.code, 'empty-response'); assert.equal(e2.thoughtOnly, true); assert.equal(e2.metrics.thought.unclosed, 1); assert.equal(said(open), '');
    assert.equal((await g.health()).lastMetrics.thoughtOnly, true, 'the worker\'s last metrics say it too');
    const hello = await g.ask('__hello__');
    assert.equal(said(hello), 'Hello there.'); const done = hello.find(f => f.type === 'completed')!;
    assert.ok(done, 'a reply with words completes'); assert.equal('thoughtOnly' in done.metrics, false);
    assert.deepEqual(done.metrics.thought, { spans: 1, hiddenChars: 'thought\nGreet him.'.length, unclosed: 0 });
    const empty = await g.ask('__empty__');
    const e3 = empty.find(f => f.type === 'error')!;
    assert.equal(e3.code, 'empty-response'); assert.equal('thoughtOnly' in e3, false, 'an empty reply with no thinking is the plain empty reply');
  });
  await provesAsync({ ...C, id: 'v6889.s10.z5.on_a_model_without_the_marks_the_http_frames_are_as_before', sourceRef: 'scripts/locai-qwen-worker.py serve() do_POST /generate, MlxRuntime.generate' }, async () => {
    const g = await standInWorker(false);
    const empty = await g.ask('__empty__');
    const e = empty.find(f => f.type === 'error')!;
    assert.deepEqual(Object.keys(e).sort(), ['code', 'message', 'requestId', 'type'], 'the old error frame, nothing added');
    const hello = await g.ask('__hello__');
    assert.equal(hello.find(f => f.type === 'completed')!.metrics.thought, undefined, 'no thought metrics without the marks');
    assert.equal(hello.find(f => f.type === 'metrics')!.thought, undefined);
  });
} finally {
  for (const c of children) if (c.exitCode === null && c.signalCode === null) c.kill('SIGKILL');
}
finishEvidenceSuite('v6.8.8.9 s10 Lane W (Z5): her thinking is never spoken; a model without the marks is as before');
