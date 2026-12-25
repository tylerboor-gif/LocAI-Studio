// v6.8.8.13 session 1, Gate 0.3: with Zero-egress on, or his cloud settings damaged, nothing LocAI's page starts leaves this Mac. The
// launcher's half is scripts/zero-egress.test.mjs. Real here: egressDoor.ts over stand-in network classes that count, the setting's
// reading (cloudPrefs.ts, prefsStore.ts, macStore.ts, scripts/zero-egress.mjs), inferenceBroker.inferenceFetch, the scheduled model
// lists, the dispatcher with its declared abilities, the summarize path, the minutes' polish, the idle clean-up look and the session
// controller over a stand-in cloud voice (and, v6.8.8.13 s5, a stand-in WebRTC connection). Every case runs three ways: on (0 requests), damaged (0), off (the request is made).
// Made-up addresses and words. No network, no Mac. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { CLOUD_PATHS, ZeroEgressBlocked, installEgressDoor, leavesThisMac, refuseEgress } from '../../src/utils/egressDoor';
import { CLOUD_PREFS_KEY, zeroEgressWhy } from '../../scripts/zero-egress.mjs';
import { ALIBABA_MEDIATION_PREFIX, ALIBABA_RESULT_PREFIX, PROVIDER_ASSET_PREFIX } from '../../scripts/alibaba-mediation.mjs';
import { cloudBlockedReason, loadCloudPrefs, saveCloudPrefs, subscribeCloudPrefs, zeroEgressBlocks, CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { attachMacPrefs, detachMacPrefsForTests, prefsNotOnMac, prefOnMac, taiPrefSet } from '../../src/utils/tai/prefsStore';
import { startMacStore, resetMacStoreForTests } from '../../src/utils/tai/macStore';
import { inferenceFetch } from '../../src/utils/inferenceBroker';
import { fetchWithGatewayRetry } from '../../src/utils/retryGateway';
import { getRequestTrace } from '../../src/utils/requestTrace';
import { fetchOpenAIModels } from '../../src/utils/openai';
import { failedModelChecks, runModelCheck } from '../../src/utils/modelCheck';
import { dispatchCapability } from '../../src/utils/tai/capabilities/dispatch';
import { masterOn } from '../../src/utils/tai/capabilities/controls';
import { setPaidMaySee, setAllPaidSight } from '../../src/utils/tai/brains/paidSight';
import { realtimeVoicesBlockedReason, saveRealtimePrefs } from '../../src/utils/tai/realtimePrefs';
import { mediaLoadAllowed } from '../../src/components/ChatMedia';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { withWebLookup } from '../../src/utils/tai/browser/webLookup';
import { appleCloudPolish } from '../../src/utils/tai/scribe/minutesBrains';
import { cleanupOnBeat, liveCleanupReads } from '../../src/utils/tai/analyst/live';
import { endCloudVoiceOnZeroEgress, isCloudVoice } from '../../src/utils/tai/host';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { createFixtureAdapter } from '../../src/utils/tai/fixtureAdapter';
import '../../src/utils/tai/mac/commands';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const ON = JSON.stringify({ zeroEgress: true }), OFF = JSON.stringify({ zeroEgress: false });
const DAMAGED = ['{', 'null', '[]', '"x"', '{"zeroEgress":"yes"}', '{"zeroEgress":false,"appleCloud":1}'];
const set = (raw: string | null) => { if (raw == null) localStorage.removeItem(CLOUD_PREFS_KEY); else localStorage.setItem(CLOUD_PREFS_KEY, raw); };
/** The three ways: what the setting is, and whether a request may go. */
const WAYS = [['on', ON, false], ['damaged', DAMAGED[0]!, false], ['off', OFF, true], ['never saved', null, true]] as const;
const isBlocked = (e: unknown) => { assert.ok(e instanceof ZeroEgressBlocked, String(e)); assert.equal(e.code, 'ZERO_EGRESS'); assert.equal(e.requestSent, false); assert.match(e.message, /nothing leaves this Mac\. (?:Turn it off|Choose again) in TIA › Abilities › Overview\.$/); return true; };

/* ── the network, counted; LocAI's one door in front of it, as main.tsx installs it ── */
const asked: string[] = [], realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL) => { asked.push(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url); return new Response(JSON.stringify({ data: [] }), { status: 200, headers: { 'content-type': 'application/json' } }); }) as typeof fetch;
const counted = globalThis.fetch;
await import('../../src/utils/egressDoorInstall');   // the real installer, on this page’s own globals
const during = async (f: () => unknown) => { asked.length = 0; await f(); return asked.splice(0); };

