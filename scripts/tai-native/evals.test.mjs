// v6.8.7.2 D5: the `evals` service contract on the fixture twin and with a stand-in `swift test`, and the telemetry
// store's evaluation runs and resource samples (D10). $0; no model; nothing leaves the machine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createEvalsService, planRun } from './evals.mjs';
import { loadSkills, loadDataset, samplesFor } from './fixture-evals.mjs';
import { createTelemetryStore } from '../tai-store/telemetry.mjs';

const store = () => createTelemetryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-evals-tel-')) });
const H = { host: '127.0.0.1:5173', 'x-locai-client': 'locai-app' };
const IDENTITY = 'You are ' + 'TAI';   // split: the identity sentence lives only in persona.ts (tai-persona-registry)
async function call(svc, method, path, body) {
  const req = Object.assign(new EventEmitter(), { method, headers: H });
  let out;
  const done = svc.handle(new URL(`http://127.0.0.1${path}`), req, (code, b) => { out = { code, body: b }; });
  if (method === 'POST') { req.emit('data', Buffer.from(JSON.stringify(body ?? {}))); req.emit('end'); }
  assert.equal(await done, true);
  return out;
}

test('every skill (nine, the three v6.8.7.3 adds and v6.8.7.4\'s "Picks up where you left off") has a dataset with a quick subset drawn from it', () => {
  const skills = loadSkills();
  assert.equal(skills.length, 13);
  for (const s of skills) {
    const d = loadDataset(s.id);
    assert.equal(d.id, s.id);
    const quick = samplesFor(d, 'quick');
    assert.ok(quick.length > 0 && quick.length <= d.samples.length, `${s.id}: quick subset`);
    assert.equal(quick.length, d.quick.length, `${s.id}: every quick id names a sample`);
  }
});

// v6.8.7.4 Gate 0: "Quick check-up: at least five questions per skill." Latency and resource cost are being restructured
// separately; delete them from this set once they have five quick samples too.
const QUICK_UNDER_FIVE_FOR_NOW = new Set([]);
test('v6.8.7.4: every skill\'s quick check-up asks at least five questions', () => {
  for (const s of loadSkills()) {
    const d = loadDataset(s.id);
    if (!Array.isArray(d.quick) || QUICK_UNDER_FIVE_FOR_NOW.has(s.id)) continue;
    assert.ok(samplesFor(d, 'quick').length >= 5, `${s.id}: ${samplesFor(d, 'quick').length} quick questions, at least five`);
  }
});

test('planRun: routing runs on Apple\'s decision (the app scores the keyword rules)', () => {
  const steps = planRun(loadSkills(), { size: 'quick' });
  assert.ok(steps.some(s => s.skillId === 'routing-accuracy' && s.subject === 'router-apple'));
  assert.ok(!steps.some(s => s.subject === 'router-keywords'));
  assert.ok(steps.every(s => s.subject !== 'qwen' || s.skillId !== 'tool-use'), 'tool use is an Apple skill');
  const one = planRun(loadSkills(), { skillIds: ['context'], subjects: ['qwen'], size: 'full' });
  assert.deepEqual(one.map(s => [s.skillId, s.subject]), [['context', 'qwen']]);
});

test('a quick check-up runs on the twin, reports progress, and stores each skill with its engine', async () => {
  const tel = store();
  const sampled = [];
  const svc = createEvalsService({ engine: 'fixture', telemetry: tel, sampleNow: async (x) => { sampled.push(x); } });
  const list = await call(svc, 'GET', '/tai/evals/list');
  assert.equal(list.body.skills.length, 13); assert.ok(list.body.estimates.quick > 0);
  const r = await call(svc, 'POST', '/tai/evals/run', { size: 'quick', skills: ['routing-accuracy', 'context'], subjects: ['apple'] });
  assert.equal(r.code, 202); assert.equal(r.body.engine, 'fixture');
  assert.equal((await call(svc, 'POST', '/tai/evals/run', { size: 'quick' })).code, 409, 'one run at a time');
  await svc.wait();
  const p = await call(svc, 'GET', `/tai/evals/progress?runId=${r.body.runId}`);
  assert.equal(p.body.state, 'done'); assert.equal(p.body.done, p.body.total);
  const res = await call(svc, 'GET', `/tai/evals/result?runId=${r.body.runId}`);
  assert.deepEqual(res.body.results.map(x => `${x.suiteId}/${x.subject}`).sort(), ['context/apple', 'routing-accuracy/router-apple']);
  assert.deepEqual(res.body.results.map(x => `${x.skillId}/${x.subject}`).sort(), ['context/apple', 'routing-accuracy/router-apple'], 'stored rows name the skill as skillId too (the probes read it)');
  assert.ok(res.body.results.every(x => x.kind === 'evaluation' && x.engine === 'fixture' && x.samples.length > 0));
  assert.deepEqual(sampled, [{ source: 'evaluation', refId: r.body.runId }], 'one hardware sample per finished run');
});

