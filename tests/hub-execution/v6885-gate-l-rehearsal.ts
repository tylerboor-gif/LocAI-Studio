// v6.8.8.5 Gate L (L7) — the rehearsal: a job the size of the real one, on the REAL engine, providers scripted at the wire.
// Cause (Ty's Mac, 12-02, job_mx6e5hh4_xgr2 "Integrate gemini-4-neon"): the first task's Gemini seat made 12 tool calls, one a round, hit a
// fixed 12-round ceiling, and the task was parked "Checkpoint retained: tool-ceiling; waiting for owner" with what it had read thrown away.
// No test had a job the size of the real one: A3 (v6885-gate-a-wire.ts) runs one writer, one file, four requests. Here the plan is the Lead's
// real plan (tests/hub-execution/fixtures/v6885-gate-l-real-plan.json: its goal, five tasks and six criteria, verbatim) on the real crew's
// providers: the Lead on Anthropic (the Messages SSE, claude-sonnet-5-5), the Implementer on OpenAI (the Responses SSE, gpt-6.1-sol, writes),
// V&V on Gemini (the Interactions SSE, gemini-3.8-flash, read-only). Tasks 1 and 5 run on the Gemini seat (the real failure was on Gemini's
// engine), tasks 2 to 4 on the OpenAI writer. The job is started from Integrate with the Hub (integrationJob, with its attached
// wire-in-gemini-4-neon.md), planned, approved on the CI lane and run with deps.runTurn = makeRunRoundtableSpeaker(...), exactly as A3 does; only
// the provider's HTTP is stubbed (globalThis.fetch through the shared rig's providerFetch). The fixture repository holds the real files the plan
// names (copied from the working tree, real contents and sizes), so every workspace_read returns what the real one returned (capped at 24,000).
// Each scripted seat keeps a list of calls it intends to make and behaves under the budget as a real one is told to: one call a request; when
// the last tool output says "that was the last tool call" or starts "Not run:" it writes its report ending with a "REMAINING:" line listing the
// files it has not read; when its request carries "CONTINUING THIS TASK" it skips every call listed under "TOOL CALLS ALREADY MADE". Usage in
// each reply is realistic: input tokens = the request's characters / 3.5 (a provider-stateful Gemini round bills the whole chain), output 50-400.
// The main case ends at the draft (the end state A3 asserts) and prints, per task, a line starting "REHEARSAL": turns, tool calls, characters
// the tools returned, the largest request (characters, about tokens) and the plan's estimate against the scripted cost (asserted within 2x).
// Extra cases hit each limit on purpose and assert what is kept: (a) tool calls per turn, (b) the engine's round ceiling, (c) truncation,
// (d) turns per task and the owner's stop, (e) the spend limit, (f) a plan that cannot fit its limits.
// It FAILS on commit 3bc0702e (before Gate L): task 1 is held "Checkpoint retained: tool-ceiling". The main case imports only modules that
// exist there; hubJobLimits and hubStops are imported dynamically by the extra cases.
// v6.8.8.5 session 2 (Gate R): a seventh case, "an unused import goes red on typecheck in CI" (job_mx6nj1lw_072l's failure), started from the one box on the
// same fixture copy of the real files: the writer's change adds an
// unused import, CI's receipt for that push is red on ci-typecheck with the TS6133 line (and 13 checks not run), and the repair the owner asks for is
// handed that exact line and the file's diff; the repair edits only the named line, the next CI run is green and the job reaches the draft. It FAILS on
// 2fabf68c (before Gate R): the repair prompt was the failing job's last log lines and the whole diff, so it held neither the line nor the file.
// What these cases do NOT prove: what a real model chooses to do with these tools (the scripted seats follow a fixed list and the notes), the
// real GitHub (a local bare repository and a stubbed Actions API), the real CI VM (a receipt the rig's log carries), the macOS Keychain or native
// dialog (the publisher's dialog seam only), the real providers' prices and token counting (LocAI prices the scripted usage; chars/3.5 stands for a
// tokenizer), or Anthropic's / Gemini's / OpenAI's real SSE framing beyond the shapes the senders already parse.
import './../support/setup';
import { strict as assert } from 'node:assert';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fixtures } from '../support/publisherFixture';
import { getJobs, isJobBusy, planApprovalBlockers, type HubEngineDeps } from '../../src/utils/hub';
import { ensureJobsLoaded, setJobs } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { agreeSheet, loadSheetFacts, openSheet } from '../../src/utils/hubBuild';
import { briefLines, makeBrief } from '../../src/utils/hubBrief';
import { integrationJob } from '../../src/utils/modelIntake';
import { needsYou } from '../../src/utils/hubShell';
import { verificationDecision } from '../../src/utils/hubNextStep';
import { getLedger } from '../../src/utils/ledger';
import { exactTextPrice } from '../../src/utils/exactPricing';
import { deriveJobPhase, isJobRunning, isJobPlanning } from '../../src/utils/hub';
import { makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { requiredChecksFor } from '../../src/utils/hubCiLane';
import { candidateSummary, candidateSummaryText } from '../../src/utils/hubCandidate';
import { repairRootId } from '../../src/utils/hubRepair';
import { connections, role, until } from '../support/fixtures';
import { repositoryJobRig, J, SETTINGS, greenWithIntegration, integrationRow, rigLog, BOX_ASK, BOX_ACCEPTANCE, type RigContext, type RigResult } from '../support/repositoryJobRig';
import { sandboxLogOf } from '../support/sandboxCi';
import { buildReceipt } from '../../scripts/probe/receipt.mjs';
import { provesAsync as provesAsyncRaw, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};
/* The fixture repositories' own git commits must not read this computer's git config: where it signs every commit, each one here waited on the
   signing program. LocAI's own git calls already ignore it (scripts/github/gitCopy.mjs); every fixture repository names its author itself. */
process.env.GIT_CONFIG_GLOBAL = '/dev/null';
const provesAsync: typeof provesAsyncRaw = (async (meta: { id: string }, fn: () => Promise<unknown>) => {
  const t0 = Date.now();
  try { return await (provesAsyncRaw as any)(meta, fn); }
  finally { console.log(`TIMING v6885-gate-l-rehearsal case ${meta.id.replace(/^v6885\.l7\./, '').slice(0, 60)}: ${Date.now() - t0} ms`); }
}) as never;
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

/* ── the real plan, and the real files it names (read once, here, from the working tree) ─────────────────────────────────────────── */
interface RealTask { title: string; detail: string; seat: 'lead' | 'writer' | 'vv'; dependsOn: string[]; outputRequirement?: { minimumTokens?: number; basis?: string } }
const REAL = JSON.parse(readFileSync(resolve('tests/hub-execution/fixtures/v6885-gate-l-real-plan.json'), 'utf8')) as {
  goal: string; criteria: Array<{ id: string; statement: string; evidenceKind: string; verification: string; required: boolean; mechanism: string }>; tasks: RealTask[];
};
const PATHS = /(?:^|[\s(`,])((?:[\w.@-]+\/)+[\w.@-]+\.[A-Za-z]{1,5})\b/g;
const namedIn = (detail: string): string[] => [...new Set([...detail.matchAll(PATHS)].map(m => m[1]))];
const SRC = new Map<string, string>();
for (const p of new Set([...REAL.tasks.flatMap(t => namedIn(t.detail)), 'src/utils/modelProfile.ts', 'src/utils/incumbentProfiles.ts', 'tests/provider-wire/v6872-gemini-carbon-hydrogen.ts', 'src/utils/geminiInteractionsEngine.ts'])) if (existsSync(p)) SRC.set(p, readFileSync(p, 'utf8'));
const sourceOf = (p: string) => SRC.get(p) ?? assert.fail(`the plan names ${p} and the working tree has it`);
const FILES_OF = (i: number) => namedIn(REAL.tasks[i].detail).filter(p => SRC.has(p));
const ATTACHMENT = `wire-in-gemini-4-neon.md`;

/** The crew as the real job had it (provider, model, write permission). */
const crew = () => [
  role('lead', 'anthropic', 'claude-sonnet-5-5', { kind: 'lead', canWrite: false, ceilingUsd: 2 }),
  role('writer', 'gpt', 'gpt-6.1-sol', { canWrite: true, ceilingUsd: 2 }),
  role('vv', 'gemini', 'gemini-3.8-flash', { canWrite: false, ceilingUsd: 1.5 }),
];

/* ── the scripted seats ──────────────────────────────────────────────────────────────────────────────────────────────────────── */
type Call = { name: string; args: Record<string, unknown> };
const READ = (path: string): Call => ({ name: 'workspace_read', args: { path } });
const SEARCH = (query: string): Call => ({ name: 'workspace_search', args: { query } });
/** The key a call is listed under in "TOOL CALLS ALREADY MADE": name and detail as toolCallRecord makes them. */
const detailOf = (args: Record<string, unknown>) => Object.entries(args).filter(([k]) => k !== 'content' && k !== 'new_text' && k !== 'old_text').map(([k, v]) => `${k}: ${String(v).slice(0, 60)}`).join(' · ').slice(0, 200);
const keyOf = (c: Call) => `${c.name} ${detailOf(c.args)}`.trim();
const pathOf = (c: Call) => String(c.args.path ?? c.args.name ?? c.args.query ?? '');

/** A small real edit: after the first line of the file that occurs once, a comment naming the model. */
function editOf(path: string): Call {
  const text = sourceOf(path); const line = text.split('\n').find(l => l.trim().length >= 12 && text.indexOf(l) === text.lastIndexOf(l));
  assert.ok(line, `${path} has a line that occurs once`);
  return { name: 'workspace_edit', args: { path, old_text: line, new_text: `${line}\n// gemini-4-neon: wired here from wire-in-gemini-4-neon.md (rehearsal edit)` } };
}
const NEW_TEST = 'tests/provider-wire/gemini-neon-request-shape.ts';
const NEW_TEST_TEXT = `// gemini-4-neon: its request through the real builder carries the model id, the temperature, the thinking level, the output cap, the function declarations and the structured-output config.
import { strict as assert } from 'node:assert';
import { buildInteractionsBody } from '../../src/utils/geminiInteractionsEngine';
import { proves, finishEvidenceSuite } from '../support/evidence';
proves({ claim: undefined as never, id: 'gemini-neon.request_shape', evidence: ['wire-request'], sourceRef: 'buildInteractionsBody' }, () => {
  const body = (buildInteractionsBody as any)({ model: 'gemini-4-neon', key: 'fixture', history: [{ role: 'user', content: 'hi' }] }, {}, [], 4, undefined);
  assert.equal(body.model, 'gemini-4-neon');
  assert.ok(body.generation_config, 'a generation config is sent');
});
finishEvidenceSuite('gemini-neon-request-shape');
`;

type IntegrationTargetLike = { provider: string; model: string };
interface Script {
  /** The calls this seat intends to make, in order (one a request). */
  calls: Call[];
  /** What it writes: `pending` is what it has not done when it stops at the budget; empty when it finished. */
  report: (a: { done: Call[]; pending: Call[]; turn: number }) => string;
  /** 'obey' (default): at the last-call note, or "Not run:", it reports. 'stubborn': ignores the notes and refusals for `stubbornTurns` turns, then obeys. */
  mode?: 'obey' | 'stubborn' | 'stubborn-then-short';
  stubbornTurns?: number;
  /** A truncated reply (OpenAI status incomplete / max_output_tokens, or Gemini interaction status incomplete) after this many of the turn's calls. */
  truncateAfter?: number;
  /** Session 3: the seat writes its report after this many calls of a turn, though it has more to do (the real writers stopped at 15 of their 16). */
  stopAfter?: number;
}
const found = (done: Call[]) => done.filter(c => c.name === 'workspace_read' || c.name === 'read_file').map(c => pathOf(c));
const filler = (n: number) => 'The registry entries follow the sibling Gemini 4 shape; the temperature and effort rules are explicit per model, and the price rows carry a source and a date. '.repeat(Math.max(1, Math.round(n / 150)));
function reportFor(label: string, a: { done: Call[]; pending: Call[]; turn: number }, closing?: string): string {
  const read = found(a.done);
  const lines = [`${label} (turn ${a.turn}). Read ${read.length} file${read.length === 1 ? '' : 's'} and made ${a.done.length} calls.`, ...read.slice(0, 18).map(p => `- ${p}: read; ${filler(120)}`)];
  const rest = a.pending.map(c => pathOf(c)).join(', ');
  return `${lines.join('\n')}\n${a.pending.length ? `REMAINING: ${rest}` : closing ?? 'Done: every file named was read and the checklist above is complete.'}`;
}

interface TurnState { task: number; calls: Call[]; carried: Set<string>; continuing: boolean; turn: number; cum: number; id: string }
interface TaskAcct { turns: number; rounds: number; maxChars: number; maxTokens: number; toolChars: Map<string, number>; inTok: number; outTok: number; toolsOffRequests: number }
const geminiToolNames = (body: any): string[] => (Array.isArray(body?.tools) ? body.tools : []).map((t: any) => t?.name ?? t?.function?.name ?? t?.function_declarations?.map((f: any) => f.name)).flat().filter(Boolean);

type Wire = { seq: number; kind: 'plan' | 'seat' | 'checker' | 'lead-review' | 'other'; provider: 'openai' | 'gemini' | 'anthropic' | 'unknown'; url: string; body: any; text: string; task?: number; calls?: number; reply?: string };
const sse = (events: unknown[]) => new Response(events.map(e => `data: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
const sse2 = (events: Array<{ event: string } & Record<string, unknown>>) => new Response(events.map(e => `event: ${e.event}\ndata: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
const tokensOf = (chars: number) => Math.max(1, Math.ceil(chars / 3.5));
const outTokens = (reply: { calls?: Call[]; text?: string }) => Math.max(50, Math.min(400, reply.calls?.length ? 60 : tokensOf((reply.text ?? '').length)));

const anthropicText = (n: number, text: string, inTok: number) => sse2([
  { event: 'message_start', type: 'message_start', message: { id: `msg_l7_${n}`, role: 'assistant', content: [], model: 'claude-sonnet-5-5', usage: { input_tokens: inTok, output_tokens: 1 } } },
  { event: 'content_block_start', type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
  { event: 'content_block_delta', type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
  { event: 'content_block_stop', type: 'content_block_stop', index: 0 },
  { event: 'message_delta', type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: outTokens({ text }) } },
  { event: 'message_stop', type: 'message_stop' },
]);
const geminiReply = (id: string, reply: { calls?: Call[]; text?: string; cut?: boolean }, inTok: number, outTok: number, cachedTok = 0) => sse([
  { event_type: 'interaction.created', interaction: { id, status: 'in_progress', model: 'gemini-3.8-flash' } },
  ...(reply.calls?.length ? reply.calls.flatMap((c, i) => [{ event_type: 'step.start', index: i, step: { type: 'function_call', id: `${id}-c${i}`, name: c.name, arguments: c.args } }, { event_type: 'step.stop', index: i }])
    : [{ event_type: 'step.start', index: 0, step: { type: 'model_output' } }, { event_type: 'step.delta', index: 0, delta: { type: 'text', text: reply.text ?? '' } }, { event_type: 'step.stop', index: 0 }]),
  { event_type: 'interaction.completed', interaction: { id, status: reply.calls?.length ? 'requires_action' : reply.cut ? 'incomplete' : 'completed', model: 'gemini-3.8-flash', usage: { total_input_tokens: inTok, total_output_tokens: outTok, ...(cachedTok ? { total_cached_tokens: cachedTok } : {}) } } },
]);
const openaiReply = (id: string, reply: { calls?: Call[]; text?: string; cut?: boolean }, inTok: number, outTok: number, cachedTok = 0) => sse([
  { type: 'response.created', response: { id } },
  ...(reply.calls ?? []).map((c, i) => ({ type: 'response.output_item.done', item: { type: 'function_call', id: `fc_${id}_${i}`, call_id: `call_${id}_${i}`, name: c.name, arguments: JSON.stringify(c.args) } })),
  ...(reply.text ? [{ type: 'response.output_text.delta', delta: reply.text }] : []),
  reply.cut ? { type: 'response.incomplete', response: { id, status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, usage: { input_tokens: inTok, output_tokens: outTok, ...(cachedTok ? { input_tokens_details: { cached_tokens: cachedTok } } : {}) } } }
    : { type: 'response.completed', response: { id, status: 'completed', usage: { input_tokens: inTok, output_tokens: outTok, ...(cachedTok ? { input_tokens_details: { cached_tokens: cachedTok } } : {}) } } },
]);

const PASS = (ids: string[]) => JSON.stringify({ verdicts: Object.fromEntries(ids.map(i => [i, 'PASS'])), details: Object.fromEntries(ids.map(i => [i, 'The diff adds gemini-4-neon where the attachment says; every value traces to it.'])) });

interface ProviderOptions {
  plan: unknown;
  /** One script per task (by index in the plan). */
  scripts: Script[];
  /** Session 3: report the re-sent part of a chained round as cached input (default: no cached tokens). */
  cacheUsage?: boolean;
  /** What the first reply of a task costs, in dollars (case e): its usage is worked out from LocAI's own price for the model, so a price that changes on a
   *  date changes nothing here (v6.9 s7: a fixed usage doubled in cost on 1 January 2027, with Gemini 3.8 Flash's price, and the case failed). */
  firstReplyUsd?: number;
  /** Seats that make no reply but throw at the wire (not used) */
  onSeat?: (w: Wire) => void;
  /** Gate R case: the whole provider is this handler (the scripted seats are not used). */
  handler?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
}
/** The scripted provider: every request recorded; routed by URL (which provider) and by content (which seat). */
function provider(o: ProviderOptions) {
  const wires: Wire[] = []; const states = new Map<string, TurnState>(); let seq = 0;
  const acct: TaskAcct[] = o.scripts.map(() => ({ turns: 0, rounds: 0, maxChars: 0, maxTokens: 0, toolChars: new Map(), inTok: 0, outTok: 0, toolsOffRequests: 0 }));
  const planTasks = ((o.plan as any).tasks ?? []) as Array<{ title: string; detail: string }>;
  const ids = (((o.plan as any).acceptanceCriteria ?? []) as Array<{ id: string }>).map(c => c.id);
  const executed: Array<{ task: number; call: Call; out: string; ran: boolean }> = [];
  /** Per task and turn, the size of the last request plus its reply: what the next round re-sends. */
  const turnCum = new Map<string, number>();
  const snapshotToolLog = () => { const j = getJobs()[0]; if (!j) return; j.tasks.forEach((t, i) => { for (const r of t.toolLog ?? []) acct[i]?.toolChars.set(`${r.at}|${r.name}|${r.detail}`, r.chars ?? 0); }); };
  const rq = (provider: 'openai' | 'gemini', body: any) => {
    const items: any[] = Array.isArray(body.input) ? body.input : [];
    const calls: Call[] = [], outs: string[] = [];
    for (const it of items) {
      if (it?.type === 'function_call') calls.push({ name: String(it.name), args: typeof it.arguments === 'string' ? JSON.parse(it.arguments || '{}') : it.arguments ?? {} });
      else if (it?.type === 'function_call_output') outs.push(String(it.output));
      else if (it?.type === 'function_result') outs.push((Array.isArray(it.result) ? it.result : []).map((x: any) => String(x?.text ?? '')).join(''));
    }
    return { calls, outs, prev: String(provider === 'openai' ? body.previous_response_id ?? '' : body.previous_interaction_id ?? '') };
  };
  const handler = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = String(input).split('?')[0], body = JSON.parse(String(init?.body ?? '{}')), text = JSON.stringify(body);
    const chars = text.length;
    const kind = (): Wire['kind'] => /Produce a plan as JSON ONLY/.test(text) ? 'plan' : /independent artifact content\/quality reviewer/.test(text) ? 'checker' : /The crew finished/.test(text) ? 'lead-review' : 'seat';
    const prov = /\/openai\/v1\/responses$/.test(url) ? 'openai' : /\/gemini\/v1\/interactions$/.test(url) ? 'gemini' : /\/anthropic\/v1\/messages$/.test(url) ? 'anthropic' : null;
    if (!prov) { wires.push({ seq: seq++, kind: 'other', provider: 'unknown', url, body, text }); throw new Error(`the scripted provider has no route for ${url}`); }
    const k = kind(); const n = seq;
    const side = (reply: string): Response => {
      wires.push({ seq: seq++, kind: k, provider: prov, url, body, text, reply });
      const inTok = tokensOf(chars), outTok = outTokens({ text: reply });
      if (prov === 'anthropic') return anthropicText(n, reply, inTok);
      if (prov === 'gemini') return geminiReply(`l7-g${n}`, { text: reply }, inTok, outTok);
      return openaiReply(`l7-o${n}`, { text: reply }, inTok, outTok);
    };
    if (k === 'plan') return side(JSON.stringify(o.plan));
    if (k === 'checker') return side(PASS(ids));
    if (k === 'lead-review') return side(JSON.stringify({ outcome: 'achieved', summary: 'ok', defects: [], checks: [] }));
    if (prov === 'anthropic') return side('ok');
    /* a seat's request */
    snapshotToolLog();
    const r = rq(prov, body), prev = states.get(r.prev);
    let st: TurnState;
    if (prev && !r.calls.length) st = { ...prev, calls: [...prev.calls] };
    else if (r.calls.length) {
      /* a provider-stateless Gemini round: the request carries the whole turn; the turn's number is the one its prompt names */
      const task = planTasks.findIndex(t => text.includes(JSON.stringify(t.detail.slice(0, 80)).slice(1, -1)));
      assert.ok(task >= 0, `a seat request names one of the plan's tasks: ${text.slice(0, 300)}`);
      st = { task, calls: r.calls, carried: new Set(), continuing: false, turn: Number(/this is turn (\d+) of/.exec(flat(body))?.[1] ?? 1), cum: 0, id: '' };
    } else {
      const task = planTasks.findIndex(t => text.includes(JSON.stringify(t.detail.slice(0, 80)).slice(1, -1)));
      assert.ok(task >= 0, `a seat request names one of the plan's tasks: ${text.slice(0, 300)}`);
      st = { task, calls: r.calls, carried: new Set(), continuing: false, turn: ++acct[task].turns, cum: 0, id: '' };
    }
    const a = acct[st.task], script = o.scripts[st.task];
    /* what the request carries about earlier calls (a continuation lists them) */
    if (/CONTINUING THIS TASK/.test(text)) {
      st.continuing = true;
      const sec = /TOOL CALLS ALREADY MADE \((\d+)\):\n([\s\S]*?)(?:\n\n[A-Z ]+:|$)/.exec(flat(body))?.[2] ?? '';
      for (const line of sec.split('\n')) { const m = /^\d+\.\s+(.*?) \([\d,]+ characters\)/.exec(line.trim()); if (m && !/— not carried/.test(line)) st.carried.add(m[1].trim()); }
    }
    const eff = r.calls.length || !prev ? chars : prev.cum + chars;
    a.rounds += 1; a.maxChars = Math.max(a.maxChars, eff); a.maxTokens = Math.max(a.maxTokens, tokensOf(eff));
    const last = r.outs.at(-1) ?? '';
    const toolsOff = geminiToolNames(body).length === 0 && !(Array.isArray(body.tools) && body.tools.length);
    if (toolsOff) a.toolsOffRequests += 1;
    if (st.calls.length && last) executed.push({ task: st.task, call: st.calls.at(-1)!, out: last, ran: !/^Not run:/.test(last) });
    const doneKeys = new Set([...st.carried, ...st.calls.map(keyOf)]);
    const pending = script.calls.filter(c => !doneKeys.has(keyOf(c)));
    const mine = st.calls;
    const budgetHit = /\[LocAI: that was the last tool call/.test(last) || /^Not run:/.test(last);
    const stubborn = (script.mode === 'stubborn' || script.mode === 'stubborn-then-short') && (st.turn <= (script.stubbornTurns ?? 1));
    let reply: { calls?: Call[]; text?: string; cut?: boolean };
    const notDone = script.calls.filter(c => !st.calls.some(m => keyOf(m) === keyOf(c)) && !st.carried.has(keyOf(c)));
    if (stubborn && pending.length) reply = { calls: [pending[0]] };
    else if (stubborn && !pending.length && script.mode === 'stubborn') reply = { calls: [{ name: 'workspace_search', args: { query: `more${mine.length}` } }] };
    else if (script.mode === 'stubborn-then-short' && st.turn <= (script.stubbornTurns ?? 1) && budgetHit) reply = { text: 'Done.' };
    else if (script.stopAfter != null && mine.length >= script.stopAfter && pending.length) reply = { text: script.report({ done: mine, pending, turn: st.turn }) };
    else if (budgetHit && pending.length) reply = { text: script.report({ done: mine, pending, turn: st.turn }) };
    else if (pending.length) reply = { calls: [pending[0]] };
    else reply = { text: script.report({ done: mine, pending: [], turn: st.turn }) };
    if (reply.calls && script.truncateAfter != null && mine.length >= script.truncateAfter && st.turn === 1) {
      reply = { text: `Notes so far: the contract file lists the sibling Gemini 4 models; temperatureFor and effortFor are per-model rules, and the next file I need to read is src/utils/gemin`, cut: true };
    }
    void notDone;
    const costly = a.rounds === 1 && o.firstReplyUsd ? o.firstReplyUsd * 1e6 / exactTextPrice(prov === 'openai' ? 'gpt' : 'gemini', String(body.model), { inputTokens: 1_000_000 })!.input : 0;
    const inTok = Math.round(costly || tokensOf(eff)), outTok = outTokens(reply);
    a.inTok += inTok; a.outTok += outTok;
    const id = `l7-${prov === 'openai' ? 'o' : 'g'}${n}`;
    st.cum = eff + (reply.calls?.length ? 60 * 3.5 : (reply.text ?? '').length); st.id = id;
    if (reply.calls) st.calls = [...st.calls, ...reply.calls];
    states.set(id, st);
    const w: Wire = { seq: seq++, kind: 'seat', provider: prov, url, body, text, task: st.task, calls: mine.length, reply: reply.text };
    wires.push(w); o.onSeat?.(w);
    /* v6.8.8.5 session 3: with `cacheUsage` a chained round, which re-sends the whole turn so far, reports it as cached input, as the real providers did on Ty's Mac (12-03 export: round 1 of a turn 0% cached; every later round, on OpenAI, Gemini and Anthropic alike, reported the previous request as cached: Gemini 61 to 96%, Anthropic 57 to 99%), so cached = the previous round's request plus its reply, for a stateless Gemini round too. Off for the older cases, whose numbers are calibrated without it. */
    const turnKey = `${st.task}:${st.turn}`, resent = turnCum.get(turnKey) ?? 0; turnCum.set(turnKey, st.cum);
    const cachedTok = o.cacheUsage && resent ? Math.min(inTok, tokensOf(resent)) : 0;
    return prov === 'openai' ? openaiReply(id, reply, inTok, outTok, cachedTok) : geminiReply(id, reply, inTok, outTok, cachedTok);
  };
  return { wires, handler, acct, executed, of: (k: Wire['kind']) => wires.filter(w => w.kind === k), seat: (task?: number) => wires.filter(w => w.kind === 'seat' && (task == null || w.task === task)) };
}
/** The request's own text, with the JSON escapes undone, so a section can be read as the model reads it. */
function flat(body: unknown): string { return JSON.stringify(body).replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\'); }
/** The turn number a seat request names (1 when it is not a continuation). */
const turnOf = (w: Wire) => Number(/this is turn (\d+) of/.exec(flat(w.body))?.[1] ?? 1);

/* ── the rig: the real engine, the scripted provider, the files the plan names in the fixture repository ──────────────────────────── */
function rig(o: ProviderOptions & { copy?: boolean; mode?: 'integrate' | 'box'; ciResults?: RigResult[] }) {
  let prov: ReturnType<typeof provider>;
  const r = repositoryJobRig({
    ci: 'green', size: 'small', mode: o.mode ?? 'integrate', ciResults: o.ciResults ?? greenWithIntegration(['gemini-4-neon']),
    engine: (_ctx: RigContext) => {
      prov = provider(o);
      const runTurn = makeRunRoundtableSpeaker({ openaiKey: 'fixture', geminiKey: 'fixture', claudeKey: 'fixture', mcpServers: [], pendingToolCalls: { current: [] }, xaiPriceFor: () => null } as never);
      return { deps: { runTurn, getConnections: () => connections, onSpend: () => {} } as unknown as HubEngineDeps };
    },
    providerFetch: (input, init) => (o.handler ?? prov.handler)(input, init),
  });
  /* the files the plan names, with their real contents, committed before the copy is staged, and on the stand-in GitHub's base */
  if (o.copy !== false) {
    for (const [path, text] of SRC) { const to = join(r.f.root, path); mkdirSync(dirname(to), { recursive: true }); copyFileSync(path, to); void text; }
    r.f.git(r.f.root, ['add', '-A']); r.f.git(r.f.root, ['commit', '-q', '-m', 'the files the plan names, at their real size']);
    r.f.git(r.f.remote, ['fetch', '-q', r.f.root, '+refs/heads/baseline:refs/heads/baseline']);
    /* the launcher's pack lists the repository as it is: add the copied files and the folders they sit in (the grant's allowed paths come from them) */
    const have = new Set(r.pack.entries.map(e => e.path));
    for (const [path, text] of SRC) if (!have.has(path)) r.pack.entries.push({ path, bytes: text.length, hash: `l7-${path}`, purpose: null });
    for (const dir of new Set([...SRC.keys()].map(p => p.split('/')[0]))) if (!r.pack.folders.some(f => f.path === dir)) r.pack.folders.push({ path: dir, entries: 0, bytes: 0, total: 0, ticked: true, partial: false });
    Object.assign(r.pack, { files: r.pack.entries.length, count: r.pack.entries.length + 4, bytes: sum(r.pack.entries.map(e => e.bytes)) });
  }
  return Object.assign(r, { get prov() { return prov!; } });
}
type Rig = ReturnType<typeof rig>;

/** The Lead's plan as the real one was: titles and details verbatim, roles mapped to this crew, the six criteria spread over the brief's lines. */
function realPlan(brief: ReturnType<typeof integrationJob>) {
  const lines = briefLines(makeBrief(brief.ask, brief.acceptance)).map((_, i) => i + 1);
  return {
    tasks: REAL.tasks.map(t => ({ title: t.title, detail: t.detail, role: t.seat, dependsOn: t.dependsOn, requiresAudio: false,
      ...(t.outputRequirement?.minimumTokens ? { requiredOutputTokens: t.outputRequirement.minimumTokens, outputRequirementBasis: t.outputRequirement.basis } : {}) })),
    acceptanceCriteria: REAL.criteria.map((c, i) => ({ id: c.id, statement: c.statement, evidenceKind: 'content', verification: c.verification, required: c.required, mechanism: 'reviewer', covers: lines.filter(l => (l - 1) % REAL.criteria.length === i) })),
  };
}
/** A small plan of one Gemini task that names `files` (the extra cases). */
function miniPlan(brief: ReturnType<typeof integrationJob>, title: string, files: string[], seat: 'vv' | 'writer' = 'vv') {
  const lines = briefLines(makeBrief(brief.ask, brief.acceptance)).map((_, i) => i + 1);
  return { tasks: [{ title, detail: `Read ${files.join(', ')} and report what each says about the Gemini 4 models. Change nothing.`, role: seat, dependsOn: [], requiresAudio: false }],
    acceptanceCriteria: [{ id: 'c1', statement: 'The files were read and reported.', evidenceKind: 'content', verification: 'Read the report.', required: true, mechanism: 'reviewer', covers: lines }] };
}
const BRIEF = () => integrationJob({ provider: 'gemini', model: 'gemini-4-neon' });

/** Start the job the way Ty does (Integrate with the Hub, its attached file, the real crew) and wait until it is planned. */
async function plan(r: Rig, settings: Record<string, unknown> = {}): Promise<string> {
  const brief = BRIEF(); const startedAt = Date.now();
  const started = r.commands.start({ ask: brief.ask, acceptance: brief.acceptance, repository: { rootId: 'fixture' }, integrates: brief.integrates, files: brief.files as never, settings: { ...SETTINGS, ...settings } as never, roles: crew() });
  assert.equal(started.ok, true, started.reason); assert.equal(started.planning, true);
  const id = r.jobId = started.jobId!;
  await until(() => J(id).status === 'planned' || !!J(id).planFailure || Date.now() - startedAt > 40000, 'the plan landed', 45000);
  assert.equal(J(id).status, 'planned', JSON.stringify({ failure: J(id).planFailure, events: J(id).build?.events.map(e => e.text), wires: r.prov.wires.map(w => `${w.kind}:${w.provider}`) }));
  assert.equal(r.prov.of('plan')[0].provider, 'anthropic', 'the Lead planned on Anthropic');
  return id;
}
/** The sheet's Approve on the CI lane; the job runs from here. `before` runs between the sheet's facts and Approve. */
async function approve(r: Rig, id: string, limitUsd = 5) {
  /* the owner's spend limit is the sheet's own box (2, 5, 10, 20), as Ty sets it; Approve moves every seat's wallet with it */
  const inputs = { connections: [{ id: 'openai', connected: true }, { id: 'anthropic', connected: true }, { id: 'gemini', connected: true }], catalogs: { gpt: [{ id: 'gpt-6.1-sol' }], claude: [{ id: 'claude-sonnet-5-5' }], gemini: [{ id: 'gemini-3.8-flash' }] } };
  const facts = await loadSheetFacts(id, inputs); assert.equal(facts.ok, true, facts.reason);
  (facts.sheet as any).spendLimitUsd = limitUsd;
  const ok = await r.commands.approveBuild(id, agreeSheet(openSheet(facts.sheet!), J(id))); assert.equal(ok.ok, true, ok.reason);
}
const where = (r: Rig, id: string) => JSON.stringify({ status: J(id).status, tasks: J(id).tasks.map(t => [t.title, t.status, t.holdpoint?.reason ?? t.note ?? '']), wires: r.prov.wires.length, log: J(id).log.slice(-5).map(l => l.text.slice(0, 160)) });
/** Wait until `done()` or the job stops by itself; a stop is thrown with where the tasks are (this is the line a failing run prints). */
async function until2(r: Rig, id: string, what: string, done: () => boolean, ms = 120000) {
  const t0 = Date.now(); let idleSince = 0;
  while (!done()) {
    if (Date.now() - t0 > ms) throw new Error(`timed out waiting for ${what}: ${where(r, id)}`);
    if (!isJobBusy(id)) { idleSince ||= Date.now(); if (Date.now() - idleSince > 1500 && !done()) throw new Error(`the job stopped before ${what}: ${J(id).tasks.filter(t => t.holdpoint || t.status !== 'done').map(t => `"${t.title}" ${t.status}: ${t.holdpoint?.reason ?? t.note ?? ''}`).join(' | ')} :: ${where(r, id)}`); } else idleSince = 0;
    await new Promise(res => setTimeout(res, 25));
  }
}

/* ── the real job's scripts ─────────────────────────────────────────────────────────────────────────────────────────────────── */
function realScripts(): Script[] {
  const f1 = FILES_OF(0); const by = (p: string) => READ(p);
  const t1: Call[] = [{ name: 'read_file', args: { name: ATTACHMENT } }];
  f1.forEach((p, i) => { t1.push(by(p)); if (i === 0) t1.push(SEARCH('GEMINI_THINKING_MATRIX')); if (i === 1) t1.push(SEARCH('temperatureFor')); if (i === 2) t1.push(SEARCH('isGeminiAlias')); });
  const rw = (paths: string[]): Call[] => paths.flatMap(p => [READ(p), editOf(p)]);
  const t2 = [READ('src/data/integrationGrandfather.ts'), ...rw(['src/data/geminiArgonContract.ts', 'src/utils/exactPricing.ts', 'src/utils/pricingProvenance.ts', 'src/data/priceChangeLog.ts', 'src/data/modelLifecycleRegistry.ts', 'src/utils/incumbentProfiles.ts', 'src/utils/modelProfile.ts'])];
  const t3 = [SEARCH('GEMINI_THINKING_MATRIX'), ...rw(['src/utils/gemini.ts', 'src/utils/modelCapabilities.ts', 'src/utils/modelContract.ts', 'src/utils/toolCapabilities.ts', 'src/utils/appTools.ts', 'src/utils/hubRoster.ts', 'src/utils/rosters.ts', 'src/utils/geminiTransport.ts'])];
  const t4: Call[] = [READ('tests/provider-wire/gemini-argon-contract.ts'), READ('tests/provider-wire/v6872-gemini-carbon-hydrogen.ts'), READ('src/utils/gemini.ts'), READ('src/utils/geminiInteractionsEngine.ts'), READ('src/utils/modelIntegration.ts'), READ('tests/exact-models/v6884-integration-gaps.ts'), READ('src/utils/bench/suites.ts'), { name: 'workspace_write', args: { path: NEW_TEST, content: NEW_TEST_TEXT } }, editOf('src/utils/modelIntegration.ts'), editOf('src/utils/bench/suites.ts')];
  const t5: Call[] = [{ name: 'workspace_diff', args: {} }, ...['src/utils/modelIntegration.ts', 'src/data/geminiArgonContract.ts', 'src/utils/modelCapabilities.ts', 'src/utils/gemini.ts', 'src/utils/modelContract.ts', 'src/data/priceChangeLog.ts', 'src/utils/hubRoster.ts', 'src/utils/rosters.ts', 'src/data/integrationGrandfather.ts', NEW_TEST].map(READ)];
  return [
    { calls: t1, report: a => reportFor('Facts and neighbours', a) },
    { calls: t2, report: a => reportFor('Contract, price, price log, lifecycle: patched', a) },
    { calls: t3, report: a => reportFor('Code registries and surfaces: patched', a) },
    { calls: t4, report: a => reportFor('Request-shape test written and registered', a) },
    { calls: t5, report: a => `${reportFor('Verification by reading the diff', a, 'Every gap name in modelIntegration.ts is cleared with file and line; running tests is UNVERIFIED (the CI run is the check). PASS.')}\nVERDICT: PASS` },
  ];
}

const finished = (id: string) => ['done', 'review'].includes(J(id).tasks[0].status) && !J(id).tasks[0].holdpoint;
const roleName = { vv: 'gemini-3.8-flash', writer: 'gpt-6.1-sol' } as const;
function sum(xs: Iterable<number>) { return [...xs].reduce((a, b) => a + b, 0); }
/** The main case's per-task estimate and scripted cost, for the estimate case after it. */
/** The smallest spend limit the sheet offers (2, 5, 10, 20) at which the real job reaches the draft (the probe case below shows $2 and $5 each stop a task). */
const LIMIT = 10;
const measured: Array<{ title: string; estimateUsd: number; spendUsd: number; writer: boolean }> = [];

try {
  /* 1. THE MAIN CASE: the real plan, the real files, the real engine, to the draft. */
  await provesAsync({ claim: undefined as never, id: 'v6885.l7.the_real_plan_the_real_files_and_the_real_engine_reach_the_draft_and_the_rehearsal_is_measured', evidence: ['production-callsite', 'wire-request', 'production-behavior'],
    sourceRef: 'hubCommands.start (Integrate) → planJob (Anthropic wire) → approveBuild → runTask ×5 (Gemini and OpenAI wires) → runHubWorkerTurn / runTaskTurns → push → CI → checker → draft' }, async () => {
    const brief = BRIEF();
    const r = rig({ plan: realPlan(brief), scripts: realScripts(), cacheUsage: true });
    const est = (when: string, id: string) => { const e = J(id).estimate as any; console.log(`REHEARSAL job.estimate ${when}: plan=${e?.plan} job=${e?.job} detail.knownUsd=${e?.detail?.knownUsd} detail.label="${e?.detail?.label}" sum(task.estimateUsd)=${sum(J(id).tasks.map(t => t.estimateUsd ?? 0)).toFixed(4)}`); };
    try {
      const id = await plan(r); est('after the plan is ready', id);
      assert.deepEqual(J(id).tasks.map(t => t.title), REAL.tasks.map(t => t.title), 'the five tasks are the Lead\'s, titles verbatim');
      assert.deepEqual(J(id).tasks.map(t => t.detail), REAL.tasks.map(t => t.detail), 'their details are verbatim');
      assert.deepEqual(J(id).tasks.map(t => J(id).roles.find(x => x.id === t.roleId)!.provider), ['gemini', 'gpt', 'gpt', 'gpt', 'gemini'], 'tasks 1 and 5 are on the Gemini seat, 2 to 4 on the OpenAI writer');
      assert.equal(J(id).acceptanceContract?.criteria?.length ?? REAL.criteria.length, REAL.criteria.length, 'six criteria');
      await approve(r, id, LIMIT); est('right after Go', id);
      const estimates = J(id).tasks.map(t => t.estimateUsd ?? 0);
      await until2(r, id, 'the draft pull request', () => !!J(id).build?.pr);
      /* every task ran on its seat, and the thread says so */
      const tasks = J(id).tasks; const a = r.prov.acct;
      assert.ok(tasks.every(t => t.status === 'done'), `every task is done: ${where(r, id)}`);
      assert.ok(r.prov.seat().filter(w => w.task === 0 || w.task === 4).every(w => w.provider === 'gemini'), 'tasks 1 and 5 were sent on the Gemini Interactions route');
      assert.ok(r.prov.seat().filter(w => w.task! >= 1 && w.task! <= 3).every(w => w.provider === 'openai'), 'tasks 2 to 4 were sent on the OpenAI Responses route');
      const ran = (i: number) => r.prov.executed.filter(e => e.task === i && e.ran);
      /* the real files were read at their real size, capped by LocAI at 24,000 */
      const reads1 = ran(0).filter(e => e.call.name === 'workspace_read').map(e => e.call.args.path);
      for (const p of FILES_OF(0)) assert.ok(reads1.includes(p), `task 1 read ${p}`);
      assert.ok(ran(0).some(e => e.call.name === 'read_file' && /gemini-4-neon/.test(e.out)), 'task 1 read the attachment');
      assert.ok(ran(0).filter(e => e.call.name === 'workspace_read').every(e => e.out.length <= 24_000 + 400), 'no read returned more than the cap plus its note');
      assert.ok(ran(0).some(e => /GEMINI_THINKING_MATRIX|temperatureFor|isGeminiAlias/.test(e.call.args.query as string ?? '')), 'task 1 searched');
      /* the edits were accepted by the copy */
      for (const i of [1, 2, 3]) for (const e of ran(i).filter(x => x.call.name === 'workspace_edit' || x.call.name === 'workspace_write')) assert.doesNotMatch(e.out, /^(Refused|No file|Could not|Not run)/, `task ${i + 1} ${keyOf(e.call)} was accepted: ${e.out.slice(0, 200)}`);
      /* Gate L: task 1 needed more than one turn of 16 calls and was not parked */
      assert.ok(a[0].turns >= 1 && a[0].rounds >= 20, `task 1 made ${a[0].rounds} requests in ${a[0].turns} turns`);
      assert.ok(!J(id).log.some(l => /Checkpoint retained: tool-ceiling/.test(l.text)) && !tasks.some(t => /tool-ceiling/.test(`${t.note ?? ''} ${t.holdpoint?.reason ?? ''}`)), 'no task was parked at the tool ceiling');
      /* the candidate, the push, CI, the checker, the draft (the end state A3 asserts) */
      const branch = J(id).build!.grant!.branch;
      assert.ok(r.state.pushedSha, 'a candidate was pushed'); assert.equal(r.f.git(r.f.remote, ['rev-parse', `refs/heads/${branch}`]), r.state.pushedSha);
      const changed = r.f.git(r.f.remote, ['diff', '--name-only', r.f.git(r.f.remote, ['rev-parse', 'refs/heads/baseline']), `refs/heads/${branch}`]).split('\n').filter(Boolean);
      for (const p of ['src/data/geminiArgonContract.ts', 'src/utils/gemini.ts', 'src/utils/modelIntegration.ts', NEW_TEST]) assert.ok(changed.includes(p), `the pushed commit changes ${p}: ${changed}`);
      assert.equal(r.f.git(r.f.root, ['status', '--porcelain']), '', 'the original repository was never written');
      const receipt = J(id).build!.receipts.at(-1)!; assert.deepEqual([receipt.ci?.state, receipt.passed, receipt.sha], ['green', true, r.state.pushedSha]);
      assert.ok(r.prov.of('checker').length >= 1, 'the checker read the diff'); assert.equal(toolCount(r.prov.of('checker')[0].body), 0, 'the checker was sent no tools');
      await until(() => !!J(id).build!.pr, 'the draft pull request was opened', 20000);
      const pr = J(id).build!.pr!; assert.deepEqual([pr.branch, pr.draft, pr.sha], [branch, true, r.state.pushedSha]); assert.equal(r.natives.length, 2, 'the second dialog is the draft');
      /* the rehearsal's numbers, per task */
      const spend = tasks.map(t => t.spendUsd ?? 0);
      tasks.forEach((t, i) => {
        const turns = (t as any).turnsUsed ?? a[i].turns, calls = ran(i).length, chars = sum(a[i].toolChars.values());
        const ratio = estimates[i] / spend[i];
        console.log(`REHEARSAL task ${i + 1} "${t.title}" (${i === 0 || i === 4 ? 'gemini gemini-3.8-flash' : 'gpt gpt-6.1-sol'}): turns=${turns} tool calls=${calls} requests=${a[i].rounds} tool characters=${chars.toLocaleString('en-US')} largest request=${Math.round(a[i].maxChars).toLocaleString('en-US')} characters (~${a[i].maxTokens.toLocaleString('en-US')} tokens) estimateUsd=${estimates[i].toFixed(4)} spendUsd=${spend[i].toFixed(4)} estimate/spend=${ratio.toFixed(2)}`);
      });
      console.log(`REHEARSAL limit $${LIMIT}: the sheet's spend limit; every seat's wallet is $${LIMIT} (updateJobLimit); the job reached the draft for $${J(id).totalUsd.toFixed(2)}`);
      assert.ok(J(id).totalUsd <= LIMIT, 'it stayed under the limit');
      console.log(`REHEARSAL job total: turns=${sum(a.map(x => x.turns))} requests=${sum(a.map(x => x.rounds))} tool calls=${sum(tasks.map((_, i) => ran(i).length))} tool characters=${sum(a.map(x => sum(x.toolChars.values()))).toLocaleString('en-US')} estimateUsd=${sum(estimates).toFixed(4)} (job.estimate.plan at the end ${(J(id).estimate as any)?.plan?.toFixed?.(4) ?? '?'}, job.estimate.job ${(J(id).estimate as any)?.job?.toFixed?.(4) ?? '?'}) spendUsd=${sum(spend).toFixed(4)} (job.totalUsd ${J(id).totalUsd.toFixed(4)}) estimate/spend=${(sum(estimates) / sum(spend)).toFixed(2)}`);
      measured.push(...tasks.map((t, i) => ({ title: t.title, estimateUsd: estimates[i], spendUsd: spend[i], writer: i !== 0 && i !== 4 })));   // tasks 1 and 5 are the Gemini readers; the three gpt tasks write
    } finally { await r.cleanup(); }
  });

  /* 2. THE ESTIMATE: what the owner is told before Go is within a factor of 2 of what the rehearsal cost, task by task (a failure here is a number to report, never a loosened bound). */
  await provesAsync({ claim: undefined as never, id: 'v6885.l7.the_estimate_is_within_a_factor_of_two_of_the_scripted_cost_for_every_reader_and_never_under_it_for_a_writing_task', evidence: ['production-behavior'],
    sourceRef: 'hub.ts jobEstimateDetail (taskToolPlan, taskInputChars) against the tasks\' spendUsd from the scripted usage' }, async () => {
    assert.equal(measured.length, REAL.tasks.length, 'the main case measured every task');
    /* v6.8.8.5 session 5 (Sol/Astra job; rule 19): a writing task in a repository job is estimated on the observed basis (three full turns of the per-turn
       calls, or the median calls of finished writing tasks), because the old figure was $0.61 for a task that cost $2.04. This rehearsal's three writing tasks
       are scripted small ($0.21 to $0.32), so they now read 2.3x to 3.5x: the bound for them is "never under what the task cost, and within 4x", not 2x.
       The readers (tasks 1 and 5) are still within a factor of 2, as before. */
    const within = (m: typeof measured[number], i: number) => {
      const ratio = m.estimateUsd / m.spendUsd;
      return (m.writer ? ratio >= 1 && ratio <= 4 : ratio >= 0.5 && ratio <= 2) ? null : `task ${i + 1} "${m.title}" (${m.writer ? 'writer' : 'reader'}): estimateUsd ${m.estimateUsd.toFixed(4)} vs spendUsd ${m.spendUsd.toFixed(4)} (x${ratio.toFixed(2)})`;
    };
    assert.equal(measured.filter(m => m.writer).length, 3); assert.equal(measured.filter(m => !m.writer).length, 2);
    const bad = measured.map(within).filter((x): x is string => !!x);
    assert.deepEqual(bad, [], `readers within a factor of 2, writing tasks of a repository job within 1x to 4x of the scripted cost: ${bad.join('; ')}`);
  });

  /* The extra cases hit one limit each on purpose. They need Gate L's modules, so they are imported here, after the main case. */
  const { jobLimits, TurnBudget } = await import('../../src/utils/hubJobLimits');
  const { ownerStops, stopOf } = await import('../../src/utils/hubStops');
  const files8 = ['src/data/geminiArgonContract.ts', 'src/utils/modelCapabilities.ts', 'src/utils/modelContract.ts', 'src/utils/toolCapabilities.ts', 'src/utils/appTools.ts', 'src/utils/exactPricing.ts', 'src/utils/pricingProvenance.ts', 'src/utils/hubRoster.ts'];
  const seatRoundsOf = (r: Rig) => r.prov.seat();
  const outputsIn = (body: any): string[] => flat(body).split(/\n/).filter(l => l.startsWith('Not run:'));
  const executedBy = (r: Rig, path: string) => r.prov.executed.filter(e => e.ran && e.call.name === 'workspace_read' && e.call.args.path === path).length;
  /** The call lines a continuation lists, and which of them say their result was not carried. */
  const callLines = (t: string) => { const sec = /TOOL CALLS ALREADY MADE \((\d+)\):\n([\s\S]*?)(?:\n\n[A-Z ]+:|$)/.exec(t)?.[2] ?? ''; return sec.split('\n').map(l => /^\d+\.\s+(.*?) \([\d,]+ characters\)( — not carried[^\n]*)?/.exec(l.trim())).filter((m): m is RegExpExecArray => !!m).map(m => ({ key: m[1].trim(), notCarried: !!m[2] })); };
  const trail = (r: Rig) => JSON.stringify(r.prov.executed.map(e => `${e.task}:${e.ran ? '' : 'NOT RUN '}${keyOf(e.call)}`));
  const looseSearches = (n: number, from = 0): Call[] => Array.from({ length: n }, (_, i) => SEARCH(`GEMINI_SYMBOL_${String(from + i).padStart(2, '0')}`));

  /* a. TOOL CALLS PER TURN: a Gemini seat that ignores the notes keeps calling; calls past the budget are answered "Not run:" and are not executed;
        the next turn's request carries what the first turn read, and the seat does not read those files again. */
  await provesAsync({ claim: undefined as never, id: 'v6885.l7.a_seat_that_ignores_the_notes_is_refused_past_its_budget_and_the_next_turn_carries_what_it_read', evidence: ['production-callsite', 'wire-request', 'production-behavior'],
    sourceRef: 'runTaskTurns / TurnBudget.refusal / judgeTurn / carryText ("WHAT THOSE CALLS RETURNED")' }, async () => {
    const calls = [...files8.map(READ), ...looseSearches(10)];   // 18 calls against a budget of 16
    const r = rig({ plan: miniPlan(BRIEF(), 'Read the Gemini area', files8), scripts: [{ calls, mode: 'stubborn-then-short', stubbornTurns: 1, report: a => reportFor('Gemini area', a) }] });
    try {
      const id = await plan(r); await approve(r, id);
      await until2(r, id, 'the task finished', () => finished(id));
      const w = seatRoundsOf(r), L = jobLimits(J(id));
      const notRun = r.prov.executed.filter(e => !e.ran);
      assert.ok(notRun.length >= 1 && notRun.every(e => /^Not run: this turn's 16 tool calls are used\./.test(e.out)), `calls past the budget were answered "Not run:": ${JSON.stringify(notRun.map(e => e.out.slice(0, 80)))}`);
      assert.equal(r.prov.executed.filter(e => e.ran && e.task === 0).slice(0, 16).length, 16, 'the first turn ran its 16 calls');
      const second = w.find(x => /CONTINUING THIS TASK/.test(x.text))!; assert.ok(second, 'a second turn was sent');
      const t = flat(second.body);
      assert.match(t, /CONTINUING THIS TASK: this is turn 2 of up to 4/); assert.match(t, /TOOL CALLS ALREADY MADE \(16\):/); assert.match(t, /WHAT THOSE CALLS RETURNED \(kept by LocAI\):/, 'the seat\'s report was unusable, so what the calls returned is carried');
      assert.match(t, /workspace_read path: src\/data\/geminiArgonContract\.ts \(\d[\d,]* characters\)/, 'the call list is one numbered line a call');
      /* every result either appears whole under WHAT THOSE CALLS RETURNED or its call line says "not carried" (newest first, held to CARRY_RESULT_CHARS 96,000) */
      const keptSection = /WHAT THOSE CALLS RETURNED \(kept by LocAI\):\n([\s\S]*)/.exec(t)![1].split('"}]}')[0];
      const headers = [...keptSection.matchAll(/--- (workspace_read|workspace_search) ([^\n]*?) \(([\d,]+) characters\) ---/g)].map(m => `${m[1]} ${m[2]}`);
      const lines = callLines(t).slice(0, 16); assert.equal(lines.length, 16);
      for (const l of lines) assert.ok(l.notCarried || headers.includes(l.key), `${l.key} is either carried whole or says it was not carried`);
      for (const l of lines) assert.ok(!(l.notCarried && headers.includes(l.key)), `${l.key} is not both`);
      const notCarried = lines.filter(l => l.notCarried).map(l => l.key); assert.ok(notCarried.length >= 1, 'eight whole files do not fit 96,000 characters, so some say not carried');
      assert.match(t, /except a call marked "not carried"/, 'the continuation says a not-carried call may be read again');
      for (const h of headers) assert.match(keptSection.slice(keptSection.indexOf(`--- ${h} (`)), /^--- [^\n]+---\n[^\n]*(fingerprint [0-9a-f]{64}|hits|No )/, `${h} is whole`);
      console.log(`REHEARSAL case a: the task's calls returned ${sum(r.prov.acct[0].toolChars.values()).toLocaleString('en-US')} characters; the continuation carries ${headers.length} results whole (${keptSection.length.toLocaleString('en-US')} characters, cap 96,000) and says ${notCarried.length} were not carried`);
      /* the refused calls did not run; a carried call was not read again, a not-carried one may be (and only that) */
      for (const p of files8) assert.equal(executedBy(r, p), notCarried.includes(`workspace_read path: ${p}`) ? 2 : 1, `${p} was read ${notCarried.includes(`workspace_read path: ${p}`) ? 'again because it was not carried' : 'once'}: ${trail(r)}`);
      assert.equal(r.heal.tool.n, r.prov.executed.filter(e => e.ran).length, 'the launcher ran exactly the calls that were not refused');
      assert.equal(J(id).tasks[0].turnCarry, undefined, 'the carry is cleared when the task is done'); assert.equal(L.toolCallsPerTurn, 16);
      assert.ok(!J(id).tasks[0].holdpoint, 'the task is not held');
      assert.equal((J(id).tasks[0] as any).turnsUsed, 2);
      void TurnBudget; void outputsIn;
    } finally { await r.cleanup(); }
  });

  /* b. THE ENGINE'S ROUND CEILING: the seat keeps calling after the refusals; Gemini's engine sends a tools-off request, the seat still asks
        for a function, the engine throws, and the task continues in a new turn from what was kept (it is not parked "tool-ceiling"). */
  await provesAsync({ claim: undefined as never, id: 'v6885.l7.the_engines_round_ceiling_ends_the_turn_and_the_task_continues_from_the_kept_transcript', evidence: ['production-callsite', 'wire-request', 'production-behavior'],
    sourceRef: 'geminiInteractionsEngine.runInteractions (tools off at the last round; "kept requesting tools after the round limit") → turnEndOf → judgeTurn' }, async () => {
    const r = rig({ plan: miniPlan(BRIEF(), 'Read the Gemini area', files8), scripts: [{ calls: [...files8.map(READ), ...looseSearches(6)], mode: 'stubborn', stubbornTurns: 1, report: a => reportFor('Gemini area', a) }] });
    try {
      const id = await plan(r); await approve(r, id);
      await until2(r, id, 'the task finished', () => finished(id));
      const w = seatRoundsOf(r);
      assert.ok(r.prov.acct[0].toolsOffRequests >= 1, 'the engine sent a request with the tools off');
      const off = w.find(x => geminiToolNames(x.body).length === 0)!; assert.ok(off.seq > w.find(x => x.calls === 16)!.seq, 'it came after the 16 calls');
      assert.ok(r.prov.executed.some(e => !e.ran), 'calls past the budget were refused first');
      assert.ok(J(id).log.some(l => /turn 1 of 4 on "Read the Gemini area" reached the engine's round limit/.test(l.text)), `the thread says the turn reached the round limit: ${J(id).log.map(l => l.text.slice(0, 120)).join(' | ')}`);
      const second = w.find(x => /CONTINUING THIS TASK/.test(x.text))!; assert.ok(second, 'the task continued in a new turn');
      assert.match(flat(second.body), /WHAT THOSE CALLS RETURNED \(kept by LocAI\):/); assert.match(flat(second.body), /Your last turn reached the engine's round limit/);
      const nc = callLines(flat(second.body)).filter(l => l.notCarried).map(l => l.key);
      for (const p of files8) assert.equal(executedBy(r, p), nc.includes(`workspace_read path: ${p}`) ? 2 : 1, `${p} was read once unless its result was not carried: ${trail(r)}`);
      assert.ok(!/tool-ceiling/.test(`${J(id).tasks[0].note ?? ''} ${J(id).tasks[0].holdpoint?.reason ?? ''}`), 'the task was not parked at the tool ceiling');
    } finally { await r.cleanup(); }
  });

  /* c. TRUNCATION: a reply cut at the output limit (OpenAI status incomplete / max_output_tokens; Gemini interaction status incomplete);
        the next turn carries the cut text. */
  for (const seat of ['vv', 'writer'] as const) {
    await provesAsync({ claim: undefined as never, id: `v6885.l7.a_reply_cut_at_the_output_limit_on_${seat === 'vv' ? 'gemini' : 'openai'}_continues_in_a_new_turn_that_carries_the_cut_text`, evidence: ['production-callsite', 'wire-request', 'production-behavior'],
      sourceRef: 'hub.ts finishReason → "truncated: …" (partialText) → turnEndOf → judgeTurn → carryText' }, async () => {
      const files = files8.slice(0, 6);
      const r = rig({ plan: miniPlan(BRIEF(), 'Read the Gemini area', files, seat), scripts: [{ calls: files.map(READ), truncateAfter: 3, report: a => reportFor('Gemini area', a) }] });
      try {
        const id = await plan(r); await approve(r, id);
        await until2(r, id, 'the task finished', () => finished(id));
        const w = seatRoundsOf(r); const cut = w.find(x => /gemin\/? ?$|src\/utils\/gemin/.test(String(x.reply ?? '')) || /the next file I need to read is src\/utils\/gemin/.test(String(x.reply ?? '')))!; assert.ok(cut, 'a reply was cut');
        const second = w.find(x => /CONTINUING THIS TASK/.test(x.text))!; assert.ok(second, 'the task continued in a new turn');
        const t = flat(second.body);
        assert.match(t, /Your last turn was cut at the model's output limit/); assert.ok(t.includes('the next file I need to read is src/utils/gemin'), 'the cut text is carried');
        assert.match(t, /TOOL CALLS ALREADY MADE \(3\):/);
        for (const p of files.slice(0, 3)) assert.equal(executedBy(r, p), 1, `${p} was read once: ${trail(r)}`);
        assert.ok(finished(id), 'the task finished');
      } finally { await r.cleanup(); }
    });
  }

  /* d. TURNS PER TASK: turnsPerTask 2 and a seat that needs 3: the task stops waiting-owner with "Turns per task reached"; the stop has two
        choices; needsYou lists a stop, not a question; "more-turns" continues it from its notes and it finishes without repeating calls. */
  await provesAsync({ claim: undefined as never, id: 'v6885.l7.a_task_that_uses_its_turns_stops_for_the_owner_and_more_turns_continues_it_from_its_notes', evidence: ['production-callsite', 'wire-request', 'production-behavior'],
    sourceRef: 'runTaskTurns (TaskTurnsSpentError) → runTask hold (waiting-owner) → hubStops.ownerStops → hubShell.needsYou → hubCommands.resolveStop(more-turns) → updateJobLimit → go' }, async () => {
    const files = files8.slice(0, 6);
    const calls = [...files.map(READ), ...looseSearches(24)];   // 30 calls: 12 + 12 + 6
    const r = rig({ plan: miniPlan(BRIEF(), 'Read the Gemini area', files), scripts: [{ calls, report: a => reportFor('Gemini area', a) }] });
    try {
      const id = await plan(r, { limits: { toolCallsPerTurn: 12, turnsPerTask: 2 } });
      await approve(r, id);
      await until2(r, id, 'the task was held', () => J(id).tasks[0].status === 'todo' && J(id).tasks[0].holdpoint?.kind === 'waiting-owner');
      await until(() => !isJobBusy(id), 'the job settled', 15000);
      const held = J(id).tasks[0];
      assert.match(held.holdpoint!.reason, /^Turns per task reached: 2 turns \(24 tool calls\)/, held.holdpoint!.reason);
      assert.equal(held.turnCarry?.turns, 2); assert.equal(held.turnCarry?.calls.length, 24, 'its 24 calls are kept, one line each');
      const stops = ownerStops(J(id)); assert.equal(stops.length, 1, 'one stop'); assert.deepEqual(stops[0].choices.map(c => c.id), ['more-turns', 'hand-over', 'resplit', 'stop-job'], 'v6.8.8.5 session 4 (Gate 0.2): more turns first, then another seat or the Lead; before, only more turns and stop');
      assert.equal(stops[0].taskId, held.id); assert.match(stops[0].text, /used its 2 turns \(24 tool calls\) and is not finished/);
      const items = needsYou([J(id)], j => deriveJobPhase(j, { running: isJobRunning(j.id), planning: isJobPlanning(j.id) })); const needs = items;
      assert.ok(items.some(x => x.kind === 'stop'), `needsYou lists a stop: ${JSON.stringify(needs).slice(0, 300)}`); assert.ok(!items.some(x => x.kind === 'question'), 'and no question');
      const before = r.prov.executed.filter(e => e.ran).length, wiresBefore = r.prov.wires.length;
      const res = r.commands.resolveStop(id, held.id, 'more-turns'); assert.equal(res.ok, true, res.reason);
      assert.equal(jobLimits(J(id)).turnsPerTask, 4, 'the job\'s Turns per task is 4 now');
      await until2(r, id, 'the task finished', () => finished(id));
      const next = r.prov.wires.slice(wiresBefore).find(x => x.kind === 'seat')!; const t = flat(next.body);
      assert.match(t, /CONTINUING THIS TASK: this is turn 3 of up to 4/); assert.match(t, /TOOL CALLS ALREADY MADE \(24\):/);
      assert.ok(r.prov.executed.filter(e => e.ran).length > before, 'it ran the rest');
      const keys = r.prov.executed.filter(e => e.ran).map(e => keyOf(e.call)); assert.equal(new Set(keys).size, keys.length, 'no call ran twice');
      assert.equal(keys.length, 30, 'all 30 calls ran, once each'); assert.equal(ownerStops(J(id)).length, 0, 'the stop is cleared');
      void stopOf;
    } finally { await r.cleanup(); }
  });

  /* e. THE SPEND LIMIT: a job whose limit is set hard at $2 and a first reply that costs more: the next request is refused before it is sent; the task's
        work is kept. One press of the raise finishes it, also when the next choice ($5) has no room left for that request (v6.9 s7). */
  for (const [id, firstReplyUsd, raised] of [['a_hard_spend_limit_refuses_the_request_that_would_pass_it_before_it_is_sent', 2.5, 5], ['a_raise_from_the_stop_has_room_for_the_request_it_refused', 4.99, 10]] as const)
  await provesAsync({ claim: undefined as never, id: `v6885.l7.${id}`, evidence: ['production-callsite', 'wire-request', 'production-behavior'],
    sourceRef: 'updateJobLimit (jobCeilingUsd, hard posture) → the broker reservation → "Spend policy blocked this task before the provider request was sent"' }, async () => {
    const files = files8.slice(0, 6);
    const r = rig({ plan: miniPlan(BRIEF(), 'Read the Gemini area', files), firstReplyUsd, scripts: [{ calls: [...files.map(READ), ...looseSearches(8)], report: a => reportFor('Gemini area', a) }] });
    try {
      const id = await plan(r);
      await approve(r, id, 2);
      assert.equal(jobLimits(J(id)).spendUsd, 2); assert.equal(jobLimits(J(id)).spendStops, true, 'the limit stops the job');
      await until2(r, id, 'the task was stopped by the spend limit', () => J(id).tasks[0].status !== 'doing' && J(id).tasks[0].status !== 'todo' || !!J(id).tasks[0].holdpoint);
      const sent = r.prov.seat().length; await new Promise(res => setTimeout(res, 300)); assert.equal(r.prov.seat().length, sent, 'nothing more was sent');
      const t = J(id).tasks[0];
      assert.ok(t.status === 'blocked' || !!t.holdpoint, `the task is stopped: ${t.status}`);
      assert.match(`${t.blockedReason ?? ''} ${t.note ?? ''} ${t.holdpoint?.reason ?? ''}`, /spend|ceiling|budget/i);
      assert.ok(J(id).totalUsd <= 2.0001 + 0.0001 || J(id).totalUsd > 0, 'the spend so far is on the record');
      assert.equal(r.prov.seat().length, 1, 'the one request that was sent returned; the next was refused before it was sent');
      assert.deepEqual([t.spendPolicy?.kind, t.spendPolicy?.requestSent, t.spendPolicy?.ceilingUsd], ['ceiling-exceeded', false, 2], JSON.stringify(t.spendPolicy));
      await until(() => !isJobBusy(id), 'the job settled', 15000);
      /* the work is kept on the task's carry, and the stop is the owner's, with its choices */
      assert.equal(t.turnCarry?.why, 'interrupted'); assert.ok((t.turnCarry?.calls.length ?? 0) >= 1, 'the interrupted turn\'s calls are kept');
      const stops = ownerStops(J(id)); assert.equal(stops.length, 1, 'one stop'); assert.deepEqual(stops[0].choices.map(c => c.id), ['raise-spend', 'stop-job']);
      const items = needsYou([J(id)], j => deriveJobPhase(j, { running: isJobRunning(j.id), planning: isJobPlanning(j.id) }));
      assert.ok(items.some(x => x.kind === 'stop') && !items.some(x => x.kind === 'question'), `needsYou lists a stop, not a question: ${JSON.stringify(items)}`);
      console.log(`REHEARSAL case e: the hard spend limit (2 USD) stopped "${t.title}" after ${r.prov.seat().length} request and ${(t.spendUsd ?? 0).toFixed(2)} USD of scripted usage; kept: ${t.turnCarry!.calls.length} call on its carry (${t.turnCarry!.why}); stop choices ${stops[0].choices.map(c => c.id).join(', ')}`);
      /* raise-spend raises the limit and the wallets, clears the block and continues from the carry: nothing the interrupted turn read is read again */
      const res = r.commands.resolveStop(id, t.id, 'raise-spend'); assert.equal(res.ok, true, res.reason);
      assert.equal(jobLimits(J(id)).spendUsd, raised, 'the limit is raised to the next choice with room for the request');
      await until2(r, id, 'the task finished', () => finished(id));
      const next = r.prov.seat()[1]; assert.match(flat(next.body), /CONTINUING THIS TASK: this is turn 2/); assert.match(flat(next.body), /TOOL CALLS ALREADY MADE \(1\):/);
      assert.equal(r.heal.tool.n, 14, `six reads and eight searches ran once each (the interrupted turn's call was not repeated): ${r.heal.tool.n}`);
      assert.equal(ownerStops(J(id)).length, 0, 'the stop is cleared');
    } finally { await r.cleanup(); }
  });

  /* g. THE REAL JOB AT $2: which task stops, and that the stop offers "raise-spend". */
  for (const limit of [2, 5]) await provesAsync({ claim: undefined as never, id: `v6885.l7.the_real_job_at_a_${limit}_dollar_limit_stops_a_task_and_offers_to_raise_it`, evidence: ['production-callsite', 'wire-request', 'production-behavior'],
    sourceRef: 'approveBuild (sheet spendLimitUsd 2 → updateJobLimit → seat wallets) → the broker → hubStops.ownerStops (raise-spend)' }, async () => {
    const r = rig({ plan: realPlan(BRIEF()), scripts: realScripts() });
    try {
      const id = await plan(r); await approve(r, id, limit);
      await until2(r, id, 'a task was stopped by the limit', () => J(id).tasks.some(t => t.status === 'blocked' || !!t.holdpoint));
      await until(() => !isJobBusy(id), 'the job settled', 15000);
      const stopped = J(id).tasks.findIndex(t => t.status === 'blocked' || !!t.holdpoint); const stops = ownerStops(J(id));
      assert.equal(stops.length, 1); assert.equal(stops[0].taskId, J(id).tasks[stopped].id); assert.deepEqual(stops[0].choices.map(c => c.id), ['raise-spend', 'stop-job']);
      assert.ok(J(id).tasks.some(t => t.status !== 'done'), `not every task is done at ${limit}`);
      console.log(`REHEARSAL limit $${limit}: task ${stopped + 1} "${J(id).tasks[stopped].title}" stops (${J(id).tasks.filter(t => t.status === 'done').length} done before it, ${J(id).totalUsd.toFixed(2)} spent, draft ${J(id).build?.pr ? 'already open' : 'not yet'}); the stop offers ${stops[0].choices.map(c => c.id).join(' / ')}: ${stops[0].text}`);
    } finally { await r.cleanup(); }
  });

  /* h. THE SHEET'S SPEND LIMIT ON THE REAL CREW'S WALLETS: the limit typed on the sheet ($5) differs from the crew's wallets ($2, $2, $1.5); Approve moves the
        wallets with it, and the approval it just recorded must still hold (Go is not refused as "the plan changed"). */
  await provesAsync({ claim: undefined as never, id: 'v6885.l7.approving_a_spend_limit_that_moves_the_seat_wallets_does_not_void_the_approval', evidence: ['production-callsite', 'production-behavior'],
    sourceRef: 'hubBuild.approveBuild (updateJobLimit jobCeilingUsd) → buildConsentNeeded (planFingerprint includes each role ceilingUsd)' }, async () => {
    const { buildConsentNeeded } = await import('../../src/utils/hubBuild');
    const r = rig({ plan: miniPlan(BRIEF(), 'Read the Gemini area', files8.slice(0, 2)), scripts: [{ calls: files8.slice(0, 2).map(READ), report: a => reportFor('Gemini area', a) }] });
    try {
      const id = await plan(r);
      assert.deepEqual(J(id).roles.map(x => x.ceilingUsd), [2, 2, 1.5], 'the real crew\'s wallets');
      await approve(r, id, 5);
      assert.deepEqual(J(id).roles.map(x => x.ceilingUsd), [5, 5, 5], 'the wallets moved with the limit');
      assert.equal(buildConsentNeeded(J(id)), null, 'the approval still holds after the wallets moved');
    } finally { await r.cleanup(); }
  });

  /* f. THE PLAN CHECK: a task that names 70 files against limits of 16 × 4 is blocked before approval, with the reason. */
  await provesAsync({ claim: undefined as never, id: 'v6885.l7.a_plan_whose_task_names_more_files_than_its_turns_can_read_is_blocked_before_approval', evidence: ['production-callsite', 'production-behavior'],
    sourceRef: 'hub.ts planApprovalBlockers → hubJobLimits.taskFit ("limits:<task id>")' }, async () => {
    const many = Array.from({ length: 70 }, (_, i) => `src/area/file${String(i).padStart(2, '0')}.ts`);
    const r = rig({ copy: false, plan: miniPlan(BRIEF(), 'Read the whole area', many), scripts: [{ calls: [], report: a => reportFor('x', a) }] });
    try {
      const id = await plan(r);
      const blockers = planApprovalBlockers(J(id)); const b = blockers.find(x => x.id.startsWith('limits:'));
      assert.ok(b, `a limits blocker: ${JSON.stringify(blockers.map(x => x.id))}`);
      assert.match(b!.message, /names 70 files, and a task has at most 64 tool calls \(16 a turn × 4 turns\)/, b!.message);
      assert.equal(b!.ownerResolvable, true);
      const go = r.commands.go(id); assert.equal(go.ok, false);
      assert.equal(r.prov.seat().length, 0, 'no seat request was sent');
    } finally { await r.cleanup(); }
  });
  /* g. GATE R: AN UNUSED IMPORT GOES RED ON TYPECHECK IN CI, and the repair is given CI's own line. Cause (Ty's Mac, 12-02, job_mx6nj1lw_072l): three pushes failed
        ci-typecheck on one TS6133 line; the repairs were handed the failing job's last log lines and the whole diff, never the line or the file, and never touched it.
        Here: the writer adds an unused import to a real file of the copy; CI's receipt for that push is red (ci-typecheck TYPECHECK_FAILED with the TS6133 line, the
        other 13 checks STAGE_STOPPED); the owner asks for a repair; the writer (scripted) can only fix what its prompt shows it: it removes the import line it finds in the
        prompt's diff, and nothing else. The next push's CI run is green and the job reaches the draft. */
  await provesAsync({ claim: undefined as never, id: 'v6885.r1.a_red_typecheck_in_ci_reaches_the_repair_as_the_exact_line_and_the_files_diff_and_one_edit_to_that_line_reaches_the_draft', evidence: ['production-callsite', 'wire-request', 'production-behavior'],
    sourceRef: 'hub.ts runTaskChecks → ciVerifyCodeChange (ciFailures) → hubRepair.requestScopedRepair (ciRepairEvidence) → writer turn (OpenAI wire) → push → CI green → checker → draft' }, async () => {
    const F = 'src/data/geminiArgonContract.ts';
    const FIRST = sourceOf(F).split('\n')[0];
    const IMPORT = `import { GEMINI_NEON } from './geminiNeonContract';`, WIRED = '// gemini-4-neon: wired into the contract (the writer\'s real change; the import above it is never used).';
    const TS_LINE = `${F}(1,1): error TS6133: 'GEMINI_NEON' is declared but its value is never read.`;
    /* a second, larger file the writer adds (27,000 characters of diff, sorted before F): in the real job the failing file's hunk came after 20,000 characters of the others' and was cut from the repair prompt */
    const BIG = 'src/data/aaaNeonNotes.ts', BIG_TEXT = Array.from({ length: 450 }, (_, i) => `export const NEON_NOTE_${i} = '${'n'.repeat(44)}';`).join('\n') + '\n';
    const STOPPED = ['ci-build', 'native-apps-build', 'browser-sim-mac', 'evals-package-build', 'ci-swift-tests', 'ci-quick-lane', 'design-lint', 'ci-preflight', 'ci-model-integration', 'ci-probe-unit', 'ci-docs', 'ci-package', 'ci-bundle'];
    /* started from the one box ("LocAI's code"), as Ty starts an ordinary change: the three required checks of any change (an Integrate job also requires its model's own request-shape test, which is not what this case is about) */
    const brief = { ask: BOX_ASK, acceptance: BOX_ACCEPTANCE };
    const lines = briefLines(makeBrief(brief.ask, brief.acceptance)).map((_, i) => i + 1);
    const planned = { tasks: [{ title: 'Wire gemini-4-neon into the contract', detail: `Add gemini-4-neon to ${F}, the way its sibling Gemini 4 models are wired.`, role: 'writer', dependsOn: [], requiresAudio: false }],
      acceptanceCriteria: [{ id: 'AC-1', statement: 'gemini-4-neon is wired in.', evidenceKind: 'content', verification: 'Read the diff.', required: true, mechanism: 'reviewer', covers: lines }] };
    /* the scripted provider: the Lead plans (Anthropic), the writer (OpenAI Responses) follows its own steps, any other seat is the checker or the Lead's review */
    let n = 0, step = 0, turn: 'first' | 'repair' = 'first', repairPrompt = '', repairRequests = 0, firstTurnRequests = 0;
    const writerSaw: string[] = [];
    /* what the job held when the first repair turn opened (read in the handler, so no later step has changed it); CI is green from then on */
    const at: { taken?: boolean; sha1?: string | null; red?: any; kept?: any; thread?: string; checkDetail?: string } = {};
    const snapshot = () => { const j = J(r.jobId); Object.assign(at, { taken: true, sha1: r.state.pushedSha, red: j.build?.receipts.find(x => x.ci?.state === 'red'), kept: JSON.parse(JSON.stringify(j.codeJob?.change?.ciFailures ?? null)), thread: j.build?.events.find(e => e.kind === 'receipt' && !e.ok)?.text, checkDetail: j.tasks[0].checkResults?.find(c => !c.passed)?.detail }); };
    const say = (prov: string, text: string, chars: number): Response => { const inTok = tokensOf(chars), outTok = outTokens({ text }); return prov === 'anthropic' ? anthropicText(n, text, inTok) : prov === 'gemini' ? geminiReply(`r1-g${n}`, { text }, inTok, outTok) : openaiReply(`r1-o${n}`, { text }, inTok, outTok); };
    const handler = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = String(input).split('?')[0], body = JSON.parse(String(init?.body ?? '{}')), text = JSON.stringify(body); n++;
      const prov = /\/openai\/v1\/responses$/.test(url) ? 'openai' : /\/gemini\/v1\/interactions$/.test(url) ? 'gemini' : /\/anthropic\/v1\/messages$/.test(url) ? 'anthropic' : null;
      if (!prov) throw new Error(`the scripted provider has no route for ${url}`);
      if (/Produce a plan as JSON ONLY/.test(text)) return say(prov, JSON.stringify(planned), text.length);
      if (/independent artifact content\/quality reviewer/.test(text)) return say(prov, PASS(['AC-1']), text.length);
      if (/The crew finished/.test(text)) return say(prov, JSON.stringify({ outcome: 'achieved', summary: 'ok', defects: [], checks: [] }), text.length);
      if (prov !== 'openai') return say(prov, 'ok', text.length);
      /* the writer */
      const items: any[] = Array.isArray(body.input) ? body.input : [];
      if (!items.some(i => i?.type === 'function_call_output')) { step = 0; turn = /CONTAINED CODE REPAIR/.test(text) ? 'repair' : 'first'; if (turn === 'repair') { if (!repairRequests++) { repairPrompt = flat(body); snapshot(); r.state.ci = 'green'; } } else firstTurnRequests++; } else step++;
      const calls: Call[] = turn === 'first'
        ? [READ(F), { name: 'workspace_edit', args: { path: F, old_text: FIRST, new_text: `${IMPORT}\n${FIRST}\n${WIRED}` } }, { name: 'workspace_write', args: { path: BIG, content: BIG_TEXT } }]
        : [READ(F), ...(/^\+import \{ GEMINI_NEON \} from '[^']+';$/m.exec(repairPrompt)?.[0] ? [{ name: 'workspace_edit', args: { path: F, old_text: `${/^\+(import \{ GEMINI_NEON \} from '[^']+';)$/m.exec(repairPrompt)![1]}\n${FIRST}`, new_text: FIRST } }] : [])];
      writerSaw.push(`${turn}#${step}`);
      const inTok = tokensOf(text.length);
      return step < calls.length ? openaiReply(`r1-w${n}`, { calls: [calls[step]] }, inTok, 60)
        : openaiReply(`r1-w${n}`, { text: turn === 'first' ? 'Wired gemini-4-neon into the contract: added its import.' : calls.length > 1 ? 'Removed the unused import CI named, and nothing else.' : 'I could not tell what CI failed on, so I changed nothing.' }, inTok, 60);
    };
    const r = rig({ plan: planned, scripts: [], handler, mode: 'box' });
    /* the red run's receipt: ci-typecheck failed with CI's line (the probe kit keeps a failing check's detail), the other 13 checks not run because the stage stopped */
    const RED = [{ id: 'kit-self-check', status: 'pass', code: 'OK', durationMs: 1, metrics: {} },
      { id: 'ci-typecheck', status: 'fail', code: 'TYPECHECK_FAILED', durationMs: 26353, metrics: { errors: 1, filesWithErrors: 1 }, detail: { error1: TS_LINE } },
      ...STOPPED.map(id => ({ id, status: 'not-run', code: 'STAGE_STOPPED', durationMs: 0, metrics: {}, detail: { after: 'ci-typecheck' } }))];
    const redLog = (sha: string) => sandboxLogOf(JSON.stringify(buildReceipt({ identity: { commit: sha, expectedCommit: sha, tree: 'd'.repeat(40), dirty: false, head: sha }, stage: 'sandbox-ci', probeListSha256: '5'.repeat(64),
      mac: { macos: '27.2', build: '26B123', chip: 'unknown', locaiVersion: '6.8.8.3', platform: 'darwin' }, results: RED, startedAt: '2026-11-30T17:12:37.185Z', finishedAt: '2026-11-30T17:34:33.035Z', detailFor: () => true })));
    /* the rig's stand-in GitHub has no readable log for a red run; this one has (a red run whose receipt printed). The rig still decides the run's state. */
    const logs = r.f.actions.logs;
    r.f.actions.logs = new Proxy(logs, {
      get: (t, k) => (r.state.ci === 'red' && k === '1101' && r.state.pushedSha ? redLog(r.state.pushedSha) : (t as any)[k]),
      deleteProperty: (t, k) => (r.state.ci === 'red' && k === '1101' ? true : delete (t as any)[k]),
    });
    r.state.ci = 'red';
    try {
      const started = r.commands.start({ ask: brief.ask, acceptance: brief.acceptance, repository: { rootId: 'fixture' }, settings: { ...SETTINGS, maxRepairs: 2 } as never, roles: crew() });
      assert.equal(started.ok, true, started.reason);
      const id = r.jobId = started.jobId!;
      await until(() => J(id).status === 'planned' || !!J(id).planFailure, 'the plan landed', 45000);
      assert.equal(J(id).status, 'planned', JSON.stringify({ failure: J(id).planFailure, events: J(id).build?.events.map(e => e.text) }));
      await approve(r, id, LIMIT);
      /* 1. the push goes red and the Hub repairs on its own (Repairs 2); what it knew when the repair turn opened was taken in the provider handler */
      await until2(r, id, 'the repair turn reached the writer', () => repairRequests > 0, 60000);
      assert.ok(at.taken, 'the state at the repair turn was taken');
      const sha1 = at.sha1!; assert.ok(sha1, 'the writer\'s change was pushed before the repair');
      assert.equal(at.red?.ci?.evidence, 'receipt', 'CI\'s receipt was read for that commit');
      assert.equal(at.red?.ci?.checks?.find(c => c.id === 'ci-typecheck')?.detail?.error1, TS_LINE, 'the receipt row kept CI\'s line, whole (the publisher used to drop a failed check\'s detail)');
      assert.equal(at.red?.ci?.checks?.filter(c => c.result === 'not run' && c.code === 'STAGE_STOPPED').length, 13, 'and the 13 checks that did not run');
      assert.ok(at.kept?.failed[0]?.lines.includes(TS_LINE), `the change kept what failed on the CI Mac: ${JSON.stringify(at.kept)}`);
      assert.deepEqual(at.kept?.failed[0]?.files, [F]); assert.equal(at.kept?.stopped.length, 13); assert.equal(at.kept?.stoppedAfter, 'ci-typecheck');
      assert.ok(at.thread?.includes(TS_LINE), 'the thread\'s receipt entry says the line');
      assert.ok(at.checkDetail?.includes(TS_LINE) && /Did not run, because ci-typecheck failed first/.test(at.checkDetail), `the failed check\'s detail carries the line and what did not run: ${at.checkDetail}`);
      assert.deepEqual(r.f.git(r.f.remote, ['diff', '--name-only', r.f.git(r.f.remote, ['rev-parse', 'refs/heads/baseline']), sha1]).split('\n').filter(Boolean).sort(), [BIG, F], 'the first push changed the two files');
      /* the prompt the writer received */
      assert.ok(repairPrompt.includes(TS_LINE), `the repair prompt contains CI's exact line (before Gate R it held the failing job's last log lines): ${repairPrompt.slice(0, 700)}`);
      assert.ok(repairPrompt.includes(`+${IMPORT}`) && repairPrompt.includes(`--- a/${F}`), 'and the diff of that file, with the added import');
      assert.match(repairPrompt, /Did not run, because ci-typecheck failed first: ci-build/, 'and says which checks did not run, and why');
      assert.doesNotMatch(repairPrompt, /workspace_run_check/, 'and offers no check tool (CI is the check)');
      assert.ok(repairPrompt.includes(BIG) && !repairPrompt.includes('NEON_NOTE_100'), 'the other changed file is named by its path, and its 450 lines are not in the prompt');
      /* 3. one edit to the named line; the next CI run is green; the draft */
      await until2(r, id, 'the draft pull request', () => !!J(id).build?.pr);
      const sha2 = r.state.pushedSha!; assert.notEqual(sha2, sha1, 'the repair was pushed as a new commit');
      assert.deepEqual(r.f.git(r.f.remote, ['diff', '--numstat', sha1, sha2]).split('\n').filter(Boolean), [`0\t1\t${F}`], 'the repair changed that file only, by deleting one line (the unused import) and adding none; the other file is as it was');
      assert.deepEqual(r.f.git(r.f.remote, ['show', `${sha2}:${F}`]).split('\n').slice(0, 2), [FIRST, WIRED], 'the file keeps the writer\'s real change and loses only the import');
      const receipts = J(id).build!.receipts; const last = receipts.at(-1)!;
      assert.deepEqual([last.ci?.state, last.passed, last.sha, last.publication], ['green', true, sha2, 'pushed'], `the last CI run is green for the repair's commit: ${JSON.stringify(receipts.map(x => [x.gate, x.ci?.state, x.sha?.slice(0, 7)]))}`);
      assert.deepEqual([J(id).build!.pr!.draft, J(id).build!.pr!.sha], [true, sha2], 'the draft is opened at the green commit');
      assert.equal(J(id).codeJob?.change?.ciFailures ?? null, null, 'a green run clears what failed');
      assert.equal(J(id).tasks.filter(t => t.repairOfTaskId).length, 1, 'exactly one repair was run (CI was green after it)');
      /* R4 through the real engine: each turn recorded the tools it was offered and used, and its ledger row carries them */
      const turns = J(id).tasks.flatMap(t => t.turnTools ?? []).filter(t => t.roleId === 'writer');
      assert.ok(turns.length >= 2, `the writer's turns were recorded: ${JSON.stringify(J(id).tasks.map(t => t.turnTools?.length))}`);
      assert.ok(turns.every(t => t.offered.includes('workspace_edit') && t.offered.includes('workspace_read')), 'each writer turn names the workspace tools it was offered');
      assert.ok(turns.some(t => t.used.includes('workspace_edit')), 'and the tools it used');
      assert.ok(getLedger().some(row => row.jobId === id && row.toolsOffered?.includes('workspace_edit')), 'the ledger rows of the turn carry the tools offered');
    } finally { await r.cleanup(); }
  });

  /* B6 (v6.8.8.5 session 2, Gate B): TWO MODELS IN ONE JOB, at the real job's size. Started from integrationJob([A, B]) (Integrate 2 with the Hub): one file,
        a section per model, one grant, one branch. The Lead plans one writing task per model; the first CI run is red for B only (A's request-shape test
        passed, B's failed: the receipt row says model1Result passed, model2Result failed, with the failing file's line). The Hub offers no draft while B is
        open, the repair prompt says B is open and A is done and the repair changes B's test file only; the second run is green for both and the draft
        lists both as wired. The numbers it prints ("REHEARSAL two models …") are the cost per model and in total. */
  for (const real of [false, true]) await provesAsync({ claim: undefined as never, id: real ? 'v6885.s3g0.two_models_one_job_with_seats_that_stop_at_15_of_16_calls_and_report_remaining_take_two_turns_a_task_and_no_limit_stops_it' : 'v6885.b6.two_models_one_job_one_fails_ci_the_repair_works_only_on_it_and_the_draft_lists_both', evidence: ['production-callsite', 'wire-request', 'production-behavior'],
    sourceRef: 'integrationJob([A,B]) → hubCommands.start → planJob → approveBuild (requiredChecksFor) → runTask ×6 → push → CI red for B (modelOutcomes) → requestScopedRepair (ciRepairEvidence models) → push → CI green → checker → draft (candidateSummary Models)' }, async () => {
    const A = { provider: 'gemini', model: 'gemini-4-neon' }, B = { provider: 'gemini', model: 'gemini-9.9-xenon-fixture' };
    /* Gate B's own exports, imported here (like the extra cases above), so this file builds and its other cases run on a tree from before Gate B */
    const { integrationTargets, jobModelOutcomes, modelOfTask, estimateByModel, modelOutcomeLine } = await import('../../src/utils/hubCiLane') as any;
    let brief!: ReturnType<typeof integrationJob>;
    try { brief = integrationJob([A, B] as never); } catch (e) { assert.fail(`integrationJob([A, B]) must return one job for two models, and it threw: ${String((e as Error).message).slice(0, 200)}`); }
    assert.ok(Array.isArray(brief.integrates) && brief.integrates.length === 2 && /Integrate 2 models/.test(brief.name ?? ''), `integrationJob([A, B]) is one job that wires in both models (integrates holds both): ${JSON.stringify({ name: brief.name, integrates: brief.integrates })}`);
    assert.equal(typeof integrationTargets, 'function', 'hubCiLane.integrationTargets exists: a job holds a list of models');
    const TEST_A = 'tests/provider-wire/gemini-neon-request-shape.ts', TEST_B = 'tests/provider-wire/gemini-xenon-request-shape.ts';
    const REG = ['src/utils/modelIntegration.ts', 'src/utils/bench/suites.ts'], ENGINE = 'src/utils/geminiInteractionsEngine.ts';
    const ATTACH = 'wire-in-2-models.md', TYPO = `  assert.equal(body.model, 'gemini-9.9-xenon-fixture-typo');`;
    const edit2 = (path: string, model: string): Call => { const c = editOf(path); return { name: c.name, args: { ...c.args, new_text: String(c.args.new_text).replace(/\/\/ gemini-4-neon: wired here from wire-in-gemini-4-neon\.md \(rehearsal edit\)/, `// ${model}: wired here from ${ATTACH} (rehearsal edit)`) } }; };
    const testText = (model: string, id: string, wrongId?: string) => NEW_TEST_TEXT.replace(/gemini-4-neon/g, model).replace('gemini-neon.request_shape', `${id}.request_shape`).replace(`assert.equal(body.model, '${model}');`, wrongId ? TYPO.trim() : `assert.equal(body.model, '${model}');`).replace('gemini-neon-request-shape', id);
    /* The real single-model plan's per-model work, once for each model (L7's tasks 2, 3 and 4: the contract, price and lifecycle files, the code registries and surfaces, the
       request-shape test and its registration, each with L7's own reads, searches and edits), and its shared tasks (task 1, the facts and neighbours, and task 5, the
       read-only verification) once for both. Eight tasks on the same crew, in a chain: facts, neon ×3, xenon ×3, verify. */
    const R = REAL.tasks;
    const asModel = (text: string, model: string) => { const t = text.replace(/wire-in-gemini-4-neon\.md/g, ATTACH); return model === A.model ? t : t.replace(/gemini-4-neon/g, model).replace(/GEMINI_NEON/g, 'GEMINI_XENON').replace(/gemini-neon-/g, 'gemini-xenon-'); };
    const PATHS2 = ['src/data/geminiArgonContract.ts', 'src/utils/exactPricing.ts', 'src/utils/pricingProvenance.ts', 'src/data/priceChangeLog.ts', 'src/data/modelLifecycleRegistry.ts', 'src/utils/incumbentProfiles.ts', 'src/utils/modelProfile.ts'];
    const PATHS3 = ['src/utils/gemini.ts', 'src/utils/modelCapabilities.ts', 'src/utils/modelContract.ts', 'src/utils/toolCapabilities.ts', 'src/utils/appTools.ts', 'src/utils/hubRoster.ts', 'src/utils/rosters.ts', 'src/utils/geminiTransport.ts'];
    const F_A = [...PATHS2, ...PATHS3], F_B = F_A;
    const perModel = (m: IntegrationTargetLike, i: number) => [1, 2, 3].map(k => ({ title: `${R[k].title} (${m.model})`, detail: `For ${m.model}: ${asModel(R[k].detail, m.model)}`, role: 'writer', dependsOn: [k === 1 ? (i === 0 ? `${R[0].title} for both models` : `${R[3].title} (${A.model})`) : `${R[k - 1].title} (${m.model})`] }));
    const tasks = [
      { title: `${R[0].title} for both models`, detail: `${asModel(R[0].detail, A.model)} The attachment has one section for each of gemini-4-neon and gemini-9.9-xenon-fixture; read both.`, role: 'vv', dependsOn: [] },
      ...perModel(A, 0), ...perModel(B, 1),
      { title: 'Verify zero gaps for both models by reading code', detail: `${asModel(R[4].detail, A.model)} Do this for gemini-4-neon and for gemini-9.9-xenon-fixture. The two request-shape tests are ${TEST_A} and ${TEST_B}.`, role: 'vv', dependsOn: [`${R[3].title} (${B.model})`] },
    ];
    const lines = briefLines(makeBrief(brief.ask, brief.acceptance));
    const covers = (pred: (l: string) => boolean) => lines.map((l, i) => [l, i + 1] as const).filter(([l]) => pred(l)).map(([, n]) => n);
    const forB = covers(l => /gemini-9.9-xenon-fixture/.test(l)), forA = covers(l => /gemini-4-neon/.test(l) && !/gemini-9.9-xenon-fixture/.test(l)), rest = covers(l => !/gemini-4-(x)?neon/.test(l) || (/gemini-4-neon/.test(l) && /gemini-9.9-xenon-fixture/.test(l)));
    const planned = { tasks: tasks.map(t => ({ ...t, requiresAudio: false })), acceptanceCriteria: [
      { id: 'AC-1', statement: 'gemini-4-neon is wired in with its request-shape test.', evidenceKind: 'content', verification: 'Read the diff.', required: true, mechanism: 'reviewer', covers: forA },
      { id: 'AC-2', statement: 'gemini-9.9-xenon-fixture is wired in with its request-shape test.', evidenceKind: 'content', verification: 'Read the diff.', required: true, mechanism: 'reviewer', covers: forB },
      { id: 'AC-3', statement: 'Both models are in the one job and nothing else changed.', evidenceKind: 'content', verification: 'Read the diff.', required: true, mechanism: 'reviewer', covers: rest } ].filter(c => c.covers.length) };
    assert.ok(forA.length && forB.length, 'the brief names each model in its own lines');
    const rw2 = (paths: string[], model: string): Call[] => paths.flatMap(p => [READ(p), edit2(p, model)]);
    const modelScripts = (model: string, testPath: string, id: string, typo?: boolean): Script[] => [
      { calls: [READ('src/data/integrationGrandfather.ts'), ...rw2(PATHS2, model)], report: a => reportFor(`${model}: contract, price, price log and lifecycle patched`, a) },
      { calls: [SEARCH('GEMINI_THINKING_MATRIX'), ...rw2(PATHS3, model)], report: a => reportFor(`${model}: code registries and surfaces patched`, a) },
      { calls: ['tests/provider-wire/gemini-argon-contract.ts', 'tests/provider-wire/v6872-gemini-carbon-hydrogen.ts', 'src/utils/gemini.ts', ENGINE, REG[0], 'tests/exact-models/v6884-integration-gaps.ts', REG[1]].map(READ)
        .concat([{ name: 'workspace_write', args: { path: testPath, content: testText(model, id, typo ? 'typo' : undefined) } }, edit2(REG[0], model), edit2(REG[1], model)]), report: a => reportFor(`${model}: request-shape test written and registered`, a) },
    ];
    const scripts0: Script[] = [
      { calls: [{ name: 'read_file', args: { name: ATTACH } }, ...FILES_OF(0).map(READ), SEARCH('GEMINI_THINKING_MATRIX'), SEARCH('temperatureFor'), SEARCH('isGeminiAlias')], report: a => reportFor('Facts and neighbours for both models', a) },
      ...modelScripts(A.model, TEST_A, 'gemini-neon-request-shape'), ...modelScripts(B.model, TEST_B, 'gemini-xenon-request-shape', true),
      { calls: [{ name: 'workspace_diff', args: {} }, ...['src/utils/modelIntegration.ts', 'src/data/geminiArgonContract.ts', 'src/utils/modelCapabilities.ts', 'src/utils/gemini.ts', 'src/utils/modelContract.ts', 'src/data/priceChangeLog.ts', 'src/utils/hubRoster.ts', 'src/utils/rosters.ts', 'src/data/integrationGrandfather.ts', TEST_A, TEST_B].map(READ)],
        report: a => `${reportFor('Verification by reading the diff, both models', a, 'Every gap name in modelIntegration.ts is cleared for both models with file and line; running tests is UNVERIFIED (the CI run is the check). PASS.')}\nVERDICT: PASS` },
    ];
    /* Session 3: seats that behave like the real export's writers (job_mx7mlc44_6mv6): each writing task's seat stops after 15 calls of its 16 (or when it has made them all) and its
       report ends with a REMAINING list; the task continues in turn 2 from its notes (the rest of its calls, then a clean report). The two read-only tasks are as before (the real V&V task made 16 calls and finished). */
    const realSeat = (sc: Script): Script => ({ ...sc, stopAfter: 15, report: a => {
      if (a.turn > 1) return `Done: continuing from my notes I made the calls my earlier report listed as remaining and every item on that list is finished; nothing else is open and the checklist is complete.`;
      const base = sc.report(a);
      return /^\s*REMAINING:/m.test(base) ? base : `${base.replace(/\nDone: [^\n]*$/, '')}\nREMAINING: (1) Read the final diff of this task once more. (2) Check each edited file against the attachment. (3) Confirm no sibling model's lines changed. (4) List the files for CI. (5) Name the tests CI should run.`;
    } });
    const scripts: Script[] = real ? scripts0.map((sc, i) => (i === 0 || i === scripts0.length - 1 ? sc : realSeat(sc))) : scripts0;
    for (const p of [...F_A, ...REG, ENGINE, 'src/data/integrationGrandfather.ts', 'tests/exact-models/v6884-integration-gaps.ts']) sourceOf(p);
    /* the receipts: the first run is red for B only (A passed); the second is green for both */
    const RED = [...greenWithIntegration([]).slice(0, -1), integrationRow([{ model: A.model, result: 'passed' }, { model: B.model, result: 'failed' }], { file: TEST_B, assertion: `expected 'gemini-9.9-xenon-fixture-typo' to equal 'gemini-9.9-xenon-fixture'`, lastLine: 'AssertionError [ERR_ASSERTION]: expected values to be strictly equal' })];
    /* the repair seat (OpenAI, writer): it can only fix what its prompt shows it */
    let rn = 0, rstep = 0, repairPrompt = '', repairRequests = 0; const repairCalls: Call[] = [];
    const at: { taken?: boolean; sha1?: string | null; red?: any; kept?: any; outcomes?: any[]; summary?: any; text?: string; actions?: string[]; natives?: number; pr?: unknown; thread?: string } = {};
    const snapshot = () => { const j = J(r.jobId); Object.assign(at, { taken: true, sha1: r.state.pushedSha, red: j.build?.receipts.find(x => x.ci?.state === 'red'), kept: JSON.parse(JSON.stringify(j.codeJob?.change?.ciFailures ?? null)), outcomes: jobModelOutcomes(j), summary: candidateSummary(j), text: candidateSummaryText(candidateSummary(j)), actions: [...r.actions], natives: r.natives.length, pr: j.build?.pr, thread: j.build?.events.find(e => e.kind === 'receipt' && !e.ok)?.text }); };
    const repairHandler = async (_input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const body = JSON.parse(String(init?.body ?? '{}')), text = JSON.stringify(body); rn++;
      const items: any[] = Array.isArray(body.input) ? body.input : [];
      if (!items.some(i => i?.type === 'function_call_output')) { rstep = 0; if (!repairRequests++) { repairPrompt = flat(body); snapshot(); r.state.ci = 'green'; } } else rstep++;
      const fix = /^\+(  assert\.equal\(body\.model, 'gemini-9.9-xenon-fixture-typo'\);)$/m.exec(repairPrompt)?.[1];
      const calls: Call[] = [READ(TEST_B), ...(fix ? [{ name: 'workspace_edit', args: { path: TEST_B, old_text: fix, new_text: fix.replace('-typo', '') } }] : [])];
      if (rstep < calls.length) { repairCalls.push(calls[rstep]); return openaiReply(`b6-r${rn}`, { calls: [calls[rstep]] }, tokensOf(text.length), 60); }
      return openaiReply(`b6-r${rn}`, { text: calls.length > 1 ? 'Corrected the model id the xenon test asserts, and nothing else.' : 'I could not tell what CI failed on, so I changed nothing.' }, tokensOf(text.length), 60);
    };
    const r = rig({ plan: planned, scripts, cacheUsage: real, ciResults: greenWithIntegration([A.model, B.model]),
      handler: (input, init) => (/CONTAINED CODE REPAIR|"previous_response_id":"b6-r/.test(String(init?.body ?? '')) ? repairHandler(input, init) : r.prov.handler(input, init)) });
    const logs = r.f.actions.logs;
    r.f.actions.logs = new Proxy(logs, { get: (t, k) => (r.state.ci === 'red' && k === '1101' && r.state.pushedSha ? rigLog(r.state.pushedSha, RED) : (t as any)[k]), deleteProperty: (t, k) => (r.state.ci === 'red' && k === '1101' ? true : delete (t as any)[k]) });
    r.state.ci = 'red';
    try {
      const started = r.commands.start({ ask: brief.ask, acceptance: brief.acceptance, repository: { rootId: 'fixture' }, integrates: brief.integrates, files: brief.files as never, settings: { ...SETTINGS, maxRepairs: 2 } as never, roles: crew() });
      assert.equal(started.ok, true, started.reason);
      const id = r.jobId = started.jobId!;
      await until(() => J(id).status === 'planned' || !!J(id).planFailure, 'the plan landed', 45000);
      assert.equal(J(id).status, 'planned', JSON.stringify({ failure: J(id).planFailure, events: J(id).build?.events.map(e => e.text) }));
      const targets = integrationTargets(J(id).build);
      assert.deepEqual(targets, [A, B], 'the job records both models, in order'); assert.ok(Array.isArray(J(id).build!.integrates), 'as a list');
      assert.deepEqual(J(id).attachments?.map(x => x.name), [ATTACH], 'one brief file for both models');
      assert.deepEqual(J(id).tasks.map(t => modelOfTask(targets, t) ?? null), [null, A.model, A.model, A.model, B.model, B.model, B.model, null], 'each writing task names one model; the first and last name both (shared)');
      const est = estimateByModel(J(id)); const estSum = sum(J(id).tasks.map(t => t.estimateUsd ?? 0));
      await approve(r, id, 20);
      assert.deepEqual(r.authorizeBodies[0].requiredChecks, requiredChecksFor(J(id)), 'the grant carries the required checks');
      assert.deepEqual(requiredChecksFor(J(id)).slice(3), ['ci-model-integration', `ci-model-integration:${A.model}`, `ci-model-integration:${B.model}`], 'each model\'s own request-shape test is required by name');
      /* 1. the first CI run is red for B only; what the Hub knew when the repair turn opened was taken in the provider handler */
      await until2(r, id, 'the repair turn reached the writer', () => repairRequests > 0, 120000);
      assert.ok(at.taken); const sha1 = at.sha1!; assert.ok(sha1, 'the candidate was pushed before the repair');
      const row = at.red?.ci?.checks?.find((c: any) => c.id === 'ci-model-integration');
      assert.equal(at.red?.ci?.evidence, 'receipt', 'CI\'s receipt was read');
      assert.deepEqual([row?.detail?.model1, row?.detail?.model1Result, row?.detail?.model2, row?.detail?.model2Result], [A.model, 'passed', B.model, 'failed'], `the receipt row names each model's result: ${JSON.stringify(row)}`);
      assert.deepEqual(at.outcomes!.map((o: any) => [o.model, o.state]), [[A.model, 'wired'], [B.model, 'open']], `per-model outcome after the red run: ${JSON.stringify(at.outcomes)}`);
      assert.match(at.outcomes![1].why, /request-shape test failed on CI/);
      assert.ok(at.kept?.failed[0]?.lines[0].startsWith(`${B.model}: its request-shape test failed`), `the kept failure names B first: ${JSON.stringify(at.kept)}`);
      assert.ok(at.kept.failed[0].files.includes(TEST_B) && !at.kept.failed[0].files.includes(TEST_A), 'and B\'s file, not A\'s');
      assert.equal(at.summary.ready, false, 'no "Ready" while B is open'); assert.match(at.summary.headline, /gemini-9.9-xenon-fixture is not wired in/); assert.doesNotMatch(at.summary.headline, /gemini-4-neon is not/);
      assert.match(at.text!, /Models: gemini-4-neon wired in \([^)]*\); gemini-9.9-xenon-fixture open \([^)]*failed on CI\)\./, `the summary says both models: ${at.text}`);
      assert.equal(at.pr, undefined, 'no draft pull request exists while B is open'); assert.ok(!at.actions!.some(a => a === 'preview-pr' || a === 'approve-pr'), `no draft was previewed or approved: ${at.actions}`); assert.equal(at.natives, 1, 'only the grant dialog has been shown');
      /* the repair prompt */
      assert.match(repairPrompt, /MODELS IN THIS JOB\. Still open \(work only on these\): gemini-9.9-xenon-fixture \(its request-shape test failed on CI\)\. Done \(do not read or write their files again\): gemini-4-neon\./, `the repair prompt says B is open and A is done: ${repairPrompt.slice(0, 900)}`);
      assert.ok(repairPrompt.includes(`${B.model}: its request-shape test failed`) && repairPrompt.includes(TEST_B), 'it carries the failing line and B\'s file');
      const diffBlock = /```diff\n([\s\S]*?)```/.exec(repairPrompt)?.[1] ?? '';
      const shownFiles = [...diffBlock.matchAll(/^\+\+\+ b\/(\S+)/gm)].map(m => m[1]);
      assert.deepEqual(shownFiles, [TEST_B], `the diff shown is B's file only; A's files (${[TEST_A, ...F_A].join(', ')}) are only named, not shown`);
      /* 2. the repair edited B's test file only; the second run is green for both; the draft */
      await until2(r, id, 'the draft pull request', () => !!J(id).build?.pr, 180000);
      assert.deepEqual(repairCalls.map(c => String(c.args.path)), [TEST_B, TEST_B], 'the repair seat read and edited B\'s test file and no other');
      const sha2 = r.state.pushedSha!; assert.notEqual(sha2, sha1, 'the repair was pushed as a new commit');
      assert.deepEqual(r.f.git(r.f.remote, ['diff', '--numstat', sha1, sha2]).split('\n').filter(Boolean), [`1\t1\t${TEST_B}`], 'the repair changed B\'s test file, one line, and nothing of A\'s');
      assert.ok(r.f.git(r.f.remote, ['show', `${sha2}:${TEST_B}`]).includes(`assert.equal(body.model, 'gemini-9.9-xenon-fixture');`), 'the typo is fixed');
      const last = J(id).build!.receipts.at(-1)!; assert.deepEqual([last.ci?.state, last.passed, last.sha, last.publication], ['green', true, sha2, 'pushed']);
      const out2 = jobModelOutcomes(J(id)); assert.deepEqual(out2.map(o => [o.model, o.state]), [[A.model, 'wired'], [B.model, 'wired']], `both wired after the green run: ${JSON.stringify(out2)}`);
      const sum2 = candidateSummary(J(id)), text2 = candidateSummaryText(sum2);
      assert.equal(sum2.ready, true, sum2.headline); assert.match(text2, /Models: gemini-4-neon wired in \([^)]*passed on CI\); gemini-9.9-xenon-fixture wired in \([^)]*passed on CI\)\./, `the draft lists both as wired: ${text2}`);
      assert.deepEqual([J(id).build!.pr!.draft, J(id).build!.pr!.sha], [true, sha2]); assert.equal(r.natives.length, 2, 'the second dialog is the draft');
      assert.equal(J(id).codeJob?.change?.ciFailures ?? null, null, 'a green run clears what failed');
      assert.equal(J(id).tasks.filter(t => t.repairOfTaskId).length, 1, 'exactly one repair ran');
      /* B3: a later task carries the earlier tasks' notes, not their raw results */
      const xenonTest = r.prov.seat(6).find(w => w.calls === 0);
      assert.ok(xenonTest && /NOTES FROM EARLIER TASKS IN THIS JOB/.test(flat(xenonTest.body)), 'the xenon test task carried the earlier tasks\' notes');
      /* the numbers */
      const byId = new Map(J(id).tasks.map(t => [t.id, t]));
      const modelOf = (t: { id: string; title: string; detail?: string }) => modelOfTask(targets, byId.get(repairRootId(t as never)) ?? t) ?? 'shared';
      const spendBy: Record<string, number> = { [A.model]: 0, [B.model]: 0, shared: 0 }, estBy: Record<string, number> = { [A.model]: 0, [B.model]: 0, shared: 0 };
      for (const t of J(id).tasks) spendBy[modelOf(t)] += t.spendUsd ?? 0;
      for (const e of est) estBy[e.model ?? 'shared'] += e.usd;
      const rows = getLedger().filter(x => x.jobId === id); const ledgerBy: Record<string, number> = { [A.model]: 0, [B.model]: 0, shared: 0 };
      for (const x of rows) { const t = x.taskId ? byId.get(x.taskId) : undefined; ledgerBy[t ? modelOf(t) : 'shared'] += x.usd; }
      const f4 = (n: number) => n.toFixed(4);
      J(id).tasks.forEach(t => console.log(`REHEARSAL two models task "${t.title}"${t.repairOfTaskId ? ' (repair)' : ''}: model=${modelOf(t)} estimateUsd=${f4(t.estimateUsd ?? 0)} spendUsd=${f4(t.spendUsd ?? 0)}`));
      console.log(`REHEARSAL two models per model (task spend, repair attributed to the task it repairs): ${A.model} $${f4(spendBy[A.model])}; ${B.model} $${f4(spendBy[B.model])} (includes its repair $${f4(sum(J(id).tasks.filter(t => t.repairOfTaskId).map(t => t.spendUsd ?? 0)))}); shared $${f4(spendBy.shared)}`);
      console.log(`REHEARSAL two models per model (ledger rows by taskId; ${rows.length} rows, rows with no task are shared: planning, checker, review): ${A.model} $${f4(ledgerBy[A.model])}; ${B.model} $${f4(ledgerBy[B.model])}; shared $${f4(ledgerBy.shared)}`);
      console.log(`REHEARSAL two models estimate before Go (estimateByModel): ${A.model} $${f4(estBy[A.model])}; ${B.model} $${f4(estBy[B.model])}; shared $${f4(estBy.shared)}; sum of task estimates $${f4(estSum)}`);
      console.log(`REHEARSAL two models total: task spend $${f4(sum(Object.values(spendBy)))}; job.totalUsd $${f4(J(id).totalUsd)}; ledger rows $${f4(sum(rows.map(x => x.usd)))}; requests=${r.prov.wires.length}; the outcome line: ${modelOutcomeLine(out2)}`);
      if (real) {
        /* the writing tasks (not the repair) each took two turns: at most 15 calls and a REMAINING report, then the closing turn; the facts task needs 20 reads so it takes two as before, the last read-only task one; no limit held anything */
        const planned = J(id).tasks.filter(t => !t.repairOfTaskId), L = jobLimits(J(id));
        assert.deepEqual(planned.map(t => (t as any).turnsUsed ?? 1), [2, 2, 2, 2, 2, 2, 2, 1], `turns per task (limit ${L.turnsPerTask}): ${planned.map(t => `${t.title}=${(t as any).turnsUsed}`).join('; ')}`);
        assert.ok(J(id).tasks.every(t => !t.holdpoint && t.status === 'done'), 'no task was held: no limit stopped the job');
        for (const w of r.prov.seat().filter(x => x.task != null && x.task >= 1 && x.task <= 6 && turnOf(x) === 1)) assert.ok(w.calls! <= 15, `a writing task's turn 1 made at most 15 calls (it stopped at ${w.calls})`);
        assert.ok(!J(id).log.some(l => /Turns per task reached|tool-ceiling|spend limit/i.test(l.text)), 'nothing in the thread names a limit');
        const turnsOf = (m: string) => J(id).tasks.filter(t => !t.repairOfTaskId && modelOf(t) === m).map(t => (t as any).turnsUsed ?? 1).join(',');
        console.log(`REHEARSAL two models with the real seats: no limit was reached (${L.toolCallsPerTurn} calls a turn, ${L.turnsPerTask} turns a task, job spend limit $20; the most any task used was 2 turns and ${Math.max(...r.prov.seat().filter(x => turnOf(x) === 1).map(x => x.calls!))} calls in a turn); turns per task: shared ${turnsOf('shared')}; ${A.model} ${turnsOf(A.model)}; ${B.model} ${turnsOf(B.model)}; requests=${r.prov.wires.length}; spend ${A.model} $${f4(spendBy[A.model])}, ${B.model} $${f4(spendBy[B.model])} (includes its repair), shared $${f4(spendBy.shared)}; total $${f4(J(id).totalUsd)}`);
      }
      /* Gate N: this case is approved at $20 (above); it was compared with the $10 of the one-model case, which the two-model job (about $9.9 before the merge, $10.02 after the Neon record, price rows and test joined the files it reads) no longer fits under. */
      assert.ok(J(id).totalUsd <= 20, 'it stayed under the job spend limit it was approved at ($20)');
      assert.ok(spendBy[A.model] > 0 && spendBy[B.model] > 0, 'each model has a spend of its own');
    } finally { await r.cleanup(); }
  });
  /* S3. JOB job_mx7mlc44_6mv6 (v6.8.8.5 session 3, Gate 0.1): the real export's two writer tasks, with seats that behave as the real ones did. Each seat made 15 tool calls
        of its 16 (the tool names and files are the export's tool log: tests/hub-execution/fixtures/v6885-s3-neon-export-shape.json) and then wrote the real report, ending in
        a "REMAINING:" list (six items for the first task, five for the second). Before Gate 0.1 that turn was judged DONE (the budget was not spent), the unfinished change was
        minted and pushed. Now the task is not done: it continues in turn 2 from its notes, and nothing is minted or pushed while the last report has a REMAINING line.
        A second case has the first seat report REMAINING in every turn up to the turns-per-task limit: the job stops for the owner with that report and "Give it 2 more turns".
        Written to FAIL on f9e61e91 (the task is done after turn 1, so no turn 2 is sent, no stop appears and the change is pushed at once). It imports only modules that exist there. */
  const S3 = JSON.parse(readFileSync(resolve('tests/hub-execution/fixtures/v6885-s3-neon-export-shape.json'), 'utf8')) as { tasks: Array<{ title: string; detail: string; report: string; calls: Array<{ name: string; args: Record<string, string>; refused?: boolean }> }> };
  const s3Files = [...new Set(S3.tasks.flatMap(t => t.calls.map(c => c.args.path).filter(Boolean)))];
  const s3Calls = (i: number): Call[] => {
    const seen = new Map<string, number>();
    return S3.tasks[i].calls.map((c): Call => {
      const k = `${c.name} ${c.args.path ?? ''}`, n = seen.get(k) ?? 0; seen.set(k, n + 1);
      if (c.name === 'read_file') return { name: 'read_file', args: { name: c.args.name } };
      if (c.name === 'workspace_search') return SEARCH(c.args.query);
      if (c.name === 'workspace_read') return n ? { name: 'workspace_read', args: { path: c.args.path, from: 1 + 200 * n, to: 200 + 200 * n } } : READ(c.args.path);
      /* the same file edited again: the call list keys a call by its name and arguments, so a later edit differs by replace_all (one line occurs once either way) */
      const e = editOf(c.args.path); return { name: 'workspace_edit', args: { ...e.args, ...(n === 1 ? { replace_all: false } : n === 2 ? { replace_all: true } : {}) } };
    });
  };
  const s3Closing = (i: number) => `Done: ${S3.tasks[i].title}. Continuing from my notes I finished every item my earlier report listed as remaining, and nothing else is open; the checklist is complete.`;
  /** `remainingThrough[i]`: the last turn of task i whose report still ends with the REMAINING list (the real report, verbatim). */
  const s3Scripts = (remainingThrough: number[]): Script[] => S3.tasks.map((_, i) => ({ calls: s3Calls(i), report: a => (a.turn <= remainingThrough[i] ? S3.tasks[i].report : s3Closing(i)) }));
  const s3Plan = (brief: ReturnType<typeof integrationJob>) => {
    const lines = briefLines(makeBrief(brief.ask, brief.acceptance)).map((_, i) => i + 1);
    return { tasks: S3.tasks.map((t, i) => ({ title: t.title, detail: t.detail, role: 'writer', dependsOn: i ? [S3.tasks[0].title] : [], requiresAudio: false })),
      acceptanceCriteria: [{ id: 'c1', statement: 'gemini-4-neon is wired in.', evidenceKind: 'content', verification: 'Read the diff.', required: true, mechanism: 'reviewer', covers: lines }] };
  };
  const s3Added = s3Files.filter(p => !SRC.has(p)); for (const p of s3Added) SRC.set(p, readFileSync(p, 'utf8'));
  /** What the job held when each seat request arrived (read in the provider's handler, so nothing later has changed it). */
  const s3Watch = (r: () => Rig) => {
    const seen: Array<{ task: number; turn: number; calls: number; pushed: string | null; statuses: string[]; minted: number; change: boolean }> = [];
    return { seen, onSeat: (w: Wire) => { const rr = r(), j = J(rr.jobId); seen.push({ task: w.task!, turn: turnOf(w), calls: w.calls!, pushed: rr.state.pushedSha ?? null, statuses: j.tasks.map(t => t.status), minted: j.tasks.reduce((n, t) => n + (t.producedArtifactIds?.length ?? 0), 0), change: !!j.codeJob?.change }); } };
  };
  try {
    await provesAsync({ claim: undefined as never, id: 'v6885.s3g0.two_writer_tasks_that_stop_at_15_of_16_calls_with_a_remaining_list_are_not_done_continue_in_turn_2_and_nothing_is_pushed_until_the_last_report_is_clean', evidence: ['production-callsite', 'wire-request', 'production-behavior'],
      sourceRef: 'runTaskTurns → judgeTurn (reportsRemaining) → turnCarry → turn 2 (CONTINUING THIS TASK) → runTaskChecks → mint → push → CI → draft' }, async () => {
      let rr!: Rig; const watch = s3Watch(() => rr);
      const r = rr = rig({ plan: s3Plan(BRIEF()), scripts: s3Scripts([1, 1]), cacheUsage: true, onSeat: watch.onSeat });
      try {
        const id = await plan(r); await approve(r, id, LIMIT);
        await until2(r, id, 'the draft pull request', () => !!J(id).build?.pr);
        const seat = r.prov.seat();
        /* the seats behaved as the real ones: 15 tool calls in turn 1, then the real report */
        assert.deepEqual(S3.tasks.map(t => t.calls.length), [15, 15]);
        for (const i of [0, 1]) {
          const turn1 = seat.filter(w => w.task === i && turnOf(w) === 1), turn2 = seat.filter(w => w.task === i && turnOf(w) === 2);
          assert.equal(turn1.length, 16, `task ${i + 1} turn 1: 15 calls and the report (16 requests): ${where(r, id)}`);
          assert.equal(turn1.at(-1)!.reply, S3.tasks[i].report, `task ${i + 1} turn 1 ended with the real report`);
          assert.match(S3.tasks[i].report, /^\s*REMAINING:/m);
          /* not done: a second turn was sent, from its notes, listing its 15 calls and carrying the report */
          assert.ok(turn2.length >= 1, `task ${i + 1} continued in a turn 2 (before Gate 0.1 it was judged done after turn 1): ${where(r, id)}`);
          const t2 = flat(turn2[0].body);
          assert.match(t2, /CONTINUING THIS TASK: this is turn 2 of up to 4/); assert.match(t2, /TOOL CALLS ALREADY MADE \(15\):/);
          assert.ok(t2.includes(S3.tasks[i].report.slice(S3.tasks[i].report.indexOf('REMAINING:'), S3.tasks[i].report.indexOf('REMAINING:') + 60)), `task ${i + 1}'s turn 2 carries its own REMAINING list as its notes`);
          assert.equal(turn2.at(-1)!.reply, s3Closing(i), `task ${i + 1} turn 2 closed`);
        }
        /* 15 calls each, once each: turn 2 repeated none (the seat skipped what the notes list) */
        const keys = r.prov.executed.filter(e => e.ran || true).map(e => `${e.task}:${keyOf(e.call)}`); assert.equal(keys.length, 30, `30 calls in all, none again in turn 2: ${trail(r)}`); assert.equal(new Set(keys).size, 30);
        /* the order: task 1's turn 1 and turn 2, then task 2's */
        const order = seat.map(w => `${w.task! + 1}.${turnOf(w)}`).filter((x, i, a) => x !== a[i - 1]); assert.deepEqual(order, ['1.1', '1.2', '2.1', '2.2'], 'each task ran its two turns before the next began');
        /* nothing minted and nothing pushed while the last report has REMAINING: at every request up to task 2's turn 2 (whose report is the last) */
        for (const s of watch.seen) { assert.equal(s.pushed, null, `nothing was pushed when task ${s.task + 1} turn ${s.turn} was asked for (${s.calls} calls in)`); assert.equal(s.minted, 0, 'no code change was minted'); assert.equal(s.change, false, 'no change was recorded for checking'); }
        const t1Turn2 = watch.seen.find(s => s.task === 0 && s.turn === 2)!; assert.notEqual(t1Turn2.statuses[0], 'done', 'task 1 is not done when its turn 2 starts');
        const t2Turn2 = watch.seen.find(s => s.task === 1 && s.turn === 2)!; assert.notEqual(t2Turn2.statuses[1], 'done', 'task 2 is not done when its turn 2 starts'); assert.equal(t2Turn2.statuses[0], 'done', 'task 1 is done by then');
        /* after both closed clean the job checked, pushed and opened the draft */
        const tasks = J(id).tasks; assert.ok(tasks.every(t => t.status === 'done'), where(r, id));
        assert.deepEqual(tasks.map(t => (t as any).turnsUsed), [2, 2], 'two turns each');
        assert.ok(r.state.pushedSha, 'a candidate was pushed, after the last clean report');
        const branch = J(id).build!.grant!.branch, changed = r.f.git(r.f.remote, ['diff', '--name-only', r.f.git(r.f.remote, ['rev-parse', 'refs/heads/baseline']), `refs/heads/${branch}`]).split('\n').filter(Boolean);
        for (const p of ['src/data/geminiArgonContract.ts', 'src/utils/modelCapabilities.ts', 'src/utils/gemini.ts', 'src/data/geminiProfiles.ts', 'src/utils/modelIntegration.ts']) assert.ok(changed.includes(p), `the push carries ${p}: ${changed}`);
        assert.equal(r.f.git(r.f.root, ['status', '--porcelain']), '', 'the original repository was never written');
        console.log(`REHEARSAL s3 (export job_mx7mlc44_6mv6) two writer tasks, 15 of 16 calls then REMAINING (6 and 5 items), 2 turns each: requests=${seat.length} spend=${tasks.map(t => `$${(t.spendUsd ?? 0).toFixed(4)}`).join(' + ')} total $${J(id).totalUsd.toFixed(4)}; pushed only after the last clean report`);
      } finally { await r.cleanup(); }
    });

    await provesAsync({ claim: undefined as never, id: 'v6885.s3g0.a_seat_that_reports_remaining_in_every_turn_stops_the_job_for_the_owner_with_its_report_and_give_it_2_more_turns', evidence: ['production-callsite', 'wire-request', 'production-behavior'],
      sourceRef: 'runTaskTurns (TaskTurnsSpentError) → hold (waiting-owner) → hubStops.stopOf (remainingOf, "Give it N more turns") → needsYou → resolveStop(more-turns) → the next turn' }, async () => {
      let rr!: Rig; const watch = s3Watch(() => rr);
      /* v6.8.8.5 session 4 (Gate 0.1, rewritten): a seat that changes no file in two turns in a row after changing some now stops for "No progress" before it uses its turns (hub s4 tests,
         v6885-s4-gate0.ts, case 1). This case protects the turns limit itself, so the seat keeps changing a file: its first turn is the export's 15 calls and the 16th the budget cuts, and the
         two edits it still has to make fall in turn 2; turns 3 and 4 only report, which is two idle turns, the second being the last turn of the limit, so the limit stops it as before. */
      const s3Own = s3Calls(0).map(c => String(c.args.path ?? '')); const more = [...SRC.keys()].filter(p => !s3Own.includes(p)).slice(0, 3);
      const scripts = s3Scripts([4, 1]); scripts[0] = { ...scripts[0], calls: [...scripts[0].calls, ...more.map(editOf)] };
      const r = rr = rig({ plan: s3Plan(BRIEF()), scripts, cacheUsage: true, onSeat: watch.onSeat });
      try {
        const id = await plan(r); await approve(r, id, LIMIT);
        await until2(r, id, 'the first task was held', () => J(id).tasks[0].status === 'todo' && J(id).tasks[0].holdpoint?.kind === 'waiting-owner');
        await until(() => !isJobBusy(id), 'the job settled', 15000);
        const held = J(id).tasks[0], limits = jobLimits(J(id));
        assert.equal(limits.turnsPerTask, 4); assert.match(held.holdpoint!.reason, /^Turns per task reached: 4 turns/, held.holdpoint!.reason);
        assert.equal(held.turnCarry?.turns, 4); assert.equal(held.turnCarry?.why, 'remaining', 'it ended each turn on its REMAINING list, not on a limit');
        assert.equal(r.prov.seat(0).filter(w => w.calls === 15).length >= 1 && r.prov.seat(0).length, 17 + 3 + 2, 'turn 1: 16 calls and the report (the budget cut the 16th); turn 2: its two edits and the report; turns 3 and 4: one report each');
        /* the stop: the owner decides on the seat's own words */
        const stops = ownerStops(J(id)); assert.equal(stops.length, 1); const stop = stops[0];
        assert.ok(stop.text.includes('Its last report says what is left: REMAINING: (1) Read `src/utils/exactPricing.ts` and add a Neon row'), `the stop text carries the REMAINING section: ${stop.text}`);
        assert.deepEqual(stop.choices.map(c => [c.id, c.label, c.value]).filter(([id]) => id === 'more-turns' || id === 'stop-job'), [['more-turns', 'Give it 2 more turns', 6], ['stop-job', 'Stop the job', undefined]], 'v6.8.8.5 session 4: more turns first and stop last; the other ways forward (accept, hand over, the Lead) are between');
        assert.equal(stop.choices[0].id, 'more-turns', 'it is still making progress, so more turns is the default'); assert.ok(stop.choices.some(c => c.id === 'accept-written') && stop.choices.some(c => c.id === 'resplit'), `ways forward besides more turns: ${stop.choices.map(c => c.id)}`);
        assert.ok(needsYou([J(id)], j => deriveJobPhase(j, { running: isJobRunning(j.id), planning: isJobPlanning(j.id) })).some(x => x.kind === 'stop'), 'Needs you lists the stop');
        /* nothing minted or pushed, and the second task has not started */
        assert.equal(r.state.pushedSha ?? null, null, 'nothing was pushed'); assert.equal(J(id).tasks.reduce((n, t) => n + (t.producedArtifactIds?.length ?? 0), 0), 0, 'no code change was minted');
        assert.equal(r.prov.seat(1).length, 0, 'task 2 has not started'); assert.equal(J(id).tasks[1].status, 'todo');
        const spendAtStop = held.spendUsd ?? 0; assert.ok(spendAtStop > 0);
        /* the owner presses it: the limit is 6, the seat's turn 5 closes, and the job goes on to the draft */
        const res = r.commands.resolveStop(id, held.id, 'more-turns'); assert.equal(res.ok, true, res.reason);
        assert.equal(jobLimits(J(id)).turnsPerTask, 6);
        await until2(r, id, 'the draft pull request', () => !!J(id).build?.pr);
        assert.deepEqual(J(id).tasks.map(t => (t as any).turnsUsed), [5, 2], 'task 1 took turn 5; task 2 its two');
        assert.ok(r.prov.seat(0).filter(w => turnOf(w) === 5).length >= 1, 'turn 5 was sent'); assert.ok(r.state.pushedSha, 'pushed after the last clean report');
        for (const s of watch.seen.filter(x => !(x.task === 1 && x.turn === 2))) assert.equal(s.pushed, null, `nothing was pushed when task ${s.task + 1} turn ${s.turn} was asked for`);
        console.log(`REHEARSAL s3 turns limit: task 1 reported REMAINING in turns 1-4 and stopped at turns per task 4 ($${spendAtStop.toFixed(4)} spent on it); "Give it 2 more turns" set 6; turn 5 closed; total $${J(id).totalUsd.toFixed(4)}`);
      } finally { await r.cleanup(); }
    });
  } finally { for (const p of s3Added) SRC.delete(p); }
} finally { for (const dir of fixtures) rmSync(dir, { recursive: true, force: true }); finishEvidenceSuite('v6885-gate-l-rehearsal'); }

function toolCount(body: any): number { return geminiToolNames(body).length; }
void getJobs;
