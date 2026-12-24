// v6.8.8.13 session 2, Gate B: OpenAI's own tools, there and back. A computer action, a patch and a hosted shell are asked for by a
// scripted Responses stream; what goes back is read off the body handed to `fetch`, in the shapes OpenAI's SDK types give (openai
// 7.82.1, responses.d.ts). The app's own paths do the answering: the mounted Project and chat pages, their real senders, the real
// approval, the real file writer. Also what a dollar ceiling takes out of an OpenAI and a Claude request, and Grok's image tool.
// The only stand-in is `fetch`. Made-up keys, no network, no model, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { inflateSync, crc32 } from 'node:zlib';
import { createElement, act, useState } from 'react';
import TestRenderer from 'react-test-renderer';
import { ChatPage } from '../../src/pages/Chat';
import { ProjectWorkspace } from '../../src/components/ProjectWorkspace';
import { ToolProposalCard } from '../../src/components/ToolProposalCard';
import { makeClaudeProjectSender, makeOpenAiCompatSenderFactory, makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { sendChatMessage } from '../../src/utils/api';
import { makeRunAppTool } from '../../src/utils/runAppTool';
import { getPendingApprovals, settleApproval } from '../../src/utils/toolApproval';
import { newProject, applyFileWrite } from '../../src/utils/projectChat';
import { ensureProjectsLoaded, setProjects, getProjects } from '../../src/utils/projectStore';
import { toolsFor } from '../../src/utils/toolCapabilities';
import { withoutUnboundedHostedTools } from '../../src/utils/billingEnvelope';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};
const error = console.error; console.error = (...a: unknown[]) => { if (!/\[chat|deprecated/.test(String(a[0]))) error(...a); };

const MODEL = 'gpt-6.2-sol';
const signal = () => new AbortController().signal;
const no = () => {};

/* ── the one stand-in: it keeps the body it is handed and streams the next scripted reply ── */
let sent: any[] = [], script: unknown[][] = [];
const sse = (events: unknown[]) => new Response(events.map(e => `data: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
let ids = 0;
/** One OpenAI reply holding these output items, then these words. */
const openai = (items: unknown[], text = '') => {
  const id = `resp_${++ids}`;
  return [{ type: 'response.created', response: { id } },
    ...items.map(item => ({ type: 'response.output_item.done', item })),
    ...(text ? [{ type: 'response.output_text.delta', delta: text }] : []),
    { type: 'response.completed', response: { id, usage: { input_tokens: 10, output_tokens: 5 } } }];
};
const claude = () => [{ type: 'message_start', message: { usage: { input_tokens: 10 } } },
  { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'ok' } }, { type: 'content_block_stop', index: 0 },
  { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 5 } }, { type: 'message_stop' }];
globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
  assert.match(String(url), /\/v1\/(responses|messages)$/, `only a model endpoint may be reached, got ${url}`);
  sent.push(JSON.parse(String(init?.body)));
  const next = script.shift();
  assert.ok(next, `request ${sent.length} has no scripted reply`);
  return sse(next);
}) as typeof fetch;
const scripted = (...replies: unknown[][]) => { sent = []; script = replies; };

/* ── what OpenAI sends (responses.d.ts: ResponseComputerToolCall, ResponseApplyPatchToolCall, ResponseFunctionShellToolCall) ── */
const CHECK = { id: 'safety_1', code: 'malicious_instructions', message: 'The page asks for something you did not.' };
const computerCall = (call_id: string, more: Record<string, unknown>) => ({ type: 'computer_call', id: `cu_${call_id}`, call_id, status: 'completed', pending_safety_checks: [], ...more });
const patchCall = (call_id: string, operation: Record<string, unknown>) => ({ type: 'apply_patch_call', id: `ap_${call_id}`, call_id, status: 'completed', operation });
const TWO_ACTIONS = [{ type: 'click', button: 'left', x: 4, y: 9 }, { type: 'type', text: 'hello' }];
const SHOT = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ';
const answers = (body: any) => (body.input as any[]).filter(i => /_output$/.test(String(i.type)));
const hosted = (body: any) => (body.tools as any[] ?? []).filter(t => t.type !== 'function');
const functions = (body: any) => (body.tools as any[] ?? []).filter(t => t.type === 'function');
/** A PNG a provider can open: signature, every chunk's CRC, and pixel data that inflates. */
function realPng(uri: string) {
  assert.match(uri, /^data:image\/png;base64,/);
  const b = Buffer.from(uri.split(',')[1]!, 'base64');
  assert.equal(b.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'PNG signature');
  const data: Buffer[] = []; let at = 8, type = '';
  while (at < b.length) {
    const len = b.readUInt32BE(at); type = b.subarray(at + 4, at + 8).toString();
    assert.equal(b.readUInt32BE(at + 8 + len), crc32(b.subarray(at + 4, at + 8 + len)), `PNG ${type} chunk is corrupt`);
    if (type === 'IDAT') data.push(b.subarray(at + 8, at + 8 + len));
    at += len + 12;
  }
  assert.equal(type, 'IEND');
  assert.ok(inflateSync(Buffer.concat(data)).length > 0, 'the pixel inflates');
}

/* ── waiting: for the thing itself, never a time ── */
const WAIT_MS = 15_000;
const tick = () => act(async () => { await new Promise(r => setTimeout(r, 5)); });
async function until<T>(what: string, probe: () => T | Promise<T>): Promise<NonNullable<T>> {
  const end = Date.now() + WAIT_MS;
  for (;;) { const got = await probe(); if (got) return got as NonNullable<T>; if (Date.now() > end) assert.fail(`${what} never came (${sent.length} requests so far)`); await tick(); }
}
type Root = TestRenderer.ReactTestRenderer;
const textOf = (n: any): string => n == null ? '' : typeof n === 'string' ? n : Array.isArray(n) ? n.map(textOf).join('') : textOf(n.children);
const button = (r: Root, name: string) => r.root.findAll(n => n.type === 'button' && (n.props.title === name || textOf(n.children.filter(c => typeof c === 'string')) === name))[0];
const press = async (r: Root, name: string) => { const b = await until(`the "${name}" button`, () => { const n = button(r, name); return n && !n.props.disabled ? n : undefined; }); await act(async () => { void b.props.onClick(); }); };

const runAppTool = makeRunAppTool({ activeSpace: 'gpt', addEntryFiled: no, apiKey: '', geminiKey: '', noteScopeKey: 'n', notes: {}, openaiKey: 'made-up', patchNote: no, savePrompt: no, scopeKey: 'n', onSpend: no } as never);
await ensureProjectsLoaded();

/* ── Projects: the mounted page, its sender, its own onFileTool; the owner's answer goes to the approval it raised ── */
type Answer = (a: { name: string; args: Record<string, unknown> }) => { approved: boolean; args?: Record<string, unknown> };
async function project(o: { tools: Record<string, unknown>; files?: Record<string, string>; replies: unknown[][]; answer?: Answer }) {
  const p = newProject('Tool answers'); p.chats[0]!.model = MODEL; p.tools = o.tools as never; p.builder = true;
  for (const [name, text] of Object.entries(o.files ?? {})) p.files = applyFileWrite(p.files, name, text, 'Owner', 'fixture').files;
  setProjects([p]);
  const total = o.replies.length;
  scripted(...o.replies);
  const cards: Array<{ name: string; args: Record<string, unknown> }> = [];
  let r!: Root;
  await act(async () => { r = TestRenderer.create(createElement(ProjectWorkspace, { provider: 'gpt', accent: '#888', models: [{ id: MODEL, label: MODEL }],
    onSend: makeOpenAiCompatSenderFactory({ mcpServers: [] })('made-up', '/openai'), onRunAppTool: runAppTool, onSpend: no } as never)); });
  const box = await until('the composer', () => r.root.findAll(n => n.type === 'textarea' && (n.props.placeholder?.includes('message') || n.props.rows === 1))[0]);
  await act(async () => box.props.onChange({ target: { value: 'Do it.' } }));
  await press(r, 'Send');
  await until('the last request and the composer back', async () => {
    const card = getPendingApprovals()[0];
    if (card) { cards.push({ name: card.name, args: card.args }); const a = o.answer?.(card) ?? { approved: true }; await act(async () => { settleApproval(card.id, { approved: a.approved, args: a.args ?? card.args }); }); return false; }
    return sent.length === total && button(r, 'Send');
  });
  const files = getProjects().find(x => x.id === p.id)!.files;
  await act(async () => r.unmount());
  return { bodies: sent, cards, files };
}

/* ── Interact: the mounted GPT page on sendChatMessage; the owner presses the card ── */
async function interact(o: { config: Record<string, unknown>; replies: unknown[][]; answer?: (card: { proposal: any; onRun: (a: any) => void }) => void }) {
  const total = o.replies.length;
  scripted(...o.replies);
  let held: any[] = [];
  const config = { model: MODEL, systemPrompt: '', temperature: 1, maxTokens: 1000, webSearch: false, codeInterpreter: false, xSearch: false, memory: false, ...o.config };
  function Fixture() {
    const [messages, setMessages] = useState<any[]>([]), [input, setInput] = useState('Do it.');
    held = messages;
    return createElement(ChatPage, { sessionKey: `gpt-tools-${++ids}`, apiKey: 'made-up', provider: 'gpt', apiBase: '/openai', config, messages, setMessages, input, setInput, onRunAppTool: runAppTool, onSpend: no } as never);
  }
  const cards: Array<{ name: string; args: Record<string, unknown> }> = [];
  const answered = new Set<string>();
  let r!: Root;
  await act(async () => { r = TestRenderer.create(createElement(Fixture)); });
  await press(r, 'Send (Enter)');
  await until('the last request and the composer back', async () => {
    const card = r.root.findAllByType(ToolProposalCard).find(n => n.props.proposal.status === 'proposed' && !answered.has(n.props.proposal.callId));
    if (card) {
      answered.add(card.props.proposal.callId); cards.push({ name: card.props.proposal.name, args: card.props.proposal.args });
      await act(async () => { (o.answer ?? (c => c.onRun(c.proposal.args)))(card.props as never); });
      return false;
    }
    return sent.length === total && button(r, 'Send (Enter)');
  });
  const messages = held;
  await act(async () => r.unmount());
  return { bodies: sent, cards, messages };
}

const C = { claim: undefined as never, evidence: ['wire-request', 'production-callsite'] as ['wire-request', 'production-callsite'] };
const prove = (id: string, sourceRef: string, check: () => Promise<void>) => provesAsync({ ...C, id: `v68813.s2.oai.${id}`, sourceRef }, check);

/* ── computer ── */
const SKIPPED = 'The user skipped this computer/browser action. Continue without a screenshot.';
const computerScript = () => [
  openai([computerCall('call_1', { actions: TWO_ACTIONS, pending_safety_checks: [CHECK] })]),
  openai([computerCall('call_2', { action: { type: 'screenshot' } })]),
  openai([], 'Done.'),
];
function computerTrip(replies: unknown[][], bodies: any[], cards: Array<{ name: string; args: Record<string, unknown> }>, first: 'picture' | 'none', where: string) {
  assert.equal(bodies.length, 3, `${where}: the request and two answers`);
  for (const [i, b] of bodies.entries()) assert.deepEqual(hosted(b), [{ type: 'computer' }], `${where}: request ${i + 1} offers the computer, so another action can follow`);
  assert.deepEqual(cards.map(c => c.name), ['computer', 'computer'], `${where}: one card for each call`);
  assert.deepEqual(cards[0]!.args, { actions: TWO_ACTIONS, warnings: [CHECK.message] }, `${where}: the card is handed every action and the warning`);
  assert.deepEqual(cards[1]!.args, { type: 'screenshot' });
  assert.deepEqual(bodies.map(b => b.previous_response_id), [undefined, ...replies.slice(0, 2).map(r => (r[0] as any).response.id)], `${where}: each answer continues the reply that asked`);
  const out = { type: 'computer_call_output', call_id: 'call_1', acknowledged_safety_checks: [CHECK] };
  if (first === 'picture') {
    assert.deepEqual(bodies[1].input, [{ ...out, output: { type: 'computer_screenshot', image_url: SHOT } }], `${where}: his picture, and nothing else`);
  } else {
    const [answer, words, ...rest] = bodies[1].input;
    const url = answer.output.image_url as string;
    assert.deepEqual(answer, { ...out, output: { type: 'computer_screenshot', image_url: url } }, `${where}: no picture is still a screenshot answer`);
    realPng(url);
    assert.notEqual(url, SHOT);
    assert.deepEqual(words, { role: 'user', content: [{ type: 'input_text', text: words.content[0].text }] });
    assert.ok(String(words.content[0].text).startsWith(SKIPPED), `${where}: what he did is said in words`);
    assert.deepEqual(rest, []);
  }
  const second = answers(bodies[2]);
  assert.equal(second.length, 1);
  assert.deepEqual([second[0].type, second[0].call_id, second[0].output.type], ['computer_call_output', 'call_2', 'computer_screenshot']);
  assert.ok(!('acknowledged_safety_checks' in second[0]), `${where}: nothing to acknowledge on a call with no warning`);
}

for (const first of ['picture', 'none'] as const) {
  await prove(`computer.projects.${first}`, 'ProjectWorkspace onFileTool → runClientTool → makeOpenAiCompatSenderFactory → computer_call_output', async () => {
    let n = 0; const replies = computerScript();
    const got = await project({ tools: { computerUse: true }, replies: [...replies], answer: card => ({ approved: true, args: first === 'picture' && ++n === 1 ? { ...card.args, screenshot: SHOT } : card.args }) });
    computerTrip(replies, got.bodies, got.cards, first, `Projects, ${first}`);
  });
  await prove(`computer.interact.${first}`, 'ChatPage onToolCall → the card → runProposal → sendChatMessage continuation', async () => {
    let n = 0; const replies = computerScript();
    const got = await interact({ config: { computerUse: true }, replies: [...replies], answer: c => c.onRun(first === 'picture' && ++n === 1 ? { ...c.proposal.args, screenshot: SHOT } : c.proposal.args) });
    computerTrip(replies, got.bodies, got.cards, first, `Interact, ${first}`);
  });
}

/* His approval of a computer action also acknowledges OpenAI's warning on it, so the card must show both to him. */
await prove('computer.card_shows_actions_and_warnings', 'ToolProposalCard for a computer_call', async () => {
  let r!: Root;
  await act(async () => { r = TestRenderer.create(createElement(ToolProposalCard, { proposal: { callId: 'c', name: 'computer', args: { actions: TWO_ACTIONS, warnings: [CHECK.message] }, status: 'proposed' } as never, providerLabel: 'GPT', onRun: no, onCancel: no })); });
  const shown = textOf(r.toJSON());
  await act(async () => r.unmount());
  for (const want of [CHECK.message, 'click', 'hello']) assert.ok(shown.includes(want), `the card he answers does not show "${want}". It reads: ${shown}`);
});

/* ── apply_patch ── */
const PATCHES = [
  patchCall('p_create', { type: 'create_file', path: 'new.md', diff: '+# New\n+line' }),
  patchCall('p_update', { type: 'update_file', path: 'notes.md', diff: '@@\n one\n-two\n+TWO' }),
  patchCall('p_delete', { type: 'delete_file', path: 'notes.md' }),
  patchCall('p_miss', { type: 'update_file', path: 'notes.md', diff: '@@\n-absent\n+here' }),
];
await prove('apply_patch.projects', 'ProjectWorkspace executeWrite → makeOpenAiCompatSenderFactory → apply_patch_call_output', async () => {
  const got = await project({ tools: { applyPatch: true }, files: { 'notes.md': 'one\ntwo' }, replies: [openai(PATCHES), openai([], 'Done.')] });
  assert.equal(got.bodies.length, 2);
  for (const b of got.bodies) assert.deepEqual(hosted(b), [{ type: 'apply_patch' }]);
  assert.deepEqual(got.cards.map(c => [c.name, c.args.operation, c.args.path, c.args.diff]), PATCHES.map(p => ['apply_patch', String(p.operation.type).replace('_file', ''), p.operation.path, p.operation.diff ?? '']), 'each operation reaches its card');
  const out = answers(got.bodies[1]);
  assert.deepEqual(got.bodies[1].input, out, 'nothing but the answers goes back');
  assert.deepEqual(out.map(o => [o.type, o.call_id, o.status]), [['apply_patch_call_output', 'p_create', 'completed'], ['apply_patch_call_output', 'p_update', 'completed'], ['apply_patch_call_output', 'p_delete', 'failed'], ['apply_patch_call_output', 'p_miss', 'failed']]);
  for (const o of out) assert.deepEqual(Object.keys(o).sort(), ['call_id', 'output', 'status', 'type']);
  assert.equal(got.files.find(f => f.name === 'notes.md')!.text, 'one\nTWO', 'the update is in the file, and the refused delete and the miss changed nothing');
  assert.match(got.files.find(f => f.name === 'new.md')!.text, /# New\nline/);
});
await prove('apply_patch.projects_declined', 'toolBridge.runClientTool decline → status failed', async () => {
  const got = await project({ tools: { applyPatch: true }, replies: [openai([PATCHES[0]]), openai([], 'Done.')], answer: () => ({ approved: false }) });
  assert.deepEqual(answers(got.bodies[1]).map(o => [o.type, o.status]), [['apply_patch_call_output', 'failed']]);
  assert.equal(got.files.length, 0);
});
await prove('apply_patch.interact', 'ChatPage: a chat holds no project files → status failed', async () => {
  const got = await interact({ config: { applyPatch: true }, replies: [openai([PATCHES[1]]), openai([], 'Done.')] });
  assert.equal(got.bodies.length, 2);
  for (const b of got.bodies) assert.deepEqual(hosted(b), [{ type: 'apply_patch' }]);
  const out = answers(got.bodies[1]);
  assert.deepEqual(out.map(o => [o.type, o.call_id, o.status]), [['apply_patch_call_output', 'p_update', 'failed']]);
  assert.match(out[0].output, /^Nothing was changed/);
});

/* ── shell, skills ── */
const SHELL_ITEMS = [{ type: 'shell_call', id: 'sh_1', call_id: 'sh', status: 'completed', action: { commands: ['ls'] } },
  { type: 'shell_call_output', id: 'sho_1', call_id: 'sh', status: 'completed', output: [{ stdout: 'a', stderr: '', outcome: { type: 'exit', exit_code: 0 } }] }];
const shell = (...skills: string[]) => ({ type: 'shell', environment: { type: 'container_auto', ...(skills.length ? { skills: skills.map(skill_id => ({ type: 'skill_reference', skill_id })) } : {}) } });
const SKILL_CASES: Array<[string, Record<string, unknown>, object[]]> = [
  ['hosted shell alone', { hostedShell: true }, [shell()]],
  ['skills with ids', { skills: true, skillIds: 'skill_a, skill_b' }, [shell('skill_a', 'skill_b')]],
  ['skills and shell', { skills: true, skillIds: 'skill_a', hostedShell: true }, [shell('skill_a')]],
  ['skills without ids', { skills: true }, []],
  ['skills without ids, shell on', { skills: true, skillIds: '', hostedShell: true }, [shell()]],
];
await prove('shell_and_skills', 'ProjectWorkspace / ChatPage switches → hostedToolOptions → environment on the shell tool', async () => {
  for (const [what, tools, want] of SKILL_CASES) {
    const reply = () => [openai(want.length ? SHELL_ITEMS : [], 'Done.')];
    for (const where of ['Projects', 'Interact'] as const) {
      const got = await (where === 'Projects' ? project({ tools, replies: reply() }) : interact({ config: tools, replies: reply() })).catch(e => { throw new Error(`${where}, ${what}: ${e.message}`); });
      assert.equal(got.bodies.length, 1, `${where}, ${what}: the shell runs on OpenAI's side, so nothing is sent back`);
      assert.deepEqual(hosted(got.bodies[0]), want, `${where}, ${what}`);
      assert.equal(got.cards.length, 0, `${where}, ${what}: no card`);
    }
  }
});

