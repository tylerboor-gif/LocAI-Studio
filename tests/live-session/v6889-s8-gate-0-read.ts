// v6.8.8.9 session 8, item 0.4: the on-device command read. Real router/commandRead.ts (the `add` tool's words, the yes or no's act field,
// lastDidPrompt, lastDidOf, readCommand's request) and router/router.ts appleCommandAsk (over a stub native transport), with the probe's
// first set read from its file. Made-up text, no clock, no Mac, no model, no network. $0.
// Proves:
//   1 the first set holds n42, n43, n44 as stays (no `want`, kind "keep"); ids stay unique.
//   2 the yes or no's request: readCommand with a line given and LAST_DID_LIVE false asks as today (no 4th argument); lastDidPrompt holds the line and ends with his
//     message; appleCommandAsk sends the prompt it is given, and decisionPrompt(said) when none.
//   3 lastDidOf: the last done step's line of the latest assistant turn with one; not-done steps and the current turn skipped; null with none; a user turn's text never read.
//   4 the `add` tool's description and the yes or no's act field say a fact he asks her to keep or remember is not a reminder (the behaviour-bearing word only).
// The probe's step (`runLine`, its six numbers a set, the receipt's 64) is proved in scripts/probe/replay-commands.test.mjs. No held sentence is quoted here.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { actQuestionLean, commandTools, readCommand, lastDidOf, lastDidPrompt, LAST_DID_LIVE, LAST_DID_SAMPLE, type CommandAsk } from '../../src/utils/tai/router/commandRead';
import { appleCommandAsk } from '../../src/utils/tai/router/router';
import { decisionPrompt } from '../../src/utils/tai/router/intents';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };

/* ── 1: the first set ── */
proves({ ...C, evidence: 'source-static', id: 'v6889.s8.r4.the_first_set_holds_three_remember_sentences_as_stays', sourceRef: 'scripts/probe/command-samples.json' }, () => {
  const ds = JSON.parse(readFileSync('scripts/probe/command-samples.json', 'utf8')) as { commands: Array<{ id: string }>; stays: Array<{ id: string; text: string; kind?: string; want?: unknown }>; pairs: Array<{ id: string }> };
  for (const id of ['n42', 'n43', 'n44']) { const c = ds.stays.find(s => s.id === id); assert.ok(c, `${id} is a stay`); assert.ok(!('want' in c!), `${id} asks for no command`); assert.equal(c!.kind, 'keep'); assert.ok(c!.text.length > 3); }
  const all = [...ds.commands, ...ds.stays, ...ds.pairs]; assert.equal(new Set(all.map(c => c.id)).size, all.length, 'ids are unique');
  assert.equal(new Set(all.map(c => (c as { text?: string }).text?.toLowerCase())).size, all.length, 'no sentence twice');
});

/* ── 2: the yes or no's request ── */
const SAID = 'A made-up message to say.';
await provesAsync({ ...C, id: 'v6889.s8.r4.the_yes_or_no_asks_with_the_line_when_given_one_and_as_today_with_none_and_the_prompt_holds_the_line', sourceRef: 'router/commandRead.ts readCommand, lastDidPrompt, LAST_DID_LIVE' }, async () => {
  // v6.8.8.10 s1 (A2) rewrite: the line is live (LAST_DID_LIVE true; hybridBrain gives it only after a play or a media command, proved in v68810-s1-a2-last-did.ts).
  const seen: unknown[][] = [];
  const ask: CommandAsk = async (...args) => { seen.push(args); return { values: { act: false }, ms: 1 }; };
  const r = await readCommand(SAID, { candidate: 'simple', ask, lastDid: 'Paused Music.' });
  assert.equal(r.commands.length, 0); assert.equal(seen.length, 1, 'one question');
  assert.equal(LAST_DID_LIVE, true, 'the line is live');
  assert.equal(seen[0]![3], lastDidPrompt(SAID, 'Paused Music.'), 'the prompt of its own holds the line');
  const q = actQuestionLean([]); assert.equal(seen[0]![0], q.instructions); assert.deepEqual(seen[0]![1], q.schema);
  await readCommand(SAID, { candidate: 'simple', ask });
  assert.equal(seen[1]!.length >= 4 ? seen[1]![3] : undefined, undefined, 'no line given: no prompt of its own, the request is today\'s');
  const p = lastDidPrompt(SAID, 'A made-up line of what was done.'); assert.ok(p.includes('A made-up line of what was done.')); assert.ok(p.endsWith(SAID), 'ends with his message');
  assert.ok(lastDidPrompt(SAID, LAST_DID_SAMPLE).includes(LAST_DID_SAMPLE));
});
await provesAsync({ ...C, id: 'v6889.s8.r4.appleCommandAsk_sends_the_prompt_it_is_given_and_his_words_when_none', sourceRef: 'router/router.ts appleCommandAsk' }, async () => {
  const seen: Array<{ args: Record<string, unknown> }> = [];
  setNativeTransportForTests((async (url: string, init?: RequestInit) => {
    const path = String(url).replace(/^\/launcher/, ''), body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path !== '/tai/native/invoke') return new Response('{}', { status: 404 });
    seen.push({ args: body.args });
    return new Response(`${JSON.stringify({ t: 'result', result: { values: { act: false }, ms: 2 }, receipt: { callId: 'c-1', ms: 1 } })}\n`);
  }) as typeof fetch);
  try {
    const q = actQuestionLean([]), ask = appleCommandAsk(SAID);
    await ask(q.instructions, q.schema as never); assert.equal(seen[0]!.args.prompt, decisionPrompt(SAID, null), 'no prompt given: his words, as the decision reads them');
    const own = lastDidPrompt(SAID, 'A made-up line.'); await ask(q.instructions, q.schema as never, undefined, own); assert.equal(seen[1]!.args.prompt, own, 'a prompt given is the one sent'); assert.equal(seen[1]!.args.instructions, q.instructions);
  } finally { setNativeTransportForTests(null); }
});