/* ───────── the reading ───────── */
proves({ ...C, id: 'v68813.s1.g03.damaged_settings_read_as_zero_egress_on_for_every_reader', sourceRef: 'scripts/zero-egress.mjs readCloudRecord; cloudPrefs.ts; ChatMedia.mediaLoadAllowed; realtimePrefs; controls.masterOn' }, () => {
  for (const raw of DAMAGED) {
    set(raw); const p = loadCloudPrefs();
    assert.equal(p.zeroEgress, true, raw); assert.equal(p.appleCloud, false); assert.ok(p.unreadable, raw);
    assert.match(cloudBlockedReason() ?? '', /damaged/, 'named as damage, not as his choice'); assert.ok(zeroEgressWhy(raw), 'the launcher reads it the same');
    assert.equal(mediaLoadAllowed('https://pictures.example/a.png'), false); assert.equal(masterOn('zero-egress'), true);
    saveRealtimePrefs({ voices: true }); assert.match(realtimeVoicesBlockedReason() ?? '', /damaged/);
  }
  for (const [raw, on] of [[null, false], [OFF, false], ['{"appleCloud":false}', false], [ON, true]] as const) { set(raw); assert.equal(loadCloudPrefs().zeroEgress, on); assert.equal(!!zeroEgressBlocks(), on); assert.equal(!!zeroEgressWhy(raw), on); assert.equal(loadCloudPrefs().unreadable, undefined); }
  set(null); assert.deepEqual(loadCloudPrefs(), { ...CLOUD_PREF_DEFAULTS });
});
proves({ ...C, id: 'v68813.s1.g03.turning_a_source_on_turns_his_own_zero_egress_off_but_never_damage', sourceRef: 'brains/paidSight.ts setPaidMaySee, setAllPaidSight' }, () => {
  set(DAMAGED[0]!);
  assert.deepEqual(setPaidMaySee('calendar', true), { zeroEgressOff: false }); assert.deepEqual(setAllPaidSight(true), { zeroEgressOff: false });
  assert.ok(loadCloudPrefs().unreadable, 'still damaged, still closed'); assert.ok(zeroEgressBlocks());
  saveCloudPrefs({ appleCloud: true }); assert.equal(loadCloudPrefs().zeroEgress, true, 'another choice does not open it');
  set(ON); assert.deepEqual(setPaidMaySee('calendar', true), { zeroEgressOff: true }); assert.equal(zeroEgressBlocks(), null); setAllPaidSight(false);
});

