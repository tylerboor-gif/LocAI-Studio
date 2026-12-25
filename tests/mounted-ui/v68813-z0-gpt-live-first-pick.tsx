// v6.8.8.13 Gate Z.0.3 — a cloud voice is checked when it is the pick, not only when its card is clicked (Ty, 12-25: GPT Live
// said "Unavailable." until he picked another card and came back). Real TestLab with its real TaiAppHost, real preferences and
// vault client, and the launcher's routes from the launcher's own code (house rule 22): createOpenaiLiveBroker for GPT Live's
// status, createTaiServices for Grok's. LocAI Vault is a stand-in answer in the shape loadVault reads. Every key is made up;
// no provider, session, microphone or Mac claim. Nothing here switches cards away and back.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { tmpdir } from 'node:os';
import { Readable } from 'node:stream';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TestLab } from '../../src/pages/TestLab';
import { BannerSlot } from '../../src/components/TipsSlot';
import { setFixtureTransports, saveTaiTransportPreference } from '../../src/utils/tai/voicePrefs';
import { saveRealtimePrefs } from '../../src/utils/tai/realtimePrefs';
import { CLOUD_PREF_DEFAULTS, saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { READINESS_COPY } from '../../src/utils/tai/sessionProtocol';
import { resetModelConfigForTests } from '../../src/utils/tai/modelConfig';
import { loadVault, resetVaultForTests } from '../../src/utils/vaultClient';
import { idbPutStrict } from '../../src/utils/idb';
import { createOpenaiLiveBroker } from '../../scripts/locai-openai-live-broker.mjs';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node, innerWidth: 1440, innerHeight: 900 });
const g = globalThis as { getComputedStyle?: (el: Element) => unknown };
if (typeof g.getComputedStyle !== 'function') g.getComputedStyle = (el: Element) => ({ display: (el as HTMLElement).closest?.('[hidden]') ? 'none' : 'block', visibility: 'visible', getPropertyValue: () => '' });

/* ── the launcher ── */
const OPENAI_KEY = 'sk-made-up-openai-0123456789-Zq9';
const openaiBroker = createOpenaiLiveBroker({ fetchImpl: async () => { throw new Error('the status route asks nothing of OpenAI'); } });
const taiServices = createTaiServices({ selfRoot: tmpdir(), envValue: () => '', fetchImpl: async () => { throw new Error('the status route asks nothing of xAI'); } });
const asked: string[] = [];
let vaultHas: Record<string, { configured: boolean; last4: string | null }> = {};
let down = false;   // the launcher is not up yet: every request fails
let gate: Promise<void> | null = null;   // holds a status answer back, so "checking" can be read
const statusAsks = (provider: 'openai' | 'xai') => asked.filter(u => u.startsWith(provider === 'openai' ? '/launcher/tai/openai/live-status' : '/launcher/tai/xai/broker-status')).length;
async function route(broker: { handle: (...a: never[]) => Promise<boolean> }, path: string, init?: RequestInit): Promise<Response> {
  const req = Object.assign(Readable.from([]), { method: init?.method ?? 'GET', headers: { host: '127.0.0.1:8890', origin: 'http://localhost:5173', ...Object.fromEntries([...new Headers(init?.headers)]) } });
  let out: Response | null = null;
  await (broker.handle as (...a: unknown[]) => Promise<boolean>)(new URL(path, 'http://127.0.0.1:8890'), req, (code: number, body: unknown) => { out = Response.json(body, { status: code }); });
  assert.ok(out, `the launcher's own route answered ${path}`);
  return out;
}
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input); asked.push(url);
  if (down) throw new TypeError('Failed to fetch');
  const path = url.replace(/^\/launcher/, ''), bare = path.split('?')[0]!;
  if (bare === '/tai/openai/live-status' || bare === '/tai/xai/broker-status') {
    if (gate) await gate;
    return route((bare.startsWith('/tai/openai/') ? openaiBroker : taiServices) as never, path, init);
  }
  if (bare === '/vault/status') return Response.json({ available: true, signingMode: 'self-signed', selfSigned: true, providers: vaultHas });
  if (bare === '/tai/local/status') return Response.json({ state: 'stopped', configured: { pythonExists: true, modelExists: true }, health: null });
  if (bare === '/tai/gemini/broker-status') return Response.json({ kind: 'broker', reachable: true });
  return Response.json({ error: 'not in this test' }, { status: 503 });
}) as typeof fetch;

