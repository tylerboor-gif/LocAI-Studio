import '../support/setup';
import { strict as assert } from 'node:assert';
import { makeRunRoundtableSpeaker, makeGeminiProjectSender } from '../../src/utils/senders';
import { viewFor, viewIdsFor, SPEAKER_META } from '../../src/utils/roundtable';
import { clearEnvelopeMemory, envelopeCount, peekRecord } from '../../src/utils/geminiEnvelopeStore';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';
import { ensureJobsLoaded, setJobs, getJobs, newJob, runHubWorkerTurn, type HubTask } from '../../src/utils/hub';
import { role, connections } from '../support/fixtures';

const M = 'gemini-3.8-flash';
type Sent = { url: string; body: any };
const sse = (evs: Array<Record<string, unknown>>) => evs.map(e => `event: ${e.event_type}\ndata: ${JSON.stringify(e)}\n\n`).join('') + 'event: done\ndata: [DONE]\n\n';
const turnStream = (text: string, sig: string) => sse([
  { event_type: 'interaction.created', interaction: { id: 'v1_x', status: 'in_progress', model: M } },
  { event_type: 'step.start', index: 0, step: { type: 'thought' } },
  { event_type: 'step.delta', index: 0, delta: { type: 'thought_signature', signature: sig } },
  { event_type: 'step.stop', index: 0 },
  { event_type: 'step.start', index: 1, step: { type: 'model_output' } },
  { event_type: 'step.delta', index: 1, delta: { type: 'text', text } },
  { event_type: 'step.stop', index: 1 },
  { event_type: 'interaction.completed', interaction: { id: 'v1_x', status: 'completed', usage: { total_input_tokens: 5, total_output_tokens: 2 } } },
]);
function script(replies: string[]) {
  const sent: Sent[] = []; const old = globalThis.fetch; let i = 0;
  globalThis.fetch = (async (url: string, init: RequestInit) => { sent.push({ url: String(url), body: JSON.parse(String(init.body)) }); return new Response(replies[Math.min(i++, replies.length - 1)], { status: 200 }); }) as typeof fetch;
  return { sent, restore: () => { globalThis.fetch = old; } };
}
const types = (s: Sent) => (s.body.input as Array<Record<string, any>>).map(x => x.type);

const [SEAT, OTHER] = (() => { const k = Object.keys(SPEAKER_META); return [k.includes('gemini') ? 'gemini' : k[0], k.find(x => x !== (k.includes('gemini') ? 'gemini' : k[0]))!]; })();

proves({ claim: 'gemini.interactions.local_continuation_envelope', id: 'v67.identity.viewIdsFor_aligned_with_viewFor', evidence: 'production-behavior', sourceRef: 'utils/roundtable.viewIdsFor / viewFor' }, () => {
  const transcript = [
    { role: 'user', content: 'human asks', ts: 1 },
    { role: 'assistant', content: 'seat answer', ts: 2, speaker: SEAT, turnId: 'rt-2-seat' },
    { role: 'assistant', content: '   ', ts: 3, speaker: SEAT, turnId: 'rt-3-blank' },          // blank: filtered from BOTH
    { role: 'assistant', content: 'other seat', ts: 4, speaker: OTHER, turnId: 'rt-4-other' },
    { role: 'user', content: 'human again', ts: 5 },
  ] as never[];
  const msgs = viewFor(SEAT as never, transcript); const ids = viewIdsFor(SEAT as never, transcript);
  assert.equal(ids.length, msgs.length, 'aligned 1:1 — same slice, same filter');
  assert.deepEqual(msgs.map(m => m.role), ['user', 'assistant', 'user', 'user']);
  assert.deepEqual(ids, [undefined, 'rt-2-seat', undefined, undefined], 'only the seat’s OWN answers carry an id; another seat’s reply is just a user line');
  assert.deepEqual(msgs.every(m => Object.keys(m).sort().join() === 'content,role'), true, 'viewFor’s shape is unchanged');
});

