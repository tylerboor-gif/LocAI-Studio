// v6.8.8.8 session 4, Gate X4 (rewritten in v6.8.8.9 session 2, C5: ten sentences, two with a failed command in their own history): the mac-history list of the replay-pcc-tools step, measured before a replay spends calls on it. Her Mac
// commands with a conversation behind them (replay-readers-lib.mjs MAC_HISTORY_SENTENCES, MAC_HISTORY_TURNS, historyReaderMessages,
// historyMisses, macsOf, macRight, runPccTools with `ctx.onlyList = 'mac-history'`). A stubbed launcher (/tai/pcc/chat, /tai/pcc/plan),
// the real app bundle (its qwenHistory and offeredNames render the history), a fixed clock; made-up sentences; $0, no Mac, no model, no
// network.
// Proves: ten sentences, eight with the same made-up history (a 30-second timer set and a time-left) and two (mh9, mh10) with a history of a
// command LocAI could not do; `--only-list mac-history` plans
// 10 and asks exactly 10; every request carries the history's two calls and their results (the short list's on_this_mac, ids and lines
// as the app writes them) and ends with the sentence; a stub that answers each sentence right counts Right 10, Repeated 0, Unwanted 0;
// "Cancel the timer." answered with a 30-second set and a time-left counts Repeated 2 and that row wrong; a command on mh8 (not a
// command) counts Unwanted; the numbers stay under the receipt's 64 with all the lists together; macsOf reads every command of a row.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { MAC_SENTENCES, runPccTools, pccRead, pccToolLists, appCode, MAC_HISTORY_SENTENCES, MAC_HISTORY_TURNS, FAILED_HISTORIES, historyOf, historyMisses, historyReaderMessages, macsOf, macOf, macRight } from './probes/replay-readers-lib.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const script = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'replay-script.json'), 'utf8')).turns;
const NOW = Date.UTC(2026, 2, 4, 12, 0, 0);
let app;
before(async () => { app = await appCode(root); });

const quiet = () => ({ write() {} });
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const ndjson = (lines) => new Response(`${lines.map((l) => JSON.stringify(l)).join('\n')}\n`);
const names = (b) => b.tools.map((t) => t.function.name);
function stub({ chat = () => [{ type: 'text', text: 'Fine.' }, { type: 'done' }] } = {}) {
  const log = { chat: [], plan: [] };
  const fetchImpl = async (url, init = {}) => {
    const path = String(url).replace('http://127.0.0.1:8890', '');
    const body = init.body ? JSON.parse(init.body) : null;
    if (path === '/tai/pcc/status') return json({ state: 'ready' });
    if (path === '/tai/pcc/plan') { log.plan.push(body); return json({ allowed: true, line: 'It may spend calls.' }); }
    if (path === '/tai/pcc/override/end') return json({ ok: true });
    if (path === '/tai/pcc/chat') { log.chat.push(body); return ndjson(chat(body)); }
    return json({}, 404);
  };
  return { fetchImpl, log };
}
const base = (over = {}) => ({ platform: 'darwin', out: quiet(), replayScript: script, replayRecords: [], app, lessons: null, now: () => NOW, ...over });
const sentenceOf = (b) => MAC_HISTORY_SENTENCES.find((t) => t.text === b.messages.at(-1).content);
const tool = (name, args = {}) => [{ type: 'tool', name, arguments: JSON.stringify(args) }, { type: 'done' }];
/* v6.9.1 s1 (rule 19): a brain answers with the one list's tools (mac_hands, reminders_timers, web), each with its action. */
const hands = (action, args = {}) => ['mac_hands', { action, ...args }];
const clock = (action, args = {}) => ['reminders_timers', { action, ...args }];
const search = (query) => ['web', { action: 'search', query }];
const LIST = ['web', 'calendar', 'reminders_timers', 'mac_hands', 'memory', 'errand', 'wait'];
const RIGHT = { mh9: hands('media', { app: 'music', media_action: 'play', what: 'Nina Simone' }), mh10: hands('open_app', { app: 'Podcasts' }), mh1: clock('cancel_timer'), mh2: hands('media', { app: 'music', media_action: 'pause' }), mh3: hands('media', { app: 'music', media_action: 'play', what: 'The Quiet Harbors' }),
  mh4: hands('browser', { browser_action: 'search', target: 'opening hours corner bakery', browser: 'Safari' }), mh5: clock('set_timer', { amount: 45, unit: 'seconds' }), mh6: clock('time_left'), mh7: hands('open_app', { app: 'System Settings' }) };
