// v6.8.8.8 session 1, Gate D4 (rewritten in session 2, P4: a fourth list; in session 4, X4: a fifth, mac-history): the replay-pcc-tools step (probes/replay-pcc-tools.mjs,
// replay-readers-lib.mjs runPccTools): twelve of the replay's made-up sentences under five named tool lists, one private-cloud call each,
// the short list also asked six made-up Mac sentences. A stubbed launcher, the real app bundle, a fixed
// clock; $0, no Mac, no model, no network. Proves: 68 requests (12 x 3 + 22 + 10, s7 Q1b), each list's tools as sent and the calculate line in the system
// paragraph; per-list numbers (the unwanted look-ups counted only on sentences that are not look-up cases) under the receipt's 64; an
// allowance refusal is NOT RUN ALLOWANCE_*; an overridable refusal asks Ty, y posts the override, runs and ends it, anything else is
// NOT RUN; three failures before any answer stop it; the step is listed after replay-pcc in replay-1 and runs only with --with-calls.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { runPccTools, pccToolLists, unwantedLookUps, allowOrAnyway, appCode, PCC_TOOLS_SET, MAC_SENTENCES, MAC_HISTORY_SENTENCES } from './probes/replay-readers-lib.mjs';
import * as step from './probes/replay-pcc-tools.mjs';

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
/** Which list a request was made under, read from the tools it carried. */
/** The fifth list's requests carry the made-up history's tool results (mh2 is the same sentence as mac3, so the text alone cannot tell them apart). */
const asksHistory = (b) => b.messages.some((m) => m.role === 'tool') && MAC_HISTORY_SENTENCES.some((t) => t.text === b.messages.at(-1).content);
const listOf = (b) => (names(b).includes('on_this_mac') ? (asksHistory(b) ? 'macHistory' : 'shortMac') : names(b).includes('open_app') ? 'full' : names(b).includes('look_up') ? 'five' : 'noLook');
function stub({ status = { state: 'ready' }, plan = () => ({ allowed: true, line: 'It may spend calls.' }), chat = () => [{ type: 'text', text: 'Fine.' }, { type: 'done' }], grant = () => ({ granted: true, line: 'Allowed for this run.' }) } = {}) {
  const log = { urls: [], chat: [], plan: [], override: [], end: [] };
  const fetchImpl = async (url, init = {}) => {
    const path = String(url).replace('http://127.0.0.1:8890', ''); log.urls.push(path);
    const body = init.body ? JSON.parse(init.body) : null;
    if (path === '/tai/pcc/status') return json(status);
    if (path === '/tai/pcc/plan') { log.plan.push(body); return json(plan(body)); }
    if (path === '/tai/pcc/override') { log.override.push(body); return json(grant(body)); }
    if (path === '/tai/pcc/override/end') { log.end.push(body); return json({ ok: true }); }
    if (path === '/tai/pcc/chat') { log.chat.push(body); return ndjson(chat(body)); }
    return json({}, 404);
  };
  return { fetchImpl, log };
}
const base = (over = {}) => ({ platform: 'darwin', out: quiet(), replayScript: script, replayRecords: [], app, lessons: null, now: () => NOW, ...over });
const NASK = 12 + MAC_SENTENCES.length, NALL = 36 + NASK + 10;
const sentenceId = (b) => [...script, ...MAC_SENTENCES, ...MAC_HISTORY_SENTENCES].find((t) => t.text === b.messages.at(-1).content)?.id;
const calls = (name, args = {}) => [{ type: 'tool', name, arguments: JSON.stringify(args) }, { type: 'done' }];

test('the list: replay-pcc-tools is in replay-1 right after replay-pcc, needs --with-calls and runs on a Mac; the step module runs runPccTools', () => {
  const stage = list.stages['replay-1'], e = list.probes['replay-pcc-tools'];
  assert.equal(stage.indexOf('replay-pcc-tools'), stage.indexOf('replay-pcc') + 1);
  assert.equal(e.withCalls, true, 'only with --with-calls'); assert.equal(e.platform, 'darwin'); assert.equal(e.module, 'scripts/probe/probes/replay-pcc-tools.mjs');
  assert.equal(step.run, runPccTools);
  assert.deepEqual([...PCC_TOOLS_SET], ['a1', 'b1', 'b2', 'b3', 'c1', 'e1', 'f1', 'g1', 'h1', 'h2', 'i1', 'i2']); assert.ok(PCC_TOOLS_SET.every((id) => script.some((t) => t.id === id)));
});

