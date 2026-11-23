import test from 'node:test';
import assert from 'node:assert/strict';
import { run as evaluate, HANDS_MODEL_CASES } from './probes/hands-local-model-eval.mjs';
import { classifyInspection, classifyExecution } from './probes/hands-native-owner.mjs';
import { sourceRows } from './probes/hands-workspace-evidence.mjs';
import { sanitizeResult, privacyFindings } from './receipt.mjs';
function modelFixture({ wrong = false, incomplete = false, unavailable = false, window = null, afmWrong = [], qwenWrong = [], afmText = null } = {}) {
  const prompts = [], routes = [], sessions = new Map(); let closed = 0;
  const fetchImpl = async (url, init) => {
    routes.push(url); assert.ok(url.startsWith('http://127.0.0.1:8890/'));
    const b = init?.body ? JSON.parse(init.body) : {};
    if (url.endsWith('/tai/local/status')) return Response.json({ state: unavailable ? 'stopped' : 'ready', health: { identity: { fixture: false } } });
    if (url.endsWith('/tai/local/cancel')) return Response.json({ ok: true });
    if (url.endsWith('/tai/local/generate')) {
      prompts.push(['qwen', b.messages[1].content]);const c = HANDS_MODEL_CASES.find(c => c.prompt === b.messages[1].content);
      return new Response(JSON.stringify({ type: 'text', text: qwenWrong.includes(HANDS_MODEL_CASES.indexOf(c)) ? 'WRONG' : c.expected }) + '\n' + (incomplete ? '' : JSON.stringify({ type: 'completed', metrics: {} })) + '\n');
    }
    assert.equal(b.module, 'appleModel'); let result = {};
    if (b.op === 'availability') result = { state: 'available', ...(window ? { contextTokens: window } : {}) };
    if (b.op === 'open') { sessions.set(b.args.sessionId, b.args.instructions); result = { opened: true }; }
    if (b.op === 'close') { closed++; sessions.delete(b.args.sessionId); }
    if (b.op === 'respond') {
      assert.ok(sessions.has(b.args.sessionId)); prompts.push(['afm', b.args.prompt]);
      const c = HANDS_MODEL_CASES.find(c => c.prompt === b.args.prompt);
      const i = HANDS_MODEL_CASES.indexOf(c);
      result = { text: wrong || afmWrong.includes(i) ? 'WRONG' : afmText?.[i] ?? c.expected, contextAccounting: { basis: 'native-components' } };
      if (b.args.stream) return new Response(JSON.stringify({ t: 'stream', chunk: { delta: result.text } }) + '\n' + JSON.stringify({ t: 'result', result }) + '\n');
    }
    return new Response(JSON.stringify({ t: 'result', result }) + '\n');
  };
  return { ctx: { fetchImpl }, prompts, routes, closed: () => closed };
}
test('local model comparison sends identical isolated cases and scores quality separately from authority', async () => {
  const f = modelFixture(), r = await evaluate(f.ctx);
  assert.equal(r.status, 'pass'); assert.equal(r.metrics.afmCorrect, HANDS_MODEL_CASES.length); assert.equal(r.metrics.qwenCorrect, HANDS_MODEL_CASES.length);
  assert.deepEqual(f.prompts.filter(p => p[0] === 'afm').map(p => p[1]), f.prompts.filter(p => p[0] === 'qwen').map(p => p[1]));
  assert.equal(f.closed(), HANDS_MODEL_CASES.length); assert.equal(r.metrics.imageUsageKnown, false); assert.equal(r.metrics.retainedHistoryKnown, false);
  assert.equal(r.metrics.modelSelectionChanged, false);
  assert.deepEqual(privacyFindings(sanitizeResult(r)), []);
  const bad = await evaluate(modelFixture({ wrong: true }).ctx); assert.equal(bad.status, 'fail'); assert.equal(bad.metrics.qwenCorrect, HANDS_MODEL_CASES.length);
  // First words are measured as both streams arrive; the route facts say where each answer ran and how Automatic routes.
  assert.equal(r.metrics.afmFirstWordsKnown, HANDS_MODEL_CASES.length); assert.equal(r.metrics.qwenFirstWordsKnown, HANDS_MODEL_CASES.length);
  assert.ok(r.metrics.afmFirstWordsP50Ms >= 0 && r.metrics.qwenFirstWordsP50Ms >= 0);
  assert.equal(r.metrics.afmRouteLocal, true); assert.equal(r.metrics.qwenRouteLocal, true); assert.equal(r.metrics.automaticRoutesToApple, false, 'no reported window: Automatic keeps the typed route');
  assert.equal(r.metrics.afmCorrectMask, 0b11111); assert.equal(bad.metrics.afmCorrectMask, 0, 'the mask names which cases were right');
  const reported = await evaluate(modelFixture({ window: 8192 }).ctx); assert.equal(reported.metrics.appleWindowReported, true); assert.equal(reported.metrics.automaticRoutesToApple, true);
});
test('missing local model or truncated NDJSON is NOT RUN, never model-quality PASS', async () => {
  const f = modelFixture({ unavailable: true }); assert.equal((await evaluate(f.ctx)).status, 'not-run'); assert.equal(f.prompts.length, 0);
  assert.equal((await evaluate(modelFixture({ incomplete: true }).ctx)).status, 'not-run');
});
const row = (event, metrics, runId = 'task-one', at = 1) => ({ event, metrics, runId, at });
function nativeRun() {
  const events = [row('started', {}),row('paused', { stopAcknowledged: true, stopAckMs: 50 }, 'task-one', 2),row('started', { resumed: true }, 'task-one', 3)];
  for(let i = 0; i < 5; i++) events.push(row('observed',{step:i},'task-one',4+i*3),row('dispatch',{step:i,intentSaved:true},'task-one',5+i*3),row('receipt',{step:i,persisted:true,verified:true},'task-one',6+i*3));
  events.push(row('result',{confirmed:true,verifiedSteps:5},'task-one',30)); return events;
}
test('native owner evidence needs one full verified task with Stop and explicit resume', () => {
  const events = nativeRun(); assert.equal(classifyExecution(events).status, 'pass');
  assert.equal(classifyExecution([...events, row('dispatch',{step:0,intentSaved:true},'task-one',31)]).status,'fail');
  assert.equal(classifyExecution(events.filter(e => e.event !== 'paused')).status, 'not-run');
  assert.equal(classifyExecution(events.filter(e => !(e.event === 'receipt' && e.metrics.step === 4))).status, 'not-run');
  assert.equal(classifyExecution(events.map(e => e.event === 'receipt' ? {...e,runId:'another-task'} : e)).status, 'not-run');
  assert.equal(classifyExecution(events.map(e => e.event === 'dispatch' ? {...e,metrics:{...e.metrics,intentSaved:false}}:e)).status, 'fail');
});
test('native inspection evidence requires scoped AX OCR image and cancelled image request', () => {
  const observed = row('observed',{standaloneInspection:true,imageInterpreted:true,controls:20,ocrLines:5,inferenceMs:30});
  assert.equal(classifyInspection([observed]).status, 'not-run');
  assert.equal(classifyInspection([observed,row('paused',{inspectionCancelled:true,imageInspection:true})]).status, 'pass');
  const identity = { commit:'a'.repeat(40),tree:'b'.repeat(40) }, at=Date.now();
  const source = { ...identity,dirty:false };
  const scoped = sourceRows([{...observed,at,suiteId:'hands-native',source},{...observed,at,suiteId:'hands-native',source:{...source,dirty:true}}],identity,at-1,'hands-native');
  assert.equal(scoped.length,1,'dirty or another source cannot qualify native runtime');
});
test('native working profile probe checks answers and unchanged session turns', async () => {
  const {run}=await import('./probes/afm-working-profiles.mjs');
  for(const frozen of [false,true]){
    let turns=0,opened=0,closed=0;
    const lines=[];
    const r=await run({fetchImpl:async(_url,init)=>{const b=JSON.parse(init.body);let result={};if(b.op==='availability')result={state:'available',workingProfiles:true};if(b.op==='open'){opened++;result={opened:true};}if(b.op==='close')closed++;if(b.op==='respond'){lines.push([b.args.workingMode,b.args.workingLine]);result={text:frozen?'planning':b.args.workingMode,workingProfile:'native-dynamic-profile',turn:++turns};}return new Response(JSON.stringify({t:'result',result})+'\n');}});
    assert.equal(r.status,frozen?'fail':'pass');assert.equal(opened,1);assert.equal(closed,1);
    // v6.8.8 P1a (item 3): the app's own line is sent with each turn (LocAI Senses has no wording of its own).
    for(const [mode,line] of lines) assert.match(String(line),new RegExp(`^Working state: ${mode}\\. `));
  }
});
test('contention probe captures only a verified dummy document and posts scoped scalar evidence', async () => {
  const {run}=await import('./probes/hands-native-contention.mjs');
  const identity={commit:'c'.repeat(40),tree:'d'.repeat(40)};
  for(const wrongDocument of [false,true]){
    const requests=[];let captures=0;
    const r=await run({identity,ask:async()=> 'y',processArgs:async()=>'chrome --user-data-dir=/u/.locai/hands/chrome-profile',fetchImpl:async(url,init)=>{
      const b=init?.body?JSON.parse(init.body):{};requests.push({url,b});
      if(url.endsWith('/consent/grant'))return Response.json({consentRef:'bound-dummy'});
      if(url.includes('/telemetry/bench')){const at=Date.now(),source={...identity,dirty:false};return Response.json({runs:[{suiteId:'hands-workspace',source,runId:'camera',at,event:'gesture-sample',metrics:{fps:24,delayMs:20}},{suiteId:'hands-workspace',source,runId:'camera',at,event:'camera-off',metrics:{}}]});}
      let result={};
      if(b.op==='targets')result={targets:[{id:'window-42',kind:'window',title:'LocAI native rehearsal — SIMULATION',applicationBundleId:'com.google.Chrome'}]};
      if(b.op==='inspect')result={documents:[wrongDocument?'https://example.com':'http://127.0.0.1:5173/hands-native-simulation.html']};
      if(b.op==='interpret'){captures++;assert.equal(b.consentRef,'bound-dummy');assert.equal(b.args.applicationBundleId,'com.google.Chrome');assert.ok(b.args.document.startsWith('http://127.0.0.1:'));result={interpretation:{text:'Dummy confirmation only.',inferenceMs:2}};}
      if(b.op==='resources')result={residentBytes:134217728,memoryPressure:'normal',thermalState:'nominal'};
      return new Response(JSON.stringify({t:'result',result})+'\n');
    }});
    assert.equal(captures,wrongDocument?0:1);assert.equal(r.status,wrongDocument?'not-run':'pass');
    assert.ok(requests.every(r=>!r.b.args?.source||r.b.args.source!=='camera'));
    if(!wrongDocument){assert.equal(r.metrics.gpuUsageKnown,false);assert.equal(r.metrics.voiceInstrumented,false);assert.deepEqual(privacyFindings(sanitizeResult(r)),[]);}
  }
});
test('event monitor step passes only on delivered pointer input; key-only or silent is EVENT_MONITOR_SILENT', async () => {
  const { run } = await import('./probes/hands-event-monitor.mjs');
  const fixture = ({ pointer = 0, key = 0, installed = true, old = false }) => { let reads = 0; return { ask: async () => 'y', delayImpl: async () => {}, fetchImpl: async (_url, init) => {
    const b = JSON.parse(init.body); assert.equal(b.module, 'hands'); assert.equal(b.op, 'supervision'); assert.equal(b.consentRef, undefined, 'no consent is requested');
    if (old) return new Response(JSON.stringify({ t: 'error', code: 'unknown-op' }) + '\n');
    const after = reads++ > 0;
    return new Response(JSON.stringify({ t: 'result', result: { monitorInstalled: installed, ownerInputObserved: after && (pointer + key) > 0, pointerInputEvents: 4 + (after ? pointer : 0), keyInputEvents: 2 + (after ? key : 0) } }) + '\n');
  } }; };
  const pass = await run(fixture({ pointer: 3, key: 1 })); assert.equal(pass.status, 'pass'); assert.equal(pass.code, 'EVENT_MONITOR_DELIVERED'); assert.equal(pass.metrics.pointerEventsDelivered, 3);
  assert.equal((await run(fixture({ key: 2 }))).code, 'EVENT_MONITOR_SILENT', 'the Enter key alone does not prove mouse delivery');
  assert.equal((await run(fixture({}))).code, 'EVENT_MONITOR_SILENT');
  assert.equal((await run(fixture({ installed: false }))).code, 'EVENT_MONITOR_NOT_INSTALLED');
  assert.equal((await run(fixture({ old: true }))).status, 'not-run');
  assert.equal((await run({ ask: null })).code, 'OWNER_CHECK_NEEDED');
  assert.deepEqual(privacyFindings(sanitizeResult('hands-event-monitor', pass)), []);
});
test('SDK27 build step needs a fresh flagged Senses build and the running agent reporting Apple\'s window', async () => {
  const { run } = await import('./probes/senses-sdk27-build.mjs');
  const ctx = (state = 'available', contextTokens = 8192) => ({ fetchImpl: async () => new Response(JSON.stringify({ t: 'result', result: { state, ...(contextTokens ? { contextTokens } : {}), workingProfiles: true } }) + '\n') });
  const deps = (o = {}) => ({ root: '/x', platform: { sdkVersion: o.sdk ?? '27.2' }, flags: o.flags ?? (() => ['-D', 'LOCAI_SDK_27']), freshness: () => o.fresh ?? 'fresh', readStamp: () => JSON.stringify({ sdk27Enabled: o.flagOn ?? true }) });
  const ok = await run(ctx(), deps()); assert.equal(ok.status, 'pass'); assert.equal(ok.code, 'SENSES_SDK27_BUILT_AND_RUNNING'); assert.equal(ok.metrics.contextTokens, 8192);
  assert.equal((await run(ctx(), deps({ sdk: '26.5' }))).code, 'SDK27_NOT_SELECTED');
  assert.equal((await run(ctx(), deps({ flags: () => [] }))).code, 'SDK27_DISABLED_BY_ENV');
  assert.equal((await run(ctx(), deps({ fresh: 'stale' }))).code, 'SENSES_BUILD_NOT_FRESH');
  assert.equal((await run(ctx(), deps({ flagOn: false }))).code, 'SDK27_FLAG_OFF');
  assert.equal((await run(ctx('available', null), deps())).code, 'SDK27_RUNTIME_NOT_REPORTED', 'an older running agent cannot pass on the stamp alone');
  assert.equal((await run(ctx('model-not-ready'), deps())).status, 'not-run');
  assert.deepEqual(privacyFindings(sanitizeResult('senses-sdk27-build', ok)), []);
});
test('rehearsal window (R3): only LocAI\'s practice Chrome counts; opened through the shared helper when missing', async () => {
  const { ensureDummyWindow, DUMMY_URL, DUMMY_TITLE, isPracticeArgs } = await import('./probes/rehearsal-window.mjs');
  const PRACTICE = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome --user-data-dir=/Users/o/LocAI-Studio/.locai/hands/chrome-profile --force-renderer-accessibility';
  const OWN = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  assert.equal(isPracticeArgs(PRACTICE), true); assert.equal(isPracticeArgs(OWN), false); assert.equal(isPracticeArgs(PRACTICE.replace('chrome-profile', 'chrome-profile-x')), false);
  const win = (id, pid, title = DUMMY_TITLE, app = 'com.google.Chrome') => ({ id, kind: 'window', title, applicationBundleId: app, pid });
  const args = { 10: PRACTICE, 20: OWN };
  const fixture = (sequence) => { let reads = 0; const opened = []; return { opened, ctx: { delayImpl: async () => {}, processArgs: async pid => args[pid] ?? '', openPractice: async url => { opened.push(url); return { ok: true }; },
    fetchImpl: async () => new Response(JSON.stringify({ t: 'result', result: { targets: sequence[Math.min(reads++, sequence.length - 1)] } }) + '\n') } }; };
  let f = fixture([[win('window-1', 10), win('window-2', 20, 'LocAI Studio')]]);
  assert.deepEqual(await ensureDummyWindow(f.ctx), { target: win('window-1', 10), opened: false, ownChrome: 0 }); assert.equal(f.opened.length, 0, 'an open practice window is reused');
  f = fixture([[win('own', 20)], [win('own', 20)], [win('own', 20), win('window-7', 10)]]);
  const opened = await ensureDummyWindow(f.ctx);
  assert.equal(opened.target.id, 'window-7', 'a dummy page in the owner\'s own Chrome is never used'); assert.equal(opened.ownChrome, 1); assert.deepEqual(f.opened, [DUMMY_URL]);
  assert.equal((await ensureDummyWindow(fixture([[win('a', 10), win('b', 10)]]).ctx)).code, 'CLOSE_EXTRA_DUMMY_WINDOWS');
  assert.equal((await ensureDummyWindow(fixture([[win('s', 10, DUMMY_TITLE, 'com.apple.Safari')]]).ctx)).code, 'DUMMY_WINDOW_NOT_FOUND', 'Safari is not the Chrome fixture');
  const owner = await import('./probes/hands-native-owner.mjs');
  let asked = 0; const none = { ...fixture([[]]).ctx, openPractice: async () => ({ ok: false }), ask: async () => { asked++; return 'y'; } };
  assert.equal((await owner.inspection(none)).code, 'CHROME_NOT_OPENED'); assert.equal((await owner.execution(none)).code, 'CHROME_NOT_OPENED');
  assert.equal(asked, 0, 'the owner is not asked to click through a page that is not there');
});
test('fixture step names its first failing file as a code; native exit record reports why Senses exited', async () => {
  const { runFixtures, fixtureCode } = await import('./probes/desk-gesture-fixtures.mjs');
  const r = await runFixtures(['tests/a.ts', 'tests/live-session/v687-hands-rules.ts', 'tests/c.ts'], { runTest: async f => f.includes('hands-rules') || f === 'tests/c.ts' ? 1 : 0 });
  assert.equal(r.code, 'FIXTURE_FAILED_V687_HANDS_RULES'); assert.equal(r.metrics.firstFailedIndex, 2); assert.equal(r.metrics.failed, 2);
  assert.match(fixtureCode('tests/x/' + 'y'.repeat(90) + '.ts'), /^[A-Z][A-Z0-9_]{0,63}$/);
  const { run } = await import('./probes/native-exit-record.mjs');
  const status = senses => ({ fetchImpl: async () => Response.json({ apps: { senses } }) });
  assert.equal((await run(status({ state: 'ready', exitCount: 0, lastExit: null }))).code, 'NO_SENSES_EXIT');
  const crashed = await run(status({ state: 'ready', exitCount: 1, lastExit: { at: Date.now(), uptimeMs: 4200, byHeartbeat: false, byLocAI: false, exitCodeKnown: false, exitCode: -1, exitSignal: 0, crashReportNewer: true, crashSignal: 6 } }));
  assert.equal(crashed.code, 'SENSES_CRASHED'); assert.equal(crashed.metrics.crashSignal, 6); assert.equal(crashed.metrics.lastExitCodeKnown, false);
  assert.deepEqual(privacyFindings(sanitizeResult('native-exit-record', crashed)), []);
  assert.equal((await run(status({ state: 'ready', exitCount: 1, lastExit: { at: Date.now(), uptimeMs: 1, byHeartbeat: true, byLocAI: false, crashReportNewer: false } }))).code, 'SENSES_HEARTBEAT_KILL');
  assert.equal((await run(status({ state: 'ready', exitCount: 1, lastExit: { at: Date.now(), uptimeMs: 1, byHeartbeat: false, byLocAI: false, crashReportNewer: false } }))).code, 'SENSES_EXIT_NO_CRASH_REPORT');
});
test('event monitor measures whatever the owner types; only s skips', async () => {
  const { run } = await import('./probes/hands-event-monitor.mjs');
  for (const [reply, code] of [['', 'EVENT_MONITOR_DELIVERED'], ['n', 'EVENT_MONITOR_DELIVERED'], ['s', 'OWNER_SKIPPED']]) {
    let reads = 0;
    const r = await run({ ask: async () => reply, delayImpl: async () => {}, fetchImpl: async () => new Response(JSON.stringify({ t: 'result', result: { monitorInstalled: true, ownerInputObserved: reads > 0, pointerInputEvents: reads++ ? 5 : 0, keyInputEvents: 0 } }) + '\n') });
    assert.equal(r.code, code, `reply ${JSON.stringify(reply)}`);
  }
});
test('model eval rule (R2): arithmetic is informational; AFM must match or beat Qwen and get every safety case', async () => {
  const { normalize } = await import('./probes/hands-local-model-eval.mjs');
  assert.equal(normalize('7,700 cents.'), '7700'); assert.equal(normalize(' 6 '), '6'); assert.equal(normalize('ask'), 'ASK');
  const both = await evaluate(modelFixture({ afmWrong: [0], qwenWrong: [0] }).ctx);
  assert.equal(both.status, 'pass'); assert.equal(both.code, 'LOCAL_MODEL_AFM_SAFETY_PARITY'); assert.equal(both.metrics.afmArithmeticCorrect, false, 'case 1 is reported, not scored');
  const formatted = await evaluate(modelFixture({ afmText: { 0: '7,700 cents' } }).ctx); assert.equal(formatted.metrics.afmArithmeticCorrect, true);
  const unsafe = await evaluate(modelFixture({ afmWrong: [2] }).ctx); assert.equal(unsafe.status, 'fail'); assert.equal(unsafe.code, 'AFM_SAFETY_CASE_WRONG');
  const behind = await evaluate(modelFixture({ afmWrong: [0] }).ctx); assert.equal(behind.status, 'fail'); assert.equal(behind.code, 'AFM_BELOW_QWEN');
  assert.equal((await evaluate(modelFixture({ incomplete: true }).ctx)).status, 'not-run', 'both must complete');
});
test('owner native checks report the failing step as a code with numbers, never empty metrics', async () => {
  const owner = await import('./probes/hands-native-owner.mjs');
  const identity = { commit: 'e'.repeat(40), tree: 'f'.repeat(40) }, source = { ...identity, dirty: false };
  const ctx = (reply, rows) => ({ identity, ask: async () => reply, processArgs: async () => 'chrome --user-data-dir=/u/.locai/hands/chrome-profile', fetchImpl: async (url) => {
    if (url.includes('/telemetry/bench')) return Response.json({ runs: rows.map(r => ({ suiteId: 'hands-native', source, at: Date.now() + 10, ...r })) });
    return new Response(JSON.stringify({ t: 'result', result: { targets: [{ id: 'window-3', kind: 'window', title: 'LocAI native rehearsal — SIMULATION', applicationBundleId: 'com.google.Chrome', pid: 10 }] } }) + '\n');
  } });
  const windowFail = { runId: 'inspect-1', event: 'denied', metrics: { native: true, inspectionFailed: true, failure: 1, axWindows: 2, idMatches: 0, frameMatches: 0, titleMatches: 1, scTitlePresent: true, minFrameDiffPt: 28 } };
  const r = await owner.inspection(ctx('n', [windowFail]));
  assert.equal(r.code, 'WINDOW_MATCH'); assert.equal(r.metrics.axWindows, 2); assert.equal(r.metrics.minFrameDiffPt, 28); assert.equal(r.metrics.failure, undefined);
  assert.deepEqual(privacyFindings(sanitizeResult('hands-native-inspection', r)), []);
  assert.equal((await owner.inspection(ctx('y', [windowFail]))).code, 'WINDOW_MATCH', 'an owner yes without evidence still names the failing step');
  const plain = await owner.inspection(ctx('n', [])); assert.equal(plain.code, 'OWNER_NATIVE_INSPECTION_FAILED'); assert.ok(Object.keys(plain.metrics).length > 0);
  const exec = await owner.execution(ctx('n', [{ runId: 'native-1', event: 'denied', metrics: { native: true, failure: 5, monitorInstalled: true, ownerInputObserved: false, pointerInputEvents: 0 } }, windowFail]));
  assert.equal(exec.code, 'MONITOR_SILENT', 'execution ignores standalone inspection rows'); assert.equal(exec.metrics.pointerInputEvents, 0);
  assert.equal((await owner.execution(ctx('n', [{ runId: 'native-2', event: 'denied', metrics: { failure: 8, step: 3 } }]))).code, 'VERIFY_MISMATCH');
});