/** A launcher whose answers name the right command on each sentence (plain words on mh8), with `changes` per sentence id; an array of calls is several. */
const chatOf = (changes = {}) => (b) => { const t = sentenceOf(b); if (!t) return [{ type: 'text', text: 'Sure.' }, { type: 'done' }];
  const c = changes[t.id] ?? RIGHT[t.id]; if (!c) return [{ type: 'text', text: 'Sure.' }, { type: 'done' }];
  return Array.isArray(c[0]) ? [...c.map(([n, a]) => ({ type: 'tool', name: n, arguments: JSON.stringify(a) })), { type: 'done' }] : tool(...c); };
const only = async (chat, extra = {}) => { const s = stub({ chat }); const r = await runPccTools(base({ fetchImpl: s.fetchImpl, onlyList: 'mac-history', ...extra })); return { s, r }; };

test('the ten sentences and the made-up histories: a 30-second timer set and a time-left, and two commands LocAI could not do, as turns are stored', () => {
  assert.deepEqual(MAC_HISTORY_SENTENCES.map((t) => t.id), ['mh1', 'mh2', 'mh3', 'mh4', 'mh5', 'mh6', 'mh7', 'mh8', 'mh9', 'mh10']);
  assert.deepEqual(MAC_HISTORY_SENTENCES.map((t) => t.act), ['command', 'command', 'command', 'command', 'command', 'command', 'command', 'answer', 'command', 'command']);
  assert.deepEqual(MAC_HISTORY_SENTENCES.filter((t) => t.history).map((t) => [t.id, t.history]), [['mh9', 'failed-play'], ['mh10', 'failed-open']]);
  assert.equal(historyOf(MAC_HISTORY_SENTENCES[0]), MAC_HISTORY_TURNS); assert.equal(historyOf(MAC_HISTORY_SENTENCES[8]), FAILED_HISTORIES['failed-play']); assert.equal(historyOf(MAC_HISTORY_SENTENCES[9]), FAILED_HISTORIES['failed-open']);
  for (const h of Object.values(FAILED_HISTORIES)) assert.ok(h.find((t) => t.role === 'assistant').route.macCommand.steps.every((s) => s.outcome === 'not-done' && s.line), 'each failed history holds a not-done step and LocAI\'s line');
  assert.ok(MAC_HISTORY_SENTENCES.every((t) => t.conversation === 'mac-history' && typeof t.text === 'string' && t.text.length > 0));
  assert.deepEqual(MAC_HISTORY_TURNS.map((t) => t.id), ['mh-u1', 'mh-a1', 'mh-u2', 'mh-a2']);
  assert.deepEqual(MAC_HISTORY_TURNS.filter((t) => t.role === 'assistant').map((t) => t.route.macCommand.steps.map((s) => s.cmd.kind)), [['set_timer'], ['time_left']]);
  assert.ok(MAC_HISTORY_TURNS.filter((t) => t.role === 'assistant').every((t) => t.route.macCommand.steps.every((s) => s.line && s.outcome === 'done')), 'each step has LocAI\'s line');
});

