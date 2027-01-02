// v6.8.8.9 session 2, Gate G: the check-up's "On this Mac only" plan (0 private-cloud calls) and the skill "Uses her tools"
// (scripts/tai-native/evals.mjs onThisMacPlanOf, planRun, createEvalsService; scripts/tai-native/tools-evals.mjs). The real app
// bundle (the probe kit's appCode: its one list, its readerMessages, its qwenHistory), a stand-in launcher that answers /tai/local/generate and
// /tai/pcc/chat as the launcher does, a fixture engine, made-up sentences; no model, no Mac, no network. $0.
// Proves: onThisMacPlanOf names Apple on this Mac and its routing decision, plans 0 private-cloud calls with and without Qwen, has no
//   pcc step, says so in its line, and its times are the plan's (Qwen adds its own); the list carries it; planRun puts the skill's
//   private-cloud step in a Full check-up only (never quick, never on the default quick run), counts its 36 calls in pccCallsOf, and
//   asks Qwen in every size; the dataset's ids are toolCases' ids, in order (36); runToolsSkill with a stand-in Qwen asks the
//   local route with the one list and scores 36 rows judged by macRight (a wrong act is a miss, an unanswered ask a not-run
//   row), the private cloud's by /tai/pcc/chat with purpose checkup; three unanswered asks end it as NOT RUN (never "wrong"), a
//   subject it does not know is NOT RUN, a stop is cancelled; a run through createEvalsService with a `toolsRunner` stand-in records
//   the skill for the subject and stores its rows.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createTelemetryStore } from '../tai-store/telemetry.mjs';
import { createEvalsService, planRun, pccCallsOf, onThisMacPlanOf, ON_THIS_MAC_SUBJECTS } from './evals.mjs';
import { loadSkills, loadDataset, samplesFor } from './fixture-evals.mjs';
import { runToolsSkill, toolCases, toolRow, TOOLS_SKILL } from './tools-evals.mjs';
import { appCode, MAC_SENTENCES, MAC_HISTORY_SENTENCES, DESK_DOC_SENTENCES } from '../probe/probes/replay-readers-lib.mjs';
import { loadReplayScript } from '../probe/probes/replay.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
// the lists LocAI holds: short-mac (the one list) is the 12 replay sentences and the Mac sentences; the Mac-history list is asked after it
const SHORT = 12 + MAC_SENTENCES.length, ALL = SHORT + MAC_HISTORY_SENTENCES.length + DESK_DOC_SENTENCES.length;   // v6.8.8.10 s4 (C2): 36, the four desk and document cases last
const NOW = Date.UTC(2026, 2, 4, 12, 0, 0);
let app, script;
before(async () => { app = await appCode(root); script = loadReplayScript(root); });
const H = { host: '127.0.0.1:5173', 'x-locai-client': 'locai-app' };
async function call(svc, method, path, body) {
  const req = Object.assign(new EventEmitter(), { method, headers: H });
  let out;
  const done = svc.handle(new URL(`http://127.0.0.1${path}`), req, (code, b) => { out = { code, body: b }; });
  if (method === 'POST') { req.emit('data', Buffer.from(JSON.stringify(body ?? {}))); req.emit('end'); }
  assert.equal(await done, true);
  return out;
}
const skills = () => loadSkills();
const store = () => createTelemetryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-evals-tools-')) });

