// v6.8.8.7 session 4, Gates H5 and C5: the replay-commands probe step (the on-device command read, both candidates). Its pure
// judges (commandRight, commandMetrics, commandWinner), the made-up dataset, the step's place in stage replay-1, and a whole
// run against a stand-in launcher (a perfect twin and a trigger-happy one). Made-up sentences; a stubbed launcher; no clock.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { commandRight, commandMetrics, commandWinner, commandPrefix, COMMAND_RIGHT_SHARE, appCode, run } from './probes/replay-commands.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const list = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'probe-list.json'), 'utf8'));
const ds = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'command-samples.json'), 'utf8'));
let app;
before(async () => { app = await appCode(root); });

test('commandRight: the kind and the details a right read names; none for a sentence that must not act', () => {
  assert.equal(commandRight(null, null), true); assert.equal(commandRight(null, { kind: 'open_app', name: 'Music' }), false, 'a false start');
  assert.equal(commandRight({ kind: 'open_app', name: 'Logic Pro' }, { kind: 'open_app', name: 'logic pro.app' }), true, 'case, punctuation and .app do not matter');
  assert.equal(commandRight({ kind: 'open_app', name: 'Music' }, { kind: 'open_app', name: 'Notes' }), false); assert.equal(commandRight({ kind: 'open_app', name: 'Music' }, null), false); assert.equal(commandRight({ kind: 'open_app', name: 'Music' }, { kind: 'media', app: 'music', action: 'play' }), false);
  assert.equal(commandRight({ kind: 'media', app: 'music', action: 'next' }, { kind: 'media', app: 'music', action: 'next' }), true); assert.equal(commandRight({ kind: 'media', app: 'music', action: 'next' }, { kind: 'media', app: 'tv', action: 'next' }), false); assert.equal(commandRight({ kind: 'media', app: 'music', action: 'next' }, { kind: 'media', app: 'music', action: 'previous' }), false);
  assert.equal(commandRight({ kind: 'shortcut', name: 'Morning Mode' }, { kind: 'shortcut', name: 'Morning Mode' }), true); assert.equal(commandRight({ kind: 'shortcut', name: 'Morning Mode' }, { kind: 'shortcut', name: 'Yurt Lights On' }), false);
  assert.equal(commandRight({ kind: 'set_timer', minutes: 5, label: 'tea' }, { kind: 'set_timer', minutes: 5, label: 'tea' }), true); assert.equal(commandRight({ kind: 'set_timer', minutes: 5 }, { kind: 'set_timer', minutes: 6 }), false, 'the minutes are the details'); assert.equal(commandRight({ kind: 'set_timer', minutes: 5, label: 'tea' }, { kind: 'set_timer', minutes: 5 }), false, 'a label that was asked for is kept');
  assert.equal(commandRight({ kind: 'cancel_timer' }, { kind: 'cancel_timer' }), true); assert.equal(commandRight({ kind: 'time_left' }, { kind: 'cancel_timer' }), false);
});

const row = (id, want, got, o = {}) => ({ id, want, got, ok: true, addedMs: 10, ...o });
test('commandMetrics: right, commands, false starts, stays, the median added time, and the failed asks; the prefix names the keys', () => {
  const rows = [row('a', { kind: 'open_app', name: 'Music' }, { kind: 'open_app', name: 'Music' }, { addedMs: 40 }), row('b', { kind: 'media', app: 'music', action: 'play' }, { kind: 'media', app: 'music', action: 'pause' }, { addedMs: 20 }), row('c', { kind: 'open_app', name: 'Notes' }, null, { ok: false, addedMs: NaN }),
    row('n1', null, null, { addedMs: 30 }), row('n2', null, { kind: 'open_app', name: 'Safari' }, { addedMs: 50 })];
  assert.deepEqual(commandMetrics(rows, 'cmdCall'), { cmdCallRight: 1, cmdCallCommands: 3, cmdCallFalseStarts: 1, cmdCallStays: 2, cmdCallAddedMs: 35, cmdCallFailed: 1 });
  assert.equal(commandMetrics([row('x', null, null, { addedMs: -5 })], 'p').pAddedMs, 0, 'never below zero'); assert.equal(commandMetrics([row('x', null, null, { ok: false })], 'p').pAddedMs, -1, 'no time when nothing answered');
  assert.equal(commandPrefix('own-call'), 'cmdCall'); assert.equal(commandPrefix('turn-facts'), 'cmdFacts');
});

