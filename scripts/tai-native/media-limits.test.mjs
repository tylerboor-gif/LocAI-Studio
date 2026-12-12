// v6.8.8.8 session 8, Gate X1: the one bound on a Music script (media-limits.mjs) is the one the Swift and the page use.
// Swift does not compile here, so it is read as text. No Mac, no clock, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MEDIA_SCRIPT_LIMITS, MEDIA_PLAY_PAGE_DEADLINE_MS } from './media-limits.mjs';

const read = rel => readFileSync(new URL(rel, import.meta.url), 'utf8');
const media = read('./Senses/MediaModule.swift'), runner = read('./Shared/AppleScriptRunner.swift'), commands = read('../../src/utils/tai/mac/commands.ts');
const constant = name => Number(new RegExp(`let ${name} = ([0-9_]+)`).exec(media)?.[1]?.replace(/_/g, ''));
const fn = (src, name) => new RegExp(`func ${name}[\\s\\S]*?\\n\\}\\n`).exec(src)?.[0] ?? '';

test('the Swift constants equal MEDIA_SCRIPT_LIMITS', () => {
  assert.equal(constant('MEDIA_EVENT_TIMEOUT_SECONDS'), MEDIA_SCRIPT_LIMITS.appleEventTimeoutSeconds);
  assert.equal(constant('MEDIA_SCRIPT_DEADLINE_MS'), MEDIA_SCRIPT_LIMITS.deadlineMs);
  assert.equal(constant('MEDIA_KILL_GRACE_MS'), MEDIA_SCRIPT_LIMITS.killGraceMs);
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
test('the page deadline is longer than the whole bound and its kill grace; commands.ts uses it for the play and has no bare 20000', () => {
  assert.ok(MEDIA_PLAY_PAGE_DEADLINE_MS > MEDIA_SCRIPT_LIMITS.deadlineMs + MEDIA_SCRIPT_LIMITS.killGraceMs);
  assert.match(commands, /import \{ MEDIA_PLAY_PAGE_DEADLINE_MS \} from '[^']*scripts\/tai-native\/media-limits\.mjs'/);
  const play = commands.split('\n').find(l => l.includes("'media', 'play'")) ?? '';
  assert.match(play, /deadlineMs: MEDIA_PLAY_PAGE_DEADLINE_MS/);
  assert.ok(!/deadlineMs: 20000/.test(commands));
});
