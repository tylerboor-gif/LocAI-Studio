// v6.8.8.8 session 7 (Gates A and O) — what a turn's tool calls come back in, and the warm slot, the parts that run without a Mac:
//   · O1: build.mjs toolOrderFlags with a stub compiler (the flag only when AppleToolOrder.swift typechecks by itself; LocAI Senses only;
//     reported under `toolOrder`; a wrong spelling never stops the build), buildNative's compile line, the Swift file's own shape (it stands
//     alone, everything unproven is behind `#if LOCAI_TOOL_ORDER`, it answers nil otherwise) and AppleModelModule.swift sending its list
//     (`toolCallOrder`, NSNull when it cannot);
//   · A6: AppleModelModule.swift's decide puts the warm session back whatever the decision's outcome (a `defer` right after takeWarm, no
//     other putWarm in decide) and the prewarm op for a decision finishes only once the session is held;
//   · the stand-ins (rule 22): fixture-senses' language `contentWords` keeps the module's bounds and is in the ledger; fixture-broker's
//     respond carries `toolCallOrder` with a tool session, delivers a two-call batch second first with behave apple-tool-calls-reversed,
//     sends null with apple-no-tool-order, and the app's own askToolsBy (router/commandRead.ts) puts the calls in the model's order.
// Swift itself runs only on a Mac. No clock, no model, nothing real is compiled; the fixture broker runs over its own socket.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { toolOrderFlags, TOOL_ORDER_SOURCE, nativeDirFor, APPS, buildNative, sourceHash } from './build.mjs';
import { createSensesTwins } from './fixture-senses.mjs';
import { NATIVE_OPERATIONS } from './native-operations.mjs';
import { createNativeSupervisor } from './supervisor.mjs';
import { appCode } from '../probe/probes/replay-commands-lib.mjs';
/** A made-up stand-in's instructions (a test input, not model-facing product text). */
const READ_IT = 'Read it.';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SDK27 = ['-D', 'LOCAI_SDK_27'], TARGET = 'arm64-apple-macosx26.0';
const fake = (answer) => { const calls = []; return { calls, run: async (cmd, args, opts) => { calls.push({ cmd, args, opts }); return answer; } }; };
const tmps = [];
after(() => { for (const d of tmps) rmSync(d, { recursive: true, force: true }); });

/* ── build.mjs toolOrderFlags ── */
test('the flag is passed only when AppleToolOrder.swift typechecks by itself, for the same target, with whatever SDK flags the build has (it does not need SDK 27)', async () => {
  for (const sdk of [SDK27, [], ['-sdk', '/x/MacOSX.sdk']]) {
    const ok = fake({ code: 0, stdout: '', stderr: '' }), r = await toolOrderFlags(ROOT, 'senses', sdk, TARGET, ok.run);
    assert.deepEqual(r, { flags: ['-D', 'LOCAI_TOOL_ORDER'], checked: true, compiled: true }, JSON.stringify(sdk)); assert.equal(ok.calls.length, 1, 'one typecheck');
    const { cmd, args } = ok.calls[0];
    assert.equal(cmd, 'xcrun'); assert.equal(args[0], 'swiftc'); assert.ok(args.includes('-typecheck'), 'a typecheck, nothing is built'); assert.ok(args.includes('-parse-as-library'));
    assert.deepEqual(args.filter((a) => a.endsWith('.swift')), [join(nativeDirFor(ROOT), TOOL_ORDER_SOURCE)], 'that file alone');
    assert.equal(args[args.indexOf('LOCAI_TOOL_ORDER') - 1], '-D'); assert.ok(!args.includes('LOCAI_REQUIRED_TOOLS'), 'not the required mode: it stands alone');
    assert.equal(args[args.indexOf('-target') + 1], TARGET, 'for the same target LocAI Senses is built for'); for (let i = 0; i < sdk.length; i++) assert.ok(args.includes(sdk[i]), `${sdk[i]} is passed on`);
  }
  assert.equal(TOOL_ORDER_SOURCE, 'Senses/AppleToolOrder.swift');
});

test('a file that does not typecheck gives no flag and the compiler\'s first error, cut to 300 characters; a failure with no error line is still a failure', async () => {
  const file = join(nativeDirFor(ROOT), TOOL_ORDER_SOURCE);
  const bad = fake({ code: 1, stdout: '', stderr: `${file}:31:22: error: value of type 'LanguageModelSession' has no member 'transcript'\n${file}:32:1: error: another\n` });
  const r = await toolOrderFlags(ROOT, 'senses', SDK27, TARGET, bad.run);
  assert.deepEqual(r.flags, [], 'LocAI Senses is then compiled without it, and still builds'); assert.equal(r.checked, true); assert.equal(r.compiled, false);
  assert.match(r.firstError, /:31:22: error: value of type 'LanguageModelSession' has no member 'transcript'/); assert.doesNotMatch(r.firstError, /another/);
  assert.ok((await toolOrderFlags(ROOT, 'senses', SDK27, TARGET, fake({ code: 1, stdout: '', stderr: `error: ${'x'.repeat(900)}\n` }).run)).firstError.length <= 300);
  const silent = await toolOrderFlags(ROOT, 'senses', SDK27, TARGET, fake({ code: 1, stdout: '', stderr: '' }).run); assert.deepEqual([silent.flags, silent.compiled, silent.firstError], [[], false, null]);
});