test('onThisMacPlanOf: Apple on this Mac and its routing decision, 0 private-cloud calls with or without Qwen, said in one line', () => {
  assert.deepEqual([...ON_THIS_MAC_SUBJECTS], ['apple', 'router-apple']);
  const p = onThisMacPlanOf(skills());
  assert.deepEqual(p.subjects, ['apple', 'router-apple']); assert.equal(p.pccCalls, 0, 'no private-cloud call, Qwen included');
  assert.equal(p.line, 'Apple on this Mac and its routing decision: 0 private-cloud calls, $0. Nothing leaves this Mac.');
  const plan = planRun(skills(), { subjects: ['apple', 'router-apple'], size: 'quick' });
  assert.ok(plan.length > 0 && plan.every(s => s.subject === 'apple' || s.subject === 'router-apple'), 'only the two on-device subjects'); assert.ok(!plan.some(s => s.subject === 'pcc'), 'no pcc step');
  assert.equal(p.estimateMs, plan.reduce((n, s) => n + s.estimateMs, 0), 'its time is the plan\'s');
  const withQwen = planRun(skills(), { subjects: ['apple', 'router-apple', 'qwen'], size: 'quick' });
  assert.ok(withQwen.some(s => s.subject === 'qwen') && !withQwen.some(s => s.subject === 'pcc')); assert.equal(pccCallsOf(withQwen), 0);
  assert.equal(p.withQwenMs, withQwen.reduce((n, s) => n + s.estimateMs, 0)); assert.equal(p.withQwenMs - p.estimateMs, withQwen.filter(s => s.subject === 'qwen').reduce((n, s) => n + s.estimateMs, 0), 'Qwen adds its own steps and nothing else');
  assert.ok(withQwen.some(s => s.skillId === TOOLS_SKILL && s.subject === 'qwen'), 'and "Uses her tools" is one of them');
});

test('planRun: a Qwen or Gemma check-up scores Qwen only; the router rides with Apple (v6.8.8.10 s4 C1)', () => {
  const s = skills();
  const q = planRun(s, { subjects: ['qwen'], size: 'quick' });
  assert.ok(q.length > 0 && q.every(x => x.subject === 'qwen') && !q.some(x => x.subject === 'router-apple'), 'qwen alone: no router-apple step');
  const a = planRun(s, { subjects: ['apple'], size: 'quick' });
  assert.ok(a.some(x => x.subject === 'router-apple') && a.some(x => x.subject === 'apple'), 'apple still runs the routing skill as router-apple');
  const both = planRun(s, { subjects: ['apple', 'qwen'], size: 'quick' });
  assert.ok(['apple', 'router-apple', 'qwen'].every(k => both.some(x => x.subject === k)), 'apple and qwen: both');
  assert.ok(planRun(s, { subjects: ['router-apple'], size: 'quick' }).every(x => x.subject === 'router-apple'), 'named, it still runs');
});

test('planRun: "Uses her tools" asks Qwen in every size and the private cloud in a Full check-up only, counted in its calls', () => {
  const s = skills(), skill = s.find(x => x.id === TOOLS_SKILL);
  assert.deepEqual({ runner: skill.runner, subjects: skill.subjects, judged: skill.judged, scoring: skill.scoring }, { runner: 'launcher-tools', subjects: ['qwen', 'pcc'], judged: false, scoring: 'act-and-command' });
  const ofSkill = (steps) => steps.filter(x => x.skillId === TOOLS_SKILL);
  assert.deepEqual(ofSkill(planRun(s, { subjects: ['pcc'], size: 'quick' })), [], 'a quick check-up never asks the private cloud for it');
  assert.deepEqual(ofSkill(planRun(s, { size: 'quick' })), [], 'nor does the default quick run (Apple, the router, the private cloud)');
  const full = ofSkill(planRun(s, { subjects: ['pcc'], size: 'full' }));
  assert.deepEqual(full.map(x => [x.subject, x.size, x.samples, x.estimateMs]), [['pcc', 'quick', ALL, 75000]], 'a Full one asks the private cloud every case of the quick set');
  for (const size of ['quick', 'full']) assert.deepEqual(ofSkill(planRun(s, { subjects: ['qwen'], size })).map(x => [x.subject, x.samples]), [['qwen', ALL]], `Qwen in a ${size} check-up`);
  const calls = (size) => pccCallsOf(planRun(s, { subjects: ['pcc'], size }));
  assert.equal(calls('full') - calls('quick'), ALL, 'pccCallsOf counts the skill\'s calls in Full and none in quick');
  assert.equal(pccCallsOf(ofSkill(planRun(s, { subjects: ['pcc'], size: 'full' }))), ALL);
  assert.deepEqual(ofSkill(planRun(s, { skillIds: [TOOLS_SKILL], subjects: ['apple', 'router-apple'], size: 'full' })), [], 'Apple does not do it');
});