await provesAsync({ claim: ['gemini.interactions.local_continuation_envelope', 'gemini.surface.roundtable'], id: 'v67.identity.roundtable_seat_continues_by_turn_id', evidence: ['wire-request', 'production-callsite'], sourceRef: 'senders.makeRunRoundtableSpeaker + identity' }, async () => {
  clearEnvelopeMemory();
  const s = script([turnStream('Seat one', 'RT-1'), turnStream('Seat two', 'RT-2')]);
  const speak = makeRunRoundtableSpeaker({ geminiKey: 'k', mcpServers: [], pendingToolCalls: { current: [] }, xaiPriceFor: () => null } as never);
  const run = async (messages: any[], identity: any) => { let acc = ''; await speak({ speaker: 'gemini', model: M, system: 's', messages, identity, signal: new AbortController().signal, onChunk: (d: string) => { acc += d; }, onCost: () => {}, onUsage: () => {} } as never); return acc; };
  try {
    const a1 = await run([{ role: 'user', content: 'q1' }], { conversationKey: 'chat-1', turnIds: [undefined], newTurnId: 'rt-1-gemini' });
    assert.equal(peekRecord('chat-1', 'rt-1-gemini', 'q1', a1)?.env.steps.length, 2, 'filed under (chat id, committed turnId) — NOT by content alone');
    await run([{ role: 'user', content: 'q1' }, { role: 'assistant', content: a1 }, { role: 'user', content: 'q2' }], { conversationKey: 'chat-1', turnIds: [undefined, 'rt-1-gemini', undefined], newTurnId: 'rt-2-gemini' });
    assert.deepEqual(types(s.sent[1]), ['user_input', 'thought', 'model_output', 'user_input'], 'the seat’s earlier answer replays its signed thought');
    assert.equal((s.sent[1].body.input as any[])[1].signature, 'RT-1');
  } finally { s.restore(); }
});

await provesAsync({ claim: ['gemini.interactions.local_continuation_envelope', 'gemini.surface.projects'], id: 'v67.identity.projects_chat_continues_by_turn_id', evidence: ['wire-request', 'production-callsite'], sourceRef: 'senders.makeGeminiProjectSender + identity' }, async () => {
  clearEnvelopeMemory();
  const s = script([turnStream('Project one', 'PJ-1'), turnStream('Project two', 'PJ-2')]);
  const send = makeGeminiProjectSender({ geminiKey: 'k' } as never);
  const run = async (messages: any[], identity: any) => { let acc = ''; await send({ model: M, messages, system: 's', signal: new AbortController().signal, temperature: 0.7, maxTokens: 300, identity, onChunk: (d: string) => { acc += d; }, onUsage: () => {} } as never); return acc; };
  try {
    const a1 = await run([{ role: 'user', content: 'first' }], { conversationKey: 'proj-chat-1', turnIds: [undefined], newTurnId: 'pj-1' });
    await run([{ role: 'user', content: 'first' }, { role: 'assistant', content: a1 }, { role: 'user', content: 'second' }], { conversationKey: 'proj-chat-1', turnIds: [undefined, 'pj-1', undefined], newTurnId: 'pj-2' });
    assert.deepEqual(types(s.sent[1]), ['user_input', 'thought', 'model_output', 'user_input']);
    assert.equal((s.sent[1].body.input as any[])[1].signature, 'PJ-1');
    // the same ids in a DIFFERENT chat never cross over
    await run([{ role: 'user', content: 'first' }, { role: 'assistant', content: a1 }, { role: 'user', content: 'second' }], { conversationKey: 'proj-chat-OTHER', turnIds: [undefined, 'pj-1', undefined], newTurnId: 'pj-9' });
    assert.deepEqual(types(s.sent[2]), ['user_input', 'model_output', 'user_input']);
  } finally { s.restore(); }
});