test('never for another app (the compiler is not even run), and never when the file is not there', async () => {
  const none = fake({ code: 0, stdout: '', stderr: '' });
  for (const app of ['voice', 'browser', 'shape']) assert.deepEqual(await toolOrderFlags(ROOT, app, SDK27, TARGET, none.run), { flags: [], checked: false }, app);
  const empty = mkdtempSync(join(tmpdir(), 'locai-no-order-')); tmps.push(empty); mkdirSync(join(empty, 'scripts', 'tai-native', 'Senses'), { recursive: true });
  assert.deepEqual(await toolOrderFlags(empty, 'senses', SDK27, TARGET, none.run), { flags: [], checked: false }, 'no file, no check'); assert.equal(none.calls.length, 0, 'the compiler is not run');
});

/* ── buildNative: the flag only on LocAI Senses and only when it compiled ── */
function fakeRoot() {
  const root = mkdtempSync(join(tmpdir(), 'locai-native-to-')); tmps.push(root);
  mkdirSync(join(root, 'scripts'), { recursive: true }); cpSync(join(ROOT, 'scripts', 'tai-native'), join(root, 'scripts', 'tai-native'), { recursive: true });
  writeFileSync(join(root, 'package.json'), JSON.stringify({ version: '6.8.5' }));
  return root;
}
function fakeToolchain({ sdk = '27.2', orderError } = {}) {
  const calls = [];
  const run = async (cmd, args) => {
    calls.push({ cmd, args });
    if (cmd === 'swiftc' && args[0] === '--version') return { code: 0, stdout: 'swift-driver version: 1.127 Apple Swift version 6.3.3\n', stderr: '' };
    if (cmd === 'swiftc') { writeFileSync(args[args.indexOf('-o') + 1], 'binary'); return { code: 0, stdout: '', stderr: '' }; }
    if (cmd === 'xcrun' && orderError && args.includes('-typecheck') && String(args.at(-1)).endsWith('AppleToolOrder.swift')) return { code: 1, stdout: '', stderr: `${orderError}\nnote: elsewhere\n` };
    if (cmd === 'xcrun') return { code: 0, stdout: args[0] === '--show-sdk-version' ? `${sdk}\n` : `${homedir()}/sdk\n`, stderr: '' };
    if (cmd === 'sw_vers') return { code: 0, stdout: args[0] === '-productVersion' ? '27.0.1\n' : '26A1\n', stderr: '' };
    if (cmd === 'security') return { code: 0, stdout: '0 valid identities found\n', stderr: '' };
    if (cmd === 'codesign') return { code: 0, stdout: '', stderr: args[0] === '-dv' ? 'Identifier=x\n' : '' };
    return { code: 1, stdout: '', stderr: 'unexpected' };
  };
  return { calls, run };
}
const hasFlag = (args, flag) => args.some((a, i) => a === '-D' && args[i + 1] === flag);
const compiles = (calls) => calls.filter((c) => c.cmd === 'swiftc' && c.args[0] === '-O');
const typechecksOf = (calls, file) => calls.filter((c) => c.cmd === 'xcrun' && c.args.includes('-typecheck') && String(c.args.at(-1)).endsWith(file));

