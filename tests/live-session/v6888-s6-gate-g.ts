// v6.8.8.8 session 6, Gate G (G3, G4, G6, G7's tools asker). Real router/commandRead.ts (readCommand for `agreed`, commandCheck, checkedLine,
// webAddressLike, READ_KINDS, READ_KIND_OF, withinKinds, the kinds constants, askToolsBy, talkQuestion, actQuestion), router/router.ts
// (readCommandsFirst with its default deps over a stand-in launcher transport, appOnThisMac, appleCommandAskTools), standing/timers.ts
// (the timers the live read counts), and the real createHybridBrain under deep brain first (the commandFirst record).
// Stubbed: only the read's own answers (a scripted `ask` and `askTools`, or a scripted `invoke` for askToolsBy), the launcher's transport,
// and the hybrid's seats and Mac-command runner. Made-up sentences, apps, shortcuts and browsers; no clock of today; no model; $0.
// Proves: G3 `agreed` asks its two yes-or-no questions at the same moment, each with its own instructions, and opens the gated tools
// session (required mode) only when act is true and talk is false; every other pair of answers is a no (a disagreement says why);
// G4 each check (an app LocAI Senses does not find, "time left" or "cancel" with no timer running, a page with no address, a search
// naming no browser or engine) makes the command no command, with `tried` in plain words and why in the trace, and is not made when the
// choice is left out; the live read asks Senses' apps.find and counts the timers on the page; G6 the read acts only on kinds it may (none
// until measured), else it returns no commands with heldBack and the turn goes to the deep brain, whose record says what was named,
// that it was held back and that a deep brain was asked (and, when the read ran, that none was); askToolsBy is the one tools session
// (its calls, raw arguments, timing, answers, reply, mode, close always, a respond failure after calls keeps them).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { GATED_TOOLS_INSTRUCTIONS, LIVE_COMMAND_KINDS, LIVE_COMMAND_READ, READ_KIND_OF, READ_KINDS, TOOLS_MAX_TOKENS, TRIAL_COMMAND_KINDS, actQuestion, askToolsBy, checkedLine, commandCheck, commandKindsNow, commandTools, firstQuestion, fewerQuestion,
  readCommand, talkQuestion, webAddressLike, withinKinds, COMMAND_READ_CANDIDATES, KIND_COVERS, type CommandAsk, type CommandAskTools, type CommandToolCall, type ReadChoices, type ReadKind, type ToolRouteInvoke } from '../../src/utils/tai/router/commandRead';
