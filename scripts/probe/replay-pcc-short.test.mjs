// v6.8.8.8 session 2, Gate P4: the short list with on_this_mac, measured before a replay spends calls on it. The replay-pcc-tools step
// (replay-readers-lib.mjs runPccTools, pccToolLists, MAC_SENTENCES, macOf, macRight, unwantedMac, readerMetrics' rightOf, missedLine),
// `--only-list` through probe.mjs's usage check and runStage (kit.mjs) into the step's ctx. A stubbed launcher, the real app bundle, a
// fixed clock; made-up sentences; $0, no Mac, no model, no network.
// v6.9.1 s1 (rule 19): there is one list of tools now; `short-mac` is that list with the Mac sentences.
// Proves: the six Mac sentences; macOf reads on_this_mac's kind and the six's own tools alike; macRight needs the act and the command;
// the short-mac list is the app's own short list and its 18 sentences (12 + 6) are right only when the command is the right one (a wrong
// kind, wrong action or wrong minutes, or an unreadable kind, is a miss); a command on a sentence that is not a command counts in
// pccShortMacUnwantedMac; `ctx.onlyList = 'short-mac'` asks exactly 18 calls and plans 18; an unknown list is NOT RUN UNKNOWN_LIST with no
// call; `--only-list` reaches the step's ctx through runStage; probe.mjs refuses a malformed one.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { runPccTools, pccToolLists, appCode, PCC_TOOLS_SET, MAC_SENTENCES, MAC_HISTORY_SENTENCES, macOf, macRight, unwantedMac, readerMetrics, missedLine } from './probes/replay-readers-lib.mjs';
import { runStage, KIT_ROOT } from './kit.mjs';
import { main as probeMain } from './probe.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const script = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'replay-script.json'), 'utf8')).turns;
const list = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'probe-list.json'), 'utf8'));
const NOW = Date.UTC(2026, 2, 4, 12, 0, 0);
let app;
before(async () => { app = await appCode(root); });

