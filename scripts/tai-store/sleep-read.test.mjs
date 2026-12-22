// v6.8.8.8 session 8, Gate R: the on-device read scored on his own sentences. The pure helpers (sleepRead.mjs), a pass through a
// real createSleepService with a stub commandReader and made-up records, and the night report's read numbers. Made-up data, temp
// folders, a fixed injected clock, no model, no network. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { createMemoryStore } from './memory.mjs';
import { createSleepService } from './sleep.mjs';
import { PCC_NIGHT_MS } from './sleepDream.mjs';
import { READ_SCORE_PER_NIGHT, READ_WEEK_DAYS, IDEA_MIN_RIGHT, IDEA_MIN_NONE, READ_KINDS, readLabelOf, sameCommand, whyCode, scoreRead, readScoreWeek, readIdeas } from './sleepRead.mjs';
import { nightReport, nightMetrics, nightWords, readTotals } from './nightReport.mjs';

const DAY = 86_400_000, HOUR = 3_600_000;
const NOW = new Date(2031, 0, 6, 14).getTime();   // a fixed quiet-time afternoon
const tmp = (p) => mkdtempSync(join(tmpdir(), p));
const KIND_OF = { set_timer: 'timer', cancel_timer: 'timer', time_left: 'timer', open_app: 'open_app', play: 'play', media: 'media', shortcut: 'shortcut', browser: 'browser', add_event: 'calendar_event', add_reminder: 'reminder' };

/* ── R1: the labels ── */
const step = (cmd, outcome = 'done') => ({ outcome, cmd });
const deep = (mc, over = {}) => ({ turnId: 't1', sessionId: 's1', at: NOW - HOUR, mode: 'qwen-apple', answeredBy: 'qwen', route: { intent: 'mac', deepBrain: 'pcc', ...(mc === undefined ? {} : { macCommand: mc }) }, text: { prompt: 'made-up sentence', response: 'ok' }, ...over });
const TIMER = { kind: 'set_timer', ms: 300_000 };

test('R1 readLabelOf: a deep-brain done command with steps is labelled with its commands, in order', () => {
  const l = readLabelOf(deep({ by: 'deep-brain', outcome: 'done', steps: [step(TIMER), step({ kind: 'open_app', name: 'Notes' })] }));
  assert.deepEqual(l, { commands: [TIMER, { kind: 'open_app', name: 'Notes' }] });
  assert.deepEqual(readLabelOf(deep({ by: 'deep-brain', outcome: 'done', steps: [step(TIMER), step({ kind: 'play', what: 'x' }, 'not-done')] })), { commands: [TIMER] }, 'only the steps that were done');
});
test('R1 readLabelOf: a deep-brain turn with no Mac command at all is "none"; the paid and the deep seat both count', () => {
  assert.deepEqual(readLabelOf(deep(undefined)), { none: true });
  assert.deepEqual(readLabelOf(deep(undefined, { route: { deepBrain: 'paid' } })), { none: true });
  assert.deepEqual(readLabelOf(deep(undefined, { route: {}, answeredBy: 'qwen' })), { none: true });
  assert.deepEqual(readLabelOf(deep(undefined, { route: {}, answeredBy: 'apple-then-qwen' })), { none: true });
});
test('R1 readLabelOf: an unfinished command is never a label (not done, uncertain, refused, asked, declined)', () => {
  for (const outcome of ['not-done', 'uncertain', 'refused', 'asked', 'declined', undefined]) assert.equal(readLabelOf(deep({ by: 'deep-brain', outcome, steps: [step(TIMER)] })), null, String(outcome));
  assert.equal(readLabelOf(deep({ by: 'deep-brain', outcome: 'done', steps: [] })), null, 'done with no steps');
  assert.equal(readLabelOf(deep({ by: 'deep-brain', outcome: 'done' })), null, 'done with no steps list');
  assert.equal(readLabelOf(deep({ by: 'deep-brain', outcome: 'done', steps: [step(TIMER, 'not-done')] })), null, 'no step was done');
});
test('R1 readLabelOf: a "then" that was not done is not a label', () => {
  assert.equal(readLabelOf(deep({ by: 'deep-brain', outcome: 'done', steps: [step(TIMER)], then: { outcome: 'not-done' } })), null);
  assert.ok(readLabelOf(deep({ by: 'deep-brain', outcome: 'done', steps: [step(TIMER)], then: { outcome: 'done' } })));
});
test('R1 readLabelOf: the on-device read\'s own turn, a replay, a turn no deep brain read and a turn with no text are never labels', () => {
  assert.equal(readLabelOf(deep({ by: 'command-read', outcome: 'done', steps: [step(TIMER)] })), null, 'read by the command read');
  assert.equal(readLabelOf(deep({ by: 'command-read', outcome: 'done', steps: [step(TIMER)] }, { route: { macCommand: { by: 'command-read', outcome: 'done', steps: [step(TIMER)] } }, answeredBy: 'apple' })), null);
  assert.equal(readLabelOf(deep({ by: 'deep-brain', outcome: 'done', steps: [step(TIMER)] }, { replay: true })), null, 'a replay');
  assert.equal(readLabelOf(deep(undefined, { answeredBy: 'apple', route: { intent: 'chat' } })), null, 'answered by apple: no deep brain read it');
  assert.equal(readLabelOf(deep(undefined, { text: { prompt: '   ', response: 'x' } })), null);
  assert.equal(readLabelOf(deep(undefined, { text: undefined })), null);
  assert.equal(readLabelOf(null), null);
  assert.equal(readLabelOf(undefined), null);
});