test('the dataset\'s ids are toolCases\' ids, in order: the short list\'s 12 replay sentences and the Mac sentences, and the Mac-history list, and the four desk and document cases', () => {
  const ids = toolCases(script).map(c => String(c.turn.id)), d = loadDataset(TOOLS_SKILL);

  assert.equal(ids.length, ALL); assert.deepEqual(d.samples.map(x => x.id), ids); assert.deepEqual(d.quick, ids, 'the quick set is all of them');
  assert.deepEqual(samplesFor(d, 'quick').map(x => x.id), ids); assert.equal(samplesFor(d, 'full').length, ALL);
  assert.deepEqual(toolCases(script).map(c => c.list), [...Array(SHORT).fill('short-mac'), ...Array(MAC_HISTORY_SENTENCES.length).fill('mac-history'), ...Array(DESK_DOC_SENTENCES.length).fill('desk-doc')]);
  assert.deepEqual(ids.slice(12, SHORT), MAC_SENTENCES.map(t => t.id)); assert.deepEqual(ids.slice(SHORT, SHORT + MAC_HISTORY_SENTENCES.length), MAC_HISTORY_SENTENCES.map(t => t.id)); assert.deepEqual(ids.slice(-4), ['dc1', 'dc2', 'doc1', 'doc2']);
  assert.deepEqual(toolCases(script).filter(c => c.turn.history).map(c => [c.turn.id, c.turn.history]), [['mh9', 'failed-play'], ['mh10', 'failed-open']], 'the two after a failure carry their own history');
});

/* ── a stand-in launcher that answers the routes the skill asks ── */
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const ndjson = (lines) => new Response(`${lines.map((l) => JSON.stringify(l)).join('\n')}\n`);
const CASES = () => toolCases(script).map(c => c.turn);
const sentenceOf = (b) => { const said = b.messages.at(-1).content, hist = b.messages.some((m) => m.role === 'tool'); return (hist ? MAC_HISTORY_SENTENCES : CASES().filter(t => !MAC_HISTORY_SENTENCES.includes(t))).find((t) => t.text === said); };
/* v6.9.1 s1 (rule 19): a brain calls the one list's tools (web, calendar, mac_hands, files, ...), each with its action. */
const brainCall = (name, args = {}) => ({ name, arguments: JSON.stringify(args) });
const hands = (action, args = {}) => brainCall('mac_hands', { action, ...args });
const LIST = ['web', 'calendar', 'reminders_timers', 'mac_hands', 'memory', 'errand', 'wait'];
function commandCall(m) {
  if (m.kind === 'set_timer') return brainCall('reminders_timers', { action: 'set_timer', amount: m.seconds, unit: 'seconds' });
  if (m.kind === 'cancel_timer' || m.kind === 'time_left') return brainCall('reminders_timers', { action: m.kind });
  if (m.kind === 'media') return hands('media', { media_action: m.action, ...(m.what ? { what: m.what } : {}) });
  if (m.kind === 'browser') return hands('browser', { browser_action: m.action, browser: m.browser, target: m.words.join(' ') });
  return hands('open_app', { app: m.name });
}
function rightTools(t) {
  if (t.act === 'look_up') return [brainCall('web', { action: 'search', query: t.text })];
  if (t.act === 'calendar') return [brainCall('calendar', { action: 'read' })];
  if (t.act === 'remember') return [brainCall('memory', { action: 'remember', fact: t.text })];
  if (t.act === 'errand') return [brainCall('errand', { request: t.text })];
  if (t.act === 'wait') return [brainCall('wait')];
  if (t.use) return [t.use.tool === 'document' ? brainCall('files', { action: `doc_${t.use.kind}` }) : hands(t.use.tool, { desktop_kind: t.use.kind })];   // v6.8.8.10 s4 (C2): the tool and kind the case wants
  if (t.act === 'command') return [commandCall(t.mac ?? { kind: 'open_app', name: 'Notes' })];   // a hands turn (no mac named): any Mac command is right
  return [];
}
function launcher({ wrong = {}, fail = () => false } = {}) {
  const log = { urls: [], bodies: [], heads: [] };
  const fetchImpl = async (url, init = {}) => {
    const path = String(url).replace('http://127.0.0.1:8890', ''); log.urls.push(path); log.heads.push(init.headers ?? {});
    const body = init.body ? JSON.parse(init.body) : null; if (body) log.bodies.push(body);
    if (fail(path, log.bodies.length)) return json({ error: { code: 'not-ready' } }, 503);
    if (path !== '/tai/local/generate' && path !== '/tai/pcc/chat') return json({}, 404);
    const t = sentenceOf(body); if (!t) return ndjson([{ type: 'error', code: 'unknown-sentence' }]);
    const tools = wrong[t.id] ?? rightTools(t);
    const frames = tools.length ? tools.map((x, i) => ({ type: 'tool', id: `c${i}`, ...x })) : [{ type: 'text', text: 'Fine.' }];
    return path === '/tai/local/generate' ? ndjson([{ type: 'started' }, ...frames, { type: 'metrics' }, { type: 'completed', metrics: {} }]) : ndjson([...frames.map(f => f.type === 'tool' ? f : f), { type: 'done' }]);
  };
  return { fetchImpl, log };
}