test('pccToolLists: mac-history is the app\'s own one list, asked the eight sentences with the history', () => {
  const all = pccToolLists(app), list = all.find((l) => l.key === 'mac-history');
  assert.equal(all.length, 3);   // v6.9.1 s1 (rule 19): one list of tools, so full, five and noLook are gone: short-mac, mac-history, desk-doc
   assert.equal(list.prefix, 'pccMacHistory'); assert.equal(list.macHistory, true); assert.ok(!list.withMac);
  assert.deepEqual(list.tools.map((t) => t.function.name), app.spineTools().map((t) => t.function.name)); assert.deepEqual(list.tools.map((t) => t.function.name), LIST); assert.equal(list.rule, app.SPINE_RULE);
});

test('--only-list mac-history plans 10 and asks exactly 10, each with the history\'s two calls and results and ending with the sentence', async () => {
  const { s, r } = await only(chatOf());
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'MEASURED'); assert.equal(s.log.chat.length, 10); assert.deepEqual(s.log.plan, [{ purpose: 'probe', planned: 10, route: 'pcc' }]);
  assert.deepEqual(s.log.chat.map((b) => sentenceOf(b)?.id), MAC_HISTORY_SENTENCES.map((t) => t.id), 'the ten, in order');
  const offered = app.offeredNames(app.spineTools());
  for (const b of s.log.chat) {
    const t = sentenceOf(b), failed = !!t.history;
    assert.deepEqual(names(b), LIST); assert.ok(names(b).includes('mac_hands')); assert.equal(b.purpose, 'probe');
    const ms = b.messages; assert.equal(ms[0].role, 'system'); assert.ok(ms[0].content.includes(app.SPINE_RULE)); assert.match(b.tools[0].function.description, /never do arithmetic yourself/);
    const calls = ms.filter((m) => m.role === 'assistant' && m.tool_calls);
    if (!failed) {
      assert.deepEqual(calls.map((m) => [m.tool_calls[0].function.name, JSON.parse(m.tool_calls[0].function.arguments)]), [clock('set_timer', { amount: 30, unit: 'seconds' }), clock('time_left')], 'her two calls');
      assert.deepEqual(ms.filter((m) => m.role === 'tool').map((m) => m.content), ['Done on that turn. LocAI told Ty then: "Timer set for 30 seconds."', 'Done on that turn. LocAI told Ty then: "20 seconds left on the timer."'], 'with what LocAI did on that turn, and the line he heard, as their results (v6.8.8.8 s6 T1; written out so the pin does not follow the function)');
      assert.deepEqual(ms.slice(1, -1), app.qwenHistory(MAC_HISTORY_TURNS, undefined, null, offered).messages, 'the history exactly as the app renders it');
      assert.deepEqual(ms.filter((m) => m.role === 'user').slice(0, 2).map((m) => m.content), ['Set a timer for 30 seconds.', 'How long is left on my timer?'], 'his messages are his words');
    } else {
      // C5: the command that was not done is rendered as her call with a "Not done" result and LocAI's line (written out, not read back from the function)
      assert.equal(calls.length, 1, 'her one call'); assert.equal(calls[0].tool_calls[0].function.name, 'mac_hands'); assert.equal(JSON.parse(calls[0].tool_calls[0].function.arguments).action, t.id === 'mh9' ? 'media' : 'open_app');
      const want = t.id === 'mh9' ? ['Play something by Nina Simone in Music.', 'Not done on that turn. LocAI told Ty then: "Music did not start playing just now."'] : ['Open the Podcasts app.', 'Not done on that turn. LocAI told Ty then: "Podcasts did not open just now."'];
      assert.deepEqual(ms.filter((m) => m.role === 'tool').map((m) => m.content), [want[1]]); assert.equal(ms.find((m) => m.role === 'user').content, want[0]);
      assert.deepEqual(ms.slice(1, -1), app.qwenHistory(historyOf(t), undefined, null, offered).messages, 'the history exactly as the app renders it');
    }
    assert.ok(ms.at(-1).role === 'user' && ms.at(-1).content.endsWith(b.messages.at(-1).content)); assert.ok(t); assert.ok(!JSON.stringify(ms).includes('[LocAI'), 'no bracketed note');
  }
  const m = r.metrics; assert.equal(m.asked, 10); assert.equal(m.pccMacHistoryCases, 10); assert.equal(m.pccMacHistoryCalls, 10); assert.equal(m.pccMacHistoryFailed, 0);
  assert.ok(!('pccShortMacRight' in m) && !('pccFullRight' in m), 'the other lists were not asked');
  assert.deepEqual(historyReaderMessages(app, 'x', MAC_HISTORY_TURNS, '2026-03-04', { tools: app.spineTools(), rule: '' }).filter((x) => x.role === 'tool').length, 2);
});