/* ── sameCommand ── */
test('sameCommand per kind: the kind and its own value', () => {
  assert.equal(sameCommand({ kind: 'open_app', name: 'Notes.app' }, { kind: 'open_app', name: 'notes' }), true, 'case and .app do not matter');
  assert.equal(sameCommand({ kind: 'open_app', name: 'Google Chrome' }, { kind: 'open_app', name: 'Chrome' }), true, 'one holds the other');
  assert.equal(sameCommand({ kind: 'open_app', name: 'Mail' }, { kind: 'open_app', name: 'Notes' }), false);
  assert.equal(sameCommand({ kind: 'open_app', name: '' }, { kind: 'open_app', name: 'Notes' }), false);
  assert.equal(sameCommand({ kind: 'play', what: 'Paper Lanterns' }, { kind: 'play', what: 'paper lanterns album' }), true);
  assert.equal(sameCommand({ kind: 'play', what: 'Other Songs' }, { kind: 'play', what: 'Paper Lanterns' }), false);
  assert.equal(sameCommand({ kind: 'play', what: '' }, { kind: 'play', what: 'Paper Lanterns' }), false);
  assert.equal(sameCommand({ kind: 'browser', action: 'open', target: 'https://www.example.org/' }, { kind: 'browser', action: 'open', target: 'example.org' }), true, 'a site, not its dress');
  assert.equal(sameCommand({ kind: 'browser', action: 'search', target: 'example.org' }, { kind: 'browser', action: 'open', target: 'example.org' }), false, 'the action');
  assert.equal(sameCommand({ kind: 'browser', action: 'open', target: 'other.net' }, { kind: 'browser', action: 'open', target: 'example.org' }), false);
  assert.equal(sameCommand({ kind: 'set_timer', ms: 300000 }, { kind: 'set_timer', ms: 300000 }), true);
  assert.equal(sameCommand({ kind: 'set_timer', ms: 60000 }, { kind: 'set_timer', ms: 300000 }), false);
  assert.equal(sameCommand({ kind: 'media', action: 'pause', app: 'music' }, { kind: 'media', action: 'pause', app: 'music' }), true);
  assert.equal(sameCommand({ kind: 'media', action: 'skip', app: 'music' }, { kind: 'media', action: 'pause', app: 'music' }), false);
  assert.equal(sameCommand({ kind: 'media', action: 'pause' }, { kind: 'media', action: 'pause', app: 'music' }), false, 'the app');
  assert.equal(sameCommand({ kind: 'shortcut', name: 'Morning Mode' }, { kind: 'shortcut', name: 'morning mode' }), true);
  assert.equal(sameCommand({ kind: 'shortcut', name: 'Morning' }, { kind: 'shortcut', name: 'Morning Mode' }), false, 'a shortcut is matched whole');
  for (const k of ['cancel_timer', 'time_left', 'add_event', 'add_reminder']) assert.equal(sameCommand({ kind: k }, { kind: k, title: 'x' }), true, `${k}: the kind is the command`);
  assert.equal(sameCommand({ kind: 'time_left' }, { kind: 'cancel_timer' }), false, 'a different kind');
  assert.equal(sameCommand(null, TIMER), false); assert.equal(sameCommand(TIMER, null), false);
});

/* ── whyCode ── */
test('whyCode names a refusal as a code, never his words', () => {
  assert.equal(whyCode(''), null); assert.equal(whyCode(undefined), null); assert.equal(whyCode(null), null);
  assert.equal(whyCode('act false: he is not asking'), 'act-false');
  assert.equal(whyCode('"Nowhere" is not a word he said'), 'not-his-word');
  assert.equal(whyCode('that name is a word he said'), 'not-his-word');
  assert.equal(whyCode('no tool called'), 'no-call');
  assert.equal(whyCode('no call to its tools'), 'no-call');
  assert.equal(whyCode('the address is not one he said'), 'check-page');
  assert.equal(whyCode('a search needs a browser or an engine'), 'check-page');
  assert.equal(whyCode('the order of the calls'), 'order');
  assert.equal(whyCode('"Made Up Band" is not in his Music library'), 'not-in-library');
  assert.equal(whyCode('his Music library was not read'), 'not-in-library');
  assert.equal(whyCode('held back'), 'held');
  assert.equal(whyCode('not a declared value'), 'check-name');
  assert.equal(whyCode('something else entirely'), 'other');
});

