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
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundleApp, senses, appleReady, median } from './pickup-lib.mjs';

export const appCode = (root) => bundleApp(root, [
  "export { COMMAND_READ_CANDIDATES, LIVE_COMMAND_READ, COMMAND_READ_KINDS, KIND_COVERS, FEWER_KINDS, commandTools, readCommand } from './src/utils/tai/router/commandRead';",
  "export { decisionPrompt } from './src/utils/tai/router/intents';",
].join('\n'), 'replay-commands');

/** The proposed bar (Ty's to change, session 4 Gate L): at least 9 in 10 single commands right, no false start, at least
 *  9 of 12 pairs, no more than 700 ms added to a turn that is not a command. */
export const COMMAND_RIGHT_SHARE = 0.9, PAIRS_RIGHT_SHARE = 0.75, FIRST_MS_MAX = 700;
/** The kinds a sample command can be, in the order the receipt lists them. */
export const SAMPLE_KINDS = Object.freeze(['open_app', 'media', 'timer', 'shortcut', 'browser', 'calendar_event', 'reminder']);
/** The names each candidate can answer with (its false starts are counted by these). */
export const NAMES_OF = Object.freeze({ plain: SAMPLE_KINDS, three: SAMPLE_KINDS, fewer: Object.freeze(['open', 'media', 'timer', 'shortcut', 'calendar_event', 'reminder']),
  tools: Object.freeze(['open_app', 'media', 'timer', 'shortcut', 'browser', 'add_event', 'add_reminder']) });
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
      return want.action === 'open' ? site(got.target) === site(want.target) : norm(got.target).includes(norm(want.target));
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
  for (const k of SAMPLE_KINDS) {
    const of = acts.filter((r) => r.want.kind === k);
    m[`${prefix}Kind${cap(k)}`] = of.filter((r) => kindRight(r, covers)).length;   // R1: the kind right
    m[`${prefix}Right${cap(k)}`] = of.filter(rowRight).length;                      // and the details right too
  }
  for (const n of names) m[`${prefix}Start${cap(n)}`] = starts.filter((r) => r.first === n || r.then === n).length;   // R1: what a false start named
  return m;
}
/** The candidates that meet the bar: then the most right, then the least time added to a turn that is not a command. Pure. */
export function commandWinner(metrics, candidates, counts) {
  const p = commandPrefix, meets = (a) => metrics[`${p(a)}Right`] != null && metrics[`${p(a)}Right`] >= Math.ceil(counts.commands * COMMAND_RIGHT_SHARE) && metrics[`${p(a)}FalseStarts`] === 0
    && metrics[`${p(a)}PairsRight`] >= Math.ceil(counts.pairs * PAIRS_RIGHT_SHARE) && metrics[`${p(a)}FirstMs`] >= 0 && metrics[`${p(a)}FirstMs`] <= FIRST_MS_MAX;
  return [...candidates.filter(meets)].sort((a, b) => metrics[`${p(b)}Right`] - metrics[`${p(a)}Right`] || metrics[`${p(a)}FirstMs`] - metrics[`${p(b)}FirstMs`])[0] ?? null;
}

/** R2 `tools`: one session of Apple's on-device model with the command tools, asked his message; each call it makes is
 *  answered "Noted." (nothing runs), and the session is closed. Returns the calls in order. */