/* ── the page ── */
const settle = async (ms = 20) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const until = async (test: () => boolean, label: string) => { for (let i = 0; i < 150 && !test(); i++) await settle(); assert.ok(test(), label); };
const q = <T extends Element = HTMLElement>(sel: string) => document.querySelector(sel) as T | null;
const click = async (sel: string) => { const el = q(sel); assert.ok(el, `${sel} is there`); await act(async () => { (el as HTMLElement).click(); }); await settle(); };
const card = (mode: string) => q(`[data-tai-mode-option="${mode}"]`)!;
const readiness = (mode: string) => card(mode).getAttribute('data-tai-readiness');
const panel = (mode: string) => q(`[data-tai-disclosure="${mode}"]`)!;
const consent = (mode: string) => panel(mode).querySelector('[data-tai-consent]')!;
const startBlocked = () => { const el = q('[data-tai-session="start"]'); return !el || (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true'; };
const ready = async (mode: string, label: string) => {
  await until(() => readiness(mode) === 'ready' && !startBlocked(), `${label}: ready with Start enabled (readiness ${readiness(mode)}; ${panel(mode)?.textContent})`);
  assert.equal(consent(mode).getAttribute('data-tai-consent'), 'standing', label);
  assert.match(consent(mode).textContent!, /^Start connects one (GPT Live|Grok voice) session/, label);
  assert.doesNotMatch(panel(mode).textContent!, /Unavailable/, label);
};

async function mounted(o: { saved: string; openaiKey?: boolean; xaiKey?: string }, body: (m: { active: (on: boolean) => Promise<void> }) => Promise<void>) {
  localStorage.clear(); resetModelConfigForTests(); resetVaultForTests(); vaultHas = {}; gate = null; down = false; asked.length = 0;
  saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS, zeroEgress: false }); saveRealtimePrefs({ voices: true });
  if (o.openaiKey !== false) localStorage.setItem('grok-studio-openai-key', OPENAI_KEY);
  saveTaiTransportPreference(o.saved as never);
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  const host = document.createElement('div'), rail = document.createElement('div'), usage = document.createElement('div'); document.body.append(host, rail, usage);
  const root = createRoot(host);
  const active = async (on: boolean) => { await act(async () => root.render(<><BannerSlot /><TestLab active={on} xaiApiKey={o.xaiKey} settingsRailEl={rail} usageRailEl={usage} onNavigate={async () => { throw Error('No automatic navigation'); }} /></>)); await settle(60); };
  try {
    await active(true);
    await body({ active });
    assert.deepEqual(asked.filter(u => !u.startsWith('/launcher/')), [], 'nothing but the loopback launcher is asked: never a provider');
    assert.deepEqual(asked.filter(u => /live-session|client-secret/.test(u)), [], 'no session is made');
  } finally { gate = null; down = false; await act(async () => { setFixtureTransports(false); }); await act(async () => root.unmount()); host.remove(); rail.remove(); usage.remove(); localStorage.clear(); resetVaultForTests(); }
}

for (const voice of [{ mode: 'openai-live', provider: 'openai' as const }, { mode: 'xai-realtime', provider: 'xai' as const }]) {
  await provesAsync({ ...C, id: `v68813.z03.${voice.provider}.picked_during_a_conversation_it_is_checked_when_that_conversation_stops`, sourceRef: 'TaiAppHost (the probe of the next conversation\'s pick)' }, async () => {
    await mounted({ saved: 'text', xaiKey: 'xai-made-up-key' }, async () => {
      await act(async () => setFixtureTransports(true)); await settle();
      await click('[data-tai-mode-option="fixture"]'); await click('[data-tai-session="start"]');
      await until(() => !!q('[data-tai-session="stop"]'), 'a fixture conversation is on');
      await click(`[data-tai-mode-option="${voice.mode}"]`);
      assert.ok(q('[data-tai-session="stop"]'), 'picking never ends the conversation');
      assert.equal(statusAsks(voice.provider), 0, 'nothing is checked while a conversation is on');
      await click('[data-tai-session="stop"]');
      await until(() => !q('[data-tai-session="stop"]'), 'the conversation stopped');
      await ready(voice.mode, 'after Stop');
      assert.equal(statusAsks(voice.provider), 1, 'one check');
    });
  });
}

