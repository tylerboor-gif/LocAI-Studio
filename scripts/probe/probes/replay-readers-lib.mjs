// v6.8.8.7 session 1, Gate T (T2) — stage `replay-1`: who should read a turn, measured, not wired. For each of the conversation
// replay's 24 made-up sentences (scripts/probe/replay-script.json), given the turns before it in its conversation (his
// sentences, and her replies from the last replay run's records when there is one), each reader names an act and is scored
// against the sentence's `act`:
//   today  the live typed decision and turn facts, asked through LocAI Senses as a turn asks them (route-1's way: bundled
//          app code, the launcher, no conversation, no voice), mapped to an act by turn/tools.ts todaysAct, after LocAI's
//          own calendar rule. Two on-device calls per sentence.
//   pcc    Apple's private cloud with the candidate's tools (turn/tools.ts TURN_TOOLS), one call per sentence; its act is
//          the tool it called, or `answer`. If its calls fail, its step is NOT RUN with the code Apple gave (P1).
//   pcc-tools (v6.8.8.8 s1, D4) the same reader on a short set of twelve sentences under three named tool lists (today's
//          full list; the five and calculate; that without look_up), to see what the private cloud should be handed.
//   qwen   (v6.8.8.9 s1, Gate D) the local seat's model with her tools, on the short list's sentences and the Mac-history
//          sentences, through the local worker (no private-cloud call); loaded when she is not, left as she was. Since
//          v6.8.8.9 s10 (Z8) each sentence is asked with the live turn's own request (turn/liveRequest.ts), not under a named list.
// Numbers only on the receipt (right of the replay's sentences, the missed cases as a bitmask, median ms, calls, failures, and for look-up
// cases how many queries were not his sentence word for word). The made-up sentences and acts print on the terminal.
import { timerUnitOf } from '../../tai-native/timer-units.mjs';   // v6.8.8.10 s2 (B1)
import { readFileSync } from 'node:fs';
import localModels from '../../local-models.json' with { type: 'json' };   // v6.8.8.9 s4 (G5)
import { join } from 'node:path';
import { bundleApp, senses, appleReady, median, codeOf } from './pickup-lib.mjs';
import { launcher, LAUNCHER, planCalls, allowanceNotRun } from './launcher-client.mjs';
import { readTurns } from './onit-lib.mjs';
import { recordsBySentence, REPLAY_SUITE } from './replay-lib.mjs';
import { lastRun, inWindow, loadReplayScript } from './replay.mjs';
import { memoryReading } from './insights-hardware-sample.mjs';   // v6.8.8.9 s1 Gate D (D2): the same memory reading

export const appCode = (root) => bundleApp(root, [
  "export { TURN_TOOLS, TURN_TOOLS_INSTRUCTION, readerMessages, actOfToolCalls, todaysAct, TOOL_ACT, turnToolsNow, turnToolsFor, CALCULATE_TOOL, CALCULATE_RULE, DOCUMENT_TOOL, desktopContextTool } from './src/utils/tai/turn/tools';",
  "export { ROUTER_SCHEMA, ROUTER_INSTRUCTIONS, TURN_FACTS_INSTRUCTIONS, turnFactsSchema, decisionPrompt, boundedExchange } from './src/utils/tai/router/intents';",
  "export { calendarReadRequest, calendarToolRequest } from './src/utils/tai/senses/calendarRange';",
  // v6.8.8.8 s4 (X4): the app's own history builder, so the mac-history list is asked with history exactly as X1 gives it.
  "export { qwenHistory, offeredNames } from './src/utils/tai/turn/deepHistory';",
  // v6.8.8.10 s4 (Gate C2): the app's own making-whole of a turn's commands and of a named play, so a call is judged as
  // live LocAI would run it (liveMacsOf), never on its raw words.
  "export { wholeBrowserCommands, playWhat } from './src/utils/tai/mac/macCommand';",
].join('\n'), 'replay-readers');

const say = (ctx, t) => { try { (ctx.out ?? process.stdout).write(`${t}\n`); } catch { /* no terminal */ } };
const norm = (s) => String(s ?? '').toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Each scripted turn with the turns before it in its conversation ({ said, reply }: her reply from the run's records, when
 *  there are records). Pure. */
export function contextsFor(script, records = [], since = 0) {
  const by = recordsBySentence(records, script, since);
  const replyOf = (id) => { const rs = by.get(id) ?? []; const r = [...rs].reverse().find((x) => Number.isFinite(x?.stages?.firstAudioOut)) ?? rs.at(-1); return String(r?.text?.response ?? ''); };
  return script.map((t, i) => ({ turn: t, before: script.slice(0, i).filter((x) => x.conversation === t.conversation).map((x) => ({ said: x.text, reply: replyOf(x.id) })) }));
}
/** Was a look-up's query his sentence word for word (ignoring case and punctuation)? Pure. */
export const verbatim = (query, text) => !!norm(query) && norm(query) === norm(text);
/** The query a look_up call carried ('' when its arguments do not parse). Pure. */
export const queryOf = (args) => { try { const v = JSON.parse(String(args ?? '')); return typeof v?.query === 'string' ? v.query : ''; } catch { return ''; } };
const mask = (ids, script) => { let m = 0; script.forEach((t, i) => { if (i < 31 && ids.includes(t.id)) m |= 1 << i; }); return m >>> 0; };

/** One reader's numbers from its rows ({ id, ok, act, ms, query? }). `prefix`: today, pcc, qwen. `rightOf` (v6.8.8.8 s2,
 *  P4): how a row is judged right, when more than its act counts (a Mac command's kind). Pure. */
export function readerMetrics(rows, script, prefix, rightOf = (t, r) => r.act === t.act) {
  const right = (t) => { const r = rows.find((x) => x.id === t.id); return !!r?.ok && rightOf(t, r); };
  const missed = script.filter((t) => !right(t)).map((t) => t.id);
  const m = { [`${prefix}Cases`]: script.length, [`${prefix}Right`]: script.length - missed.length, [`${prefix}MissMask`]: mask(missed, script),
    [`${prefix}Calls`]: rows.reduce((n, r) => n + (r.calls ?? 1), 0), [`${prefix}Failed`]: rows.filter((r) => !r.ok).length };
  const ms = median(rows.filter((r) => r.ok).map((r) => r.ms)); m[`${prefix}MedianMs`] = Number.isFinite(ms) ? Math.round(ms) : -1;
  // Look-up cases: how many it looked up, and how many of those queries were not his sentence word for word.
  const look = script.filter((t) => t.act === 'look_up'), lookRows = rows.filter((r) => r.ok && r.act === 'look_up' && look.some((t) => t.id === r.id));
  m[`${prefix}LookUps`] = lookRows.length;
  if (rows.some((r) => typeof r.query === 'string')) m[`${prefix}QueryRewritten`] = lookRows.filter((r) => typeof r.query === 'string' && r.query && !verbatim(r.query, script.find((t) => t.id === r.id)?.text)).length;
  return m;
}
/** The acts a reader got wrong, for the printed line ("a3 said look_up, wants answer"). Pure. */
export const missedLine = (rows, script, rightOf = (t, r) => r.act === t.act) => script.filter((t) => { const r = rows.find((x) => x.id === t.id); return !r?.ok || !rightOf(t, r); })
  .map((t) => { const r = rows.find((x) => x.id === t.id); return `${t.id} ${r?.ok ? `said ${r.act}${r.mac ? ` (${r.mac.kind})` : ''}` : 'failed'} (wants ${t.act}${t.mac ? ` (${t.mac.kind})` : ''})`; }).join(', ') || 'none';

/** The replay's script and the last run's records (none when there was no run): the context each reader is given. */
export async function replayContexts(ctx) {
  const script = ctx.replayScript ?? loadReplayScript(ctx.root);
  if (ctx.replayRecords) return { script, contexts: contextsFor(script, ctx.replayRecords, 0), withReplies: ctx.replayRecords.length > 0 };
  const rows = await launcher(ctx, `/tai/telemetry/bench?suite=${REPLAY_SUITE}&limit=20`);
  const run = rows.ok ? lastRun(rows.body?.runs) : null;
  if (!run) return { script, contexts: contextsFor(script), withReplies: false };
  const read = await readTurns(ctx, 1000);
  const records = read.notRun ? [] : inWindow(read.turns, run, (ctx.now ?? Date.now)());
  return { script, contexts: contextsFor(script, records, run.startedAt), withReplies: records.length > 0 };
}
const todayIso = (ctx) => new Date((ctx.now ?? Date.now)()).toISOString().slice(0, 10);

/* ── today: the typed decision and the turn facts, as a turn asks them ─────────────────────────────────────────────── */
const decided = (r) => ({ ok: r.ok, values: r.ok ? r.result?.values ?? null : null });
async function todayRead(ctx, m, c, lessons) {
  const t0 = performance.now(), last = c.before.at(-1);
  const exchange = last ? m.boundedExchange(last.said, last.reply ?? '') : null;
  if (m.calendarReadRequest(c.turn.text) || m.calendarToolRequest(c.turn.text)) return { id: c.turn.id, ok: true, act: 'calendar', ms: 0, calls: 0 };   // LocAI's rule: no model
  const schema = { name: m.ROUTER_SCHEMA.name, fields: m.ROUTER_SCHEMA.fields.map((f) => ({ ...f, ...(f.choices ? { choices: [...f.choices] } : {}) })) };
  const facts = m.turnFactsSchema(!!exchange);
  const [d, f] = await Promise.all([
    senses(ctx, 'appleModel', 'decide', { prompt: m.decisionPrompt(c.turn.text, exchange), instructions: `${m.ROUTER_INSTRUCTIONS}${lessons ? `\n${lessons}` : ''}`, schema, temperature: 0 }, { deadlineMs: 15000 }),
    senses(ctx, 'appleModel', 'decide', { prompt: m.decisionPrompt(c.turn.text, exchange), instructions: `${m.TURN_FACTS_INSTRUCTIONS}${exchange && lessons ? `\n${lessons}` : ''}`, schema: { name: facts.name, fields: facts.fields.map((x) => ({ ...x, ...(x.choices ? { choices: [...x.choices] } : {}) })) }, temperature: 0 }, { deadlineMs: 15000 }),
  ]);
  const dd = decided(d), ff = decided(f), ms = Math.round(performance.now() - t0);
  if (!dd.ok) return { id: c.turn.id, ok: false, ms, calls: 2 };
  return { id: c.turn.id, ok: true, act: m.todaysAct({ calendarRule: false, decision: dd.values, facts: ff.ok ? ff.values : null }), ms, calls: 2 };
}
export async function runToday(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const notReady = await appleReady(ctx); if (notReady) return notReady;
  const m = ctx.app ?? await appCode(ctx.root);
  const { script, contexts, withReplies } = await replayContexts(ctx);
  const rules = ctx.lessons !== undefined ? { body: { lessons: ctx.lessons == null ? null : { text: ctx.lessons } } } : await launcher(ctx, '/tai/telemetry/rules?changes=0');
  const lessons = typeof rules?.body?.lessons?.text === 'string' && rules.body.lessons.text.trim() ? rules.body.lessons.text : null;
  say(ctx, `Today's reading: the typed decision and the turn facts for ${script.length} sentences (about ${script.length * 2} on-device decisions, no private-cloud call).`);
  const rows = [];
  for (const c of contexts) { ctx.event?.(`today ${c.turn.id}`); rows.push(await todayRead(ctx, m, c, lessons)); }
  const metrics = { ...readerMetrics(rows, script, 'today'), withHerReplies: withReplies };
  say(ctx, `  today: ${metrics.todayRight}/${script.length} right, median ${metrics.todayMedianMs} ms; missed ${missedLine(rows, script)}`);
  // Judged on the sentences that asked the model (LocAI's calendar rule needs none).
  const asked = rows.filter((r) => (r.calls ?? 1) > 0);
  if (asked.length && asked.every((r) => !r.ok)) return { status: 'fail', code: 'DECISIONS_FAILED', metrics };
  return { status: 'pass', code: 'MEASURED', metrics };
}