await provesAsync({ claim: ['gemini.interactions.local_continuation_envelope', 'gemini.surface.hub'], id: 'v67.identity.one_shot_surfaces_record_nothing', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'utils/geminiTurn identity.singleShot' }, async () => {
  clearEnvelopeMemory();
  const before = await envelopeCount();
  const s = script([turnStream('Hub answer', 'H-1')]);
  const speak = makeRunRoundtableSpeaker({ geminiKey: 'k', mcpServers: [], pendingToolCalls: { current: [] }, xaiPriceFor: () => null } as never);
  try {
    // a Hub worker turn: trace.surface starts with 'hub', no explicit identity
    await speak({ speaker: 'gemini', model: M, system: 's', messages: [{ role: 'user', content: 'task' }], signal: new AbortController().signal, onChunk: () => {}, onCost: () => {}, onUsage: () => {}, trace: { actionId: 'hub-act-1', surface: 'hub-worker' } } as never);
    assert.equal(peekRecord(undefined, undefined, 'task', 'Hub answer'), undefined, 'no content-addressed junk for a turn nothing can ever replay');
    assert.equal(await envelopeCount(), before);
  } finally { s.restore(); }
});

/* v6.8.8.5 Gate L (rule 19): a task's turns now continue a truncated reply inside runHubWorkerTurn (runTaskTurns). This test is about the
   envelope of ONE turn and its replay on resume, so it runs the single turn the Hub's own loop runs: an explicit tool-round bound. */
const ONE_TURN = { maxToolRounds: 12 };
await provesAsync({ claim: ['gemini.hub.continuation_envelope','gemini.locai_file_tools'], id: 'v67.closure.real_hub_resume_replays_signed_steps', evidence: ['production-callsite','production-behavior','wire-request'], sourceRef: 'hub.runHubWorkerTurn → makeRunRoundtableSpeaker → geminiTurn → envelope store' }, async () => {
  await ensureJobsLoaded(); setJobs([]); clearEnvelopeMemory();
  const j = newJob('resume fixture', '', 'task', { output: 'job', jobCeilingUsd: 0 } as never);
  const worker = role('w','gemini',M);
  const task: HubTask = { id:'T', title:'T', detail:'task', roleId:'w', status:'doing', dependsOn:[], createdBy:'lead', order:0, spendUsd:0, attempts:1 };
  j.roles=[worker]; j.tasks=[task]; setJobs(prev => [...prev,j]);
  const full = 'first '.repeat(2500); // larger than LIVE_KEEP; replay must not use the retained UI tail
  const s = script([turnStream(full,'SIGNED-HUB').replace('"status":"completed"','"status":"incomplete"'), turnStream('continued','SIGNED-2'), turnStream('plan','PLAN')]);
  const runTurn = makeRunRoundtableSpeaker({ geminiKey:'k',mcpServers:[],pendingToolCalls:{current:[]},xaiPriceFor:()=>null } as never);
  const deps = { runTurn, onSpend:()=>{}, getConnections:()=>connections };
  try {
    await assert.rejects(runHubWorkerTurn(deps as never,j,worker,task,'sys','task',new AbortController().signal,'worker',ONE_TURN), /truncated/);
    assert.ok(s.sent[0].body.tools.some((t:any)=>t.type==='function' && t.name==='read_file'));
    assert.ok(!s.sent[0].body.tools.some((t:any)=>t.type==='file_search'));
    const saved = getJobs().find(x=>x.id===j.id)!.tasks[0];
    assert.equal(saved.geminiTurns?.[0].assistant,full);
    assert.ok(saved.live!.length < full.length);
    const env = peekRecord(`hub:${j.id}:w:T`,saved.geminiTurns![0].id,'task',full)!.env;
    assert.ok(JSON.stringify(env).includes('SIGNED-HUB'));
    saved.note='truncated: MAX_TOKENS'; saved.attempts=2;
    await runHubWorkerTurn(deps as never,j,worker,saved,'sys','task',new AbortController().signal,'worker',ONE_TURN);
    const input = s.sent[1].body.input;
    assert.deepEqual(input.slice(1,-1), env.steps, 'exact signed provider steps replayed, not a clipped textual model_output');
    assert.match(input.at(-1).content[0].text,/Continue from the cutoff/);
    const before=await envelopeCount();
    await runHubWorkerTurn(deps as never,j,worker,null,'sys','independent plan',new AbortController().signal,'planning');
    assert.equal(await envelopeCount(),before,'independent planning stores nothing');
  } finally { s.restore(); setJobs([]); }
});

finishEvidenceSuite('v6.7 Phase E — stable turn identity on Roundtable, Projects and Hub');