import { appOnThisMac, appleCommandAskTools, createTypedRouter, readCommandsFirst, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { decisionPrompt, setArrangementForRun, setDeepTrial } from '../../src/utils/tai/router/intents';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { readTimers, setTimersTransportForTests } from '../../src/utils/tai/standing/timers';
import type { MacCommand } from '../../src/utils/tai/mac/macCommand';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { decideSchemaProblem } from '../../scripts/tai-native/apple-decide-kinds.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Values = Record<string, unknown>;
type Call = { name: string; arguments: Values };
const NAMES = ['Yurt Lights On', 'Morning Mode'], BROWSERS = ['Safari', 'Google Chrome', 'Firefox'];
const CHOICES: ReadChoices = { shortcuts: NAMES, browsers: BROWSERS };
const clock = () => { let t = 1000; return () => (t += 7); };   // a made-up clock: every reading of it moves 7 ms
const ACT = 'TaiMacCommandAct', TALK = 'TaiMacCommandTalk';
const OPEN_NOTES: Call = { name: 'open', arguments: { which: 'app', target: 'Notes', browser: 'default' } };
const OPEN_NOPE: Call = { name: 'open', arguments: { which: 'app', target: 'Nope App', browser: 'default' } };
const pageOf = (target: string, browser = 'default'): Call => ({ name: 'open', arguments: { which: 'page', target, browser } });
const searchOf = (target: string, browser = 'default', engine?: string): Call => ({ name: 'open', arguments: { which: 'search', target, browser, ...(engine ? { engine } : {}) } });
const TIMER_CANCEL: Call = { name: 'timer', arguments: { action: 'cancel' } }, TIMER_LEFT: Call = { name: 'timer', arguments: { action: 'time_left' } }, TIMER_30S: Call = { name: 'timer', arguments: { action: 'set', amount: '30', unit: 'seconds' } };
const PAUSE: Call = { name: 'media', arguments: { action: 'pause', app: 'music' } };

/** The read of a made-up sentence by the tools candidate (its calls are the answer), with what each check is given. */
const readBy = (calls: Call[], choices: ReadChoices = CHOICES) => readCommand('A made-up sentence.', { candidate: 'tools', ask: async () => { throw new Error('tools ask no decide'); }, askTools: async () => ({ calls, ms: 5 }), choices, now: clock() });

/* ── G3: agreed ── */
const ds = JSON.parse(readFileSync('scripts/probe/command-samples.json', 'utf8')) as { commands: Array<{ text: string }>; stays: Array<{ text: string }>; pairs: Array<{ text: string }> };   // the probe's made-up sentences (read before any claim, as a fixture)
/** `agreed`'s asks for one sentence: the answers by question name; each ask is logged as it starts and as it ends. */
function agreedRig(answers: { act?: unknown; talk?: unknown; actPrewarmed?: boolean; talkPrewarmed?: boolean; fail?: string }, calls: Call[] = [OPEN_NOTES]) {
  const log: string[] = [], seen: Array<{ name: string; instructions: string; schema: { name: string; fields: readonly unknown[] } }> = [], tools: Array<{ instructions: string; names: string[]; required: boolean | undefined }> = [];
  const ask: CommandAsk = async (instructions, schema) => {
    seen.push({ name: schema.name, instructions, schema }); log.push(`start:${schema.name}`);
    await new Promise<void>(r => setTimeout(r, 0));   // both are in flight before either answers, if asked at the same moment
    log.push(`end:${schema.name}`);
    if (answers.fail === schema.name) throw Object.assign(new Error('decide failed'), { code: 'decide-failed' });
    return schema.name === ACT ? { values: { act: answers.act }, ms: 3, ...(answers.actPrewarmed !== undefined ? { prewarmed: answers.actPrewarmed } : {}) }
      : schema.name === TALK ? { values: { talk: answers.talk }, ms: 4, ...(answers.talkPrewarmed !== undefined ? { prewarmed: answers.talkPrewarmed } : {}) } : { values: {}, ms: 1 };
  };
  const askTools: CommandAskTools = async (instructions, list, _s, opts) => { tools.push({ instructions, names: list.map(t => t.name), required: opts?.required }); return { calls, ms: 9, toolMode: 'required' }; };
  return { ask, askTools, log, seen, tools, read: (choices: ReadChoices = CHOICES) => readCommand('A made-up sentence.', { candidate: 'agreed', ask, askTools, choices, now: clock() }) };
}

await provesAsync({ ...C, id: 'v6888.s6.g3.agreed_asks_its_two_questions_at_the_same_moment_each_with_its_own_instructions', sourceRef: 'router/commandRead.ts readCommand (agreed: Promise.all of actQuestion and talkQuestion), actQuestion, talkQuestion' }, async () => {
  assert.deepEqual([...COMMAND_READ_CANDIDATES], ['plain', 'fewer', 'tools', 'gated', 'agreed'], 'agreed is the fifth candidate');
  const g = agreedRig({ act: true, talk: false }); await g.read();
  assert.deepEqual(g.log, [`start:${ACT}`, `start:${TALK}`, `end:${ACT}`, `end:${TALK}`], 'both started before either answered: one moment, not one after the other');
  const act = actQuestion(NAMES), talk = talkQuestion(NAMES);
  assert.deepEqual(g.seen.map(s => s.name), [ACT, TALK]); assert.equal(g.seen[0]!.instructions, act.instructions); assert.equal(g.seen[1]!.instructions, talk.instructions);
  assert.notEqual(act.instructions, talk.instructions, 'each has its own instructions (each is prewarmed on its own session)'); assert.deepEqual(g.seen[0]!.schema, act.schema); assert.deepEqual(g.seen[1]!.schema, talk.schema);
  assert.deepEqual((talk.schema.fields as Array<{ name: string; kind: string }>).map(f => [f.name, f.kind]), [['talk', 'boolean']], 'the second opinion is one boolean, `talk`'); assert.equal(talk.schema.name, TALK); assert.equal(decideSchemaProblem(talk.schema as never), null);
  // his shortcuts' names are in the second opinion too, and only when he has any
  assert.match(JSON.stringify(talk.schema), /Yurt Lights On/); assert.doesNotMatch(JSON.stringify(talkQuestion([]).schema), /Yurt Lights On/); assert.match(JSON.stringify(g.seen[1]!.schema), /Morning Mode/, 'the read sent his shortcuts');
  const none = agreedRig({ act: true, talk: false }); await none.read({}); assert.doesNotMatch(JSON.stringify(none.seen[1]!.schema), /Yurt Lights On/, 'no shortcuts: none named');
  // no sample sentence of the probe's in any text a model is sent (the questions, the tools' instructions, the tools)
  const sentences = [...ds.commands, ...ds.stays, ...ds.pairs].map(x => x.text); assert.ok(sentences.length > 60);
  const texts = [act, talk, firstQuestion(NAMES), fewerQuestion(NAMES)].map(q => JSON.stringify([q.instructions, q.schema])).concat(GATED_TOOLS_INSTRUCTIONS, JSON.stringify(commandTools(CHOICES)));
  for (const s of sentences) for (const t of texts) assert.ok(!t.includes(s), `a sample sentence is in a model's text: ${s}`);
});

await provesAsync({ ...C, id: 'v6888.s6.g3.agreed_acts_only_on_act_true_and_talk_false_in_the_required_tools_session', sourceRef: 'router/commandRead.ts readCommand (agreed → byTools(GATED_TOOLS_INSTRUCTIONS, required)); CommandRead.agreement' }, async () => {
  const g = agreedRig({ act: true, talk: false, actPrewarmed: true, talkPrewarmed: true }); const r = await g.read();
  assert.equal(r.agreement, 'act'); assert.deepEqual(r.commands, [{ kind: 'open_app', name: 'Notes' }], 'it acts'); assert.deepEqual(g.tools, [{ instructions: GATED_TOOLS_INSTRUCTIONS, names: commandTools(CHOICES).map(t => t.name), required: true }], 'one tools session, in the required mode, with the gated instructions');
  assert.equal(r.toolMode, 'required'); assert.equal(r.first, 'open'); assert.equal(r.tried, null); assert.equal(r.firstPrewarmed, true, 'both questions ran prewarmed'); assert.ok(r.ms >= r.firstMs && r.firstMs > 0);
  assert.deepEqual(r.trace.asked.map(a => a.question), [ACT, TALK], 'both questions are in the trace'); assert.equal(r.trace.why, null);
  // two commands in his order through the same one session
  const two = agreedRig({ act: true, talk: false }, [OPEN_NOTES, PAUSE]); const t = await two.read(); assert.deepEqual(t.commands, [{ kind: 'open_app', name: 'Notes' }, { kind: 'media', app: 'music', action: 'pause' }]); assert.equal(two.tools.length, 1);
  // every other pair of answers is a no, and no tools session is opened for it
  const no: Array<[unknown, unknown, 'talk' | 'disagreed', string]> = [
    [false, true, 'talk', 'act false'],
    [true, true, 'disagreed', 'disagreed: act true, talk true'], [false, false, 'disagreed', 'disagreed: act false, talk false'],
    [true, undefined, 'disagreed', 'disagreed: act true, talk undefined'], [undefined, false, 'disagreed', 'disagreed: act undefined, talk false'], [undefined, undefined, 'disagreed', 'disagreed: act undefined, talk undefined'],
    ['true', false, 'disagreed', 'disagreed: act true, talk false'], [true, 'false', 'disagreed', 'disagreed: act true, talk false'], [null, null, 'disagreed', 'disagreed: act null, talk null'], [1, 0, 'disagreed', 'disagreed: act 1, talk 0'],
  ];
  for (const [act, talk, agreement, why] of no) {
    const x = agreedRig({ act, talk }); const n = await x.read(); const tag = JSON.stringify([act, talk]);
    assert.deepEqual([n.commands, n.agreement, n.trace.why, n.first, n.then, n.tried], [[], agreement, why, 'none', 'none', null], tag); assert.deepEqual(x.tools, [], `${tag}: no tools session`); assert.equal(n.ms, n.firstMs, `${tag}: a no pays for its two questions at once and nothing more`); assert.deepEqual(n.readings, []);
  }
  // a failed question is the read's failure, with what was asked so far on the error (the turn goes on); either one
  for (const fail of [ACT, TALK]) {
    const f = agreedRig({ act: true, talk: false, fail }); const e = await f.read().then(() => null, (x: unknown) => x as { readTrace?: { asked: Array<{ question: string; failed?: string }>; why: string | null } });
    assert.ok(e?.readTrace, `${fail} failing rejects the read`); assert.equal(e!.readTrace!.why, 'failed: decide-failed'); assert.ok(e!.readTrace!.asked.some(a => a.question === fail && a.failed === 'decide-failed')); assert.deepEqual(f.tools, [], 'no tools session');
  }
  // prewarmed: true when both ran on a prewarmed session, false when one did not, null when neither says
  const pw = async (a?: boolean, t?: boolean) => (await agreedRig({ act: true, talk: false, ...(a !== undefined ? { actPrewarmed: a } : {}), ...(t !== undefined ? { talkPrewarmed: t } : {}) }).read()).firstPrewarmed;
  assert.equal(await pw(true, true), true); assert.equal(await pw(true, false), false); assert.equal(await pw(false, true), false); assert.equal(await pw(undefined, undefined), null); assert.equal(await pw(true, undefined), false);
  // the tools session that answers with no call is a no with its reason, still agreed
  const quiet = agreedRig({ act: true, talk: false }, []); const q = await quiet.read(); assert.deepEqual([q.commands, q.agreement, q.trace.why], [[], 'act', 'no tool called']);
});

/* ── G4: LocAI checks what was named before it acts ── */
proves({ ...C, id: 'v6888.s6.g4.commandCheck_and_webAddressLike_are_pure_and_say_why', sourceRef: 'router/commandRead.ts commandCheck, webAddressLike, checkedLine' }, () => {
  const apps = (m: Array<[string, boolean | null]>) => ({ apps: new Map(m) });
  assert.equal(commandCheck({ kind: 'open_app', name: 'Notes' }, apps([['Notes', true]])), null);
  assert.equal(commandCheck({ kind: 'open_app', name: 'Nope App' }, apps([['Nope App', false]])), 'no app named Nope App on this Mac');
  assert.equal(commandCheck({ kind: 'open_app', name: 'Notes' }, apps([['Notes', null]])), 'could not check for an app named Notes');
  assert.equal(commandCheck({ kind: 'open_app', name: 'Nope App' }, {}), null, 'not asked: not checked'); assert.equal(commandCheck({ kind: 'open_app', name: 'Nope App' }, apps([['Other', false]])), null, 'a name that was not asked is not checked');
  for (const kind of ['cancel_timer', 'time_left'] as const) {
    const cmd = kind === 'cancel_timer' ? { kind, label: null } as const : { kind } as const;
    assert.equal(commandCheck(cmd, { timersRunning: 0 }), 'no timer is running', kind); assert.equal(commandCheck(cmd, { timersRunning: 1 }), null, kind); assert.equal(commandCheck(cmd, {}), null, `${kind}: the count left out is not checked`);
  }
  assert.equal(commandCheck({ kind: 'set_timer', ms: 30_000, amount: 30, unit: 'seconds', label: null }, { timersRunning: 0 }), null, 'setting a timer needs none running');
  assert.equal(commandCheck({ kind: 'media', app: 'music', action: 'pause' }, { timersRunning: 0, apps: new Map() }), null);
  const page = (target: string, browser: string | null = null, engine: string | null = null): MacCommand => ({ kind: 'browser', browser, action: 'open', target, engine });
  const search = (target: string, browser: string | null = null, engine: string | null = null): MacCommand => ({ kind: 'browser', browser, action: 'search', target, engine });
  assert.equal(commandCheck(page('example.com'), {}), null); assert.equal(commandCheck(page('the front page'), {}), 'a page with no address'); assert.equal(commandCheck(page('the front page', 'Safari'), {}), null, 'a page in a browser he named has the browser');
  assert.equal(commandCheck(page('the front page', null, 'DuckDuckGo'), {}), null, 'or an engine');
  assert.equal(commandCheck(search('desk lamps'), {}), 'a search naming no browser or engine'); assert.equal(commandCheck(search('desk lamps', 'Safari'), {}), null); assert.equal(commandCheck(search('desk lamps', null, 'Google'), {}), null);
  assert.equal(commandCheck(search('example.com'), {}), 'a search naming no browser or engine', 'an address in a search does not make it a page');
  for (const yes of ['example.com', 'www.example.org/path', 'https://example.com', 'ftp://files.example.com', '  example.com  ', 'a.b', 'example.com/a?b=c', 'sub.example.co.uk#top']) assert.equal(webAddressLike(yes), true, yes);
  for (const no of ['', '  ', 'example', 'localhost', 'the front page', 'example.com extra', 'exa mple.com', 'example.', '.com', 'a b.c']) assert.equal(webAddressLike(no), false, JSON.stringify(no));
  const line = checkedLine('open_app', 'no app named Nope App on this Mac'); assert.match(line, /read Ty's message as opening an app, but did not do it: no app named Nope App on this Mac\./); assert.match(line, /Nothing was done for it\./); assert.match(line, /Do what he asked with your tools if you can; otherwise answer him\./);
  assert.match(checkedLine('timer', 'no timer is running'), /as a timer, but did not do it: no timer is running\./); assert.match(checkedLine('mystery', 'x'), /as a Mac command/);
});

await provesAsync({ ...C, id: 'v6888.s6.g4.an_app_that_is_not_found_a_timer_that_is_not_running_or_a_browser_command_with_nothing_to_go_on_is_no_command_and_says_why', sourceRef: 'router/commandRead.ts settle (G4 after T3), commandFacts, commandCheck, checkedLine' }, async () => {
  // an app: found, not found, could not say, said late, and a rejection (null)
  const app = (f: (n: string) => Promise<boolean | null> | boolean | null): ReadChoices => ({ ...CHOICES, appFound: f });
  const ok = await readBy([OPEN_NOTES], app(async () => true)); assert.deepEqual(ok.commands, [{ kind: 'open_app', name: 'Notes' }]); assert.equal(ok.tried, null); assert.equal(ok.trace.why, null);
  const miss = await readBy([OPEN_NOPE], app(async n => n === 'Notes')); assert.deepEqual(miss.commands, [], 'not found: not a command'); assert.equal(miss.tried, checkedLine('open', 'no app named Nope App on this Mac')); assert.equal(miss.trace.why, 'check: no app named Nope App on this Mac');
  assert.equal(miss.first, 'open', 'what it named is kept'); assert.deepEqual(miss.readings, [{ kind: 'open_app', name: 'Nope App' }], 'and what it read'); assert.deepEqual(miss.trace.named.map(n => [n.named, n.command?.kind]), [['open', 'open_app']], 'the trace keeps the command it made before the check');
  const sync = await readBy([OPEN_NOPE], app(() => false)); assert.deepEqual(sync.commands, [], 'a synchronous answer too');
  const unsure = await readBy([OPEN_NOTES], app(() => null)); assert.deepEqual(unsure.commands, [], 'could not say: not acted on'); assert.match(String(unsure.tried), /could not check for an app named Notes/); assert.equal(unsure.trace.why, 'check: could not check for an app named Notes');
  const boom = await readBy([OPEN_NOTES], app(() => Promise.reject(new Error('senses is down')))); assert.deepEqual(boom.commands, [], 'a rejected check is a null, not a failed read'); assert.equal(boom.trace.why, 'check: could not check for an app named Notes');
  // a check that throws at once (not a rejected promise) is the same null
  const thrown = await readBy([OPEN_NOTES], app(() => { throw new Error('senses is down'); })); assert.deepEqual(thrown.commands, [], 'a synchronous throw is a null, not a failed read'); assert.equal(thrown.trace.why, 'check: could not check for an app named Notes'); assert.match(String(thrown.tried), /could not check for an app named Notes/);
  // asked once for each name, and only for an app
  const asked: string[] = []; const same = await readBy([OPEN_NOTES, OPEN_NOTES], app(n => { asked.push(n); return true; })); assert.deepEqual(asked, ['Notes'], 'one find for one name'); assert.equal(same.commands.length, 2);
  asked.length = 0; await readBy([TIMER_30S, PAUSE, pageOf('example.com')], { ...CHOICES, appFound: n => { asked.push(n); return true; } }); assert.deepEqual(asked, [], 'a command that is no app asks nothing of Senses');
  // a pair: the second app is not found: no command at all (all of what he named, or none), and the tried line names the one that failed
  const pair = await readBy([OPEN_NOTES, OPEN_NOPE], app(async n => n === 'Notes')); assert.deepEqual(pair.commands, []); assert.equal(pair.tried, checkedLine('open', 'no app named Nope App on this Mac'));
  const pair2 = await readBy([PAUSE, OPEN_NOPE], app(() => false)); assert.deepEqual(pair2.commands, []); assert.equal(pair2.tried, checkedLine('open', 'no app named Nope App on this Mac'), 'the line names the one that failed, not the one that was fine'); assert.equal(pair2.first, 'media'); assert.equal(pair2.then, 'open');
  // a browser app opened with a page: T3 joins them first, so the check is on what is run (one browser command, no app asked)
  asked.length = 0; const joined = await readBy([OPEN_NOTES, OPEN_NOPE], { ...CHOICES, appFound: n => { asked.push(n); return true; } }); assert.equal(joined.commands.length, 2);
  asked.length = 0; const chrome = await readBy([{ name: 'open', arguments: { which: 'app', target: 'Chrome', browser: 'default' } }, pageOf('example.com')], { ...CHOICES, appFound: n => { asked.push(n); return false; } });
  assert.deepEqual(asked, [], 'opening his browser with a page is one browser command: no app to find'); assert.deepEqual(chrome.commands, [{ kind: 'browser', browser: 'Google Chrome', action: 'open', target: 'example.com', engine: null }]); assert.equal(chrome.trace.joined, 'open');
  // timers
  const timers = (n: number): ReadChoices => ({ ...CHOICES, timersRunning: () => n });
  for (const [call, kind] of [[TIMER_CANCEL, 'cancel_timer'], [TIMER_LEFT, 'time_left']] as const) {
    const none = await readBy([call], timers(0)); assert.deepEqual(none.commands, [], `${kind} with none running`); assert.equal(none.tried, checkedLine('timer', 'no timer is running')); assert.equal(none.trace.why, 'check: no timer is running');
    const some = await readBy([call], timers(2)); assert.equal(some.commands[0]?.kind, kind, `${kind} with some running`); assert.equal(some.tried, null);
  }
  assert.equal((await readBy([TIMER_30S], timers(0))).commands[0]?.kind, 'set_timer', 'a timer can be set with none running');
  let counted = 0; await readBy([OPEN_NOTES, PAUSE, TIMER_30S], { ...CHOICES, timersRunning: () => { counted++; return 0; } }); assert.equal(counted, 0, 'the timers are counted only for a cancel or a time left');
  const both = await readBy([TIMER_CANCEL, PAUSE], timers(0)); assert.deepEqual(both.commands, [], 'a cancel with no timer running holds back its pair too'); assert.equal(both.first, 'timer');
  // a page and a search
  assert.deepEqual((await readBy([pageOf('example.com')])).commands, [{ kind: 'browser', browser: null, action: 'open', target: 'example.com', engine: null }], 'a page with an address needs no browser');
  const noAddr = await readBy([pageOf('the front page')]); assert.deepEqual(noAddr.commands, []); assert.equal(noAddr.tried, checkedLine('open', 'a page with no address')); assert.equal(noAddr.trace.why, 'check: a page with no address');
  assert.equal((await readBy([pageOf('the front page', 'Firefox')])).commands.length, 1, 'a page in a browser he named');
  const noEngine = await readBy([searchOf('desk lamps')]); assert.deepEqual(noEngine.commands, []); assert.equal(noEngine.tried, checkedLine('open', 'a search naming no browser or engine')); assert.equal(noEngine.trace.why, 'check: a search naming no browser or engine');
  assert.equal((await readBy([searchOf('desk lamps', 'Firefox')])).commands.length, 1, 'a search in a browser'); assert.equal((await readBy([searchOf('desk lamps', 'default', 'DuckDuckGo')])).commands[0]?.kind, 'browser', 'a search with an engine');
  const words = await readBy([searchOf('DuckDuckGo desk lamps')]); assert.deepEqual(words.commands, [{ kind: 'browser', browser: null, action: 'search', target: 'desk lamps', engine: 'DuckDuckGo' }], 'T3 takes the engine from the words first, so the check sees it');
  const joinedSearch = await readBy([{ name: 'open', arguments: { which: 'app', target: 'Firefox', browser: 'default' } }, searchOf('desk lamps')]); assert.deepEqual(joinedSearch.commands, [{ kind: 'browser', browser: 'Firefox', action: 'search', target: 'desk lamps', engine: null }], 'opening his browser and a search in it is one command that names the browser');
  // not checked when the choice is left out (the browser check needs no choice: it reads only the command)
  const bare = await readBy([OPEN_NOPE], CHOICES); assert.equal(bare.commands.length, 1, 'no appFound: any app is acted on'); assert.equal((await readBy([TIMER_CANCEL], CHOICES)).commands.length, 1, 'no timersRunning: a cancel is acted on');
  assert.deepEqual((await readBy([searchOf('desk lamps')], CHOICES)).commands, [], 'the search check is made with no choice at all');
  // the check holds for every candidate that reads details: plain with a scripted decide
  const plain = await readCommand('A made-up sentence.', { candidate: 'plain', choices: { ...CHOICES, appFound: () => false }, now: clock(), ask: async (_i, schema) => ({ values: schema.name === 'TaiMacCommandKind' ? { first: 'open_app', then: 'none' } : { name: 'Nope App' }, ms: 1 }) });
  assert.deepEqual([plain.commands, plain.trace.why, plain.first], [[], 'check: no app named Nope App on this Mac', 'open_app'], 'plain'); assert.match(String(plain.tried), /opening an app, but did not do it/);
  const fewer = await readCommand('A made-up sentence.', { candidate: 'fewer', choices: { ...CHOICES, appFound: () => false }, now: clock(), ask: async (_i, schema) => ({ values: schema.name === 'TaiMacCommandKind' ? { first: 'open', then: 'none' } : { which: 'app', target: 'Nope App', browser: 'default' }, ms: 1 }) });
  assert.deepEqual([fewer.commands, fewer.first], [[], 'open'], 'fewer'); assert.match(String(fewer.tried), /opening an app, a page or a search, but did not do it/);
  const calendar = await readCommand('A made-up request to add dinner.', { candidate: 'plain', choices: { ...CHOICES, appFound: () => false, timersRunning: () => 0 }, now: clock(), ask: async () => ({ values: { first: 'calendar_event', then: 'none' }, ms: 1 }) }); assert.equal(calendar.commands.length, 1, 'an event is checked against nothing');
});

const NATIVE_OK = (result: unknown) => new Response(`${JSON.stringify({ t: 'result', result, receipt: { callId: 'c-1', ms: 1 } })}\n`);
await provesAsync({ ...C, id: 'v6888.s6.g4.the_live_read_asks_senses_apps_find_and_counts_the_timers_on_the_page', sourceRef: 'router/router.ts appOnThisMac, readNow (appFound: appOnThisMac, timersRunning: timersNow().length), readCommandsFirst' }, async () => {
  const finds: Array<{ module: string; op: string; args: Record<string, unknown>; deadlineMs?: number }> = [];
  let found: unknown = { matches: [{ name: 'Notes' }] }, code: string | null = null;
  setNativeTransportForTests((async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (String(url).replace(/^\/launcher/, '') !== '/tai/native/invoke') return new Response('{}', { status: 404 });
    if (body.module === 'apps' && body.op === 'find') { finds.push({ module: body.module, op: body.op, args: body.args, deadlineMs: body.deadlineMs }); return code ? new Response(`${JSON.stringify({ t: 'error', code, message: 'no' })}\n`) : NATIVE_OK(found); }
    return new Response('{}', { status: 404 });
  }) as typeof fetch);
  try {
    assert.equal(await appOnThisMac('Notes'), true); assert.deepEqual(finds[0], { module: 'apps', op: 'find', args: { name: 'Notes' }, deadlineMs: 3000 }, 'LocAI Senses apps.find, by the name as read, with its short deadline');
    found = { matches: [] }; assert.equal(await appOnThisMac('Nope App'), false, 'no match: not on this Mac'); found = {}; assert.equal(await appOnThisMac('Notes'), null, 'no list of matches: could not say'); found = { matches: 'Notes' }; assert.equal(await appOnThisMac('Notes'), null);
    found = { matches: [{ name: 'Notes' }] }; code = 'launcher-offline'; assert.equal(await appOnThisMac('Notes'), null, 'a failed call is null, never a throw'); code = null;
    // through the live read (default deps): the app asked of Senses; the timers counted on the page
    const said = 'A made-up request to open Nope App.', via = async (cmd: Call, say = said) => readCommandsFirst(say, undefined, { commandRead: () => 'tools', kinds: () => READ_KINDS, askTools: () => async () => ({ calls: [cmd], ms: 3 }), shortcutNames: () => [], browserNames: () => BROWSERS, now: clock() });
    found = { matches: [] }; finds.length = 0; const miss = await via(OPEN_NOPE); assert.deepEqual(miss?.commands, [], 'Senses finds no app: the live read does not act'); assert.deepEqual(finds.map(f => f.args), [{ name: 'Nope App' }]); assert.match(String(miss?.tried), /no app named Nope App on this Mac/); assert.equal(miss?.heldBack, false, 'a failed check is not a held back kind');
    found = { matches: [{ name: 'Nope App' }] }; const hit = await via(OPEN_NOPE); assert.deepEqual(hit?.commands, [{ kind: 'open_app', name: 'Nope App' }]); assert.equal(hit?.tried, null);
    code = 'launcher-offline'; const cannot = await via(OPEN_NOPE); assert.deepEqual(cannot?.commands, []); assert.match(String(cannot?.tried), /could not check for an app named Nope App/); code = null;
    // the timers: none on the page, then one
    setTimersTransportForTests((async () => new Response(JSON.stringify({ timers: [] }), { status: 200 })) as typeof fetch); await readTimers();
    const none = await via(TIMER_LEFT); assert.deepEqual(none?.commands, [], 'no timer on the page: "time left" is not acted on'); assert.match(String(none?.tried), /no timer is running/);
    setTimersTransportForTests((async () => new Response(JSON.stringify({ timers: [{ id: 'made-up-1', label: 'bread', setAt: 0, endsAt: 1 }] }), { status: 200 })) as typeof fetch); await readTimers();
    const one = await via(TIMER_LEFT); assert.deepEqual(one?.commands, [{ kind: 'time_left' }], 'one timer on the page: it is'); assert.equal(one?.tried, null);
    const cancel = await via(TIMER_CANCEL); assert.equal(cancel?.commands[0]?.kind, 'cancel_timer');
    // the deps can still be given (the probe and the tests give their own)
    const given = await readCommandsFirst(said, undefined, { commandRead: () => 'tools', kinds: () => READ_KINDS, askTools: () => async () => ({ calls: [OPEN_NOPE], ms: 3 }), appFound: () => true, shortcutNames: () => [], browserNames: () => [], now: clock() }); assert.equal(given?.commands.length, 1, 'a given appFound replaces Senses');
  } finally { setNativeTransportForTests(null); setTimersTransportForTests(null); setTimersTransportForTests((async () => new Response(JSON.stringify({ timers: [] }), { status: 200 })) as typeof fetch); await readTimers(); setTimersTransportForTests(null); }
});

/* ── G6: the kinds the read may act on; the record of the turn ── */
proves({ ...C, id: 'v6888.s6.g6.the_kinds_are_pure_data_empty_until_measured_and_every_command_has_its_read_kind', sourceRef: 'router/commandRead.ts READ_KINDS, READ_KIND_OF, TRIAL_COMMAND_KINDS, LIVE_COMMAND_KINDS, commandKindsNow, withinKinds, KIND_COVERS' }, () => {
  assert.deepEqual([...READ_KINDS], ['open_app', 'media', 'play', 'timer', 'shortcut', 'browser', 'calendar_event', 'reminder']);
  assert.deepEqual([...TRIAL_COMMAND_KINDS], [], 'none until his Mac measures it'); assert.deepEqual([...LIVE_COMMAND_KINDS], []); assert.equal(LIVE_COMMAND_READ, null, 'nothing is live without the switch'); assert.deepEqual([...commandKindsNow()], [], 'so the read may act on nothing');
  assert.ok(Object.isFrozen(TRIAL_COMMAND_KINDS) && Object.isFrozen(LIVE_COMMAND_KINDS) && Object.isFrozen(READ_KINDS) && Object.isFrozen(READ_KIND_OF));
  const made: Record<MacCommand['kind'], true> = { open_app: true, media: true, play: true, set_timer: true, cancel_timer: true, time_left: true, shortcut: true, browser: true, add_event: true, add_reminder: true };
  assert.deepEqual(Object.keys(READ_KIND_OF).sort(), Object.keys(made).sort(), 'every command LocAI can run has a read kind'); for (const v of Object.values(READ_KIND_OF)) assert.ok((READ_KINDS as readonly string[]).includes(v), `${v} is a read kind`);
  assert.deepEqual([...new Set(Object.values(READ_KIND_OF))].sort(), [...READ_KINDS].sort(), 'and every read kind is some command\'s');
  for (const k of READ_KINDS) assert.ok(Object.values(KIND_COVERS).some(c => c.includes(k)), `${k} is covered by a name a candidate answers with`);
  assert.deepEqual([READ_KIND_OF.set_timer, READ_KIND_OF.cancel_timer, READ_KIND_OF.time_left, READ_KIND_OF.add_event, READ_KIND_OF.add_reminder], ['timer', 'timer', 'timer', 'calendar_event', 'reminder'], 'a timer is one kind');
  const cmd = (k: MacCommand['kind']): MacCommand => ({ open_app: { kind: 'open_app', name: 'Notes' }, media: { kind: 'media', app: 'music', action: 'pause' }, set_timer: { kind: 'set_timer', ms: 30_000, amount: 30, unit: 'seconds', label: null }, time_left: { kind: 'time_left' }, cancel_timer: { kind: 'cancel_timer', label: null } } as Record<string, MacCommand>)[k]!;
  const open = cmd('open_app'), media = cmd('media'), timer = cmd('set_timer');
  assert.equal(withinKinds([], ['open_app']), false, 'no commands are not within any kinds'); assert.equal(withinKinds([open], []), false, 'nothing is allowed'); assert.equal(withinKinds([open], ['open_app']), true); assert.equal(withinKinds([open], ['media']), false);
  assert.equal(withinKinds([open, media], ['open_app']), false, 'one command outside the kinds holds the pair back'); assert.equal(withinKinds([open, media], ['open_app', 'media']), true); assert.equal(withinKinds([timer, cmd('time_left'), cmd('cancel_timer')], ['timer']), true, 'every timer command is the timer kind');
  assert.equal(withinKinds([open], READ_KINDS), true);
});

const SCRIPT_TIMER = { TaiMacCommandKind: { first: 'timer', then: 'none' }, TaiTimerCommand: { action: 'set', amount: '30', unit: 'seconds' } } as Record<string, Values>;
const scripted = (by: Record<string, Values | Error>) => (async (_i: string, schema: { name: string }) => { const v = by[schema.name] ?? { first: 'none', then: 'none' }; if (v instanceof Error) throw v; return { values: v, ms: 1 }; }) as CommandAsk;
const dep = (by: Record<string, Values | Error>, o: Partial<Parameters<typeof readCommandsFirst>[2]> = {}) => ({ commandRead: () => 'plain' as const, ask: () => scripted(by), shortcutNames: () => NAMES, browserNames: () => BROWSERS, appFound: () => true, timersRunning: () => 1, now: clock(), ...o });

await provesAsync({ ...C, id: 'v6888.s6.g6.readCommandsFirst_acts_only_on_the_kinds_it_may_and_otherwise_holds_back_what_it_read', sourceRef: 'router/router.ts readCommandsFirst (named, heldBack, withinKinds, commandKindsNow); router/commandRead.ts TRIAL_COMMAND_KINDS' }, async () => {
  const kinds = (...k: ReadKind[]) => ({ kinds: () => k });
  const within = await readCommandsFirst('A made-up request for a timer.', undefined, dep(SCRIPT_TIMER, kinds('timer'))); assert.deepEqual(within?.commands, [{ kind: 'set_timer', ms: 30_000, amount: 30, unit: 'seconds', label: null }]); assert.deepEqual([within?.named, within?.heldBack, within?.tried], [['timer'], false, null]);
  const out = await readCommandsFirst('A made-up request for a timer.', undefined, dep(SCRIPT_TIMER, kinds('media'))); assert.deepEqual(out?.commands, [], 'a kind it may not act on: no commands'); assert.deepEqual([out?.named, out?.heldBack, out?.tried], [['timer'], true, null], 'named, held back, and nothing said it tried (the deep brain is not told a read failed)');
  assert.equal(out?.way, 'plain'); assert.equal(out?.first, 'timer', 'what the first question named is kept'); assert.ok(out!.ms >= out!.firstMs && out!.firstMs > 0, 'the times are kept');
  const empty = await readCommandsFirst('A made-up request for a timer.', undefined, dep(SCRIPT_TIMER, kinds())); assert.deepEqual([empty?.commands, empty?.heldBack], [[], true], 'no kinds allowed: every command is held back');
  // a pair is held back whole when one of them is outside the kinds
  const pair = { TaiMacCommandKind: { first: 'media', then: 'timer' }, TaiMediaCommand: { action: 'pause', app: 'music' }, TaiTimerCommand: SCRIPT_TIMER.TaiTimerCommand! };
  const half = await readCommandsFirst('A made-up pair.', undefined, dep(pair, kinds('timer'))); assert.deepEqual([half?.commands, half?.named, half?.heldBack], [[], ['media', 'timer'], true]); const whole = await readCommandsFirst('A made-up pair.', undefined, dep(pair, kinds('media', 'timer'))); assert.deepEqual([whole?.commands.length, whole?.named, whole?.heldBack], [2, ['media', 'timer'], false]);
  // a turn that is not a command, or whose command could not be made, is not "held back": nothing was named that it may not act on
  const stay = await readCommandsFirst('A made-up remark.', undefined, dep({ TaiMacCommandKind: { first: 'none', then: 'none' } }, kinds())); assert.deepEqual([stay?.commands, stay?.named, stay?.heldBack, stay?.tried], [[], [], false, null]);
  const unreadable = { TaiMacCommandKind: { first: 'timer', then: 'none' }, TaiTimerCommand: { action: 'set', amount: 'soon', unit: 'minutes' } }; const tried = await readCommandsFirst('A made-up timer with no length.', undefined, dep(unreadable, kinds())); assert.deepEqual([tried?.commands, tried?.named, tried?.heldBack], [[], [], false]); assert.match(String(tried?.tried), /a timer/, 'a command not made keeps its tried line');
  // a failed check (G4) comes before the kinds: its line is kept, and it is not held back
  const nope = { TaiMacCommandKind: { first: 'open_app', then: 'none' }, TaiAppCommand: { name: 'Nope App' } }; const checked = await readCommandsFirst('A made-up request to open Nope App.', undefined, dep(nope, { ...kinds(), appFound: () => false }));
  assert.deepEqual([checked?.commands, checked?.named, checked?.heldBack], [[], [], false]); assert.match(String(checked?.tried), /no app named Nope App on this Mac/);
  // a read that fails is null; a stopped turn throws
  assert.equal(await readCommandsFirst('x', undefined, dep({ TaiMacCommandKind: new Error('read failed') }, kinds('timer'))), null);
  // the default kinds (his trial, nothing live): nothing is acted on, whatever it read
  try {
    setDeepTrial(true); const def = await readCommandsFirst('A made-up request for a timer.', undefined, { ...dep(SCRIPT_TIMER), commandRead: undefined }); assert.equal(def?.way, 'plain', 'his switch reads with plain'); assert.deepEqual([def?.commands, def?.named, def?.heldBack], [[], ['timer'], true], 'the default kinds are empty: it reads and acts on nothing');
    setDeepTrial(false); assert.equal(await readCommandsFirst('A made-up request for a timer.', undefined, { ...dep(SCRIPT_TIMER), commandRead: undefined }), null, 'switch off: not read at all');
  } finally { setDeepTrial(false); }
});

/** The hybrid brain under deep brain first: the read goes first (the real readCommandsFirst, scripted answers), a stub deep seat and runner. */
const BASE = { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false };
function rig(by: Record<string, Values | Error>, o: Partial<Parameters<typeof readCommandsFirst>[2]> = {}) {
  const order: string[] = [], batches: MacCommand[][] = [], deepCtx: TaiResponderContext[] = [];
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {}, respond: async (_t: string, c: TaiResponderContext) => { order.push('apple'); c.onText?.('Apple answers.'); return 'Apple answers.'; } };
  const deep = { source: 'qwen-local', label: 'deep', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: TaiResponderContext) => { order.push('deep'); deepCtx.push(c); c.onText?.('Deep answers.'); return 'Deep answers.'; } };
  const brain = createHybridBrain({ qwen: deep as never, apple: apple as never, route: createTypedRouter({ decide: (async () => ({ values: BASE, ms: 1 })) as unknown as Decide, facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts, rules: async () => ({ rules: [] }) as never, record: () => {} }), hub: null,
    localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0, deepFirstReady: async () => true,
    commandFirst: ((text: string, signal: AbortSignal | undefined) => { order.push('read'); return readCommandsFirst(text, signal, dep(by, o)); }) as never,
    macCommand: (async (cmds: readonly MacCommand[], c: TaiResponderContext) => { order.push(`mac:${cmds.map(x => x.kind).join('+')}`); batches.push([...cmds]); const line = `Ran ${cmds.map(x => x.kind).join(' then ')}.`; c.onText?.(line); return { said: line, tried: null }; }) as never } as never);
  let n = 0;
  return { order, batches, deepCtx, ready: () => (brain as unknown as { prepare(s: AbortSignal): Promise<void> }).prepare(new AbortController().signal),
    turn: async (text: string) => { n++; const routes: Array<Record<string, any>> = []; const out = await (brain as unknown as TaiResponder).respond(text, { turnIndex: n, history: [], currentTurnId: `t-${n}`, sessionId: 'gate-g', origin: 'typed', onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: () => {} } as unknown as TaiResponderContext); return { out, routes, records: routes.filter(r => r.commandFirst).map(r => r.commandFirst), last: routes.filter(r => r.commandFirst).at(-1)?.commandFirst }; } };
}

