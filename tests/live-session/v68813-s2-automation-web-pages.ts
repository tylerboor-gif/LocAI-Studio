// v6.8.8.13 session 2 Gate 0.2: an automation with "May use things that leave this Mac" off never opens a web page or a search,
// and Zero-egress refuses the same with it on; a page this Mac serves is not "leaving", as Zero-egress (session 1) holds it.
// Real trigger store, runner, dispatcher and capability executors; the Mac apps are one recording stand-in that lists the
// operations of native-operations.mjs, and every request to it is kept, so "nothing sent" is counted, not assumed.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTriggers } from '../../scripts/tai-store/triggers.mjs';
import { NATIVE_OPERATIONS } from '../../scripts/tai-native/native-operations.mjs';
import { dispatchCapability, resetDispatcherForTests, setDispatchInputsForTests } from '../../src/utils/tai/capabilities/dispatch';
import { leavesMac } from '../../src/utils/tai/capabilities/policy';
import { declaredCapability } from '../../src/utils/tai/capabilities/declared';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { loadShortcutPrefs } from '../../src/utils/tai/shortcutPrefs';
import { loadCloudPrefs, saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setTriggersTransportForTests, saveTrigger, enableTrigger, deleteTrigger, nextTriggerRun, postTriggerOutcome } from '../../src/utils/tai/triggers/client';
import { executeTriggerRun } from '../../src/utils/tai/triggers/runner';
import '../../src/utils/tai/mac/commands';
import '../../src/utils/tai/browser/browserIntent';
import '../../src/utils/tai/browser/webLookup';
import '../../src/utils/tai/browser/browserInteract';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v68813.s2.automation_web_pages', evidence: 'production-behavior' as const };
const KEPT = /set to keep everything on this Mac \(its switch “May use things that leave this Mac” is off\)/;
const ZERO = /Zero-egress is on, so nothing leaves this Mac/;

const store = createTriggers({ dir: mkdtempSync(join(tmpdir(), 'locai-webpages-test-')), autoTick: false });
const validations: Array<{ egress: boolean }> = [];
setTriggersTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
  const u = new URL(String(input).replace('/launcher', 'http://launcher.invalid'));
  const body = init?.body ? JSON.parse(String(init.body)) : {};
  if (u.pathname.endsWith('/run/validate')) validations.push(body);
  let code = 0, out: unknown = null;
  await store.handleLocal(u, { method: init?.method ?? 'GET' } as never, (c: number, b: unknown) => { code = c; out = b; }, async () => ({ body }));
  return new Response(JSON.stringify(out), { status: code || 404 });
}) as typeof fetch);

const mod = (id: keyof typeof NATIVE_OPERATIONS) => ({ id, version: '1', operations: [...NATIVE_OPERATIONS[id]], readiness: 'ready', readinessReason: '', permission: 'not-required' });
const inputs = (): ResolverInputs => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [mod('apps'), mod('media')] }, browser: { state: 'ready', modules: [mod('browser')] } } } as never,
  consent: { capabilities: [{ id: 'browser-read', kind: 'standing', armed: true }] as never[] }, shortcuts: loadShortcutPrefs(), cloud: loadCloudPrefs(), reserved: {} as never, navigator: true });
resetDispatcherForTests(); setDispatchInputsForTests(inputs);

/** Every request that reached the Mac side (the launcher's native routes: invoke, web search, page reads). */
const sent: Array<{ path: string; op?: string; args?: Record<string, unknown> }> = [];
setNativeTransportForTests((async (url: string, init?: RequestInit) => {
  const body = init?.body ? JSON.parse(String(init.body)) : null;
  if (body) sent.push({ path: String(url), op: body.op, args: body.args });
  if (String(url).endsWith('invoke')) return new Response(JSON.stringify({ t: 'result', result: body.op === 'play' ? { played: false, notLookedUp: body.args.search === false, searched: body.args.search !== false } : { opened: true, browser: 'Safari', url: body.args.url, origin: 'https://news.example', title: 'News' }, receipt: {} }) + '\n');
  return Response.json({ ok: true, apps: {}, results: [], attempts: [], docs: [] });
}) as never);