/* ── tool search: LocAI's own functions are named and read when found, on every request of the turn ── */
await prove('tool_search_defers', 'sendChatViaResponses: defer_loading with tool_search, first request and continuation', async () => {
  const replies = () => [openai([patchCall('p', { type: 'create_file', path: 'a.md', diff: '+a' })]), openai([], 'Done.')];
  for (const on of [true, false]) {
    const tools = { applyPatch: true, toolSearch: on };
    for (const [where, got] of [['Projects', await project({ tools, replies: replies() })], ['Interact', await interact({ config: { ...tools, memory: true }, replies: replies() })]] as const) {
      assert.equal(got.bodies.length, 2);
      for (const [i, b] of got.bodies.entries()) {
        assert.equal(hosted(b).some(t => t.type === 'tool_search'), on, `${where} request ${i + 1}: the search tool`);
        assert.ok(functions(b).length, `${where} request ${i + 1}: LocAI offers functions, or this proves nothing`);
        for (const f of functions(b)) assert.equal(f.defer_loading, on ? true : undefined, `${where} request ${i + 1}: ${f.name} with tool search ${on ? 'on' : 'off'}`);
        for (const h of hosted(b)) assert.equal(h.defer_loading, undefined, `${where}: a hosted tool is never deferred`);
      }
    }
  }
});