/* ───────── both copies ───────── */
await provesAsync({ ...C, id: 'v68813.s1.g03.the_browsers_copy_of_the_setting_is_never_older_than_the_macs', sourceRef: 'prefsStore.ts (inBothCopies), macStore.ts sendPref/startMacStore' }, async () => {
  localStorage.clear(); let reachable = true, macPrefs: Record<string, string> = { [CLOUD_PREFS_KEY]: OFF, 'locai:tai:other:v1': 'a' };
  const sent: string[] = [];
  const launcher = (async (url: string, init?: RequestInit) => {
    if (!reachable) throw new TypeError('Failed to fetch');
    const path = String(url).split('/store/')[1], body = init?.body ? JSON.parse(String(init.body)) : null;
    if (path === 'status') return Response.json({ import: { verified: true } });
    if (path === 'prefs') return Response.json({ prefs: { ...macPrefs } });
    if (path === 'prefs/set') { sent.push(body.key); macPrefs[body.key] = body.value; }
    return Response.json({ ok: true });
  }) as unknown as typeof fetch;
  const start = async () => { detachMacPrefsForTests(); resetMacStoreForTests(); return (await startMacStore({ fetch: launcher, timeoutMs: 200 })).onMac; };
  const settle = () => new Promise(r => setTimeout(r, 0));
  assert.equal(await start(), true); assert.equal(localStorage.getItem(CLOUD_PREFS_KEY), OFF, 'the Mac’s, from the start'); assert.equal(localStorage.getItem('locai:tai:other:v1'), null, 'only this one is in both');
  saveCloudPrefs({ zeroEgress: true }); await settle();
  assert.equal(JSON.parse(macPrefs[CLOUD_PREFS_KEY]!).zeroEgress, true); assert.deepEqual(prefsNotOnMac(), {}, 'the Mac has it');
  reachable = false; assert.equal(await start(), false); assert.ok(zeroEgressBlocks(), 'the launcher away: the browser’s copy says on');
  saveCloudPrefs({ zeroEgress: false }); saveCloudPrefs({ zeroEgress: true, autoEscalate: false }); assert.ok(prefsNotOnMac()[CLOUD_PREFS_KEY], 'marked until the Mac has it');
  reachable = true; macPrefs = { [CLOUD_PREFS_KEY]: OFF }; sent.length = 0;
  assert.equal(await start(), true); assert.ok(zeroEgressBlocks(), 'his newer choice wins over the Mac’s older one'); await settle();
  assert.equal(JSON.parse(macPrefs[CLOUD_PREFS_KEY]!).autoEscalate, false); assert.deepEqual(sent, [CLOUD_PREFS_KEY]); assert.deepEqual(prefsNotOnMac(), {});
  // a value he has changed again meanwhile stays marked
  attachMacPrefs({}, () => {}); taiPrefSet(CLOUD_PREFS_KEY, ON); assert.equal(prefOnMac(CLOUD_PREFS_KEY, OFF), false); assert.equal(prefsNotOnMac()[CLOUD_PREFS_KEY], ON); assert.equal(prefOnMac(CLOUD_PREFS_KEY, ON), true);
  // another LocAI window turned it on
  attachMacPrefs({ [CLOUD_PREFS_KEY]: OFF }, () => {}); assert.equal(zeroEgressBlocks(), null);
  let told = 0; const off = subscribeCloudPrefs(() => { told++; });
  dispatchEvent(Object.assign(new Event('storage'), { key: CLOUD_PREFS_KEY, newValue: ON })); off();
  assert.ok(zeroEgressBlocks()); assert.equal(told, 1);
  detachMacPrefsForTests(); resetMacStoreForTests(); localStorage.clear();
});