/* ── scoreRead ── */
const score = (label, commands, extra = {}) => scoreRead({ turnId: 'u1', at: NOW, label, read: { commands, trace: { why: extra.why ?? null, calls: extra.calls ?? commands.map(() => ({})) }, ...(extra.error ? { error: extra.error } : {}) }, kindOf: KIND_OF });
test('scoreRead: right, wrong and missed on a labelled command', () => {
  const lab = { commands: [TIMER] };
  assert.deepEqual(score(lab, [{ kind: 'set_timer', ms: 300_000 }]), { turnId: 'u1', at: NOW, got: ['timer'], calls: 1, label: ['timer'], outcome: 'right' });
  const wrongValue = score(lab, [{ kind: 'set_timer', ms: 1000 }]); assert.equal(wrongValue.outcome, 'wrong'); assert.deepEqual(wrongValue.got, ['timer']);
  const wrongKind = score(lab, [{ kind: 'open_app', name: 'Notes' }]); assert.equal(wrongKind.outcome, 'wrong'); assert.deepEqual(wrongKind.got, ['open_app']);
  const two = score({ commands: [TIMER, { kind: 'open_app', name: 'Notes' }] }, [TIMER]); assert.equal(two.outcome, 'wrong', 'one of two is not the labelled pair'); assert.deepEqual(two.label, ['timer', 'open_app']);
  const missed = score(lab, [], { why: 'act false: not asked', calls: [] });
  assert.equal(missed.outcome, 'missed'); assert.equal(missed.why, 'act-false'); assert.equal(missed.stray, undefined); assert.deepEqual(missed.got, []);
});
test('scoreRead: a sentence that must not act: right when nothing is read, a false start when a command is', () => {
  const none = { none: true };
  assert.equal(score(none, []).outcome, 'right'); assert.equal(score(none, []).label, 'none');
  const fs = score(none, [{ kind: 'set_timer', ms: 1 }]); assert.equal(fs.outcome, 'false-start'); assert.deepEqual(fs.got, ['timer']);
  assert.equal(score(none, [], { why: 'no tool called' }).why, 'no-call', 'a refusal code is kept even on a right "none"');
});
test('scoreRead: a refused labelled single command that made two calls is stray; one call is not', () => {
  assert.equal(score({ commands: [TIMER] }, [], { why: 'the order of the calls', calls: [{}, {}] }).stray, true);
  assert.equal(score({ commands: [TIMER] }, [], { why: 'the order of the calls', calls: [{}] }).stray, undefined);
  assert.equal(score({ commands: [TIMER] }, [], { calls: [] }).stray, undefined);
});
test('scoreRead: an error is kept short, a row holds ids, kinds and codes only (no text)', () => {
  const r = score({ commands: [TIMER] }, [], { error: 'x'.repeat(200) });
  assert.equal(r.error.length, 40); assert.equal(r.outcome, 'missed');
  assert.deepEqual(Object.keys(score({ commands: [TIMER] }, [TIMER])).sort(), ['at', 'calls', 'got', 'label', 'outcome', 'turnId']);
  assert.equal(scoreRead({ turnId: 'u', at: 1, label: { none: true }, read: null, kindOf: KIND_OF }).outcome, 'right', 'no read at all: nothing read');
});

/* ── readScoreWeek ── */
const row = (o) => ({ turnId: 'u', at: NOW - HOUR, scoredAt: NOW - HOUR, got: [], label: 'none', outcome: 'right', calls: 0, ...o });
test('readScoreWeek: per kind right, wrong, false starts and missed; the "none" sentences and their false starts; refusals; stray', () => {
  const w = readScoreWeek([
    row({ label: ['timer'], got: ['timer'], outcome: 'right' }), row({ label: ['timer'], got: ['timer'], outcome: 'right' }),
    row({ label: ['timer'], got: ['open_app'], outcome: 'wrong' }),
    row({ label: ['play'], got: [], outcome: 'missed', why: 'act-false', stray: true }),
    row({ label: 'none', got: [], outcome: 'right' }), row({ label: 'none', got: [], outcome: 'right', why: 'no-call' }),
    row({ label: 'none', got: ['browser'], outcome: 'false-start' }),
  ], { now: NOW });
  assert.equal(w.sentences, 7);
  assert.deepEqual(w.byKind.timer, { right: 2, wrong: 0, falseStarts: 0, missed: 0 });
  assert.deepEqual(w.byKind.open_app, { right: 0, wrong: 1, falseStarts: 0, missed: 0 }, 'a wrong action is counted against what it did');
  assert.deepEqual(w.byKind.play, { right: 0, wrong: 0, falseStarts: 0, missed: 1 });
  assert.deepEqual(w.byKind.browser, { right: 0, wrong: 0, falseStarts: 1, missed: 0 });
  assert.deepEqual(w.none, { n: 3, falseStarts: 1 }); assert.equal(w.stray, 1); assert.deepEqual(w.refusals, { 'act-false': 1, 'no-call': 1 });
  assert.deepEqual(Object.keys(w.byKind), [...READ_KINDS]);
});
test('readScoreWeek: only the last 7 days from the injected now, by scoredAt (else at); empty and null are all zero', () => {
  assert.equal(READ_WEEK_DAYS, 7);
  const rows = [row({ scoredAt: NOW - 6.9 * DAY, label: ['timer'], got: ['timer'], outcome: 'right' }), row({ scoredAt: NOW - 7.1 * DAY, label: ['timer'], got: ['timer'], outcome: 'right' }),
    { ...row({ label: ['timer'], got: ['timer'], outcome: 'right' }), scoredAt: undefined, at: NOW - 8 * DAY }, { ...row({ label: ['timer'], got: ['timer'], outcome: 'right' }), scoredAt: undefined, at: NOW - DAY }];
  assert.equal(readScoreWeek(rows, { now: NOW }).sentences, 2); assert.equal(readScoreWeek(rows, { now: NOW }).byKind.timer.right, 2);
  assert.equal(readScoreWeek(rows, { now: NOW + 3 * DAY }).sentences, 1, 'a later now moves the window');
  assert.equal(readScoreWeek(rows, { now: NOW, days: 30 }).sentences, 4, 'a longer window');
  for (const empty of [[], null, undefined]) { const e = readScoreWeek(empty, { now: NOW }); assert.equal(e.sentences, 0); assert.deepEqual(e.none, { n: 0, falseStarts: 0 }); assert.deepEqual(e.refusals, {}); }
});

