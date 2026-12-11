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
// The static counts (the sentences per kind) ride on the main step only, so each part stays within 64 numbers.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundleApp, senses, appleReady, median } from './pickup-lib.mjs';

export const appCode = (root) => bundleApp(root, [
  "export { COMMAND_READ_CANDIDATES, LIVE_COMMAND_READ, COMMAND_READ_KINDS, KIND_COVERS, FEWER_KINDS, commandTools, readCommand, firstQuestion, fewerQuestion, actQuestion } from './src/utils/tai/router/commandRead';",
  "export { decisionPrompt } from './src/utils/tai/router/intents';",
].join('\n'), 'replay-commands');

/** The proposed bar (session 5, Ty's to change at the pause): no false start; no more than 1 wrong action in 20 acted;
 *  under 500 ms added to a turn that is not a command; it acts on at least half of the single commands. A kind goes live
 *  only if it had no wrong action in the run. */
export const WRONG_PER_ACTED = 1 / 20, FIRST_MS_UNDER = 500, ACTED_SHARE = 0.5;
/** The kinds a sample command can be, in the order the receipt lists them. */
export const SAMPLE_KINDS = Object.freeze(['open_app', 'media', 'timer', 'shortcut', 'browser', 'calendar_event', 'reminder']);
/** The names each candidate can answer with (its false starts are counted by these). */
const FIVE_TOOLS = Object.freeze(['open', 'media', 'timer', 'shortcut', 'add']);
export const NAMES_OF = Object.freeze({ plain: SAMPLE_KINDS, fewer: Object.freeze(['open', 'media', 'timer', 'shortcut', 'calendar_event', 'reminder']), tools: FIVE_TOOLS, gated: FIVE_TOOLS });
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
    case 'media': {
      if (got.app !== (want.app ?? 'music') || got.action !== want.action) return false;
      if (!want.what) return !got.what;
      return !!got.what && norm(got.what).includes(norm(want.what)) && (!want.whatIs || got.whatIs === want.whatIs);
    }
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
  return m;
}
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
 *  says it ran. */
