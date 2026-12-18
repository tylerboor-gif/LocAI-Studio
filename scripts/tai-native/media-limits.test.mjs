// v6.8.8.8 session 8, Gate X1: the one bound on a Music script (media-limits.mjs) is the one the Swift and the page use.
// Swift does not compile here, so it is read as text. No Mac, no clock, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MEDIA_SCRIPT_LIMITS, MEDIA_LAUNCH_LIMITS, MEDIA_PLAY_PAGE_DEADLINE_MS, MEDIA_PLAYING_WAIT } from './media-limits.mjs';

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
  assert.match(launch, /with timeout of \\\(MEDIA_LAUNCH_EVENT_TIMEOUT_SECONDS\) seconds/);
  assert.match(launch, /launch\\n/);
  assert.match(launch, /end timeout/);
  assert.match(media, /runOsaScript\(mediaLaunchScript\(app: name\), deadlineMs: MEDIA_LAUNCH_DEADLINE_MS, graceMs: MEDIA_KILL_GRACE_MS/, 'the launch runs on its own clock');
  const named = media.indexOf('ready(call, app: app, { search(true) })'), script = media.indexOf('musicPlayScript(term: term, kind: kind, waitSeconds: waitSeconds)', named);
  assert.ok(named > 0 && script > named, 'the named play starts the app first, then runs the play script');
  assert.match(media, /ready\(call, app: app, \{ call\.finish\(\[[^\n]*"launchTimedOut": true/, 'the control play says launchTimedOut when the launch ran out of time');
});
test('the limits are frozen and ordered: an Apple Event ends before the child does', () => {
  assert.ok(Object.isFrozen(MEDIA_SCRIPT_LIMITS));
  assert.ok(MEDIA_SCRIPT_LIMITS.appleEventTimeoutSeconds * 1000 < MEDIA_SCRIPT_LIMITS.deadlineMs);
});
test('boundedScript wraps in `with timeout of N seconds`; the play and control scripts both go through it', () => {
  const bounded = fn(media, 'boundedScript');
  assert.match(bounded, /with timeout of \\\(MEDIA_EVENT_TIMEOUT_SECONDS\) seconds/);
  assert.match(bounded, /end timeout/);
  assert.match(fn(media, 'musicPlayScript'), /return boundedScript\(app: "Music", body:/);
  const ctl = fn(media, 'mediaControlScript');
  assert.ok((ctl.match(/boundedScript\(app: name,/g) ?? []).length === 2, 'both the plain control and the play press are bounded');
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
  assert.match(media, /runOsaScript\(source, deadlineMs: MEDIA_SCRIPT_DEADLINE_MS, graceMs: MEDIA_KILL_GRACE_MS/);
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
  assert.match(commands, /import \{ MEDIA_PLAY_PAGE_DEADLINE_MS \} from '[^']*scripts\/tai-native\/media-limits\.mjs'/);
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