test('buildNative\'s compile of LocAI Senses includes toolOrder.flags (alone, only when it typechecked), the report says so under toolOrder, and a wrong spelling never stops the build', async () => {
  const ok = fakeToolchain(), prev = process.env.LOCAI_ENABLE_SDK_27; delete process.env.LOCAI_ENABLE_SDK_27;
  try {
    const r1 = await buildNative({ selfRoot: fakeRoot(), run: ok.run, platform: 'darwin', force: true });
    const c1 = compiles(ok.calls), senses = c1.find((c) => c.args.some((a) => a.endsWith('Senses/AppleModelModule.swift'))); assert.ok(senses, 'LocAI Senses is compiled');
    assert.ok(senses.args.some((a) => a.endsWith('Senses/AppleToolOrder.swift')), 'the file is one of its sources'); assert.ok(hasFlag(senses.args, 'LOCAI_TOOL_ORDER'), 'with the flag');
    for (const c of c1.filter((x) => x !== senses)) assert.ok(!hasFlag(c.args, 'LOCAI_TOOL_ORDER'), `${c.args[c.args.indexOf('-module-name') + 1]} does not get the flag`);
    assert.equal(typechecksOf(ok.calls, 'AppleToolOrder.swift').length, 1, 'the file was typechecked first, once');
    assert.deepEqual(r1.apps.senses.toolOrder, { compiled: true }); for (const app of ['voice', 'browser', 'shape']) assert.equal(r1.apps[app].toolOrder, undefined, `${app} reports no tool order`);
    assert.ok(hasFlag(senses.args, 'LOCAI_REQUIRED_TOOLS') && hasFlag(senses.args, 'LOCAI_SDK_27'), 'the required mode keeps its own flags beside it');
    // it does not typecheck: LocAI Senses still builds, without the flag, and the report keeps the first error
    const bad = fakeToolchain({ orderError: `${homedir()}/x/AppleToolOrder.swift:31:22: error: value of type 'LanguageModelSession' has no member 'transcript'` });
    const r2 = await buildNative({ selfRoot: fakeRoot(), run: bad.run, platform: 'darwin', force: true });
    assert.equal(r2.ok, true, 'the build still succeeds'); for (const c of compiles(bad.calls)) assert.ok(!hasFlag(c.args, 'LOCAI_TOOL_ORDER'), 'no compile carries the flag');
    assert.equal(r2.apps.senses.built, true); assert.equal(r2.apps.senses.toolOrder.compiled, false); assert.match(r2.apps.senses.toolOrder.firstError, /error: value of type 'LanguageModelSession' has no member 'transcript'/);
    assert.ok(r2.apps.senses.toolOrder.firstError.includes('~/x/') && !r2.apps.senses.toolOrder.firstError.includes(homedir() + '/'), 'the home folder is scrubbed'); assert.ok(!r2.apps.senses.toolOrder.firstError.includes('note: elsewhere'));
    assert.ok(hasFlag(compiles(bad.calls).find((c) => c.args.some((a) => a.endsWith('Senses/AppleModelModule.swift'))).args, 'LOCAI_REQUIRED_TOOLS'), 'and the required mode is unaffected by the other file\'s failure');
    // an SDK before 27: the tool order does not need SDK 27, so it is still checked and passed
    const old = fakeToolchain({ sdk: '26.5' }), r3 = await buildNative({ selfRoot: fakeRoot(), run: old.run, platform: 'darwin', force: true });
    assert.equal(typechecksOf(old.calls, 'AppleToolOrder.swift').length, 1); assert.ok(hasFlag(compiles(old.calls).find((c) => c.args.some((a) => a.endsWith('Senses/AppleModelModule.swift'))).args, 'LOCAI_TOOL_ORDER'), 'passed with an older SDK'); assert.deepEqual(r3.apps.senses.toolOrder, { compiled: true });
    assert.equal(r3.apps.senses.requiredTools, undefined, 'while the required mode is not checked there');
  } finally { if (prev === undefined) delete process.env.LOCAI_ENABLE_SDK_27; else process.env.LOCAI_ENABLE_SDK_27 = prev; }
});

test('the tool-order file is part of LocAI Senses and its source hash, and of no other app', () => {
  assert.ok(APPS.senses.sources(nativeDirFor(ROOT)).includes(TOOL_ORDER_SOURCE), 'compiled into LocAI Senses with the rest');
  for (const app of ['voice', 'browser', 'shape']) assert.ok(!APPS[app].sources(nativeDirFor(ROOT)).includes(TOOL_ORDER_SOURCE), `${app} does not carry it`);
  const root = fakeRoot(), before = sourceHash(root, 'senses'), voice = sourceHash(root, 'voice');
  writeFileSync(join(root, 'scripts', 'tai-native', TOOL_ORDER_SOURCE), readFileSync(join(root, 'scripts', 'tai-native', TOOL_ORDER_SOURCE), 'utf8') + '\n// changed\n');
  assert.notEqual(sourceHash(root, 'senses'), before, 'a change to the file rebuilds LocAI Senses'); assert.equal(sourceHash(root, 'voice'), voice, 'and only it');
});

/* ── the Swift file's shape ── */
const swiftOf = (rel) => readFileSync(join(nativeDirFor(ROOT), rel), 'utf8');
const codeOf = (swift) => swift.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');