/* ── a dollar ceiling: held before the send by Projects and the Roundtable, which attach a budget to each request (Interact
   counts after each reply instead, so nothing is taken out of its requests) ── */
const speaker = makeRunRoundtableSpeaker({ apiKey: '', openaiKey: 'made-up', geminiKey: '', claudeKey: 'made-up', kimiKey: '', deepseekKey: '', zaiKey: '', alibabaKey: '', alibabaApiBase: '', mcpServers: [], xaiPriceFor: () => null } as never);
const seat = (who: 'gpt' | 'anthropic', model: string, tools: Record<string, boolean>, events: unknown[]) => speaker({ speaker: who, model, system: '', messages: HI, maxTokens: 500, tools, onToolEvent: (e: unknown) => events.push(e), onChunk: no, onCost: no, signal: signal(),
  trace: { actionId: `rt-${model}-${++ids}`, surface: 'roundtable', budget: { id: `rt-${model}-${ids}`, ceilingUsd: 2 } } } as never);
const label = (provider: 'openai' | 'anthropic', wire: string) => toolsFor(provider).find(t => t.wire === wire)!.label;
/* The wire keeps its tools in its own stable order (for the cache), so a set is compared as a set. */
const byType = (tools: any[]) => [...tools].sort((a, b) => String(a.type).localeCompare(String(b.type)));
function saidOnce(events: any[], removed: string[], where: string) {
  const left = events.filter(e => e.status === 'unavailable');
  assert.equal(left.length, 1, `${where}: said once (${left.map(e => e.title).join(' | ')})`);
  const named = /^Left out under this turn’s dollar ceiling: (.+)\. What it could cost has no upper limit\.$/.exec(left[0].title);
  assert.ok(named, `${where}: ${left[0].title}`);
  assert.deepEqual(named[1]!.split(', ').sort(), [...removed].sort(), `${where}: what was left out`);
}
function searchable(body: any, where: string) {
  const tools = body.tools as any[];
  if (tools.some(t => t.defer_loading)) assert.ok(tools.some(t => /^tool_search/.test(String(t.type))), `${where}: tools are deferred with nothing to find them`);
  assert.ok(tools.some(t => !t.defer_loading), `${where}: every tool is deferred`);
}
const FN = [{ name: 'read_file', description: 'Read a file', parameters: { type: 'object', properties: {} } }];
const HI = [{ role: 'user' as const, content: 'hi' }];