await provesAsync({ ...C, id: 'v6888.s6.g6.the_turns_record_says_the_read_ran_what_it_named_whether_it_was_held_back_and_whether_a_deep_brain_was_asked', sourceRef: 'brains/hybridBrain.ts deep-first branch (firstRoute: commandFirst named, heldBack, deepAsked); sessionProtocol.ts TaiTurnRoute.commandFirst' }, async () => {
  try {
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    // the read ran a command LocAI may act on: it ran it and no deep brain was asked
    const ran = rig(SCRIPT_TIMER, { kinds: () => ['timer'] }); await ran.ready(); const rt = await ran.turn('A made-up request for a timer.');
    assert.equal(rt.out, 'Ran set_timer.'); assert.deepEqual(ran.order, ['read', 'mac:set_timer'], 'no deep seat'); assert.deepEqual(ran.deepCtx, []);
    assert.deepEqual(rt.last, { way: 'plain', ms: 28, firstMs: 14, first: 'timer', command: 'set_timer', named: ['timer'], deepAsked: false }, 'the record the turn ends with: ran, named a timer, no deep brain asked; no heldBack mark');
    assert.ok(!('heldBack' in rt.last), 'heldBack is absent when the read was not held back'); assert.deepEqual(rt.records.map(r => r.deepAsked), [false], 'one record, made once it is known that no deep brain is asked');
    assert.ok(rt.routes.some(r => /no deep brain was asked/.test(String(r.reason ?? ''))), 'and the route says so in words');
    // the read named a command it may not act on: held back, the deep brain is asked once, and told nothing was tried
    const held = rig(SCRIPT_TIMER, { kinds: () => ['media'] }); await held.ready(); const ht = await held.turn('A made-up request for a timer.');
    assert.equal(ht.out, 'Deep answers.'); assert.deepEqual(held.order, ['read', 'deep'], 'the read, then the deep seat once; no command ran'); assert.deepEqual(held.batches, []); assert.equal(held.deepCtx.length, 1); assert.equal(held.deepCtx[0]!.tried, undefined, 'the deep brain is not told a held back read failed'); assert.equal(held.deepCtx[0]!.deepFirst, true);
    assert.deepEqual(ht.last, { way: 'plain', ms: 28, firstMs: 14, first: 'timer', command: 'none', named: ['timer'], heldBack: true, deepAsked: true }, 'held back: what it named, that it was held back, and that a deep brain was asked'); assert.deepEqual(ht.records.map(r => r.deepAsked), [true], 'one record: the deep path');
    assert.ok(!ht.routes.some(r => /no deep brain was asked/.test(String(r.reason ?? ''))));
    // the default (empty kinds): the same, whatever it read
    const dflt = rig(SCRIPT_TIMER, { kinds: undefined as never }); await dflt.ready(); const dt = await dflt.turn('A made-up request for a timer.'); assert.deepEqual([dt.out, dflt.order, dt.last?.heldBack, dt.last?.named], ['Deep answers.', ['read', 'deep'], true, ['timer']], 'with the app\'s own kinds (none) nothing is acted on');
    // a turn that is not a command: the deep brain, named nothing, not held back
    const stay = rig({ TaiMacCommandKind: { first: 'none', then: 'none' } }, { kinds: () => ['timer'] }); await stay.ready(); const st = await stay.turn('A made-up question about gardens.'); assert.equal(st.out, 'Deep answers.'); assert.deepEqual(st.last, { way: 'plain', ms: 14, firstMs: 14, first: 'none', command: 'none', named: [], deepAsked: true });
    // a read that failed a check (G4): not held back, and the deep brain is told what was tried
    const nope = rig({ TaiMacCommandKind: { first: 'open_app', then: 'none' }, TaiAppCommand: { name: 'Nope App' } }, { kinds: () => ['open_app'], appFound: () => false }); await nope.ready(); const nt = await nope.turn('A made-up request to open Nope App.');
    assert.equal(nt.out, 'Deep answers.'); assert.deepEqual(nope.batches, []); assert.match(String(nope.deepCtx[0]!.tried), /no app named Nope App on this Mac/, 'the deep brain is told the app was not found'); assert.deepEqual([nt.last?.named, nt.last?.heldBack, nt.last?.deepAsked, nt.last?.first], [[], undefined, true, 'open_app']);
    // two commands, both within the kinds: both run, both named, in his order
    const two = rig({ TaiMacCommandKind: { first: 'media', then: 'timer' }, TaiMediaCommand: { action: 'pause', app: 'music' }, TaiTimerCommand: SCRIPT_TIMER.TaiTimerCommand! }, { kinds: () => ['media', 'timer'] }); await two.ready(); const tt = await two.turn('A made-up pair.');
    assert.deepEqual(two.batches.map(b => b.map(c => c.kind)), [['media', 'set_timer']]); assert.deepEqual([tt.last?.named, tt.last?.deepAsked, tt.last?.command], [['media', 'timer'], false, 'media']);
    // a read that returns null (it failed): nothing recorded, the deep brain
    const failed = rig({ TaiMacCommandKind: new Error('read failed') }, { kinds: () => ['timer'] }); await failed.ready(); const ft = await failed.turn('A made-up request for a timer.'); assert.deepEqual([ft.out, ft.records], ['Deep answers.', []]);
  } finally { setArrangementForRun(null); setDeepTrial(false); }
});