/* ── readIdeas ── */
const week = (byKind = {}, none = { n: 0, falseStarts: 0 }) => ({ sentences: 0, none, byKind: Object.fromEntries(READ_KINDS.map((k) => [k, { right: 0, wrong: 0, falseStarts: 0, missed: 0, ...(byKind[k] ?? {}) }])), refusals: {}, stray: 0 });
const LIVE = ['timer', 'browser', 'calendar_event', 'reminder', 'open_app', 'play'];
const said = (k) => `<${k}>`;
test('readIdeas: a live kind with a false start or a wrong action slips, and the slip idea comes first', () => {
  const w = week({ timer: { right: 30, falseStarts: 1 }, play: { wrong: 2 }, media: { right: IDEA_MIN_RIGHT } }, { n: IDEA_MIN_NONE, falseStarts: 0 });
  const ideas = readIdeas(w, LIVE, said);
  assert.deepEqual(ideas.map((i) => i.kind), ['slip', 'ready'], 'the slip first');
  assert.deepEqual(ideas[0].kinds, ['timer', 'play']); assert.match(ideas[0].text, /<timer> \(1 false start, 0 wrong\); <play> \(0 false starts, 2 wrong\)/); assert.match(ideas[0].text, /Abilities › Automations & Retention › Advanced › Mac commands/);
  assert.deepEqual(ideas[1].kinds, ['media']);
  assert.deepEqual(readIdeas(week({ timer: { right: 30 } }), LIVE, said), [], 'a live kind with no slip is no idea');
});
test('readIdeas: a kind not on this Mac is ready only with >= 20 right, 0 wrong, 0 false starts, and >= 100 sentences that must not act with 0 false starts', () => {
  assert.equal(IDEA_MIN_RIGHT, 20); assert.equal(IDEA_MIN_NONE, 100);
  const none = { n: 100, falseStarts: 0 };
  const ready = readIdeas(week({ media: { right: 20 }, shortcut: { right: 25 } }, none), LIVE, said);
  assert.equal(ready.length, 1); assert.equal(ready[0].kind, 'ready'); assert.deepEqual(ready[0].kinds, ['media', 'shortcut']); assert.match(ready[0].text, /<media>: 20 right, none wrong; <shortcut>: 25 right, none wrong, with no false start on 100 sentences/); assert.match(ready[0].text, /read them on this Mac/);
  assert.match(readIdeas(week({ media: { right: 20 } }, none), LIVE, said)[0].text, /read it on this Mac/, 'one kind: "it"');
  const no = (w) => assert.deepEqual(readIdeas(w, LIVE, said), []);
  no(week({ media: { right: 19 } }, none));
  no(week({ media: { right: 20 } }, { n: 99, falseStarts: 0 }));
  no(week({ media: { right: 20 } }, { n: 100, falseStarts: 1 }));
  no(week({ media: { right: 20, wrong: 1 } }, none));
  no(week({ media: { right: 20, falseStarts: 1 } }, none));
  no(week({ media: { right: 20, missed: 5 } }, { n: 0, falseStarts: 0 }));
  assert.deepEqual(readIdeas(week({ media: { right: 20, missed: 5 } }, none), LIVE, said).map((i) => i.kind), ['ready'], 'a miss is not a wrong action');
});
test('readIdeas: never "ready" for a kind already on this Mac; the default wording is the kind; null is no idea', () => {
  assert.deepEqual(readIdeas(week({ timer: { right: 500 }, play: { right: 500 } }, { n: 500, falseStarts: 0 }), LIVE, said), []);
  assert.deepEqual(readIdeas(week({ timer: { right: 500 } }, { n: 500, falseStarts: 0 }), [], said).map((i) => i.kinds), [['timer']], 'with every kind on the deep brain, timer is ready');
  assert.match(readIdeas(week({ media: { right: 20 } }, { n: 100, falseStarts: 0 }), LIVE)[0].text, /^media: 20 right/);
  assert.deepEqual(readIdeas(null, LIVE), []); assert.deepEqual(readIdeas(undefined, undefined), []);
});

