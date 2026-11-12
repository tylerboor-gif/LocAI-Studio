// v6.8.7.1 Gate 5 (D1/D2) — the Interact tier. Production commitRules.ts, browserInteract.ts and browserIntent.ts → the
// one dispatcher (browser.act, effect interact) → the launcher's consent ledger (browser-interact: one approval per task
// and origin, ends with the task) → the LocAI Browser twin running the app's own act.js. Commit is refused with "That
// step needs you."; takeover pauses; Stop during the telegraph delay cancels. Fixture pages on loopback only; $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { classifyStep, COMMIT_REFUSAL, COMMIT_WORDS, type ObservedControl } from '../../src/utils/tai/browser/commitRules';
import { withBrowserInteract, siteSearchRequest, resetBrowserInteractForTests, setTelegraphMs, TAKEOVER_LINE } from '../../src/utils/tai/browser/browserInteract';
import { withBrowser } from '../../src/utils/tai/browser/browserIntent';
import { pauseBrowserTaskForOwner } from '../../src/utils/tai/browser/browserTask';
import { setNativeTransportForTests, nativeConsentArm, nativeConsentGrant, nativeInvoke } from '../../src/utils/tai/nativeClient';
import { EFFECT_POLICY, deriveApproval } from '../../src/utils/tai/capabilities/policy';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { ttsLauncher } from '../support/v6861-tts-launcher';
import { startFixtureServer } from '../../scripts/tai-native/browser-fixtures.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never };
type Obs = { observationId: string; origin: string; elements: ObservedControl[] };
const byName = (o: Obs, re: RegExp) => o.elements.find(e => re.test(e.name))!;

proves({ ...C, id: 'v6871.g5.interact_effect_asks_and_is_never_remembered', evidence: 'production-behavior', sourceRef: 'policy.EFFECT_POLICY.interact / deriveApproval' }, () => {
  assert.deepEqual(EFFECT_POLICY.interact, { base: 'ask', note: EFFECT_POLICY.interact.note, rememberable: false });
  assert.equal(deriveApproval({ effect: 'interact' }).policy, 'ask');
  assert.equal(siteSearchRequest('TAI, search this site for lumen bridge'), 'lumen bridge');
  assert.equal(siteSearchRequest('search the web for x'), null, 'web search is Gate 3, not the Interact tier');
});

// v6.8.7.1.3 (Ty, Checkpoint B): "search within the page for a specific reference to a bridge" was not recognised, so no
// Hands controls appeared. The wordings Ty and the RESUME steps use; the lead-in words are not typed into the site.
proves({ ...C, id: 'v68713.site_search_wordings', evidence: 'production-behavior', sourceRef: 'browserInteract.siteSearchRequest' }, () => {
  for (const [said, q] of [
    ['search within the page for a specific reference to a bridge', 'bridge'],
    ['Search within this page for a specific reference to a bridge.', 'bridge'],
    ['TAI, could you search in this site for bridges?', 'bridges'],
    ['search on this website for any mention of the Golden Gate', 'the Golden Gate'],
    ['search for bridges on this site', 'bridges'],
    ['look for references to bridges within this page', 'bridges'],
    ['please search this site for lumen bridge', 'lumen bridge'],
    ['search the page for “arch bridge”', 'arch bridge'],
  ] as const) assert.equal(siteSearchRequest(said), q, said);
  for (const said of ['search the web for bridges', 'look up bridges', 'search for bridges', 'what is on this page', 'search this site']) assert.equal(siteSearchRequest(said), null, said);
});