test('runToolsSkill with Qwen: the one list asked through the local route, every row judged, a wrong act a miss', async () => {
  const L = launcher({ wrong: { mac2: [hands('media', { media_action: 'pause' })], b2: [brainCall('web', { action: 'search', query: 'x' })] } });
  const progress = [];
  const r = await runToolsSkill({ subject: 'qwen', fetchImpl: L.fetchImpl, app, now: () => NOW, today: '2026-03-04', onProgress: (p) => progress.push(p.done), root });
  assert.equal(r.engine, 'launcher'); assert.equal(r.cancelled, false); assert.equal(r.rows.length, ALL); assert.deepEqual(progress, Array.from({ length: ALL }, (_, i) => i + 1));
  assert.deepEqual(r.summary, { skillId: TOOLS_SKILL, subject: 'qwen', samples: ALL, passed: ALL - 2, graded: ALL, ms: 0 }, 'two wrong: b2 looked up, mac2 paused for play');
  assert.deepEqual(r.rows.filter(x => !x.pass).map(x => x.id), ['b2', 'mac2']); assert.ok(r.rows.every(x => x.grade !== 'not-run'));
  assert.deepEqual([...new Set(L.log.urls)], ['/tai/local/generate'], 'only Qwen\'s own route; never the private cloud\'s'); assert.equal(L.log.bodies.length, ALL);
  for (const b of L.log.bodies) { const names = b.tools.map(t => t.function.name); assert.deepEqual(app.spineTools().map(t => t.function.name), LIST); assert.deepEqual(DESK_DOC_SENTENCES.some(t => t.text === b.messages.at(-1).content) ? names.filter(n => n !== 'files') : names, LIST, 'the app\'s one list (the desk-doc list is it with files, and desktop_context in mac_hands)'); assert.match(b.requestId, /^replay-qwen-/); assert.equal(b.temperature, 0); }
  const mac2 = r.rows.find(x => x.id === 'mac2'); assert.equal(mac2.expected, 'command: media'); assert.equal(mac2.actual, 'command: media (action "pause", wanted "play")', 'v6.8.8.10 s2 (B1): a wrong row says why'); assert.equal(mac2.pass, false, 'right kind, wrong action: a miss');
  assert.equal(r.rows.find(x => x.id === 'b2').actual, 'look_up (act look_up, wanted answer)', 'v6.8.8.10 s2 (B1): a wrong row says why'); assert.equal(typeof r.rows[0].input, 'string'); assert.ok(r.rows.every(x => x.input.length <= 300));
  // the two histories are asked with their own made-up history
  const mh9 = L.log.bodies.find(b => b.messages.at(-1).content === MAC_HISTORY_SENTENCES.find(t => t.id === 'mh9').text); assert.ok(mh9.messages.some(m => m.role === 'tool' && /^Not done on that turn/.test(m.content)), 'mh9 after a command that was not done');
});

