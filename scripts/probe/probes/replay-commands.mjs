// v6.8.8.7 session 4 (Gates H5, C5): stage replay-1, the on-device command read under its two candidates, before either is
// live. On this Mac only (Apple's on-device model through LocAI Senses): no private-cloud call, no spend, made-up sentences
// (scripts/probe/command-samples.json: commands that must act and sentences that must not; their shortcut names are made
// up). For each sentence, as a turn asks them: the routing decision and the turn facts (the time the read would sit beside),
// the read's own call (`own-call`), and the turn facts with the read's fields in them (`turn-facts`).
// Per candidate: commands read right (kind and details), false starts (a must-not sentence read as a command), and the time
// it adds to a turn's reading (own-call: how much longer than the decision and facts it takes, as it runs beside them;
// turn-facts: how much longer the facts call takes with the fields). The winner (the most right with no false start, then
// the least added time) is printed with its one-line change. Numbers only; the sentences are the dataset's.
// v6.8.8.7 session 5: F6, the two-command sentences (`pairs`): both commands right, in his order, reported separately
// (`…PairsRight` of `cmdPairs`); F7, the time the read adds when it goes first under "deep brain first" (one after the
// other): the median of the read's own time on the sentences that must not act (`…FirstMs`).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundleApp, senses, appleReady, median } from './pickup-lib.mjs';

export const appCode = (root) => bundleApp(root, [
  "export { COMMAND_READ_ARRANGEMENTS, LIVE_COMMAND_READ, COMMAND_KINDS, COMMAND_CALL_INSTRUCTIONS, commandFields, commandSchema, commandOf, commandsOf } from './src/utils/tai/router/commandRead';",
  "export { ROUTER_SCHEMA, ROUTER_INSTRUCTIONS, TURN_FACTS_INSTRUCTIONS, turnFactsSchema, decisionPrompt } from './src/utils/tai/router/intents';",
].join('\n'), 'replay-commands');