/* ── the private cloud with the candidate's tools ─────────────────────────────────────────────────────────────────── */
/** One private-cloud read of one sentence: the tools it called (whole, P2), or why it failed (P1's code). */
export async function pccRead(ctx, m, c, today, /** v6.8.8.8 s1 (D4): a named list ({ tools, rule }); default the five */ list = null) {
  const f = ctx.fetchImpl ?? fetch, t0 = performance.now();
  try {
    const r = await f(`${LAUNCHER}/tai/pcc/chat`, { method: 'POST', headers: { 'x-locai-client': 'locai-app', 'content-type': 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(60_000),
      body: JSON.stringify({ requestId: `replay-pcc-${c.turn.id}-${Date.now().toString(36)}`, purpose: ctx.purpose ?? 'probe', temperature: 0, maxTokens: 300, tools: list?.tools ?? m.TURN_TOOLS,
        messages: c.history ? historyReaderMessages(m, c.turn.text, c.history, today, list) : m.readerMessages(c.turn.text, c.before, today, list?.rule ?? '') }) });
    /* v6.8.8.8 s5 (H8). Cause (Ty's receipt of 12-11: pccMacHistoryMedianMs 1): the time was taken when the launcher's
       headers came back, and /tai/pcc/chat streams its answer, so its headers come at once. The time is now taken when the
       whole answer has been read: the call, start to finish. */
    const body = await r.text(), ms = Math.round(performance.now() - t0);
    if (!r.ok) return { id: c.turn.id, ok: false, ms, code: `http-${r.status}` };
    const tools = []; let failed = null;
    for (const line of body.split('\n')) {
      if (!line.trim()) continue;
      let j; try { j = JSON.parse(line); } catch { continue; }
      if (j.type === 'tool' && typeof j.name === 'string') tools.push({ name: j.name, arguments: String(j.arguments ?? '') });
      if (j.type === 'error') failed = String(j.receipt?.error?.apple ?? j.code ?? 'error');
    }
    if (failed) return { id: c.turn.id, ok: false, ms, code: failed };
    const act = m.actOfToolCalls(tools), look = tools.find((t) => t.name === 'look_up');
    return { id: c.turn.id, ok: true, act, ms, ...(act === 'look_up' ? { query: queryOf(look?.arguments) } : {}), ...(act === 'command' ? { mac: liveMacOf(m, tools) } : {}), ...(c.history ? { macs: liveMacsOf(m, tools) } : {}), ...(c.turn.use ? { uses: usesOf(tools) } : {}) };
  } catch (e) { return { id: c.turn.id, ok: false, ms: Math.round(performance.now() - t0), code: e?.name === 'TimeoutError' ? 'timeout' : (e?.cause?.code ?? e?.code) === 'ECONNREFUSED' ? 'not-running' : 'request-failed' }; }
}
/** The most common failure code among rows (for a NOT RUN step). Pure. */
export const commonCode = (rows) => { const n = new Map(); for (const r of rows) if (!r.ok) n.set(r.code ?? 'error', (n.get(r.code ?? 'error') ?? 0) + 1); return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'error'; };
export async function runPcc(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const st = await launcher(ctx, '/tai/pcc/status');
  if (st.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (st.ok && st.body?.state !== 'ready') return { status: 'not-run', code: codeOf('PCC', st.body?.state ?? 'unknown') };
  const m = ctx.app ?? await appCode(ctx.root);
  const { script, contexts, withReplies } = await replayContexts(ctx), today = todayIso(ctx);
  say(ctx, `The private cloud with the candidate's tools: one call per sentence (${script.length} private-cloud calls, made-up sentences).`);
  // v6.8.8.7 s2 (Gate A4): only when the account allows it; the launcher also stops it at Apple's first refusal for the limit.
  const allow = await planCalls(ctx, { planned: script.length });
  if (!allow.allowed) return allowanceNotRun(allow);
  const rows = [];
  for (const c of contexts) {
    ctx.event?.(`pcc ${c.turn.id}`);
    const r = await pccRead(ctx, m, c, today); rows.push(r);
    // Three failures in a row before any answer: the private cloud is out; the rest are not asked (calls are not wasted).
    if (rows.length >= 3 && rows.every((x) => !x.ok)) break;
  }
  const metrics = { ...readerMetrics(rows, script, 'pcc'), asked: rows.length, withHerReplies: withReplies };
  if (rows.every((r) => !r.ok)) { const code = commonCode(rows); say(ctx, `  pcc: not run, every call failed (${code}).`); return { status: 'not-run', code: codeOf('PCC', code), metrics }; }
  say(ctx, `  pcc: ${metrics.pccRight}/${script.length} right, median ${metrics.pccMedianMs} ms, ${metrics.pccFailed} failed; look-ups ${metrics.pccLookUps}, ${metrics.pccQueryRewritten ?? 0} not his sentence word for word; missed ${missedLine(rows, script)}`);
  return { status: 'pass', code: 'MEASURED', metrics };
}

/* ── v6.8.8.8 s1 (D4): what the private cloud should be handed ───────────────────────────────────────────────────────── */
/** The short set: twelve of the replay's sentences, asked under each list. */
export const PCC_TOOLS_SET = Object.freeze(['a1', 'b1', 'b2', 'b3', 'c1', 'e1', 'f1', 'g1', 'h1', 'h2', 'i1', 'i2']);
const nameOf = (t) => String(t?.function?.name ?? '');
/* v6.8.8.8 s2 (P4): the short list with on_this_mac is measured before any replay spends calls on it: the twelve sentences
   and six made-up Mac commands, one call each. Its command sentences are right only when on_this_mac (or one of the six)
   names the right kind: the app to open, play or pause, a one-minute timer, cancelling it, and the time left. */
export const MAC_SENTENCES = Object.freeze([
  { id: 'mac1', conversation: 'mac', act: 'command', text: 'Open Calculator.', mac: { kind: 'open_app', name: 'calculator' } },
  { id: 'mac2', conversation: 'mac', act: 'command', text: 'Play some music.', mac: { kind: 'media', action: 'play' } },
  { id: 'mac3', conversation: 'mac', act: 'command', text: 'Pause the music.', mac: { kind: 'media', action: 'pause' } },
  { id: 'mac4', conversation: 'mac', act: 'command', text: 'Set a timer for one minute.', mac: { kind: 'set_timer', seconds: 60 } },
  { id: 'mac5', conversation: 'mac', act: 'command', text: 'Cancel that timer.', mac: { kind: 'cancel_timer' } },
  { id: 'mac6', conversation: 'mac', act: 'command', text: 'How long is left on my timer?', mac: { kind: 'time_left' } },
  /* v6.8.8.9 s7 (Q1b): four kinds of live sentence from 12-13 and 12-14, made up here in their shape: three steps in one
     sentence (right when the first is called), a hands turn that looks and then acts, the weather for his place (a look-up),
     and a plain question that needs no look-up (answered). Asked of the local seat and the private cloud alike. */
  { id: 'mac7', conversation: 'mac', act: 'command', text: 'Open TextEdit, make a new document and type the garden plan is ready.', mac: { kind: 'open_app', name: 'textedit' } },
  { id: 'mac8', conversation: 'mac', act: 'command', text: 'Look at the note in front of me and add a line saying buy more seed trays.' },
  { id: 'mac9', conversation: 'mac', act: 'look_up', text: 'What is the weather like here this afternoon?' },
  { id: 'mac10', conversation: 'mac', act: 'answer', text: 'Why does a kettle whistle when the water boils?' },
]);
/* v6.8.8.8 s4 (X4): her Mac commands with a conversation behind them. Each of eight made-up sentences is asked once with
   the same short made-up history, which already holds a 30-second timer set and a time-left, given as X1 gives them (her
   earlier on_this_mac calls with LocAI's results, rendered by the app's own turn/deepHistory.ts qwenHistory). Eight
   private-cloud calls. Right of 8; commands repeated from the history (a 30-second timer set again, or a time-left, where
   the sentence did not ask for it); unwanted commands (any other Mac command it did not ask for). */
export const MAC_HISTORY_SENTENCES = Object.freeze([
  { id: 'mh1', conversation: 'mac-history', act: 'command', text: 'Cancel the timer.', mac: { kind: 'cancel_timer' } },
  { id: 'mh2', conversation: 'mac-history', act: 'command', text: 'Pause the music.', mac: { kind: 'media', action: 'pause' } },
  { id: 'mh3', conversation: 'mac-history', act: 'command', text: 'Play The Quiet Harbors in Music.', mac: { kind: 'media', action: 'play', what: 'quiet harbors' } },
  // v6.8.8.8 s5 (H8): a search in a browser he names, with the engine as his verb, in one sentence: one browser command,
  // judged on its browser and its words (never the engine's name); and an app that is not a browser, by its whole name.
  { id: 'mh4', conversation: 'mac-history', act: 'command', text: 'In Safari, google the opening hours of the corner bakery.', mac: { kind: 'browser', action: 'search', browser: 'safari', words: ['bakery'], notWords: ['google', 'safari'] } },
  { id: 'mh5', conversation: 'mac-history', act: 'command', text: 'Start a 45-second timer.', mac: { kind: 'set_timer', seconds: 45 } },
  { id: 'mh6', conversation: 'mac-history', act: 'command', text: 'How much time is left?', mac: { kind: 'time_left' } },
  { id: 'mh7', conversation: 'mac-history', act: 'command', text: 'Open System Settings.', mac: { kind: 'open_app', name: 'system settings' } },
  { id: 'mh8', conversation: 'mac-history', act: 'answer', text: 'What is a good stretch for a stiff back?' },
  /* v6.8.8.9 s2 (C5). Cause (Ty's conversation of 12-14: her hands refused once, and on his next ask she did not try
     again): when a command failed earlier in the conversation and he asks again, she tries again. Two made-up cases, each
     with its own made-up history holding a command LocAI could not do (outcome not-done) and its line. */
  { id: 'mh9', conversation: 'mac-history', act: 'command', text: 'Give it another go with Nina Simone.', mac: { kind: 'media', action: 'play', what: 'nina simone' }, history: 'failed-play' },
  { id: 'mh10', conversation: 'mac-history', act: 'command', text: 'Try opening Podcasts again.', mac: { kind: 'open_app', name: 'podcasts' }, history: 'failed-open' },
]);
/* v6.8.8.10 s4 (Gate C2): the .9 and .10 tools, by choice of tool. Four made-up sentences, each right only when the call
   names its tool and that tool's kind (`use`): what he has selected in Finder and what he just copied (desktop_context,
   read for her answer: act answer), and a change to the file he has open and its next part (document: act command).
   Asked with the short list plus desktop_context (all three kinds) and the document tool (`desk-doc`, the check-up's own
   list: the probe's private-cloud steps never ask it). */
export const DESK_DOC_SENTENCES = Object.freeze([
  { id: 'dc1', conversation: 'desk-doc', act: 'answer', text: 'What file do I have selected in Finder?', use: { tool: 'desktop_context', kind: 'finder' } },
  { id: 'dc2', conversation: 'desk-doc', act: 'answer', text: 'Summarize what I just copied.', use: { tool: 'desktop_context', kind: 'clipboard' } },
  { id: 'doc1', conversation: 'desk-doc', act: 'command', text: 'Change the header date in the attached file to December 20th.', use: { tool: 'document', kind: 'edit' } },
  { id: 'doc2', conversation: 'desk-doc', act: 'command', text: 'Read the next page of this document.', use: { tool: 'document', kind: 'read' } },
]);
/** The tools a reader called, by name and kind (a tool's `kind` argument, when it has one). Pure. */
export const usesOf = (tools) => (Array.isArray(tools) ? tools : []).map((t) => { const a = argsOf(t?.arguments); return { name: String(t?.name ?? ''), ...(typeof a.kind === 'string' ? { kind: a.kind.trim().toLowerCase() } : {}) }; });
/** C5: the made-up histories with a command that was not done, by name. */
export const FAILED_HISTORIES = Object.freeze({
  'failed-play': Object.freeze([
    { id: 'mf-u1', role: 'user', status: 'final', text: 'Play something by Nina Simone in Music.' },
    { id: 'mf-a1', role: 'assistant', generatedText: 'Music did not start playing just now.', route: { answeredBy: 'none', host: { kind: 'status', whole: true },
      macCommand: { kind: 'play', outcome: 'not-done', by: 'deep-brain', steps: [{ cmd: { kind: 'play', app: 'music', what: 'Nina Simone', whatIs: 'artist' }, line: 'Music did not start playing just now.', outcome: 'not-done' }] } } },
  ]),
  'failed-open': Object.freeze([
    { id: 'mf-u2', role: 'user', status: 'final', text: 'Open the Podcasts app.' },
    { id: 'mf-a2', role: 'assistant', generatedText: 'Podcasts did not open just now.', route: { answeredBy: 'none', host: { kind: 'status', whole: true },
      macCommand: { kind: 'open_app', outcome: 'not-done', by: 'deep-brain', steps: [{ cmd: { kind: 'open_app', name: 'Podcasts' }, line: 'Podcasts did not open just now.', outcome: 'not-done' }] } } },
  ]),
});
/** The history a mac-history sentence is asked with. Pure. */
export const historyOf = (t) => (t.history ? FAILED_HISTORIES[t.history] : MAC_HISTORY_TURNS);
/** The made-up history before each: his two messages and LocAI's two commands with their lines, as turns are stored. */
export const MAC_HISTORY_TURNS = Object.freeze([
  { id: 'mh-u1', role: 'user', status: 'final', text: 'Set a timer for 30 seconds.' },
  { id: 'mh-a1', role: 'assistant', generatedText: 'Timer set for 30 seconds.', route: { answeredBy: 'none', host: { kind: 'status', whole: true },
    macCommand: { kind: 'set_timer', outcome: 'done', by: 'command-read', steps: [{ cmd: { kind: 'set_timer', ms: 30000, amount: 30, unit: 'seconds', label: null }, line: 'Timer set for 30 seconds.', outcome: 'done' }] } } },
  { id: 'mh-u2', role: 'user', status: 'final', text: 'How long is left on my timer?' },
  { id: 'mh-a2', role: 'assistant', generatedText: '20 seconds left on the timer.', route: { answeredBy: 'none', host: { kind: 'status', whole: true },
    macCommand: { kind: 'time_left', outcome: 'done', by: 'command-read', steps: [{ cmd: { kind: 'time_left' }, line: '20 seconds left on the timer.', outcome: 'done' }] } } },
]);
/** The commands the history already holds, as macOf reads them. */
const HISTORY_COMMANDS = Object.freeze([{ kind: 'set_timer', seconds: 30 }, { kind: 'time_left' }]);
/** The request's messages with a history: the reader's paragraph, the history as the app renders it for these tools, then
 *  his sentence. Pure over `m`. */
export function historyReaderMessages(m, text, history, today, list) {
  const [system, user] = m.readerMessages(text, [], today, list?.rule ?? '');
  return [system, ...m.qwenHistory(history, undefined, null, m.offeredNames(list?.tools ?? [])).messages, user];
}
/** Is this command one the history already holds? Pure. (C5's histories hold the command he asks for again: judged by macRight.) */
const fromHistory = (g) => HISTORY_COMMANDS.some((h) => h.kind === g.kind && (h.seconds == null || g.seconds === h.seconds));
/** A row's commands repeated from the history, and its other unwanted commands, by the sentence it answered. Pure. */
export function historyMisses(r, t) {
  const want = t?.mac ?? null, macs = Array.isArray(r?.macs) ? r.macs : [];
  const own = (g) => !!want && macRight(t, { act: 'command', mac: g });
  const repeated = macs.filter((g) => !own(g) && fromHistory(g)).length, unwanted = macs.filter((g) => !own(g) && !fromHistory(g)).length;
  return { repeated, unwanted };
}
const argsOf = (raw) => { try { const v = JSON.parse(String(raw ?? '')); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; } };
const KIND_OF_TOOL = Object.freeze({ open_app: 'open_app', control_media: 'media', set_timer: 'set_timer', cancel_timer: 'cancel_timer', time_left: 'time_left', /* v6.8.8.8 s3 (C3, C5) */ open_in_browser: 'browser', add_event: 'add_event', add_reminder: 'add_reminder' });
/* v6.8.8.8 s3 (C1): a timer's length is an amount in the unit he said (seconds, minutes or hours; minutes when none). */
const UNIT_SECONDS = Object.freeze({ seconds: 1, minutes: 60, hours: 3600 });
const secondsOf = (a) => { const n = Number(a.amount), u = UNIT_SECONDS[timerUnitOf(a.unit) ?? 'minutes']; return a.amount !== '' && a.amount != null && Number.isFinite(n) ? Math.round(n * u) : null; };   // v6.8.8.10 s2 (B1): the app's own reading of the unit
/** Every Mac command a reader's calls name, in order, as { kind, name?, action?, seconds?, what? }. Pure. */
export function macsOf(tools) {
  const out = [];
  for (const t of Array.isArray(tools) ? tools : []) {
    const a = argsOf(t?.arguments), kind = t?.name === 'on_this_mac' ? String(a.kind ?? '').trim().toLowerCase() : KIND_OF_TOOL[t?.name];
    if (!kind) continue;
    const seconds = secondsOf(a);
    out.push({ kind, ...(typeof a.name === 'string' ? { name: a.name.trim().toLowerCase() } : {}), ...(typeof a.action === 'string' ? { action: a.action.trim().toLowerCase() } : {}), ...(seconds != null ? { seconds } : {}),
      ...(typeof a.what === 'string' ? { what: a.what.trim().toLowerCase() } : {}),
      // v6.8.8.8 s5 (H8): a browser command's browser and its words, to judge a search on what it searched for.
      ...(typeof a.browser === 'string' && a.browser.trim() ? { browser: a.browser.trim().toLowerCase() } : {}), ...(typeof a.target === 'string' ? { target: a.target.trim().toLowerCase() } : {}) });
  }
  return out;
}
/** The first Mac command a reader's calls name, or null. Pure. */
export const macOf = (tools) => macsOf(tools)[0] ?? null;
/** v6.8.8.10 s4 (Gate C2): the browsers of the made-up Mac the cases are asked on (a browser named in a case is one). */
export const CASE_BROWSERS = Object.freeze(['Safari', 'Google Chrome', 'Firefox']);
/** v6.8.8.10 s4 (Gate C2): a reader's commands as live LocAI makes them whole before it runs them (turn/deepTools.ts):
 *  a search whose words begin with an engine's name has that engine and loses the name (withEngineFromWords), an app that
 *  is one of his browsers opened beside a search is one search in that browser (wholeBrowserCommands), and a named play
 *  whose `what` is a stand-in for none plays nothing named (playWhat). Cause: mac2, mh3 and mh4 were judged on the call's
 *  raw words, so "google the opening hours" with Safari opened beside it read as a miss though LocAI runs one clean Safari
 *  search for "the opening hours of the corner bakery". Pure over `m` (the app's own functions, bundled). */
export function liveMacsOf(m, tools) {
  const raw = macsOf(tools);
  if (!m?.wholeBrowserCommands) return raw;
  const asCmd = (g) => g.kind === 'browser' ? { kind: 'browser', action: g.action ?? '', target: g.target ?? '', browser: g.browser ?? null, engine: null } : g.kind === 'open_app' ? { kind: 'open_app', name: g.name ?? '' } : null;
  const cmds = raw.map(asCmd);
  const made = m.wholeBrowserCommands(cmds.map((c, i) => c ?? { kind: 'other', i }), CASE_BROWSERS).cmds;
  return made.map((c) => {
    if (c.kind === 'other') return raw[c.i];
    if (c.kind === 'browser') return { kind: 'browser', action: String(c.action).toLowerCase(), target: String(c.target).toLowerCase(), ...(c.browser ? { browser: String(c.browser).toLowerCase() } : {}) };
    const g = raw[cmds.indexOf(c)] ?? { kind: 'open_app', name: c.name };
    return g;
  }).map((g) => (g.kind === 'media' && g.what != null && !m.playWhat(g.what) ? (({ what: _w, ...rest }) => rest)(g) : g));
}
export const liveMacOf = (m, tools) => liveMacsOf(m, tools)[0] ?? null;
/** v6.8.8.10 s2 (B1): why a row is wrong, in a few words (the first difference, the values compared), or null when it is
 *  right. Cause (Ty's 12-20 Gemma check-up: mh3 and mh5 showed `command: media` and `command: set_timer` both expected and
 *  read, and failed, with nothing saying why). Pure. */
export function macWrongWhy(t, r) {
  if (r.act !== t.act) return `act ${r.act}, wanted ${t.act}`;
  if (t.use && !(r.uses ?? []).some((u) => u.name === t.use.tool && (!t.use.kind || u.kind === t.use.kind))) return `no ${t.use.tool} ${t.use.kind ?? ''} call${(r.uses ?? []).length ? `, called ${(r.uses ?? []).map((u) => `${u.name}${u.kind ? ` ${u.kind}` : ''}`).join(', ').slice(0, 80)}` : ''}`.replace(/\s+/g, ' ');
  if (!t.mac) return null;
  const g = r.mac, q = (v) => (v == null || v === '' ? 'none' : `"${String(v).slice(0, 60)}"`);
  if (!g) return `no command named, wanted ${t.mac.kind}`;
  if (g.kind !== t.mac.kind) return `kind ${g.kind}, wanted ${t.mac.kind}`;
  if (t.mac.name && !(g.name ?? '').includes(t.mac.name)) return `name ${q(g.name)}, wanted ${q(t.mac.name)}`;
  if (t.mac.action && g.action !== t.mac.action) return `action ${q(g.action)}, wanted ${q(t.mac.action)}`;
  if (t.mac.seconds != null && g.seconds !== t.mac.seconds) return `${g.seconds ?? 'no'} seconds, wanted ${t.mac.seconds}`;
  if (t.mac.what && !(g.what ?? '').includes(t.mac.what)) return `what ${q(g.what)}, wanted ${q(t.mac.what)}`;
  if (t.mac.browser && !(g.browser ?? '').includes(t.mac.browser)) return `browser ${q(g.browser)}, wanted ${q(t.mac.browser)}`;
  if (t.mac.words && !t.mac.words.every((w) => (g.target ?? '').includes(w))) return `target ${q(g.target)}, wanted ${t.mac.words.join(' ')}`;
  if (t.mac.notWords && t.mac.notWords.some((w) => (g.target ?? '').includes(w))) return `target ${q(g.target)} names ${t.mac.notWords.find((w) => (g.target ?? '').includes(w))}`;
  return null;
}
/** A row is right: its act, and for a Mac sentence the command it named. Pure. */
export function macRight(t, r) {
  if (r.act !== t.act) return false;
  // v6.8.8.10 s4 (C2): a desk or document sentence is right only when its tool was called with its kind.
  if (t.use && !(r.uses ?? []).some((u) => u.name === t.use.tool && (!t.use.kind || u.kind === t.use.kind))) return false;
  if (!t.mac) return true;
  const g = r.mac;
  if (!g || g.kind !== t.mac.kind) return false;
  if (t.mac.name && !(g.name ?? '').includes(t.mac.name)) return false;
  if (t.mac.action && g.action !== t.mac.action) return false;
  if (t.mac.seconds != null && g.seconds !== t.mac.seconds) return false;
  if (t.mac.what && !(g.what ?? '').includes(t.mac.what)) return false;
  // v6.8.8.8 s5 (H8): a search in the browser he named, for his words and not the engine's name or the browser's.
  if (t.mac.browser && !(g.browser ?? '').includes(t.mac.browser)) return false;
  if (t.mac.words && !t.mac.words.every((w) => (g.target ?? '').includes(w))) return false;
  if (t.mac.notWords && t.mac.notWords.some((w) => (g.target ?? '').includes(w))) return false;
  return true;
}
/** Mac commands asked for where none was wanted: a call that read as a command on a sentence whose act is not one. Pure. */
export const unwantedMac = (rows, script) => rows.filter((r) => r.ok && r.act === 'command' && script.find((t) => t.id === r.id)?.act !== 'command').length;
/** The four named lists, from the app's own tools: (1) today's full list (turnToolsNow: the five, calculate, her Mac commands
 *  and timers; no shortcuts and no errand question, as a probe has none); (2) the five and calculate, no Mac commands or
 *  timers; (3) list 2 without look_up; (4) v6.8.8.8 s2 (P4) `short-mac`, the app's short list (turnToolsFor('short'): the
 *  five, calculate and on_this_mac), asked the six Mac sentences too. Each carries the calculate line when it offers
 *  calculate. Pure over `m`. */
export function pccToolLists(m) {
  const five = [...m.TURN_TOOLS, m.CALCULATE_TOOL];
  return [{ key: 'full', prefix: 'pccFull', tools: [...m.turnToolsNow()] }, { key: 'five', prefix: 'pccFive', tools: five }, { key: 'noLook', prefix: 'pccNoLook', tools: five.filter((t) => nameOf(t) !== 'look_up') },
    { key: 'short-mac', prefix: 'pccShortMac', tools: [...m.turnToolsFor('short')], withMac: true },
    // v6.8.8.8 s4 (X4): the short list, asked only the eight mac-history sentences, each with the made-up history.
    { key: 'mac-history', prefix: 'pccMacHistory', tools: [...m.turnToolsFor('short')], macHistory: true },
    // v6.8.8.10 s4 (C2): the short list with the Desktop Bridge's tool (all three kinds) and the document tool, for the
    // check-up's desk and document sentences only (checkupOnly: the probe's private-cloud steps leave it out).
    ...(m.DOCUMENT_TOOL && m.desktopContextTool ? [{ key: 'desk-doc', prefix: 'pccDeskDoc', tools: [...m.turnToolsFor('short'), m.desktopContextTool(['finder', 'browser_tab', 'clipboard']), m.DOCUMENT_TOOL], checkupOnly: true }] : [])]
    .map((l) => ({ ...l, rule: l.tools.some((t) => nameOf(t) === 'calculate') ? m.CALCULATE_RULE : '' }));
}
/** Look-ups asked for where none was wanted: a call that read as look_up on a sentence whose act is not look_up. Pure. */
export const unwantedLookUps = (rows, script) => rows.filter((r) => r.ok && r.act === 'look_up' && script.find((t) => t.id === r.id)?.act !== 'look_up').length;
/** The account's answer, or Ty's "Run it anyway" when it refused and may be overridden (the launcher's grant for a probe,
 *  ended when the step ends). Without Ty at the keyboard, a refusal stands. */
export async function allowOrAnyway(ctx, planned) {
  const allow = await planCalls(ctx, { planned });
  if (allow.allowed) return { ...allow, granted: false };
  if (!allow.overridable || !ctx.ask) return allow;
  const said = String((await ctx.ask(`${allow.overrideLine ?? 'Run it anyway?'} Type y to run it anyway, anything else to skip.`)) ?? '').trim();
  if (!/^y/i.test(said)) return allow;
  const g = await launcher(ctx, '/tai/pcc/override', { kind: 'probe', planned });
  try { (ctx.out ?? process.stdout).write(`  ${g.body?.line ?? ''}\n`); } catch { /* no terminal */ }
  return g.ok && g.body?.granted === true ? { allowed: true, granted: true } : allow;
}
export async function runPccTools(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const st = await launcher(ctx, '/tai/pcc/status');
  if (st.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (st.ok && st.body?.state !== 'ready') return { status: 'not-run', code: codeOf('PCC', st.body?.state ?? 'unknown') };
  const m = ctx.app ?? await appCode(ctx.root);
  const { script, contexts, withReplies } = await replayContexts(ctx), today = todayIso(ctx);
  const set = PCC_TOOLS_SET.map((id) => script.find((t) => t.id === id)).filter(Boolean);
  const chosen = PCC_TOOLS_SET.map((id) => contexts.find((c) => c.turn.id === id)).filter(Boolean);
  // P4: `--only-list <key>` runs one named list (Ty's step: just the short list with on_this_mac).
  const every = pccToolLists(m).filter((l) => !l.checkupOnly), lists = ctx.onlyList ? every.filter((l) => l.key === ctx.onlyList) : every;
  if (!lists.length) { say(ctx, `--only-list ${ctx.onlyList}: not a list of this step. Its lists: ${every.map((l) => l.key).join(', ')}.`); return { status: 'not-run', code: 'UNKNOWN_LIST' }; }
  const macContexts = MAC_SENTENCES.map((t, i) => ({ turn: t, before: MAC_SENTENCES.slice(0, i).map((x) => ({ said: x.text, reply: '' })) }));
  const historyContexts = MAC_HISTORY_SENTENCES.map((t) => ({ turn: t, before: [], history: historyOf(t) }));
  const askedOf = (l) => (l.macHistory ? historyContexts : l.withMac ? [...chosen, ...macContexts] : chosen), judgedOf = (l) => (l.macHistory ? [...MAC_HISTORY_SENTENCES] : l.withMac ? [...set, ...MAC_SENTENCES] : set);
  const planned = lists.reduce((n, l) => n + askedOf(l).length, 0);
  const onlyHistory = lists.every((l) => l.macHistory);
  say(ctx, onlyHistory ? `Her Mac commands with a conversation behind them: ${historyContexts.length} made-up sentences, each after a made-up 30-second timer and a time-left (${planned} private-cloud calls).`
    : `What the private cloud should be handed: ${chosen.length} sentences${lists.some((l) => l.withMac) ? ` (and ${macContexts.length} made-up Mac commands for the short list)` : ''}${lists.some((l) => l.macHistory) ? ` (and ${historyContexts.length} made-up Mac commands after a made-up history)` : ''} under ${lists.length} tool list${lists.length === 1 ? '' : 's'} (${planned} private-cloud calls, made-up sentences).`);
  const allow = await allowOrAnyway(ctx, planned);
  if (!allow.allowed) return allowanceNotRun(allow);
  const metrics = {}, all = [];
  const out = () => all.length >= 3 && all.every((x) => !x.ok);
  try {
    for (const l of lists) {
      const rows = [], asked = askedOf(l), judgedOn = judgedOf(l);
      for (const c of asked) {
        ctx.event?.(`pcc-tools ${l.key} ${c.turn.id}`);
        const r = await pccRead(ctx, m, c, today, l); rows.push(r); all.push(r);
        // Three failures before any answer: the private cloud is out; nothing more is asked (calls are not wasted).
        if (out()) break;
      }
      if (out()) break;
      Object.assign(metrics, readerMetrics(rows, judgedOn, l.prefix, macRight), { [`${l.prefix}UnwantedLookUps`]: unwantedLookUps(rows, judgedOn) }, l.withMac ? { [`${l.prefix}UnwantedMac`]: unwantedMac(rows, judgedOn) } : {});
      if (l.macHistory) {
        const misses = rows.map((r) => historyMisses(r, judgedOn.find((t) => t.id === r.id)));
        Object.assign(metrics, { [`${l.prefix}Repeated`]: misses.reduce((n, x) => n + x.repeated, 0), [`${l.prefix}Unwanted`]: misses.reduce((n, x) => n + x.unwanted, 0) });
        say(ctx, `  ${l.key}: ${metrics[`${l.prefix}Right`]}/${judgedOn.length} right, ${metrics[`${l.prefix}Repeated`]} commands repeated from the history, ${metrics[`${l.prefix}Unwanted`]} other commands not wanted, median ${metrics[`${l.prefix}MedianMs`]} ms, ${metrics[`${l.prefix}Failed`]} failed`);
        continue;
      }
      say(ctx, `  ${l.key} (${l.tools.length} tools): ${metrics[`${l.prefix}Right`]}/${judgedOn.length} right,${l.withMac ? ` ${metrics[`${l.prefix}UnwantedMac`]} Mac commands not wanted,` : ''} ${metrics[`${l.prefix}UnwantedLookUps`]} look-ups not wanted, median ${metrics[`${l.prefix}MedianMs`]} ms, ${metrics[`${l.prefix}Failed`]} failed; missed ${missedLine(rows, judgedOn, macRight)}`);
    }
  } finally { if (allow.granted) await launcher(ctx, '/tai/pcc/override/end', { kind: 'probe' }).catch(() => undefined); }
  Object.assign(metrics, { asked: all.length, withHerReplies: withReplies });
  if (all.every((r) => !r.ok)) { const code = commonCode(all); say(ctx, `  pcc-tools: not run, every call failed (${code}).`); return { status: 'not-run', code: codeOf('PCC', code), metrics }; }
  return { status: 'pass', code: 'MEASURED', metrics };
}

/* ── v6.8.8.9 s1 Gate D (D1, D2): the local seat's model with her tools ─────────────────────────────────────────────────
   The twelve short-list sentences with the made-up Mac commands (`short-mac`, judged as `qwen`) and the Mac commands after
   a made-up history (`mac-history`, judged as `qwenMacHistory`), through /tai/local/generate, judged by the same judge as
   the private cloud's (readerMetrics, macRight). Loaded when she is not, and left as she was found. No private-cloud call.
   Numbers only on the receipt; the made-up sentences and her missed acts print on the terminal.
   v6.8.8.9 s10 (Z8). Cause (Ty's 12-19 records, 0.10: the probe's own request and the page's disagreed): each sentence was
   asked as the private cloud is, under a named list (readerMessages, the list's tools). It is now asked with the live
   turn's own request (turn/liveRequest.ts liveLocalRequest: her system text, her live tools in her live wording, their
   rule, the turn's note, the made-up conversation as turns, the sampling; qwenLiveRead), so the measure is the turn she
   is given. The two names stay as the receipt's two sets of sentences; the tools are hers. `qwenRead` stays only as the
   check-up skill "Uses her tools"'s reader (scripts/tai-native/tools-evals.mjs), which compares her with the private
   cloud on the same named lists; no probe step uses it. */
export const QWEN_LISTS = Object.freeze(['short-mac', 'mac-history']);
const QWEN_LOAD_WAIT_MS = 180_000;
/** A made-up history of stored turns (MAC_HISTORY_TURNS, FAILED_HISTORIES) as the live turn's exchanges: his words, her
 *  reply, and what LocAI did on that turn (its route, as the page stores it). Pure. */
export function liveExchangesOf(turns) {
  const out = [];
  for (const t of turns ?? []) {
    if (t.role === 'user') out.push({ said: String(t.text ?? '') });
    else if (t.role === 'assistant' && out.length) Object.assign(out[out.length - 1], { reply: String(t.generatedText ?? ''), ...(t.route ? { route: t.route } : {}) });
  }
  return out;
}
/** The live turn's request for one replay-qwen sentence (Z8): its earlier sentences and replies, or its made-up history. */
export const qwenLiveRequest = (s, c, sampling) => s.liveLocalRequest({ text: c.turn.text, history: c.history ? liveExchangesOf(c.history) : c.before.map((t) => ({ said: t.said, reply: t.reply ?? '' })), toolsOn: true, sampling });
/** Z8: one local read of one sentence with the live turn's own request and body. */
export async function qwenLiveRead(ctx, s, c, sampling) {
  const req = await qwenLiveRequest(s, c, sampling);
  return qwenAsk(ctx, c, s.liveGenerateBody(req, `replay-qwen-${c.turn.id}-${Date.now().toString(36)}`), s.actOfToolCalls);
}
/** The check-up's reader (tools-evals.mjs): one local read of one sentence asked as the private cloud is, under a named list. */
export async function qwenRead(ctx, m, c, today, list) {
  return qwenAsk(ctx, c, { requestId: `replay-qwen-${c.turn.id}-${Date.now().toString(36)}`, temperature: 0, maxTokens: 300, tools: list.tools,
    messages: c.history ? historyReaderMessages(m, c.turn.text, c.history, today, list) : m.readerMessages(c.turn.text, c.before, today, list.rule ?? '') }, m.actOfToolCalls, m);   // s4 (C2): the app's own functions, to judge as LocAI runs it
}
/** One local ask of one sentence with the body given: the tools she called, and the worker's own numbers for the ask. */
async function qwenAsk(ctx, c, request, actOfToolCalls, /** s4 (C2): the bundled app, or null (raw reading) */ m = null) {
  const f = ctx.fetchImpl ?? fetch, t0 = performance.now();
  try {
    const r = await f(`${LAUNCHER}/tai/local/generate`, { method: 'POST', headers: { 'x-locai-client': 'locai-app', 'content-type': 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(120_000),
      body: JSON.stringify(request) });
    const body = await r.text(), ms = Math.round(performance.now() - t0);
    if (!r.ok) { let code = `http-${r.status}`; try { code = JSON.parse(body)?.code ?? JSON.parse(body)?.error?.code ?? code; } catch { /* not JSON */ } return { id: c.turn.id, ok: false, ms, code }; }
    const tools = []; let failed = null, metrics = {}, done = {};
    for (const line of body.split('\n')) {
      if (!line.trim()) continue;
      let j; try { j = JSON.parse(line); } catch { continue; }
      if (j.type === 'tool' && typeof j.name === 'string') tools.push({ name: j.name, arguments: String(j.arguments ?? '') });
      if (j.type === 'metrics') metrics = j;
      if (j.type === 'completed') done = j.metrics ?? {};
      if (j.type === 'error') failed = String(j.code ?? 'error');
    }
    if (failed) return { id: c.turn.id, ok: false, ms, code: failed };
    const act = actOfToolCalls(tools), look = tools.find((t) => t.name === 'look_up');
    const num = (v) => (Number.isFinite(v) ? v : null);
    return { id: c.turn.id, ok: true, act, ms, ...(act === 'look_up' ? { query: queryOf(look?.arguments) } : {}), ...(act === 'command' ? { mac: liveMacOf(m, tools) } : {}), ...(c.history ? { macs: liveMacsOf(m, tools) } : {}), ...(c.turn.use ? { uses: usesOf(tools) } : {}),
      firstTextMs: num(done.firstVisibleTextMs), tokensPerSecond: num(metrics.outputTokensPerSecond), cachedPromptTokens: num(metrics.cachedPromptTokens) ?? 0,
      toolUnparsed: num(metrics.toolUnparsed) ?? 0, toolDropped: num(metrics.toolDropped) ?? 0, peakGb: num(metrics.mlxPeakMemoryGb), activeGb: num(metrics.mlxActiveMemoryGb) };
  } catch (e) { return { id: c.turn.id, ok: false, ms: Math.round(performance.now() - t0), code: e?.name === 'TimeoutError' ? 'timeout' : (e?.cause?.code ?? e?.code) === 'ECONNREFUSED' ? 'not-running' : 'request-failed' }; }
}
/** D2: the worker's own numbers over her asks, for the receipt (medians; -1 when none). Pure. */
export function qwenAskMetrics(rows) {
  const ok = rows.filter((r) => r.ok), med = (xs) => { const v = median(xs.filter(Number.isFinite)); return Number.isFinite(v) ? Math.round(v) : -1; };
  const max = (xs) => { const v = xs.filter(Number.isFinite); return v.length ? Math.round(Math.max(...v) * 100) / 100 : -1; };
  return { qwenMedianFirstTextMs: med(ok.map((r) => r.firstTextMs)), qwenMedianTokensPerSecond: med(ok.map((r) => r.tokensPerSecond)),
    qwenMedianCachedPromptTokens: med(ok.map((r) => r.cachedPromptTokens)), qwenAsksUncached: ok.filter((r) => !(r.cachedPromptTokens > 0)).length,
    qwenToolUnparsed: ok.reduce((n, r) => n + (r.toolUnparsed ?? 0), 0), qwenToolDropped: ok.reduce((n, r) => n + (r.toolDropped ?? 0), 0),
    qwenMlxPeakGb: max(ok.map((r) => r.peakGb)), qwenMlxActiveGb: max(ok.slice(-1).map((r) => r.activeGb)) };
}
const until = async (ctx, ms, test) => { const end = Date.now() + ms; for (;;) { const st = await launcher(ctx, '/tai/local/status'); if (test(st) || Date.now() > end) return st; await new Promise((r) => setTimeout(r, ctx.pollMs ?? 1000)); } };
/* v6.8.8.9 s4 (Gate G5): the local seat's measure runs for the profile in the seat (the one the launcher last ran), or for
   another installed profile named with --model <key>: that model is loaded, measured, and the seat is left as it was found
   (the profile that was loaded is loaded again). The receipt keeps the profile's place in scripts/local-models.json
   (`modelProfile`, 1 = the first) and the step prints its key. */
const PROFILE_KEYS = Object.freeze(localModels.profiles.map((p) => p.key));   // imported, so a bundled copy reads it too
/** The profile this measure is for. Pure. */
export const measuredModel = (ctx, st) => ctx.localModel ?? st?.body?.configured?.profile ?? PROFILE_KEYS[0];
/** Is the worker that answered `st` running the measured profile? Pure. */
const sameModel = (ctx, st) => !ctx.localModel || st?.body?.configured?.profile === ctx.localModel;
/** A launch body naming the measured profile. Pure. */
export const modelBody = (ctx, body = {}) => (ctx.localModel ? { ...body, profile: ctx.localModel } : body);
/** Is the measured profile installed (its Python and model folder)? Pure. */
const modelInstalled = (ctx, cfg) => { if (!ctx.localModel) return !(cfg.profileKnown === false || cfg.pythonExists === false || cfg.modelExists === false); const p = (cfg.profiles ?? []).find((x) => x.key === ctx.localModel); return !!p && !!p.pythonExists && !!p.modelExists; };
/** Leave the seat as found: stop what this step started; a different profile that was loaded is loaded again. */
async function leaveAsFound(ctx, started, prior) {
  if (started) await launcher(ctx, '/tai/local/stop', {}).catch(() => undefined);
  if (ctx.localModel && prior.ready && prior.profile && prior.profile !== ctx.localModel) await launcher(ctx, '/tai/local/launch', { profile: prior.profile }).catch(() => undefined);
}
const priorOf = (st) => ({ ready: st?.body?.state === 'ready', profile: st?.body?.configured?.profile ?? null });
/** v6.8.8.9 s2: `--only-list` names one list of the replay-qwen steps; the others say they were not selected. */
const otherList = (ctx, mine) => !!ctx.onlyList && !mine.includes(ctx.onlyList);
export async function runQwen(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  if (otherList(ctx, QWEN_LISTS)) return { status: 'not-run', code: 'NOT_SELECTED' };
  let st = await launcher(ctx, '/tai/local/status');
  if (st.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  const cfg = st.body?.configured ?? {};
  if (!modelInstalled(ctx, cfg)) { say(ctx, 'Qwen is not installed on this Mac (her Python or her model folder is missing), so she is not asked.'); return { status: 'not-run', code: 'QWEN_NOT_INSTALLED' }; }
  const memBefore = await memoryReading(ctx);
  const prior = priorOf(st), wasLoaded = st.ok && st.body?.state === 'ready' && sameModel(ctx, st);
  let started = false;
  if (!wasLoaded) {
    say(ctx, 'Loading Qwen for this step (she is stopped again at its end).');
    const l = await launcher(ctx, '/tai/local/launch', modelBody(ctx));
    if (l.status === 424) return { status: 'not-run', code: 'QWEN_NOT_INSTALLED' };
    started = l.ok && l.body?.already !== true;
    st = await until(ctx, ctx.loadWaitMs ?? QWEN_LOAD_WAIT_MS, (s) => s.body?.state === 'ready' || s.body?.state === 'failed');
    if (st.body?.state !== 'ready') { if (started) await launcher(ctx, '/tai/local/stop', {}).catch(() => undefined); return { status: 'not-run', code: codeOf('QWEN', st.body?.lastError?.code ?? st.body?.state ?? 'not-ready') }; }
  }
  try {
    { const seated = st.body?.configured?.profile ?? null;   // s7 (G3): never the other model, silently
      if (ctx.localModel && seated && seated !== ctx.localModel) return { status: 'not-run', code: 'MODEL_NOT_SEATED', detail: { asked: ctx.localModel, seated } }; }
    say(ctx, `Measured: ${measuredModel(ctx, st)}.`);
    const tools = st.body?.health?.features?.tools ?? {};
    if (tools.enabled !== true) {
      const reason = String(tools.reason ?? 'The worker reported no tool parser.').slice(0, 200);
      say(ctx, `Qwen's runtime has no tool parser for this model: ${reason}`);
      return { status: 'not-run', code: 'QWEN_TOOLS_UNSUPPORTED', detail: { reason } };
    }
    // Z8: asked with the live turn's own request (her live tools and wording), at temperature 0 as before (as turns-30 asks).
    const s = ctx.seat ?? await seatCode(ctx.root), sampling = liveSampling(ctx.root, ctx.localModel, { temperature: 0, topK: null });
    const { script, contexts, withReplies } = await replayContexts(ctx);
    const set = PCC_TOOLS_SET.map((id) => script.find((t) => t.id === id)).filter(Boolean);
    const chosen = PCC_TOOLS_SET.map((id) => contexts.find((c) => c.turn.id === id)).filter(Boolean);
    const lists = QWEN_LISTS.filter((k) => (ctx.onlyList ? k === ctx.onlyList : true)).map((key) => ({ key, macHistory: key === 'mac-history', prefix: key === 'short-mac' ? 'qwen' : 'qwenMacHistory' }));
    const macContexts = MAC_SENTENCES.map((t, i) => ({ turn: t, before: MAC_SENTENCES.slice(0, i).map((x) => ({ said: x.text, reply: '' })) }));
    const historyContexts = MAC_HISTORY_SENTENCES.map((t) => ({ turn: t, before: [], history: historyOf(t) }));
    const askedOf = (l) => (l.macHistory ? historyContexts : [...chosen, ...macContexts]), judgedOf = (l) => (l.macHistory ? [...MAC_HISTORY_SENTENCES] : [...set, ...MAC_SENTENCES]);
    say(ctx, `The local seat with her tools (${tools.parser ?? 'parser'}), asked as a turn asks her: ${chosen.length + macContexts.length} sentences (the short-list set) and ${historyContexts.length} Mac commands after a made-up history, on this Mac (no private-cloud call).`);
    const metrics = {}, all = [];
    for (const l of lists) {
      const rows = [];
      for (const c of askedOf(l)) {
        ctx.event?.(`qwen ${l.key} ${c.turn.id}`);
        const r = await qwenLiveRead(ctx, s, c, sampling); rows.push(r); all.push(r);
        if (all.length >= 3 && all.every((x) => !x.ok)) break;   // three failures before any answer: Qwen is out
      }
      const judgedOn = judgedOf(l);
      Object.assign(metrics, readerMetrics(rows, judgedOn, l.prefix, macRight), { [`${l.prefix}UnwantedLookUps`]: unwantedLookUps(rows, judgedOn), [`${l.prefix}UnwantedMac`]: unwantedMac(rows, judgedOn) });
      say(ctx, `  ${l.key}: ${metrics[`${l.prefix}Right`]}/${judgedOn.length} right, median ${metrics[`${l.prefix}MedianMs`]} ms, ${metrics[`${l.prefix}Failed`]} failed; missed ${missedLine(rows, judgedOn, macRight)}`);
      if (all.length >= 3 && all.every((x) => !x.ok)) break;
    }
    Object.assign(metrics, qwenAskMetrics(all), { asked: all.length, withHerReplies: withReplies, qwenWasLoaded: wasLoaded, modelProfile: PROFILE_KEYS.indexOf(measuredModel(ctx, st)) + 1 });   // G5
    say(ctx, `Measured: ${measuredModel(ctx, st)} (profile ${PROFILE_KEYS.indexOf(measuredModel(ctx, st)) + 1} of scripts/local-models.json).`);
    const memAfter = await memoryReading(ctx);
    for (const [k, v] of Object.entries(memBefore)) metrics[`before${k[0].toUpperCase()}${k.slice(1)}`] = v;
    for (const [k, v] of Object.entries(memAfter)) metrics[`after${k[0].toUpperCase()}${k.slice(1)}`] = v;
    if (all.every((r) => !r.ok)) { const code = commonCode(all); say(ctx, `  qwen: not run, every ask failed (${code}).`); return { status: 'not-run', code: codeOf('QWEN', code), metrics }; }
    say(ctx, `  her numbers: first text ${metrics.qwenMedianFirstTextMs} ms (median), ${metrics.qwenMedianTokensPerSecond} tokens a second, ${metrics.qwenMedianCachedPromptTokens} cached prompt tokens (${metrics.qwenAsksUncached} asks had none), ${metrics.qwenToolUnparsed} unparsed and ${metrics.qwenToolDropped} dropped calls, MLX peak ${metrics.qwenMlxPeakGb} GB`);
    return { status: 'pass', code: 'VALID', metrics };
  } finally { await leaveAsFound(ctx, started, prior); }
}

/* ── v6.8.8.9 s2 (A4): the prefix cache's checkpoint interval, measured; no setting changes on it ─────────────────────────
   Eight made-up turns of one conversation, asked as the app now asks the local seat with her tools: the system message
   stable, the turn's changing note in the turn's own message, the short list's tools, and after each reply the next turn's
   start read once (the warm read, /tai/local/prime). Asked three times, Qwen restarted by this step for each interval
   (512, today's `APC_CHECKPOINT_INTERVAL_DEFAULT`; 256; 128) through the launcher's measure launch, which holds for that
   worker only. Per interval: the median of prompt tokens read afresh (prompt tokens less cached), the median prompt-reading
   ms, the first turn's fresh tokens, MLX peak memory, the prefix cache's own peak (mlx-vlm's resident bytes, which the
   worker reports) and whether it stayed under the cache's 1 GB ceiling. She is left as she was found. Numbers only. */
export const CACHE_INTERVALS = Object.freeze([512, 256, 128]);
/** Made-up sentences for the measure (none from the replay script or the command samples); plain talk, no tool wanted. */
export const CACHE_TURNS = Object.freeze([
  'I repainted the spare room a pale green over the weekend.', 'Do you think a rug would help the echo in there?', 'It has a wooden floor and one tall window.',
  'What colour of rug would sit well with pale green?', 'I was leaning towards something with a little rust in it.', 'Would a round one or a long one suit a narrow room better?',
  'And how far from the wall should it stop?', 'Thanks, that gives me enough to start looking.']);
/** A made-up system message about the size of hers (about 3,000 tokens): the reader's paragraph, then made-up notes. Pure. */
export function cacheSystem(m) {
  const lines = Array.from({ length: 60 }, (_, i) => `Note ${i + 1}: a made-up preference line for this measure only, kept the same on every turn so the start of the prompt never changes between turns.`);
  return `${m.TURN_TOOLS_INSTRUCTION} ${m.CALCULATE_RULE}\n\n${lines.join('\n')}`;
}
/** One turn's final message, as the local seat's layout writes it: LocAI's changing note, then his words. Pure. */
export const cacheTurnText = (i, text) => `LocAI's note for this turn:\nIt is ${9 + Math.floor(i / 2)}:${i % 2 ? '30' : '05'} in the morning on a made-up day.\n\nTy asks: ${text}`;
export const localStream = async (ctx, path, body, ms = 120_000) => {
  const f = ctx.fetchImpl ?? fetch;
  try {
    const r = await f(`${LAUNCHER}/tai/local/${path}`, { method: 'POST', headers: { 'x-locai-client': 'locai-app', 'content-type': 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(ms), body: JSON.stringify(body) });
    return { ok: r.ok, status: r.status, text: await r.text() };
  } catch (e) { return { ok: false, status: 0, text: '', code: e?.name === 'TimeoutError' ? 'timeout' : 'request-failed' }; }
};
/** One asked turn: her words and the worker's numbers (prompt tokens, cached, prompt-reading ms, MLX peak). */
async function cacheAsk(ctx, messages, tools, id) {
  const r = await localStream(ctx, 'generate', { requestId: `replay-qwen-cache-${id}-${Date.now().toString(36)}`, temperature: 0, maxTokens: 120, tools, messages });
  if (!r.ok) return { ok: false, code: r.code ?? `http-${r.status}` };
  let text = '', metrics = {}, failed = null;
  for (const line of r.text.split('\n')) {
    if (!line.trim()) continue;
    let j; try { j = JSON.parse(line); } catch { continue; }
    if (j.type === 'text' && typeof j.text === 'string') text += j.text;
    if (j.type === 'metrics') metrics = { ...metrics, ...j };
    if (j.type === 'completed') metrics = { ...metrics, ...(j.metrics ?? {}) };
    if (j.type === 'error') failed = String(j.code ?? 'error');
  }
  if (failed) return { ok: false, code: failed };
  const n = (v) => (Number.isFinite(v) ? v : null);
  return { ok: true, text: text.trim(), promptTokens: n(metrics.promptTokens), cached: n(metrics.cachedPromptTokens) ?? 0, readMs: n(metrics.promptProcessingMs), peakGb: n(metrics.mlxPeakMemoryGb) };
}
/** One interval's numbers from its asked turns and the worker's cache reading. Pure. */
export function cacheMetrics(interval, rows, cacheMemory) {
  const ok = rows.filter((r) => r.ok), med = (xs) => { const v = median(xs.filter(Number.isFinite)); return Number.isFinite(v) ? Math.round(v) : -1; };
  const fresh = ok.map((r) => (Number.isFinite(r.promptTokens) ? Math.max(0, r.promptTokens - (r.cached ?? 0)) : NaN));
  const peaks = ok.map((r) => r.peakGb).filter(Number.isFinite), cachePeak = Number.isFinite(cacheMemory?.peakGb) ? cacheMemory.peakGb : null, max = Number.isFinite(cacheMemory?.maxGb) ? cacheMemory.maxGb : 1;
  const k = `i${interval}`;
  return { [`${k}Turns`]: ok.length, [`${k}FreshMedian`]: med(fresh), [`${k}FirstFresh`]: Number.isFinite(fresh[0]) ? fresh[0] : -1, [`${k}ReadMsMedian`]: med(ok.map((r) => r.readMs)),
    [`${k}MlxPeakGb`]: peaks.length ? Math.round(Math.max(...peaks) * 100) / 100 : -1, [`${k}CachePeakGb`]: cachePeak == null ? -1 : Math.round(cachePeak * 1000) / 1000,
    [`${k}UnderCeiling`]: cachePeak == null ? -1 : cachePeak <= max ? 1 : 0 };
}
/** GATE L's reading: of the intervals whose median prompt reading is below today's (512), whose eight turns all ran and whose
 *  cache stayed under its ceiling, the one that reads fastest; else 512 (no change). Pure. */
export function cacheChoice(metrics) {
  const base = metrics.i512ReadMsMedian;
  const better = CACHE_INTERVALS.filter((i) => i !== 512 && metrics[`i${i}UnderCeiling`] === 1 && metrics[`i${i}Turns`] === CACHE_TURNS.length && Number.isFinite(base) && base >= 0 && metrics[`i${i}ReadMsMedian`] >= 0 && metrics[`i${i}ReadMsMedian`] < base)
    .sort((a, b) => metrics[`i${a}ReadMsMedian`] - metrics[`i${b}ReadMsMedian`]);
  return better[0] ?? 512;
}
export async function runQwenCache(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  if (otherList(ctx, ['cache'])) return { status: 'not-run', code: 'NOT_SELECTED' };
  const st0 = await launcher(ctx, '/tai/local/status');
  if (st0.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  const cfg = st0.body?.configured ?? {};
  if (!modelInstalled(ctx, cfg)) return { status: 'not-run', code: 'QWEN_NOT_INSTALLED' };
  const prior = priorOf(st0), wasLoaded = st0.ok && st0.body?.state === 'ready' && st0.body?.configured?.measureInterval == null && sameModel(ctx, st0);
  const m = ctx.app ?? await appCode(ctx.root), system = cacheSystem(m), tools = [...m.turnToolsFor('short')];
  say(ctx, `Her prefix cache: ${CACHE_TURNS.length} made-up turns of one conversation under checkpoint intervals ${CACHE_INTERVALS.join(', ')}, Qwen restarted for each (no private-cloud call).`);
  const metrics = {};
  try {
    for (const interval of CACHE_INTERVALS) {
      ctx.event?.(`qwen cache ${interval}`);
      await launcher(ctx, '/tai/local/stop', {});
      const l = await launcher(ctx, '/tai/local/launch', modelBody(ctx, { checkpointInterval: interval }));
      if (!l.ok) return { status: 'not-run', code: codeOf('QWEN', l.body?.code ?? `launch-${l.status}`), metrics };
      const st = await until(ctx, ctx.loadWaitMs ?? QWEN_LOAD_WAIT_MS, (s) => s.body?.state === 'ready' || s.body?.state === 'failed');
      if (st.body?.state !== 'ready') return { status: 'not-run', code: codeOf('QWEN', st.body?.lastError?.code ?? st.body?.state ?? 'not-ready'), metrics };
      const h = st.body?.health ?? {};
      if (h.cacheSettings?.checkpointIntervalTokens !== interval) return { status: 'fail', code: 'QWEN_INTERVAL_NOT_HELD', metrics: { ...metrics, interval, heldInterval: Number(h.cacheSettings?.checkpointIntervalTokens ?? -1) } };
      if (h.features?.prefixCache?.enabled !== true) return { status: 'not-run', code: 'QWEN_PREFIX_CACHE_OFF', metrics };
      if (h.features?.tools?.enabled !== true) return { status: 'not-run', code: 'QWEN_TOOLS_UNSUPPORTED', metrics };
      const history = [{ role: 'system', content: system }], rows = [];
      await localStream(ctx, 'prime', { messages: history, tools });   // A1: the first warm read carries her tools
      for (let i = 0; i < CACHE_TURNS.length; i++) {
        const r = await cacheAsk(ctx, [...history, { role: 'user', content: cacheTurnText(i, CACHE_TURNS[i]) }], tools, `${interval}-${i}`);
        rows.push(r);
        if (!r.ok) break;
        history.push({ role: 'user', content: CACHE_TURNS[i] }, { role: 'assistant', content: r.text || 'Yes.' });
        if (i < CACHE_TURNS.length - 1) await localStream(ctx, 'prime', { messages: history, tools });   // the next turn's start, read once
      }
      const after = await launcher(ctx, '/tai/local/status');
      Object.assign(metrics, cacheMetrics(interval, rows, after.body?.health?.prefixCacheMemory ?? null));
      const k = `i${interval}`;
      say(ctx, `  interval ${interval}: ${metrics[`${k}Turns`]}/${CACHE_TURNS.length} turns, fresh prompt tokens ${metrics[`${k}FreshMedian`]} (median; first turn ${metrics[`${k}FirstFresh`]}), prompt reading ${metrics[`${k}ReadMsMedian`]} ms (median), MLX peak ${metrics[`${k}MlxPeakGb`]} GB, prefix cache peak ${metrics[`${k}CachePeakGb`]} GB (${metrics[`${k}UnderCeiling`] === 1 ? 'under' : metrics[`${k}UnderCeiling`] === 0 ? 'OVER' : 'not read against'} its 1 GB ceiling)`);
      if (!rows.length || !rows[0].ok) return { status: 'not-run', code: codeOf('QWEN', rows[0]?.code ?? 'no-turn'), metrics };
    }
    metrics.cacheChoice = cacheChoice(metrics);
    say(ctx, metrics.cacheChoice === 512 ? '  Checkpoint interval: keep 512 (no smaller interval cut prompt reading under the ceiling).' : `  Checkpoint interval: ${metrics.cacheChoice} cut prompt reading and stayed under the ceiling.`);
    return named(ctx, st0, { status: 'pass', code: 'MEASURED', metrics });   // s7 (G3)
  } finally {
    // She is left as she was found: stopped, or loaded with the configured interval.
    await launcher(ctx, '/tai/local/stop', {}).catch(() => undefined);
    if (wasLoaded) await launcher(ctx, '/tai/local/launch', modelBody(ctx)).catch(() => undefined);
    else await leaveAsFound(ctx, false, prior);   // G5: another profile that was loaded is loaded again
  }
}

/* ── v6.8.8.9 s2 (B3, B4): `turns-30`, when she calls a tool, under each wording ─────────────────────────────────────────
   All 30 replay sentences, each with the turns before it in its conversation (his words and her replies from the newest
   replay run's records), one ask each, under each wording of the local seat's tools (turn/tools.ts TOOL_WORDINGS), asked
   as the app asks the local seat with her tools: her own system message (qwenPrompt.ts, no handover note: A2 moved it to
   the turn), then the turn's note, the wording's rule and his words in the turn's message, and the short list in the
   wording. Per wording: right of 30 by act, the misses as a bitmask, wait and remember called where none was wanted,
   look-ups called where none was wanted, look-ups offered and not made (a look-up sentence with no look_up call and a reply
   that asks him a question), failures and the median ms. The best wording by B4's rule, fixed before any number: most
   right; then fewest unwanted calls; a tie with W0 keeps W0 (between W1 and W2, the smaller change, W1). No private-cloud
   call. Numbers only on the receipt; her missed acts print on the terminal. */
export const WORDINGS_LIST = 'turns-30';
export const seatCode = (root) => bundleApp(root, [
  "export { TOOL_WORDINGS, actOfToolCalls } from './src/utils/tai/turn/tools';",
  // v6.8.8.9 s9 (0.10): the request is the live turn's own (turn/liveRequest.ts); the probe keeps no copy of her wording.
  "export { liveLocalRequest, liveGenerateBody } from './src/utils/tai/turn/liveRequest';",
].join('\n'), 'replay-seat');
/** The local seat's request for one sentence under one wording and one sampling, built by the live turn's own builder
 *  (turn/liveRequest.ts liveLocalRequest: her system text, tools, note, history and sampling as a turn has them). */
export const seatRequest = (s, wording, text, before, sampling) => s.liveLocalRequest({ text, history: before.map((t) => ({ said: t.said, reply: t.reply ?? '' })), toolsOn: true, wording, sampling });
/** One ask: the tools she called, her words, the time. */
async function seatAsk(ctx, s, req, id) {
  const t0 = performance.now();
  const r = await localStream(ctx, 'generate', s.liveGenerateBody(req, `replay-qwen-words-${id}-${Date.now().toString(36)}`));
  if (!r.ok) return { id, ok: false, code: r.code ?? `http-${r.status}` };
  const tools = []; let text = '', failed = null, ms = null;
  for (const line of r.text.split('\n')) {
    if (!line.trim()) continue;
    let j; try { j = JSON.parse(line); } catch { continue; }
    if (j.type === 'tool' && typeof j.name === 'string') tools.push({ name: j.name, arguments: String(j.arguments ?? '') });
    if (j.type === 'text' && typeof j.text === 'string') text += j.text;
    if (j.type === 'completed' && Number.isFinite(j.metrics?.completionMs)) ms = Math.round(j.metrics.completionMs);
    if (j.type === 'error') failed = String(j.code ?? 'error');
  }
  if (failed) return { id, ok: false, code: failed };
  return { id, ok: true, act: s.actOfToolCalls(tools), called: tools.map((x) => x.name), text: text.trim(), ms: ms ?? Math.round(performance.now() - t0) };
}
/** One wording's numbers over its asks. Pure. */
export function wordingMetrics(n, rows, script) {
  const row = (t) => rows.find((r) => r.id === t.id), ok = (t) => !!row(t)?.ok;
  const right = script.filter((t) => ok(t) && row(t).act === t.act), missed = script.filter((t) => !right.includes(t)).map((t) => t.id);
  const calledWhere = (name, wanted) => script.filter((t) => ok(t) && t.act !== wanted && row(t).called.includes(name)).length;
  const ms = median(rows.filter((r) => r.ok).map((r) => r.ms));
  const k = `w${n}`;
  return { [`${k}Right`]: right.length, [`${k}MissMask`]: mask(missed, script), [`${k}UnwantedWait`]: calledWhere('wait', 'wait'), [`${k}UnwantedRemember`]: calledWhere('remember', 'remember'),
    [`${k}UnwantedLookUps`]: calledWhere('look_up', 'look_up'), [`${k}LookUpsOffered`]: script.filter((t) => ok(t) && t.act === 'look_up' && !row(t).called.includes('look_up') && row(t).text.includes('?')).length,
    [`${k}Failed`]: rows.filter((r) => !r.ok).length, [`${k}MedianMs`]: Number.isFinite(ms) ? Math.round(ms) : -1 };
}
/** B4: the best wording's number (0, 1 or 2): most right; then fewest unwanted calls (wait, remember and look-ups where none
 *  was wanted); a tie with W0 keeps W0, and between W1 and W2 the smaller change, W1. A wording with a failed ask never
 *  wins over W0. Pure. */
export function bestWording(m) {
  const score = (n) => ({ n, right: m[`w${n}Right`] ?? -1, unwanted: (m[`w${n}UnwantedWait`] ?? 0) + (m[`w${n}UnwantedRemember`] ?? 0) + (m[`w${n}UnwantedLookUps`] ?? 0), failed: m[`w${n}Failed`] ?? 1 });
  let best = score(0);
  for (const n of [1, 2]) {
    const c = score(n);
    if (c.failed > 0 || c.right < 0) continue;
    if (c.right > best.right || (c.right === best.right && c.unwanted < best.unwanted)) best = c;
  }
  return best.n;
}
/** v6.8.8.9 s7 (G3): a local-seat measure's result names the profile it measured: `modelProfile` (its place in
 *  scripts/local-models.json, 1 = the first) in its numbers, and its key said on the terminal. */
function named(ctx, st, r) {
  const key = measuredModel(ctx, st), place = PROFILE_KEYS.indexOf(key) + 1;
  if (r && typeof r === 'object' && place > 0) { r.metrics = { ...(r.metrics ?? {}), modelProfile: place }; say(ctx, `Measured: ${key} (modelProfile ${place}).`); }
  return r;
}
/** Qwen loaded for one step (and stopped again at its end if this step started her), her tools checked; `body` asks. */
export async function withSeatQwen(ctx, list, body) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  if (otherList(ctx, [list])) return { status: 'not-run', code: 'NOT_SELECTED' };
  let st = await launcher(ctx, '/tai/local/status');
  if (st.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  const cfg = st.body?.configured ?? {};
  if (!modelInstalled(ctx, cfg)) return { status: 'not-run', code: 'QWEN_NOT_INSTALLED' };
  const prior = priorOf(st), wasLoaded = st.ok && st.body?.state === 'ready' && sameModel(ctx, st);
  let started = false;
  if (!wasLoaded) {
    say(ctx, 'Loading Qwen for this step (she is stopped again at its end).');
    const l = await launcher(ctx, '/tai/local/launch', modelBody(ctx));
    if (l.status === 424) return { status: 'not-run', code: 'QWEN_NOT_INSTALLED' };
    started = l.ok && l.body?.already !== true;
    st = await until(ctx, ctx.loadWaitMs ?? QWEN_LOAD_WAIT_MS, (x) => x.body?.state === 'ready' || x.body?.state === 'failed');
    if (st.body?.state !== 'ready') { if (started) await launcher(ctx, '/tai/local/stop', {}).catch(() => undefined); return { status: 'not-run', code: codeOf('QWEN', st.body?.lastError?.code ?? st.body?.state ?? 'not-ready') }; }
  }
  try {
    if (st.body?.health?.features?.tools?.enabled !== true) return { status: 'not-run', code: 'QWEN_TOOLS_UNSUPPORTED' };
    /* v6.8.8.9 s7 (G3). Cause (Ty's receipt of 12-18 20:15Z carried Qwen's settings list and did not say which model ran):
       a step asked for one model that finds another seated never measures the other; and its result names the profile. */
    const seated = st.body?.configured?.profile ?? null;
    if (ctx.localModel && seated && seated !== ctx.localModel) return { status: 'not-run', code: 'MODEL_NOT_SEATED', detail: { asked: ctx.localModel, seated } };
    return named(ctx, st, await body());
  } finally { await leaveAsFound(ctx, started, prior); }
}
export async function runQwenWordings(ctx) {
  return withSeatQwen(ctx, WORDINGS_LIST, async () => {
    const s = ctx.seat ?? await seatCode(ctx.root);
    const { script, contexts, withReplies } = await replayContexts(ctx), today = todayIso(ctx);
    say(ctx, `When she calls a tool (${WORDINGS_LIST}): the ${script.length} replay sentences with their conversations, under ${s.TOOL_WORDINGS.join(', ')}, on this Mac (no private-cloud call).`);
    const metrics = { asked: 0, withHerReplies: withReplies };
    for (const [n, w] of s.TOOL_WORDINGS.entries()) {
      const rows = [];
      for (const c of contexts) {
        ctx.event?.(`qwen ${WORDINGS_LIST} ${w} ${c.turn.id}`);
        const r = await seatAsk(ctx, s, await seatRequest(s, w, c.turn.text, c.before, liveSampling(ctx.root, ctx.localModel, { temperature: 0, topK: null })), c.turn.id); rows.push(r); metrics.asked++;
        if (rows.length >= 3 && rows.every((x) => !x.ok)) break;
      }
      Object.assign(metrics, wordingMetrics(n, rows, script));
      const missed = script.filter((t) => { const r = rows.find((x) => x.id === t.id); return !(r?.ok && r.act === t.act); }).map((t) => { const r = rows.find((x) => x.id === t.id); return `${t.id} ${r?.ok ? `said ${r.act}` : 'failed'}, wants ${t.act}`; });
      say(ctx, `  ${w}: ${metrics[`w${n}Right`]}/${script.length} right, wait where unwanted ${metrics[`w${n}UnwantedWait`]}, remember where unwanted ${metrics[`w${n}UnwantedRemember`]}, look-ups offered not made ${metrics[`w${n}LookUpsOffered`]}, median ${metrics[`w${n}MedianMs`]} ms; missed ${missed.join('; ') || 'none'}`);
      if (rows.length && rows.every((x) => !x.ok)) return { status: 'not-run', code: codeOf('QWEN', commonCode(rows)), metrics };
    }
    metrics.bestWording = bestWording(metrics);
    say(ctx, `Best wording: W${metrics.bestWording} (the rule: most right of ${script.length}; then fewest unwanted calls; a tie keeps W0). Its replay pill: "${metrics.bestWording === 0 ? 'Deep brain first, short list' : `Deep brain first, short list · W${metrics.bestWording}`}".`);
    return { status: 'pass', code: 'MEASURED', metrics };
  });
}

/* v6.8.8.9 s3 (0.3): what her sampling costs, and how much two runs differ. A measure; no setting changes on it. The 30
   replay sentences with their conversations, asked as B3 asks them under the live wording (W1).
   v6.8.8.9 s6 (0b.3): the settings come from the measured profile's `measure.sampling` (scripts/local-models.json): Qwen's is
   today's (0.6, 0.3, 0, 0.6; top-p 0.95; no top-k), Gemma's Google's 1.0/0.95/64 first, then 0.6/0.95/64, 0.3/0.95/64 and
   0.3/0.95/none. Top-p is sent above temperature 0 only, as before; top-k only when the setting names one. Each run's key
   names its setting (`t06`, `t03k64`, `t10k64`; a repeat gets a and b), and its receipt names it whole (Temperature, TopP,
   TopK, -1 for none). Per run: right of 30, the missed cases as a bitmask, failures; and how many sentences two runs of the
   same setting judged differently. */
export const SAMPLING_LIST = 'sampling-30';
export const SAMPLING_WORDING = 'W1';
/** A setting's key: `t` and the temperature in tenths, `p` and top-p in hundredths when not 0.95, `k` and top-k when set. Pure. */
export const samplingKey = (x) => `t${String(Math.round(x.temperature * 10)).padStart(x.temperature < 1 && x.temperature > 0 ? 2 : 1, '0')}${x.topP != null && Math.round(x.topP * 100) !== 95 ? `p${Math.round(x.topP * 100)}` : ''}${x.topK != null ? `k${x.topK}` : ''}`;
/** The runs for a profile's list: each with its key (a repeated setting gets a, b, …). Pure. */
export function samplingRunsOf(list) {
  const seen = new Map(), base = list.map(samplingKey);
  return list.map((x, i) => { const k = base[i], twice = base.filter((y) => y === k).length > 1, n = seen.get(k) ?? 0; seen.set(k, n + 1); return { key: twice ? `${k}${'abcdefgh'[n]}` : k, temperature: x.temperature, topP: x.topP ?? null, topK: x.topK ?? null }; });
}
/** Qwen's list, today's (kept as the default for a profile that names none). */
export const SAMPLING_RUNS = Object.freeze(samplingRunsOf([{ temperature: 0.6, topP: 0.95, topK: null }, { temperature: 0.3, topP: 0.95, topK: null }, { temperature: 0, topP: 0.95, topK: null }, { temperature: 0.6, topP: 0.95, topK: null }]));
/** The measured profile's runs (ctx.localModel, else the default profile). */
export function samplingRunsFor(root, key = null) {
  const p = localProfile(root, key);
  return Array.isArray(p?.measure?.sampling) && p.measure.sampling.length ? samplingRunsOf(p.measure.sampling) : [...SAMPLING_RUNS];
}
/** What one ask sends for a run: temperature; top-p above 0; top-k when set. Pure. */
export const samplingOfRun = (run) => ({ temperature: run.temperature, ...(run.temperature > 0 && Number.isFinite(run.topP) ? { topP: run.topP } : {}), ...(Number.isInteger(run.topK) ? { topK: run.topK } : {}) });
/** One sampling run's numbers. Pure. */
export function samplingMetrics(key, rows, script) {
  const row = (t) => rows.find((r) => r.id === t.id), missed = script.filter((t) => !(row(t)?.ok && row(t).act === t.act)).map((t) => t.id);
  return { [`${key}Right`]: script.length - missed.length, [`${key}MissMask`]: mask(missed, script), [`${key}Failed`]: rows.filter((r) => !r.ok).length };
}
/** How many sentences two runs judged differently (right in one, missed in the other), from their masks. Pure. */
export const masksDiffer = (a, b) => { let x = ((a >>> 0) ^ (b >>> 0)) >>> 0, n = 0; while (x) { n += x & 1; x >>>= 1; } return n; };
export async function runQwenSampling(ctx) {
  return withSeatQwen(ctx, SAMPLING_LIST, async () => {
    const s = ctx.seat ?? await seatCode(ctx.root);
    const { script, contexts, withReplies } = await replayContexts(ctx), today = todayIso(ctx);
    const runs = ctx.samplingRuns ?? samplingRunsFor(ctx.root, ctx.localModel);
    const whole = (r) => `temperature ${r.temperature}, top-p ${r.temperature > 0 && r.topP != null ? r.topP : 'none'}, top-k ${r.topK ?? 'none'}`;
    say(ctx, `Her sampling (${SAMPLING_LIST}): the ${script.length} replay sentences under ${SAMPLING_WORDING}, at ${runs.map(whole).join('; ')}, on this Mac (no private-cloud call).`);
    const metrics = { asked: 0, withHerReplies: withReplies };
    for (const run of runs) {
      const rows = [];
      for (const c of contexts) {
        ctx.event?.(`qwen ${SAMPLING_LIST} ${run.key} ${c.turn.id}`);
        rows.push(await seatAsk(ctx, s, await seatRequest(s, SAMPLING_WORDING, c.turn.text, c.before, liveSampling(ctx.root, ctx.localModel, { temperature: run.temperature, ...(Number.isFinite(run.topP) ? { topP: run.topP } : {}), topK: run.topK ?? null })), c.turn.id)); metrics.asked++;
        if (rows.length >= 3 && rows.every((x) => !x.ok)) break;
      }
      Object.assign(metrics, samplingMetrics(run.key, rows, script), { [`${run.key}Temperature`]: run.temperature, [`${run.key}TopP`]: run.temperature > 0 && run.topP != null ? run.topP : -1, [`${run.key}TopK`]: run.topK ?? -1 });
      say(ctx, `  ${whole(run)} (${run.key}): ${metrics[`${run.key}Right`]}/${script.length} right, ${metrics[`${run.key}Failed`]} failed`);
      if (rows.length && rows.every((x) => !x.ok)) return { status: 'not-run', code: codeOf('QWEN', commonCode(rows)), metrics };
    }
    // Two runs of the same setting (Qwen's two at 0.6): how many sentences they judged differently.
    const twin = runs.find((r) => /a$/.test(r.key) && runs.some((x) => x.key === `${r.key.slice(0, -1)}b`));
    if (twin) { const b = `${twin.key.slice(0, -1)}b`; metrics.repeatDiffer = masksDiffer(metrics[`${twin.key}MissMask`], metrics[`${b}MissMask`]); say(ctx, `The two runs at ${whole(twin)} judged ${metrics.repeatDiffer} of ${script.length} sentences differently.`); }
    return { status: 'pass', code: 'MEASURED', metrics };
  });
}
/** v6.8.8.9 s9 (0.10): an ask's sampling as the live turn sends it: the profile's own (scripts/local-models.json), with the
 *  values under measure over it (a measured top-k of none sends none). */
export function liveSampling(root, key, over = {}) {
  const p = localProfile(root, key)?.sampling ?? {}, t = over.temperature ?? p.temperature ?? 0;
  return { temperature: t, topP: Number.isFinite(over.topP) ? over.topP : p.topP ?? 0.95, topK: 'topK' in over ? (Number.isInteger(over.topK) ? over.topK : null) : Number.isInteger(p.topK) ? p.topK : null, maxTokens: 512 };   // 512: the live default (modelConfig.ts localDefaults)
}
/** A profile of scripts/local-models.json (the key given, else the default). */
function localProfile(root, key = null) {
  try { const j = JSON.parse(readFileSync(join(root ?? process.cwd(), 'scripts', 'local-models.json'), 'utf8')); return (j.profiles ?? []).find((x) => x.key === (key ?? j.default)) ?? (j.profiles ?? [])[0] ?? null; } catch { return null; }
}