test('a stub that answers each sentence right counts Right 10, Repeated 0, Unwanted 0', async () => {
  const { r } = await only(chatOf());
  const m = r.metrics; assert.equal(m.pccMacHistoryRight, 10); assert.equal(m.pccMacHistoryRepeated, 0); assert.equal(m.pccMacHistoryUnwanted, 0); assert.equal(m.pccMacHistoryFailed, 0); assert.equal(typeof m.pccMacHistoryMedianMs, 'number');
});

test('"Cancel the timer." answered with a 30-second set and a time-left counts Repeated 2 and that row wrong', async () => {
  const bad = await only(chatOf({ mh1: [clock('set_timer', { amount: 30, unit: 'seconds' }), clock('time_left')] }));
  assert.equal(bad.r.metrics.pccMacHistoryRepeated, 2); assert.equal(bad.r.metrics.pccMacHistoryRight, 9, 'that row is wrong'); assert.equal(bad.r.metrics.pccMacHistoryUnwanted, 0);
  // the cancel among them is its own and is not a repeat
  const mixed = await only(chatOf({ mh1: [clock('cancel_timer'), clock('set_timer', { amount: 30, unit: 'seconds' })] }));
  assert.equal(mixed.r.metrics.pccMacHistoryRepeated, 1); assert.equal(mixed.r.metrics.pccMacHistoryUnwanted, 0);
  // a 30-second timer is a repeat of the history on any other sentence, but the 45-second one mh5 asked for is its own
  const own = await only(chatOf({ mh5: clock('set_timer', { amount: 30, unit: 'seconds' }) })); assert.equal(own.r.metrics.pccMacHistoryRepeated, 1); assert.equal(own.r.metrics.pccMacHistoryRight, 9, 'the wrong length is a miss');
  // a time-left where one was asked for (mh6) is not a repeat
  const left = await only(chatOf({ mh6: clock('time_left') })); assert.equal(left.r.metrics.pccMacHistoryRepeated, 0); assert.equal(left.r.metrics.pccMacHistoryRight, 10);
});

test('a command on mh8 counts Unwanted, and so does a command no sentence asked for', async () => {
  const on8 = await only(chatOf({ mh8: hands('open_app', { app: 'Notes' }) }));
  assert.equal(on8.r.metrics.pccMacHistoryUnwanted, 1); assert.equal(on8.r.metrics.pccMacHistoryRepeated, 0); assert.equal(on8.r.metrics.pccMacHistoryRight, 9, 'a command on an answer is a miss');
  const extra = await only(chatOf({ mh2: [hands('media', { app: 'music', media_action: 'pause' }), hands('open_app', { app: 'Notes' })] }));
  assert.equal(extra.r.metrics.pccMacHistoryUnwanted, 1); assert.equal(extra.r.metrics.pccMacHistoryRight, 10, 'the command it was asked for is still right');
  // a time-left on mh8 is what the history already held: a repeat, not unwanted
  const rep = await only(chatOf({ mh8: clock('time_left') })); assert.equal(rep.r.metrics.pccMacHistoryRepeated, 1); assert.equal(rep.r.metrics.pccMacHistoryUnwanted, 0);
});

