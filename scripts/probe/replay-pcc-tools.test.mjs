// v6.8.8.8 session 1, Gate D4 (rewritten in session 2, P4: a fourth list; in session 4, X4: a fifth, mac-history): the replay-pcc-tools step (probes/replay-pcc-tools.mjs,
// replay-readers-lib.mjs runPccTools): twelve of the replay's made-up sentences with the one list of tools, one private-cloud call each,
// the short list also asked six made-up Mac sentences. A stubbed launcher, the real app bundle, a fixed
// clock; $0, no Mac, no model, no network. v6.9.1 s1 (rule 19): one list of tools now, asked as short-mac and mac-history. Proves: 32 requests (22 + 10), the tools as sent and the live rule in the system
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
/** The mac-history requests carry the made-up history's tool results (mh2 is the same sentence as mac3, so the text alone cannot tell them apart).
 *  v6.9.1 s1 (rule 19): every request carries the one list, so the list is told by what was asked, not by the tools. */
const asksHistory = (b) => b.messages.some((m) => m.role === 'tool') && MAC_HISTORY_SENTENCES.some((t) => t.text === b.messages.at(-1).content);
const LIST = ['web', 'calendar', 'reminders_timers', 'mac_hands', 'memory', 'errand', 'wait'];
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
const NASK = 12 + MAC_SENTENCES.length, NALL = NASK + 10;
const sentenceId = (b) => [...script, ...MAC_SENTENCES, ...MAC_HISTORY_SENTENCES].find((t) => t.text === b.messages.at(-1).content)?.id;
const calls = (name, args = {}) => [{ type: 'tool', name, arguments: JSON.stringify(args) }, { type: 'done' }];

test('the list: replay-pcc-tools is in replay-1 right after replay-pcc, needs --with-calls and runs on a Mac; the step module runs runPccTools', () => {
  const stage = list.stages['replay-1'], e = list.probes['replay-pcc-tools'];
  assert.equal(stage.indexOf('replay-pcc-tools'), stage.indexOf('replay-pcc') + 1);
  assert.equal(e.withCalls, true, 'only with --with-calls'); assert.equal(e.platform, 'darwin'); assert.equal(e.module, 'scripts/probe/probes/replay-pcc-tools.mjs');
  assert.equal(step.run, runPccTools);
  assert.deepEqual([...PCC_TOOLS_SET], ['a1', 'b1', 'b2', 'b3', 'c1', 'e1', 'f1', 'g1', 'h1', 'h2', 'i1', 'i2']); assert.ok(PCC_TOOLS_SET.every((id) => script.some((t) => t.id === id)));
});

test('pccToolLists: three lists of the one list of tools (short-mac, mac-history, desk-doc), each with the live rule', () => {
  const all = pccToolLists(app), [shortMac, macHistory, deskDoc] = all;   // v6.9.1 s1 (rule 19): full, five and noLook left tools out; there is one list now
  assert.equal(all.length, 3); assert.deepEqual(all.map((l) => l.key), ['short-mac', 'mac-history', 'desk-doc']); assert.deepEqual(all.map((l) => !!l.checkupOnly), [false, false, true], 'only desk-doc is the check-up\'s own');
  assert.deepEqual([shortMac.prefix, macHistory.prefix, deskDoc.prefix], ['pccShortMac', 'pccMacHistory', 'pccDeskDoc']);
  assert.deepEqual(all.map((l) => !!l.withMac), [true, false, false], 'only the short list is asked the Mac sentences');
  assert.deepEqual(all.map((l) => !!l.macHistory), [false, true, false], 'only mac-history is asked with a history');
  const n = (l) => l.tools.map((t) => t.function.name);
  assert.deepEqual(n(macHistory), n(shortMac), 'the same list');
  assert.deepEqual(n(shortMac), LIST, "the app's own list"); assert.deepEqual(n(shortMac), app.spineTools().map((t) => t.function.name));
  const actions = (l, tool) => l.tools.find((t) => t.function.name === tool)?.function.parameters.properties.action.enum ?? [];
  assert.ok(actions(shortMac, 'web').includes('calculate') && actions(shortMac, 'web').includes('search') && actions(shortMac, 'mac_hands').includes('open_app') && actions(shortMac, 'mac_hands').includes('media') && actions(shortMac, 'reminders_timers').includes('set_timer'));
  assert.ok(n(deskDoc).includes('files') && actions(deskDoc, 'mac_hands').includes('desktop_context') && !actions(shortMac, 'mac_hands').includes('desktop_context'), 'desk-doc has the document and the desktop');
  for (const l of all) assert.equal(l.rule, app.SPINE_RULE);
  assert.match(shortMac.tools[0].function.description, /never do arithmetic yourself/, 'the sum rule is said in the web tool');
});