/* ── 3: lastDidOf ── */
const step = (line: string, outcome: string) => ({ line, outcome });
const asst = (id: string, steps?: Array<{ line: string; outcome: string }>) => ({ role: 'assistant', id, route: steps ? { macCommand: { steps } } : {} });
proves({ ...C, id: 'v6889.s8.r4.lastDidOf_is_the_last_done_step_of_the_latest_assistant_turn_with_one_never_his_words', sourceRef: 'router/commandRead.ts lastDidOf' }, () => {
  const user = (id: string, text: string) => ({ role: 'user', id, text, content: text, route: { macCommand: { steps: [step('A made-up line from a user turn.', 'done')] } } });
  const h = [asst('a1', [step('Opened Notes.', 'done')]), user('u1', 'Pause the music.'), asst('a2', [step('Paused Music.', 'done'), step('Skipped a thing.', 'refused')]), asst('a3', [step('Nothing happened.', 'failed')]), asst('a4'), user('u2', 'Resume.'), asst('a5', [step('Current turn line.', 'done')])];
  assert.equal(lastDidOf(h, 'a5'), 'Paused Music.', 'the current turn is skipped, then turns with no done step; the done line, not the refused one');
  assert.equal(lastDidOf(h), 'Current turn line.', 'with no current turn named, the latest');
  assert.equal(lastDidOf([asst('a1', [step('First.', 'done'), step('Second.', 'done')])]), 'Second.', 'the last done step');
  assert.equal(lastDidOf([user('u1', 'x'), asst('a1', [step('Not done.', 'failed')]), asst('a2')]), null, 'no done step, none');
  assert.equal(lastDidOf([user('u1', 'x')]), null, 'a user turn is never read, whatever it carries');
  assert.equal(lastDidOf([]), null); assert.equal(lastDidOf(undefined), null);
});

/* ── 4: a fact to keep is not a reminder ── */
proves({ ...C, id: 'v6889.s8.r4.the_add_tool_and_the_yes_or_no_say_a_fact_to_keep_is_not_a_reminder', sourceRef: 'router/commandRead.ts TOOL_SAYS.add, actQuestionLean' }, () => {
  const add = commandTools({ shortcuts: [] }).find(t => t.name === 'add')!; assert.ok(add);
  assert.match(add.description, /remember/i, 'the add tool says a fact to remember is not a reminder'); assert.match(add.description, /not a reminder/i);
  const what = add.fields.find(f => f.name === 'what')!; assert.match(what.description, /later/i, 'a reminder is told of at a later time');
  const act = (actQuestionLean([]).schema.fields as ReadonlyArray<{ name: string; description: string }>).find(f => f.name === 'act')!;
  const [yes, no] = act.description.split(/false when/i); assert.ok(no, 'the field has a false clause');
  assert.match(no!, /remember/i, 'asking her to keep or remember a fact is a no'); assert.ok(!/remember/i.test(yes!), 'and is not in the yes clause');
});

finishEvidenceSuite('v6889-s8-gate-0-read');
