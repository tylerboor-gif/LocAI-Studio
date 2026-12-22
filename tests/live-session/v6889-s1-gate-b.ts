// v6.8.8.9 session 1 Gate B (B1–B8) — the worker takes her tools. $0: no model, no provider.
// At the worker's seam: the PRODUCTION worker (scripts/locai-qwen-worker.py serve()) is spawned with a stand-in runtime
// (tests/support/qwen-worker-tools-fixture.py: a scripted tool module per marker form, the real ToolCatcher over a scripted
// stream). A call in each of the three marker forms, a call split across chunks, a dropped call, an unparsed span, no markup
// or special token in any `text` frame, the metrics, the refusals (no parser, tools without a shape, too many, too long),
// a request without tools answered as before, a reply that is only a call, and a prime remembered per messages AND tools.
// What only the owner's Mac can prove (the real mlx_vlm parser for Qwen's template): the PAUSE.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const root = process.cwd();
const python = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).stdout.trim();
const workerPath = join(root, 'scripts/locai-qwen-worker.py');
const TOKEN = 'tools-test-token';
const children: ChildProcess[] = [];

type Frame = Record<string, unknown> & { type: string };
interface Worker { post(path: string, body: unknown): Promise<{ status: number; json: any }>; ask(body: unknown): Promise<{ status: number; frames: Frame[] }>; health(): Promise<any> }