test('unwantedLookUps counts a look-up read on a sentence that is not a look-up case, and not one that failed', () => {
  const rows = [{ id: 'a1', ok: true, act: 'look_up' }, { id: 'b1', ok: true, act: 'answer' }, { id: 'e1', ok: true, act: 'look_up' }, { id: 'b2', ok: false }, { id: 'h2', ok: true, act: 'look_up' }];
  assert.equal(unwantedLookUps(rows, script), 1, 'only a1: e1 and h2 are look-up cases');
  assert.equal(unwantedLookUps([], script), 0);
});

test('32 requests, each the list as sent with the live rule, and the per-list numbers', async () => {
  const s = stub({ chat: (b) => { const id = sentenceId(b);
    // a look-up on e1 and h2 (wanted) and on a1 and b1 (not wanted); a sum is calculated
    if (!asksHistory(b) && ['e1', 'h2', 'a1', 'b1'].includes(id)) return calls('web', { action: 'search', query: b.messages.at(-1).content });
    if (id === 'i2') return calls('web', { action: 'calculate', expression: '17*23+9' });
    return [{ type: 'text', text: 'Sure.' }, { type: 'done' }]; } });
  const r = await runPccTools(base({ fetchImpl: s.fetchImpl }));
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'MEASURED');
  assert.equal(s.log.chat.length, NALL); assert.deepEqual(s.log.plan, [{ purpose: 'probe', planned: NALL, route: 'pcc' }], 'one plan question for all the requests');
  const history = s.log.chat.filter(asksHistory);
  assert.equal(s.log.chat.length - history.length, NASK, 'the short list: the twelve and the Mac sentences'); assert.equal(history.length, 10, 'mac-history: the ten sentences with a history');
  for (const b of s.log.chat) {
    assert.deepEqual(names(b), LIST);
    assert.equal(b.purpose, 'probe'); assert.equal(b.messages[0].role, 'system');
    assert.ok(b.messages[0].content.includes(app.SPINE_RULE), 'the live rule is in the system paragraph');
    assert.ok(b.messages[0].content.includes('2026-03-04'), "the fixed clock's date");
  }
  const m = r.metrics;
  assert.equal(m.asked, NALL); assert.equal(m.pccShortMacCases, NASK); assert.equal(m.pccShortMacCalls, NASK); assert.equal(m.pccMacHistoryCases, 10);
  assert.equal(m.pccShortMacUnwantedLookUps, 2, 'a1 and b1 looked up where none was wanted');
  assert.equal(m.pccShortMacLookUps, 2, 'e1 and h2 looked up on look-up cases (mac9 answered in words)');
  for (const p of ['pccShortMac', 'pccMacHistory']) { for (const k of ['Right', 'MissMask', 'Calls', 'Failed', 'MedianMs']) assert.equal(typeof m[`${p}${k}`], 'number', `${p}${k}`); assert.equal(m[`${p}Failed`], 0); }
  assert.ok(m.pccShortMacRight < NASK && m.pccShortMacRight > 0);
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
  assert.equal(r.status, 'not-run'); assert.equal(r.code, 'PCC_RATE_LIMITED'); assert.equal(s.log.chat.length, 3, 'asked three times, not 32'); assert.equal(r.metrics.asked, 3);
  assert.ok(!('pccShortMacRight' in r.metrics), 'the list that stopped has no numbers');
});

test('not ready, not running and not a Mac are not run with no call; a Mac-less twin may run', async () => {
  const s = stub({ status: { state: 'unavailable' } }); const r = await runPccTools(base({ fetchImpl: s.fetchImpl }));
  assert.equal(r.status, 'not-run'); assert.equal(s.log.chat.length, 0); assert.equal(s.log.plan.length, 0, 'the account is not asked before the serve is ready');
  const l = await runPccTools(base({ platform: 'linux', fetchImpl: stub().fetchImpl })); assert.deepEqual([l.status, l.code], ['not-run', 'PLATFORM']);
  const dead = await runPccTools(base({ fetchImpl: async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }); } })); assert.equal(dead.code, 'LOCAI_NOT_RUNNING');
});
