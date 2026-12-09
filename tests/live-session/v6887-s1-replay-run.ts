// v6.8.8.7 session 1, Gate R: the conversation replay's run. runSpeedScript part 'replay' ends one conversation before each
// new one (and no more), types the 30 sentences in order, lets her speak each answer whole (never endReply), opens and closes
// the scripted window, and stops on Stop; runConversationReplay writes its rows, cancels the errands it started once each,
// ignores older records and judges all 30. A recording host and fake deps: $0, no model, no network, fixed clock.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { registerSpeedScriptHost, runSpeedScript, speedScriptPart, REPLAY_SCRIPT, type SpeedScriptHost } from '../../src/utils/tai/telemetry/speedScript';
import { setMemoryTransportForTests } from '../../src/utils/tai/memory/client';
import { runConversationReplay, replayErrands, type ReplayDeps } from '../../src/utils/tai/telemetry/replay';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const sentences = REPLAY_SCRIPT.map(t => t.text);
const conversations = new Set(REPLAY_SCRIPT.map(t => t.conversation));
const FAST = { settleMs: 0, restartSettleMs: 0, quietMs: 0, warmReading: () => false };

const makeHost = (log: string[], o: { live?: boolean | 'absent'; onSay?: (n: number) => void } = {}): SpeedScriptHost => {
  let active = false, said = 0;
  const host: SpeedScriptHost = {
    say: async text => {
      log.push(`say:${sentences.indexOf(text)}`); active = true; o.onSay?.(++said);
      return { accepted: true, done: new Promise<void>(r => setTimeout(() => { active = false; r(); }, 1)) };
    },
    replyActive: () => active,
    answerState: () => ({ firstSound: true, textDone: true }),
    endReply: async () => { log.push('endReply'); },
    endConversation: async () => { log.push('end'); },
  };
  if (o.live !== 'absent') host.conversationLive = () => o.live ?? true;
  return host;
};
const run = (extra: Parameters<typeof runSpeedScript>[0] = {}) => runSpeedScript({ part: 'replay', ...FAST, scripted: { open: async () => 'w1', close: async () => undefined }, ...extra });

await provesAsync({ ...C, id: 'v6887.s1.replay.one_end_before_each_conversation', sourceRef: 'speedScript.runSpeedScript (part replay)' }, async () => {
  assert.equal(speedScriptPart('replay'), REPLAY_SCRIPT, 'the replay part is the replay script');
  assert.equal(REPLAY_SCRIPT.length, 30, 'the replay has 30 sentences (v6.8.8.8 D3 added o1, o2)');
  assert.equal(conversations.size, 15, 'the replay has 15 conversations');
  try {
    for (const live of [true, false, 'absent'] as const) {
      const log: string[] = [];
      registerSpeedScriptHost(makeHost(log, { live }));
      const end = await run();
      assert.deepEqual([end.state, end.done, end.total], ['finished', REPLAY_SCRIPT.length, REPLAY_SCRIPT.length], `the part finishes (live=${live})`);
      // Expected log: [end at start if open or unknown], then per sentence, an end only where the conversation changes, and one at the very end.
      const want: string[] = live === false ? [] : ['end'];
      REPLAY_SCRIPT.forEach((t, i) => { if (i > 0 && REPLAY_SCRIPT[i - 1]!.conversation !== t.conversation) want.push('end'); want.push(`say:${i}`); });
      want.push('end');
      assert.deepEqual(log, want, `exactly one end before each new conversation, none inside one, the last one ended after (live=${live})`);
      assert.equal(log.filter(x => x === 'end').length, (conversations.size - 1) + (live === false ? 0 : 1) + 1, `ends counted (live=${live})`);
      assert.equal(log.filter(x => x.startsWith('say:')).map(x => Number(x.slice(4))).join(','), [...sentences.keys()].join(','), 'every sentence typed in script order');
      assert.ok(!log.includes('endReply'), 'she speaks the whole answer: the reply is never ended by the check');
    }
  } finally { registerSpeedScriptHost(null); }
});

await provesAsync({ ...C, id: 'v6887.s1.replay.scripted_window_and_stop', sourceRef: 'speedScript.runSpeedScript (scripted window, signal)' }, async () => {
  try {
    const opened: string[] = [], closed: string[] = [];
    const scripted = { open: async () => 'w9', close: async (id: string) => { closed.push(id); } };
    scripted.open = async () => { opened.push('replay'); return 'w9'; };
    registerSpeedScriptHost(makeHost([]));
    await run({ scripted });
    assert.deepEqual([opened.length, closed], [1, ['w9']], 'the window opens once and closes once with its own id');
    // Without an injected window the launcher is asked to open one 'by' replay, and to close that same window.
    const posts: Array<Record<string, unknown>> = [];
    setMemoryTransportForTests((async (url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? '{}')); if (String(url).endsWith('/scripted')) posts.push(body);
      return { ok: true, status: 200, json: async () => ({ window: { id: 'wd', by: body.by ?? 'replay', startedAt: 1, endedAt: null } }) } as Response;
    }) as typeof fetch);
    try {
      registerSpeedScriptHost(makeHost([]));
      await runSpeedScript({ part: 'replay', ...FAST });
    } finally { setMemoryTransportForTests(null); }
    assert.deepEqual(posts.map(p => [p.action, p.by ?? p.id]), [['open', 'replay'], ['close', 'wd']], 'the replay opens its memory window by replay and closes that window');
    const log: string[] = [], ac = new AbortController();
    registerSpeedScriptHost(makeHost(log, { onSay: n => { if (n === 3) ac.abort(); } }));
    closed.length = 0;
    const stopped = await run({ signal: ac.signal, scripted });
    assert.equal(stopped.state, 'stopped', 'Stop ends the replay as stopped');
    assert.equal(log.filter(x => x.startsWith('say:')).length, 3, 'nothing more is typed after Stop');
    assert.deepEqual(closed, ['w9'], 'the window is closed when Stop ends the part');
  } finally { registerSpeedScriptHost(null); }
});