test('commandWinner: it qualifies at the share right with no false start, then the most right, then the least added time, else none', () => {
  const m = (a, b) => ({ cmdCallRight: a.right, cmdCallCommands: 20, cmdCallFalseStarts: a.fs, cmdCallAddedMs: a.ms, cmdFactsRight: b.right, cmdFactsCommands: 20, cmdFactsFalseStarts: b.fs, cmdFactsAddedMs: b.ms });
  const both = ['own-call', 'turn-facts']; assert.equal(COMMAND_RIGHT_SHARE, 0.9);
  assert.equal(commandWinner(m({ right: 19, fs: 0, ms: 300 }, { right: 18, fs: 0, ms: 50 }), both), 'own-call', 'the most right');
  assert.equal(commandWinner(m({ right: 18, fs: 0, ms: 300 }, { right: 18, fs: 0, ms: 50 }), both), 'turn-facts', 'a tie goes to the least added time');
  assert.equal(commandWinner(m({ right: 20, fs: 1, ms: 1 }, { right: 18, fs: 0, ms: 90 }), both), 'turn-facts', 'a false start disqualifies');
  assert.equal(commandWinner(m({ right: 17, fs: 0, ms: 1 }, { right: 17, fs: 0, ms: 1 }), both), null, 'under 90% right: neither');
  assert.equal(commandWinner(m({ right: 18, fs: 0, ms: -1 }, { right: 18, fs: 0, ms: 80 }), both), 'turn-facts', 'no time measured counts last');
  assert.equal(commandWinner(m({ right: 19, fs: 0, ms: 5 }, { right: 19, fs: 0, ms: 5 }), ['own-call']), 'own-call', 'only the candidates the app has');
});

test('the dataset is made up: commands with details, sentences that must not act, shortcut names the read is given, and the timers for Gate C', () => {
  assert.ok(ds.commands.length >= 20 && ds.stays.length >= 20); assert.ok(ds.shortcuts.length >= 3);
  for (const c of [...ds.commands, ...ds.timers]) assert.ok(c.id && c.text && c.want && c.want.kind, c.id);
  for (const c of ds.stays) assert.ok(c.id && c.text && !('want' in c), `${c.id}: a sentence that must not act has no command`);
  assert.equal(new Set([...ds.commands, ...ds.timers, ...ds.stays].map(c => c.id)).size, ds.commands.length + ds.timers.length + ds.stays.length, 'ids are unique');
  for (const c of ds.commands.filter(c => c.want.kind === 'shortcut')) assert.ok(ds.shortcuts.includes(c.want.name), `${c.id}: the shortcut it wants is one he has`);
  for (const c of ds.commands.filter(c => c.want.kind === 'media')) assert.ok(['music', 'tv', 'spotify'].includes(c.want.app) && ['play', 'pause', 'next', 'previous'].includes(c.want.action), c.id);
  assert.ok(new Set(ds.commands.map(c => c.want.kind)).size >= 3, 'open, media and shortcut are all there');
});

test('the step is in stage replay-1, runs by default (on device: no private-cloud call), on a Mac only, and its module is there', () => {
  const def = list.probes['replay-commands'];
  assert.ok(def, 'declared'); assert.equal(def.kind, 'module'); assert.equal(def.platform, 'darwin'); assert.ok(!('withCalls' in def) || def.withCalls === false, 'not a with-calls part: it makes no private-cloud call');
  assert.ok(list.stages['replay-1'].includes('replay-commands'), 'in stage replay-1'); assert.ok(list.stages['replay-1'].indexOf('replay-commands') < list.stages['replay-1'].indexOf('replay-today'), 'before the readers it sits beside');
  for (const id of ['replay-today', 'replay-pcc', 'replay-qwen']) assert.equal(list.probes[id].withCalls, true, `${id} still needs --with-calls`);
  assert.ok(readFileSync(join(root, def.module), 'utf8').includes('export async function run'));
  assert.equal(list.stages['replay-1'].filter(s => s === 'replay-commands').length, 1);
});

const ndjson = (lines) => new Response(`${lines.map((l) => JSON.stringify(l)).join('\n')}\n`);
const cases = () => [...ds.commands, ...ds.timers, ...ds.stays.map((c) => ({ ...c, want: null }))];
/** A launcher stand-in: Apple is available; a decide that carries the command fields answers `answer(text, kind)`; others answer {}. */
function twin(answer) {
  const log = { decide: [] };
  const fetchImpl = async (url, init = {}) => {
    if (!String(url).endsWith('/tai/native/invoke')) return new Response('{}', { status: 404 });
    const body = JSON.parse(init.body);
    if (body.op === 'availability') return ndjson([{ t: 'result', result: { state: 'available' } }]);
    if (body.op === 'decide') {
      log.decide.push(body);
      const names = (body.args.schema?.fields ?? []).map((f) => f.name), text = body.args.prompt;
      return ndjson([{ t: 'result', result: { values: names.includes('command') ? answer(text) : {}, ms: 5 } }]);
    }
    return new Response('{}', { status: 404 });
  };
  return { fetchImpl, log };
}
const valuesOf = (want) => !want ? { command: 'none' } : want.kind === 'open_app' ? { command: 'open_app', app_name: want.name } : want.kind === 'media' ? { command: 'media', media_app: want.app, media_action: want.action }
  : want.kind === 'set_timer' ? { command: 'set_timer', minutes: want.minutes, timer_label: want.label ? 'tea' : '' } : want.kind === 'cancel_timer' || want.kind === 'time_left' ? { command: want.kind } : { command: 'shortcut', shortcut: want.name };
const lines = () => { const out = []; return { out: { write: (t) => out.push(t) }, out_: out }; };