await prove('ceiling.openai', 'inferenceFetch admission → withoutUnboundedHostedTools; onToolEvent notice', async () => {
  const on = { toolSearch: true, computerUse: true, applyPatch: true, codeInterpreter: true };
  /* A computer answers with pictures, which have no byte bound, so a ceiling leaves it out with code execution. */
  const kept = byType([{ type: 'tool_search' }, { type: 'apply_patch' }]);
  const removed = [label('openai', 'code_interpreter'), label('openai', 'computer')];
  /* Projects */
  scripted(openai([], 'Done.'));
  const events: any[] = [];
  await makeOpenAiCompatSenderFactory({ mcpServers: [] })('made-up', '/openai')({ model: MODEL, system: '', messages: HI, maxTokens: 500, ...on, turnCeiling: 2, actionId: 'ceil-oai', fileTools: FN, onFileTool: async () => '', onToolEvent: (e: unknown) => events.push(e), onChunk: no, onUsage: no, signal: signal() } as never);
  assert.deepEqual(byType(hosted(sent[0])), kept, 'Projects: search and patch stay; computer and code execution go');
  assert.ok(functions(sent[0]).every(f => f.defer_loading === true));
  searchable(sent[0], 'Projects');
  saidOnce(events, removed, 'Projects');
  /* Roundtable: no computer and no file edits at the table, so search is what stays */
  scripted(openai([], 'Done.'));
  const table: any[] = [];
  await seat('gpt', MODEL, on, table);
  assert.deepEqual(sent[0].tools, [{ type: 'tool_search' }], 'Roundtable');
  saidOnce(table, [label('openai', 'code_interpreter')], 'Roundtable');
});