// ── runConversationReplay ─────────────────────────────────────────────────────────────────────────────────────────
const SINCE = 1_000_000, END = 1_900_000;
const rec = (prompt: string, at: number, o: { response?: string; errandId?: string; sounded?: boolean } = {}) => ({
  at, text: { prompt, response: o.response ?? 'Okay.' }, stages: o.sounded === false ? {} : { firstAudioOut: at + 100 },
  route: o.errandId ? { errand: { id: o.errandId } } : {},
} as never);
const T = (id: string) => REPLAY_SCRIPT.find(t => t.id === id)!.text;

await provesAsync({ ...C, id: 'v6887.s1.replay.rows_errands_and_judging', sourceRef: 'telemetry/replay.runConversationReplay' }, async () => {
  const rows: Array<Record<string, any>> = [], closed: string[] = [], calls: string[] = [];
  const clock = [SINCE, END]; let tick = 0;
  const deps: ReplayDeps = {
    now: () => clock[Math.min(tick++, 1)]!,
    putRow: async row => { rows.push(row as never); calls.push('row'); },
    run: (async () => { calls.push('run'); return { state: 'finished', done: 30, total: 30 }; }) as never,
    flush: async () => { calls.push('flush'); },
    turns: async () => { calls.push('turns'); return { turns: [
      rec(T('b1'), SINCE + 10, { response: 'It is Mount Elbrus, in Russia.' }),
      rec(T('k1'), SINCE + 20, { errandId: 'err-1' }),
      rec(T('k1'), SINCE + 30, { errandId: 'err-1' }),          // same id twice: cancelled once
      rec(T('k1'), SINCE - 5, { errandId: 'err-old' }),         // before the start: ignored
      rec('What is for dinner at my house?', SINCE + 40, { errandId: 'err-other' }),  // not a replay sentence: not ours to cancel
    ] as never[] }; },
    closeErrand: async id => { closed.push(id); }, memories: async () => [], removeMemory: async () => true,
    ownerName: 'Madeup Person',
  };
  const res = await runConversationReplay({ deps });
  assert.deepEqual(calls.slice(0, 2), ['row', 'run'], 'the running row is written before the run starts');
  assert.equal(rows.length, 2, 'two rows: running, then the final');
  assert.equal(rows[0]!.state, 'running', 'the first row says running');
  assert.equal(rows[0]!.metrics.endedAt, undefined, 'a running row has no end');
  assert.equal(rows[0]!.metrics.startedAt, SINCE, 'the row carries the start');
  assert.equal(rows[1]!.state, 'finished', 'the last row carries the run\'s own state');
  assert.equal(rows[1]!.metrics.endedAt, END, 'the last row carries when it ended');
  assert.equal(rows[1]!.id, rows[0]!.id, 'both rows are the same run (one row, updated)');
  assert.deepEqual(closed, ['err-1'], 'the replay\'s errand is cancelled once even with two records, and others are left alone');
  assert.equal(res.errandsCancelled, 1, 'the result counts what was cancelled');
  assert.equal(res.records.length, 4, 'records before the start are dropped (the unrelated one is still a record)');
  assert.ok(res.records.every(r => r.at >= SINCE), 'no record before the start is kept');
  assert.equal(res.judged.length, REPLAY_SCRIPT.length, 'every sentence is judged');
  const b1 = res.judged.find(j => j.id === 'b1')!;
  assert.equal(b1.right, true, 'the tallest-mountain answer that says Elbrus and sounded once is right');
  assert.equal(res.judged.find(j => j.id === 'a1')!.found, 0, 'a sentence with no record is not found');
  assert.equal(res.judged.find(j => j.id === 'a1')!.right, false, 'not found is a miss');
  assert.deepEqual(replayErrands(res.records, SINCE), ['err-1'], 'replayErrands lists only the replay\'s own errands, once');
});

await provesAsync({ ...C, id: 'v6887.s1.replay.failures_never_throw', sourceRef: 'telemetry/replay.runConversationReplay' }, async () => {
  const rows: Array<Record<string, any>> = [];
  const res = await runConversationReplay({ deps: { now: () => SINCE, putRow: async r => { rows.push(r as never); }, run: (async () => ({ state: 'stopped', done: 5, total: 30 })) as never,
    flush: async () => { throw new Error('flush down'); }, turns: async () => { throw new Error('store down'); }, closeErrand: async () => undefined, memories: async () => [], removeMemory: async () => true, ownerName: 'Madeup Person' } });
  assert.equal(res.progress.state, 'stopped', 'a stopped run stays stopped');
  assert.equal(rows.at(-1)!.state, 'stopped', 'the final row says stopped');
  assert.equal(res.judged.length, REPLAY_SCRIPT.length, 'with no records every sentence is still judged (as not found)');
  assert.ok(res.judged.every(j => !j.right), 'nothing found means nothing right');
});

finishEvidenceSuite('v6887-s1-replay-run');