/* ── the tools session, in one place (askToolsBy) ── */
type Op = 'open' | 'respond' | 'toolResult' | 'close';
interface InvokeLog { op: Op; args: Record<string, unknown>; deadlineMs: number }
/** A scripted LocAI Senses appleModel: what `open` answers, what `respond` streams (chunks, in order, with a pause after chunk i when asked) and answers, and which op fails. */
function scriptedInvoke(o: { opened?: Record<string, unknown> | null; chunks?: unknown[]; pauseAfter?: number[]; text?: unknown; failRespond?: boolean; failOpen?: boolean; failToolResult?: boolean; failClose?: boolean; slowToolResult?: boolean } = {}) {
  const log: InvokeLog[] = [], events: string[] = []; let release: () => void = () => {}; const slow = new Promise<void>(r => { release = r; });
  const invoke: ToolRouteInvoke = async (op, args, opts) => {
    log.push({ op, args, deadlineMs: opts.deadlineMs }); events.push(`${op}:start`);
    try {
      if (op === 'open') { if (o.failOpen) throw Object.assign(new Error('open failed'), { code: 'open-failed' }); return o.opened === undefined ? { toolMode: 'required' } : o.opened; }
      if (op === 'respond') {
        for (const [i, c] of (o.chunks ?? []).entries()) { opts.onChunk?.(c); if (o.pauseAfter?.includes(i)) await new Promise<void>(r => setTimeout(r, 0)); }
        if (o.failRespond) throw Object.assign(new Error('respond failed'), { code: 'respond-failed' });
        return { text: o.text === undefined ? 'done' : o.text };
      }
      if (op === 'toolResult') { if (o.slowToolResult) await slow; if (o.failToolResult) throw Object.assign(new Error('no'), { code: 'tool-result-failed' }); return {}; }
      if (o.failClose) throw Object.assign(new Error('close failed'), { code: 'close-failed' }); return {};
    } finally { events.push(`${op}:end`); }
  };
  return { invoke, log, events, release: () => release(), of: (op: Op) => log.filter(l => l.op === op) };
}
const toolCall = (name: string, args: unknown, callId = `call-${name}`) => ({ type: 'toolCall', name, callId, arguments: args });
const TOOLS = commandTools(CHOICES);