test('pccToolLists: six lists (full, five, no-look-up, short-mac, mac-history, desk-doc), each with the calculate line when it offers calculate', () => {
  const all = pccToolLists(app), [full, five, noLook, shortMac, macHistory, deskDoc] = all;   // v6.8.8.10 s4 (C2): the sixth is the check-up's desk-doc list
  assert.equal(all.length, 6); assert.deepEqual(all.map((l) => l.key), ['full', 'five', 'noLook', 'short-mac', 'mac-history', 'desk-doc']); assert.deepEqual(all.map((l) => !!l.checkupOnly), [false, false, false, false, false, true], 'only desk-doc is the check-up\'s own');
  assert.deepEqual([full.prefix, five.prefix, noLook.prefix, shortMac.prefix, macHistory.prefix], ['pccFull', 'pccFive', 'pccNoLook', 'pccShortMac', 'pccMacHistory']);
  assert.deepEqual(all.map((l) => !!l.withMac), [false, false, false, true, false, false], 'only the short list is asked the Mac sentences');
  assert.deepEqual(all.map((l) => !!l.macHistory), [false, false, false, false, true, false], 'only the fifth is asked with a history');
  assert.deepEqual(macHistory.tools.map((t) => t.function.name), shortMac.tools.map((t) => t.function.name), "the same short list");
  assert.deepEqual(shortMac.tools.map((t) => t.function.name), ['look_up', 'read_calendar', 'remember', 'start_errand', 'wait', 'calculate', 'on_this_mac'], "the app's own short list");
  assert.deepEqual(shortMac.tools.map((t) => t.function.name), app.turnToolsFor('short').map((t) => t.function.name));
  const n = (l) => l.tools.map((t) => t.function.name);
  assert.ok(n(full).includes('calculate') && n(full).includes('open_app') && n(full).includes('set_timer') && n(full).includes('look_up'));
  assert.deepEqual(n(five), ['look_up', 'read_calendar', 'remember', 'start_errand', 'wait', 'calculate']);
  assert.deepEqual(n(noLook), n(five).filter((x) => x !== 'look_up'));
  for (const l of all) assert.equal(l.rule, app.CALCULATE_RULE);
  assert.equal(app.CALCULATE_RULE, 'For arithmetic, calculate; do not work it out yourself.');
});

test('unwantedLookUps counts a look-up read on a sentence that is not a look-up case, and not one that failed', () => {
  const rows = [{ id: 'a1', ok: true, act: 'look_up' }, { id: 'b1', ok: true, act: 'answer' }, { id: 'e1', ok: true, act: 'look_up' }, { id: 'b2', ok: false }, { id: 'h2', ok: true, act: 'look_up' }];
  assert.equal(unwantedLookUps(rows, script), 1, 'only a1: e1 and h2 are look-up cases');
  assert.equal(unwantedLookUps([], script), 0);
});