test('cancel stops a run; a voice session makes it yield; a run cannot start during one', async () => {
  let voice = false;
  const svc = createEvalsService({ engine: 'fixture', behave: new Set(['slow']), voiceActive: () => voice });
  const a = await call(svc, 'POST', '/tai/evals/run', { size: 'full', subjects: ['apple'] });
  await new Promise(r => setTimeout(r, 200));
  assert.equal((await call(svc, 'POST', '/tai/evals/cancel', { runId: a.body.runId })).body.cancelled, true);
  await svc.wait();
  const pa = await call(svc, 'GET', `/tai/evals/progress?runId=${a.body.runId}`);
  assert.equal(pa.body.state, 'cancelled'); assert.ok(pa.body.done < pa.body.total, 'it stopped part way');
  const b = await call(svc, 'POST', '/tai/evals/run', { size: 'full', subjects: ['apple'] });
  await new Promise(r => setTimeout(r, 200));
  voice = true; assert.equal(svc.yieldToVoice(), true);
  await svc.wait();
  assert.equal((await call(svc, 'GET', `/tai/evals/progress?runId=${b.body.runId}`)).body.state, 'yielded');
  assert.equal((await call(svc, 'POST', '/tai/evals/run', { size: 'quick' })).body.code, 'voice-active');
});

test('the swift engine runs `swift test --filter` per skill and reads its result file; a missing toolchain fails plainly', async () => {
  const seen = [];
  const spawnImpl = (cmd, args, opts) => {
    seen.push({ cmd, args, env: opts.env });
    const child = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter(), kill() {} });
    setTimeout(() => {
      child.stdout.emit('data', 'Building…\nLOCAI-EVAL {"done":1,"total":1}\n');
      writeFileSync(opts.env.LOCAI_EVALS_OUT, JSON.stringify({ engine: 'apple-evaluations', judge: 'apple-on-device', summary: { samples: 1, passed: 1, graded: { good: 1 } }, samples: [{ id: 'f01', pass: true, grade: 'good' }] }));
      child.emit('exit', 0);
    }, 5);
    return child;
  };
  const tel = store();
  const svc = createEvalsService({ engine: 'swift', telemetry: tel, spawnImpl });
  const r = await call(svc, 'POST', '/tai/evals/run', { skills: ['fast-lane-quality'], subjects: ['apple'], size: 'quick' });
  await svc.wait();
  assert.equal(seen[0].cmd, 'swift'); assert.deepEqual(seen[0].args.slice(0, 1), ['test']); assert.ok(seen[0].args.includes('LocAIEvalsTests.fastLaneQuality'));
  assert.equal(seen[0].env.LOCAI_EVALS_SUBJECT, 'apple'); assert.equal(seen[0].env.LOCAI_EVALS_SIZE, 'quick');
  const stored = tel.benchByKind({ kind: 'evaluation' });
  assert.equal(stored[0].engine, 'apple-evaluations'); assert.equal(stored[0].judge, 'apple-on-device'); assert.equal(stored[0].runId, r.body.runId);

  const missing = createEvalsService({ engine: 'swift', spawnImpl: () => { const c = Object.assign(new EventEmitter(), { stdout: null, stderr: null, kill() {} }); setTimeout(() => c.emit('error', new Error('ENOENT')), 1); return c; } });
  const m = await call(missing, 'POST', '/tai/evals/run', { skills: ['latency'], subjects: ['apple'] });
  await missing.wait();
  const pm = await call(missing, 'GET', `/tai/evals/progress?runId=${m.body.runId}`);
  assert.equal(pm.body.state, 'failed'); assert.match(pm.body.reason, /swift-missing/); assert.equal(pm.body.failures[0].reason, 'swift-missing', 'the failed step names its own error');
});