await provesAsync({ ...C, id: 'v6888.s6.askToolsBy_opens_one_session_answers_each_call_and_returns_the_calls_as_the_route_gave_them', sourceRef: 'router/commandRead.ts askToolsBy, TOOLS_MAX_TOKENS' }, async () => {
  assert.equal(TOOLS_MAX_TOKENS, 256);
  const s = scriptedInvoke({ chunks: [{ type: 'text', text: 'ignored' }, toolCall('timer', { action: 'set', amount: '30', unit: 'seconds' }, 'c-1'), null, 'junk', toolCall('open', '{"which":"app","target":"Notes"}', 'c-2')], text: 'done', opened: { toolMode: 'required' } });
  const ids = ['cmd-test-session']; const r = await askToolsBy('A made-up sentence.', s.invoke, { now: clock(), id: () => ids[0]! })('Made-up instructions.', TOOLS, undefined, { required: true });
  assert.deepEqual(s.log.map(l => l.op), ['open', 'respond', 'toolResult', 'toolResult', 'close'], 'open, the reply, each call answered, close');
  const open = s.of('open')[0]!; assert.equal(open.args.sessionId, 'cmd-test-session'); assert.equal(open.args.instructions, 'Made-up instructions.'); assert.equal(open.args.toolDeadlineMs, 3000); assert.equal(open.args.toolMode, 'required'); assert.equal(open.deadlineMs, 15000);
  assert.deepEqual(open.args.tools, TOOLS, 'the tools are sent as they are'); (open.args.tools as typeof TOOLS)[0]!.fields[0]!.choices?.push('mutated'); assert.ok(!TOOLS[0]!.fields[0]!.choices?.includes('mutated'), 'a copy: the session cannot change the app\'s tool list');
  const respond = s.of('respond')[0]!; assert.deepEqual(respond.args, { sessionId: 'cmd-test-session', prompt: 'A made-up sentence.', stream: true, temperature: 0, maxTokens: 256 }); assert.equal(respond.deadlineMs, 20000);
  assert.deepEqual(s.of('toolResult').map(l => l.args), [{ sessionId: 'cmd-test-session', callId: 'c-1', result: 'Noted.' }, { sessionId: 'cmd-test-session', callId: 'c-2', result: 'Noted.' }], 'each call answered "Noted.", nothing run here'); assert.ok(s.of('toolResult').every(l => l.deadlineMs === 5000));
  assert.deepEqual(s.of('close')[0]!.args, { sessionId: 'cmd-test-session' }); assert.equal(s.of('close')[0]!.deadlineMs, 5000);
  assert.deepEqual(r.calls.map(c => c.name), ['timer', 'open'], 'only tool calls, in order; text, null and junk chunks are not calls'); assert.deepEqual(r.calls[0]!.arguments, { action: 'set', amount: '30', unit: 'seconds' }); assert.deepEqual(r.calls[0]!.raw, { action: 'set', amount: '30', unit: 'seconds' });
  assert.deepEqual(r.calls[1]!.arguments, { which: 'app', target: 'Notes' }, 'arguments sent as JSON text are read'); assert.equal(r.calls[1]!.raw, '{"which":"app","target":"Notes"}', 'and raw is what came, before any reading');
  assert.equal(r.reply, 'done'); assert.equal(r.toolMode, 'required'); assert.ok(Number.isFinite(r.ms) && r.ms > 0);
  // the session's mode is asked for only when required; the id and the answer cap are the caller's when given
  const plain = scriptedInvoke({ opened: {} }); const p = await askToolsBy('x', plain.invoke, { now: clock(), id: () => 's', maxTokens: 64 })('i', TOOLS); assert.ok(!('toolMode' in plain.of('open')[0]!.args), 'tools: the session may call none'); assert.equal(plain.of('respond')[0]!.args.maxTokens, 64); assert.ok(!('toolMode' in p), 'no mode said: none returned'); assert.deepEqual(p.calls, []); assert.equal(p.reply, 'done');
  const own = scriptedInvoke(); await askToolsBy('x', own.invoke)('i', TOOLS); assert.match(String(own.of('open')[0]!.args.sessionId), /^cmd-tools-[a-z0-9]+-[a-z0-9]+$/, 'a session id of its own when none is given'); assert.equal(own.of('respond')[0]!.args.sessionId, own.of('open')[0]!.args.sessionId); assert.equal(own.of('respond')[0]!.args.maxTokens, TOOLS_MAX_TOKENS);
  const other = scriptedInvoke(); await askToolsBy('x', other.invoke)('i', TOOLS); assert.notEqual(other.of('open')[0]!.args.sessionId, own.of('open')[0]!.args.sessionId, 'one session each');
  // a mode Senses did not give as text is not a mode
  const odd = scriptedInvoke({ opened: { toolMode: 3 } }); assert.ok(!('toolMode' in await askToolsBy('x', odd.invoke)('i', TOOLS)), 'a mode that is not text is dropped'); const nul = scriptedInvoke({ opened: null }); assert.deepEqual((await askToolsBy('x', nul.invoke)('i', TOOLS)).calls, [], 'an open that answers nothing still reads');
  const named = scriptedInvoke({ opened: { toolMode: 'not-compiled' } }); assert.equal((await askToolsBy('x', named.invoke)('i', TOOLS, undefined, { required: true })).toolMode, 'not-compiled', 'what Senses ran is what is said (it may not be the required mode)');
});