export const toolsAsk = (ctx, prompt) => async (instructions, tools) => {
  const sessionId = `cmd-tools-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, t0 = performance.now();
  const o = await senses(ctx, 'appleModel', 'open', { sessionId, instructions, tools: tools.map((t) => ({ ...t, fields: t.fields.map((f) => ({ ...f, ...(f.choices ? { choices: [...f.choices] } : {}) })) })), toolDeadlineMs: 3000 }, { deadlineMs: 15000 });
  if (!o.ok) throw Object.assign(new Error('open failed'), { code: o.code });
  const calls = [], answers = [];
  try {
    const r = await senses(ctx, 'appleModel', 'respond', { sessionId, prompt, stream: true, temperature: 0, maxTokens: 16 }, { deadlineMs: 20000, onChunk: (c) => {
      if (c?.type !== 'toolCall') return;
      let a = c.arguments; if (typeof a === 'string') { try { a = JSON.parse(a); } catch { a = {}; } }
      calls.push({ name: String(c.name ?? ''), arguments: a && typeof a === 'object' && !Array.isArray(a) ? a : {} });
      answers.push(senses(ctx, 'appleModel', 'toolResult', { sessionId, callId: String(c.callId ?? ''), result: 'Noted.' }, { deadlineMs: 5000 }));
    } });
    await Promise.allSettled(answers);
    if (!r.ok && !calls.length) throw Object.assign(new Error('respond failed'), { code: r.code });
  } finally { await senses(ctx, 'appleModel', 'close', { sessionId }, { deadlineMs: 5000 }).catch(() => null); }
  return { calls, ms: Math.round(performance.now() - t0) };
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
  say(ctx, `Command read, ${candidate}: ${ds.commands.length} commands, ${(ds.pairs ?? []).length} sentences with two, and ${ds.stays.length} sentences that must not act (on this Mac only, no private-cloud call).`);
  const rows = [];
  for (const c of cases) {
    ctx.event?.(`command ${candidate} ${c.id}`);
    const prompt = m.decisionPrompt(c.text, null);
    const ask = (instructions, schema) => senses(ctx, 'appleModel', 'decide', { prompt, instructions, schema: copy(schema), temperature: 0 }, { deadlineMs: 15000 })
      .then((r) => (r?.ok ? { values: r.result?.values ?? {}, ms: Number(r.result?.ms ?? NaN) } : Promise.reject(Object.assign(new Error('decide failed'), { code: r?.code }))));
    const read = await m.readCommand(c.text, { candidate, ask, askTools: (ctx.toolsAsk ?? toolsAsk)(ctx, prompt), choices, now: () => performance.now() })
      .then((r) => ({ ok: true, ...r }), () => ({ ok: false, readings: [], commands: [], first: 'none', then: 'none', firstMs: NaN, ms: NaN }));
    rows.push({ id: c.id, want: c.want, gots: read.readings, first: read.first, then: read.then, runs: read.commands.length > 0, ok: read.ok, firstMs: read.firstMs, ms: read.ms, ...(c.pair ? { pair: true } : {}) });
  }
  const p = commandPrefix(candidate), counts = { commands: ds.commands.length, pairs: (ds.pairs ?? []).length };
  const metrics = { commandCases: cases.length, cmdCommands: ds.commands.length, cmdStays: ds.stays.length, cmdPairs: counts.pairs, ...commandMetrics(rows, p, m.KIND_COVERS, NAMES_OF[candidate]) };
  for (const k of SAMPLE_KINDS) metrics[`cmdKind${cap(k)}`] = ds.commands.filter((c) => c.want?.kind === k).length;
  const perKind = SAMPLE_KINDS.map((k) => `${k} ${metrics[`${p}Right${cap(k)}`]}/${metrics[`${p}Kind${cap(k)}`]}/${metrics[`cmdKind${cap(k)}`]}`).join(', ');
  const startNames = NAMES_OF[candidate].filter((n) => metrics[`${p}Start${cap(n)}`] > 0).map((n) => `${n} ${metrics[`${p}Start${cap(n)}`]}`).join(', ');
  say(ctx, `  ${candidate}${candidate === m.LIVE_COMMAND_READ ? ' (live)' : ''}: commands right ${metrics[`${p}Right`]}/${metrics.cmdCommands}; per kind (right / kind right / of): ${perKind}; false starts ${metrics[`${p}FalseStarts`]}/${metrics.cmdStays}${startNames ? ` (named ${startNames})` : ''}; pairs right ${metrics[`${p}PairsRight`]}/${metrics.cmdPairs}; failed calls ${metrics[`${p}Failed`]}.`);
  say(ctx, `    the first question alone: ${metrics[`${p}FirstMs`]} ms (median, on sentences that must not act); a whole command: ${metrics[`${p}CommandMs`]} ms (median); this candidate took ${Math.round((performance.now() - t0) / 1000)} s.`);
  // The last candidate names the winner from what the candidate steps before it measured.
  const order = [...m.COMMAND_READ_CANDIDATES];
  if (candidate === order.at(-1)) {
    const all = { ...metrics }; for (const r of ctx.results ?? []) Object.assign(all, r.metrics ?? {});
    const measured = order.filter((a) => all[`${commandPrefix(a)}Right`] != null), w = commandWinner(all, measured, counts), live = m.LIVE_COMMAND_READ ?? null;
    say(ctx, w === null ? `  command read: none of ${measured.join(', ')} meets the bar (${Math.round(COMMAND_RIGHT_SHARE * 100)}% of the commands right, no false start, ${Math.ceil(counts.pairs * PAIRS_RIGHT_SHARE)} of ${counts.pairs} pairs, at most ${FIRST_MS_MAX} ms on a turn that is not a command). It stays off.`
      : w === live ? `  command read winner: ${w}, the live one.` : `  command read winner: ${w} (it meets the proposed bar; Gate L wires it only on Ty's ruling).`);
  }
  if (rows.length && rows.every((r) => !r.ok)) return { status: 'fail', code: 'DECISIONS_FAILED', metrics };
  return { status: 'pass', code: 'MEASURED', metrics };
};
