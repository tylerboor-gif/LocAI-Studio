// v6.8.8.13 session 2, Gate C2 (surfaces): press the real Stop mid-reply in Interact, Roundtable and Projects. The request
// left, so it is booked once through onSpend / onSeatSpend, the partial answer and the receipt stay on the message, the
// readout never says $0.00, and the ledger row (written the way App writes it) is 'unknown'. Real pages, real senders,
// real broker; the stand-in is `fetch` alone. Made-up keys, no network, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act, useState } from 'react';
import TestRenderer from 'react-test-renderer';
import { ChatPage } from '../../src/pages/Chat';
import { RoundtableWorkspace } from '../../src/components/RoundtableWorkspace';
import { ProjectWorkspace } from '../../src/components/ProjectWorkspace';
import { makeClaudeSender, makeRunRoundtableSpeaker, makeClaudeProjectSender } from '../../src/utils/senders';
import { newProject, saveProjects, loadProjects } from '../../src/utils/projectChat';
import { ensureProjectsLoaded, setProjects, getProjects } from '../../src/utils/projectStore';
import { InterleavedTurn } from '../../src/components/TurnBody';
import { resetBetweenToolsLock } from '../../src/utils/anthropic';
import { recordLedger, getLedger } from '../../src/utils/ledger';
import { billingReceiptFields } from '../../src/utils/billingReceipt';
import { getRequestTrace, type UsageReceipt } from '../../src/utils/requestTrace';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};

const enc = new TextEncoder();
const frame = (e: unknown) => enc.encode(`data: ${typeof e === 'string' ? e : JSON.stringify(e)}\n\n`);
type Mode = 'hang' | 'finish';
let mode: Mode = 'hang', sent = 0;
/* sonnet-5-6: 1000 fresh ($0.002) + 2000 cache read ($0.0002) + 400 5-minute write ($0.001) = $0.0032 counted at the start.
   Kept under what the request itself could cost, as a real count is, so the rest stays a bounded unresolved amount. */
const KNOWN = 0.0032, OUT = 1000, WHOLE = KNOWN + OUT * 10 / 1e6;
const START = { type: 'message_start', message: { usage: { input_tokens: 1000, cache_read_input_tokens: 2000, cache_creation_input_tokens: 400, output_tokens: 1 } } };
const TEXT = [{ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'PARTIAL ANSWER' } }];
const END = [{ type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: OUT } }, { type: 'message_stop' }];
globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
  const url = String(input), kimi = /\/kimi\//.test(url);
  if (!kimi && !/\/v1\/messages/.test(url)) throw new Error(`Unexpected network call ${url}`);
  sent++;
  const events = kimi ? [{ choices: [{ delta: { content: 'PARTIAL ANSWER' } }] }] : [START, ...TEXT, ...(mode === 'finish' ? END : [])];
  return new Response(new ReadableStream<Uint8Array>({
    start(c) {
      for (const e of events) c.enqueue(frame(e));
      if (mode === 'finish') c.close();
      else init!.signal!.addEventListener('abort', () => c.error(new DOMException('This operation was aborted', 'AbortError')));
    },
  }), { headers: { 'content-type': 'text/event-stream' } });
}) as typeof fetch;

/* Every step waits for the thing it needs, never for a time. */
const WAIT_MS = 5000;
const pause = (ms: number) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const textOf = (n: any): string => n == null ? '' : typeof n === 'string' ? n : Array.isArray(n) ? n.map(textOf).join('') : textOf(n.children);
type Root = TestRenderer.ReactTestRenderer;
const page = (r: Root) => textOf(r.toJSON());
/* A streaming bubble renders its markdown into the DOM, so the words are read from what it was handed. */
const streamed = (r: Root) => r.root.findAllByType(InterleavedTurn).some(n => String(n.props.content).includes('PARTIAL ANSWER'));
async function until<T>(what: string, r: Root, probe: () => T): Promise<NonNullable<T>> {
  const end = Date.now() + WAIT_MS;
  for (;;) { const got = probe(); if (got) return got as NonNullable<T>; if (Date.now() > end) assert.fail(`${what} never came (waited ${WAIT_MS} ms). On the page: ${page(r).slice(-2000) || '(nothing)'}`); await pause(5); }
}
const button = (r: Root, name: string) => r.root.findAll(n => n.type === 'button' && (n.props.title === name || textOf(n.children.filter(c => typeof c === 'string')) === name))[0];
const press = async (r: Root, name: string) => { const b = await until(`the "${name}" button`, r, () => { const n = button(r, name); return n && !n.props.disabled ? n : undefined; }); await act(async () => { void b.props.onClick(); }); };
const usageLines = (r: Root) => r.root.findAll(n => n.type === 'summary' && n.parent?.props['data-usage-receipt'] !== undefined).map(n => textOf(n));