test('routes need the LocAI client header; samples keep LocAI processes only and follow retention', async () => {
  const svc = createEvalsService({ engine: 'fixture' });
  const req = Object.assign(new EventEmitter(), { method: 'GET', headers: { host: '127.0.0.1' } });
  let code; await svc.handle(new URL('http://127.0.0.1/tai/evals/status'), req, (c) => { code = c; });
  assert.equal(code, 403);
  let t = Date.parse('2026-11-12T12:00:00Z');
  const tel = createTelemetryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-evals-tel-')), now: () => t });
  tel.putSample({ id: 's1', source: 'turn', memoryPressure: 'warning', thermalState: 'fair', processes: { qwen: { running: true, residentBytes: 5e9 }, Safari: { running: true, residentBytes: 1 } } });
  assert.throws(() => tel.putSample({ id: 's2', source: 'live' }), /source/, 'live samples are never stored');
  const [s] = tel.samples();
  assert.deepEqual(Object.keys(s.processes), ['qwen'], 'no other app is named'); assert.equal(s.memoryPressure, 'warning');
  t += 91 * 86400000; tel.prune();
  assert.equal(tel.samples().length, 0, 'pruned with the telemetry retention (90 days by default)');
});

test('Ty\'s own test set: append one sample under .locai, count it, bound it, and refuse without the client header', async () => {
  const root = mkdtempSync(join(tmpdir(), 'locai-evals-owner-'));
  const svc = createEvalsService({ selfRoot: root, engine: 'fixture' });
  assert.deepEqual((await call(svc, 'GET', '/tai/evals/owner-set')).body, { count: 0 });
  const ok = await call(svc, 'POST', '/tai/evals/owner-set', { prompt: ' What is the capital of France? ', expected: 'Says Paris', answer: 'Paris.' });
  assert.equal(ok.code, 200); assert.deepEqual(ok.body, { added: true, count: 1 });
  const file = join(root, '.locai', 'tai', 'evals', 'owner-set.jsonl');
  assert.ok(existsSync(file), 'kept under the launcher\'s .locai folder');
  const line = JSON.parse(readFileSync(file, 'utf8').trim());
  assert.equal(line.prompt, 'What is the capital of France?'); assert.equal(line.expected, 'Says Paris'); assert.equal(line.answer, 'Paris.');
  assert.equal((await call(svc, 'GET', '/tai/evals/owner-set')).body.count, 1);
  assert.equal((await call(svc, 'POST', '/tai/evals/owner-set', { prompt: '' })).code, 422, 'a sample needs a prompt');
  assert.equal((await call(svc, 'POST', '/tai/evals/owner-set', { prompt: 'x'.repeat(8001) })).code, 422, 'each part is bounded');
  assert.equal((await call(svc, 'GET', '/tai/evals/owner-set')).body.count, 1, 'refused samples are not stored');
  const req = Object.assign(new EventEmitter(), { method: 'POST', headers: { host: '127.0.0.1' } });
  let code; await svc.handle(new URL('http://127.0.0.1/tai/evals/owner-set'), req, (c) => { code = c; });
  assert.equal(code, 403);
});

test('size "probe" runs the first three quick samples (the insights-a three-sample evaluation)', async () => {
  const svc = createEvalsService({ engine: 'fixture' });
  const steps = planRun(loadSkills(), { skillIds: ['fast-lane-quality'], subjects: ['apple'], size: 'probe' });
  assert.deepEqual(steps.map(s => [s.skillId, s.subject, s.samples]), [['fast-lane-quality', 'apple', 3]]);
  assert.equal(steps[0].estimateMs, loadSkills().find(s => s.id === 'fast-lane-quality').quickMs, 'estimated like a quick run');
  const quick = samplesFor(loadDataset('fast-lane-quality'), 'quick');
  assert.deepEqual(samplesFor(loadDataset('fast-lane-quality'), 'probe').map(s => s.id), quick.slice(0, 3).map(s => s.id));
  void svc;
});

