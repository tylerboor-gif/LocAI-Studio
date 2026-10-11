import '../support/setup';
import { strict as assert } from 'node:assert';
import { makeGeminiProjectSender, makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { newProject, stripToolMarkupForWire, type ProjectFile } from '../../src/utils/projectChat';
import { buildProjectSystemPrompt, runProjectSourceTool } from '../../src/utils/projectModel';
import { systemFor, viewFor, viewIdsFor, seatParamsFor, fileToolsFor, SPEAKER_META, type RoundtableConfig, type RoundtableMessage } from '../../src/utils/roundtable';
import { clearEnvelopeMemory, peekRecord } from '../../src/utils/geminiEnvelopeStore';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const M = 'gemini-3.8-flash';
type Sent = { url: string; body: any };
const sse = (evs: Array<Record<string, unknown>>) => evs.map(e => `event: ${e.event_type}\ndata: ${JSON.stringify(e)}\n\n`).join('') + 'event: done\ndata: [DONE]\n\n';
const created = { event_type: 'interaction.created', interaction: { id: 'v1_x', status: 'in_progress', model: M } };
const fcStream = (id: string, name: string, args: Record<string, unknown>) => sse([created,
  { event_type: 'step.start', index: 0, step: { type: 'function_call', id, name, arguments: {} } },
  { event_type: 'step.delta', index: 0, delta: { type: 'arguments_delta', arguments: JSON.stringify(args) } },
  { event_type: 'step.stop', index: 0 },
  { event_type: 'interaction.completed', interaction: { id: 'v1_x', status: 'requires_action', usage: { total_input_tokens: 9, total_output_tokens: 2 } } }]);
const textStream = (text: string) => sse([created,
  { event_type: 'step.start', index: 0, step: { type: 'model_output' } },
  { event_type: 'step.delta', index: 0, delta: { type: 'text', text } },
  { event_type: 'step.stop', index: 0 },
  { event_type: 'interaction.completed', interaction: { id: 'v1_x', status: 'completed', usage: { total_input_tokens: 20, total_output_tokens: 6 } } }]);
function script(replies: string[]) {
  const sent: Sent[] = []; const old = globalThis.fetch; let i = 0;
  globalThis.fetch = (async (url: string, init: RequestInit) => { sent.push({ url: String(url), body: JSON.parse(String(init.body)) }); return new Response(replies[Math.min(i++, replies.length - 1)], { status: 200 }); }) as typeof fetch;
  return { sent, restore: () => { globalThis.fetch = old; } };
}
const decl = (name: string) => ({ name, description: name, parameters: { type: 'object', properties: { name: { type: 'string' } } } });
const file = (name: string, text: string): ProjectFile => ({ id: crypto.randomUUID(), name, bytes: text.length, source: 'upload', text } as ProjectFile);

/* ── PROJECTS: the production context builder + production file authority + production sender, together ─────────── */
await provesAsync({ claim: ['gemini.surface.projects', 'gemini.locai_file_tools'], id: 'v67.projects.real_sender_context_and_file_authority', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'projectChat/projectModel (buildProjectSystemPrompt, runProjectSourceTool) → senders.makeGeminiProjectSender → geminiTurn' }, async () => {
  clearEnvelopeMemory();
  const project = newProject('Harbour');
  const pinned = file('pinned.md', 'PINNED-BODY-ALPHA'), onDemand = file('ondemand.md', 'ONDEMAND-BODY-BETA'), excluded = file('excluded.md', 'EXCLUDED-BODY-GAMMA');
  project.files = [pinned, onDemand, excluded];
  project.contextFileIds = [pinned.id, onDemand.id];   // excluded.md is held but the user withheld it
  project.pinnedFileIds = [pinned.id];
  const built = buildProjectSystemPrompt(project, 'gemini');
  // Project context as the workspace assembles it: pinned bodies ride, on-demand is a manifest, excluded is absent
  assert.match(built.system, /PINNED-BODY-ALPHA/); assert.doesNotMatch(built.system, /ONDEMAND-BODY-BETA|EXCLUDED-BODY-GAMMA/); assert.match(built.system, /ondemand\.md/);

  const s = script([fcStream('fc1', 'read_file', { name: 'ondemand.md' }), fcStream('fc2', 'read_file', { name: 'excluded.md' }), textStream('Read both.')]);
  const toolOutputs: string[] = []; const chunks: string[] = []; let usage: any;
  try {
    await makeGeminiProjectSender({ geminiKey: 'k' } as never)({
      model: M, system: built.system, temperature: 0.7, maxTokens: 512, signal: new AbortController().signal, actionId: 'pj-int-1', toolRounds: 4,
      messages: [{ role: 'user', content: stripToolMarkupForWire('summarise the harbour notes') }],
      fileTools: [decl('list_files'), decl('read_file'), decl('search_sources')],
      onFileTool: async (name: string, args: Record<string, unknown>) => { const out = await runProjectSourceTool(project, name, args); toolOutputs.push(out); return out; },
      identity: { conversationKey: project.id, turnIds: [undefined], newTurnId: 'pj-int-1' },
      onChunk: (d: string) => chunks.push(d), onUsage: (u: unknown) => { usage = u; },
    } as never);
  } finally { s.restore(); }
  // the real surface path reached Google through the shared resolver
  assert.equal(s.sent[0].url, '/gemini/v1/interactions?alt=sse'); assert.equal(s.sent[0].body.store, false);
  assert.equal(s.sent[0].body.system_instruction, built.system, 'the Project context reaches the model as the system instruction');
  assert.deepEqual(s.sent[0].body.tools.filter((t: any) => t.type === 'function').map((t: any) => t.name).sort(), ['list_files', 'read_file', 'search_sources']);
  assert.equal(s.sent[0].body.generation_config?.temperature, undefined, 'the seat temperature is gated for a model that removed it');
  // FILE AUTHORITY survives the transport: an on-demand file is readable through the tool …
  assert.match(toolOutputs[0], /ONDEMAND-BODY-BETA/);
  assert.equal((s.sent[1].body.input as any[]).find(x => x.type === 'function_result' && x.call_id === 'fc1').result[0].text.includes('ONDEMAND-BODY-BETA'), true, 'and its body is returned to the model by call_id');
  // … while an EXCLUDED file is refused by name and its body never leaves the machine — in ANY request
  assert.match(toolOutputs[1], /excluded it from what you may read/); assert.doesNotMatch(toolOutputs[1], /EXCLUDED-BODY-GAMMA/);
  assert.doesNotMatch(JSON.stringify(s.sent.map(x => x.body)), /EXCLUDED-BODY-GAMMA/, 'the excluded source never appears on the wire');
  assert.equal(chunks.join(''), 'Read both.'); assert.ok(usage.cost > 0, 'and the turn is priced');
  assert.equal(s.sent.length, 3, 'two tool round-trips + the answer');
});

/* ── ROUNDTABLE: the production speaker path — seat context, collaborators, file authority, identity ─────────────── */
await provesAsync({ claim: ['gemini.surface.roundtable', 'gemini.locai_file_tools'], id: 'v67.roundtable.real_speaker_context_and_file_authority', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'roundtable (systemFor, viewFor, seatParamsFor, fileToolsFor) → senders.makeRunRoundtableSpeaker → geminiTurn' }, async () => {
  clearEnvelopeMemory();
  const other = (Object.keys(SPEAKER_META).find(k => k !== 'gemini') ?? 'claude') as never;
  const cfg = { participants: ['gemini', other], models: { gemini: M }, systemPrompt: '', spendCeiling: 5, builder: 'gemini' } as unknown as RoundtableConfig;
  const transcript = [
    { role: 'user', content: 'design the harbour page', ts: 1 },
    { role: 'assistant', content: 'Use a grid layout for the boats.', ts: 2, speaker: other, turnId: 'rt-2-other' },
  ] as RoundtableMessage[];
  // the Roundtable's OWN builders, exactly as the workspace uses them
  const system = systemFor('gemini', cfg, 'PROJECT INDEX: harbour.md, notes.md');
  const messages = viewFor('gemini', transcript); const ids = viewIdsFor('gemini', transcript);
  const seat = seatParamsFor(cfg, 'gemini');
  const tools = fileToolsFor(cfg, 'gemini');
  assert.match(system, /PROJECT INDEX: harbour\.md, notes\.md/, 'the project index the workspace builds is part of the seat’s context');
  assert.ok(system.includes(SPEAKER_META[other as 'claude'].label), 'the seat knows who else is in the room');
  assert.ok(tools.some(t => t.name === 'write_file'), 'the BUILDER seat may write'); assert.ok(!fileToolsFor(cfg, other).some(t => t.name === 'write_file'), 'every other seat may not — file authority is per seat');

  const s = script([fcStream('fc1', 'write_file', { name: 'page.html', content: '<h1>Harbour</h1>' }), textStream('Wrote the page.')]);
  const writes: Array<[string, Record<string, unknown>]> = []; const chunks: string[] = [];
  try {
    await makeRunRoundtableSpeaker({ geminiKey: 'k', mcpServers: [], pendingToolCalls: { current: [] }, xaiPriceFor: () => null } as never)({
      speaker: 'gemini', model: M, system, messages, temperature: seat.temperature, maxTokens: seat.maxTokens, effort: seat.effort, thinkingMode: seat.thinkingMode,
      identity: { conversationKey: 'chat-rt-int', turnIds: ids, newTurnId: 'rt-3-gemini' }, maxToolRounds: 3,
      fileTools: tools, onFileTool: async (n: string, a: Record<string, unknown>) => { writes.push([n, a]); return 'written'; },
      signal: new AbortController().signal, onChunk: (d: string) => chunks.push(d), onCost: () => {}, onUsage: () => {},
    } as never);
  } finally { s.restore(); }
  assert.equal(s.sent[0].url, '/gemini/v1/interactions?alt=sse'); assert.equal(s.sent[0].body.store, false);
  assert.equal(s.sent[0].body.system_instruction, system, 'the seat’s Roundtable context is the system instruction, unmodified');
  assert.match(JSON.stringify(s.sent[0].body.input), /design the harbour page/); assert.match(JSON.stringify(s.sent[0].body.input), /Use a grid layout/, 'the other seat’s turn reaches this seat through the production transcript view');
  assert.deepEqual(s.sent[0].body.tools.filter((t: any) => t.type === 'function').map((t: any) => t.name).sort(), tools.map(t => t.name).sort(), 'the wire offers exactly the tools fileToolsFor grants this seat');
  assert.equal(s.sent[0].body.generation_config?.temperature, undefined, 'seat temperature is gated for gemini-3.8-flash');
  assert.deepEqual(writes, [['write_file', { name: 'page.html', content: '<h1>Harbour</h1>' }]], 'the builder’s tool call executed once through the production callback');
  assert.equal((s.sent[1].body.input as any[]).find(x => x.type === 'function_result').call_id, 'fc1');
  assert.equal(chunks.join(''), 'Wrote the page.');
  // the continuation record is filed under the stable Roundtable turn id (conversation + committed turn), with the exact text the wire carried
  const wireUser = messages.filter(m => m.role === 'user').map(m => (typeof m.content === 'string' ? m.content : '')).join('');
  const rec = peekRecord('chat-rt-int', 'rt-3-gemini', wireUser, 'Wrote the page.');
  assert.ok(rec, 'a continuation envelope was filed for this seat’s turn under its stable id');
  assert.equal(rec!.turnId, 'rt-3-gemini'); assert.equal(rec!.conversationKey, 'chat-rt-int');
});

finishEvidenceSuite('v6.7 closure — Projects and Roundtable Gemini integration (real sender + context + file authority)');