/* What App does with a charge: one ledger row carrying the receipt's classification. */
function ledgerRows(taskClass: string, usd: number, receipt: UsageReceipt | undefined, space: 'claude' | 'kimi' | 'compare' | 'projects', provider: 'anthropic' | 'kimi') {
  return recordLedger({ space, provider, usd, ...billingReceiptFields(receipt), taskClass });
}
const ledgerRow = (id: string) => { const row = getLedger().find(x => x.id === id); assert.ok(row, 'the charge made a ledger row'); return row!; };
const holdsReceipt = (message: any, charged: UsageReceipt, what: string) => assert.ok([message.receipt?.economicRequestId, ...(message.receipt?.economicRequestIds ?? [])].includes(charged.economicRequestId), `${what}: the message holds the charged receipt`);
type Charge = { usd: number; receipt?: UsageReceipt; row: string };
const near = (got: number | undefined | null, want: number, what: string) => assert.ok(got != null && Math.abs(got - want) < 1e-9, `${what}: expected ${want}, got ${got}`);
function honestReadout(r: Root, want: RegExp, what: string) {
  const lines = usageLines(r);
  assert.equal(lines.length, 1, `${what}: one usage line for the one turn (${lines.join(' | ')})`);
  assert.match(lines[0]!, want, `${what}: the readout says what is known and that the rest is not (${lines[0]})`);
  assert.doesNotMatch(lines[0]!, /\$0\.0+(?!\d)/, `${what}: the stopped turn is never $0.00`);
}
const stoppedRows = (seen: Set<string>) => getRequestTrace().filter(t => !seen.has(t.id)).map(t => t.status);
const traceIds = () => new Set(getRequestTrace().map(t => t.id));

/* ── Interact ── */
let held: any[] = [];
function mountChat(kind: 'claude' | 'kimi', charges: Charge[]) {
  const claude = kind === 'claude';
  const sender = claude ? makeClaudeSender({ runAppToolRef: { current: null } } as never) : undefined;
  const config = { model: claude ? 'claude-sonnet-5-6' : 'kimi-k3', systemPrompt: '', temperature: 1, maxTokens: 1000, webSearch: false, codeInterpreter: false, xSearch: false, memory: false } as any;
  function Fixture() {
    const [messages, setMessages] = useState<any[]>([]), [input, setInput] = useState('Tell me a long thing.');
    held = messages;
    return <ChatPage sessionKey={`c2-${kind}-${sent}`} apiKey="made-up-key" provider={claude ? 'anthropic' : 'kimi'} apiBase={claude ? '/anthropic/v1' : '/kimi'} config={config}
      messages={messages} setMessages={setMessages} input={input} setInput={setInput} sendFn={sender as never} onRunAppTool={undefined}
      onSpend={(usd, meta) => { charges.push({ usd, receipt: meta?.receipt, row: ledgerRows(meta?.taskClass ?? '', usd, meta?.receipt, claude ? 'claude' : 'kimi', claude ? 'anthropic' : 'kimi').ledgerId! }); }} />;
  }
  return <Fixture />;
}
const reply = () => held.filter(m => m.role === 'assistant').at(-1);

async function interact(kind: 'claude' | 'kimi', stop: boolean) {
  resetBetweenToolsLock(); mode = stop ? 'hang' : 'finish';
  const charges: Charge[] = [], before = sent, seen = traceIds();
  let r!: Root;
  await act(async () => { r = TestRenderer.create(mountChat(kind, charges)); });
  await press(r, 'Send (Enter)');
  await until('the partial text', r, () => reply()?.content.includes('PARTIAL ANSWER'));
  if (stop) await press(r, 'Stop generating');
  await until('the charge', r, () => charges.length);
  await until('the composer back', r, () => button(r, 'Send (Enter)'));
  await pause(40);
  assert.equal(sent - before, 1, `${kind}: one request`);
  return { r, charges, statuses: stoppedRows(seen) };
}