await provesAsync({ ...C, id: 'v6888.s6.askToolsBy_keeps_each_calls_arguments_timing_and_whether_an_earlier_call_was_answered', sourceRef: 'router/commandRead.ts askToolsBy (raw, atMs, afterAnswer, reply)' }, async () => {
  // raw and arguments: text that is not JSON, a list, nothing, a name that is not text, a call id that is missing
  const s = scriptedInvoke({ chunks: [toolCall('a', 'not json', 'c-a'), toolCall('b', ['x']), toolCall('c', null), { type: 'toolCall', arguments: { k: 1 } }, toolCall('d', '[1]'), toolCall('e', 'null')] });
  const r = await askToolsBy('x', s.invoke, { now: clock(), id: () => 's' })('i', TOOLS);
  assert.deepEqual(r.calls.map(c => [c.name, c.arguments, c.raw]), [['a', {}, 'not json'], ['b', {}, ['x']], ['c', {}, null], ['', { k: 1 }, { k: 1 }], ['d', {}, '[1]'], ['e', {}, 'null']], 'a call whose arguments cannot be used is a call with none, and raw keeps what it was');
  assert.deepEqual(s.of('toolResult').map(l => l.args.callId), ['c-a', 'call-b', 'call-c', '', 'call-d', 'call-e'], 'a call with no id is answered with an empty one');
  // atMs: from the reply's start; the made-up clock moves 7 ms for each reading of it
  const t = scriptedInvoke({ chunks: [toolCall('a', {}), toolCall('b', {})] }); const tr = await askToolsBy('x', t.invoke, { now: clock(), id: () => 's' })('i', TOOLS); assert.deepEqual(tr.calls.map(c => c.atMs), [7, 14], 'when each arrived after the reply began'); assert.equal(tr.ms, 28, 'the whole session, from its start');
  // afterAnswer: a second call that arrives before the first is answered, and one that arrives after
  const early = scriptedInvoke({ chunks: [toolCall('a', {}), toolCall('b', {})], slowToolResult: true }); const ep = askToolsBy('x', early.invoke, { now: clock(), id: () => 's' })('i', TOOLS);
  await new Promise<void>(r => setTimeout(r, 0)); early.release(); const er = await ep; assert.deepEqual(er.calls.map(c => c.afterAnswer), [false, false], 'a second call in the first batch comes before the first is answered');
  const late = scriptedInvoke({ chunks: [toolCall('a', {}), toolCall('b', {})], pauseAfter: [0] }); const lr = await askToolsBy('x', late.invoke, { now: clock(), id: () => 's' })('i', TOOLS); assert.deepEqual(lr.calls.map(c => c.afterAnswer), [false, true], 'a second call after the first was answered');
  const failedAnswer = scriptedInvoke({ chunks: [toolCall('a', {}), toolCall('b', {})], pauseAfter: [0], failToolResult: true }); const fr = await askToolsBy('x', failedAnswer.invoke, { now: clock(), id: () => 's' })('i', TOOLS); assert.deepEqual(fr.calls.map(c => c.name), ['a', 'b'], 'a call whose answer failed is still a call'); assert.deepEqual(fr.calls.map(c => c.afterAnswer), [false, true], 'and counts as answered (the session moved on)');
  // the reply: cut to 200, and null when it is not text
  const long = scriptedInvoke({ text: 'x'.repeat(300) }); assert.equal((await askToolsBy('x', long.invoke)('i', TOOLS)).reply?.length, 200); const none = scriptedInvoke({ text: 7 }); assert.equal((await askToolsBy('x', none.invoke)('i', TOOLS)).reply, null); const missing = scriptedInvoke({ text: undefined }); assert.equal((await askToolsBy('x', missing.invoke)('i', TOOLS)).reply, 'done');
  // every answer is in before the session closes
  const order = scriptedInvoke({ chunks: [toolCall('a', {})] }); await askToolsBy('x', order.invoke)('i', TOOLS); assert.deepEqual(order.events.filter(e => /toolResult|close/.test(e)), ['toolResult:start', 'toolResult:end', 'close:start', 'close:end'], 'answered, then closed');
});