test('runToolsSkill with the private cloud: /tai/pcc/chat with the purpose checkup', async () => {
  const L = launcher();
  const r = await runToolsSkill({ subject: 'pcc', fetchImpl: L.fetchImpl, app, now: () => NOW, today: '2026-03-04', root });
  assert.equal(r.rows.length, ALL); assert.equal(r.summary.passed, ALL); assert.equal(r.summary.subject, 'pcc'); assert.deepEqual([...new Set(L.log.urls)], ['/tai/pcc/chat']);
  assert.ok(L.log.bodies.every(b => b.purpose === 'checkup'), 'each call is a check-up call of the private cloud\'s allowance');
});

test('runToolsSkill: three asks that get no answer are NOT RUN, never wrong; an unknown subject is NOT RUN; a stop is cancelled', async () => {
  for (const [subject, why] of [['qwen', /Qwen did not answer/], ['pcc', /private cloud did not answer/]]) {
    const L = launcher({ fail: () => true });
    const r = await runToolsSkill({ subject, fetchImpl: L.fetchImpl, app, now: () => NOW, today: '2026-03-04', root });
    assert.equal(r.notRun, true); assert.match(r.reason, why); assert.equal(L.log.bodies.length, 3, 'it stopped asking after three'); assert.equal(r.rows, undefined, 'no row says "wrong"');
  }
  const thrown = await runToolsSkill({ subject: 'qwen', fetchImpl: async () => { throw new Error('launcher down'); }, app, now: () => NOW, today: '2026-03-04', root }); assert.equal(thrown.notRun, true);
  const apple = await runToolsSkill({ subject: 'apple', fetchImpl: async () => json({}), app, root }); assert.deepEqual(apple, { notRun: true, reason: 'uses-her-tools asks Qwen or the private cloud only' });
  const ctl = new AbortController(); const L = launcher(); ctl.abort();
  const stopped = await runToolsSkill({ subject: 'qwen', fetchImpl: L.fetchImpl, app, signal: ctl.signal, root }); assert.deepEqual([stopped.cancelled, stopped.rows], [true, []]); assert.equal(L.log.bodies.length, 0, 'nothing asked after the stop');
  // one answer among the first three: the run goes on
  const some = launcher({ fail: (_p, n) => n <= 2 }); const r2 = await runToolsSkill({ subject: 'qwen', fetchImpl: some.fetchImpl, app, now: () => NOW, today: '2026-03-04', root });
  assert.equal(r2.rows.length, ALL); assert.equal(r2.rows.filter(x => x.grade === 'not-run').length, 2); assert.equal(r2.summary.passed, ALL - 2, 'an unanswered ask is not a pass and not a wrong act');
});

test('toolRow: a case in the check-up\'s words', () => {
  const t = MAC_SENTENCES[0];
  assert.deepEqual(toolRow({ turn: t }, { ok: true, act: 'command', mac: { kind: t.mac.kind, ...(t.mac.name ? { name: t.mac.name } : {}), ...(t.mac.action ? { action: t.mac.action } : {}), ...(t.mac.what ? { what: t.mac.what } : {}), ...(t.mac.seconds ? { seconds: t.mac.seconds } : {}) }, ms: 12 }),
    { id: t.id, input: t.text, expected: `${t.act}: ${t.mac.kind}`, actual: `command: ${t.mac.kind}`, pass: true, ms: 12 });
  assert.deepEqual(toolRow({ turn: { id: 'z', text: 'Made up.', act: 'answer' } }, { ok: false, code: 'http-503' }), { id: 'z', input: 'Made up.', expected: 'answer', actual: 'not answered (http-503)', pass: false, ms: null, grade: 'not-run' });
});