await provesAsync({ claim: undefined as never, id: 'v68813.s2.interact_stop_books_the_known_part', evidence: ['production-mount', 'production-callsite'], sourceRef: 'ChatPage Stop -> makeClaudeSender -> bookInterrupted' }, async () => {
  const { r, charges, statuses } = await interact('claude', true);
  assert.equal(charges.length, 1, 'onSpend exactly once for the stopped request');
  near(charges[0]!.usd, KNOWN, 'the amount booked is what Claude had counted');
  assert.equal(charges[0]!.receipt!.confidence, 'unknown');
  near(charges[0]!.receipt!.billing?.knownSubtotalUsd, KNOWN, 'receipt known subtotal');
  assert.equal(ledgerRow(charges[0]!.row).spendClassification, 'unknown', 'ledger row');
  holdsReceipt(reply(), charges[0]!.receipt!, 'Interact');
  near(reply().cost, KNOWN, 'message cost');
  assert.match(reply().content, /PARTIAL ANSWER/, 'what he saw is kept');
  assert.deepEqual(statuses, ['aborted']);
  honestReadout(r, /≥ \$0\.003 known/, 'Interact Claude');
  await act(async () => r.unmount());
});

await provesAsync({ claim: undefined as never, id: 'v68813.s2.interact_stop_with_no_count_says_unresolved', evidence: ['production-mount', 'production-callsite'], sourceRef: 'ChatPage Stop -> sendChatMessage -> bookInterrupted' }, async () => {
  const { r, charges, statuses } = await interact('kimi', true);
  assert.equal(charges.length, 1, 'onSpend exactly once, even with nothing counted');
  assert.equal(charges[0]!.receipt!.confidence, 'unknown');
  assert.equal(ledgerRow(charges[0]!.row).spendClassification, 'unknown', 'ledger row');
  assert.ok(reply().receipt, 'the message holds the receipt');
  assert.match(reply().content, /PARTIAL ANSWER/);
  assert.deepEqual(statuses, ['aborted']);
  honestReadout(r, /total unresolved/, 'Interact Kimi');
  await act(async () => r.unmount());
});

await provesAsync({ claim: undefined as never, id: 'v68813.s2.interact_finished_turn_is_booked_once', evidence: ['production-mount'], sourceRef: 'ChatPage onDone' }, async () => {
  const { r, charges } = await interact('claude', false);
  assert.equal(charges.length, 1, 'a finished turn is booked exactly once');
  near(charges[0]!.usd, WHOLE, 'whole price');
  assert.equal(charges[0]!.receipt!.confidence, 'derived');
  assert.equal(usageLines(r).length, 1);
  await act(async () => r.unmount());
});

/* ── Roundtable ── */
await ensureProjectsLoaded();
const speaker = makeRunRoundtableSpeaker({ apiKey: '', claudeKey: 'made-up-key', geminiKey: '', kimiKey: '', openaiKey: '', deepseekKey: '', zaiKey: '', alibabaKey: '', alibabaApiBase: '', mcpServers: [], pendingToolCalls: { current: [] }, xaiPriceFor: () => null } as never);
async function roundtable(stop: boolean) {
  resetBetweenToolsLock(); mode = stop ? 'hang' : 'finish';
  const model = 'claude-sonnet-5-6', p = newProject('C2 table');
  p.roundtable = { participants: ['anthropic'], models: { anthropic: model }, rounds: 1, spendCeiling: 5, spendPosture: { schema: 1, mode: 'advisory', targetUsd: 5, origin: 'user-selection', confirmedAt: 1 }, locaiSource: 'off' } as never;
  await saveProjects('compare', [p]);
  const charges: Charge[] = [], before = sent, seen = traceIds();
  let r!: Root;
  await act(async () => { r = TestRenderer.create(<RoundtableWorkspace connections={[]} available={['anthropic']} models={{ anthropic: [{ id: model, label: model }] }} runSpeaker={speaker}
    onSeatSpend={c => { const row = ledgerRows('roundtable', c.usd, c.receipt, 'compare', 'anthropic'); charges.push({ usd: c.usd, receipt: c.receipt, row: row.ledgerId! }); return row.id; }} />); });
  const box = await until('the composer', r, () => r.root.findAll(n => n.type === 'textarea' && n.props.placeholder?.startsWith('Put a question'))[0]);
  await act(async () => box.props.onChange({ target: { value: 'What should be fixed first?' } }));
  await press(r, 'Ask the room');
  await until('the partial text', r, () => streamed(r));
  if (stop) await press(r, '✕ Stop');
  await until('the charge', r, () => charges.length);
  await until('the composer back', r, () => button(r, 'Ask the room'));
  await pause(80);
  assert.equal(sent - before, 1, 'one request: nothing is retried or continued after Stop');
  const saved = (await loadProjects('compare'))[0]!;
  return { r, charges, statuses: stoppedRows(seen), turn: saved.chats[0]!.messages.filter((m: any) => m.role === 'assistant') as any[] };
}