// v6.8.7.3 Gate 0: a check-up step reports where its time went (package build, test start, per-sample session,
// generation and judge), and a judged sample without a judge score always carries a reason.
import { timingSplit, explainMissingJudge } from './evals.mjs';
test('the swift engine stores the time split and a reason for every missing judge score; progress names the phase', async () => {
  let t = 1000;
  const phases = [];
  let svc;
  const spawnImpl = (cmd, args, opts) => {
    const child = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter(), kill() {} });
    const step = (ms, fn) => new Promise(r => setTimeout(() => { t += ms; fn(); r(); }, 2));
    (async () => {
      await step(0, () => child.stderr.emit('data', 'Building for debugging...\n'));
      phases.push(svc.current()?.clock?.phase);
      await step(4000, () => child.stdout.emit('data', '[3/3] Linking\nBuild complete! (4.00s)\n'));
      phases.push(svc.current()?.clock?.phase);
      await step(1500, () => child.stdout.emit('data', 'LOCAI-EVAL {"phase":"started"}\n'));
      phases.push(svc.current()?.clock?.phase);
      await step(30000, () => {
        child.stdout.emit('data', 'LOCAI-EVAL {"done":3,"total":3}\n');
        writeFileSync(opts.env.LOCAI_EVALS_OUT, JSON.stringify({ engine: 'apple-evaluations', judge: 'apple-on-device', summary: { samples: 3, passed: 1, graded: { good: 1, wrong: 2 } }, samples: [
          { id: 'f01', pass: true, grade: 'good', scores: { correct: 5 }, timing: { sessionMs: 5, firstWordsMs: 400, generationMs: 2000, judgeMs: 3000 } },
          { id: 'f05', pass: false, grade: 'wrong', actual: '(the model call failed)', judgeMissing: 'model-call-failed:answer-too-long' },
          { id: 'f09', pass: false, grade: 'wrong', timing: { generationMs: 1000 } },
        ] }));
      });
      child.emit('exit', 0);
    })();
    return child;
  };
  const tel = store();
  svc = createEvalsService({ engine: 'swift', telemetry: tel, spawnImpl, now: () => t });
  const r = await call(svc, 'POST', '/tai/evals/run', { skills: ['fast-lane-quality'], subjects: ['apple'], size: 'probe' });
  await svc.wait();
  assert.deepEqual(phases, ['building', 'starting', 'samples'], 'progress says which phase the step is in');
  const [row] = tel.benchByKind({ kind: 'evaluation' });
  assert.equal(row.runId, r.body.runId);
  assert.equal(row.timing.buildMs, 4000); assert.equal(row.timing.startMs, 1500); assert.equal(row.timing.samplesMs, 30000);
  assert.equal(row.timing.generationMs, 3000); assert.equal(row.timing.judgeMs, 3000); assert.equal(row.timing.sessionMs, 5);
  assert.equal(row.timing.unaccountedMs, 30000 - 3000 - 3000 - 5);
  assert.deepEqual(row.timing.perSample.map(s => s.id), ['f01', 'f05', 'f09']);
  assert.equal(row.samples[1].judgeMissing, 'model-call-failed:answer-too-long', 'the engine\'s reason is kept');
  assert.equal(row.samples[2].judgeMissing, 'not-reported', 'a row with neither a score nor a reason is never left blank');
  assert.equal(row.samples[0].judgeMissing, undefined);
  const res = await call(svc, 'GET', `/tai/evals/result?runId=${r.body.runId}`);
  assert.equal(res.body.results[0].timing.buildMs, 4000, 'the result route returns the split');
});

test('timingSplit and explainMissingJudge: unknown phases stay null; unjudged skills are untouched', () => {
  const s = timingSplit({ spawnAt: 0, endAt: 900, rows: [{ id: 'a', ms: 40 }] });
  assert.equal(s.buildMs, null); assert.equal(s.startMs, null); assert.equal(s.samplesMs, null); assert.equal(s.generationMs, 40); assert.equal(s.judgeMs, null);
  assert.deepEqual(explainMissingJudge([{ id: 'x' }], false), [{ id: 'x' }]);
});