/* ── the service: a pass scores, with no private-cloud call ── */
function fakeReq(method, b) {
  const raw = b === undefined ? [] : [Buffer.from(JSON.stringify(b))];
  const r = Readable.from(raw);
  r.method = method; r.headers = { host: '127.0.0.1:5173', 'x-locai-client': 'locai-app', 'content-type': 'application/json' };
  r.socket = { remoteAddress: '127.0.0.1' };
  return r;
}
const SECRET_WORD = 'zephyrquartz';
/** A world: `n` labelled turns (a timer set by the deep brain), a few that must not act, and one unfinished; a stub reader that
 *  reads a timer for any sentence whose text holds "timer" and nothing otherwise. */
function world({ n = 25, withReader = true, readerThrows = false, bare = false, scripted = 0, stopAfterFirst = false } = {}) {
  let t = NOW;
  const now = () => t;
  const store = createMemoryStore({ dir: tmp('read-mem-'), now });
  const dir = tmp('read-dir-');
  const turnsList = [];
  for (let i = 1; i <= n; i++) turnsList.push({ turnId: `c${i}`, sessionId: `s${i}`, at: NOW - 2 * HOUR - i * 1000, mode: 'qwen-apple', answeredBy: 'qwen',
    route: { intent: 'mac', deepBrain: 'pcc', macCommand: { by: 'deep-brain', outcome: 'done', steps: [step(TIMER)] } }, text: { prompt: `set a timer ${SECRET_WORD} ${i}`, response: 'Timer set.' } });
  if (!bare) turnsList.push({ turnId: 'n1', sessionId: 'sn', at: NOW - HOUR, mode: 'qwen-apple', answeredBy: 'qwen', route: { intent: 'chat', deepBrain: 'pcc' }, text: { prompt: `tell me about ${SECRET_WORD} history`, response: 'Made up.' } });
  turnsList.push({ turnId: 'u1', sessionId: 'su', at: NOW - HOUR, mode: 'qwen-apple', answeredBy: 'qwen', route: { intent: 'mac', deepBrain: 'pcc', macCommand: { by: 'deep-brain', outcome: 'not-done', steps: [step(TIMER, 'not-done')] } }, text: { prompt: 'set an unfinished timer', response: 'Could not.' } });
  turnsList.push({ turnId: 'r1', sessionId: 'sr', at: NOW - HOUR, mode: 'qwen-apple', answeredBy: 'qwen', replay: true, route: { intent: 'chat', deepBrain: 'pcc' }, text: { prompt: 'a replay sentence', response: 'x' } });
  // Y7: turns he spoke inside a probe's scripted window (not replay turns): scored now.
  if (scripted) {
    t = NOW - 5 * HOUR; const win = store.openScripted('probe-kit'); t = NOW - 3 * HOUR; store.closeScripted(win.id); t = NOW;
    for (let i = 1; i <= scripted; i++) turnsList.push({ turnId: `w${i}`, sessionId: `sw${i}`, at: NOW - 4 * HOUR - i * 1000, mode: 'qwen-apple', answeredBy: 'qwen',
      route: { intent: 'mac', deepBrain: 'pcc', macCommand: { by: 'deep-brain', outcome: 'done', steps: [step(TIMER)] } }, text: { prompt: `set a timer scripted ${SECRET_WORD} ${i}`, response: 'Timer set.' } });
  }
  const seen = { reads: [], pcc: 0, choices: [] };
  const pcc = { ready: () => true, plan: async () => ({ allowed: true }), quota: async () => ({ appleState: 'ready' }), chat: async () => { seen.pcc++; return { text: '{}', receipt: { ok: true, totalMs: 1 } }; } };
  const commandReader = { kindOf: KIND_OF,
    read: async (text, choices, signal) => {
      seen.reads.push(text); seen.choices.push(choices);
      if (stopAfterFirst && seen.reads.length === 1) svc.conversationStarted();
      if (readerThrows) throw Object.assign(new Error('boom'), { code: 'read-failed' });
      return /timer/.test(text) ? { commands: [{ kind: 'set_timer', ms: 300_000 }], trace: { why: null, calls: [{}] } } : { commands: [], trace: { why: 'act false: not asked', calls: [] } };
    } };
  const svc = createSleepService({ dir, memory: () => store, turns: () => turnsList, decide: async () => ({ values: {} }), now, autoTick: false, pcc,
    conversationLive: () => false, critical: () => false, idleWork: () => true, routingSet: () => null, rules: () => ({ rules: [] }), setPin: () => {}, ...(withReader ? { commandReader } : {}) });
  const get = async (route) => { let out = null; await svc.handle(new URL(`http://127.0.0.1/tai/sleep/${route}`), fakeReq('GET'), (code, o) => { out = { ...o, code }; }); return out; };
  const rows = () => { const f = join(dir, 'read-score.jsonl'); return existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []; };
  return { svc, dir, seen, get, rows, advance: (ms) => { t += ms; }, journal: () => svc.diagnosticsRows().journal };
}