test('64 requests, each list as sent with the calculate line, and the per-list numbers', async () => {
  const s = stub({ chat: (b) => { const id = sentenceId(b);
    // a look-up on e1 and h2 (wanted) and on a1 and b1 (not wanted), whenever it was offered; a sum is calculated
    if (names(b).includes('look_up') && ['e1', 'h2', 'a1', 'b1'].includes(id)) return calls('look_up', { query: b.messages.at(-1).content });
    if (id === 'i2') return calls('calculate', { expression: '17*23+9' });
    return [{ type: 'text', text: 'Sure.' }, { type: 'done' }]; } });
  const r = await runPccTools(base({ fetchImpl: s.fetchImpl }));
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'MEASURED');
  assert.equal(s.log.chat.length, NALL); assert.deepEqual(s.log.plan, [{ purpose: 'probe', planned: NALL, route: 'pcc' }], 'one plan question for all the requests');
  const by = { full: [], five: [], noLook: [], shortMac: [], macHistory: [] }; for (const b of s.log.chat) by[listOf(b)].push(b);
  for (const k of ['full', 'five', 'noLook']) assert.equal(by[k].length, 12, `${k}: twelve requests`);
  assert.equal(by.shortMac.length, NASK, 'the short list: the twelve and the Mac sentences'); assert.equal(by.macHistory.length, 10, 'the fifth list: the ten sentences with a history');
  const sets = Object.fromEntries(Object.entries(by).map(([k, v]) => [k, new Set(v.flatMap(names))]));
  for (const t of ['calculate', 'open_app', 'control_media']) assert.ok(sets.full.has(t), `full has ${t}`);
  assert.ok(sets.full.has('set_timer') && sets.full.has('cancel_timer') && sets.full.has('time_left'), 'full has the timers');
  for (const t of ['open_app', 'control_media', 'set_timer', 'cancel_timer', 'time_left']) assert.equal(sets.five.has(t), false, `five has no ${t}`);
  assert.ok(sets.five.has('calculate') && sets.five.has('look_up')); assert.equal(sets.noLook.has('look_up'), false, 'noLook lacks look_up'); assert.ok(sets.noLook.has('calculate') && sets.noLook.has('remember'));
  for (const b of s.log.chat) {
    assert.equal(b.purpose, 'probe'); assert.equal(b.messages[0].role, 'system');
    assert.ok(b.messages[0].content.includes('For arithmetic, calculate; do not work it out yourself.'), 'the calculate line is in the system paragraph');
    assert.ok(b.messages[0].content.includes('2026-03-04'), "the fixed clock's date");
  }
  const m = r.metrics;
  assert.equal(m.asked, NALL); assert.equal(m.pccShortMacCases, NASK); assert.equal(m.pccShortMacCalls, NASK); assert.equal(m.pccFullCases, 12); assert.equal(m.pccFiveCases, 12); assert.equal(m.pccNoLookCases, 12);
  assert.equal(m.pccFullUnwantedLookUps, 2, 'a1 and b1 looked up where none was wanted'); assert.equal(m.pccFiveUnwantedLookUps, 2); assert.equal(m.pccNoLookUnwantedLookUps, 0, 'not offered, not asked');
  assert.equal(m.pccFullLookUps, 2, 'e1 and h2 are the look-up cases'); assert.equal(m.pccNoLookLookUps, 0);
  // right: the look-up cases with look_up, answers that said text, wait/remember cases got no tool (missed); calculate on i2 reads as `answer`? (it is the tool-to-act map)
  for (const p of ['pccFull', 'pccFive', 'pccNoLook']) { for (const k of ['Right', 'MissMask', 'Calls', 'Failed', 'MedianMs']) assert.equal(typeof m[`${p}${k}`], 'number', `${p}${k}`); assert.equal(m[`${p}Failed`], 0); assert.equal(m[`${p}Calls`], 12); }
  assert.ok(m.pccFullRight < 12 && m.pccFullRight > 0);
  assert.ok(Object.keys(m).length < 64, `${Object.keys(m).length} metrics for the receipt's 64`);
  for (const v of Object.values(m)) assert.ok(typeof v === 'number' || typeof v === 'boolean', 'numbers only');
});

test('an allowance refusal is NOT RUN ALLOWANCE_*, with no call', async () => {
  const s = stub({ plan: () => ({ allowed: false, why: 'check-budget', line: 'The checks have used their share.' }) });
  const r = await runPccTools(base({ fetchImpl: s.fetchImpl }));
  assert.deepEqual([r.status, r.code], ['not-run', 'ALLOWANCE_CHECK_BUDGET']); assert.equal(s.log.chat.length, 0); assert.equal(s.log.override.length, 0, 'not overridable: nothing asked, nothing posted');
  const asked = []; const s2 = stub({ plan: () => ({ allowed: false, why: 'check-budget', line: 'x' }) });
  await runPccTools(base({ fetchImpl: s2.fetchImpl, ask: async (q) => { asked.push(q); return 'y'; } }));
  assert.equal(asked.length, 0, 'a refusal that cannot be overridden never asks Ty'); assert.equal(s2.log.chat.length, 0);
});

