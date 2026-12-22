// v6.8.8.10 session 1, Gate A2: "Pause." and "Resume." after a play are read on this Mac with what LocAI last did.
// The real router/commandRead.ts (LAST_DID_LIVE, LAST_DID_KINDS, lastMediaDidOf, lastDidPrompt, readCommand) over a scripted `ask` and `askTools`
// and a fixed made-up morning; Ty's recorded fixture put back through today's code by the probe's own replay (as v6889-s6-gate-r.ts). No
// model, no network, no clock read. $0.
// Proves: the line is live; lastMediaDidOf gives the last done step's line only when that step's command is a play or a media control (null for another kind, for no done
// step, for the current turn, for a user turn); "Pause." and "Resume." asked with the line reach the ask as its 4th argument and read as a media pause and
// a media play; a timer read on such a turn is no command and leaves `tried` null, its trace says why; with no line the ask has no 4th argument and a
// timer is read as before. The fixture replay gives the same sets as before (47 / 0 false starts / 11 pairs; 53 / 2 / 9). Its recorded answers
// hold no line, so the replay cannot show the line's effect: that is measured by the Mac's `replay-commands-line` step.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readCommand, lastMediaDidOf, lastDidOf, lastDidPrompt, LAST_DID_LIVE, LAST_DID_KINDS, READ_KIND_OF, type CommandAsk, type ReadChoices } from '../../src/utils/tai/router/commandRead';
import { playCandidates } from '../../src/utils/tai/mac/musicLibrary';
import { rereadAnswers, formMetrics } from '../../scripts/probe/probes/replay-commands-lib.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const NOW = new Date(2031, 0, 6, 9, 0, 0);   // a made-up fixed Monday morning
const CHOICES: ReadChoices = { shortcuts: [], browsers: ['Safari'], today: () => NOW };
type Call = { name: string; arguments: Record<string, unknown> };
const clock = () => { let t = 1000; return () => (t += 7); };
const LINE = 'Playing Dance Gavin Dance in Music.';

const step = (line: string, cmd: { kind: string }, outcome = 'done') => ({ cmd, line, outcome });
const asst = (id: string, steps?: Array<ReturnType<typeof step>>) => ({ role: 'assistant', id, route: steps ? { macCommand: { steps } } : {} });

proves({ ...C, id: 'v68810.s1.a2.lastMediaDidOf_is_the_last_done_line_only_after_a_play_or_a_media_command', sourceRef: 'router/commandRead.ts lastMediaDidOf, LAST_DID_KINDS, LAST_DID_LIVE' }, () => {
  assert.equal(LAST_DID_LIVE, true); assert.deepEqual([...LAST_DID_KINDS], ['play', 'media']);
  assert.equal(lastMediaDidOf([asst('a1', [step(LINE, { kind: 'play' })])]), LINE, 'after a play');
  assert.equal(lastMediaDidOf([asst('a1', [step('Paused Music.', { kind: 'media' })])]), 'Paused Music.', 'after a media control');
  assert.equal(lastMediaDidOf([asst('a1', [step('Opened Notes.', { kind: 'open_app' })])]), null, 'another kind: none');
  assert.equal(lastMediaDidOf([asst('a1', [step(LINE, { kind: 'play' })]), asst('a2', [step('Opened Notes.', { kind: 'open_app' })])]), null, 'the last done command was another kind, though a play came earlier');
  assert.equal(lastMediaDidOf([asst('a1', [step('Set a timer.', { kind: 'timer' }), step(LINE, { kind: 'play' })])]), LINE, 'the last done step of a turn');
  assert.equal(lastMediaDidOf([asst('a1', [step(LINE, { kind: 'play' }), step('Set a timer.', { kind: 'timer' })])]), null, 'a timer after the play in one turn');
  assert.equal(lastMediaDidOf([asst('a1', [step(LINE, { kind: 'play' })]), asst('a2', [step('Could not.', { kind: 'open_app' }, 'failed')])]), LINE, 'a failed step is not a done one');
  assert.equal(lastMediaDidOf([asst('a1', [step(LINE, { kind: 'play' })]), asst('a2')]), LINE, 'a turn with no steps is skipped');
  assert.equal(lastMediaDidOf([asst('a1', [step(LINE, { kind: 'play' })]), asst('a2', [step('Paused Music.', { kind: 'media' })])], 'a2'), LINE, 'the current turn is skipped');
  assert.equal(lastMediaDidOf([{ role: 'user', id: 'u1', route: { macCommand: { steps: [step(LINE, { kind: 'play' })] } } }]), null, 'a user turn is never read');
  assert.equal(lastMediaDidOf([asst('a1', [{ line: LINE, outcome: 'done' } as never])]), null, 'a step with no command kind');
  assert.equal(lastMediaDidOf([]), null); assert.equal(lastMediaDidOf(undefined), null);
  assert.equal(lastDidOf([asst('a1', [step('Opened Notes.', { kind: 'open_app' })])]), 'Opened Notes.', 'lastDidOf, which reads every kind, is unchanged');
});