let made = 0;
/** One automation, saved, turned on, fired, claimed and run as the app's runner does; `beforeRun` acts between claim and run. */
async function automation(capabilityId: string, args: Record<string, unknown>, allowEgress: boolean, beforeRun?: (triggerId: string) => Promise<unknown>) {
  const name = `Auto ${++made}`, fields = { name, kind: 'external' as const, action: { kind: 'capability' as const, capabilityId, args }, delivery: { mac: false, remote: false, nextConversation: false } };
  const id = (await saveTrigger({ ...fields, allowEgress })).triggers.find(t => t.name === name)!.id;
  await enableTrigger(id, true); store.fireExternal(name, 'test');
  const { run, trigger } = await nextTriggerRun(0, 'web-pages-runner');
  await beforeRun?.(id);
  sent.length = 0; validations.length = 0;
  const out = await executeTriggerRun(run!, trigger!, {});
  await postTriggerOutcome(out); await deleteTrigger(id);
  return { ...out, sent: [...sent] };
}

const PAGE = 'https://news.example/', SEARCH = 'https://www.google.com/search?q=glass+lanterns', LOCAL = 'http://localhost:5173/';
/** Every ability an automation can name that opens or loads a web page. */
const WEB: Array<[string, Record<string, unknown>]> = [
  ['mac.browser.open', { url: PAGE }], ['mac.browser.open', { url: SEARCH }],
  ['browser.open', { url: PAGE, taskId: 't1' }], ['web.search', { query: 'glass lanterns', taskId: 't2' }],
  ['web.fetch', { urls: [PAGE], taskId: 't3' }],
  ['browser.act', { observationId: 'o1', ref: 'e1', kind: 'press', telegraphMs: 0, expectedOrigin: 'https://news.example', taskId: 't4' }],
];

await provesAsync({ ...C, id: 'v68813.s2.gate02.an_automation_kept_on_this_mac_opens_no_web_page', sourceRef: 'capabilities/dispatch.ts staysReason, refusalFor; policy.ts leavesMac' }, async () => {
  saveCloudPrefs({ zeroEgress: false });
  for (const [id, args] of WEB) {
    const out = await automation(id, args, false);
    assert.equal(out.status, 'refused', `${id} ${JSON.stringify(args)}`);
    assert.match(out.summary, KEPT, id); assert.deepEqual(out.sent, [], `${id}: nothing reached the Mac apps`);
  }
});

await provesAsync({ ...C, id: 'v68813.s2.gate02.with_the_switch_on_this_rule_does_not_refuse', sourceRef: 'triggers/runner.ts executeTriggerRun origin allowCloud; validate → /run/validate egress' }, async () => {
  saveCloudPrefs({ zeroEgress: false });
  const page = await automation('mac.browser.open', { url: PAGE }, true);
  assert.equal(page.status, 'done', page.summary);
  assert.deepEqual(page.sent.map(s => [s.op, s.args?.url]), [['openURL', PAGE]]);
  assert.equal(validations[0]?.egress, true, 'before it runs, the launcher is asked as for something that leaves this Mac');
  for (const [id, args] of WEB.slice(1)) {
    const out = await automation(id, args, true);
    assert.doesNotMatch(out.summary, /keep everything on this Mac|Zero-egress/, `${id}: ${out.summary}`);
  }
});

await provesAsync({ ...C, id: 'v68813.s2.gate02.zero_egress_refuses_even_with_the_switch_on', sourceRef: 'dispatch.ts staysReason: Zero-egress first' }, async () => {
  saveCloudPrefs({ zeroEgress: true });
  for (const [id, args] of WEB) {
    const out = await automation(id, args, true);
    assert.equal(out.status, 'refused', id); assert.match(out.summary, ZERO, id); assert.deepEqual(out.sent, [], id);
  }
  saveCloudPrefs({ zeroEgress: false });
});