await provesAsync({ ...C, id: 'v6888.s6.askToolsBy_always_closes_and_a_respond_failure_after_calls_keeps_them', sourceRef: 'router/commandRead.ts askToolsBy (try/finally close; respond .catch keeps calls)' }, async () => {
  // a respond that fails after a call keeps the call; the reply is null; the session is closed
  const after = scriptedInvoke({ chunks: [toolCall('timer', { action: 'set', amount: '30', unit: 'seconds' })], failRespond: true }); const r = await askToolsBy('x', after.invoke, { now: clock(), id: () => 's' })('i', TOOLS);
  assert.deepEqual(r.calls.map(c => c.name), ['timer'], 'the call it made before the failure is kept'); assert.equal(r.reply, null); assert.equal(after.of('close').length, 1, 'closed'); assert.equal(after.of('toolResult').length, 1, 'and the call was answered');
  // with no call, the failure is the caller's, and the session is still closed
  const before = scriptedInvoke({ failRespond: true }); await assert.rejects(() => askToolsBy('x', before.invoke, { id: () => 's' })('i', TOOLS), (e: { code?: string }) => e.code === 'respond-failed', 'no call: the failure reaches the caller'); assert.equal(before.of('close').length, 1, 'closed even then');
  // a close that fails does not fail the read; an answer that fails does not either
  const closeFails = scriptedInvoke({ chunks: [toolCall('a', {})], failClose: true }); assert.equal((await askToolsBy('x', closeFails.invoke, { id: () => 's' })('i', TOOLS)).calls.length, 1); const answerFails = scriptedInvoke({ chunks: [toolCall('a', {})], failToolResult: true }); assert.equal((await askToolsBy('x', answerFails.invoke, { id: () => 's' })('i', TOOLS)).calls.length, 1);
  // an open that fails opened nothing: it is the caller's, and nothing else is asked
  const openFails = scriptedInvoke({ failOpen: true }); await assert.rejects(() => askToolsBy('x', openFails.invoke, { id: () => 's' })('i', TOOLS), (e: { code?: string }) => e.code === 'open-failed'); assert.deepEqual(openFails.log.map(l => l.op), ['open'], 'nothing to respond to or close');
  // through readCommand: a respond failure after a call reads that call; before any, the read fails
  const via = async (inv: ReturnType<typeof scriptedInvoke>) => readCommand('A made-up sentence.', { candidate: 'gated', ask: async () => ({ values: { act: true }, ms: 1 }), askTools: askToolsBy('A made-up sentence.', inv.invoke, { now: clock(), id: () => 's' }), choices: CHOICES, now: clock() });
  const kept = await via(scriptedInvoke({ chunks: [toolCall('open', { which: 'app', target: 'Notes', browser: 'default' })], failRespond: true })); assert.deepEqual(kept.commands, [{ kind: 'open_app', name: 'Notes' }], 'the kept call is the read\'s command'); assert.equal(kept.toolMode, 'required');
  await assert.rejects(() => via(scriptedInvoke({ failRespond: true })), (e: { readTrace?: unknown }) => !!e.readTrace, 'no call and a failure: the read throws with what was asked');
});