/* ── through the service: the skill runs the launcher's way with a stand-in runner ── */
test('the evals service: the list carries the on-this-mac plan and the skill; a run calls the tools runner for the subject and size and stores its rows', async () => {
  const asked = [];
  const toolsRunner = async (o) => { asked.push({ subject: o.subject, size: o.size, signal: !!o.signal }); o.onProgress({ done: 2 }); return { engine: 'launcher', cancelled: false, rows: [{ id: 'a1', input: 'Made up.', expected: 'answer', actual: 'answer', pass: true, ms: 5 }, { id: 'b2', input: 'Made up too.', expected: 'answer', actual: 'look_up', pass: false, ms: 6 }], summary: { skillId: TOOLS_SKILL, subject: o.subject, samples: 2, passed: 1, graded: 2, ms: 11 } }; };
  const svc = createEvalsService({ engine: 'fixture', toolsRunner, telemetry: store() });
  const list = await call(svc, 'GET', '/tai/evals/list');
  assert.equal(list.body.onThisMac.pccCalls, 0); assert.deepEqual(list.body.onThisMac.subjects, ['apple', 'router-apple']); assert.match(list.body.onThisMac.line, /0 private-cloud calls, \$0\. Nothing leaves this Mac\.$/);
  assert.ok(list.body.onThisMac.withQwenMs > list.body.onThisMac.estimateMs);
  assert.deepEqual(list.body.skills.find(x => x.id === TOOLS_SKILL), { id: TOOLS_SKILL, name: 'Uses her tools', subjects: ['qwen', 'pcc'], judged: false, quickMs: 75000, fullMs: 75000, runner: 'launcher-tools' });
  assert.equal(list.body.privateCloud.calls, pccCallsOf(planRun(skills(), { subjects: ['pcc'], size: 'quick' })), 'the private-cloud check-up\'s plan line is a quick one: it does not count the Full-only skill');
  const r = await call(svc, 'POST', '/tai/evals/run', { size: 'quick', skills: [TOOLS_SKILL], subjects: ['qwen'] });
  assert.equal(r.code, 202); await svc.wait();
  assert.deepEqual(asked, [{ subject: 'qwen', size: 'quick', signal: true }]);
  const p = await call(svc, 'GET', `/tai/evals/progress?runId=${r.body.runId}`); assert.equal(p.body.state, 'done');
  const res = await call(svc, 'GET', `/tai/evals/result?runId=${r.body.runId}`);
  assert.deepEqual(res.body.results.map(x => `${x.skillId}/${x.subject}`), [`${TOOLS_SKILL}/qwen`]); assert.equal(res.body.results[0].engine, 'launcher');
  const q = await call(svc, 'POST', '/tai/evals/run', { size: 'full', skills: [TOOLS_SKILL], subjects: ['pcc'] }); assert.equal(q.code, 202, JSON.stringify(q.body)); await svc.wait();
  assert.deepEqual(asked.at(-1), { subject: 'pcc', size: 'quick', signal: true }, 'the private cloud is asked the quick set even in a Full check-up');
});

test('the evals service: a runner that throws is a failed step, not a wrong answer', async () => {
  const svc = createEvalsService({ engine: 'fixture', telemetry: store(), toolsRunner: async () => { throw new Error('the launcher could not ask Qwen'); } });
  const r = await call(svc, 'POST', '/tai/evals/run', { size: 'quick', skills: [TOOLS_SKILL], subjects: ['qwen'] }); assert.equal(r.code, 202); await svc.wait();
  const p = await call(svc, 'GET', `/tai/evals/progress?runId=${r.body.runId}`); assert.equal(p.body.state, 'failed'); assert.match(p.body.reason, /the launcher could not ask Qwen/, 'the failure says why');
  const res = await call(svc, 'GET', `/tai/evals/result?runId=${r.body.runId}`); assert.deepEqual((res.body.results ?? []).filter(x => x.skillId === TOOLS_SKILL), [], 'no result says anything passed or failed')
});
