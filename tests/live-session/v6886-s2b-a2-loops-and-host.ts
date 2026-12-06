// v6.8.8.6 session 2B, Gate A2 items 5, 6 and 7 (page side). Each assertion names the OLD fault and the fix:
//  5  only something owed is an open loop ("Ty is in a long-term commitment." was shown as his to do);
//  6  the app LocAI's own page runs in is never offered for quitting ("Quit Google Chrome to free some memory?" while in Chrome);
//  7  the "done with it?" offer rides on the loop's own row, not as a second item ("commitment.. Done with it?").
// Real board/client modules, scripted reads, fixed timestamps (nothing here reads today's date). $0, no Mac, no model.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { updateLoops, sinceLooked, loopWhy, suggest, stillOnYourList, SUGGESTION_RULES, LOOP_OUTCOME_WORD, LOOP_OLD_MS, type NoticedCommitment } from '../../src/utils/tai/standing/board';
import { pageHostApps, macReading, setStandingTransportForTests, type MacReading, type OpenLoop } from '../../src/utils/tai/standing/client';
import { sanitizeLoop } from '../../scripts/tai-standing/state.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const DAY = 86_400_000, GB = 1024 ** 3, NOW = Date.UTC(2026, 11, 5, 15, 0, 0);
const FACT = 'Ty is in a long-term commitment.';
const note = (id: string, text: string, owed: boolean | null | undefined, ago = 4 * DAY): NoticedCommitment => ({ id, text, createdAt: NOW - ago, ...(owed === undefined ? {} : { owed }) });
const loopsOf = (l: OpenLoop[]) => Object.fromEntries(l.map(x => [x.id, x]));

proves({ ...C, id: 'v6886.s2b.a2.only_an_owed_commitment_becomes_a_loop', sourceRef: 'standing/board.updateLoops' }, () => {
  const out = loopsOf(updateLoops([], NOW, { jobs: [], noticed: [note('m-owed', 'Ty will send the invoice by Friday.', true), note('m-fact', FACT, false), note('m-old', 'Ty keeps the synth on the left.', null), note('m-bare', 'Ty has a plan.', undefined)] }));
  assert.deepEqual(Object.keys(out), ['noticed:m-owed'], 'OLD: every memory filed under commitment became a loop, so the fact "Ty is in a long-term commitment." showed as his to do');
  assert.deepEqual([out['noticed:m-owed']!.owner, out['noticed:m-owed']!.from, out['noticed:m-owed']!.state], ['ty', 'noticed', 'open']);
});

proves({ ...C, id: 'v6886.s2b.a2.a_loop_already_made_from_a_fact_closes_not_owed_and_is_kept', sourceRef: 'standing/board.updateLoops' }, () => {
  const stored: OpenLoop[] = ['m-fact', 'm-old'].map(id => ({ id: `noticed:${id}`, what: FACT, owner: 'ty', due: null, from: 'noticed', ref: id, state: 'open', createdAt: NOW - 4 * DAY }));
  const out = loopsOf(updateLoops(stored, NOW, { jobs: [], noticed: [note('m-fact', FACT, false), note('m-old', FACT, null)] }));
  for (const id of ['noticed:m-fact', 'noticed:m-old']) {
    assert.ok(out[id], `${id} is kept, never silently deleted`);
    assert.deepEqual([out[id]!.state, out[id]!.outcome, out[id]!.closedBy, out[id]!.closedAt], ['closed', 'not-owed', 'tia', NOW], 'closed as not something to do, by TIA (OLD: stayed open on Today until Ty closed it)');
  }
  // Again next beat: nothing changes, and it does not reopen even if the memory is later judged owed.
  const again = loopsOf(updateLoops(Object.values(out), NOW + 1000, { jobs: [], noticed: [note('m-fact', FACT, true), note('m-old', FACT, false)] }));
  assert.deepEqual([again['noticed:m-fact']!.state, again['noticed:m-fact']!.closedAt], ['closed', NOW], 'a closed loop is not reopened');
  // Ty's own closed loop is left exactly as it was.
  const tys: OpenLoop = { id: 'noticed:m-t', what: 'Call Sam', owner: 'ty', due: null, from: 'noticed', ref: 'm-t', state: 'closed', outcome: 'done', closedAt: NOW - DAY, closedBy: 'ty', createdAt: NOW - 5 * DAY };
  const kept = loopsOf(updateLoops([tys], NOW, { jobs: [], noticed: [note('m-t', 'Call Sam', false)] }));
  assert.deepEqual(kept['noticed:m-t'], tys, 'Ty\'s close (done, by Ty) is not rewritten to not-owed');
  // An owed one that is still open stays open.
  const open = loopsOf(updateLoops([{ ...stored[0]!, id: 'noticed:m-owed', ref: 'm-owed' }], NOW, { jobs: [], noticed: [note('m-owed', 'x', true)] }));
  assert.equal(open['noticed:m-owed']!.state, 'open');
});