const seen: unknown[][] = [];
const ask: CommandAsk = async (...args) => { seen.push(args); return { values: { act: true }, ms: 1 }; };
const read = (said: string, calls: Call[], lastDid?: string | null) => { seen.length = 0; return readCommand(said, { candidate: 'simple', ask, askTools: async () => ({ calls, ms: 5, order: 'model' }), choices: CHOICES, now: clock(), ...(lastDid !== undefined ? { lastDid } : {}) }); };

await provesAsync({ ...C, id: 'v68810.s1.a2.pause_and_resume_after_a_play_are_asked_with_the_line_and_read_as_media', sourceRef: 'router/commandRead.ts readCommand (lastDid) over a stand-in ask and askTools' }, async () => {
  const p = await read('Pause.', [{ name: 'media', arguments: { action: 'pause' } }], LINE);
  assert.equal(seen.length, 1); assert.equal(seen[0]![3], lastDidPrompt('Pause.', LINE), 'the ask got the prompt'); assert.ok(String(seen[0]![3]).includes(LINE), 'holding that line');
  assert.equal(p.commands.length, 1); assert.deepEqual({ kind: p.commands[0]!.kind, action: (p.commands[0] as { action?: string }).action }, { kind: 'media', action: 'pause' });
  const r = await read('Resume.', [{ name: 'media', arguments: { action: 'resume' } }], LINE);
  assert.equal(r.commands.length, 1); assert.equal(r.commands[0]!.kind, 'media'); assert.equal((r.commands[0] as { action?: string }).action, 'play', 'resume runs as play');
  for (const [said, action] of [['Skip.', 'next'], ['Stop.', 'pause']] as const) { const x = await read(said, [{ name: 'media', arguments: { action } }], LINE); assert.equal(x.commands[0]?.kind, 'media', said); }
});

await provesAsync({ ...C, id: 'v68810.s1.a2.a_command_of_another_kind_read_with_the_line_is_not_run_and_tells_the_deep_brain_nothing', sourceRef: 'router/commandRead.ts readCommand held() (LAST_DID_KINDS)' }, async () => {
  const t = await read('Set a timer for five minutes.', [{ name: 'timer', arguments: { action: 'set', amount: 5, unit: 'minutes' } }], LINE);
  assert.deepEqual(t.commands, [], 'no command'); assert.equal(t.tried, null); assert.match(t.trace.why ?? '', /^with the last-did line/);
  // The same read with no line runs the timer as before.
  const u = await read('Set a timer for five minutes.', [{ name: 'timer', arguments: { action: 'set', amount: 5, unit: 'minutes' } }]);
  assert.equal(u.commands.length, 1); assert.equal(u.commands[0]!.kind, 'set_timer'); assert.equal(seen[0]!.length >= 4 ? seen[0]![3] : undefined, undefined, 'no line, no 4th argument');
  // A last done command of another kind gives no line at all: the read is today's.
  const none = lastMediaDidOf([asst('a1', [step('Opened Notes.', { kind: 'open_app' })])]); assert.equal(none, null);
  const v = await read('Pause.', [{ name: 'media', arguments: { action: 'pause' } }], none);
  assert.equal(seen[0]!.length >= 4 ? seen[0]![3] : undefined, undefined, 'null line: no 4th argument'); assert.equal(v.commands[0]?.kind, 'media');
  // A play is still a play with the line (a made-up name the library does not hold stays the read's own affair).
  assert.ok(LAST_DID_KINDS.includes('play') && LAST_DID_KINDS.includes('media'));
});

await provesAsync({ ...C, id: 'v68810.s1.a2.his_fixture_replayed_through_today_code_gives_the_same_sets_as_before', sourceRef: 'router/commandRead.ts readCommand over command-read-28c70b47.jsonl (as v6889-s6-gate-r.ts)' }, async () => {
  // The recorded answers hold no line, so this cannot show the line's effect (the Mac's replay-commands-line step does); it shows nothing else moved.
  const json = (f: string) => JSON.parse(readFileSync(join(process.cwd(), 'scripts', 'probe', f), 'utf8'));
  const records = readFileSync(join(process.cwd(), 'scripts', 'probe', 'fixtures', 'command-read-28c70b47.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
  const m = { readCommand, READ_KIND_OF, playCandidates };
  const a = formMetrics((await rereadAnswers(m, records, 'first', json('command-samples.json'))) as never, 'cmd'), b = formMetrics((await rereadAnswers(m, records, 'held', json('command-samples-held.json'))) as never, 'cmd');
  assert.equal(a.cmdRight, 47); assert.equal(b.cmdRight, 53); assert.equal(a.cmdFalseStarts, 0); assert.equal(b.cmdFalseStarts, 2); assert.equal(a.cmdPairsRight, 11); assert.equal(b.cmdPairsRight, 9);
});

finishEvidenceSuite('v68810-s1-a2-last-did');