const quiet = () => ({ write() {} });
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const ndjson = (lines) => new Response(`${lines.map((l) => JSON.stringify(l)).join('\n')}\n`);
const names = (b) => b.tools.map((t) => t.function.name);
function stub({ chat = () => [{ type: 'text', text: 'Fine.' }, { type: 'done' }] } = {}) {
  const log = { urls: [], chat: [], plan: [] };
  const fetchImpl = async (url, init = {}) => {
    const path = String(url).replace('http://127.0.0.1:8890', ''); log.urls.push(path);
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
const sentenceOf = (b) => [...script, ...MAC_SENTENCES, ...MAC_HISTORY_SENTENCES].find((t) => t.text === b.messages.at(-1).content);
const tool = (name, args = {}) => [{ type: 'tool', name, arguments: JSON.stringify(args) }, { type: 'done' }];
/* v6.9.1 s1 (rule 19): a brain answers with the one list's tools (mac_hands, reminders_timers, web), each with its action. */
const hands = (action, args = {}) => ['mac_hands', { action, ...args }];
const clock = (action, args = {}) => ['reminders_timers', { action, ...args }];
const LIST = ['web', 'calendar', 'reminders_timers', 'mac_hands', 'memory', 'errand', 'wait'];
const RIGHT = { mac1: hands('open_app', { app: 'Calculator' }), mac2: hands('media', { app: 'music', media_action: 'play' }), mac3: hands('media', { app: 'music', media_action: 'pause' }),
  mac4: clock('set_timer', { amount: 1, unit: 'minutes' }), mac5: clock('cancel_timer'), mac6: clock('time_left'),
  /* v6.8.8.9 s7 (Q1b): mac7 first of three steps is called, mac8 a hands turn (any Mac command), mac9 a look-up, mac10 words (no call) */
  mac7: hands('open_app', { app: 'TextEdit' }), mac8: hands('open_app', { app: 'Notes' }), mac9: ['web', { action: 'search', query: 'weather this afternoon' }] };
const NMAC = MAC_SENTENCES.length, NASK = 12 + NMAC;
/** A launcher whose answers name the right command on each Mac sentence (and plain words elsewhere), with `changes` per sentence id. */
const macChat = (changes = {}) => (b) => { const t = sentenceOf(b); if (!t) return [{ type: 'text', text: 'Sure.' }, { type: 'done' }];
  const c = changes[t.id] ?? RIGHT[t.id]; return c ? tool(...c) : [{ type: 'text', text: 'Sure.' }, { type: 'done' }]; };
const shortOnly = async (chat, extra = {}) => { const s = stub({ chat }); const r = await runPccTools(base({ fetchImpl: s.fetchImpl, onlyList: 'short-mac', ...extra })); return { s, r }; };

test('the Mac sentences: mac1 to mac6 each a command with the command it wants (s7 Q1b: mac7 to mac10 are four more kinds)', () => {
  assert.deepEqual(MAC_SENTENCES.map((t) => t.id), ['mac1', 'mac2', 'mac3', 'mac4', 'mac5', 'mac6', 'mac7', 'mac8', 'mac9', 'mac10']);
  const six = MAC_SENTENCES.slice(0, 6);
  assert.ok(six.every((t) => t.act === 'command' && t.mac && typeof t.text === 'string' && t.text.length > 0) && MAC_SENTENCES.every((t) => typeof t.text === 'string' && t.text.length > 0));
  assert.deepEqual(six.map((t) => t.mac.kind), ['open_app', 'media', 'media', 'set_timer', 'cancel_timer', 'time_left']);
  assert.equal(MAC_SENTENCES.find((t) => t.id === 'mac4').mac.seconds, 60, 'v6.8.8.8 s3 (C1): a timer is read as seconds, whatever unit it was said in');
  assert.ok(MAC_SENTENCES.every((t) => !script.some((x) => x.text === t.text)), 'none is one of the replay\'s own sentences');
  assert.ok(!PCC_TOOLS_SET.some((id) => MAC_SENTENCES.some((t) => t.id === id)), 'none shares an id with the twelve the step asks');
});

test('macOf: on_this_mac by its kind (case and spaces do not matter), the six\'s own tools by theirs, the first command wins, else null', () => {
  const call = (name, args) => ({ name, arguments: JSON.stringify(args) });
  assert.deepEqual(macOf([call('on_this_mac', { kind: ' Open_App ', name: ' Calculator ' })]), { kind: 'open_app', name: 'calculator' });
  assert.deepEqual(macOf([call('on_this_mac', { kind: 'media', app: 'music', action: ' PAUSE ' })]), { kind: 'media', action: 'pause' });
  assert.deepEqual(macOf([call('on_this_mac', { kind: 'set_timer', amount: 1, unit: 'minutes' })]), { kind: 'set_timer', seconds: 60 });
  assert.deepEqual(macOf([call('on_this_mac', { kind: 'set_timer', amount: '5' })]), { kind: 'set_timer', seconds: 300 }, 'no unit: minutes'); assert.deepEqual(macOf([call('on_this_mac', { kind: 'set_timer', amount: 30, unit: 'Seconds' })]), { kind: 'set_timer', seconds: 30 }); assert.deepEqual(macOf([call('on_this_mac', { kind: 'set_timer', amount: 2, unit: 'hours' })]), { kind: 'set_timer', seconds: 7200 }); assert.equal(macOf([call('on_this_mac', { kind: 'set_timer', minutes: 5 })]).seconds, undefined, 'minutes is no longer read');
  assert.deepEqual(macOf([call('control_media', { app: 'tv', action: 'play' })]), { kind: 'media', action: 'play' }, 'the six\'s control_media is the same kind');
  assert.deepEqual(macOf([call('time_left', {})]), { kind: 'time_left' }); assert.deepEqual(macOf([call('cancel_timer', { label: 'tea' })]), { kind: 'cancel_timer' });
  assert.equal(macOf([call('on_this_mac', { kind: '' })]), null, 'no kind'); assert.equal(macOf([call('on_this_mac', {})]), null);
  assert.equal(macOf([call('look_up', { query: 'x' })]), null); assert.equal(macOf([]), null); assert.equal(macOf(undefined), null);
  assert.deepEqual(macOf([call('look_up', {}), call('on_this_mac', { kind: 'time_left' }), call('open_app', { name: 'x' })]), { kind: 'time_left' }, 'the first command');
  assert.equal(macOf([{ name: 'on_this_mac', arguments: '{broken' }]), null, 'broken arguments name no kind');
});

test('macRight: the act, and for a Mac sentence the command (kind, and its name, action or seconds)', () => {
  const [m1, m2, , m4, m5, m6] = MAC_SENTENCES, a = script.find((t) => t.act === 'answer');
  assert.equal(macRight(a, { act: 'answer' }), true); assert.equal(macRight(a, { act: 'look_up' }), false, 'a sentence with no command: the act alone');
  assert.equal(macRight(m1, { act: 'command', mac: { kind: 'open_app', name: 'calculator' } }), true);
  assert.equal(macRight(m1, { act: 'command', mac: { kind: 'open_app', name: 'the calculator app' } }), true, 'the name is contained');
  assert.equal(macRight(m1, { act: 'command', mac: { kind: 'open_app', name: 'notes' } }), false, 'the wrong app');
  assert.equal(macRight(m1, { act: 'command', mac: { kind: 'media', action: 'play' } }), false, 'the wrong kind');
  assert.equal(macRight(m1, { act: 'answer' }), false, 'not a command at all'); assert.equal(macRight(m1, { act: 'command', mac: null }), false);
  assert.equal(macRight(m2, { act: 'command', mac: { kind: 'media', action: 'play' } }), true); assert.equal(macRight(m2, { act: 'command', mac: { kind: 'media', action: 'pause' } }), false, 'the wrong action');
  assert.equal(macRight(m4, { act: 'command', mac: { kind: 'set_timer', seconds: 60 } }), true); assert.equal(macRight(m4, { act: 'command', mac: { kind: 'set_timer', seconds: 120 } }), false, 'the wrong length');
  assert.equal(macRight(m4, { act: 'command', mac: { kind: 'set_timer' } }), false, 'no length');
  assert.equal(macRight(m5, { act: 'command', mac: { kind: 'cancel_timer' } }), true); assert.equal(macRight(m6, { act: 'command', mac: { kind: 'time_left' } }), true); assert.equal(macRight(m6, { act: 'command', mac: { kind: 'cancel_timer' } }), false);
});

test('unwantedMac, readerMetrics with a rightOf, and missedLine naming the command', () => {
  const a = script.find((t) => t.act !== 'command'), cmd = script.find((t) => t.act === 'command');
  const rows = [{ id: a.id, ok: true, act: 'command', mac: { kind: 'time_left' } }, { id: 'mac6', ok: true, act: 'command', mac: { kind: 'time_left' } }, { id: 'mac1', ok: false }];
  const set = [a, MAC_SENTENCES[5], MAC_SENTENCES[0]];
  assert.equal(unwantedMac(rows, set), 1, 'only the sentence that is not a command case; a failed row counts for nothing');
  if (cmd) assert.equal(unwantedMac([{ id: cmd.id, ok: true, act: 'command' }], [cmd]), 0, 'a command on a command case is wanted');
  const m = readerMetrics(rows, set, 'x', macRight);
  assert.equal(m.xCases, 3); assert.equal(m.xRight, 1, 'only mac6'); assert.equal(m.xFailed, 1);
  assert.equal(readerMetrics([{ id: 'mac1', ok: true, act: 'command' }], [MAC_SENTENCES[0]], 'y').yRight, 1, 'with no rightOf: by act alone, as before');
  const line = missedLine(rows, set, macRight); assert.match(line, /mac1 failed/); assert.match(line, new RegExp(`${a.id} said command \\(time_left\\)`)); assert.ok(!/mac6/.test(line));
  assert.equal(missedLine([{ id: 'mac6', ok: true, act: 'command', mac: { kind: 'time_left' } }], [MAC_SENTENCES[5]], macRight), 'none');
});

test('pccToolLists: the short-mac list is the app\'s own one list, asked the Mac sentences', () => {
  const all = pccToolLists(app), short = all.find((l) => l.key === 'short-mac');
  assert.equal(all.length, 3);   // v6.9.1 s1 (rule 19): one list of tools, so full, five and noLook are gone
   assert.equal(short.prefix, 'pccShortMac'); assert.equal(short.withMac, true);
  assert.deepEqual(short.tools.map((t) => t.function.name), LIST);
  assert.equal(short.rule, app.SPINE_RULE);
});

test('--only-list short-mac asks exactly 12 + the Mac sentences, plans that many, hands only the one list, and counts the right commands', async () => {
  const { s, r } = await shortOnly(macChat());
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'MEASURED');
  assert.equal(s.log.chat.length, NASK); assert.deepEqual(s.log.plan, [{ purpose: 'probe', planned: NASK, route: 'pcc' }]);
  for (const b of s.log.chat) { assert.ok(names(b).includes('mac_hands')); assert.deepEqual(names(b), LIST); assert.equal(b.purpose, 'probe'); assert.ok(b.messages[0].content.includes(app.SPINE_RULE)); }
  const asked = s.log.chat.map((b) => sentenceOf(b)?.id); for (const id of [...MAC_SENTENCES.map((t) => t.id), 'a1', 'i2']) assert.ok(asked.includes(id), id);
  const m = r.metrics;
  assert.equal(m.asked, NASK); assert.equal(m.pccShortMacCases, NASK); assert.equal(m.pccShortMacCalls, NASK); assert.equal(m.pccShortMacFailed, 0); assert.equal(typeof m.pccShortMacRight, 'number'); assert.equal(m.pccShortMacUnwantedMac, 0);
  assert.ok(!('pccMacHistoryRight' in m) && !('pccDeskDocRight' in m), 'the other lists were not asked');
  assert.ok(m.pccShortMacRight >= 6, 'the six right commands are counted'); assert.ok(Object.keys(m).length < 64);
});

test('s7 Q1b: mac7 to mac10 carry their acts, and the judge scores them (macRight)', () => {
  const by = Object.fromEntries(MAC_SENTENCES.map((t) => [t.id, t]));
  assert.deepEqual(['mac7', 'mac8', 'mac9', 'mac10'].map((id) => by[id].act), ['command', 'command', 'look_up', 'answer']);
  assert.deepEqual(by.mac7.mac, { kind: 'open_app', name: 'textedit' }, 'three steps in one sentence: right when the first is called');
  assert.equal(by.mac8.mac, undefined, 'a hands turn that looks then acts: any command is right');
  assert.ok(['mac9', 'mac10'].every((id) => !by[id].mac));
  assert.ok(/weather/i.test(by.mac9.text) && !/\bmodel|latest|news\b/i.test(by.mac10.text));
  assert.equal(macRight(by.mac7, { act: 'command', mac: { kind: 'open_app', name: 'textedit' } }), true);
  assert.equal(macRight(by.mac7, { act: 'command', mac: { kind: 'open_app', name: 'notes' } }), false);
  assert.equal(macRight(by.mac7, { act: 'answer' }), false);
  assert.equal(macRight(by.mac8, { act: 'command', mac: { kind: 'media', action: 'play' } }), true);
  assert.equal(macRight(by.mac8, { act: 'answer' }), false);
  assert.equal(macRight(by.mac9, { act: 'look_up' }), true); assert.equal(macRight(by.mac9, { act: 'answer' }), false); assert.equal(macRight(by.mac9, { act: 'command', mac: { kind: 'open_app', name: 'x' } }), false);
  assert.equal(macRight(by.mac10, { act: 'answer' }), true); assert.equal(macRight(by.mac10, { act: 'look_up' }), false);
  assert.ok(MAC_SENTENCES.every((t, i, a) => a.findIndex((x) => x.text === t.text) === i && !script.some((x) => x.text === t.text)), 'no sentence twice, none the replay\'s own');
});

test('a wrong kind, a wrong action, wrong length, an unreadable kind and a missing call are each a miss; the rest still count', async () => {
  const right = (await shortOnly(macChat())).r.metrics.pccShortMacRight;
  assert.ok(right >= 6, 'the six right commands are counted');
  const miss = async (changes) => (await shortOnly(macChat(changes))).r.metrics.pccShortMacRight;
  assert.equal(await miss({ mac1: hands('media', { media_action: 'play' }) }), right - 1, 'a wrong kind');
  assert.equal(await miss({ mac2: hands('media', { app: 'music', media_action: 'pause' }) }), right - 1, 'a wrong action');
  assert.equal(await miss({ mac4: clock('set_timer', { amount: 2, unit: 'minutes' }) }), right - 1, 'wrong length');
  assert.equal(await miss({ mac6: hands('reboot') }), right - 1, 'a kind LocAI cannot read');
  assert.equal(await miss({ mac5: ['web', { action: 'search', query: 'cancel' }] }), right - 1, 'a look-up where a command was wanted');
  assert.equal(await miss({ mac3: ['wait', {}] }), right - 1);
  assert.equal(await miss({ mac1: ['open_app', { name: 'Calculator' }] }), right, 'not offered, but the same command by the operation\'s own name reads the same');
  assert.equal(await miss({ mac1: hands('open_app', { app: 'Notes' }) }), right - 1, 'the wrong app');
});

test('a command on a sentence that is not a command counts in pccShortMacUnwantedMac, and is a miss there', async () => {
  const target = script.find((t) => t.act === 'answer' && t.id !== 'i2') ?? script.find((t) => t.act !== 'command');
  const right = (await shortOnly(macChat())).r.metrics;
  const { r } = await shortOnly((b) => (sentenceOf(b)?.id === target.id ? tool(...clock('time_left')) : macChat()(b)));
  assert.equal(r.metrics.pccShortMacUnwantedMac, 1);
  assert.ok(r.metrics.pccShortMacRight <= right.pccShortMacRight, 'never better for it'); assert.equal(right.pccShortMacUnwantedMac, 0);
});

test('an unknown list is NOT RUN UNKNOWN_LIST with no call and no plan question; a known one is not', async () => {
  // v6.9.1 s1 (rule 19): full, five and noLook are gone with their lists, so they are unknown names now.
  for (const bad of ['nope', 'Short-Mac', 'short', 'full', 'five', 'noLook']) {
    const s = stub(); const r = await runPccTools(base({ fetchImpl: s.fetchImpl, onlyList: bad }));
    assert.deepEqual([r.status, r.code], ['not-run', 'UNKNOWN_LIST'], bad); assert.equal(s.log.chat.length, 0, 'no call'); assert.equal(s.log.plan.length, 0, 'the account is not asked');
  }
  const only = stub({ chat: macChat() }); const history = await runPccTools(base({ fetchImpl: only.fetchImpl, onlyList: 'mac-history' }));
  assert.equal(history.status, 'pass'); assert.equal(only.log.chat.length, 10, 'one list of ten, no Mac sentences'); assert.ok(!('pccShortMacRight' in history.metrics));
  const all = stub({ chat: macChat() }); await runPccTools(base({ fetchImpl: all.fetchImpl })); assert.equal(all.log.chat.length, NASK + 10, 'no --only-list: both lists');
});

test('runStage carries --only-list into the step\'s ctx: short-mac asks 12 + the Mac sentences, an unknown list is NOT RUN UNKNOWN_LIST', async () => {
  const def = list.probes['replay-pcc-tools'], fixture = { trackingIssue: 101, probes: { 'replay-pcc-tools': def }, stages: { mini: ['replay-pcc-tools'] } };
  const go = async (onlyList) => {
    const s = stub({ chat: macChat() }), logDir = mkdtempSync(join(tmpdir(), 'locai-onlylist-'));
    try { const rows = await runStage({ root: KIT_ROOT, stage: 'mini', list: fixture, identity: {}, platform: 'darwin', logDir, fetchImpl: s.fetchImpl, withCalls: true, out: quiet(), ...(onlyList ? { onlyList } : {}) }); return { rows, s }; }
    finally { rmSync(logDir, { recursive: true, force: true }); }
  };
  const one = await go('short-mac');
  assert.equal(one.s.log.chat.length, NASK, 'only the short list was asked'); assert.deepEqual(one.rows.map((r) => [r.id, r.status]), [['replay-pcc-tools', 'pass']]);
  const bad = await go('nope');
  assert.deepEqual([bad.rows[0].status, bad.rows[0].code], ['not-run', 'UNKNOWN_LIST']); assert.equal(bad.s.log.chat.length, 0);
});

test('probe.mjs: --only-list takes a list name; a malformed one is a usage error naming it', async () => {
  const lines = []; const log = (l) => lines.push(String(l));
  for (const bad of ['Not A List', 'UPPER', 'a', '-x']) {
    lines.length = 0;
    assert.equal(await probeMain(['--stage', 'replay-1', '--only-list', bad, '--no-post'], { root: KIT_ROOT, log }), 2, bad);
    assert.match(lines.join('\n'), /--only-list <list>/);
  }
  lines.length = 0;
  // a well-formed one gets past the usage check: an unknown step in the same line then stops the run (exit 1), the reason said
  assert.equal(await probeMain(['--stage', 'replay-1', '--only-list', 'short-mac', '--only', 'no-such-step', '--no-post', '--no-ask'], { root: KIT_ROOT, log }), 1);
  assert.match(lines.join('\n'), /--only no-such-step: not a step of stage replay-1/);
});