test('AppleToolOrder.swift stands alone, imports only Foundation and FoundationModels, keeps everything unproven behind `#if LOCAI_TOOL_ORDER` and answers nil otherwise', () => {
  const file = join(nativeDirFor(ROOT), TOOL_ORDER_SOURCE); assert.ok(existsSync(file));
  const swift = swiftOf(TOOL_ORDER_SOURCE), code = codeOf(swift);
  assert.deepEqual(swift.match(/^import \w+$/gm), ['import Foundation', 'import FoundationModels'], 'only the system frameworks');
  for (const other of ['AppleDynamicTool', 'AppleConversation', 'AppleToolBroker', 'BrokerCall', 'appleMakeSession', 'appleOptions', 'brokerNowMs', 'AppleRequiredToolState']) assert.ok(!code.includes(other), `${other} is defined elsewhere in LocAI Senses`);
  const guarded = [...code.matchAll(/#if LOCAI_TOOL_ORDER\n([\s\S]*?)(?:#else\n([\s\S]*?))?#endif/g)];
  assert.ok(guarded.length >= 2, 'the helper that says whether it is compiled and the reader of the record each carry the guard'); assert.doesNotMatch(code, /#if (?!LOCAI_TOOL_ORDER\b)/, 'no other condition guards anything');
  const outside = code.replace(/#if LOCAI_TOOL_ORDER[\s\S]*?#endif/g, '');
  // s7B (F4): appleCanonicalJSON is plain Foundation (it compares two arguments as values) and is the one place JSONSerialization is outside the guard
  const canonical = /func appleCanonicalJSON\(_ value: Any\) -> String \{[\s\S]*?\n\}\n/.exec(outside); assert.ok(canonical, 'appleCanonicalJSON is always there'); assert.match(canonical[0], /JSONSerialization/, 'sorted keys, parsed text first');
  assert.doesNotMatch(outside.replace(canonical[0], ''), /transcript|\.toolCalls|toolName|jsonString|JSONSerialization|#available/, 'no unproven spelling outside the guard');
  assert.ok(guarded.some((g) => /session\.transcript/.test(g[1]) && /case \.toolCalls/.test(g[1]) && /toolName/.test(g[1]) && /jsonString/.test(g[1])), 'the record, its tool calls, their names and arguments are inside the guard');
  for (const always of ['func appleToolCallOrderCompiled() -> Bool', 'func appleToolCallOrder(_ session: LanguageModelSession) -> [[String: Any]]?']) assert.ok(outside.includes(always), `${always} is always there (the module calls it whatever the build)`);
  assert.match(outside, /return nil\s*\}/, 'with no guard compiled in, no order is given'); assert.match(code, /func appleToolCallOrderCompiled\(\) -> Bool \{\s*#if LOCAI_TOOL_ORDER\s*return true\s*#else\s*return false\s*#endif\s*\}/, 'and it says so');
  assert.match(code, /case \.prompt: out\.removeAll\(\)/, 'only the last turn\'s calls (after its last prompt)'); assert.match(code, /out\.append\(\["name": call\.toolName, "arguments": args\]\)/, 'each as its name and arguments');
  assert.doesNotMatch(code, /#if LOCAI_SDK_27|LOCAI_REQUIRED_TOOLS/, 'independent of the required mode');
});

test('AppleModelModule.swift sends respond\'s `toolCallOrder` (the session\'s record, NSNull with no tools or no record) in the same finish as its text', () => {
  const swift = swiftOf('Senses/AppleModelModule.swift'), respond = swift.slice(swift.indexOf('case "respond":'), swift.indexOf('case "countTokens":'));
  assert.match(respond, /let toolOrder: Any = conv\.typedTools\.isEmpty \? NSNull\(\) : \(appleToolCallOrder\(conv\.session\) \?\? NSNull\(\)\)/, 'nothing for a session with no tools; NSNull when the record cannot be read');
  assert.equal((respond.match(/"toolCallOrder": toolOrder/g) ?? []).length, 1, 'carried by respond\'s finish, once'); const finish = respond.slice(respond.indexOf('call.finish(["contextAccounting"'));
  assert.match(finish, /"text": text[\s\S]*"guardrails": conv\.permissive \? "permissive-content-transformations" : "default", "toolCallOrder": toolOrder\]/, 'in the same result as the text');
  assert.ok(respond.indexOf('let toolOrder') < respond.indexOf('call.finish(["contextAccounting"'), 'read before the finish');
  for (const op of ['decide', 'prewarm', 'open']) assert.ok(!swift.slice(swift.indexOf(`case "${op}":`), swift.indexOf(`case "${op}":`) + 200).includes('toolCallOrder'), `${op} sends none`);
});

/* ── A6: the warm slot ── */
test('A6 decide: the warm session is put back in a `defer` right after takeWarm, whatever the decision\'s outcome, and decide has no other putWarm', () => {
  const swift = swiftOf('Senses/AppleModelModule.swift'), decide = swift.slice(swift.indexOf('case "decide":'), swift.indexOf('case "respondImage":'));
  const lines = decide.split('\n'), take = lines.findIndex((l) => /let warm = .*self\?\.takeWarm\(instructions, permissive: permissiveDecision\)/.test(l)); assert.ok(take > 0, 'decide takes the held session');
  const rest = lines.slice(take + 1), deferLine = rest.findIndex((l) => l.includes('defer {')); assert.ok(deferLine >= 0, 'a defer follows');
  const between = rest.slice(0, deferLine).join('\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').trim();
  assert.match(between, /^let refill = warm != nil \|\| \(self\?\.warmKnown\(instructions, permissive: permissiveDecision\) \?\? false\)$/, 's7B (F3): right after takeWarm only the refill decision is between them: the session it took, or instructions prewarmed before');
  assert.match(rest[deferLine], /defer \{ if refill \{ self\?\.putWarm\(instructions, permissive: permissiveDecision\) \} \}/, 'a replenishment, whenever one was taken or the instructions were prewarmed before');
  assert.equal((decide.match(/putWarm\(/g) ?? []).length, 1, 'no other putWarm in decide: the old one after a successful decision is gone');
  assert.ok(decide.indexOf('putWarm(') < decide.indexOf('var session = warm ??'), 'it is set before the session is used, so a throw anywhere after still puts one back'); assert.ok(decide.indexOf('defer {') < decide.indexOf('call.finish(["values"'), 'and before the answer');
});

test('A6 prewarm for a decision: the session is held first and the call finishes inside that Task after putWarm, with a return after it (no early finish); a session prewarm and an open session finish as before', () => {
  const swift = swiftOf('Senses/AppleModelModule.swift'), prewarm = swift.slice(swift.indexOf('case "prewarm":'), swift.indexOf('case "close":'));
  const branch = prewarm.slice(prewarm.indexOf('} else if (a["forDecide"] as? Bool) == true'), prewarm.indexOf('} else {\n                appleMakeSession'));
  assert.ok(branch.length > 0, 'the decision branch');
  const task = /Task \{ @MainActor \[weak self\] in self\?\.putWarm\(instr, permissive: mode == "permissive-content-transformations"\); call\.finish\(\["prewarmed": true\]\) \}/.exec(branch);
  assert.ok(task, 'one Task: putWarm, then call.finish, in that order'); assert.ok(branch.indexOf('putWarm(') < branch.indexOf('call.finish(["prewarmed": true])'));
  assert.equal((branch.match(/call\.finish\(/g) ?? []).length, 1, 'the branch finishes once, inside the Task'); assert.match(branch, /call\.finish\(\["prewarmed": true\]\) \}\s*\n\s*return\s*\n/, 'and returns, so the shared finish below does not answer early');
  assert.ok(prewarm.includes('conv.session.prewarm(); conv.prewarmed = true') && /\}\s*\n\s*call\.finish\(\["prewarmed": true\]\)\s*$/.test(prewarm), 'the other two branches still finish after their work, by the shared line');
  assert.ok(branch.indexOf('guard appleGuardrailModes.contains(mode)') < branch.indexOf('Task {'), 'an unknown guardrail mode is refused before anything is held');
});

/* ── the stand-ins (rule 22) ── */
const run = (twin, op, args = {}) => new Promise((resolve) => twin.invoke({ op, args, finish: (v) => resolve({ ok: true, value: v }), fail: (code, message, cls) => resolve({ ok: false, code, message, cls }) }));

test('fixture-senses language contentWords obeys the module\'s bounds (1 to 64 texts of at most 2,000 characters), answers a list of words per text, and the ledger lists the operation', async () => {
  const swift = readFileSync(join(nativeDirFor(ROOT), 'Senses', 'LanguageModule.swift'), 'utf8'), bounds = /texts\.count <= 64, texts\.allSatisfy\(\{ \$0\.count <= 2000 \}/.test(swift); assert.ok(bounds, 'the module\'s own bounds are what this test holds the stand-in to');
  const lang = createSensesTwins({ behave: new Set(), now: () => Date.UTC(2031, 0, 6, 9) }).language;
  const ok = await run(lang, 'contentWords', { texts: ['Morning Mode', 'Yurt Lights On'], language: 'en' }); assert.equal(ok.ok, true); assert.deepEqual(ok.value.words, [['morning', 'mode'], ['yurt', 'lights']], 'one list per text'); assert.equal(ok.value.fixture, true); assert.match(ok.value.tagger, /^apple-nl\/lexical\/en/);
  const many = await run(lang, 'contentWords', { texts: Array.from({ length: 64 }, (_, i) => `text ${i}`) }); assert.equal(many.ok, true); assert.equal(many.value.words.length, 64, '64 is allowed');
  const long = await run(lang, 'contentWords', { texts: ['x'.repeat(2000)] }); assert.equal(long.ok, true, '2,000 characters is allowed');
  for (const [what, args] of [['no texts', { texts: [] }], ['65 texts', { texts: Array.from({ length: 65 }, () => 'a') }], ['2,001 characters', { texts: ['x'.repeat(2001)] }], ['no list', {}], ['a text that is not text', { texts: ['ok', 7] }], ['a string for the list', { texts: 'Morning Mode' }]]) {
    const r = await run(lang, 'contentWords', args); assert.deepEqual([r.ok, r.code, r.cls], [false, 'invalid', 'invalid'], what); assert.match(r.message, /contentWords needs 1–64 texts of up to 2,000 characters\./, what);
  }
  assert.ok(NATIVE_OPERATIONS.language.includes('contentWords'), 'the ledger lists it'); assert.deepEqual(lang.manifest().operations, [...NATIVE_OPERATIONS.language], 'the stand-in\'s manifest is the ledger\'s list, in order (the Swift manifest is held equal by tests/live-session/v6888-s4-gate-w.ts)');
  assert.match(swift, /"operations": \["embed", "identify", "entities", "contentWords"\]/, 'and the module says the same');
  assert.equal((await run(lang, 'nothing', {})).code, 'unknown-op');
});

/* the fixture broker over its own socket, with the app's own askToolsBy as the caller (the seam the command read uses) */
let appBundle = null;
async function brokerSession(behave) {
  const sup = createNativeSupervisor({ selfRoot: ROOT, mode: 'fixture', fixtureArgs: behave.length ? ['--behave', behave.join(',')] : [], backoff: { initialMs: 50, maxMs: 200, resetAfterMs: 60000, maxRestarts: 3, windowMs: 60000 }, helloTimeoutMs: 4000, log: () => {} });
  await sup.ensure('senses'); return sup;
}
const CANCEL = { name: 'timer', args: { action: 'cancel', unit: 'minutes' } }, PAUSE = { name: 'media', args: { action: 'pause', app: 'music' } };
const marker = (...calls) => `A made-up sentence. ${calls.map((c) => `TOOLCALL:${c.name}${JSON.stringify(c.args)}`).join(' ')}`;
async function twoCalls(behave, calls = [CANCEL, PAUSE], tools = null) {
  const sup = await brokerSession(behave); appBundle ??= await appCode(ROOT);
  const decls = tools ?? appBundle.commandTools({ shortcuts: [], browsers: ['Safari'] });
  const raw = []; const invoke = (op, args, o) => sup.invoke('senses', 'appleModel', op, args, { deadlineMs: o.deadlineMs, ...(op === 'respond' ? { onChunk: (c) => { raw.push(c); o.onChunk?.(c); } } : {}) }).then((r) => r.result ?? {});
  try {
    const asked = await appBundle.askToolsBy(marker(...calls), invoke, { maxTokens: 256 })('Read it.', decls);
    const direct = await (async () => { const sid = 'direct-1'; await invoke('open', { sessionId: sid, instructions: READ_IT, tools: decls, toolDeadlineMs: 3000 }, { deadlineMs: 5000 }); try { return await sup.invoke('senses', 'appleModel', 'respond', { sessionId: sid, prompt: marker(...calls), stream: true, temperature: 0, maxTokens: 256 }, { deadlineMs: 5000, onChunk: (c) => { if (c?.type === 'toolCall') sup.invoke('senses', 'appleModel', 'toolResult', { sessionId: sid, callId: c.callId, result: 'Noted.' }, { deadlineMs: 2000 }).catch(() => null); } }); } finally { await invoke('close', { sessionId: sid }, { deadlineMs: 2000 }).catch(() => null); } })();
    return { asked, direct: direct.result, arrival: raw.filter((c) => c?.type === 'toolCall').map((c) => c.name) };
  } finally { await sup.shutdown(); }
}

test('fixture-broker respond: with a tool session its finish carries toolCallOrder, the calls in the order the model made them (name and arguments), and the app\'s askToolsBy returns them in that order, order "model"', async () => {
  const r = await twoCalls([]);
  assert.deepEqual(r.direct.toolCallOrder, [{ name: 'timer', arguments: CANCEL.args }, { name: 'media', arguments: PAUSE.args }], 'the model\'s order, name and arguments');
  assert.deepEqual(r.asked.calls.map((c) => c.name), ['timer', 'media']); assert.equal(r.asked.order, 'model'); assert.deepEqual(r.arrival, ['timer', 'media'], 'delivered in the model\'s order');
});

test('fixture-broker behave apple-tool-calls-reversed: a two-call batch arrives second first, the record keeps the model\'s order, and askToolsBy puts the calls back in the model\'s order', async () => {
  const r = await twoCalls(['apple-tool-calls-reversed']);
  assert.deepEqual(r.arrival, ['media', 'timer'], 'the second call arrived first'); assert.deepEqual(r.direct.toolCallOrder.map((c) => c.name), ['timer', 'media'], 'the record is the model\'s order');
  assert.deepEqual(r.asked.calls.map((c) => c.name), ['timer', 'media'], 'the app\'s asker reorders them'); assert.equal(r.asked.order, 'model');
  const one = await twoCalls(['apple-tool-calls-reversed'], [CANCEL]); assert.deepEqual(one.arrival, ['timer'], 'a single call is as it was'); assert.equal(one.asked.order, null, 'one call has no order to tell');
});

test('fixture-broker behave apple-no-tool-order: toolCallOrder is null (a build without AppleToolOrder), the calls stay in arrival order and askToolsBy says no order; a session with no tools has no key at all', async () => {
  const r = await twoCalls(['apple-tool-calls-reversed', 'apple-no-tool-order']);
  assert.equal(r.direct.toolCallOrder, null, 'sent as null'); assert.ok('toolCallOrder' in r.direct); assert.deepEqual(r.asked.calls.map((c) => c.name), ['media', 'timer'], 'as they arrived'); assert.equal(r.asked.order, null);
  const sup = await brokerSession([]);
  try { await sup.invoke('senses', 'appleModel', 'open', { sessionId: 'plain-1', instructions: READ_IT }, { deadlineMs: 5000 }); const plain = await sup.invoke('senses', 'appleModel', 'respond', { sessionId: 'plain-1', prompt: 'A made-up sentence.', temperature: 0, maxTokens: 64 }, { deadlineMs: 5000 }); assert.ok(!('toolCallOrder' in plain.result), 'a session with no tools: the key is not there'); assert.equal(plain.result.fixture, true); }
  finally { await sup.shutdown(); }
});

/* ══ v6.8.8.8 session 7B (Gate F, F4): the first batch ══ */
test('F4 AppleToolOrder.swift: appleToolCallBatch reads the last `.toolCalls` entry after the last prompt behind the same guard, finds the call by name and canonical arguments, answers nil otherwise; the file still imports only Foundation and FoundationModels', () => {
  const swift = swiftOf(TOOL_ORDER_SOURCE), code = codeOf(swift);
  assert.deepEqual(swift.match(/^import \w+$/gm), ['import Foundation', 'import FoundationModels'], 'still only the system frameworks');
  const fn = code.slice(code.indexOf('func appleToolCallBatch(')); assert.ok(fn.length > 0, 'the function is there');
  assert.match(fn, /func appleToolCallBatch\(_ session: LanguageModelSession\?, name: String, arguments: Any\) -> \(count: Int, index: Int\)\?/);
  const guarded = /#if LOCAI_TOOL_ORDER\n([\s\S]*?)#endif/.exec(fn); assert.ok(guarded, 'behind the guard');
  assert.match(guarded[1], /session\.transcript/); assert.match(guarded[1], /case \.prompt: last = nil/, 'only the last turn\'s batch'); assert.match(guarded[1], /case \.toolCalls\(let calls\)/);
  assert.match(guarded[1], /firstIndex\(where: \{ \$0\.name == name && \$0\.args == want \}\)/, 'the call is found by name and arguments'); assert.match(guarded[1], /return \(count: batch\.count, index: i\)/, 'its batch size and its place');
  assert.match(guarded[1], /appleCanonicalJSON\(\$0\.arguments\.jsonString\)/, 'arguments compared as values, not as text'); assert.match(guarded[1], /appleCanonicalJSON\(arguments\)/);
  assert.match(fn.slice(fn.indexOf('#endif')), /return nil\s*\}/, 'with no guard compiled in, or no match, no batch is given');
  assert.doesNotMatch(code, /#if LOCAI_SDK_27|LOCAI_REQUIRED_TOOLS/, 'independent of the required mode');
});

test('F4 AppleModelModule.swift: the session\'s sink gets batchOf when its tools are opened, and each toolCall chunk carries batchCount and batchIndex from appleToolCallBatch when it can be read', () => {
  const swift = swiftOf('Senses/AppleModelModule.swift');
  const sink = swift.slice(swift.indexOf('final class AppleToolSink'), swift.indexOf('struct AppleDynamicTool')); assert.match(sink, /var batchOf: \(\(String, Any\) -> \(count: Int, index: Int\)\?\)\?/, 'the sink holds a reader of the batch');
  const open = swift.slice(swift.indexOf('case "open":'), swift.indexOf('case "respond":'));
  assert.match(open, /conv\.session = appleMakeSession\([^\n]*\)\n\s*conv\.sink\.batchOf = \{ \[weak conv\] name, args in appleToolCallBatch\(conv\?\.session, name: name, arguments: args\) \}/, 'set at open, right after the session with its tools is made, over that conversation\'s own session (weak)');
  const chunk = swift.slice(swift.indexOf('struct AppleDynamicTool')), body = chunk.slice(0, chunk.indexOf('\n}\n'));
  assert.match(body, /var p = payload\n\s*if let b = sink\.batchOf\?\(payload\["name"\] as\? String \?\? "", payload\["arguments"\] \?\? NSNull\(\)\) \{ p\["batchCount"\] = b\.count; p\["batchIndex"\] = b\.index \}\n\s*sink\.call\?\.chunk\(p\)/, 'the chunk sent is the payload with the batch added when it could be read, else as it was');
  assert.equal((swift.match(/"batchCount"/g) ?? []).length, 1, 'one place adds it'); assert.ok(!swift.slice(swift.indexOf('case "decide":'), swift.indexOf('case "respondImage":')).includes('batchOf'), 'decide has nothing to do with it');
});

test('F4 decide: the warm slot refills also when its instructions were prewarmed before (decideWarmKnown), set by putWarm and read by warmKnown, and not otherwise', () => {
  const swift = swiftOf('Senses/AppleModelModule.swift');
  assert.match(swift, /private var decideWarmKnown: Set<String> = \[\]/, 'every instructions prewarmed since LocAI Senses started');
  const put = swift.slice(swift.indexOf('@MainActor private func putWarm('), swift.indexOf('@MainActor private func takeWarm(')); assert.match(put, /decideWarmKnown\.insert\(key\)/, 'putWarm records the instructions');
  assert.match(swift, /@MainActor private func warmKnown\(_ instructions: String, permissive: Bool\) -> Bool \{ decideWarmKnown\.contains\(warmKey\(instructions, permissive: permissive\)\) \}/, 'warmKnown asks by the same key');
  const take = swift.slice(swift.indexOf('@MainActor private func takeWarm('), swift.indexOf('@MainActor private func warmKnown(')); assert.ok(!take.includes('decideWarmKnown'), 'taking a session does not forget the instructions');
  const decide = swift.slice(swift.indexOf('case "decide":'), swift.indexOf('case "respondImage":'));
  assert.match(decide, /let refill = warm != nil \|\| \(self\?\.warmKnown\(instructions, permissive: permissiveDecision\) \?\? false\)\n\s*defer \{ if refill \{ self\?\.putWarm\(instructions, permissive: permissiveDecision\) \} \}/, 'refill when it took one or when the instructions were prewarmed before');
  assert.ok(decide.indexOf('takeWarm(') < decide.indexOf('let refill'), 'after the take'); assert.equal((decide.match(/putWarm\(/g) ?? []).length, 1);
});

/* the fixture broker's turn: its calls run at once, each chunk carries the batch (rule 22: as Senses sends it) */
async function batchOf(behave, calls = [CANCEL, PAUSE], tools = null) {
  const sup = await brokerSession(behave); appBundle ??= await appCode(ROOT);
  const decls = tools ?? appBundle.commandTools({ shortcuts: [], browsers: ['Safari'] }), sid = 'batch-1', chunks = [];
  try {
    await sup.invoke('senses', 'appleModel', 'open', { sessionId: sid, instructions: READ_IT, tools: decls, toolDeadlineMs: 3000 }, { deadlineMs: 5000 });
    // no call is answered until every call of the turn has arrived: a turn that waited for one answer before the next call would never get here
    let arrived; const allIn = new Promise((res) => { arrived = res; });
    const finished = sup.invoke('senses', 'appleModel', 'respond', { sessionId: sid, prompt: marker(...calls), stream: true, temperature: 0, maxTokens: 256 }, { deadlineMs: 8000, onChunk: (c) => { if (c?.type === 'toolCall') { chunks.push(c); if (chunks.length >= calls.length) arrived(); } } });
    await Promise.race([allIn, finished.then(() => { throw new Error('the turn ended before every call arrived'); })]);
    const arrivedBeforeAnswers = chunks.length;
    for (const c of chunks) await sup.invoke('senses', 'appleModel', 'toolResult', { sessionId: sid, callId: c.callId, result: 'Noted.' }, { deadlineMs: 2000 });
    const result = await finished;
    return { chunks, arrivedBeforeAnswers, result: result.result };
  } finally { await sup.invoke('senses', 'appleModel', 'close', { sessionId: sid }, { deadlineMs: 2000 }).catch(() => null); await sup.shutdown(); }
}
const places = (cs) => cs.map((c) => [c.name, c.batchCount, c.batchIndex]);

test('F4 fixture-broker: a two-call turn runs at once (both calls arrive before either is answered), each chunk with batchCount 2 and batchIndex in the model\'s order', async () => {
  const r = await batchOf([]); assert.equal(r.arrivedBeforeAnswers, 2, 'both calls arrived with no answer given');
  assert.deepEqual(places(r.chunks), [['timer', 2, 0], ['media', 2, 1]]);
  assert.deepEqual(r.result.toolCallOrder.map((c) => c.name), ['timer', 'media']);
  const one = await batchOf([], [CANCEL]); assert.deepEqual(places(one.chunks), [['timer', 1, 0]], 'one call is a batch of one');
});

test('F4 fixture-broker with apple-tool-calls-reversed: the second call arrives first, and each call still carries its place in the model\'s order', async () => {
  const r = await batchOf(['apple-tool-calls-reversed']); assert.equal(r.arrivedBeforeAnswers, 2);
  assert.deepEqual(places(r.chunks), [['media', 2, 1], ['timer', 2, 0]], 'arrival reversed, the indexes the model\'s'); assert.deepEqual(r.result.toolCallOrder.map((c) => c.name), ['timer', 'media']);
});

test('F4 fixture-broker with apple-no-tool-batch (a build or OS that cannot read the record): the calls still run at once and no chunk carries batchCount or batchIndex; apple-no-tool-order sends none either', async () => {
  for (const behave of [['apple-no-tool-batch'], ['apple-no-tool-order']]) {
    const r = await batchOf(behave); assert.equal(r.arrivedBeforeAnswers, 2, behave[0]); assert.deepEqual(r.chunks.map((c) => c.name), ['timer', 'media']);
    for (const c of r.chunks) assert.ok(!('batchCount' in c) && !('batchIndex' in c), `${behave[0]}: no batch on ${c.name}`);
  }
});

test('F4 the app\'s askToolsBy over the broker: with the batch known a firstBatch read ends with both calls in the model\'s order and firstBatchMs set, even with the second arriving first; with none known it reads the calls it got and sets no firstBatchMs', async () => {
  for (const [behave, known] of [[[], true], [['apple-tool-calls-reversed'], true], [['apple-no-tool-batch'], false]]) {
    const sup = await brokerSession(behave); appBundle ??= await appCode(ROOT);
    const decls = appBundle.commandTools({ shortcuts: [], browsers: ['Safari'] }), invoke = (op, args, o) => sup.invoke('senses', 'appleModel', op, args, { deadlineMs: o.deadlineMs, ...(o.onChunk ? { onChunk: o.onChunk } : {}) }).then((r) => r.result ?? {});
    try {
      const a = await appBundle.askToolsBy(marker(CANCEL, PAUSE), invoke, { maxTokens: 256 })('Read it.', decls, undefined, { firstBatch: true });
      const arrival = behave.includes('apple-tool-calls-reversed') ? ['media', 'timer'] : ['timer', 'media'], inOrder = known ? [...a.calls].sort((x, y) => x.batchIndex - y.batchIndex) : a.calls;
      assert.deepEqual(a.calls.map((c) => c.name), arrival, `${behave.join() || 'plain'}: as they arrived (the app's readCommand puts a known batch in its index order)`); assert.deepEqual(inOrder.map((c) => c.name), known ? ['timer', 'media'] : arrival); assert.equal(Number.isFinite(a.firstBatchMs), known, 'firstBatchMs only when the batch was known'); assert.equal(a.endedAtBatch, known, 'the read ended at the batch only when it was known');
      if (known) assert.deepEqual(inOrder.map((c) => [c.batchCount, c.batchIndex]), [[2, 0], [2, 1]], 'each call carries its place');
    } finally { await sup.shutdown(); }
  }
});