await provesAsync({ ...C, id: 'v6888.s6.appleCommandAskTools_is_the_apps_asker_through_senses_appleModel', sourceRef: 'router/router.ts appleCommandAskTools (askToolsBy over nativeInvoke senses appleModel); decisionPrompt' }, async () => {
  const seen: Array<{ module: string; op: string; args: Record<string, any>; deadlineMs?: number }> = [];
  setNativeTransportForTests((async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (String(url).replace(/^\/launcher/, '') !== '/tai/native/invoke') return new Response('{}', { status: 404 });
    seen.push({ module: body.module, op: body.op, args: body.args, deadlineMs: body.deadlineMs });
    const frame = (x: unknown) => `${JSON.stringify(x)}\n`;
    if (body.op === 'open') return new Response(frame({ t: 'result', result: { toolMode: 'required' }, receipt: { callId: 'c', ms: 1 } }));
    if (body.op === 'respond') return new Response(frame({ t: 'stream', seq: 1, chunk: { type: 'toolCall', name: 'timer', callId: 'k-1', arguments: { action: 'set', amount: '30', unit: 'seconds' } } }) + frame({ t: 'result', result: { text: 'done' }, receipt: { callId: 'c', ms: 1 } }));
    return new Response(frame({ t: 'result', result: {}, receipt: { callId: 'c', ms: 1 } }));
  }) as typeof fetch);
  try {
    const said = 'A made-up request for a timer.', r = await appleCommandAskTools(said)(GATED_TOOLS_INSTRUCTIONS, TOOLS, undefined, { required: true });
    assert.deepEqual(seen.map(x => [x.module, x.op]), [['appleModel', 'open'], ['appleModel', 'respond'], ['appleModel', 'toolResult'], ['appleModel', 'close']], 'one session through LocAI Senses appleModel');
    assert.equal(seen[0]!.args.toolMode, 'required'); assert.equal(seen[0]!.args.instructions, GATED_TOOLS_INSTRUCTIONS); assert.equal(seen[1]!.args.prompt, decisionPrompt(said, null), 'the prompt is his words, as the read\'s questions get them'); assert.equal(seen[1]!.args.maxTokens, TOOLS_MAX_TOKENS); assert.equal(seen[1]!.args.stream, true);
    assert.deepEqual(seen[2]!.args.callId, 'k-1'); assert.equal(seen[2]!.args.result, 'Noted.'); assert.deepEqual(r.calls.map((c: CommandToolCall) => c.name), ['timer']); assert.equal(r.toolMode, 'required'); assert.equal(r.reply, 'done');
  } finally { setNativeTransportForTests(null); }
});

finishEvidenceSuite('v6.8.8.8 session 6 Gate G — agreed (two questions at once, acts only on yes and not-talk), LocAI checks what was named before it acts, the read acts only on the kinds it may and says so, and the tools session is one asker');