test('service: a pass scores at most READ_SCORE_PER_NIGHT sentences, with no private-cloud call, and nothing runs', async () => {
  const w = world();
  const r = await w.svc.run({ scheduled: false });
  assert.equal(r.finished, true);
  assert.equal(w.seen.reads.length, READ_SCORE_PER_NIGHT, 'twenty of the twenty-six labelled sentences');
  assert.equal(READ_SCORE_PER_NIGHT, 20);
  assert.equal(w.rows().length, 20);
  assert.equal(w.seen.pcc, 0, 'the private cloud was never asked'); assert.equal(w.journal().filter((x) => x.type === 'pcc').length, 0);
  assert.ok(!w.seen.reads.includes('set an unfinished timer'), 'an unfinished command is not a label'); assert.ok(!w.seen.reads.includes('a replay sentence'), 'a replay is not read');
  assert.ok(w.seen.reads.includes(`tell me about ${SECRET_WORD} history`), 'a deep-brain turn with no command is a "none" label');
  const scored = w.journal().find((x) => x.type === 'read-score'); assert.equal(scored.scored, 20);
});
test('service: the rows keep ids, kinds and codes, never a word of his sentence', async () => {
  const w = world();
  await w.svc.run({ scheduled: false });
  const raw = readFileSync(join(w.dir, 'read-score.jsonl'), 'utf8');
  assert.ok(!raw.includes(SECRET_WORD), 'no sentence text in a row'); assert.ok(!raw.includes('timer set'.toUpperCase()));
  for (const r of w.rows()) {
    assert.ok(Object.keys(r).every((k) => ['turnId', 'at', 'got', 'calls', 'why', 'error', 'label', 'outcome', 'stray', 'scoredAt', 'passId'].includes(k)), `keys ${Object.keys(r)}`);
    assert.match(r.turnId, /^(c\d+|n1)$/); assert.ok(['right', 'wrong', 'missed', 'false-start'].includes(r.outcome));
  }
  for (const f of ['journal.jsonl']) assert.ok(!readFileSync(join(w.dir, f), 'utf8').includes(SECRET_WORD), `${f} holds none either`);
});
test('service: newest first; a second pass the same night scores nothing more; a day later it scores the rest', async () => {
  const w = world();
  await w.svc.run({ scheduled: false });
  assert.deepEqual(w.seen.reads.slice(0, 2), [`tell me about ${SECRET_WORD} history`, `set a timer ${SECRET_WORD} 1`], 'the newest label first (n1, then c1)');
  assert.ok(!w.seen.reads.includes(`set a timer ${SECRET_WORD} 20`), 'the oldest wait for another night');
  const first = new Set(w.rows().map((r) => r.turnId));
  await w.svc.run({ scheduled: false });
  assert.equal(w.seen.reads.length, 20, 'no more reads the same night'); assert.equal(w.rows().length, 20);
  w.advance(PCC_NIGHT_MS + HOUR);
  await w.svc.run({ scheduled: false });
  assert.equal(w.rows().length, 20 + 6, 'the rest (a turn is scored once)'); assert.equal(new Set(w.rows().map((r) => r.turnId)).size, 26, 'never twice');
  assert.ok(w.rows().slice(20).every((r) => !first.has(r.turnId)));
});
test('service: the reader is given his shortcuts and an abort-aware signal; a reader that throws is a missed row, not a failed pass', async () => {
  const w = world({ n: 3, readerThrows: true });
  const r = await w.svc.run({ scheduled: false });
  assert.equal(r.finished, true);
  assert.deepEqual(w.seen.choices[0], { shortcuts: [], at: NOW - HOUR }, 'the newest labelled turn (n1) is read first; the reader is given its own time');
  const rows = w.rows(); assert.equal(rows.length, 4); assert.ok(rows.every((x) => x.error === 'read-failed'));
  assert.ok(rows.filter((x) => x.label !== 'none').every((x) => x.outcome === 'missed')); assert.ok(rows.filter((x) => x.label === 'none').every((x) => x.outcome === 'right'));
});
test('service: with no reader there is no step and no row; the GET says not wired', async () => {
  const w = world({ withReader: false });
  await w.svc.run({ scheduled: false });
  assert.equal(w.rows().length, 0); assert.equal(w.seen.reads.length, 0);
  const g = await w.get('read-score'); assert.equal(g.code, 200); assert.equal(g.wired, false); assert.equal(g.week.sentences, 0);
});
test('service: GET /tai/sleep/read-score returns the week, the nightly cap and that it is wired', async () => {
  const w = world();
  await w.svc.run({ scheduled: false });
  const g = await w.get('read-score');
  assert.equal(g.code, 200); assert.equal(g.wired, true); assert.equal(g.perNight, READ_SCORE_PER_NIGHT);
  assert.equal(g.week.sentences, 20); assert.equal(g.week.byKind.timer.right, 19, 'the 19 timer sentences read right'); assert.equal(g.week.none.n, 1); assert.equal(g.week.none.falseStarts, 0);
  assert.deepEqual(g.week, w.svc.readWeek(), 'the same as the service\'s own week');
  assert.ok(!JSON.stringify(g).includes(SECRET_WORD));
  w.advance(8 * DAY); assert.equal((await w.get('read-score')).week.sentences, 0, 'a week later the week is empty (the clock is injected)');
});