await prove('ceiling.claude', 'makeClaudeProjectSender / makeRunRoundtableSpeaker → inferenceFetch admission; onToolEvent notice', async () => {
  const on = { toolSearch: true, computerUse: true, browserUse: true, codeInterpreter: true };
  for (const model of ['claude-opus-5-6', 'claude-sonnet-5-6']) {
    for (const where of ['Projects', 'Roundtable'] as const) {
      scripted(claude());
      const events: any[] = [];
      if (where === 'Projects') await makeClaudeProjectSender({ claudeKey: 'made-up', mcpServers: [] })({ model, system: '', messages: HI, maxTokens: 500, ...on, turnCeiling: 2, actionId: `ceil-${model}`, fileTools: FN, onFileTool: async () => '', onToolEvent: (e: unknown) => events.push(e), onChunk: no, onUsage: no, signal: signal() } as never);
      else await seat('anthropic', model, on, events);
      const body = sent[0];
      assert.deepEqual(body.tools.filter((t: any) => t.type).map((t: any) => t.type).sort(), ['tool_search_tool_regex_20251119'], `${where} ${model}: search stays; computer, browser and code execution go`);
      const mine = body.tools.filter((t: any) => !t.type);
      assert.deepEqual(mine.map((t: any) => [t.name, t.defer_loading]), where === 'Projects' ? [['read_file', true]] : [], `${where} ${model}`);
      searchable(body, `${where} ${model}`);
      // A Roundtable seat is never offered a computer or a browser, so only code execution was there to take.
      const gone = where === 'Projects' ? ['code_execution_20260521', 'computer_toolset_20260801', 'browser_toolset_20260801'] : ['code_execution_20260521'];
      saidOnce(events, gone.map(w => label('anthropic', w)), `${where} ${model}`);
    }
  }
  /* With no search tool left there is nothing to defer to: the functions go plain. */
  for (const provider of ['openai', 'anthropic']) {
    const plain = withoutUnboundedHostedTools(provider, { tools: [{ type: 'code_interpreter' }, { type: 'function', name: 'f', defer_loading: true }] });
    assert.deepEqual(plain.tools, [{ type: 'function', name: 'f' }], provider);
  }
});