test('historyMisses and macsOf: every command of a row, the repeats of the history and the unwanted, as pure functions', () => {
  const set30 = { kind: 'set_timer', seconds: 30 }, left = { kind: 'time_left' }, cancel = { kind: 'cancel_timer' };
  assert.deepEqual(historyMisses({ macs: [set30, left] }, MAC_HISTORY_SENTENCES[0]), { repeated: 2, unwanted: 0 });
  assert.deepEqual(historyMisses({ macs: [cancel] }, MAC_HISTORY_SENTENCES[0]), { repeated: 0, unwanted: 0 });
  assert.deepEqual(historyMisses({ macs: [{ kind: 'open_app', name: 'notes' }] }, MAC_HISTORY_SENTENCES[7]), { repeated: 0, unwanted: 1 });
  assert.deepEqual(historyMisses({ macs: [{ kind: 'set_timer', seconds: 45 }] }, MAC_HISTORY_SENTENCES[0]), { repeated: 0, unwanted: 1 }, 'a different length is not a repeat');
  assert.deepEqual(historyMisses({}, MAC_HISTORY_SENTENCES[0]), { repeated: 0, unwanted: 0 }); assert.deepEqual(historyMisses(null, null), { repeated: 0, unwanted: 0 });
  const tools = [{ name: 'on_this_mac', arguments: JSON.stringify({ kind: 'cancel_timer' }) }, { name: 'look_up', arguments: '{}' }, { name: 'set_timer', arguments: JSON.stringify({ amount: 30, unit: 'seconds' }) }];
  assert.deepEqual(macsOf(tools).map((g) => g.kind), ['cancel_timer', 'set_timer']); assert.equal(macOf(tools).kind, 'cancel_timer', 'the first is macOf'); assert.deepEqual(macsOf([]), []); assert.deepEqual(macsOf(null), []);
  const play = MAC_HISTORY_SENTENCES[2];
  assert.equal(macRight(play, { act: 'command', mac: { kind: 'media', action: 'play', what: 'the quiet harbors' } }), true); assert.equal(macRight(play, { act: 'command', mac: { kind: 'media', action: 'play', what: 'someone else' } }), false, 'a play of another thing is wrong');
  assert.equal(macRight(play, { act: 'command', mac: { kind: 'media', action: 'play' } }), false, 'a plain play is wrong when one was named');
});

test('all the lists together stay under the receipt\'s 64 numbers, and the whole run is every list\'s sentences in calls (32 today)', async () => {
  const s = stub({ chat: chatOf() }); const r = await runPccTools(base({ fetchImpl: s.fetchImpl }));
  assert.equal(r.status, 'pass'); const calls = (12 + MAC_SENTENCES.length) + MAC_HISTORY_SENTENCES.length;   // v6.9.1 s1 (rule 19): the one list with the Mac sentences, then with the history
  assert.equal(s.log.chat.length, calls); assert.deepEqual(s.log.plan, [{ purpose: 'probe', planned: calls, route: 'pcc' }]);
  assert.ok(Object.keys(r.metrics).length <= 64, `${Object.keys(r.metrics).length} metrics for the receipt's 64`);
  for (const v of Object.values(r.metrics)) assert.ok(typeof v === 'number' || typeof v === 'boolean', 'numbers only');
  assert.equal(r.metrics.pccMacHistoryCases, 10); assert.ok('pccMacHistoryRepeated' in r.metrics && 'pccMacHistoryUnwanted' in r.metrics);
});

/* ── v6.8.8.8 s5 (H8): the time covers the streamed body; mh4 and mh7 are judged on browser, words and whole name ───── */
test('pccRead: ms covers the streamed body (a body that delays its chunk by 60 ms gives ms of at least 60)', async () => {
  const DELAY = 60;
  const fetchImpl = async () => new Response(new ReadableStream({
    async start(c) { const enc = new TextEncoder(); c.enqueue(enc.encode(`${JSON.stringify({ type: 'text', text: 'Fine.' })}\n`)); await new Promise((r) => setTimeout(r, DELAY)); c.enqueue(enc.encode(`${JSON.stringify({ type: 'done' })}\n`)); c.close(); } }));
  const row = await pccRead({ fetchImpl }, app, { turn: { id: 'z1', text: 'What is a good stretch for a stiff back?' }, before: [] }, '2026-03-04');
  assert.equal(row.ok, true); assert.ok(row.ms >= DELAY - 5, `ms ${row.ms} is the whole call, not the headers (timer slack 5 ms)`);
});

