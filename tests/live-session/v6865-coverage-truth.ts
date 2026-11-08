// v6.8.6.5 Gate 4a — coverage tells the truth (Astra R64-01, R64-02, R64-06; TAI06/07/09 residuals). Fake Apple and Qwen,
// a fake worker transport and the worker's own packing function. $0, no model, no network.
//   R64-01 the hybrid summary claims only turns whose whole text it received; a later summary carries the previous one
//   R64-02 Apple's catch-up marks seen only what it supplied; omitted turns are offered again
//   R64-06 the worker's token trim keeps the summary until nothing else is left, and the receipt records what it kept
// R64-03 (native compaction merges the previous summary) is Swift: compiled and checked on the Mac (knowing-a native build).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { createHybridBrain, ASSIST_COMPACTION } from '../../src/utils/tai/brains/hybridBrain';
import { appleCatchUpDetail, markAppleSupplied, APPLE_SUMMARY_MAX_CHARS, type AppleSeen } from '../../src/utils/tai/brains/appleBrain';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6865.coverage_truth' };
const user = (id: string, text: string) => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: 0, updatedAt: 0, revisions: 0 }) as unknown as TaiTurnV1;
const reply = (id: string, text: string) => ({ id, role: 'assistant', responseId: id, source: 'qwen-local', generatedText: text, delivery: 'heard' }) as unknown as TaiTurnV1;
const pause = (ms = 10) => new Promise(r => setTimeout(r, ms));

function hybridWithSpies() {
  const transcripts: string[] = [], seen: TaiTurnV1[][] = [];
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], respond: async () => 'apple',
    summarize: async (t: string) => { transcripts.push(t); return { summary: `SUMMARY#${transcripts.length}`, ms: 5 }; } };
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: { history?: TaiTurnV1[] }) => { seen.push(c.history ?? []); return 'qwen'; } };
  const brain = createHybridBrain({ qwen: qwen as never, apple: apple as never, route: async () => ({ decisionId: 'd', answer: 'qwen', tier: 'rules', reason: 'test' }) });
  return { brain, transcripts, seen };
}