export const toolsAsk = (ctx, prompt) => async (instructions, tools, _signal, opts = {}) => {
  const sessionId = `cmd-tools-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, t0 = performance.now();
  const o = await senses(ctx, 'appleModel', 'open', { sessionId, instructions, tools: tools.map((t) => ({ ...t, fields: t.fields.map((f) => ({ ...f, ...(f.choices ? { choices: [...f.choices] } : {}) })) })), toolDeadlineMs: 3000, ...(opts.required ? { toolMode: 'required' } : {}) }, { deadlineMs: 15000 });
  if (!o.ok) throw Object.assign(new Error('open failed'), { code: o.code });
  const toolMode = typeof o.result?.toolMode === 'string' ? o.result.toolMode : null;
  const calls = [], answers = [];
  try {
    const r = await senses(ctx, 'appleModel', 'respond', { sessionId, prompt, stream: true, temperature: 0, maxTokens: TOOLS_MAX_TOKENS }, { deadlineMs: 20000, onChunk: (c) => {
      if (c?.type !== 'toolCall') return;
      let a = c.arguments; if (typeof a === 'string') { try { a = JSON.parse(a); } catch { a = {}; } }
      calls.push({ name: String(c.name ?? ''), arguments: a && typeof a === 'object' && !Array.isArray(a) ? a : {} });
      answers.push(senses(ctx, 'appleModel', 'toolResult', { sessionId, callId: String(c.callId ?? ''), result: 'Noted.' }, { deadlineMs: 5000 }));
    } });
    await Promise.allSettled(answers);
    if (!r.ok && !calls.length) throw Object.assign(new Error('respond failed'), { code: r.code });
  } finally { await senses(ctx, 'appleModel', 'close', { sessionId }, { deadlineMs: 5000 }).catch(() => null); }
  return { calls, ms: Math.round(performance.now() - t0), toolMode };
};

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
  const rows = [];
  for (const c of cases) {
    ctx.event?.(`command ${candidate} ${c.id}`);
    const prompt = m.decisionPrompt(c.text, null);
    const ask = (instructions, schema) => senses(ctx, 'appleModel', 'decide', { prompt, instructions, schema: copy(schema), temperature: 0 }, { deadlineMs: 15000 })
      .then((r) => (r?.ok ? { values: r.result?.values ?? {}, ms: Number(r.result?.ms ?? NaN), ...(typeof r.result?.prewarmed === 'boolean' ? { prewarmed: r.result.prewarmed } : {}) } : Promise.reject(Object.assign(new Error('decide failed'), { code: r?.code }))));
    const read = await m.readCommand(c.text, { candidate, ask, askTools: (ctx.toolsAsk ?? toolsAsk)(ctx, prompt), choices, now: () => performance.now() })
      .then((r) => ({ ok: true, ...r }), () => ({ ok: false, readings: [], commands: [], first: 'none', then: 'none', firstMs: NaN, ms: NaN }));
    rows.push({ id: c.id, want: c.want, gots: read.readings, first: read.first, then: read.then, runs: read.commands.length > 0, ok: read.ok, firstMs: read.firstMs, ms: read.ms, firstPrewarmed: read.firstPrewarmed ?? null, toolMode: read.toolMode ?? null, ...(c.pair ? { pair: true } : {}) });
  }
  const p = commandPrefix(candidate), counts = { commands: ds.commands.length, pairs: (ds.pairs ?? []).length };
  const metrics = commandMetrics(rows, p, m.KIND_COVERS, NAMES_OF[candidate]);
  // F7: the tools sessions that ran in Apple's required mode (gated; "not-compiled" or other means they did not).
  if (candidate === 'gated') metrics[`${p}Required`] = rows.filter((r) => r.toolMode === 'required').length;
  // F9: the static counts ride on the main step only (each part stays within the receipt's 64 numbers).
  const sizes = { commandCases: cases.length, cmdCommands: ds.commands.length, cmdStays: ds.stays.length, cmdPairs: counts.pairs, ...Object.fromEntries(SAMPLE_KINDS.map((k) => [`cmdKind${cap(k)}`, ds.commands.filter((c) => c.want?.kind === k).length])) };
  if (candidate === m.COMMAND_READ_CANDIDATES[0]) Object.assign(metrics, sizes);
  const perKind = SAMPLE_KINDS.map((k) => `${k} ${metrics[`${p}Right${cap(k)}`]}/${metrics[`${p}Kind${cap(k)}`]}/${sizes[`cmdKind${cap(k)}`]} (acted ${metrics[`${p}Acted${cap(k)}`]}, wrong ${metrics[`${p}Wrong${cap(k)}`]})`).join(', ');
  const startNames = NAMES_OF[candidate].filter((n) => metrics[`${p}Start${cap(n)}`] > 0).map((n) => `${n} ${metrics[`${p}Start${cap(n)}`]}`).join(', ');
  say(ctx, `  ${candidate}${candidate === m.LIVE_COMMAND_READ ? ' (live)' : ''}: commands right ${metrics[`${p}Right`]}/${sizes.cmdCommands}; per kind (right / kind right / of): ${perKind}; false starts ${metrics[`${p}FalseStarts`]}/${sizes.cmdStays}${startNames ? ` (named ${startNames})` : ''}; pairs right ${metrics[`${p}PairsRight`]}/${sizes.cmdPairs}; failed calls ${metrics[`${p}Failed`]}.`);
  say(ctx, `    acted ${metrics[`${p}Acted`]} times (on ${metrics[`${p}ActedCommands`]} of the ${sizes.cmdCommands} commands): ${metrics[`${p}ActedRight`]} right, ${metrics[`${p}ActedWrong`]} wrong; harm (false starts and wrong actions) ${metrics[`${p}Harm`]}.${candidate === 'gated' ? ` Tools sessions in Apple's required mode: ${metrics[`${p}Required`]}.` : ''}`);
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