proves({ ...C, id: 'v6886.s2b.a2.not_owed_is_not_news_and_has_its_own_words', sourceRef: 'standing/board.sinceLooked / loopWhy / LOOP_OUTCOME_WORD' }, () => {
  const l = loopsOf(updateLoops([{ id: 'noticed:m-fact', what: FACT, owner: 'ty', due: null, from: 'noticed', ref: 'm-fact', state: 'open', createdAt: NOW - 4 * DAY }], NOW, { jobs: [], noticed: [note('m-fact', FACT, false)] }))['noticed:m-fact']!;
  assert.equal(LOOP_OUTCOME_WORD['not-owed'], 'Not something to do');
  assert.deepEqual(sinceLooked([l], [], NOW - 10 * DAY), [], 'no "New:" and no "Closed:" line for a loop that was never his to do (it was created and closed after "since")');
  const owedClosed: OpenLoop = { ...l, id: 'noticed:o', outcome: 'done', closedBy: 'ty' };
  assert.deepEqual(sinceLooked([owedClosed], [], NOW - 10 * DAY).map(i => i.kind).sort(), ['closed', 'new'], 'a real loop still shows (unchanged)');
  assert.match(loopWhy(l), /took this for something you said you would do/); assert.match(loopWhy(l), /fact about you, kept as a memory, not something to do/);
  assert.doesNotMatch(loopWhy(l), /It stays until you close it/, 'OLD why text said it stays until Ty closes it');
});

proves({ ...C, id: 'v6886.s2b.a2.the_standing_state_keeps_not_owed', sourceRef: 'scripts/tai-standing/state.sanitizeLoop' }, () => {
  const l = sanitizeLoop({ id: 'noticed:m', what: FACT, from: 'noticed', state: 'closed', outcome: 'not-owed', closedAt: NOW, closedBy: 'tia', createdAt: 1 });
  assert.equal(l.outcome, 'not-owed', 'OLD: an outcome the list did not know read back as unknown');
});

const mac = (apps: Array<{ name: string; bytes: number; host?: boolean; protected?: boolean }>): MacReading => ({ at: NOW, ms: 5, seeApps: true, memoryPressure: 'warning', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: 32 * GB, availableMemBytes: 2 * GB, swapUsedBytes: 0, swapTotalBytes: 0, freeDiskBytes: 100 * GB,
  power: { source: 'ac', batteryPercent: null, charging: null }, appsCounted: apps.length, topByMemory: apps.map(a => ({ processes: 3, ours: false, protected: false, ...a })), topByCpu: [] });

proves({ ...C, id: 'v6886.s2b.a2.suggest_never_offers_to_quit_the_page_host', sourceRef: 'standing/board.suggest (host mark from macSense)' }, () => {
  const onlyChrome = mac([{ name: 'Google Chrome', bytes: 6 * GB, host: true, protected: true }]);
  assert.deepEqual(suggest({ now: NOW, mac: onlyChrome, jobs: [], loops: [], dismissals: {} }), [], 'OLD: "Quit Google Chrome to free some memory?" while LocAI ran in Chrome');
  // Defence in depth: host alone (without the protected flag) is enough.
  assert.deepEqual(suggest({ now: NOW, mac: mac([{ name: 'Google Chrome', bytes: 6 * GB, host: true }]), jobs: [], loops: [], dismissals: {} }), [], 'the host mark alone keeps it off the list');
  const both = suggest({ now: NOW, mac: mac([{ name: 'Google Chrome', bytes: 6 * GB, host: true, protected: true }, { name: 'Photoshopper', bytes: 4 * GB }]), jobs: [], loops: [], dismissals: {} });
  assert.deepEqual(both.map(s => s.id), ['quit-app:Photoshopper'], 'another big app is still offered');
  assert.deepEqual(suggest({ now: NOW, mac: mac([{ name: 'Google Chrome', bytes: 6 * GB }]), jobs: [], loops: [], dismissals: {} }).map(s => s.id), ['quit-app:Google Chrome'], 'with no host named, it is as before (the page was not in Chrome)');
});

