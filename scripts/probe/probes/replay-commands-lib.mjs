// v6.8.8.8 session 4 (Gate R, R1 to R3): stage replay-1, the on-device command read measured four ways before any is wired.
// On this Mac only (Apple's on-device model through LocAI Senses): no private-cloud call, no spend, the same made-up 97
// sentences for every candidate (scripts/probe/command-samples.json: single commands of every kind, sentences that must
// not act, two-command sentences; its shortcut and browser names are made up). Each sentence is read by the app's own
// reader (src/utils/tai/router/commandRead.ts readCommand, one interface for the four candidates), so the probe asks the
// app's text and never its own.
// One step per candidate, so each receipt row stays within the receipt's 64 numbers: `replay-commands` (plain: the two
// questions as session 3 built them, the baseline), `replay-commands-three`, `replay-commands-fewer`, `replay-commands-tools`;
// the last three are parts of `replay-commands` (probe-list.json `partOf`), so `--only replay-commands` runs all four.
// Per candidate (R1): commands right in all and per kind; per kind, how many had the kind right (its first question, or
// the tool it called) apart from the details right; false starts, and for each which kind it named; pairs right; failed
// calls; the median time of the first question alone on the sentences that must not act (what a turn that is not a
// command pays; the tools candidate: its one call); the median time of a whole command; and how many deep calls it would
// have saved. The last candidate step prints the winner against the proposed bar. Numbers only.
// v6.8.8.8 session 5 (Gate F): the candidates are plain, fewer, tools and gated (`three` is gone; its yes or no lives on in
// gated). F8: each first question's instructions are prewarmed in LocAI Senses before the candidate runs (Senses then keeps
// one prewarmed session per instructions), and the receipt counts the first questions that ran on one. F9: per candidate,
// how often it acted (named a command LocAI would run), acted right and acted wrong, in all and per kind; harm is a false
// start or a wrong action. F7: gated's tools session runs in Apple's required mode, and the receipt counts those that did.
// v6.8.8.8 session 6 (Gate D): the read's answers, kept, so a cause is read and not guessed. D1: every question asked and
// what came back, every tool call's arguments as Apple returned them, the reading or why there was none, the command or why
// there was none, and the times, for every sentence and candidate, in one local file per run (this run's folder under
// .locai/probe/logs/, `command-read.jsonl`; made-up sentences only, by id), named in the terminal. The receipt gains, per
// candidate, the ids it false-started on and missed, as bitmasks (bit n is the n-th sentence of that list in
// command-samples.json; the commands in two masks, each under 2^26, so the receipt's rounding never touches them). D4: per
// candidate, how many kinds or calls came back for each two-command sentence (0, 1, 2, more), and for gated how many second
// calls arrived before the first was answered (in the required session's first batch). D2: the collapse, measured apart in
// its own step (replay-commands-collapse, last): plain's first question and the yes or no in six arrangements, first
// question only, on the 51 commands and the 34 that must not act. D7: a named play is its own kind (`play`). The static
// counts ride on the collapse step now (plain is at 61 numbers with the masks).
import { readFileSync, appendFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { bundleApp, senses, appleReady, median } from './pickup-lib.mjs';

export const appCode = (root) => bundleApp(root, [
  "export { COMMAND_READ_CANDIDATES, LIVE_COMMAND_READ, COMMAND_READ_KINDS, KIND_COVERS, FEWER_KINDS, commandTools, readCommand, firstQuestion, fewerQuestion, actQuestion, firstQuestionNoneFirst, firstQuestionLean, actQuestionLean } from './src/utils/tai/router/commandRead';",
  "export { PERSONA_RECORD } from './src/utils/tai/personaRecord';",
  "export { decisionPrompt } from './src/utils/tai/router/intents';",
].join('\n'), 'replay-commands');

/** The proposed bar (session 5, Ty's to change at the pause): no false start; no more than 1 wrong action in 20 acted;
 *  under 500 ms added to a turn that is not a command; it acts on at least half of the single commands. A kind goes live
 *  only if it had no wrong action in the run. */
export const WRONG_PER_ACTED = 1 / 20, FIRST_MS_UNDER = 500, ACTED_SHARE = 0.5;
/** The kinds a sample command can be, in the order the receipt lists them. */
export const SAMPLE_KINDS = Object.freeze(['open_app', 'media', 'play', 'timer', 'shortcut', 'browser', 'calendar_event', 'reminder']);
/** The names each candidate can answer with (its false starts are counted by these). */
const SIX_TOOLS = Object.freeze(['open', 'media', 'play', 'timer', 'shortcut', 'add']);
export const NAMES_OF = Object.freeze({ plain: SAMPLE_KINDS, fewer: Object.freeze(['open', 'media', 'play', 'timer', 'shortcut', 'calendar_event', 'reminder']), tools: SIX_TOOLS, gated: SIX_TOOLS });
const say = (ctx, t) => { try { (ctx.out ?? process.stdout).write(`${t}\n`); } catch { /* no terminal */ } };
const copy = (schema) => ({ name: schema.name, fields: schema.fields.map((f) => ({ ...f, ...(f.choices ? { choices: [...f.choices] } : {}) })) });
const norm = (s) => String(s ?? '').toLowerCase().replace(/\.app$/, '').replace(/[^a-z0-9]+/g, ' ').trim();
const site = (s) => norm(String(s ?? '').toLowerCase().replace(/^\s*https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, ''));
const SECONDS = Object.freeze({ seconds: 1, minutes: 60, hours: 3600 });
export const cap = (k) => k.split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join('');

/** Is what the read gave (a reading: commandRead.ts CommandReading) what the sentence wants? Pure. */
export function readingRight(want, got) {
  if (!want) return got == null;
  if (!got || got.kind !== want.kind) return false;
  switch (want.kind) {
    case 'open_app': return norm(got.name) === norm(want.name);
    case 'media': return got.app === (want.app ?? 'music') && got.action === want.action;
    // D7: a named play is its own kind: what he named (it may carry more) and what it is, in the app he named.
    case 'play': return got.app === (want.app ?? 'music') && !!got.what && norm(got.what).includes(norm(want.what)) && (!want.whatIs || got.whatIs === want.whatIs);
    case 'timer': {
      if (got.action !== want.action) return false;
      if (want.action !== 'set') return true;
      const s = (r) => Number(r.amount) * (SECONDS[r.unit] ?? NaN);
      return Number.isFinite(s(got)) && Math.round(s(got)) === Math.round(s(want)) && (!want.label || !!String(got.label ?? '').trim());
    }
    case 'shortcut': return got.name === want.name;
    case 'browser': {
      if (got.action !== want.action || norm(got.browser ?? '') !== norm(want.browser ?? '')) return false;
      if (want.action === 'open') return site(got.target) === site(want.target);
      // v6.8.8.8 s5 (F5): a search's words are what he wants found: never the engine he named or the browser.
      const t = norm(got.target);
      return t.includes(norm(want.target)) && !(want.engine && t.includes(norm(want.engine))) && !(want.browser && t.includes(norm(want.browser)));
    }
    default: return true;   // calendar_event, reminder: the kind is the whole command (the draft reads the rest)
  }
}
/** Are the two readings the pair the sentence wants, in its order? Pure. */
export const pairRight = (wants, gots) => Array.isArray(gots) && gots.length === 2 && readingRight(wants[0], gots[0]) && readingRight(wants[1], gots[1]);
/** Was the sentence read right (a single: one reading, nothing after it; a pair: both, in order; a stay: no command)? Pure. */
export function rowRight(r) {
  if (!r.ok) return false;
  if (r.pair) return pairRight(r.want, r.gots);
  if (!r.want) return r.first === 'none';
  return r.then === 'none' && r.gots.length === 1 && readingRight(r.want, r.gots[0]);
}
/** R1: was the kind right on a single command (the first name covers its kind, and nothing was named after it)? Pure. */
export const kindRight = (r, covers) => r.ok && !r.pair && !!r.want && r.then === 'none' && (covers[r.first] ?? []).includes(r.want.kind);
export const commandPrefix = (a) => `cmd${cap(a)}`;
/** One candidate's numbers from its rows ({ id, want, gots, first, then, runs, ok, firstMs, ms, pair? }). `covers`: the
 *  app's KIND_COVERS; `names`: what this candidate can answer with (NAMES_OF). Pure. */
export function commandMetrics(rows, prefix, covers, names = SAMPLE_KINDS) {
  const acts = rows.filter((r) => !r.pair && r.want), stays = rows.filter((r) => !r.pair && !r.want), pairs = rows.filter((r) => r.pair);
  const starts = stays.filter((r) => r.ok && r.first !== 'none');
  const first = median(stays.filter((r) => r.ok && Number.isFinite(r.firstMs)).map((r) => Math.max(0, r.firstMs)));
  const whole = median(acts.filter((r) => r.ok && Number.isFinite(r.ms)).map((r) => Math.max(0, r.ms)));
  const m = { [`${prefix}Right`]: acts.filter(rowRight).length, [`${prefix}FalseStarts`]: starts.length,
    [`${prefix}PairsRight`]: pairs.filter(rowRight).length, [`${prefix}Failed`]: rows.filter((r) => !r.ok).length,
    [`${prefix}FirstMs`]: Number.isFinite(first) ? Math.round(first) : -1, [`${prefix}CommandMs`]: Number.isFinite(whole) ? Math.round(whole) : -1,
    // A command the read named right, and LocAI has a command for, is run by LocAI: no deep brain is asked for it.
    [`${prefix}SavedDeepCalls`]: [...acts, ...pairs].filter((r) => rowRight(r) && r.runs).length };
  // F9: acted (named a command LocAI would run), and of those wrong (not what the sentence wants; on a sentence that must
  // not act, any action); harm: a false start or a wrong action on a command or a pair.
  const acted = rows.filter((r) => r.ok && r.runs), wrong = acted.filter((r) => !rowRight(r));
  Object.assign(m, { [`${prefix}Acted`]: acted.length, [`${prefix}ActedRight`]: acted.length - wrong.length, [`${prefix}ActedWrong`]: wrong.length,
    [`${prefix}ActedCommands`]: acts.filter((r) => r.ok && r.runs).length, [`${prefix}Harm`]: starts.length + wrong.filter((r) => r.want).length,
    // F8: first questions that ran on a session prewarmed for them.
    [`${prefix}FirstPrewarmed`]: rows.filter((r) => r.ok && r.firstPrewarmed === true).length });
  for (const k of SAMPLE_KINDS) {
    const of = acts.filter((r) => r.want.kind === k);
    m[`${prefix}Kind${cap(k)}`] = of.filter((r) => kindRight(r, covers)).length;   // R1: the kind right
    m[`${prefix}Right${cap(k)}`] = of.filter(rowRight).length;                      // and the details right too
    m[`${prefix}Acted${cap(k)}`] = of.filter((r) => r.ok && r.runs).length;          // F9: acted on
    m[`${prefix}Wrong${cap(k)}`] = of.filter((r) => r.ok && r.runs && !rowRight(r)).length;   // F9: and acted wrong
  }
  for (const n of names) m[`${prefix}Start${cap(n)}`] = starts.filter((r) => r.first === n || r.then === n).length;   // R1: what a false start named
  // D1: which sentences, as bitmasks (bit n: the n-th of that list; A: the first 26, B: the rest): false starts over the
  // stays; misses over the commands and the pairs.
  const started = (r) => r.ok && r.first !== 'none';
  Object.assign(m, { [`${prefix}StartMaskA`]: maskOf(stays.slice(0, MASK_BITS), started), [`${prefix}StartMaskB`]: maskOf(stays.slice(MASK_BITS), started), [`${prefix}MissMaskA`]: maskOf(acts.slice(0, MASK_BITS), (r) => !rowRight(r)),
    [`${prefix}MissMaskB`]: maskOf(acts.slice(MASK_BITS), (r) => !rowRight(r)), [`${prefix}PairMissMask`]: maskOf(pairs, (r) => !rowRight(r)) });
  // D4: how many kinds or calls came back for each two-command sentence, so "the second was never asked for" (1) is told from
  // "it was asked for and not read" (2, and not right).
  const came = (r) => (r.ok ? r.came ?? 0 : 0);
  Object.assign(m, { [`${prefix}Pairs0`]: pairs.filter((r) => came(r) === 0).length, [`${prefix}Pairs1`]: pairs.filter((r) => came(r) === 1).length,
    [`${prefix}Pairs2`]: pairs.filter((r) => came(r) === 2).length, [`${prefix}PairsMore`]: pairs.filter((r) => came(r) > 2).length });
  return m;
}
/** The bits a mask can hold without the receipt's rounding (it keeps three decimals: 2^26 × 1000 is far inside 2^53). */
export const MASK_BITS = 26;
/** A bitmask of the rows that pass `test` (bit n: row n). Pure. */
export const maskOf = (rows, test) => rows.slice(0, MASK_BITS).reduce((m, r, i) => (test(r) ? m + 2 ** i : m), 0);
/** The ids a mask names, from that list (for reading a receipt). Pure. */
export const idsOfMask = (mask, list) => list.filter((_, i) => i < MASK_BITS && Math.floor(mask / 2 ** i) % 2 === 1).map((c) => c.id);
/** Does a candidate meet the proposed bar? No false start; at most 1 wrong action in 20 acted; its first question under
 *  500 ms on a sentence that must not act; acted on at least half of the single commands. Pure. */
export function meetsBar(metrics, a, counts) {
  const p = commandPrefix(a), n = (k) => metrics[`${p}${k}`];
  return n('Acted') != null && n('FalseStarts') === 0 && n('ActedWrong') <= n('Acted') * WRONG_PER_ACTED
    && n('FirstMs') >= 0 && n('FirstMs') < FIRST_MS_UNDER && n('ActedCommands') >= Math.ceil(counts.commands * ACTED_SHARE);
}
/** The candidates that meet the bar: then the most acted right, then the least time added to a turn that is not a command. Pure. */
export function commandWinner(metrics, candidates, counts) {
  const p = commandPrefix;
  return [...candidates.filter((a) => meetsBar(metrics, a, counts))].sort((a, b) => metrics[`${p(b)}ActedRight`] - metrics[`${p(a)}ActedRight`] || metrics[`${p(a)}FirstMs`] - metrics[`${p(b)}FirstMs`])[0] ?? null;
}
/** The kinds that could go live with a candidate: acted on at least once, never wrong, in this run. Pure. */
export const cleanKinds = (metrics, a) => SAMPLE_KINDS.filter((k) => metrics[`${commandPrefix(a)}Acted${cap(k)}`] > 0 && metrics[`${commandPrefix(a)}Wrong${cap(k)}`] === 0);

/** F6: the answer's cap: room for two calls with their arguments and the one word after them (it was 16 tokens). */
export const TOOLS_MAX_TOKENS = 256;
/** R2 `tools`, F7 `gated`: one session of Apple's on-device model with the command tools, asked his message; each call it
 *  makes is answered "Noted." (nothing runs), and the session is closed (as Apple's guidance for the required mode says).
 *  `required`: the session must call (Apple's required tool-calling mode). Returns the calls in order and the mode Senses
 *  says it ran. D1: each call keeps its arguments exactly as the chunk carried them (`raw`, before any reading), when it
 *  arrived (`atMs`, from the reply's start) and, D4, whether an earlier call had already been answered by then
 *  (`afterAnswer`: a second call in the first batch arrives before the first is answered); and the session's words after
 *  its calls (`reply`). */
export const toolsAsk = (ctx, prompt) => async (instructions, tools, _signal, opts = {}) => {
  const sessionId = `cmd-tools-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, t0 = performance.now();
  const o = await senses(ctx, 'appleModel', 'open', { sessionId, instructions, tools: tools.map((t) => ({ ...t, fields: t.fields.map((f) => ({ ...f, ...(f.choices ? { choices: [...f.choices] } : {}) })) })), toolDeadlineMs: 3000, ...(opts.required ? { toolMode: 'required' } : {}) }, { deadlineMs: 15000 });
  if (!o.ok) throw Object.assign(new Error('open failed'), { code: o.code });
  const toolMode = typeof o.result?.toolMode === 'string' ? o.result.toolMode : null;
  const calls = [], answers = [];
  let answered = 0, reply = null;
  try {
    const began = performance.now();
    const r = await senses(ctx, 'appleModel', 'respond', { sessionId, prompt, stream: true, temperature: 0, maxTokens: TOOLS_MAX_TOKENS }, { deadlineMs: 20000, onChunk: (c) => {
      if (c?.type !== 'toolCall') return;
      let a = c.arguments; if (typeof a === 'string') { try { a = JSON.parse(a); } catch { a = {}; } }
      calls.push({ name: String(c.name ?? ''), arguments: a && typeof a === 'object' && !Array.isArray(a) ? a : {}, raw: c.arguments ?? null, atMs: Math.round(performance.now() - began), afterAnswer: answered > 0 });
      answers.push(senses(ctx, 'appleModel', 'toolResult', { sessionId, callId: String(c.callId ?? ''), result: 'Noted.' }, { deadlineMs: 5000 }).finally(() => { answered++; }));
    } });
    await Promise.allSettled(answers);
    if (typeof r?.result?.text === 'string') reply = r.result.text.slice(0, 200);
    if (!r.ok && !calls.length) throw Object.assign(new Error('respond failed'), { code: r.code });
  } finally { await senses(ctx, 'appleModel', 'close', { sessionId }, { deadlineMs: 5000 }).catch(() => null); }
  return { calls, ms: Math.round(performance.now() - t0), toolMode, reply };
};

/* ── D1: the local file of this run's questions and answers ── */
/** This run's file: `command-read.jsonl` in the run's own folder (the kit's logDir), else a folder of its own. */
export const traceFileOf = (ctx) => join(ctx.logDir ?? join(ctx.root, '.locai', 'probe', 'logs', 'command-read'), 'command-read.jsonl');
/** Append records to this run's file (made-up sentences, by id; nothing of Ty's). Says where it is once per step. */
export function keepTrace(ctx, records, said = { told: false }) {
  const file = traceFileOf(ctx);
  try {
    mkdirSync(join(file, '..'), { recursive: true, mode: 0o700 });
    if (!existsSync(file)) appendFileSync(file, `${JSON.stringify({ record: 'about', what: 'The on-device command read: every question asked and what came back, for every made-up sentence (by its id in scripts/probe/command-samples.json) and every candidate. Made-up sentences only.', commit: ctx.identity?.commit ?? null, at: new Date().toISOString() })}\n`, { mode: 0o600 });
    appendFileSync(file, records.map((x) => `${JSON.stringify(x)}\n`).join(''));
    if (!said.told) { said.told = true; say(ctx, `    every question and answer of this step is kept in ${relative(ctx.root, file) || file} (on this Mac; attach it for the builder).`); }
  } catch (e) { say(ctx, `    could not keep the answers in ${file}: ${e?.code ?? e?.message ?? e}`); }
  return file;
}
/** An event or a reminder carries his words (`said`), drafted from them; the file keeps sentence ids, never sentences, so
 *  `said` is left out of what it keeps. Pure. */
export const unsaid = (c) => (c && typeof c === 'object' && 'said' in c ? { ...c, said: '(his words, not kept)' } : c);
/** How many kinds or calls came back for a read (D4): the tools session's calls, every one; else the kinds named. Pure. */
export const cameOf = (read) => (Array.isArray(read?.trace?.calls) ? read.trace.calls.length : (read?.first && read.first !== 'none' ? 1 : 0) + (read?.then && read.then !== 'none' ? 1 : 0));
/** Rows shared between this run's steps (the collapse step reads the plain and gated steps' first questions). */
export const RUN_SHARE = { firstAnswers: new Map() };

/** The sentences in each list and per kind (D2's step carries them on the receipt). Pure. */
export const sampleSizes = (ds) => ({ commandCases: ds.commands.length + ds.stays.length + (ds.pairs ?? []).length, cmdCommands: ds.commands.length, cmdStays: ds.stays.length, cmdPairs: (ds.pairs ?? []).length,
  ...Object.fromEntries(SAMPLE_KINDS.map((k) => [`cmdKind${cap(k)}`, ds.commands.filter((c) => c.want?.kind === k).length])) });

/** One candidate's step: the 97 sentences, read with that candidate; its numbers; the last candidate step names the
 *  winner from the steps before it (ctx.results). */
export const runCandidate = (candidate) => async (ctx) => {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const notReady = await appleReady(ctx); if (notReady) return notReady;
  const m = ctx.app ?? await appCode(ctx.root);
  if (!(m.COMMAND_READ_CANDIDATES ?? []).includes(candidate)) return { status: 'not-run', code: 'NOT_A_CANDIDATE' };
  const ds = ctx.commandSamples ?? JSON.parse(readFileSync(join(ctx.root, 'scripts', 'probe', 'command-samples.json'), 'utf8'));
  const cases = [...ds.commands, ...ds.stays.map((c) => ({ ...c, want: null })), ...(ds.pairs ?? []).map((c) => ({ ...c, pair: true }))];
  const choices = { shortcuts: ds.shortcuts ?? [], browsers: ds.browsers ?? [] }, t0 = performance.now();
  // F8: the first question's instructions prewarmed in LocAI Senses (it then keeps one prewarmed session for them).
  const firstOf = { plain: () => m.firstQuestion(choices.shortcuts), fewer: () => m.fewerQuestion(choices.shortcuts), gated: () => m.actQuestion(choices.shortcuts) }[candidate];
  if (firstOf) await senses(ctx, 'appleModel', 'prewarm', { instructions: firstOf().instructions, forDecide: true }, { deadlineMs: 10000 }).catch(() => null);
  say(ctx, `Command read, ${candidate}: ${ds.commands.length} commands, ${(ds.pairs ?? []).length} sentences with two, and ${ds.stays.length} sentences that must not act (on this Mac only, no private-cloud call).`);
  const rows = [], told = { told: false }, firsts = new Map();
  for (const c of cases) {
    ctx.event?.(`command ${candidate} ${c.id}`);
    const prompt = m.decisionPrompt(c.text, null);
    const ask = (instructions, schema) => senses(ctx, 'appleModel', 'decide', { prompt, instructions, schema: copy(schema), temperature: 0 }, { deadlineMs: 15000 })
      .then((r) => (r?.ok ? { values: r.result?.values ?? {}, ms: Number(r.result?.ms ?? NaN), ...(typeof r.result?.prewarmed === 'boolean' ? { prewarmed: r.result.prewarmed } : {}) } : Promise.reject(Object.assign(new Error('decide failed'), { code: r?.code }))));
    let reply = null;
    const asker = (ctx.toolsAsk ?? toolsAsk)(ctx, prompt), askTools = async (...a) => { const r = await asker(...a); reply = r?.reply ?? null; return r; };
    const read = await m.readCommand(c.text, { candidate, ask, askTools, choices, now: () => performance.now() })
      .then((r) => ({ ok: true, ...r }), (e) => ({ ok: false, error: String(e?.code ?? e?.message ?? 'failed').slice(0, 80), readings: [], commands: [], first: 'none', then: 'none', firstMs: NaN, ms: NaN, trace: e?.readTrace ?? null }));
    const row = { id: c.id, want: c.want, gots: read.readings, first: read.first, then: read.then, runs: read.commands.length > 0, ok: read.ok, firstMs: read.firstMs, ms: read.ms, firstPrewarmed: read.firstPrewarmed ?? null, toolMode: read.toolMode ?? null, came: cameOf(read), ...(c.pair ? { pair: true } : {}) };
    // D4: the second call arrived before the first was answered (the required session's first batch).
    row.secondEarly = (read.trace?.calls ?? []).length >= 2 && read.trace.calls[1].afterAnswer === false;
    rows.push(row);
    const first = read.trace?.asked?.[0]; if (first && !c.pair) firsts.set(c.id, { values: first.values, ms: first.ms, prewarmed: first.prewarmed ?? null, failed: first.failed ?? null });
    keepTrace(ctx, [{ record: 'read', candidate, id: c.id, set: c.pair ? 'pair' : c.want ? 'command' : 'stay', ok: read.ok, ...(read.error ? { error: read.error } : {}), right: rowRight(row),
      first: read.first, then: read.then, asked: read.trace?.asked ?? [], calls: read.trace?.calls ?? null, ignored: read.trace?.ignored ?? [], reply, toolMode: read.toolMode ?? null,
      named: (read.trace?.named ?? []).map((n) => ({ ...n, command: unsaid(n.command) })), why: read.trace?.why ?? null, commands: read.commands.map(unsaid), tried: read.tried ?? null, firstMs: read.firstMs, ms: read.ms }], told);
  }
  // D2: the collapse step reads plain's and gated's first questions from this run instead of asking them again.
  const share = RUN_SHARE.firstAnswers.get(traceFileOf(ctx)) ?? new Map(); share.set(candidate, firsts); RUN_SHARE.firstAnswers.set(traceFileOf(ctx), share);
  const p = commandPrefix(candidate), counts = { commands: ds.commands.length, pairs: (ds.pairs ?? []).length };
  const metrics = commandMetrics(rows, p, m.KIND_COVERS, NAMES_OF[candidate]);
  // F7: the tools sessions that ran in Apple's required mode (gated; "not-compiled" or other means they did not). D4: the
  // pairs whose second call came in the first batch, before the first was answered.
  if (candidate === 'gated') Object.assign(metrics, { [`${p}Required`]: rows.filter((r) => r.toolMode === 'required').length, [`${p}PairSecondEarly`]: rows.filter((r) => r.pair && r.secondEarly).length });
  // The static counts ride on the collapse step (D2), so each candidate's step stays within the receipt's 64 numbers.
  const sizes = sampleSizes(ds);
  const perKind = SAMPLE_KINDS.map((k) => `${k} ${metrics[`${p}Right${cap(k)}`]}/${metrics[`${p}Kind${cap(k)}`]}/${sizes[`cmdKind${cap(k)}`]} (acted ${metrics[`${p}Acted${cap(k)}`]}, wrong ${metrics[`${p}Wrong${cap(k)}`]})`).join(', ');
  const startNames = NAMES_OF[candidate].filter((n) => metrics[`${p}Start${cap(n)}`] > 0).map((n) => `${n} ${metrics[`${p}Start${cap(n)}`]}`).join(', ');
  say(ctx, `  ${candidate}${candidate === m.LIVE_COMMAND_READ ? ' (live)' : ''}: commands right ${metrics[`${p}Right`]}/${sizes.cmdCommands}; per kind (right / kind right / of): ${perKind}; false starts ${metrics[`${p}FalseStarts`]}/${sizes.cmdStays}${startNames ? ` (named ${startNames})` : ''}; pairs right ${metrics[`${p}PairsRight`]}/${sizes.cmdPairs}; failed calls ${metrics[`${p}Failed`]}.`);
  say(ctx, `    acted ${metrics[`${p}Acted`]} times (on ${metrics[`${p}ActedCommands`]} of the ${sizes.cmdCommands} commands): ${metrics[`${p}ActedRight`]} right, ${metrics[`${p}ActedWrong`]} wrong; harm (false starts and wrong actions) ${metrics[`${p}Harm`]}.${candidate === 'gated' ? ` Tools sessions in Apple's required mode: ${metrics[`${p}Required`]}.` : ''}`);
  say(ctx, `    two-command sentences, by how many ${candidate === 'tools' || candidate === 'gated' ? 'calls' : 'kinds'} came back: none ${metrics[`${p}Pairs0`]}, one ${metrics[`${p}Pairs1`]}, two ${metrics[`${p}Pairs2`]}, more ${metrics[`${p}PairsMore`]}${candidate === 'gated' ? `; a second call before the first was answered (the first batch): ${metrics[`${p}PairSecondEarly`]}` : ''}.`);
  say(ctx, `    the first question alone: ${metrics[`${p}FirstMs`]} ms (median, on sentences that must not act; ${metrics[`${p}FirstPrewarmed`]} first questions ran prewarmed); a whole command: ${metrics[`${p}CommandMs`]} ms (median); this candidate took ${Math.round((performance.now() - t0) / 1000)} s.`);
  // The last candidate names the winner from what the candidate steps before it measured.
  const order = [...m.COMMAND_READ_CANDIDATES];
  if (candidate === order.at(-1)) {
    const all = { ...metrics }; for (const r of ctx.results ?? []) Object.assign(all, r.metrics ?? {});
    const measured = order.filter((a) => all[`${commandPrefix(a)}Right`] != null), w = commandWinner(all, measured, counts), live = m.LIVE_COMMAND_READ ?? null;
    say(ctx, w === null ? `  command read: none of ${measured.join(', ')} meets the proposed bar (no false start, at most 1 wrong action in 20 acted, under ${FIRST_MS_UNDER} ms on a turn that is not a command, acting on at least ${Math.ceil(counts.commands * ACTED_SHARE)} of the ${counts.commands} commands). It stays off.`
      : `  command read winner: ${w}${w === live ? ', the live one' : ' (it meets the proposed bar; Gate L wires it only on Ty\'s ruling)'}. Kinds with no wrong action in this run: ${cleanKinds(all, w).join(', ') || 'none'}.`);
  }
  if (rows.length && rows.every((r) => !r.ok)) return { status: 'fail', code: 'DECISIONS_FAILED', metrics };
  return { status: 'pass', code: 'MEASURED', metrics };
};

/* ── D2: the collapse, measured apart (step replay-commands-collapse, the last part) ──
   Plain's first question and the yes or no, first question only, on the 51 commands and the 34 sentences that must not act,
   in arrangements never offered to the app: today's text with the prewarm (from this run's plain step when it ran, else
   asked here); today's text with no prewarm (Senses asked `useWarm: false`); 0a94d4ad's text with the prewarm (kept here,
   word for word as it was: the first question that had 7 false starts on Ty's Mac); today's text with `none` described
   first; the lean text (the browser and look-up rule said once, in the instructions); and the yes or no, today's (from the
   gated step when it ran) and lean. Per arrangement: false starts of 34, kind right of 51 (the yes or no: yes on commands),
   failed, the median time on the sentences that must not act, and how many ran prewarmed. */
/** 0a94d4ad's first question, word for word (router/commandRead.ts at that commit; shortcuts were "one of his own"). */
export function firstQuestionAt0a94d4ad(him, tia, shortcuts) {
  const kinds = ['none', 'open_app', 'media', 'timer', 'shortcut', 'browser', 'calendar_event', 'reminder'].filter((k) => k !== 'shortcut' || shortcuts);
  const kindWords = `open_app: open an app. media: play, pause, skip or go back in Music, TV or Spotify, or play a song, an album, an artist or a playlist he names. timer: set or cancel a timer, or say how long is left on one.${shortcuts ? ' shortcut: do what one of his own shortcuts does.' : ''} browser: open a web page, or search the web, in his browser. calendar_event: add an event to his calendar. reminder: add a reminder.`;
  const notACommand = 'a question about any of these, something he mentions in passing, or a request for anything else';
  return { instructions: `Read ${him}'s message to ${tia}. Say whether he is telling her to do something on his Mac right now, and what, and whether he tells her to do a second thing after it. Use none for anything else.`,
    schema: { name: 'TaiMacCommandKind', fields: [
      { name: 'first', kind: 'enum', choices: kinds, description: `What ${him} tells ${tia} to do on his Mac now. ${kindWords} none: ${notACommand}.` },
      { name: 'then', kind: 'enum', choices: kinds, description: `none, unless the same message also tells ${tia} to do a second one of these after the first, in his order: then that one.` }] } };
}
/** The arrangements, in the order the receipt lists them. `from`: the candidate step whose first question it is. */
export const COLLAPSE_ARMS = Object.freeze([
  { arm: 'today', from: 'plain', warm: true }, { arm: 'cold', warm: false }, { arm: 'then', warm: true, old: true },
  { arm: 'noneFirst', warm: true }, { arm: 'lean', warm: true }, { arm: 'actToday', from: 'gated', warm: true, act: true }, { arm: 'actLean', warm: true, act: true },
]);
/** One arrangement's numbers from its rows ({ id, want, ok, values, ms, prewarmed }). Pure. */
export function armMetrics(arm, rows, covers) {
  const p = `cmdArm${cap(arm.arm)}`, acts = rows.filter((r) => r.want), stays = rows.filter((r) => !r.want);
  const named = (r) => (arm.act ? r.values?.act === true : !!r.values && r.values.first !== 'none' && typeof r.values.first === 'string');
  const kindOk = (r) => (arm.act ? r.values?.act === true : !!r.values && (r.values.then ?? 'none') === 'none' && (covers[r.values.first] ?? []).includes(r.want.kind));
  const first = median(stays.filter((r) => r.ok && Number.isFinite(r.ms)).map((r) => r.ms));
  return { [`${p}FalseStarts`]: stays.filter((r) => r.ok && named(r)).length, [`${p}KindRight`]: acts.filter((r) => r.ok && kindOk(r)).length,
    [`${p}Failed`]: rows.filter((r) => !r.ok).length, [`${p}FirstMs`]: Number.isFinite(first) ? Math.round(first) : -1, [`${p}Prewarmed`]: rows.filter((r) => r.ok && r.prewarmed === true).length };
}
export const runCollapse = async (ctx) => {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const notReady = await appleReady(ctx); if (notReady) return notReady;
  const m = ctx.app ?? await appCode(ctx.root);
  const ds = ctx.commandSamples ?? JSON.parse(readFileSync(join(ctx.root, 'scripts', 'probe', 'command-samples.json'), 'utf8'));
  const sc = ds.shortcuts ?? [], cases = [...ds.commands, ...ds.stays.map((c) => ({ ...c, want: null }))], t0 = performance.now();
  const him = m.PERSONA_RECORD.boss.name, tia = m.PERSONA_RECORD.spokenName;
  const question = { today: () => m.firstQuestion(sc), cold: () => m.firstQuestion(sc), then: () => firstQuestionAt0a94d4ad(him, tia, sc.length > 0), noneFirst: () => m.firstQuestionNoneFirst(sc), lean: () => m.firstQuestionLean(sc), actToday: () => m.actQuestion(sc), actLean: () => m.actQuestionLean(sc) };
  // 0a94d4ad had no `play` kind: its media covered a named play.
  const coversOf = (arm) => (arm.old ? { ...m.KIND_COVERS, media: ['media', 'play'] } : m.KIND_COVERS);
  const shared = RUN_SHARE.firstAnswers.get(traceFileOf(ctx)) ?? new Map();
  const reused = Object.fromEntries(COLLAPSE_ARMS.filter((a) => a.from).map((a) => [a.arm, shared.get(a.from)?.size === ds.commands.length + ds.stays.length ? shared.get(a.from) : null]));
  const asked = COLLAPSE_ARMS.filter((a) => !reused[a.arm]);
  for (const ins of new Set(asked.filter((a) => a.warm).map((a) => question[a.arm]().instructions))) await senses(ctx, 'appleModel', 'prewarm', { instructions: ins, forDecide: true }, { deadlineMs: 10000 }).catch(() => null);
  say(ctx, `Command read, the collapse measured apart: plain's first question and the yes or no in ${COLLAPSE_ARMS.length} arrangements, first question only, on ${ds.commands.length} commands and ${ds.stays.length} sentences that must not act${Object.values(reused).some(Boolean) ? ` (${COLLAPSE_ARMS.filter((a) => reused[a.arm]).map((a) => a.arm).join(' and ')} from this run's ${COLLAPSE_ARMS.filter((a) => reused[a.arm]).map((a) => a.from).join(' and ')} step)` : ''}.`);
  const rows = Object.fromEntries(COLLAPSE_ARMS.map((a) => [a.arm, []])), told = { told: false };
  for (const c of cases) {
    ctx.event?.(`command collapse ${c.id}`);
    const prompt = m.decisionPrompt(c.text, null), records = [];
    for (const a of COLLAPSE_ARMS) {
      let row;
      if (reused[a.arm]) { const f = reused[a.arm].get(c.id); row = { id: c.id, want: c.want, ok: !!f && !f.failed, values: f?.values ?? null, ms: f?.ms ?? NaN, prewarmed: f?.prewarmed ?? null, reused: true }; }
      else {
        const q = question[a.arm](), t = performance.now();
        const r = await senses(ctx, 'appleModel', 'decide', { prompt, instructions: q.instructions, schema: copy(q.schema), temperature: 0, ...(a.warm ? {} : { useWarm: false }) }, { deadlineMs: 15000 }).catch(() => null);
        row = r?.ok ? { id: c.id, want: c.want, ok: true, values: r.result?.values ?? {}, ms: Number.isFinite(Number(r.result?.ms)) ? Number(r.result.ms) : Math.round(performance.now() - t), prewarmed: typeof r.result?.prewarmed === 'boolean' ? r.result.prewarmed : null }
          : { id: c.id, want: c.want, ok: false, values: null, ms: NaN, prewarmed: null, failed: String(r?.code ?? 'failed') };
      }
      rows[a.arm].push(row);
      records.push({ record: 'collapse', arm: a.arm, id: c.id, set: c.want ? 'command' : 'stay', ok: row.ok, values: row.values, ms: Number.isFinite(row.ms) ? row.ms : null, prewarmed: row.prewarmed, ...(row.reused ? { from: a.from } : {}), ...(row.failed ? { failed: row.failed } : {}) });
    }
    keepTrace(ctx, records, told);
  }
  const metrics = {};
  for (const a of COLLAPSE_ARMS) Object.assign(metrics, armMetrics(a, rows[a.arm], coversOf(a)));
  Object.assign(metrics, sampleSizes(ds));
  for (const a of COLLAPSE_ARMS) {
    const p = `cmdArm${cap(a.arm)}`;
    say(ctx, `  ${a.arm}${reused[a.arm] ? ` (from the ${a.from} step)` : a.warm ? '' : ' (no prewarm)'}: false starts ${metrics[`${p}FalseStarts`]}/${ds.stays.length}; ${a.act ? 'yes on commands' : 'kind right'} ${metrics[`${p}KindRight`]}/${ds.commands.length}; failed ${metrics[`${p}Failed`]}; ${metrics[`${p}FirstMs`]} ms (median, sentences that must not act); prewarmed ${metrics[`${p}Prewarmed`]}.`);
  }
  say(ctx, `  the collapse step took ${Math.round((performance.now() - t0) / 1000)} s.`);
  const all = COLLAPSE_ARMS.flatMap((a) => rows[a.arm]);
  if (all.length && all.every((r) => !r.ok)) return { status: 'fail', code: 'DECISIONS_FAILED', metrics };
  return { status: 'pass', code: 'MEASURED', metrics };
};