await provesAsync({ ...C, id: 'v6865.g4a.r64_01_summary_never_claims_text_it_did_not_receive', evidence: 'production-behavior', sourceRef: 'hybridBrain.summarizeInBackground packs whole turns under APPLE_SUMMARY_MAX_CHARS' }, async () => {
  // An older turn longer than the summarizer's input bound, then a decision sentinel, then recent turns.
  const { brain, transcripts, seen } = hybridWithSpies();
  await brain.prepare(new AbortController().signal);
  const history = [user('u0', `Huge paste ${'x'.repeat(APPLE_SUMMARY_MAX_CHARS + 500)}`), reply('a0', 'ok'), user('u1', 'DECISION-SENTINEL: we ship on Friday.'), reply('a1', 'noted'),
    ...Array.from({ length: ASSIST_COMPACTION.keepRecent + 2 }, (_, i) => i % 2 ? reply(`ra${i}`, `recent answer ${i}`) : user(`ru${i}`, `recent question ${i}`))];
  await brain.respond('next', { history } as never); await pause();
  assert.equal(transcripts.length, 0, 'a first turn that cannot be sent whole is never summarized (and never claimed)');
  await brain.respond('again', { history } as never); await pause();
  assert.ok(seen.every(h => h.some(t => t.id === 'u1')), 'the sentinel turn stays in Qwen\'s history');

  // Whole turns fit: only those are claimed; the rest stay verbatim; the next summary continues from the previous one.
  const s = hybridWithSpies();
  await s.brain.prepare(new AbortController().signal);
  const older = Array.from({ length: 12 }, (_, i) => i % 2 ? reply(`oa${i}`, `answer ${i} ${'a'.repeat(4000)}`) : user(`ou${i}`, `question ${i} ${'q'.repeat(4000)}`));
  older[9] = reply('oa9', 'LATE-SENTINEL answer');
  const recent = Array.from({ length: ASSIST_COMPACTION.keepRecent }, (_, i) => i % 2 ? reply(`r2a${i}`, 'r') : user(`r2u${i}`, 'q'));
  await s.brain.respond('one', { history: [...older, ...recent] } as never); await pause();
  assert.equal(s.transcripts.length, 1);
  assert.ok(s.transcripts[0].length <= APPLE_SUMMARY_MAX_CHARS, 'the summarizer is given no more than its bound');
  assert.doesNotMatch(s.transcripts[0], /LATE-SENTINEL/, 'it did not receive the later turns…');
  await s.brain.respond('two', { history: [...older, ...recent] } as never); await pause();
  const used = s.seen.at(-1)!;
  if (used[0]?.id === 'assist-summary') assert.ok(used.some(t => t.id === 'oa9'), '…so they are kept verbatim, not claimed by the summary');
  else assert.ok(used.some(t => t.id === 'oa9'), 'full history fallback keeps them too');
  assert.ok(s.transcripts.length >= 2, 'the uncovered turns are summarized next');
  assert.match(s.transcripts[1], /^Earlier summary \(TAI's notes on the start of this conversation; not the owner's words\): SUMMARY#1/, 'repeated compaction merges the previous summary');
});

proves({ ...C, id: 'v6865.g4a.r64_02_catch_up_marks_only_what_it_supplied', evidence: 'production-behavior', sourceRef: 'appleBrain.appleCatchUpDetail + markAppleSupplied' }, () => {
  const seen: AppleSeen = { ids: new Set(), ownReplyAfter: null };
  const history = Array.from({ length: 12 }, (_, i) => i % 2 ? reply(`a${i}`, `answer ${i}`) : user(`u${i}`, `question ${i}`));
  history[0] = user('u0', `long ${'w'.repeat(900)}`);
  const first = appleCatchUpDetail(history, seen, 'now');
  assert.equal(first.supplied.length + first.partial.length, 8, 'the newest eight are in the block');
  assert.deepEqual(first.omitted, ['u0', 'a1', 'u2', 'a3']);
  markAppleSupplied(seen, first, 'now');
  for (const id of first.omitted) assert.equal(seen.ids.has(id), false, `${id} was not supplied, so not seen`);
  const second = appleCatchUpDetail([...history, user('now', 'q'), reply('na', 'a')], seen, 'next');
  assert.ok(second.supplied.includes('a1') && second.partial.includes('u0'), 'omitted turns are offered again');
  assert.ok(second.text.includes('long www'), 'a cut line is in the block…');
  markAppleSupplied(seen, second, 'next');
  assert.equal(seen.ids.has('u0'), false, '…but never marked seen, because it was not supplied whole');
});

proves({ ...C, id: 'v6865.g4a.r64_06_worker_trim_keeps_summary_until_last', evidence: 'production-behavior', sourceRef: 'scripts/locai-qwen-worker.py fit_messages (imported; no MLX)' }, () => {
  const py = `
import importlib.util, json, sys
spec = importlib.util.spec_from_file_location("w", "scripts/locai-qwen-worker.py"); w = importlib.util.module_from_spec(spec); spec.loader.exec_module(w)
m = [{"role":"system","content":"S"*10},{"role":"user","content":"SUMMARY"*5},{"role":"user","content":"u1"*20},{"role":"assistant","content":"a1"*20},{"role":"user","content":"u2"*20},{"role":"assistant","content":"a2"*20},{"role":"user","content":"now"}]
count = lambda sel: sum(len(x["content"]) for x in sel)
out = {}
for name, budget in [("roomy", 1000), ("tight", 170), ("tighter", 20)]:
    sel, n, dropped, kept = w.fit_messages(m, count, budget, (1,))
    out[name] = {"kept": kept, "dropped": dropped}
try:
    w.fit_messages(m, count, 5, (1,)); out["mandatory"] = "fit"
except w.WorkerError as e:
    out["mandatory"] = e.code
print(json.dumps(out))`;
  const r = spawnSync('python3', ['-I', '-c', py], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`NOT RUN: python3 failed: ${r.stderr.slice(0, 300)}`);
  const out = JSON.parse(r.stdout);
  assert.deepEqual(out.roomy, { kept: [0, 1, 2, 3, 4, 5, 6], dropped: [] });
  assert.deepEqual(out.tight.kept, [0, 1, 4, 5, 6], 'the oldest whole turn group goes; the summary stays');
  assert.deepEqual(out.tighter.kept, [0, 6], 'the summary goes last, only when nothing else is left');
  assert.ok(out.tighter.dropped.includes(1));
  assert.equal(out.mandatory, 'context-limit', 'mandatory content is refused, never sliced');
});

await provesAsync({ ...C, id: 'v6865.g4a.r64_06_receipt_records_what_the_worker_kept', evidence: 'production-behavior', sourceRef: 'qwenResponder keep:[1] → worker context.retainedIndexes → receipt.workerHistory' }, async () => {
  const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', configSha256: 'b'.repeat(64), fixture: false, contextTokens: 16384 };
  let body: { keep?: number[]; messages: unknown[] } | null = null;
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    const path = String(url).replace('/launcher/tai/local/', '');
    if (path === 'status') return Response.json({ state: 'ready', health: { identity }, configured: { pythonExists: true, modelExists: true } });
    if (path === 'generate') {
      body = JSON.parse(String(init!.body)); const id = (body as unknown as { requestId: string }).requestId;
      // The worker kept the system, the summary, the last history pair and the current turn.
      const n = body!.messages.length;
      return new Response([{ type: 'started', requestId: id, identity }, { type: 'context', requestId: id, promptTokens: 900, droppedMessages: n - 5, retainedIndexes: [0, 1, n - 3, n - 2, n - 1], keptDropped: [] }, { type: 'text', requestId: id, text: 'ok' }, { type: 'completed', requestId: id, metrics: { promptTokens: 900 } }].map(l => JSON.stringify(l)).join('\n') + '\n');
    }
    return Response.json({ ok: true }, { status: 202 });
  }) as typeof fetch;
  const q = createQwenResponder({ fetchImpl, systemPrompt: 'You are TAI.' });
  await q.prepare!(new AbortController().signal);
  const receipts: Array<Record<string, unknown>> = [];
  const summary = { ...user('assist-summary', 'Earlier summary'), source: 'typed' } as TaiTurnV1;
  await q.respond('now', { history: [summary, user('u1', 'one'), reply('a1', 'uno'), user('u2', 'two'), reply('a2', 'dos')], onReceipt: (r: Record<string, unknown>) => receipts.push(r) } as never);
  assert.deepEqual(body!.keep, [1], 'the summary is pinned for the worker');
  const wh = receipts.at(-1)!.workerHistory as { turnIds: string[]; summaryRetained: boolean };
  assert.deepEqual(wh.turnIds, ['assist-summary', 'u2', 'a2'], 'the record names what the model received, not what the browser sent');
  assert.equal(wh.summaryRetained, true);
});

finishEvidenceSuite('v6.8.6.5 Gate 4a — coverage truth (R64-01, R64-02, R64-06)');