await provesAsync({ claim: undefined as never, id: 'v68813.s2.roundtable_stop_books_the_seat', evidence: ['production-mount', 'production-callsite'], sourceRef: 'RoundtableWorkspace Stop -> makeRunRoundtableSpeaker -> bookEnded -> onSeatSpend' }, async () => {
  const { r, charges, statuses, turn } = await roundtable(true);
  assert.equal(charges.length, 1, 'onSeatSpend exactly once for the stopped seat');
  near(charges[0]!.usd, KNOWN, 'seat charge');
  assert.equal(charges[0]!.receipt!.confidence, 'unknown');
  assert.equal(ledgerRow(charges[0]!.row).spendClassification, 'unknown', 'ledger row');
  assert.equal(turn.length, 1, 'the stopped seat is committed');
  assert.match(turn[0].content, /PARTIAL ANSWER/, 'what he saw is kept');
  holdsReceipt(turn[0], charges[0]!.receipt!, 'Roundtable');
  near(turn[0].cost, KNOWN, 'saved cost');
  assert.deepEqual(statuses, ['aborted']);
  honestReadout(r, /≥ \$0\.003 known/, 'Roundtable');
  /* The table's own spend panel: the known part is in, and the rest is still counted against the target as unresolved. */
  await until('the unresolved amount in the spend panel', r, () => /Known \$0\.00[1-9]/.test(page(r)) && /Bounded unresolved \$0\.(?!00 )\d+/.test(page(r)));
  await act(async () => r.unmount());
});

await provesAsync({ claim: undefined as never, id: 'v68813.s2.roundtable_finished_turn_is_booked_once', evidence: ['production-mount'], sourceRef: 'RoundtableWorkspace seat commit' }, async () => {
  const { r, charges, turn } = await roundtable(false);
  assert.equal(charges.length, 1, 'a finished seat is booked exactly once');
  near(charges[0]!.usd, WHOLE, 'whole price');
  assert.equal(turn.length, 1);
  await act(async () => r.unmount());
});

/* ── Projects ── */
await provesAsync({ claim: undefined as never, id: 'v68813.s2.projects_stop_books_the_turn', evidence: ['production-mount', 'production-callsite'], sourceRef: 'ProjectWorkspace Stop -> makeClaudeProjectSender -> bookUsage -> onSpend' }, async () => {
  resetBetweenToolsLock(); mode = 'hang';
  const model = 'claude-sonnet-5-6', p = newProject('C2 project'); p.chats[0]!.model = model; setProjects([p]);
  const charges: Charge[] = [], before = sent, seen = traceIds();
  const onSend = makeClaudeProjectSender({ claudeKey: 'made-up-key', mcpServers: [] });
  let r!: Root;
  await act(async () => { r = TestRenderer.create(<ProjectWorkspace provider={'claude' as never} accent="#888" models={[{ id: model, label: model }]} onSend={onSend}
    onSpend={(usd, meta) => { charges.push({ usd, receipt: meta?.receipt, row: ledgerRows('project-turn', usd, meta?.receipt, 'projects', 'anthropic').ledgerId! }); }} />); });
  const box = await until('the composer', r, () => r.root.findAll(n => n.type === 'textarea' && (n.props.placeholder?.includes('message') || n.props.rows === 1))[0]);
  await act(async () => box.props.onChange({ target: { value: 'Tell me a long thing.' } }));
  await press(r, 'Send');
  const messages = () => (getProjects().find(x => x.id === p.id)?.chats[0]?.messages ?? []) as any[];
  await until('the partial text', r, () => streamed(r));
  await press(r, '✕ Stop');
  await until('the charge', r, () => charges.length);
  await until('the composer back', r, () => button(r, 'Send'));
  await pause(60);
  assert.equal(sent - before, 1);
  assert.equal(charges.length, 1, 'onSpend exactly once');
  near(charges[0]!.usd, KNOWN, 'project charge');
  assert.equal(ledgerRow(charges[0]!.row).spendClassification, 'unknown', 'ledger row');
  const turn = messages().filter(m => m.role === 'assistant');
  assert.equal(turn.length, 1);
  assert.match(turn[0].content, /PARTIAL ANSWER/);
  holdsReceipt(turn[0], charges[0]!.receipt!, 'Projects');
  near(turn[0].cost, KNOWN, 'saved cost');
  assert.deepEqual(stoppedRows(seen), ['aborted']);
  honestReadout(r, /≥ \$0\.003 known/, 'Projects');
  assert.match(page(r), /Project \$0\.003/, 'the project total took the known amount');
  await act(async () => r.unmount());
});

finishEvidenceSuite('v6.8.8.13 s2 Gate C2: a stopped turn is booked (Interact, Roundtable, Projects)');