/* ── the night report ── */
const pass = (hoursAgo) => ({ passId: `sleep-${hoursAgo}`, startedAt: NOW - hoursAgo * HOUR, finished: true, quiet: false, steps: 5, yields: 0, privateCloud: { calls: 0 }, changes: [], verdict: null });
test('nightReport / nightMetrics / nightWords carry the week\'s read on this Mac', () => {
  const w = readScoreWeek([row({ label: ['timer'], got: ['timer'], outcome: 'right' }), row({ label: ['timer'], got: ['timer'], outcome: 'right' }), row({ label: ['play'], got: ['timer'], outcome: 'wrong' }), row({ label: ['play'], got: [], outcome: 'missed', stray: true, why: 'act-false' }),
    row({ label: 'none', got: [], outcome: 'right' }), row({ label: 'none', got: ['browser'], outcome: 'false-start' })], { now: NOW });
  const rep = nightReport({ now: NOW, passes: [pass(2)], readScore: w });
  assert.deepEqual([rep.readScore.sentences, rep.readScore.none, rep.readScore.noneFalseStarts, rep.readScore.right, rep.readScore.wrong, rep.readScore.falseStarts, rep.readScore.missed, rep.readScore.stray], [6, 2, 1, 2, 1, 1, 1, 1]);
  assert.deepEqual(rep.readScore.byKind.timer, { right: 2, wrong: 1, falseStarts: 0, missed: 0 }); assert.deepEqual(rep.readScore.refusals, { 'act-false': 1 });
  assert.deepEqual(readTotals(w), rep.readScore);
  const m = nightMetrics(rep);
  assert.ok(Object.keys(m).length <= 64, `${Object.keys(m).length} metrics`);
  assert.deepEqual([m.readSentences, m.readRight, m.readWrong, m.readFalseStarts, m.readMissed, m.readNone, m.readStray], [6, 2, 1, 1, 1, 2, 1]);
  for (const [k, v] of Object.entries(m)) { assert.match(k, /^[a-z][a-zA-Z0-9_]{0,47}$/, k); assert.ok(typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)), k); }
  const words = nightWords(rep).join('\n');
  assert.match(words, /Mac commands read on this Mac, on 6 of your sentences this week: 2 right, 1 wrong, 1 false start, 1 missed\./);
  assert.ok(!/sentence text|zephyr/.test(words));
});
test('nightReport without a read score has no read metrics and no read line; metrics stay at 64 or fewer with a lot of kinds', () => {
  const rep = nightReport({ now: NOW, passes: [pass(2)] });
  assert.equal(rep.readScore, undefined);
  const m = nightMetrics(rep); assert.ok(!Object.keys(m).some((k) => k.startsWith('read')));
  assert.ok(!nightWords(rep).some((l) => /read on this Mac/.test(l)));
  assert.ok(!nightWords(nightReport({ now: NOW, passes: [pass(2)], readScore: readScoreWeek([], { now: NOW }) })).some((l) => /read on this Mac/.test(l)), 'a week with no sentence says nothing');
  const big = nightReport({ now: NOW, passes: [pass(2)], readScore: readScoreWeek([row({ label: ['timer'], got: ['timer'], outcome: 'right' })], { now: NOW }), memories: Array.from({ length: 80 }, (_, i) => ({ id: `m${i}`, createdAt: NOW - HOUR, source: `src${i}`, kind: `k${i}`, text: 'x', deletedAt: null })) });
  const bm = nightMetrics(big); assert.ok(Object.keys(bm).length <= 64, `${Object.keys(bm).length} metrics`);
});