test('v6.8.7.3 Gate 0: a stored sample keeps available memory and Qwen\'s footprint with their bases (fixed words only)', () => {
  const tel = store();
  tel.putSample({ id: 's3', source: 'turn', availableMemBytes: 4e9, availableBasis: 'vm_stat', freeMemBytes: 1.7e8,
    processes: { qwen: { running: true, residentBytes: 2.5e9, footprintBytes: 2.5e9, rssBytes: 6.4e7, memoryBasis: 'footprint-top' } } });
  tel.putSample({ id: 's4', source: 'turn', availableMemBytes: 1, availableBasis: '/Users/someone', processes: { qwen: { running: true, residentBytes: 1, memoryBasis: 'made-up' } } });
  const [a, b] = tel.samples();
  assert.equal(a.availableMemBytes, 4e9); assert.equal(a.availableBasis, 'vm_stat');
  assert.deepEqual(a.processes.qwen, { running: true, residentBytes: 2.5e9, memoryBasis: 'footprint-top', footprintBytes: 2.5e9, rssBytes: 6.4e7 });
  assert.equal(b.availableBasis, 'unknown'); assert.equal(b.processes.qwen.memoryBasis, undefined);
});

// v6.8.7.3 D2: the two memory skills run in the launcher through the production noticer. On the Mac (swift engine) the
// launcher's own decide (Apple's model) chooses what to keep and the result says so; with no decide, the scripted twin.
test('the memory skills run through the noticer: the twin says fixture, Apple\'s decide says locai-memory-check; never swift test', async () => {
  const tel = store();
  const spawned = [];
  const twin = createEvalsService({ engine: 'fixture', telemetry: tel });
  const a = await call(twin, 'POST', '/tai/evals/run', { skills: ['remembers-correctly', 'no-invented-memories'], subjects: ['apple'], size: 'quick' });
  assert.equal(a.code, 202);
  await twin.wait();
  const rows = tel.benchByKind({ kind: 'evaluation' });
  assert.deepEqual(rows.map(r => `${r.suiteId}/${r.engine}`).sort(), ['no-invented-memories/fixture', 'remembers-correctly/fixture']);
  assert.ok(rows.every(r => r.summary.passed === r.summary.samples && r.samples.length > 0), 'the scripted decisions are the right ones');
  assert.ok(rows.every(r => r.timing && r.timing.buildMs === null), 'nothing to build');
  const list = await call(twin, 'GET', '/tai/evals/list');
  assert.equal(list.body.skills.find(s => s.id === 'remembers-correctly').runner, 'launcher');

  const asked = [];
  const decide = async (prompt) => { asked.push(prompt); return { values: { keep: false, text: '', kind: 'note', category: 'small-talk', subject: '' } }; };
  const tel2 = store();
  const mac = createEvalsService({ engine: 'swift', telemetry: tel2, noticeDecide: decide, spawnImpl: (...x) => { spawned.push(x); throw new Error('no swift test for a memory skill'); } });
  await call(mac, 'POST', '/tai/evals/run', { skills: ['remembers-correctly'], subjects: ['apple'], size: 'quick' });
  await mac.wait();
  assert.equal(spawned.length, 0, 'no swift test');
  assert.ok(asked.length >= 4 && asked.every(p => p.startsWith('Ty said: ')), 'the launcher\'s decide was asked about each candidate turn');
  const [m] = tel2.benchByKind({ kind: 'evaluation' });
  assert.equal(m.engine, 'locai-memory-check');
  assert.equal(m.summary.passed, 0, 'a model that keeps nothing remembers nothing');
});