/* ── Grok draws with its own model: it takes the action and nothing of OpenAI's ── */
await prove('grok_image_tool', 'resolveResponsesImageTool → sendChatMessage and the Projects sender', async () => {
  const composer = { model: 'gpt-image-2', size: '1024x1024', quality: 'high', background: 'opaque', partial_images: 2, output_format: 'png' };
  const images = (b: any) => b.tools.filter((t: any) => t.type === 'image_generation');
  for (const [action, want] of [['edit', { type: 'image_generation', action: 'edit' }], ['generate', { type: 'image_generation', action: 'generate' }], ['auto', { type: 'image_generation' }]] as const) {
    scripted(openai([], 'Done.'), openai([], 'Done.'));
    const opts = { model: 'grok-4.7', systemPrompt: '', temperature: 1, maxTokens: 500, webSearch: false, imageGeneration: true, imageTool: { ...composer, action } };
    await sendChatMessage('made-up', HI, opts as never, no, no, no, signal());
    assert.deepEqual(images(sent[0]), [want], `Grok, action ${action}`);
    await sendChatMessage('made-up', HI, { ...opts, model: MODEL, apiBase: '/openai' } as never, no, no, no, signal());
    assert.deepEqual(images(sent[1]), [{ type: 'image_generation', ...composer, action }], `OpenAI keeps the composer's settings (${action})`);
  }
  scripted(openai([], 'Done.'));
  await makeOpenAiCompatSenderFactory({ mcpServers: [] })('made-up', '')({ model: 'grok-4.7', system: '', messages: HI, maxTokens: 500, imageGeneration: true, onChunk: no, onUsage: no, signal: signal() } as never);
  assert.deepEqual(sent[0].tools, [{ type: 'image_generation' }], 'Projects');
});

finishEvidenceSuite('v6.8.8.13 s2 Gate B: OpenAI computer, patch, shell and skills answers, the ceiling, and Grok images; no live provider call');