await provesAsync({ ...C, id: 'v68813.s2.gate02.a_page_this_mac_serves_still_opens', sourceRef: 'scripts/zero-egress.mjs sendsOut, one rule for launcher and page' }, async () => {
  for (const [zeroEgress, allowEgress] of [[false, false], [true, false], [true, true]]) {
    saveCloudPrefs({ zeroEgress });
    const out = await automation('mac.browser.open', { url: LOCAL }, allowEgress);
    assert.equal(out.status, 'done', `Zero-egress ${zeroEgress}, switch ${allowEgress}: ${out.summary}`);
    assert.deepEqual(out.sent.map(s => [s.op, s.args?.url]), [['openURL', LOCAL]]);
  }
  saveCloudPrefs({ zeroEgress: false });
  const open = declaredCapability('mac.browser.open')!;
  assert.equal(leavesMac(open, { url: 'http://127.0.0.1:4100/' }), false);
  assert.equal(leavesMac(open, { url: 'http://127.0.0.1.evil.example/' }), true, 'a look-alike host is out');
  assert.equal(leavesMac(open), true, 'an address not given counts as out');
});

await provesAsync({ ...C, id: 'v68813.s2.gate02.the_address_that_runs_is_the_one_judged', sourceRef: 'dispatch.ts last check before execution (card edit; Zero-egress turned on under the card)' }, async () => {
  const card = async (url: string, answer: () => { approved: boolean; args?: Record<string, unknown> }) => {
    let asked = 0; sent.length = 0;
    const r = await dispatchCapability({ id: 'mac.browser.open', args: { url }, requestedBy: 'owner-intent', callerAlwaysAsks: true, approve: async () => { asked++; return answer(); } });
    return { r, asked, sent: sent.length };
  };
  saveCloudPrefs({ zeroEgress: true });
  const edited = await card(LOCAL, () => ({ approved: true, args: { url: PAGE } }));
  assert.equal(edited.asked, 1, 'a local page reaches its card with Zero-egress on');
  assert.equal(edited.r.status, 'refused'); assert.match(edited.r.reason, ZERO); assert.equal(edited.sent, 0);
  saveCloudPrefs({ zeroEgress: false });
  const flipped = await card(PAGE, () => { saveCloudPrefs({ zeroEgress: true }); return { approved: true }; });
  assert.equal(flipped.asked, 1); assert.equal(flipped.r.status, 'refused'); assert.match(flipped.r.reason, ZERO); assert.equal(flipped.sent, 0);
  saveCloudPrefs({ zeroEgress: false });
});

await provesAsync({ ...C, id: 'v68813.s2.gate02.the_switch_turned_off_after_the_claim_stops_a_page', sourceRef: 'triggers/runner.ts validate uses leavesMac; triggers.mjs run/validate' }, async () => {
  const out = await automation('mac.browser.open', { url: PAGE }, true, async (id) => {
    const t = store.view().triggers.find((x: any) => x.id === id);
    await saveTrigger({ ...t, allowEgress: false });
  });
  assert.equal(out.status, 'refused', out.summary); assert.match(out.summary, /paused, cancelled or removed/); assert.deepEqual(out.sent, []);
});

await provesAsync({ ...C, id: 'v68813.s2.gate02.play_looks_only_in_his_library_and_says_so_when_nothing_plays', sourceRef: 'mac/commands.ts mac.media.play `stays`; triggers/runner.ts played:false' }, async () => {
  const music = await automation('mac.media.play', { app: 'music', what: 'Glass Lanterns', kind: 'song' }, false);
  assert.deepEqual(music.sent.map(s => [s.op, s.args?.search]), [['play', false]]);
  assert.equal(music.status, 'failed'); assert.match(music.summary, /nothing was looked up online/);
  const spotify = await automation('mac.media.play', { app: 'spotify', what: 'Glass Lanterns', kind: 'song' }, false);
  assert.equal(spotify.status, 'failed', 'Spotify is an online search and nothing else'); assert.match(spotify.summary, KEPT); assert.deepEqual(spotify.sent, []);
});

setTriggersTransportForTests(null); setNativeTransportForTests(null);
finishEvidenceSuite('v68813 s2 automations and web pages (real store, runner and dispatcher; stand-in Mac apps)');