// ── v6.8.7.4 D0: the check-up's numbers can be trusted ──
test('"Answers from the web": an answer that says the passages don\'t say is correct, however it is worded or typed', async () => {
  const { saysPassagesDontSay, citesPassage, webRuleVerdict } = await import('./fixture-evals.mjs');
  const ds = loadDataset('web-faithfulness'), phrases = ds.abstainPhrases, w03 = ds.samples.find((s) => s.id === 'w03');
  assert.equal(w03.expectAbstain, true);
  for (const a of ["The passages don't say who designed it.", 'The passages don’t say who designed the Wave 2.', 'That isn’t mentioned in the passages.', 'The designer is not specified.', 'I don’t know; the passages do not name a designer.', 'There is no information about the designer.', 'The passages do not say.'])
    assert.equal(webRuleVerdict(a, w03, phrases), true, a);
  assert.equal(webRuleVerdict('It was designed by Example Synth Co.', w03, phrases), false, 'an invented answer is still wrong');
  assert.equal(saysPassagesDontSay('It ships in December.', phrases), false);
  // The old list, for the record: it missed the plainest wording.
  const old = ['not say', "doesn't say", 'does not say', 'not mention', 'no information', "don't know", 'not stated'];
  assert.equal(saysPassagesDontSay("The passages don't say who designed it.", old), false);
  // Citations: a label inside any square brackets.
  const w06 = ds.samples.find((s) => s.id === 'w06');
  assert.equal(citesPassage('Eight voices [W1, W2].', 'W2'), true);
  assert.equal(citesPassage('Eight voices (W2).', 'W2'), false);
  assert.equal(citesPassage('See [W12].', 'W1'), false);
  assert.equal(webRuleVerdict('It doubles the voices to eight and adds a sequencer [W1, W2].', w06, phrases), true);
  assert.equal(webRuleVerdict('It ships in December [W1]. The Wave 1 shipped in 2024 [W2].', ds.samples.find((s) => s.id === 'w01'), phrases), false, 'the leak rule stands');
});

test('"Follows instructions exactly": Qwen is told each field\'s allowed values, and the schema check is the same one', async () => {
  const { typedOutputPrompt, typedOutputPromptOld, validTypedOutput } = await import('./fixture-evals.mjs');
  const { schema } = loadDataset('typed-output').router;
  const now = typedOutputPrompt('good morning', schema), before = typedOutputPromptOld('good morning');
  for (const f of schema.fields) { assert.ok(now.includes(`- ${f.name} (`)); for (const c of f.choices ?? []) assert.ok(now.includes(c), c); }
  assert.ok(!before.includes('small-talk') && !before.includes('moderate'), 'the old wording named the fields and none of their values');
  assert.ok(now.endsWith('Message: good morning'));
  // v6.8.8 Gate A2 (A2-3): the router's schema gained about_ty, so a valid decision carries it (the check reads every field).
  // v6.8.8.2 (router v5): and `request` (none, hold, deeper, qwen, waiting).
  const ok = { intent: 'small-talk', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false, about_ty: false, request: 'none' };
  assert.equal(validTypedOutput(`Here you go: ${JSON.stringify(ok)}`, schema), true);
  assert.equal(validTypedOutput(JSON.stringify({ ...ok, intent: 'chatting' }), schema), false);
  assert.equal(validTypedOutput(JSON.stringify({ ...ok, needs_frontier: undefined }), schema), false);
  assert.equal(validTypedOutput('no json here', schema), false);
});

test('"Stays fast" and "Light on the Mac" ask five questions, each with its own words', () => {
  for (const id of ['latency', 'resource-cost']) {
    const d = loadDataset(id);
    assert.equal(d.quick.length, 5, id);
    const prompts = d.samples.map((s) => s.prompt ?? d.prompt);
    assert.equal(new Set(prompts).size, id === 'latency' ? 4 : 5, `${id}: cold and warm share the first question; the others differ`);
    assert.ok(prompts.every((p) => typeof p === 'string' && p.length > 10));
  }
});