await provesAsync({ ...C, id: 'v6871.g5.commit_rules_on_observed_controls', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'twin observe.js → commitRules.classifyStep (login, form-get, form-post, parking fixtures)' }, async () => {
  const fixtures = await startFixtureServer();
  const L = await ttsLauncher('all-downloaded', { LOCAI_BROWSER_FIXTURES: '1' });
  setNativeTransportForTests(L.fetcher);
  const look = async (name: string) => { await nativeInvoke('browser', 'browser', 'open', { url: fixtures.url(name), taskId: `rules-${name}` }); return (await nativeInvoke<Obs>('browser', 'browser', 'observe')).result; };
  try {
    await nativeConsentArm('browser-read', { standing: true });
    const login = await look('login');
    for (const [re, kind, rule] of [[/^Password/, 'type', 'excluded-field'], [/^Code/, 'type', 'excluded-field'], [/^Card number/, 'type', 'excluded-field'], [/Upload/, 'press', 'upload'], [/^Sign in$/, 'press', 'submit-post-form'], [/^Create account$/, 'press', 'name-word:create account']] as const) {
      const d = classifyStep(byName(login, re), kind);
      assert.equal(d.tier, 'commit', `${re}`); assert.ok(d.rules.includes(rule), `${re}: ${d.rules}`);
    }
    assert.equal(classifyStep(byName(login, /^Email/), 'type').tier, 'interact', 'typing an email address commits nothing by itself');
    const get = await look('form-get');
    assert.equal(classifyStep(byName(get, /^Search this site/), 'type').tier, 'interact');
    assert.deepEqual(classifyStep(byName(get, /^Search$/), 'press'), { tier: 'interact', rules: ['get-form-text-inputs'] }, 'a GET search form with text inputs only: Interact');
    assert.ok(classifyStep(byName(await look('form-post'), /^Continue$/), 'press').rules.includes('submit-post-form'), 'any POST submit is Commit, whatever its name');
    const park = await look('parking');
    assert.equal(classifyStep(byName(park, /^Car park/), 'select').tier, 'interact'); assert.equal(classifyStep(byName(park, /^Number plate/), 'type').tier, 'interact');
    const pay = classifyStep(byName(park, /^Pay and reserve$/), 'press');
    assert.equal(pay.tier, 'commit'); assert.ok(pay.rules.includes('name-word:pay') && pay.rules.includes('submit-post-form'));
    assert.equal(classifyStep(byName(park, /^Car park/), 'scroll').tier, 'read');
    for (const w of COMMIT_WORDS) assert.equal(classifyStep({ ref: 'e1', role: 'button', name: `Please ${w} now`, tag: 'button', enabled: true, excluded: false }, 'press').tier, 'commit', w);
    assert.equal(classifyStep({ ref: 'e1', role: 'button', name: 'Postcode lookup', tag: 'button', enabled: true, excluded: false }, 'press').tier, 'interact', 'whole words only: "Postcode" is not "post"');
  } finally { setNativeTransportForTests(null); await L.close(); await fixtures.close(); }
});

await provesAsync({ ...C, id: 'v6871.g5.consent_one_task_one_origin_ends_with_task', evidence: ['production-callsite', 'production-behavior'], sourceRef: '/tai/native/invoke act → consent.authorize(browser-interact) binding {taskId, origin}; open of a new task / end-task → consent.endTask' }, async () => {
  const fixtures = await startFixtureServer();
  const L = await ttsLauncher('all-downloaded', { LOCAI_BROWSER_FIXTURES: '1' });
  setNativeTransportForTests(L.fetcher);
  try {
    await nativeConsentArm('browser-read', { standing: true });
    const origin = new URL(fixtures.base).origin;
    await nativeInvoke('browser', 'browser', 'open', { url: fixtures.url('form-get'), taskId: 'task-a' });
    // Each step acts on a fresh look (typing changes the page, which makes the previous look stale).
    const act = async (consentRef?: string, extra: Record<string, unknown> = {}) => { const o = (await nativeInvoke<Obs>('browser', 'browser', 'observe')).result; return nativeInvoke('browser', 'browser', 'act', { observationId: o.observationId, ref: byName(o, /^Search this site/).ref, kind: 'type', value: 'lumen', telegraphMs: 0, expectedOrigin: origin, taskId: 'task-a', ...extra }, consentRef ? { consentRef } : {}); };
    await assert.rejects(act(), (e: { code?: string }) => e.code === 'consent', 'no approval: nothing is typed');
    const other = await nativeConsentGrant('browser-interact', { bind: { taskId: 'task-a', origin: 'https://elsewhere.example' } });
    await assert.rejects(act(other.consentRef), (e: { code?: string }) => e.code === 'consent', 'an approval for another site does not cover this one');
    const g = await nativeConsentGrant('browser-interact', { bind: { taskId: 'task-a', origin } });
    assert.equal((await act(g.consentRef)).result.done, true);
    assert.equal((await act(g.consentRef, { value: 'bridge' })).result.done, true, 'one approval covers the task\'s later steps');
    await assert.rejects(act(g.consentRef, { expectedOrigin: 'https://elsewhere.example' }), (e: { code?: string }) => e.code === 'consent');
    await nativeInvoke('browser', 'browser', 'open', { url: fixtures.url('form-get'), taskId: 'task-b' });
    const o2 = (await nativeInvoke<Obs>('browser', 'browser', 'observe')).result;
    await assert.rejects(nativeInvoke('browser', 'browser', 'act', { observationId: o2.observationId, ref: byName(o2, /^Search this site/).ref, kind: 'type', value: 'x', telegraphMs: 0, expectedOrigin: origin, taskId: 'task-a' }, { consentRef: g.consentRef }), (e: { code?: string }) => e.code === 'consent', 'a new task ended the old task\'s approval');
    await assert.rejects(nativeConsentGrant('browser-interact', { bind: { taskId: 'task-b', origin: 'http://example.com' } }), 'only https sites (or loopback fixtures) can be approved');
    // excluded fields are never typed into, even with an approval (act.js refuses on its own)
    await nativeInvoke('browser', 'browser', 'open', { url: fixtures.url('login'), taskId: 'task-c' });
    const lo = (await nativeInvoke<Obs>('browser', 'browser', 'observe')).result;
    const gc = await nativeConsentGrant('browser-interact', { bind: { taskId: 'task-c', origin } });
    await assert.rejects(nativeInvoke('browser', 'browser', 'act', { observationId: lo.observationId, ref: byName(lo, /^Password/).ref, kind: 'type', value: 'x', telegraphMs: 0, expectedOrigin: origin, taskId: 'task-c' }, { consentRef: gc.consentRef }), (e: { code?: string }) => e.code === 'excluded-field');
  } finally { setNativeTransportForTests(null); await L.close(); await fixtures.close(); }
});