/** A candidate qualifies with at least this share of the commands right and no false start. */
export const COMMAND_RIGHT_SHARE = 0.9;
const say = (ctx, t) => { try { (ctx.out ?? process.stdout).write(`${t}\n`); } catch { /* no terminal */ } };
const copy = (fields) => fields.map((f) => ({ ...f, ...(f.choices ? { choices: [...f.choices] } : {}) }));
const decided = (r) => ({ ok: !!r?.ok, values: r?.ok ? r.result?.values ?? null : null, ms: Number(r?.result?.ms ?? r?.ms ?? NaN) });
const norm = (s) => String(s ?? '').toLowerCase().replace(/\.app$/, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** Is a read command what the sentence wants? Pure. */
export function commandRight(want, got) {
  if (!want) return got == null;
  if (!got || got.kind !== want.kind) return false;
  if (want.kind === 'open_app') return norm(got.name) === norm(want.name);
  if (want.kind === 'media') return got.app === want.app && got.action === want.action;
  if (want.kind === 'shortcut') return got.name === want.name;
  if (want.kind === 'set_timer') return Math.round(Number(got.minutes) * 60) === Math.round(Number(want.minutes) * 60) && (!want.label || !!String(got.label ?? '').trim());
  return true;   // cancel_timer, time_left: the kind is the whole command
}
/** F6: are the two read commands the pair the sentence wants, in its order? Pure. */
export const pairRight = (wants, gots) => Array.isArray(gots) && gots.length === 2 && commandRight(wants[0], gots[0]) && commandRight(wants[1], gots[1]);
/** One candidate's numbers from its rows ({ id, want, got, ok, addedMs, firstMs, pair?, gots? }). Pure. */
export function commandMetrics(rows, prefix) {
  const singles = rows.filter((r) => !r.pair), acts = singles.filter((r) => r.want), stays = singles.filter((r) => !r.want), pairs = rows.filter((r) => r.pair);
  const added = median(singles.filter((r) => r.ok && Number.isFinite(r.addedMs)).map((r) => Math.max(0, r.addedMs)));
  const first = median(stays.filter((r) => r.ok && Number.isFinite(r.firstMs)).map((r) => Math.max(0, r.firstMs)));
  return { [`${prefix}Right`]: acts.filter((r) => r.ok && commandRight(r.want, r.got)).length, [`${prefix}Commands`]: acts.length,
    [`${prefix}FalseStarts`]: stays.filter((r) => r.got != null).length, [`${prefix}Stays`]: stays.length,
    [`${prefix}AddedMs`]: Number.isFinite(added) ? Math.round(added) : -1, [`${prefix}Failed`]: rows.filter((r) => !r.ok).length,
    [`${prefix}PairsRight`]: pairs.filter((r) => r.ok && pairRight(r.want, r.gots)).length, [`${prefix}FirstMs`]: Number.isFinite(first) ? Math.round(first) : -1 };
}
export const commandPrefix = (a) => (a === 'own-call' ? 'cmdCall' : 'cmdFacts');
/** The winner: qualifies (COMMAND_RIGHT_SHARE right, no false start), then the most right, then the least added time. Pure. */
export function commandWinner(metrics, arrangements) {
  const p = commandPrefix, ok = arrangements.filter((a) => metrics[`${p(a)}Right`] >= Math.ceil(metrics[`${p(a)}Commands`] * COMMAND_RIGHT_SHARE) && metrics[`${p(a)}FalseStarts`] === 0);
  const wait = (a) => (metrics[`${p(a)}AddedMs`] >= 0 ? metrics[`${p(a)}AddedMs`] : Infinity);
  return [...ok].sort((a, b) => metrics[`${p(b)}Right`] - metrics[`${p(a)}Right`] || wait(a) - wait(b))[0] ?? null;
}

export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const notReady = await appleReady(ctx); if (notReady) return notReady;
  const m = ctx.app ?? await appCode(ctx.root);
  const ds = ctx.commandSamples ?? JSON.parse(readFileSync(join(ctx.root, 'scripts', 'probe', 'command-samples.json'), 'utf8'));
  const timers = (m.COMMAND_KINDS ?? []).includes('set_timer');   // C5: the timer's commands, once the read names them
  const cases = [...ds.commands, ...(timers ? ds.timers ?? [] : []), ...ds.stays.map((c) => ({ ...c, want: null })), ...(m.commandsOf ? (ds.pairs ?? []).map((c) => ({ ...c, pair: true })) : [])];
  const names = ds.shortcuts ?? [], arrangements = [...(m.COMMAND_READ_ARRANGEMENTS ?? [])];
  say(ctx, `Command read: ${cases.filter((c) => c.want && !c.pair).length} commands, ${cases.filter((c) => c.pair).length} sentences with two, and ${ds.stays.length} sentences that must not act, under ${arrangements.join(' and ')} (about ${cases.length * 4} on-device decisions, no private-cloud call).`);
  const router = { name: m.ROUTER_SCHEMA.name, fields: copy(m.ROUTER_SCHEMA.fields) }, plain = m.turnFactsSchema(false);
  const rows = { 'own-call': [], 'turn-facts': [] };
  for (const c of cases) {
    ctx.event?.(`command ${c.id}`);
    const prompt = m.decisionPrompt(c.text, null);
    const ask = (instructions, schema) => senses(ctx, 'appleModel', 'decide', { prompt, instructions, schema, temperature: 0 }, { deadlineMs: 15000 }).then(decided, () => ({ ok: false, values: null, ms: NaN }));
    // What a turn already asks: the decision and the plain facts, side by side.
    const t0 = performance.now();
    const [, f] = await Promise.all([ask(m.ROUTER_INSTRUCTIONS, router), ask(m.TURN_FACTS_INSTRUCTIONS, { name: plain.name, fields: copy(plain.fields) })]);
    const baseMs = performance.now() - t0;
    // own-call: its own call (it runs beside those two in a turn).
    const t1 = performance.now(), own = await ask(m.COMMAND_CALL_INSTRUCTIONS, { name: m.commandSchema(names).name, fields: copy(m.commandFields(names)) }), ownMs = performance.now() - t1;
    const read = (r) => (r.ok ? (c.pair ? { gots: m.commandsOf(r.values, names) } : { got: m.commandOf(r.values, names) }) : { got: null });
    rows['own-call'].push({ id: c.id, want: c.want, ok: own.ok, ...read(own), addedMs: ownMs - baseMs, firstMs: ownMs, ...(c.pair ? { pair: true } : {}) });
    // turn-facts: the facts call with the read's fields in it.
    const t2 = performance.now(), withFields = await ask(m.TURN_FACTS_INSTRUCTIONS, { name: plain.name, fields: [...copy(plain.fields), ...copy(m.commandFields(names))] }), factsMs = performance.now() - t2;
    rows['turn-facts'].push({ id: c.id, want: c.want, ok: withFields.ok, ...read(withFields), addedMs: Math.max(0, factsMs - Math.max(0, Number.isFinite(f.ms) ? f.ms : 0)), firstMs: factsMs, ...(c.pair ? { pair: true } : {}) });
  }
  const metrics = { commandCases: cases.length, cmdPairs: cases.filter((c) => c.pair).length };
  for (const a of arrangements) Object.assign(metrics, commandMetrics(rows[a], commandPrefix(a)));
  for (const a of arrangements) {
    const p = commandPrefix(a), missed = rows[a].filter((r) => !r.pair && r.want && !(r.ok && commandRight(r.want, r.got))).map((r) => r.id), starts = rows[a].filter((r) => !r.want && r.got).map((r) => r.id);
    const pairMissed = rows[a].filter((r) => r.pair && !(r.ok && pairRight(r.want, r.gots))).map((r) => r.id);
    say(ctx, `  ${a}${a === m.LIVE_COMMAND_READ ? ' (live)' : ''}: commands right ${metrics[`${p}Right`]}/${metrics[`${p}Commands`]}, false starts ${metrics[`${p}FalseStarts`]}/${metrics[`${p}Stays`]}, adds ${metrics[`${p}AddedMs`]} ms (median), missed ${missed.join(' ') || 'none'}, acted on ${starts.join(' ') || 'none'}`);
    say(ctx, `    two commands in one sentence: ${metrics[`${p}PairsRight`]}/${metrics.cmdPairs} right, both in order (missed ${pairMissed.join(' ') || 'none'}); read first under deep brain first, it adds ${metrics[`${p}FirstMs`]} ms (median) to a turn that is not a command`);
  }
  const w = commandWinner(metrics, arrangements), live = m.LIVE_COMMAND_READ ?? null;
  say(ctx, w === null ? `  command read: neither reads ${Math.round(COMMAND_RIGHT_SHARE * 100)}% of the commands right with no false start. It stays off; change nothing.`
    : w === live ? `  command read winner: ${w}, the live one. Change nothing.`
    : `  command read winner: ${w}. The one-line change: in src/utils/tai/router/commandRead.ts, LIVE_COMMAND_READ = '${w}'.`);
  const all = [...rows['own-call'], ...rows['turn-facts']];
  if (all.length && all.every((r) => !r.ok)) return { status: 'fail', code: 'DECISIONS_FAILED', metrics };
  return { status: 'pass', code: 'MEASURED', metrics };
}