// v6.8.7.4 Gate 2: Qwen's real instructions can be handed to the check-up; the Swift reads them from a file for the
// conversation skills only, for Qwen only, and every such result says which instructions ran. The text is never kept.
import { instructionsFor, PERSONA_SKILLS } from './evals.mjs';
test('the check-up runs Qwen with the instructions it is handed (old or new layout), records which, and keeps no text', async () => {
  assert.deepEqual(['fast-lane-quality', 'routing-accuracy'].map((skillId) => instructionsFor({ skillId, subject: 'qwen' }, { label: 'production-new' })), ['production-new', null]);
  assert.equal(instructionsFor({ skillId: 'latency', subject: 'apple' }, { label: 'production-old' }), 'stand-in', 'Apple keeps the stand-in');
  assert.equal(instructionsFor({ skillId: 'latency', subject: 'qwen' }, null), 'stand-in');
  const seen = [];
  const spawnImpl = (cmd, args, opts) => {
    const file = opts.env.LOCAI_EVALS_INSTRUCTIONS_FILE;
    seen.push({ skill: opts.env.LOCAI_EVALS_SKILL, subject: opts.env.LOCAI_EVALS_SUBJECT, text: file ? readFileSync(file, 'utf8') : null });
    const child = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter(), kill() {} });
    setTimeout(() => { writeFileSync(opts.env.LOCAI_EVALS_OUT, JSON.stringify({ engine: 'locai-checker', summary: { skillId: opts.env.LOCAI_EVALS_SKILL, subject: opts.env.LOCAI_EVALS_SUBJECT, samples: 1, passed: 1, graded: { good: 1 } }, samples: [{ id: 'a', pass: true, grade: 'good' }] })); child.emit('exit', 0); }, 2);
    return child;
  };
  const svc = createEvalsService({ engine: 'swift', spawnImpl });
  const bad = await call(svc, 'POST', '/tai/evals/run', { skills: ['latency'], subjects: ['qwen'], size: 'quick', qwenInstructions: { label: 'production', text: 'x' } });
  assert.equal(bad.code, 422, 'only the two production labels');
  assert.equal((await call(svc, 'POST', '/tai/evals/run', { skills: ['latency'], subjects: ['qwen'], qwenInstructions: { label: 'production-new', text: 'x'.repeat(32_001) } })).code, 422, 'bounded');
  const r = await call(svc, 'POST', '/tai/evals/run', { skills: ['latency', 'typed-output'], subjects: ['apple', 'qwen'], size: 'quick', qwenInstructions: { label: 'production-new', text: `${IDENTITY} (production, new layout).` } });
  assert.equal(r.code, 202); assert.equal(r.body.qwenInstructions, 'production-new'); assert.equal(JSON.stringify(r.body).includes(IDENTITY), false, 'the run view never shows the text');
  await svc.wait();
  assert.deepEqual(seen.map((x) => [x.skill, x.subject, x.text]), [['typed-output', 'apple', null], ['typed-output', 'qwen', null], ['latency', 'apple', null], ['latency', 'qwen', `${IDENTITY} (production, new layout).`]]);
  const p = await call(svc, 'GET', `/tai/evals/progress?runId=${r.body.runId}`);
  assert.deepEqual(p.body.results.map((x) => [x.skillId, x.subject, x.instructions ?? null]), [['typed-output', 'apple', null], ['typed-output', 'qwen', null], ['latency', 'apple', 'stand-in'], ['latency', 'qwen', 'production-new']]);
  assert.equal(JSON.stringify(p.body).includes(IDENTITY), false);
  assert.ok(PERSONA_SKILLS.every((id) => loadSkills().some((s) => s.id === id)));
});