await provesAsync({ ...C, id: 'v68813.z03.the_saved_pick_is_checked_when_locai_opens', sourceRef: 'TaiAppHost (preferredMode from loadTaiTransportPreference)' }, async () => {
  await mounted({ saved: 'openai-live' }, async () => {
    await ready('openai-live', 'after mount, with no click');
    assert.equal(statusAsks('openai'), 1, 'one check');
  });
});

await provesAsync({ ...C, id: 'v68813.z03.coming_back_to_tias_page_checks_the_pick_again', sourceRef: 'TaiAppHost (answers forgotten when Test Lab is left)' }, async () => {
  await mounted({ saved: 'openai-live' }, async ({ active }) => {
    await ready('openai-live', 'first visit');
    const before = statusAsks('openai');
    await active(false);
    assert.equal(statusAsks('openai'), before, 'nothing is checked while the page is away');
    await active(true);
    await ready('openai-live', 'back on the page');
    assert.equal(statusAsks('openai'), before + 1, 'checked once more');
  });
});

await provesAsync({ ...C, id: 'v68813.z03.a_key_locai_vault_names_later_or_takes_away_is_followed_with_no_click', sourceRef: 'TaiAppHost (subscribeVault, the key each was checked with)' }, async () => {
  await mounted({ saved: 'openai-live', openaiKey: false }, async () => {
    const missing = (label: string) => until(() => readiness('openai-live') === 'credential-missing' && startBlocked() && /Connect OpenAI in LocAI/.test(panel('openai-live').textContent!), `${label}: says to connect OpenAI (${readiness('openai-live')})`);
    await missing('LocAI Vault not heard from');
    vaultHas = { openai: { configured: true, last4: 'Zq9x' } };
    await act(async () => { await loadVault(); });
    await ready('openai-live', 'LocAI Vault named OpenAI');
    vaultHas = {};
    await act(async () => { await loadVault(); });
    await missing('the key removed again');
    assert.equal(statusAsks('openai'), 3, 'one check for each change of the key');
  });
});

await provesAsync({ ...C, id: 'v68813.z03.a_page_open_before_the_launcher_is_checked_again_once_it_answers', sourceRef: 'TaiAppHost (toldOffline, launcherUp)' }, async () => {
  await mounted({ saved: 'text' }, async () => {
    down = true;
    await click('[data-tai-mode-option="openai-live"]');
    await until(() => readiness('openai-live') === 'launcher-offline' && startBlocked(), 'told that the launcher is not there');
    await act(async () => { await loadVault(); }); await settle();
    assert.equal(statusAsks('openai'), 1, 'still down: not asked again and again');
    down = false;
    await act(async () => { await loadVault(); });
    await ready('openai-live', 'the launcher answered');
    assert.equal(statusAsks('openai'), 2, 'one more check');
  });
});

await provesAsync({ ...C, id: 'v68813.z03.a_first_pick_reads_checking_then_ready_never_unavailable_and_is_not_asked_again', sourceRef: 'TaiAppHost probe; TaiConversation (the checking words)' }, async () => {
  await mounted({ saved: 'text' }, async ({ active }) => {
    assert.equal(statusAsks('openai'), 0, 'a voice that is not the pick is not checked');
    let release!: () => void; gate = new Promise<void>(r => { release = r; });
    await click('[data-tai-mode-option="openai-live"]');
    assert.equal(readiness('openai-live'), 'checking');
    assert.equal(consent('openai-live').textContent, READINESS_COPY.checking, 'the standing line reads the checking words');
    assert.doesNotMatch(panel('openai-live').textContent!, /Unavailable/);
    assert.ok(startBlocked(), 'no Start before the answer');
    gate = null; await act(async () => { release(); });
    await ready('openai-live', 'the first pick');
    const answered = statusAsks('openai');
    assert.equal(answered, 1, 'the click and the pick together ask once');
    for (let i = 0; i < 3; i++) await active(true);                                   // re-renders
    await act(async () => { await loadVault(); }); await settle();                    // LocAI Vault read again, nothing new
    await act(async () => { saveRealtimePrefs({ voices: false }); }); await settle();
    await act(async () => { saveRealtimePrefs({ voices: true }); }); await settle();
    await ready('openai-live', 'still ready');
    assert.equal(statusAsks('openai'), answered, `answered once, no further status request (${answered} for the pick)`);
  });
});

finishEvidenceSuite('v6.8.8.13 Gate Z.0.3 — GPT Live is ready on the first pick (the launcher\'s own status routes; no provider, session or Mac claim)');
