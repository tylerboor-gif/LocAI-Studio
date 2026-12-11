// v6.8.8.8 session 3 (Gate R, R3): stage replay-1, the on-device command read as two small questions, under its two
// candidates of the first question, before either is live. On this Mac only (Apple's on-device model through LocAI
// Senses): no private-cloud call, no spend, made-up sentences (scripts/probe/command-samples.json: single commands of every
// kind, sentences that must not act, two-command sentences; its shortcut and browser names are made up). Each sentence is
// read by the app's own read (src/utils/tai/router/commandRead.ts readCommand: the first question, then each named kind's
// own), so the probe asks the app's text and never its own.
// Per candidate (`plain`: its instruction; `examples`: with two worked examples): commands right in all and per kind, false
// starts (a must-not sentence read as a command), pairs right (both, in his order), failed calls, the median time of the
// first question alone on the sentences that must not act (what a turn that is not a command pays), the median time of a
// whole command, and how many of the sample commands the read would have saved a deep call on (read right, and LocAI has a
// command for what it read). The winner (at least 90% right with no false start, then the most right, then the least time
// added) is printed with its one-line change. Numbers only; the sentences are the dataset's.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundleApp, senses, appleReady, median } from './pickup-lib.mjs';

export const appCode = (root) => bundleApp(root, [
  "export { COMMAND_READ_CANDIDATES, LIVE_COMMAND_READ, COMMAND_READ_KINDS, readCommand, UNIT_SECONDS } from './src/utils/tai/router/commandRead';",
  "export { decisionPrompt } from './src/utils/tai/router/intents';",
].join('\n'), 'replay-commands');

/** A candidate qualifies with at least this share of the commands right and no false start. */
export const COMMAND_RIGHT_SHARE = 0.9;
/** The kinds a sample command can be, in the order the receipt lists them. */
export const SAMPLE_KINDS = Object.freeze(['open_app', 'media', 'timer', 'shortcut', 'browser', 'calendar_event', 'reminder']);
const say = (ctx, t) => { try { (ctx.out ?? process.stdout).write(`${t}\n`); } catch { /* no terminal */ } };
const copy = (schema) => ({ name: schema.name, fields: schema.fields.map((f) => ({ ...f, ...(f.choices ? { choices: [...f.choices] } : {}) })) });
const norm = (s) => String(s ?? '').toLowerCase().replace(/\.app$/, '').replace(/[^a-z0-9]+/g, ' ').trim();
const site = (s) => norm(String(s ?? '').toLowerCase().replace(/^\s*https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, ''));
const SECONDS = Object.freeze({ seconds: 1, minutes: 60, hours: 3600 });
const cap = (k) => k.split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join('');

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
export const commandPrefix = (a) => `cmd${cap(a)}`;
/** One candidate's numbers from its rows ({ id, want, gots, first, then, runs, ok, firstMs, ms, pair? }). Pure. */
export function commandMetrics(rows, prefix) {
  const acts = rows.filter((r) => !r.pair && r.want), stays = rows.filter((r) => !r.pair && !r.want), pairs = rows.filter((r) => r.pair);
  const first = median(stays.filter((r) => r.ok && Number.isFinite(r.firstMs)).map((r) => Math.max(0, r.firstMs)));
  const whole = median(acts.filter((r) => r.ok && Number.isFinite(r.ms)).map((r) => Math.max(0, r.ms)));
  const m = { [`${prefix}Right`]: acts.filter(rowRight).length, [`${prefix}FalseStarts`]: stays.filter((r) => r.ok && r.first !== 'none').length,
    [`${prefix}PairsRight`]: pairs.filter(rowRight).length, [`${prefix}Failed`]: rows.filter((r) => !r.ok).length,
    [`${prefix}FirstMs`]: Number.isFinite(first) ? Math.round(first) : -1, [`${prefix}CommandMs`]: Number.isFinite(whole) ? Math.round(whole) : -1,
    // R4: a command the read named right, and LocAI has a command for, is run by LocAI: no deep brain is asked for it.
    [`${prefix}SavedDeepCalls`]: [...acts, ...pairs].filter((r) => rowRight(r) && r.runs).length };
  for (const k of SAMPLE_KINDS) m[`${prefix}Right${cap(k)}`] = acts.filter((r) => r.want.kind === k && rowRight(r)).length;
  return m;
}
/** The winner: qualifies (COMMAND_RIGHT_SHARE right, no false start), then the most right, then the least time added to a
 *  turn that is not a command. Pure. */
export function commandWinner(metrics, candidates) {
  const p = commandPrefix, ok = candidates.filter((a) => metrics[`${p(a)}Right`] >= Math.ceil(metrics.cmdCommands * COMMAND_RIGHT_SHARE) && metrics[`${p(a)}FalseStarts`] === 0);
  const wait = (a) => (metrics[`${p(a)}FirstMs`] >= 0 ? metrics[`${p(a)}FirstMs`] : Infinity);
  return [...ok].sort((a, b) => metrics[`${p(b)}Right`] - metrics[`${p(a)}Right`] || wait(a) - wait(b))[0] ?? null;
}