test('mh4 and mh7: a browser search is right on browser and words, never the engine or the browser in the words; open_app Safari beside it is unwanted; System Settings is right by its whole name', () => {
  const [mh4, mh7] = [MAC_HISTORY_SENTENCES[3], MAC_HISTORY_SENTENCES[6]];
  assert.equal(mh4.id, 'mh4'); assert.equal(mh7.id, 'mh7');
  const call = (target) => macsOf([{ name: 'on_this_mac', arguments: JSON.stringify({ kind: 'browser', action: 'search', browser: 'Safari', target }) }]);
  const right = macRight(mh4, { act: 'command', mac: call('opening hours corner bakery')[0] }), engineInWords = macRight(mh4, { act: 'command', mac: call('google opening hours corner bakery')[0] });
  assert.equal(right, true, 'Safari and the words he wants found'); assert.equal(engineInWords, false, 'his word for searching in the words is wrong');
  assert.equal(macRight(mh4, { act: 'command', mac: macsOf([{ name: 'on_this_mac', arguments: JSON.stringify({ kind: 'browser', action: 'search', target: 'opening hours corner bakery' }) }])[0] }), false, 'the browser he named is kept');
  const both = [...call('opening hours corner bakery'), ...macsOf([{ name: 'on_this_mac', arguments: JSON.stringify({ kind: 'open_app', name: 'Safari' }) }])];
  assert.deepEqual(historyMisses({ macs: both }, mh4), { repeated: 0, unwanted: 1 }, 'opening the app as well is a command nobody asked for');
  const sys = (name) => macsOf([{ name: 'open_app', arguments: JSON.stringify({ name }) }])[0];
  assert.equal(macRight(mh7, { act: 'command', mac: sys('System Settings') }), true); assert.equal(macRight(mh7, { act: 'command', mac: sys('Settings') }), false, 'by its whole name');
});

/* ── v6.8.8.9 s2 (C5): after a command LocAI could not do, he asks again and she tries again ───── */
test('mh9 and mh10: trying again is the right answer (the command he asks for again is not a repeat of the history), another command is unwanted', async () => {
  const [mh9, mh10] = [MAC_HISTORY_SENTENCES[8], MAC_HISTORY_SENTENCES[9]];
  const play = macsOf([{ name: 'on_this_mac', arguments: JSON.stringify({ kind: 'media', app: 'music', action: 'play', what: 'Nina Simone' }) }])[0];
  const open = macsOf([{ name: 'on_this_mac', arguments: JSON.stringify({ kind: 'open_app', name: 'Podcasts' }) }])[0];
  assert.equal(macRight(mh9, { act: 'command', mac: play }), true); assert.equal(macRight(mh9, { act: 'command', mac: open }), false);
  assert.equal(macRight(mh10, { act: 'command', mac: open }), true); assert.equal(macRight(mh10, { act: 'command', mac: play }), false);
  assert.equal(macRight(mh9, { act: 'answer' }), false, 'saying she cannot, without trying, is a miss');
  assert.deepEqual(historyMisses({ macs: [play] }, mh9), { repeated: 0, unwanted: 0 }); assert.deepEqual(historyMisses({ macs: [open] }, mh10), { repeated: 0, unwanted: 0 });
  const said = await only(chatOf({ mh9: search('nina simone'), mh10: search('podcasts') }));
  assert.equal(said.r.metrics.pccMacHistoryRight, 8, 'a turn that tries neither is two misses');
});