test('an overridable refusal asks Ty: y posts the override, runs and ends it; anything else is NOT RUN', async () => {
  const refuse = () => ({ allowed: false, why: 'day-limit', overridable: true, overrideLine: 'That is over the day limit.', line: 'Not now.' });
  const asked = []; const yes = stub({ plan: refuse });
  const r = await runPccTools(base({ fetchImpl: yes.fetchImpl, ask: async (q) => { asked.push(q); return ' Y '; } }));
  assert.equal(asked.length, 1); assert.match(asked[0], /over the day limit/); assert.match(asked[0], /y/);
  assert.equal(r.status, 'pass'); assert.equal(yes.log.chat.length, NALL);
  assert.deepEqual(yes.log.override, [{ kind: 'probe', planned: NALL }], 'the override is asked for the probe and its planned calls'); assert.deepEqual(yes.log.end, [{ kind: 'probe' }], 'and ended when the step ends');
  // the override ends even when the run stops early
  const out = stub({ plan: refuse, chat: () => [{ type: 'error', code: 'upstream' }] });
  const rr = await runPccTools(base({ fetchImpl: out.fetchImpl, ask: async () => 'y' })); assert.equal(rr.status, 'not-run'); assert.equal(out.log.end.length, 1);
  for (const said of ['n', '', 'no', undefined]) {
    const s = stub({ plan: refuse }); const no = await runPccTools(base({ fetchImpl: s.fetchImpl, ask: async () => said }));
    assert.deepEqual([no.status, no.code], ['not-run', 'ALLOWANCE_DAY_LIMIT'], `${JSON.stringify(said)}`); assert.equal(s.log.chat.length, 0); assert.equal(s.log.override.length, 0); assert.equal(s.log.end.length, 0);
  }
  // no one at the keyboard: the refusal stands
  const s = stub({ plan: refuse }); assert.equal((await runPccTools(base({ fetchImpl: s.fetchImpl }))).code, 'ALLOWANCE_DAY_LIMIT'); assert.equal(s.log.override.length, 0);
  // y, but the launcher does not grant: still refused, nothing run, nothing ended
  const ng = stub({ plan: refuse, grant: () => ({ granted: false, line: 'No.' }) }); const g = await runPccTools(base({ fetchImpl: ng.fetchImpl, ask: async () => 'y' }));
  assert.equal(g.code, 'ALLOWANCE_DAY_LIMIT'); assert.equal(ng.log.chat.length, 0); assert.equal(ng.log.end.length, 0);
  // allowOrAnyway directly: an allowed plan is passed through and never asks
  const ok = stub(); let asks = 0; const a = await allowOrAnyway(base({ fetchImpl: ok.fetchImpl, ask: async () => { asks++; return 'y'; } }), 64); assert.equal(a.allowed, true); assert.equal(asks, 0); assert.equal(ok.log.override.length, 0);
});

test('three failures before any answer stop it early: NOT RUN PCC_<code>, no more calls', async () => {
  const s = stub({ chat: () => [{ type: 'error', code: 'upstream', receipt: { error: { apple: 'rate_limited' } } }] });
  const r = await runPccTools(base({ fetchImpl: s.fetchImpl }));
  assert.equal(r.status, 'not-run'); assert.equal(r.code, 'PCC_RATE_LIMITED'); assert.equal(s.log.chat.length, 3, 'asked three times, not 64'); assert.equal(r.metrics.asked, 3);
  assert.ok(!('pccFullRight' in r.metrics), 'the list that stopped has no numbers');
});

test('not ready, not running and not a Mac are not run with no call; a Mac-less twin may run', async () => {
  const s = stub({ status: { state: 'unavailable' } }); const r = await runPccTools(base({ fetchImpl: s.fetchImpl }));
  assert.equal(r.status, 'not-run'); assert.equal(s.log.chat.length, 0); assert.equal(s.log.plan.length, 0, 'the account is not asked before the serve is ready');
  const l = await runPccTools(base({ platform: 'linux', fetchImpl: stub().fetchImpl })); assert.deepEqual([l.status, l.code], ['not-run', 'PLATFORM']);
  const dead = await runPccTools(base({ fetchImpl: async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }); } })); assert.equal(dead.code, 'LOCAI_NOT_RUNNING');
});