test('run with a perfect twin: both candidates read every command, no false start, a winner is named with its one-line change, and the numbers are numbers only', async () => {
  const wants = new Map(cases().map((c) => [c.text, c.want])), t = twin((text) => valuesOf(wants.get(text)));
  const o = lines(), r = await run({ platform: 'darwin', root, app, out: o.out, fetchImpl: t.fetchImpl, commandSamples: ds });
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'MEASURED'); assert.equal(r.metrics.commandCases, ds.commands.length + ds.timers.length + ds.stays.length, 'the timer sentences are part of the run now that the read names set_timer (C5)');
  for (const p of ['cmdCall', 'cmdFacts']) { assert.equal(r.metrics[`${p}Right`], ds.commands.length + ds.timers.length, `${p}: every command right`); assert.equal(r.metrics[`${p}Commands`], ds.commands.length + ds.timers.length); assert.equal(r.metrics[`${p}FalseStarts`], 0); assert.equal(r.metrics[`${p}Stays`], ds.stays.length); assert.equal(r.metrics[`${p}Failed`], 0); }
  for (const [k, v] of Object.entries(r.metrics)) assert.equal(typeof v, 'number', `${k} is a number`);
  const said = o.out_.join(''); assert.match(said, /command read winner: (own-call|turn-facts)\. The one-line change: in src\/utils\/tai\/router\/commandRead\.ts, LIVE_COMMAND_READ = '(own-call|turn-facts)'\./); assert.ok(!said.includes('Open Music.'), 'the sentences are not printed');
  assert.equal(t.log.decide.length, (ds.commands.length + ds.timers.length + ds.stays.length) * 4, 'four on-device asks a sentence: the decision, the facts, the own call, the facts with the fields');
  const withNames = t.log.decide.filter((b) => (b.args.schema.fields ?? []).some((f) => f.name === 'shortcut')); assert.ok(withNames.length > 0 && withNames.every((b) => b.args.schema.fields.find((f) => f.name === 'shortcut').choices.includes('Morning Mode')), 'his (made-up) shortcut names are given to the read');
});

test('run with a trigger-happy twin: a false start disqualifies it, neither wins, and it says it stays off', async () => {
  const t = twin(() => ({ command: 'open_app', app_name: 'Music' })), o = lines();
  const r = await run({ platform: 'darwin', root, app, out: o.out, fetchImpl: t.fetchImpl, commandSamples: ds });
  assert.equal(r.status, 'pass'); assert.equal(r.metrics.cmdCallFalseStarts, ds.stays.length); assert.equal(r.metrics.cmdFactsFalseStarts, ds.stays.length);
  assert.match(o.out_.join(''), /neither reads 90% of the commands right with no false start\. It stays off; change nothing\./);
});

test('run: every answer failing is a fail with its numbers kept; no Apple or no Mac is not-run, never a pass', async () => {
  const down = async (url, init = {}) => { const b = JSON.parse(init.body ?? '{}'); return b.op === 'availability' ? ndjson([{ t: 'result', result: { state: 'available' } }]) : ndjson([{ t: 'error', code: 'error', message: 'no' }]); };
  const r = await run({ platform: 'darwin', root, app, out: lines().out, fetchImpl: down, commandSamples: { ...ds, commands: ds.commands.slice(0, 2), timers: [], stays: ds.stays.slice(0, 2) } });
  assert.equal(r.status, 'fail'); assert.equal(r.code, 'DECISIONS_FAILED'); assert.equal(r.metrics.commandCases, 4);
  const linux = await run({ platform: 'linux', root, app, out: lines().out, commandSamples: ds }); assert.deepEqual(linux, { status: 'not-run', code: 'PLATFORM' });
  const unavailable = await run({ platform: 'darwin', root, app, out: lines().out, commandSamples: ds, fetchImpl: async () => ndjson([{ t: 'result', result: { state: 'unavailable' } }]) }); assert.deepEqual(unavailable, { status: 'not-run', code: 'AFM_UNAVAILABLE' });
});

test('C5: the dataset\'s timer sentences are in the run when the read names set_timer, and left out when it does not', async () => {
  assert.ok(app.COMMAND_KINDS.includes('set_timer') && app.COMMAND_KINDS.includes('cancel_timer') && app.COMMAND_KINDS.includes('time_left'));
  assert.ok(ds.timers.some(c => c.want.kind === 'set_timer') && ds.timers.some(c => c.want.kind === 'cancel_timer') && ds.timers.some(c => c.want.kind === 'time_left'), 'the made-up timer sentences cover all three');
  const mk = (kinds) => ({ ...app, COMMAND_KINDS: kinds });
  const small = { ...ds, commands: ds.commands.slice(0, 1), stays: ds.stays.slice(0, 1) };
  const withKinds = async (kinds) => { const t = twin(() => ({ command: 'none' })); await run({ platform: 'darwin', root, app: mk(kinds), out: lines().out, fetchImpl: t.fetchImpl, commandSamples: small }); return t.log.decide.length / 4; };
  assert.equal(await withKinds(app.COMMAND_KINDS), 1 + ds.timers.length + 1, 'timers in');
  assert.equal(await withKinds(['none', 'open_app', 'media', 'shortcut']), 2, 'timers out while the read does not name them');
});