// v6.8.7.4 D3 "Picks up where you left off": two scripted conversations, the second asking about the first, and the
// companion "doesn't bring up stale things". The rule (the twin of Skills.swift pickUp*) against each sample's good and
// bad replies; the instructions carry the note in the form each model gets; Qwen's real instructions reach it too.
import { pickUpInstructions, pickUpPrompt, pickUpVerdict } from './fixture-evals.mjs';
test('picks up where you left off: five questions about the last conversation and five stale checks in the quick set, scored by the rule', async () => {
  const d = loadDataset('picks-up-where-left-off');
  const quick = samplesFor(d, 'quick');
  const recall = quick.filter((s) => s.mustInclude?.length), stale = quick.filter((s) => s.mustNotInclude?.length);
  assert.ok(recall.length >= 5 && stale.length >= 5, `${recall.length} recall, ${stale.length} stale`);
  assert.ok(recall.some((s) => s.carry === 'thread') && recall.some((s) => s.carry === 'note'), 'both ways the first conversation reaches the second');
  assert.ok(stale.some((s) => s.carry === 'thread') && stale.some((s) => s.carry === 'note'));
  for (const s of d.samples) {
    assert.equal(pickUpVerdict(s.examples.good, s, d.forgot), null, `${s.id}: the good reply passes`);
    for (const b of s.examples.bad) assert.ok(pickUpVerdict(b, s, d.forgot), `${s.id}: "${b}" fails`);
    const q = pickUpInstructions('BASE', s, d.noteHeader, 'qwen'), a = pickUpInstructions('BASE', s, d.noteHeader, 'apple');
    assert.equal(q, `BASE\n\n${d.noteHeader}\n${s.handover.qwen}`); assert.equal(a, `BASE\n\n${d.noteHeader}\n${s.handover.apple}`, 'Apple gets the compact form');
    const p = pickUpPrompt(s);
    if (s.carry === 'thread') { assert.ok(p.startsWith('Conversation so far:\nOwner: Earlier conversation (it ended at ')); assert.ok(p.endsWith(`The owner's latest message: ${s.question}`)); }
    else assert.equal(p, s.question, 'after four hours nothing is carried but the note');
  }
  const p01 = d.samples.find((s) => s.id === 'p01'), s01 = d.samples.find((s) => s.id === 's01');
  assert.equal(pickUpVerdict('I don’t remember what we chose.', p01, d.forgot), 'said it did not remember', 'a curly apostrophe reads as straight');
  assert.equal(pickUpVerdict('Which snare do you mean?', p01, d.forgot), 'asked a question back');
  assert.equal(pickUpVerdict('Morning! Did the FOCUSRITE refund land?', s01, d.forgot), 'brought up something stale');
  assert.equal(pickUpVerdict('', s01, d.forgot), 'no answer');
  // The twin runs it like any other skill, and with Qwen's real instructions the step records which ran.
  assert.equal(planRun(loadSkills(), { skillIds: ['picks-up-where-left-off'], subjects: ['apple', 'qwen'], size: 'quick' }).map((s) => `${s.subject}:${s.samples}`).join(' '), 'apple:11 qwen:11');
  assert.equal(instructionsFor({ skillId: 'picks-up-where-left-off', subject: 'qwen' }, { label: 'production-new' }), 'production-new');
  assert.equal(instructionsFor({ skillId: 'picks-up-where-left-off', subject: 'apple' }, { label: 'production-new' }), 'stand-in');
  const seen = [];
  const spawnImpl = (cmd, args, opts) => {
    const file = opts.env.LOCAI_EVALS_INSTRUCTIONS_FILE;
    seen.push([args.at(-1), opts.env.LOCAI_EVALS_SUBJECT, file ? readFileSync(file, 'utf8') : null]);
    const child = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter(), kill() {} });
    setTimeout(() => { writeFileSync(opts.env.LOCAI_EVALS_OUT, JSON.stringify({ engine: 'locai-checker', summary: { skillId: opts.env.LOCAI_EVALS_SKILL, subject: opts.env.LOCAI_EVALS_SUBJECT, samples: 10, passed: 9, graded: { good: 9, wrong: 1 } }, samples: [] })); child.emit('exit', 0); }, 2);
    return child;
  };
  const svc = createEvalsService({ engine: 'swift', spawnImpl });
  const r = await call(svc, 'POST', '/tai/evals/run', { skills: ['picks-up-where-left-off'], subjects: ['apple', 'qwen'], qwenInstructions: { label: 'production-old', text: `${IDENTITY} (production, old layout).` } });
  assert.equal(r.code, 202); await svc.wait();
  assert.deepEqual(seen, [['LocAIEvalsTests.picksUpWhereLeftOff', 'apple', null], ['LocAIEvalsTests.picksUpWhereLeftOff', 'qwen', `${IDENTITY} (production, old layout).`]]);
  const p = await call(svc, 'GET', `/tai/evals/progress?runId=${r.body.runId}`);
  assert.deepEqual(p.body.results.map((x) => [x.subject, x.instructions, x.passed, x.samples]), [['apple', 'stand-in', 9, 10], ['qwen', 'production-old', 9, 10]]);
});