/* ── v6.8.8.8 session 9 (Y7): a pass always journals what its read-score step found ── */
const readRows = (w) => w.journal().filter((x) => x.type === 'read-score');
const KEYS = ['scored', 'failed', 'labelled', 'waiting', 'testRun', 'scriptedSpoken', 'code'];
const shape = (row) => Object.fromEntries(KEYS.map((k) => [k, row[k]]));
test('Y7 a pass that scores writes one read-score row with scored, failed, labelled, waiting, testRun, scriptedSpoken and the code "scored"', async () => {
  const w = world({ n: 5 });
  await w.svc.run({ scheduled: false });
  const rows = readRows(w); assert.equal(rows.length, 1);
  assert.deepEqual(shape(rows[0]), { scored: 6, failed: 0, labelled: 6, waiting: 0, testRun: 1, scriptedSpoken: 0, code: 'scored' }, 'waiting is the labels left after the pass; testRun is the one replay turn');
  for (const k of ['passId', 'at', 'stepId']) assert.ok(k in rows[0], k);
  assert.ok(!JSON.stringify(rows[0]).includes(SECRET_WORD), 'counts and a code only');
});
test('Y7 code no-labels: no turn a deep brain read is in hand, and the row is still written (it was not before)', async () => {
  const w = world({ n: 0, bare: true });
  await w.svc.run({ scheduled: false });
  const rows = readRows(w); assert.equal(rows.length, 1, 'a step that scored nothing still says so');
  assert.deepEqual(shape(rows[0]), { scored: 0, failed: 0, labelled: 0, waiting: 0, testRun: 1, scriptedSpoken: 0, code: 'no-labels' });
  assert.equal(w.seen.reads.length, 0);
});
test('Y7 code all-scored: every label was scored on an earlier pass', async () => {
  const w = world({ n: 3 });
  await w.svc.run({ scheduled: false }); await w.svc.run({ scheduled: false });
  const rows = readRows(w); assert.equal(rows.length, 2);
  assert.equal(rows[0].code, 'scored'); assert.equal(rows[0].scored, 4);
  assert.deepEqual(shape(rows[1]), { scored: 0, failed: 0, labelled: 4, waiting: 0, testRun: 1, scriptedSpoken: 0, code: 'all-scored' });
});
test('Y7 code cap: the night\'s READ_SCORE_PER_NIGHT is reached, the rest wait', async () => {
  const w = world();
  await w.svc.run({ scheduled: false });
  assert.deepEqual(shape(readRows(w)[0]), { scored: 20, failed: 0, labelled: 26, waiting: 6, testRun: 1, scriptedSpoken: 0, code: 'cap' }, 'twenty scored, the 21st met the cap');
  await w.svc.run({ scheduled: false });
  const second = readRows(w)[1];
  assert.deepEqual(shape(second), { scored: 0, failed: 0, labelled: 26, waiting: 6, testRun: 1, scriptedSpoken: 0, code: 'cap' });
});
test('Y7 code stopped: a conversation began mid-step; what was scored is kept and counted', async () => {
  const w = world({ stopAfterFirst: true });
  await w.svc.run({ scheduled: false });
  const rows = readRows(w); assert.equal(rows.length, 1);
  assert.equal(rows[0].code, 'stopped'); assert.equal(rows[0].scored, 1); assert.equal(rows[0].waiting, 25); assert.equal(w.rows().length, 1);
});
test('Y7 failed counts a reader that threw, and the pass still finishes', async () => {
  const w = world({ n: 2, readerThrows: true });
  const r = await w.svc.run({ scheduled: false });
  assert.equal(r.finished, true);
  assert.deepEqual(shape(readRows(w)[0]), { scored: 3, failed: 3, labelled: 3, waiting: 0, testRun: 1, scriptedSpoken: 0, code: 'scored' });
});
test('Y7 with no reader the step is not planned: no read-score row at all', async () => {
  const w = world({ withReader: false });
  await w.svc.run({ scheduled: false });
  assert.equal(readRows(w).length, 0);
});
test('Y7 a turn of a probe\'s scripted window that is not a replay is scored and counted as scriptedSpoken; a replay turn is not', async () => {
  const w = world({ n: 2, scripted: 3 });
  await w.svc.run({ scheduled: false });
  for (let i = 1; i <= 3; i++) assert.ok(w.seen.reads.includes(`set a timer scripted ${SECRET_WORD} ${i}`), `scripted turn ${i} is read`);
  assert.ok(!w.seen.reads.includes('a replay sentence'), 'the replay turn is not');
  assert.ok(w.rows().some((r) => r.turnId === 'w1'), 'its row is written');
  const row = readRows(w)[0];
  assert.equal(row.scriptedSpoken, 3); assert.equal(row.testRun, 1, 'testRun counts the replay turns'); assert.equal(row.labelled, 6); assert.equal(row.scored, 6);
});
test('Y7 sleep.history() passes carry readScore (the step\'s row) for a pass that ran it, and nothing for one that did not', async () => {
  const w = world({ n: 3 });
  await w.svc.run({ scheduled: false });
  const [p] = w.svc.history().passes;
  assert.deepEqual(p.readScore, { scored: 4, failed: 0, labelled: 4, waiting: 0, testRun: 1, scriptedSpoken: 0, code: 'scored' });
  const none = world({ withReader: false });
  await none.svc.run({ scheduled: false });
  assert.equal(none.svc.history().passes[0].readScore, undefined);
});