await provesAsync({ ...C, id: 'v6871.g5.search_that_site_one_approval_takeover_stop_and_commit', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'withBrowserInteract(withBrowser) → read-back → "go ahead" → nativeConsentGrant → dispatchCapability(browser.act) ×2 → twin act.js; owner input → takeover; Stop in the telegraph delay; Commit refused' }, async () => {
  const fixtures = await startFixtureServer();
  const L = await ttsLauncher('all-downloaded', { LOCAI_BROWSER_FIXTURES: '1' });
  setNativeTransportForTests(L.fetcher); resetBrowserInteractForTests(); setTelegraphMs(0);
  let asked = 0;
  const brain = { source: 'qwen-local', respond: async () => { asked++; return 'model'; } } as unknown as TaiResponder;
  const tai = withBrowserInteract(withBrowser(brain));
  const routes: TaiTurnRoute[] = [];
  const turn = (text: string) => tai.respond(text, { turnIndex: 1, sessionId: 's5', onRoute: (r: TaiTurnRoute) => routes.push(r) } as TaiResponderContext);
  const searched = () => fixtures.hits.filter(h => h === '/search');
  try {
    await nativeConsentArm('browser-read', { standing: true });
    assert.match(await turn(`open ${fixtures.url('form-get')}`), /^Here's Fixture site search\./);
    const q = await turn('search this site for lumen bridge');
    assert.match(q, /^On 127\.0\.0\.1:\d+ I’d type “lumen bridge” into Search this site, then press “Search”\. May I, for this task\? Say “go ahead” or “no”\.$/, 'the exact steps are read back before anything happens');
    assert.equal(searched().length, 0, 'nothing typed or pressed before the approval');
    const done = await turn('go ahead');
    assert.match(done, /^Done\. I searched 127\.0\.0\.1:\d+ for “lumen bridge”; the page now shows “Fixture site search results”\.$/);
    assert.equal(searched().length, 1, 'the search really ran');
    assert.match(routes.at(-1)?.reason ?? '', /outcome frame frame-[0-9a-f]{16} captured by LocAI/);
    // Same task and site: no second question.
    await turn('open ' + fixtures.url('form-get'));   // a new task (new open)…
    assert.match(await turn('search this site for ferry'), /^On .* May I, for this task\?/, '…asks again: approvals are never remembered across tasks');
    assert.match(await turn('no'), /^Okay\. I stopped and did nothing more\.$/);
    assert.equal(searched().length, 1);
    // Takeover: a real input in LocAI Browser's window between the look and the step pauses the task.
    assert.match(await turn('search this site for ferry'), /May I/);
    setTelegraphMs(300);
    const go = turn('go ahead');
    await new Promise(r => setTimeout(r, 100));
    await L.services.tai!.native.supervisor.invoke('browser', 'browser', 'fixture-owner-input', {}, {});
    assert.equal(await go, TAKEOVER_LINE);
    assert.equal(searched().length, 1, 'nothing was done after Ty took over');
    setTelegraphMs(0);
    assert.match(await turn('go ahead'), /^Done\. I searched .* for “ferry”/, '"go ahead" resumes the paused task');
    assert.equal(searched().length, 2);
    // Stop during the telegraph delay cancels the step.
    await turn('open ' + fixtures.url('form-get'));
    assert.match(await turn('search this site for tolls'), /May I/);
    setTelegraphMs(1500);
    const run = turn('go ahead');
    await new Promise(r => setTimeout(r, 300));
    assert.equal(pauseBrowserTaskForOwner('stopped'), true);
    assert.match(await run, /^Stopped\. Nothing more was done\./);
    assert.equal(searched().length, 2, 'Stop in the delay: nothing typed or pressed after it');
    setTelegraphMs(0);
    // Commit: a page whose only button posts (the re-homed parking flow) is refused with D1's sentence.
    await turn('open ' + fixtures.url('form-post'));
    assert.equal(await turn('search this site for help'), 'I don’t see a search box on this page.');
    await turn('open ' + fixtures.url('parking'));
    assert.equal(await turn('search this site for river'), 'I don’t see a search box on this page.');
    assert.equal(asked, 0, 'no model ran any of these steps');
  } finally { setNativeTransportForTests(null); resetBrowserInteractForTests(); await L.close(); await fixtures.close(); }
});

await provesAsync({ ...C, id: 'v6871.g5.parking_fixture_driven_to_but_not_through_commit', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'twin parking fixture: dispatch browser.act select/type (interact, approved) → classifyStep(Pay and reserve) = commit → host refuses; no /parking/pay request' }, async () => {
  const fixtures = await startFixtureServer();
  const L = await ttsLauncher('all-downloaded', { LOCAI_BROWSER_FIXTURES: '1' });
  setNativeTransportForTests(L.fetcher);
  try {
    await nativeConsentArm('browser-read', { standing: true });
    const origin = new URL(fixtures.base).origin;
    await nativeInvoke('browser', 'browser', 'open', { url: fixtures.url('parking'), taskId: 'park-1' });
    const g = await nativeConsentGrant('browser-interact', { bind: { taskId: 'park-1', origin } });
    const step = async (re: RegExp, kind: 'select' | 'type' | 'press', value?: string) => {
      const o = (await nativeInvoke<Obs>('browser', 'browser', 'observe')).result;
      const el = byName(o, re), d = classifyStep(el, kind);
      if (d.tier === 'commit') return COMMIT_REFUSAL;
      await nativeInvoke('browser', 'browser', 'act', { observationId: o.observationId, ref: el.ref, kind, ...(value ? { value } : {}), telegraphMs: 0, expectedOrigin: origin, taskId: 'park-1' }, { consentRef: g.consentRef });
      return 'ok';
    };
    assert.equal(await step(/^Car park/, 'select', 'river'), 'ok');
    assert.equal(await step(/^Hours/, 'select', '2'), 'ok');
    assert.equal(await step(/^Number plate/, 'type', 'AB12 CDE'), 'ok');
    const values = (await nativeInvoke<Obs>('browser', 'browser', 'observe')).result.elements.filter(e => (e as { value?: string }).value).map(e => (e as { value?: string }).value);
    assert.deepEqual(values, ['river', '2', 'AB12 CDE'], 'filled up to the Commit step');
    assert.equal(await step(/^Pay and reserve$/, 'press'), COMMIT_REFUSAL);
    assert.ok(!fixtures.hits.includes('/parking/pay'), 'nothing was paid or sent');
  } finally { setNativeTransportForTests(null); await L.close(); await fixtures.close(); }
});

finishEvidenceSuite('v6.8.7.1 Gate 5 Interact tier (LocAI Browser twin; fixture pages on loopback)');