proves({ ...C, id: 'v6886.s2b.a2.pageHostApps_names_the_browser_the_page_runs_in', sourceRef: 'standing/client.pageHostApps' }, () => {
  const brands = (...b: string[]) => ({ userAgent: '', userAgentData: { brands: [{ brand: 'Not.A/Brand' }, ...b.map(brand => ({ brand }))] } });
  assert.deepEqual(pageHostApps(brands('Chromium', 'Google Chrome')), ['Google Chrome'], 'Chrome');
  assert.deepEqual(pageHostApps(brands('Chromium', 'Microsoft Edge')), ['Microsoft Edge'], 'Edge (not Chrome)');
  assert.deepEqual(pageHostApps(brands('Chromium', 'Brave')), ['Brave Browser'], 'Brave is named Brave Browser in the process list');
  const arc = pageHostApps(brands('Chromium'));
  for (const n of ['Google Chrome', 'Arc', 'Brave Browser', 'Microsoft Edge', 'Chromium']) assert.ok(arc.includes(n), `a Chromium browser that does not name itself (Arc-like) protects the whole family: ${n}`);
  assert.deepEqual(pageHostApps({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:134.0) Gecko/20100101 Firefox/134.0' }), ['Firefox']);
  assert.deepEqual(pageHostApps({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15' }), ['Safari', 'Safari Technology Preview']);
  assert.ok(pageHostApps({ userAgent: 'Mozilla/5.0 (Macintosh) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36' }).includes('Google Chrome'), 'a Chrome user agent with no brand list is the Chromium family');
  assert.deepEqual(pageHostApps({ userAgent: 'SomethingElse/1.0' }), [], 'unknown: none'); assert.deepEqual(pageHostApps({}), []); assert.deepEqual(pageHostApps(undefined), []);
});

await provesAsync({ ...C, id: 'v6886.s2b.a2.macReading_sends_the_host_to_the_launcher', sourceRef: 'standing/client.macReading → GET /tai/standing/mac?host=' }, async () => {
  const urls: string[] = [];
  setStandingTransportForTests((async (url: string) => { urls.push(String(url)); return { ok: true, status: 200, json: async () => ({}) } as Response; }) as typeof fetch);
  try {
    await macReading(undefined, ['Google Chrome']); await macReading(undefined, ['Arc', 'Brave Browser']); await macReading(undefined, []);
    assert.deepEqual(urls, ['/launcher/tai/standing/mac?host=Google%20Chrome', '/launcher/tai/standing/mac?host=Arc&host=Brave%20Browser', '/launcher/tai/standing/mac'], 'OLD: the request never named the page\'s browser');
  } finally { setStandingTransportForTests(null); }
});

proves({ ...C, id: 'v6886.s2b.a2.old_loop_is_not_a_suggestion_and_its_row_asks', sourceRef: 'standing/board.suggest / stillOnYourList / SUGGESTION_RULES' }, () => {
  const old: OpenLoop = { id: 'noticed:m', what: 'Call the bank.', owner: 'ty', due: null, from: 'noticed', ref: 'm', state: 'open', createdAt: NOW - 5 * DAY };
  assert.deepEqual(suggest({ now: NOW, mac: null, jobs: [], loops: [old], dismissals: {} }), [], 'OLD: a "Still on your list: Call the bank.. Done with it?" suggestion duplicated the loop');
  assert.ok(!SUGGESTION_RULES.some(r => r.kind === 'loop-done'), 'the rules table no longer lists the loop-done offer');
  assert.equal(stillOnYourList(old, NOW), true);
  assert.equal(stillOnYourList({ ...old, createdAt: NOW - LOOP_OLD_MS + 1 }, NOW), false, 'under three days: no ask');
  assert.equal(stillOnYourList({ ...old, owner: 'tai' }, NOW), false, 'a loop TIA is doing is not asked about');
  assert.equal(stillOnYourList({ ...old, state: 'closed' }, NOW), false, 'a closed loop is not asked about');
});

finishEvidenceSuite('v6.8.8.6 session 2B Gate A2 — owed loops, the page host, one item once (page side)');