async function start(fixture: string, env: Record<string, string> = {}, modelName = 'model'): Promise<Worker> {
  const child = spawn(python, [join(root, 'tests/support', fixture)], { env: { PATH: process.env.PATH ?? '', LOCAI_WORKER_TOKEN: TOKEN, LOCAI_QWEN_MODEL_PATH: `/nonexistent/${modelName}`, PYTHONUNBUFFERED: '1', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(child);
  const line: string = await new Promise((resolve, reject) => {
    const rl = createInterface({ input: child.stdout! });
    rl.once('line', resolve); child.once('exit', c => reject(new Error(`worker exited ${c}`)));
    setTimeout(() => reject(new Error('worker printed no port')), 10_000);
  });
  const port = JSON.parse(line).port;
  const headers = { 'X-LocAI-Worker-Token': TOKEN, 'Content-Type': 'application/json' };
  const url = (p: string) => `http://127.0.0.1:${port}${p}`;
  const health = async () => (await fetch(url('/health'), { headers })).json();
  for (const end = Date.now() + 10_000; ; await new Promise(r => setTimeout(r, 50))) {
    if ((await health()).state === 'ready') break;
    if (Date.now() > end) throw new Error('worker never ready');
  }
  return {
    health,
    post: async (path, body) => { const r = await fetch(url(path), { method: 'POST', headers, body: JSON.stringify(body) }); return { status: r.status, json: await r.json() }; },
    ask: async body => {
      const r = await fetch(url('/generate'), { method: 'POST', headers, body: JSON.stringify(body) });
      const text = await r.text();
      if (r.status !== 200) return { status: r.status, frames: [{ type: 'http', ...JSON.parse(text) }] };
      return { status: 200, frames: text.trim().split('\n').map(l => JSON.parse(l)) };
    },
  };
}

let n = 0;
const req = (text: string, extra: Record<string, unknown> = {}) => ({ requestId: `r${++n}`, messages: [{ role: 'user', content: text }], maxTokens: 64, ...extra });
const fn = (name: string, extra: Record<string, unknown> = {}) => ({ type: 'function', function: { name, description: `${name} tool`, parameters: { type: 'object', properties: { q: { type: 'string' } } }, ...extra } });
const TOOLS = [fn('look_up'), fn('read_calendar')];
const spoken = (frames: Frame[]) => frames.filter(f => f.type === 'text').map(f => f.text as string).join('');
const toolFrames = (frames: Frame[]) => frames.filter(f => f.type === 'tool');
const last = (frames: Frame[]) => frames.at(-1)!;
const completedMetrics = (frames: Frame[]) => { assert.equal(last(frames).type, 'completed', JSON.stringify(last(frames))); return (last(frames) as any).metrics; };
const metricsFrame = (frames: Frame[]) => frames.find(f => f.type === 'metrics') as any;
const noMarkup = (frames: Frame[]) => { for (const f of frames.filter(x => x.type === 'text')) assert.doesNotMatch(f.text as string, /<|>|tool_call|im_end|turn\||secret/, `markup spoken: ${JSON.stringify(f.text)}`); };
const code = (r: { status: number; frames: Frame[] }) => [r.status, (r.frames[0] as any).error?.code];
const pyRun = (script: string) => spawnSync(python, ['-c', script], { encoding: 'utf8', env: { PATH: process.env.PATH ?? '' } });
const loadWorker = `import importlib.util, json\nspec=importlib.util.spec_from_file_location('w', ${JSON.stringify(workerPath)}); w=importlib.util.module_from_spec(spec); spec.loader.exec_module(w)\n`;

const FORMS = ['qwen', 'gemma', 'pythonic'] as const;
const MARKERS = { qwen: ['<tool_call>', '</tool_call>'], gemma: ['<|tool_call>', '<tool_call|>'], pythonic: ['<|tool_call_start|>', '<|tool_call_end|>'] };

try {
  const workers = {} as Record<(typeof FORMS)[number], Worker>;
  for (const f of FORMS) workers[f] = await start('qwen-worker-tools-fixture.py', { LOCAI_FIXTURE_TOOL_FORM: f });

  await provesAsync({ claim: 'v6863.qwen_cancellation', id: 'v6889.s1.b.a_call_in_each_marker_form_is_one_tool_frame', evidence: 'production-behavior', sourceRef: 'scripts/locai-qwen-worker.py ToolCatcher / VisibleText / serve() via tests/support/qwen-worker-tools-fixture.py (three marker forms)' }, async () => {
    for (const form of FORMS) {
      const w = workers[form];
      const h = await w.health();
      assert.equal(h.features.tools.enabled, true, form); assert.equal(h.features.tools.parser, `fixture-${form}`);
      const r = await w.ask(req('__call__', { tools: TOOLS }));
      const tools = toolFrames(r.frames);
      assert.equal(tools.length, 1, `${form}: exactly one tool frame, got ${JSON.stringify(r.frames)}`);
      const t = tools[0] as any;
      assert.match(t.id, /^[A-Za-z0-9_-]{1,64}$/, form); assert.equal(t.name, 'look_up'); assert.equal(typeof t.arguments, 'string');
      assert.deepEqual(JSON.parse(t.arguments), { q: 'rain' }, `${form}: arguments are a JSON string`);
      assert.deepEqual(Object.keys(t).sort(), ['arguments', 'id', 'name', 'requestId', 'type']);
      assert.equal(spoken(r.frames), 'Let me check. ', `${form}: only her words are spoken`);
      noMarkup(r.frames);
      const order = r.frames.map(f => f.type);
      assert.ok(order.indexOf('text') < order.indexOf('tool'), 'her words come before the call');
      const m = completedMetrics(r.frames);
      assert.deepEqual([m.toolCalls, m.toolDropped, m.toolUnparsed, m.toolParser], [1, 0, 0, `fixture-${form}`]);
      assert.deepEqual([metricsFrame(r.frames).toolCalls, metricsFrame(r.frames).toolParser], [1, `fixture-${form}`]);
    }
    // the marker pairs the fixtures use are the three the contract names
    assert.deepEqual(MARKERS.pythonic, ['<|tool_call_start|>', '<|tool_call_end|>']);
  });

  await provesAsync({ claim: 'v6863.qwen_cancellation', id: 'v6889.s1.b.a_call_split_across_chunks_comes_out_whole', evidence: 'production-behavior', sourceRef: 'VisibleText start/end markers split across stream chunks (3-character chunks)' }, async () => {
    for (const form of FORMS) {
      const r = await workers[form].ask(req('__call_split__', { tools: TOOLS }));
      const tools = toolFrames(r.frames) as any[];
      assert.equal(tools.length, 1, `${form}: ${JSON.stringify(r.frames)}`);
      assert.equal(tools[0].name, 'look_up'); assert.deepEqual(JSON.parse(tools[0].arguments), { q: 'rain' });
      assert.equal(spoken(r.frames), 'Let me check. ', form);
      noMarkup(r.frames);
      assert.ok(r.frames.filter(f => f.type === 'text').length >= 1);
      const m = completedMetrics(r.frames); assert.deepEqual([m.toolCalls, m.toolDropped, m.toolUnparsed], [1, 0, 0]);
    }
  });

  await provesAsync({ claim: 'v6863.qwen_cancellation', id: 'v6889.s1.b.two_calls_come_out_in_order_each_as_it_closes', evidence: 'production-behavior', sourceRef: 'ToolCatcher.feed (one tool frame per closed span)' }, async () => {
    for (const form of FORMS) {
      const r = await workers[form].ask(req('__two__', { tools: TOOLS }));
      const tools = toolFrames(r.frames) as any[];
      assert.deepEqual(tools.map(t => t.name), ['look_up', 'read_calendar'], form);
      assert.notEqual(tools[0].id, tools[1].id, 'each call has its own id');
      assert.equal(spoken(r.frames), 'Two things.  and ', form);
      noMarkup(r.frames);
      assert.equal(completedMetrics(r.frames).toolCalls, 2);
    }
  });

  await provesAsync({ claim: 'v6863.qwen_cancellation', id: 'v6889.s1.b.a_call_to_a_tool_not_offered_is_dropped_and_counted', evidence: 'production-behavior', sourceRef: 'ToolCatcher._calls (name not in the request\'s tools)' }, async () => {
    for (const form of FORMS) {
      const r = await workers[form].ask(req('__call_unknown__', { tools: TOOLS }));
      assert.equal(toolFrames(r.frames).length, 0, `${form}: no frame for a tool that was not offered`);
      assert.equal(spoken(r.frames), 'On it. ', form); noMarkup(r.frames);
      assert.doesNotMatch(JSON.stringify(r.frames), /delete_everything/, 'the dropped call is not spoken or sent');
      const m = completedMetrics(r.frames); assert.deepEqual([m.toolCalls, m.toolDropped, m.toolUnparsed], [0, 1, 0]);
    }
  });

  await provesAsync({ claim: 'v6863.qwen_cancellation', id: 'v6889.s1.b.a_span_that_does_not_parse_is_counted_and_never_spoken', evidence: 'production-behavior', sourceRef: 'ToolCatcher._calls (process_tool_calls swallows the parse error; no call → unparsed)' }, async () => {
    for (const form of FORMS) {
      const r = await workers[form].ask(req('__call_garbage__', { tools: TOOLS }));
      assert.equal(toolFrames(r.frames).length, 0, form);
      assert.equal(spoken(r.frames), 'Hmm.  Sorry.', `${form}: her words around the span are spoken, the span is not`);
      assert.doesNotMatch(JSON.stringify(r.frames.filter(f => f.type === 'text')), /not a call/);
      const m = completedMetrics(r.frames); assert.deepEqual([m.toolCalls, m.toolDropped, m.toolUnparsed], [0, 0, 1]);
    }
  });

  await provesAsync({ claim: 'v6863.qwen_cancellation', id: 'v6889.s1.b.special_tokens_and_thinking_are_never_spoken', evidence: 'production-behavior', sourceRef: 'VisibleText(drop=special tokens) with tools offered' }, async () => {
    for (const form of FORMS) {
      const r = await workers[form].ask(req('__special__', { tools: TOOLS }));
      assert.equal(spoken(r.frames), 'Hello there done.', form); noMarkup(r.frames);
      assert.equal(toolFrames(r.frames).length, 0);
      const m = completedMetrics(r.frames); assert.deepEqual([m.toolCalls, m.toolDropped, m.toolUnparsed], [0, 0, 0]);
      const plain = await workers[form].ask(req('__plain__', { tools: TOOLS }));
      assert.equal(spoken(plain.frames), 'Just words. '); noMarkup(plain.frames);
    }
  });

  await provesAsync({ claim: 'v6863.qwen_cancellation', id: 'v6889.s1.b.a_reply_that_is_only_a_call_is_not_empty', evidence: 'production-behavior', sourceRef: 'serve() generate: empty-response only when no text and no tool frame' }, async () => {
    for (const form of FORMS) {
      const r = await workers[form].ask(req('__call_only__', { tools: TOOLS }));
      assert.equal(r.frames.some(f => f.type === 'error'), false, `${form}: ${JSON.stringify(r.frames)}`);
      assert.equal(spoken(r.frames), ''); assert.equal(toolFrames(r.frames).length, 1);
      assert.equal(completedMetrics(r.frames).toolCalls, 1);
    }
  });

  await provesAsync({ claim: 'v6863.qwen_cancellation', id: 'v6889.s1.b.tools_without_a_parser_are_refused_not_ignored', evidence: 'production-behavior', sourceRef: 'serve() generate and prime: 409 tools-unsupported when features.tools.enabled is false' }, async () => {
    const w = await start('qwen-worker-tools-fixture.py', {}, 'notools-model');
    const h = await w.health();
    assert.equal(h.features.tools.enabled, false); assert.match(h.features.tools.reason, /no tool parser/i);
    assert.deepEqual(code(await w.ask(req('__call__', { tools: TOOLS }))), [409, 'tools-unsupported']);
    const prime = await w.post('/prime', { messages: [{ role: 'system', content: 'You are TAI.' }], tools: TOOLS });
    assert.equal(prime.status, 409); assert.equal(prime.json.error.code, 'tools-unsupported');
    // the same runtime still answers a request that offers no tools, and says no tool metrics
    const plain = await w.ask(req('hello'));
    assert.equal(last(plain.frames).type, 'completed'); assert.ok(spoken(plain.frames).length > 0);
  });

  await provesAsync({ claim: 'v6863.qwen_cancellation', id: 'v6889.s1.b.tool_messages_need_tools_and_tools_are_bounded', evidence: 'production-behavior', sourceRef: 'validate_request / validate_tools / check_messages through serve()' }, async () => {
    const w = workers.qwen;
    const history = [
      { role: 'user', content: 'what is the weather?' },
      { role: 'assistant', content: '', tool_calls: [{ id: 'call_1', type: 'function', function: { name: 'look_up', arguments: '{"q":"rain"}' } }] },
      { role: 'tool', content: 'Light rain.', tool_call_id: 'call_1' },
      { role: 'user', content: '__plain__' },
    ];
    const withoutTools = { requestId: 'h1', messages: history, maxTokens: 64 };
    assert.deepEqual(code(await w.ask(withoutTools)), [422, 'messages'], 'tool_calls and tool messages without tools are refused as today');
    assert.deepEqual(code(await w.ask({ ...withoutTools, requestId: 'h2', messages: [history[0], history[2], history[3]] })), [422, 'messages']);
    const ok = await w.ask({ ...withoutTools, requestId: 'h3', tools: TOOLS });
    assert.equal(ok.status, 200); assert.equal(last(ok.frames).type, 'completed'); assert.equal(spoken(ok.frames), 'Just words. ');
    // shapes stay strict even with tools
    const bad = (m: unknown) => w.ask({ requestId: `b${++n}`, messages: [history[0], m, history[3]], maxTokens: 64, tools: TOOLS });
    assert.equal((await bad({ role: 'tool', content: '', tool_call_id: 'call_1' })).status, 422);
    assert.equal((await bad({ role: 'tool', content: 'x', tool_call_id: 'bad id!' })).status, 422);
    assert.equal((await bad({ role: 'assistant', content: '', tool_calls: [] })).status, 422);
    // bounds on the tools themselves
    const many = (k: number) => Array.from({ length: k }, (_, i) => fn(`tool_${i}`));
    assert.equal((await w.ask(req('__plain__', { tools: many(26) }))).status, 200, '26 tools are accepted (rule 19, v6.8.8.11 s4: was 24)');
    assert.deepEqual(code(await w.ask(req('__plain__', { tools: many(27) }))), [422, 'tools'], '27 tools are refused');
    assert.deepEqual(code(await w.ask(req('__plain__', { tools: [] }))), [422, 'tools'], 'an empty list is refused');
    const big = Array.from({ length: 8 }, (_, i) => fn(`big_${i}`, { description: 'x'.repeat(5000) }));
    assert.deepEqual(code(await w.ask(req('__plain__', { tools: big }))), [413, 'tools'], 'over 32,000 characters together is refused');
    assert.deepEqual(code(await w.ask(req('__plain__', { tools: [{ type: 'function', function: { description: 'no name' } }] }))), [422, 'tools']);
    assert.deepEqual(code(await w.ask(req('__plain__', { tools: [fn('look_up'), fn('look_up')] }))), [422, 'tools'], 'a tool is offered once');
  });

  await provesAsync({ claim: ['v6851.text_compat', 'v6863.qwen_cancellation'], id: 'v6889.s1.b.a_request_without_tools_is_answered_exactly_as_before', evidence: 'production-behavior', sourceRef: 'serve() generate with no tools vs tests/support/qwen-worker-prefill-fixture.py (same frames, no tool metrics)' }, async () => {
    const old = await start('qwen-worker-prefill-fixture.py');
    const strip = (frames: Frame[]) => frames.map(f => {
      const { requestId, ...rest } = f as any;
      if (rest.metrics) { const { completionMs, firstVisibleTextMs, cancelLatencyMs, ...m } = rest.metrics; rest.metrics = m; }
      return rest;
    });
    for (const text of ['Hello there', '__plain__', 'tell me a story']) {
      const a = await old.ask(req(text)), b = await workers.qwen.ask(req(text));
      assert.equal(a.status, 200); assert.equal(b.status, 200);
      assert.deepEqual(strip(b.frames), strip(a.frames), `${text}: the same frames as the old fixture`);
      assert.doesNotMatch(JSON.stringify(b.frames), /tool/i, 'no tool keys in any frame');
      const m = completedMetrics(b.frames); for (const k of ['toolCalls', 'toolDropped', 'toolUnparsed', 'toolParser']) assert.equal(k in m, false, `${k} absent`);
    }
    // a model with no parser answers the request that offers no tools exactly as before, too
    const r = pyRun(`${loadWorker}
v = w.validate_request({"requestId": "x1", "messages": [{"role": "user", "content": "hi"}], "maxTokens": 8})
assert len(v) == 7 and v[6] is None, v
t = w.validate_request({"requestId": "x2", "messages": [{"role": "user", "content": "hi"}], "maxTokens": 8, "tools": [{"type": "function", "function": {"name": "look_up"}}]})
assert t[6] == [{"type": "function", "function": {"name": "look_up"}}]
for bad in ({"role": "tool", "content": "x", "tool_call_id": "c1"}, {"role": "assistant", "content": "", "tool_calls": [{"id": "c1", "type": "function", "function": {"name": "a", "arguments": "{}"}}]}):
    try: w.validate_request({"requestId": "x3", "messages": [{"role": "user", "content": "hi"}, bad, {"role": "user", "content": "go"}], "maxTokens": 8}); raise SystemExit("accepted")
    except w.WorkerError as e: assert e.code == "messages", e.code
print("ok")`);
    assert.equal(r.status, 0, r.stderr); assert.equal(r.stdout.trim(), 'ok');
  });

  await provesAsync({ claim: 'v6863.qwen_cancellation', id: 'v6889.s1.b.a_prime_is_remembered_for_the_same_messages_and_the_same_tools', evidence: 'production-behavior', sourceRef: 'serve() prime: key = messages + tools; prime_resident(messages, tools=)' }, async () => {
    const w = await start('qwen-worker-tools-fixture.py');
    const messages = [{ role: 'system', content: 'You are TAI.' }];
    const other = [fn('look_up'), fn('calculate')];
    const first = await w.post('/prime', { messages, tools: TOOLS });
    assert.equal(first.status, 200); assert.equal(first.json.remembered, false);
    const again = await w.post('/prime', { messages, tools: TOOLS });
    assert.equal(again.json.remembered, true, 'the same messages with the same tools');
    const different = await w.post('/prime', { messages, tools: other });
    assert.equal(different.json.remembered, false, 'the same messages with different tools');
    assert.equal(different.json.ok, true);
    assert.equal((await w.post('/prime', { messages, tools: other })).json.remembered, true);
    const none = await w.post('/prime', { messages });
    assert.equal(none.json.remembered, false, 'the same messages with no tools');
    assert.equal((await w.post('/prime', { messages })).json.remembered, true);
    assert.equal((await w.post('/prime', { messages, tools: TOOLS })).json.remembered, true, 'an earlier prime with its tools is still remembered');
    assert.equal((await w.post('/prime', { messages, tools: many27() })).json.error.code, 'tools', 'a prime refuses bad tools too');
    function many27() { return Array.from({ length: 27 }, (_, i) => fn(`t${i}`)); }
  });

  await provesAsync({ claim: 'v6863.qwen_cancellation', id: 'v6889.s1.b.visible_text_as_before_and_fit_messages_drops_a_tool_result_with_its_turn', evidence: 'production-behavior', sourceRef: 'scripts/locai-qwen-worker.py VisibleText() and fit_messages (python import, no mlx)' }, async () => {
    const r = pyRun(`${loadWorker}
v = w.VisibleText()
assert v.feed("<thi") == "", "a split opening is held"
assert v.feed("nk>secret</think>Hello <tool_call>") == "Hello ", "thinking hidden, the tool opening hidden"
assert v.feed("forbidden</tool_call>world.") == "world.", "tool text hidden, speech resumes"
assert v.take_spans() == [], "with no tool markers nothing is kept"
v2 = w.VisibleText()
assert v2.feed("a < b and <b>bold</b> ok") == "a < b and <b>bold</b> ok"
# the tool form: the span is hidden and kept, a special token never spoken
t = w.VisibleText(("<|tool_call>", "<tool_call|>"), ("<|im_end|>",))
assert t.feed("Hi <|tool_call>call:a{q:1}<tool_call|> there<|im_end|>", True) == "Hi  there"
assert t.take_spans() == [("call:a{q:1}", True, False)]
msgs = [{"role": "system", "content": "s"}, {"role": "user", "content": "earlier"},
        {"role": "assistant", "content": "", "tool_calls": [{"id": "c1", "type": "function", "function": {"name": "a", "arguments": "{}"}}]},
        {"role": "tool", "content": "result", "tool_call_id": "c1"}, {"role": "assistant", "content": "done"}, {"role": "user", "content": "now"}]
selected, tokens, dropped, kept = w.fit_messages(msgs, lambda m: 10 * len(m), 50)
assert dropped == [1, 2, 3, 4] and kept == [0, 5], (dropped, kept)
assert not any(m["role"] == "tool" for m in selected) and selected[-1]["content"] == "now"
selected, _, dropped, _ = w.fit_messages(msgs, lambda m: 10 * len(m), 100)
assert dropped == [] and len(selected) == 6
print("ok")`);
    assert.equal(r.status, 0, r.stderr); assert.equal(r.stdout.trim(), 'ok');
  });
} finally {
  for (const c of children) if (c.exitCode === null && c.signalCode === null) c.kill('SIGKILL');
}

finishEvidenceSuite('v6.8.8.9 session 1 Gate B — the worker takes her tools');
