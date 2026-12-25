// v6.8.8.8 session 8, Gate X1: the one bound on a Music script (media-limits.mjs) is the one the Swift and the page use.
// Swift does not compile here, so it is read as text. No Mac, no clock, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MEDIA_SCRIPT_LIMITS, MEDIA_LAUNCH_LIMITS, MEDIA_FIRST_GRANT_LIMITS, MEDIA_APP_BUNDLES, mediaBudget, mediaPendingLine,
  MEDIA_PLAY_PAGE_DEADLINE_MS, MEDIA_CONTROL_PAGE_DEADLINE_MS, MEDIA_STATE_PAGE_DEADLINE_MS, MEDIA_PLAYING_WAIT } from './media-limits.mjs';

const read = rel => readFileSync(new URL(rel, import.meta.url), 'utf8');
const media = read('./Senses/MediaModule.swift'), runner = read('./Shared/AppleScriptRunner.swift'), commands = read('../../src/utils/tai/mac/commands.ts');
const constant = name => Number(new RegExp(`let ${name} = ([0-9_]+)`).exec(media)?.[1]?.replace(/_/g, ''));
const fn = (src, name) => new RegExp(`func ${name}[\\s\\S]*?\\n\\}\\n`).exec(src)?.[0] ?? '';

test('the Swift constants equal MEDIA_SCRIPT_LIMITS', () => {
  assert.equal(constant('MEDIA_EVENT_TIMEOUT_SECONDS'), MEDIA_SCRIPT_LIMITS.appleEventTimeoutSeconds);
  assert.equal(constant('MEDIA_SCRIPT_DEADLINE_MS'), MEDIA_SCRIPT_LIMITS.deadlineMs);
  assert.equal(constant('MEDIA_KILL_GRACE_MS'), MEDIA_SCRIPT_LIMITS.killGraceMs);
});
test('the Swift launch constants equal MEDIA_LAUNCH_LIMITS (s10Z, F4)', () => {
  assert.equal(constant('MEDIA_LAUNCH_EVENT_TIMEOUT_SECONDS'), MEDIA_LAUNCH_LIMITS.appleEventTimeoutSeconds);
  assert.equal(constant('MEDIA_LAUNCH_DEADLINE_MS'), MEDIA_LAUNCH_LIMITS.deadlineMs);
  assert.ok(Object.isFrozen(MEDIA_LAUNCH_LIMITS));
  assert.ok(MEDIA_LAUNCH_LIMITS.appleEventTimeoutSeconds * 1000 < MEDIA_LAUNCH_LIMITS.deadlineMs, 'the launch Apple Event ends before its child does');
});
test('the launch script is bounded by the launch constant and launches before it asks; a play runs ready( before its script (s10Z, F4)', () => {
  const launch = fn(media, 'mediaLaunchScript');
  assert.match(launch, /with timeout of \\\(seconds\) seconds/);
  assert.match(launch, /launch\\n/);
  assert.match(launch, /end timeout/);
  assert.match(media, /self\.run\(call, app: app, launch: true, \{ mediaLaunchScript\(app: name, seconds: \$0\) \}\)/, 'the launch runs on its own clock');
  const named = media.indexOf('ready(call, app: app, { search(true) })'), script = media.indexOf('musicPlayScript(term: term, kind: kind, seconds: $0, waitSeconds: waitSeconds)', named);
  assert.ok(named > 0 && script > named, 'the named play starts the app first, then runs the play script');
  assert.match(media, /ready\(call, app: app, \{ call\.finish\(\[[^\n]*"launchTimedOut": true/, 'the control play says launchTimedOut when the launch ran out of time');
});
test('the limits are frozen and ordered: an Apple Event ends before the child does', () => {
  assert.ok(Object.isFrozen(MEDIA_SCRIPT_LIMITS));
  assert.ok(MEDIA_SCRIPT_LIMITS.appleEventTimeoutSeconds * 1000 < MEDIA_SCRIPT_LIMITS.deadlineMs);
});
test('boundedScript wraps in `with timeout of N seconds`; the play and control scripts both go through it', () => {
  const bounded = fn(media, 'boundedScript');
  assert.match(bounded, /with timeout of \\\(seconds\) seconds/);
  assert.match(bounded, /end timeout/);
  assert.match(fn(media, 'musicPlayScript'), /return boundedScript\(app: "Music", seconds: seconds, body:/);
  const ctl = fn(media, 'mediaControlScript');
  assert.ok((ctl.match(/boundedScript\(app: name, seconds: seconds,/g) ?? []).length === 2, 'both the plain control and the play press are bounded');
  assert.ok(!/return "tell application/.test(ctl), 'no unbounded one-line tell is left');
});
test('a typed search that finds nothing is widened to the whole library, only when `only` is non-empty', () => {
  const play = fn(media, 'musicPlayScript');
  assert.match(play, /let wider = only\.isEmpty \? "" : "if found is \{\} then set found to \(search library playlist 1 for \\\(t\)\)\\n  "/);
  assert.match(play, /set found to \(search library playlist 1 for \\\(t\)\\\(only\)\)\\n  \\\(wider\)if found is \{\} then return/, 'the wider line follows the typed search and precedes the empty check');
  assert.match(media, /let MUSIC_ONLY[^\n]*" only artists"[^\n]*" only albums"[^\n]*" only songs"/);
  assert.ok(!/MUSIC_ONLY[^\n]*playlist/.test(media.split('\n').find(l => l.startsWith('let MUSIC_ONLY')) ?? ''), 'playlist and unsure have no typed search');
});
test('MediaModule has no serial queue and no in-process runAppleScript; it runs a child osascript and a run is ended by the next command', () => {
  assert.ok(!/DispatchQueue\(label: "locai\.senses\.media"/.test(media));
  assert.ok(!/runAppleScript\(/.test(media));
  assert.match(media, /runOsaScript\(source\(budget\.eventSeconds\), deadlineMs: budget\.deadlineMs, graceMs: MEDIA_KILL_GRACE_MS/);
  assert.equal((media.match(/runOsaScript\(/g) ?? []).length, 1, 'every media script goes through run, the launch too');
  assert.match(media, /private func run\(_ call: BrokerCall[\s\S]*?running\?\.end\("stopped"[\s\S]*?running = mine/, 'a new media command ends the one still running before it takes its place');
  assert.match(media, /if r\.stopped \{ call\.fail\("superseded"/, 'the ended one answers superseded');
  assert.match(media, /var running: OsaRun\?/);
});
test('runOsaScript: /usr/bin/osascript with the one argument "-", the script on standard input, SIGTERM then SIGKILL', () => {
  const run = fn(runner, 'runOsaScript');
  assert.ok(run, 'runOsaScript is found');
  assert.match(run, /URL\(fileURLWithPath: "\/usr\/bin\/osascript"\)/);
  assert.match(run, /\.arguments = \["-"\]/);
  assert.ok(!/arguments[^\n]*source/.test(run), 'no script text in the arguments');
  assert.match(run, /standardInput = input/);
  assert.match(run, /input\.fileHandleForWriting\.write\(contentsOf: Data\(source\.utf8\)\)/);
  assert.match(runner, /proc\.terminate\(\)[\s\S]*kill\(pid, SIGKILL\)/, 'terminate first, SIGKILL after the grace');
  assert.match(runner, /func osaErrorNumber/);
});
test('the page deadline covers the launch, the play and the kill grace of each (s10Z, F4)', () => {
  const whole = MEDIA_LAUNCH_LIMITS.deadlineMs + MEDIA_SCRIPT_LIMITS.deadlineMs + MEDIA_SCRIPT_LIMITS.killGraceMs * 2;
  assert.ok(MEDIA_PLAY_PAGE_DEADLINE_MS > whole, `${MEDIA_PLAY_PAGE_DEADLINE_MS} is not over ${whole}`);
  assert.ok(MEDIA_PLAY_PAGE_DEADLINE_MS > MEDIA_LAUNCH_LIMITS.deadlineMs + MEDIA_SCRIPT_LIMITS.deadlineMs, 'at least the two bounds');
});
test('the page deadline is longer than the whole bound and its kill grace; commands.ts uses it for the play and has no bare 20000', () => {
  assert.ok(MEDIA_PLAY_PAGE_DEADLINE_MS > MEDIA_SCRIPT_LIMITS.deadlineMs + MEDIA_SCRIPT_LIMITS.killGraceMs);
  assert.match(commands, /import \{[^}]*\bMEDIA_PLAY_PAGE_DEADLINE_MS\b[^}]*\} from '[^']*scripts\/tai-native\/media-limits\.mjs'/);
  for (const [op, constantName] of [['control', 'MEDIA_CONTROL_PAGE_DEADLINE_MS'], ['state', 'MEDIA_STATE_PAGE_DEADLINE_MS']]) assert.match(commands.split('\n').find(l => l.includes(`'media', '${op}'`)) ?? '', new RegExp(`deadlineMs: ${constantName} `), op);
  const play = commands.split('\n').find(l => l.includes("'media', 'play'")) ?? '';
  assert.match(play, /deadlineMs: MEDIA_PLAY_PAGE_DEADLINE_MS/);
  assert.ok(!/deadlineMs: 20000/.test(commands));
});

// v6.8.8.9 session 6, Gate M1: the wait for "playing" (usual 3 s; to the end of the play's Apple Event bound when this play started the app) is one set of numbers.
test('MEDIA_PLAYING_WAIT is frozen, the Swift constants equal it, and the longer wait ends inside the play\'s Apple Event bound', () => {
  assert.ok(Object.isFrozen(MEDIA_PLAYING_WAIT));
  assert.equal(constant('MEDIA_PLAYING_WAIT_USUAL_SECONDS'), MEDIA_PLAYING_WAIT.usualSeconds);
  assert.equal(constant('MEDIA_PLAYING_WAIT_AFTER_LAUNCH_SECONDS'), MEDIA_PLAYING_WAIT.afterLaunchSeconds);
  assert.ok(MEDIA_PLAYING_WAIT.afterLaunchSeconds > MEDIA_PLAYING_WAIT.usualSeconds, 'longer after a launch');
  assert.ok(MEDIA_PLAYING_WAIT.afterLaunchSeconds <= MEDIA_SCRIPT_LIMITS.appleEventTimeoutSeconds, 'inside the event bound, so the script ends before the event does');
  assert.equal(MEDIA_PLAYING_WAIT.everySeconds, 0.2); assert.match(fn(media, 'playingWait'), /delay 0\.2/, 'Swift reads every 0.2 s');
  assert.match(media, /launchedMs >= 0 \? MEDIA_PLAYING_WAIT_AFTER_LAUNCH_SECONDS : MEDIA_PLAYING_WAIT_USUAL_SECONDS/, 'the longer wait only when this play started the app');
  assert.match(media, /"playingWaitSeconds": waitSeconds/, 'the answer carries the wait');
});

// v6.8.8.13 s1 (A3): the first script to an app that has not answered this build waits out macOS's question.
test('the first-grant constants, the bundle ids and the pending sentence are the same in Swift', () => {
  assert.equal(constant('MEDIA_FIRST_GRANT_EVENT_TIMEOUT_SECONDS'), MEDIA_FIRST_GRANT_LIMITS.appleEventTimeoutSeconds);
  assert.equal(constant('MEDIA_FIRST_GRANT_DEADLINE_MS'), MEDIA_FIRST_GRANT_LIMITS.deadlineMs);
  const bundles = Object.fromEntries([...(/MEDIA_APP_BUNDLES: \[String: String\] = \[([^\]]*)\]/.exec(media)?.[1] ?? '').matchAll(/"([^"]+)":\s*"([^"]+)"/g)].map(m => [m[1], m[2]]));
  assert.deepEqual(bundles, { ...MEDIA_APP_BUNDLES });
  const line = /func mediaPendingLine\(_ name: String\) -> String \{ "([^"]*)" \}/.exec(media)?.[1];
  assert.equal(line, mediaPendingLine('\\(name)'));
});
test('no media script holds a fixed timeout; each is given its budget by run, and an out-of-time first script says AUTOMATION_PENDING', () => {
  assert.doesNotMatch(media, /with timeout of (\d|\\\(MEDIA)/);
  assert.equal((media.match(/with timeout of \\\(seconds\) seconds/g) ?? []).length, 3, 'launch, play and control, state');
  assert.match(media, /let budget = mediaBudget\(app, confirmed: grants\.confirmed, launch: launch\)/);
  assert.match(media, /if first && \(r\.timedOut \|\| r\.eventTimedOut\) \{ call\.fail\("AUTOMATION_PENDING", mediaPendingLine\(name\), \.denied\)/);
  assert.match(media, /asked: \{ \$0\.text != "0" \}/, 'a closed app\'s "0" never counts as an answer');
});
test('mediaBudget: first until that app answered (the launch too), then the ordinary bounds', () => {
  for (const [app, bundle] of Object.entries(MEDIA_APP_BUNDLES)) {
    for (const launch of [false, true]) {
      assert.deepEqual(mediaBudget(app, [], launch), { first: true, eventSeconds: 30, deadlineMs: 32_000 });
      assert.deepEqual(mediaBudget(app, Object.values(MEDIA_APP_BUNDLES).filter(b => b !== bundle), launch).first, true, 'others say nothing of it');
    }
    assert.deepEqual(mediaBudget(app, [bundle]), { first: false, eventSeconds: 8, deadlineMs: 10_000 });
    assert.deepEqual(mediaBudget(app, new Set([bundle]), true), { first: false, eventSeconds: 12, deadlineMs: 14_000 });
  }
});
test('the budgets are ordered: the event ends before its script, the script before the page, a launch then a play inside the page\'s bound', () => {
  assert.ok(Object.isFrozen(MEDIA_FIRST_GRANT_LIMITS));
  assert.ok(MEDIA_FIRST_GRANT_LIMITS.appleEventTimeoutSeconds * 1000 < MEDIA_FIRST_GRANT_LIMITS.deadlineMs);
  const grace = MEDIA_SCRIPT_LIMITS.killGraceMs, one = MEDIA_FIRST_GRANT_LIMITS.deadlineMs + grace, worst = one + MEDIA_SCRIPT_LIMITS.deadlineMs + grace;
  assert.ok(worst < MEDIA_PLAY_PAGE_DEADLINE_MS, `${worst}`); assert.ok(worst < MEDIA_CONTROL_PAGE_DEADLINE_MS, `${worst}`);
  assert.ok(one < MEDIA_STATE_PAGE_DEADLINE_MS, 'reading the player starts nothing: one script');
});