export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const notReady = await appleReady(ctx); if (notReady) return notReady;
  const m = ctx.app ?? await appCode(ctx.root);
  const ds = ctx.commandSamples ?? JSON.parse(readFileSync(join(ctx.root, 'scripts', 'probe', 'command-samples.json'), 'utf8'));
  const cases = [...ds.commands, ...ds.stays.map((c) => ({ ...c, want: null })), ...(ds.pairs ?? []).map((c) => ({ ...c, pair: true }))];
  const choices = { shortcuts: ds.shortcuts ?? [], browsers: ds.browsers ?? [] }, candidates = [...(m.COMMAND_READ_CANDIDATES ?? [])];
  say(ctx, `Command read: ${ds.commands.length} commands, ${(ds.pairs ?? []).length} sentences with two, and ${ds.stays.length} sentences that must not act, under ${candidates.join(' and ')} (about ${cases.length * candidates.length * 2} on-device questions, no private-cloud call).`);
  const rows = Object.fromEntries(candidates.map((a) => [a, []]));
  for (const c of cases) {
    ctx.event?.(`command ${c.id}`);
    const prompt = m.decisionPrompt(c.text, null);
    const ask = (instructions, schema) => senses(ctx, 'appleModel', 'decide', { prompt, instructions, schema: copy(schema), temperature: 0 }, { deadlineMs: 15000 })
      .then((r) => (r?.ok ? { values: r.result?.values ?? {}, ms: Number(r.result?.ms ?? NaN) } : Promise.reject(Object.assign(new Error('decide failed'), { code: r?.code }))));
    for (const a of candidates) {
      const read = await m.readCommand(c.text, { candidate: a, ask, choices, now: () => performance.now() }).then((r) => ({ ok: true, ...r }), () => ({ ok: false, readings: [], commands: [], first: 'none', then: 'none', firstMs: NaN, ms: NaN }));
      rows[a].push({ id: c.id, want: c.want, gots: read.readings, first: read.first, then: read.then, runs: read.commands.length > 0, ok: read.ok, firstMs: read.firstMs, ms: read.ms, ...(c.pair ? { pair: true } : {}) });
    }
  }
  const metrics = { commandCases: cases.length, cmdCommands: ds.commands.length, cmdStays: ds.stays.length, cmdPairs: (ds.pairs ?? []).length };
  for (const k of SAMPLE_KINDS) metrics[`cmdKind${cap(k)}`] = ds.commands.filter((c) => c.want?.kind === k).length;
  for (const a of candidates) Object.assign(metrics, commandMetrics(rows[a], commandPrefix(a)));
  for (const a of candidates) {
    const p = commandPrefix(a), missed = rows[a].filter((r) => !r.pair && r.want && !rowRight(r)).map((r) => r.id), starts = rows[a].filter((r) => !r.pair && !r.want && r.ok && r.first !== 'none').map((r) => r.id);
    const pairMissed = rows[a].filter((r) => r.pair && !rowRight(r)).map((r) => r.id), perKind = SAMPLE_KINDS.map((k) => `${k} ${metrics[`${p}Right${cap(k)}`]}/${metrics[`cmdKind${cap(k)}`]}`).join(', ');
    say(ctx, `  ${a}${a === m.LIVE_COMMAND_READ ? ' (live)' : ''}: commands right ${metrics[`${p}Right`]}/${metrics.cmdCommands} (${perKind}), false starts ${metrics[`${p}FalseStarts`]}/${metrics.cmdStays}, pairs right ${metrics[`${p}PairsRight`]}/${metrics.cmdPairs}, failed calls ${metrics[`${p}Failed`]}; missed ${missed.join(' ') || 'none'}; acted on ${starts.join(' ') || 'none'}; pairs missed ${pairMissed.join(' ') || 'none'}`);
    say(ctx, `    the first question alone: ${metrics[`${p}FirstMs`]} ms (median, on sentences that must not act); a whole command: ${metrics[`${p}CommandMs`]} ms (median); deep calls it would have saved: ${metrics[`${p}SavedDeepCalls`]} of ${metrics.cmdCommands + metrics.cmdPairs} command sentences`);
  }
  const w = commandWinner(metrics, candidates), live = m.LIVE_COMMAND_READ ?? null;
  say(ctx, w === null ? `  command read: neither reads ${Math.round(COMMAND_RIGHT_SHARE * 100)}% of the commands right with no false start. It stays off; change nothing.`
    : w === live ? `  command read winner: ${w}, the live one. Change nothing.`
    : `  command read winner: ${w}. The one-line change: in src/utils/tai/router/commandRead.ts, LIVE_COMMAND_READ = '${w}'.`);
  const all = candidates.flatMap((a) => rows[a]);
  if (all.length && all.every((r) => !r.ok)) return { status: 'fail', code: 'DECISIONS_FAILED', metrics };
  return { status: 'pass', code: 'MEASURED', metrics };
}