/* ───────── the door ───────── */
await provesAsync({ ...C, id: 'v68813.s1.g03.the_cloud_paths_are_the_cloud_entries_of_the_real_vite_config', sourceRef: 'egressDoor.ts CLOUD_PATHS = vite.config.ts PROXY_TABLE + scripts/alibaba-mediation.mjs' }, async () => {
  const { loadConfigFromFile }: typeof import('vite') = await import(pathToFileURL(createRequire(resolve(process.cwd(), 'package.json')).resolve('vite')).href);
  const { config } = (await loadConfigFromFile({ command: 'serve', mode: 'development' }, resolve(process.cwd(), 'vite.config.ts'), process.cwd(), 'silent'))!;
  for (const table of [config.server!.proxy!, config.preview!.proxy!]) {
    const target = (v: unknown) => new URL(String(typeof v === 'string' ? v : (v as { target: string }).target)).hostname;
    const rows = Object.entries(table), cloud = rows.filter(([, v]) => target(v) !== '127.0.0.1').map(([k]) => k);
    assert.deepEqual([...CLOUD_PATHS].sort(), [...cloud, ALIBABA_MEDIATION_PREFIX, ALIBABA_RESULT_PREFIX, PROVIDER_ASSET_PREFIX].sort(), 'a proxy entry to a cloud that the door does not know lets requests out: add it to CLOUD_PATHS');
    for (const [k] of rows) assert.equal(leavesThisMac(`${k}/x`), cloud.includes(k), k);
  }
});
proves({ ...C, id: 'v68813.s1.g03.what_counts_as_leaving_this_mac', sourceRef: 'egressDoor.ts leavesThisMac' }, () => {
  const here = 'http://localhost:5173/';
  for (const u of ['/openai/v1/models', '/v1/responses', '/alibaba-api/eu-central-1/ws/x', 'https://api.openai.com/v1', '//cdn.example/x', 'http://192.168.1.4:8188/', 'wss://api.x.ai/v1/realtime', 'http://127.0.0.1.evil.example/', 'http://localhost.evil.example/', 'https://user@api.x.ai/', 'http://', new URL('https://a.example/'), new Request('https://b.example/')])
    assert.equal(leavesThisMac(u, here), true, String(u));
  for (const u of ['/launcher/tai/local/generate', '/', './x.json', '/forge/sdapi/v1/txt2img', '/comfy/ws?clientId=1', '/fonts/fonts.css', 'ws://localhost:5173/comfy/ws', 'http://127.0.0.1:11434/api/chat', 'http://localhost:1234/v1/chat/completions', 'http://[::1]:8890/', 'data:text/plain,hi', 'blob:http://localhost:5173/1'])
    assert.equal(leavesThisMac(u, here), false, String(u));
});
proves({ ...C, evidence: 'source-static', id: 'v68813.s1.g03.the_door_is_in_place_before_anything_else_in_the_page_loads', sourceRef: 'egressDoorInstall.ts; main.tsx’s first import' }, () => {
  assert.notEqual(globalThis.fetch, counted, 'importing the installer wrapped the page’s own fetch');
  const first = /^\s*import\s+(?:[^'"]*?from\s+)?['"]([^'"]+)['"]/m.exec(readFileSync(resolve(process.cwd(), 'src/main.tsx'), 'utf8'))?.[1];
  assert.equal(first, './utils/egressDoorInstall', 'a module imported before it could ask the network first');
  const own = [...readFileSync(resolve(process.cwd(), 'src/utils/egressDoorInstall.ts'), 'utf8').matchAll(/^import .*?['"]([^'"]+)['"]/gm)].map(m => m[1]); assert.deepEqual(own, ['./egressDoor'], 'and it loads the door only');
});
await provesAsync({ ...C, id: 'v68813.s1.g03.the_door_covers_every_way_a_page_asks_the_network', sourceRef: 'egressDoor.ts installEgressDoor' }, async () => {
  const went: string[] = [];
  class Socket { static OPEN = 1; url: string; constructor(u: string) { this.url = u; went.push(`ws ${u}`); } }
  class Stream { url: string; constructor(u: string) { this.url = u; went.push(`es ${u}`); } }
  class Xhr { u = ''; open(_m: string, u: string) { this.u = u; } send() { went.push(`xhr ${this.u}`); } }
  const page = { fetch: (async (u: string) => { went.push(`fetch ${u}`); return new Response('ok'); }) as unknown as typeof fetch, WebSocket: Socket as never as typeof WebSocket, EventSource: Stream as never as typeof EventSource, XMLHttpRequest: Xhr as never as typeof XMLHttpRequest, navigator: { sendBeacon: (u: string) => { went.push(`beacon ${u}`); return true; } } };
  installEgressDoor(page as never); installEgressDoor(page as never);
  const tryAll = async (u: string, ws: string) => {
    went.length = 0; const threw: unknown[] = [];
    await page.fetch(u).catch(e => threw.push(e));
    for (const f of [() => new page.WebSocket(ws), () => new page.EventSource(u), () => { const x = new page.XMLHttpRequest(); x.open('GET', u); x.send(); }]) { try { f(); } catch (e) { threw.push(e); } }
    const beacon = page.navigator.sendBeacon(u);
    return { went: [...went], threw, beacon };
  };
  for (const [way, raw, open] of WAYS) {
    set(raw);
    const out = await tryAll('https://api.example/x', 'wss://api.example/live');
    if (open) { assert.equal(out.went.length, 5, way); assert.equal(out.beacon, true); }
    else { assert.deepEqual(out.went, [], way); assert.equal(out.beacon, false); assert.equal(out.threw.length, 4); out.threw.forEach(isBlocked); }
    const local = await tryAll('http://127.0.0.1:8188/x', 'ws://127.0.0.1:8188/ws'); assert.equal(local.went.length, 5, `${way}: this Mac’s own servers always work, each asked once`);
  }
  assert.equal(page.WebSocket.OPEN, 1); set(null); assert.ok(new page.WebSocket('wss://a.example') instanceof page.WebSocket);
});
await provesAsync({ ...C, id: 'v68813.s5.b2.the_door_shuts_a_webrtc_connection_which_has_no_address', sourceRef: 'egressDoor.ts installEgressDoor (RTCPeerConnection, GPT Live)' }, async () => {
  const made: unknown[] = [];
  class Peer { static KIND = 'made-up'; constructor(public config?: unknown) { made.push(config); } }
  const page = { RTCPeerConnection: Peer as never as typeof RTCPeerConnection };
  installEgressDoor(page as never); installEgressDoor(page as never);
  const config = { iceServers: [] };
  for (const [way, raw, open] of [...WAYS, ...DAMAGED.map(d => ['damaged', d, false] as const)]) {
    set(raw); made.length = 0;
    if (open) { const p = new page.RTCPeerConnection(config); assert.deepEqual(made, [config], `${way}: made once, with what was asked`); assert.ok(p instanceof page.RTCPeerConnection, way); assert.ok(p instanceof (Peer as never as typeof RTCPeerConnection), way); }
    else { assert.throws(() => new page.RTCPeerConnection(config), isBlocked, way); assert.throws(() => new page.RTCPeerConnection(), isBlocked, way); assert.deepEqual(made, [], `${way}: the real constructor is never called`); }
  }
  assert.equal((page.RTCPeerConnection as unknown as typeof Peer).KIND, 'made-up');
  const bare: Record<string, unknown> = {}; set(ON); installEgressDoor(bare as never); assert.equal('RTCPeerConnection' in bare, false, 'a page without WebRTC is left alone'); set(null);
});

/* ───────── provider calls and model lists ───────── */
await provesAsync({ ...C, id: 'v68813.s1.g03.no_provider_call_is_sent_reserved_traced_or_retried', sourceRef: 'inferenceBroker.ts inferenceFetch (refuseEgress first); retryGateway.ts fetchWithGatewayRetry' }, async () => {
  const meta = { actionId: 'ze-1', surface: 'interact', provider: 'anthropic', model: 'claude-made-up', endpoint: '/anthropic/v1/messages' } as never;
  const body = { method: 'POST', body: JSON.stringify({ model: 'claude-made-up', max_tokens: 5, messages: [] }) };
  for (const [way, raw, open] of WAYS) {
    set(raw); let tries = 0, error: unknown = null; const before = getRequestTrace().length;
    const went = await during(() => fetchWithGatewayRetry(() => { tries++; return inferenceFetch(meta, '/anthropic/v1/messages', body); }).catch(e => { error = e; }));
    assert.equal(tries, 1, `${way}: asked once`);
    if (open) { assert.equal(error, null); assert.deepEqual(went, ['/anthropic/v1/messages']); assert.equal(getRequestTrace().length, before + 1); }
    else { isBlocked(error); assert.deepEqual(went, []); assert.equal(getRequestTrace().length, before, 'no trace row, so no spend and no failure is recorded'); }
  }
  set(ON); assert.doesNotThrow(() => refuseEgress('/launcher/tai/local/generate'), 'the model on this Mac still answers');
});
await provesAsync({ ...C, id: 'v68813.s1.g03.no_model_list_is_read_and_none_is_called_failed', sourceRef: 'modelCheck.ts runModelCheck; openai.ts fetchOpenAIModels under the door' }, async () => {
  for (const [way, raw, open] of WAYS) {
    set(raw); localStorage.removeItem('locai.modelCheck.v1');
    const went = await during(async () => { const p = await runModelCheck({ openai: async () => { await fetchOpenAIModels('sk-made-up'); } }); assert.deepEqual(p, open ? ['openai'] : [], way); });
    assert.equal(went.length > 0, open, way); assert.deepEqual(failedModelChecks(), []);
    const direct = await during(() => fetchOpenAIModels('sk-made-up').catch(() => null)); assert.equal(direct.length > 0, open, `${way}: a key change reads the list by itself`);
  }
});

/* ───────── her abilities ───────── */
const native: string[] = [];
const DOC = { docId: 'd1', url: 'https://tides.example/', title: 'Tides', origin: 'https://tides.example', text: 'High tide is at nine.', chars: 21, fullChars: 21, truncated: false, method: 'reader', textSha256: 'x', fetchedAt: 1, loadMs: 1, fetchMs: 1 };
setNativeTransportForTests((async (url: string) => {
  const path = String(url).split('/tai/native/')[1]!; if (!/^(?:consent|status|capabilities)/.test(path)) native.push(path);
  if (path.startsWith('consent')) return Response.json({ capabilities: [{ id: 'browser-read', armed: true, standing: true }] });
  if (path === 'web/fetch') return Response.json({ doc: DOC });
  if (path === 'invoke') return new Response(`${JSON.stringify({ t: 'result', result: { outcome: 'ok', text: 'Polished.', ms: 1, outputKind: 'text', outputBytes: 9 }, receipt: {} })}\n`);
  return Response.json({ apps: {} });
}) as unknown as typeof fetch);
await provesAsync({ ...C, id: 'v68813.s1.g03.an_ability_that_sends_something_out_does_not_run', sourceRef: 'capabilities/dispatch.ts refusalFor (residency, egress); capabilities/declared.ts mac.browser.open (a named play looks nothing up instead: v68813-s1-desktop-media.ts)' }, async () => {
  const args: Record<string, Record<string, unknown>> = { 'web.search': { query: 'tides', taskId: 't' }, 'web.fetch': { urls: ['https://a.example/'], taskId: 't' }, 'browser.open': { url: 'https://a.example/', taskId: 't' }, 'retrieval.weather': {}, 'mac.browser.open': { url: 'https://www.google.com/search?q=tides' }, 'mac.media.play': { app: 'music', what: 'Glass Lanterns', kind: 'song' }, 'mac.media.control': { app: 'music', action: 'pause' } };
  let n = 0;
  for (const [way, raw, open] of WAYS) for (const id of Object.keys(args)) {
    set(raw); let ran = 0;
    const out = await dispatchCapability({ id, args: { ...args[id], ...('taskId' in args[id]! ? { taskId: `t${n++}` } : {}) }, requestedBy: 'owner-intent', duplicateConfirmed: true, readinessCheckedByBinding: true, approve: async () => ({ approved: true }), exec: async () => { ran++; return { value: 'x' }; } });
    if (open || id.startsWith('mac.media.')) assert.equal(ran, 1, `${id} ${way}: ${out.reason}`);
    else { assert.equal(ran, 0, `${id} ${way}`); assert.equal(out.status, 'refused'); assert.match(out.reason, way === 'on' ? /Zero-egress is on/ : /damaged/); }
  }
});
await provesAsync({ ...C, id: 'v68813.s1.g03.summarize_an_address_reads_it_through_the_dispatcher', sourceRef: 'browser/webLookup.ts withWebLookup (summaryRequest)' }, async () => {
  const brain = withWebLookup({ source: 'qwen-local', label: 'local', streaming: false, model: { requested: 'x', resolved: 'x' }, async respond() { return 'High tide is at nine.'; } } as unknown as TaiResponder);
  for (const [way, raw, open] of WAYS) {
    set(raw); native.length = 0; const said: string[] = [];
    const text = await brain.respond('Summarize tides.example', { sessionId: `s-${way}`, currentTurnId: `u-${way}`, onText: (t: string) => { said.push(t); } } as unknown as TaiResponderContext);
    assert.equal(native.filter(p => p === 'web/fetch').length, open ? 1 : 0, way);
    if (!open) assert.match(text, /nothing leaves this Mac.*won’t summarize that page/i);
  }
});
await provesAsync({ ...C, id: 'v68813.s1.g03.the_minutes_are_not_polished_in_apples_cloud', sourceRef: 'senses/shortcuts.ts runRefusal (lane); scribe/minutesBrains.ts appleCloudPolish' }, async () => {
  for (const [way, raw, open] of WAYS) {
    set(raw === ON ? JSON.stringify({ zeroEgress: true, appleCloud: true }) : raw); native.length = 0; let error: Error | null = null;
    await appleCloudPolish('Draft minutes.', new AbortController().signal).catch(e => { error = e as Error; });
    assert.equal(native.filter(p => p === 'invoke').length, open ? 1 : 0, way); if (!open) assert.match(error!.message, /Zero-egress is on|damaged/);
  }
});
await provesAsync({ ...C, id: 'v68813.s1.g03.the_idle_clean_up_look_does_not_ask_github', sourceRef: 'analyst/live.ts cleanupOnBeat, liveCleanupReads.issues' }, async () => {
  for (const raw of [ON, DAMAGED[0]!]) {
    set(raw);
    assert.deepEqual(await during(async () => { assert.deepEqual(await cleanupOnBeat('timer'), { ran: false, why: 'zero-egress' }); await assert.rejects(liveCleanupReads.issues(), /Zero-egress is on|damaged/); }), []);
  }
  set(OFF); const went = await during(() => liveCleanupReads.issues().catch(() => [])); assert.ok(went.some(u => u.includes('/github/')), 'off: it asks');
});
await provesAsync({ ...C, id: 'v68813.s1.g03.turning_it_on_ends_a_live_cloud_voice_session_and_no_other', sourceRef: 'host.ts endCloudVoiceOnZeroEgress (called by createTaiController)' }, async () => {
  assert.deepEqual(['google-live', 'xai-realtime', 'openai-live', 'none'].map(isCloudVoice), [true, true, true, false]);
  for (const egress of ['google-live', 'xai-realtime', 'openai-live', 'none'] as const) {
    set(OFF); const base = createFixtureAdapter(), stopped: string[] = [];
    const adapter = { ...base, disclosure: { ...base.disclosure, egress: 'none' as const }, stop: async (why: string) => { stopped.push(why); await base.stop(why); } } as typeof base;
    const c = new TaiSessionController({ adapters: { fixture: () => adapter } as never });
    const seen = { getSnapshot: () => { const s = c.getSnapshot(); return { ...s, privacy: { ...s.privacy, egress } }; }, stop: (why?: string) => c.stop(why) } as unknown as TaiSessionController;
    const end = endCloudVoiceOnZeroEgress(seen);
    await c.start('fixture' as never); assert.notEqual(c.getSnapshot().state, 'stopped');
    saveCloudPrefs({ autoEscalate: false }); await Promise.resolve(); assert.deepEqual(stopped, [], 'another choice ends nothing');
    saveCloudPrefs({ zeroEgress: true }); await new Promise(r => setTimeout(r, 0));
    assert.deepEqual(stopped, egress === 'none' ? [] : ['Zero-egress was turned on'], egress); end(); await c.stop();
  }
});
setNativeTransportForTests(null); set(null); globalThis.fetch = realFetch;
finishEvidenceSuite('v68813-zero-egress');
