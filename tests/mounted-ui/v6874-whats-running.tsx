// v6.8.7.4 Gate 5 — Health's "What's running" card and its "Let TAI see which apps are running" setting. $0, no model.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { InsightsHealth } from '../../src/components/insights/InsightsHealth';
import { bytesWords } from '../../src/components/insights/WhatsRunning';
import { setStandingTransportForTests, type MacApp, type MacReading, type StandingPrefs } from '../../src/utils/tai/standing/client';
import type { InsightsSummary } from '../../src/utils/tai/insights/client';
import type { InsightsTabProps } from '../../src/components/insights/types';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: 'v6874.g5_whats_running', evidence: 'production-mount' as const };
const settle = (ms = 30) => new Promise(r => setTimeout(r, ms));
const GB = 1e9;

const app = (name: string, bytes: number, percent: number, ours = false): MacApp => ({ name, bytes, percent, processes: 1, ours, protected: false });
const NAMES = ['Photoshopper', 'Chatterbox', 'MailThing', 'Browsy', 'Slidez', 'SeventhApp'];
const reading = (seeApps: boolean): MacReading => ({
  at: Date.now(), ms: 40, seeApps, memoryPressure: 'warning', thermalState: 'fair', lowPowerMode: false, totalMemBytes: 32 * GB, availableMemBytes: 6 * GB,
  swapUsedBytes: 3.1 * GB, swapTotalBytes: 8 * GB, freeDiskBytes: 640e6, power: { source: 'battery', batteryPercent: 81, charging: false }, appsCounted: 6,
  topByMemory: seeApps ? [app('LocAI Qwen', 6.2 * GB, 3, true), ...NAMES.map((n, i) => app(n, (4 - i * 0.5) * GB, 10 - i))] : [],
  topByCpu: seeApps ? [app('Browsy', 1 * GB, 41), app('LocAI Voice', 2e8, 22, true), app('Chatterbox', 1e9, 9), app('MailThing', 1e9, 5), app('Slidez', 1e9, 3), app('SeventhApp', 1e9, 1)] : [],
  ...(seeApps ? {} : { appsHidden: 'off' }),
});

let prefs: StandingPrefs = { seeApps: true, speakUp: 'important' };
let readFails = false; const posts: unknown[] = []; let reads = 0;
setStandingTransportForTests((async (url: string, init?: RequestInit) => {
  const path = String(url).replace('/launcher/tai/standing/', '');
  const ok = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => b }) as Response;
  if (path === 'mac') { reads++; return readFails ? ok({ error: 'no' }, 500) : ok(reading(prefs.seeApps)); }
  if (path === 'prefs') { if (init?.method === 'POST') { const patch = JSON.parse(String(init.body)); posts.push(patch); prefs = { ...prefs, ...patch }; } return ok(prefs); }
  return ok({}, 404);
}) as typeof fetch);
// Everything else Health reads answers "not available"; only the standing routes matter here.
globalThis.fetch = (async () => ({ ok: false, status: 404, json: async () => ({}) }) as Response) as typeof fetch;

const empty = { turns: 0, lastUsed: null, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [] };
const summary = { generatedAt: Date.now(), range: '7d', since: Date.now() - 7 * 86_400_000, turns: 0, retentionDays: 30, models: { apple: empty, qwen: empty },
  routing: { apple: 0, appleAssisted: 0, qwen: 0, web: 0, cloud: 0, none: 0 }, skills: [], lastCheckup: null, hardware: [] } as unknown as InsightsSummary;
const props: InsightsTabProps = { summary, error: null, reload: () => undefined, model: 'both', range: '7d', visible: true, open: () => undefined };
const mount = async () => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(<InsightsHealth {...props} />); await settle(60); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const q = (h: Element, sel: string) => h.querySelector(sel) as HTMLElement | null;
const qa = (h: Element, sel: string) => [...h.querySelectorAll(sel)] as HTMLElement[];
const click = async (el: Element | null) => { assert.ok(el); await act(async () => { (el as HTMLElement).click(); await settle(40); }); };

await provesAsync({ ...C, id: 'v6874.g5.whats_running_names_when_allowed', sourceRef: 'InsightsHealth → WhatsRunning → standing/client.macReading' }, async () => {
  assert.equal(bytesWords(3.1 * GB), '3.1 GB'); assert.equal(bytesWords(640e6), '640 MB');
  prefs = { seeApps: true, speakUp: 'important' }; readFails = false; reads = 0;
  const m = await mount();
  try {
    const card = q(m.host, '[data-wr-card]')!; assert.ok(card);
    assert.equal(reads, 1, 'one read when shown, no timer');
    assert.match(q(card, '[data-wr-measure="swap"]')!.textContent!, /3\.1 GB/); assert.match(q(card, '[data-wr-measure="disk"]')!.textContent!, /640 MB/);
    assert.match(q(card, '[data-wr-measure="power"]')!.textContent!, /Battery 81%/); assert.match(q(card, '[data-wr-measure="heat"]')!.textContent!, /Warm/); assert.match(q(card, '[data-wr-measure="memory"]')!.textContent!, /Tight/);
    const mem = qa(card, '[data-wr-app="mem"]'), cpu = qa(card, '[data-wr-app="cpu"]');
    assert.equal(mem.length, 5); assert.equal(cpu.length, 5);
    assert.match(mem[0]!.textContent!, /LocAI Qwen.*part of LocAI.*6\.2 GB/); assert.doesNotMatch(mem[1]!.textContent!, /part of LocAI/);
    assert.match(cpu[0]!.textContent!, /Browsy.*41%/); assert.match(cpu[1]!.textContent!, /LocAI Voice.*part of LocAI.*22%/);
    assert.doesNotMatch(card.textContent!, /SeventhApp/, 'only the top five');
    assert.match(card.textContent!, /Read on this Mac only\. Nothing here leaves this Mac\./);
    await click(q(card, '[data-wr-again]')); assert.equal(reads, 2, 'Read again reads once more');
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6874.g5.whats_running_toggle_hides_names', sourceRef: 'WhatsRunning Toggle → standingPrefsSave({ seeApps })' }, async () => {
  prefs = { seeApps: true, speakUp: 'important' }; posts.length = 0;
  const m = await mount();
  try {
    const sw = q(m.host, '[data-wr-see-apps]')!;
    assert.equal(sw.getAttribute('role'), 'switch'); assert.equal(sw.getAttribute('aria-checked'), 'true');
    assert.match(m.host.textContent!, /TIA can name the apps using the most memory and processor, and offer to quit one \(she always asks first\)\./);
    await click(sw);
    assert.deepEqual(posts, [{ seeApps: false }]);
    assert.equal(q(m.host, '[data-wr-see-apps]')!.getAttribute('aria-checked'), 'false');
    const text = q(m.host, '[data-wr-card]')!.textContent!;
    for (const n of NAMES) assert.ok(!m.host.textContent!.includes(n), `${n} is not shown anywhere`);
    for (const n of ['LocAI Qwen', 'LocAI Voice']) assert.ok(!text.includes(n), `${n} is not in the card`);
    assert.equal(qa(m.host, '[data-wr-app]').length, 0);
    assert.match(text, /App names are hidden \(Let TIA see which apps are running is off\)\./);
    assert.match(text, /Swap in use/, 'the numbers still show');
  } finally { await m.unmount(); }
  prefs = { seeApps: false, speakUp: 'important' };
  const off = await mount();
  try { assert.equal(q(off.host, '[data-wr-see-apps]')!.getAttribute('aria-checked'), 'false', 'reflects the saved choice'); assert.equal(qa(off.host, '[data-wr-app]').length, 0); } finally { await off.unmount(); }
});

await provesAsync({ ...C, id: 'v6874.g5.whats_running_read_fails_plainly', sourceRef: 'WhatsRunning error line and Read again' }, async () => {
  prefs = { seeApps: true, speakUp: 'important' }; readFails = true;
  const m = await mount();
  try {
    const card = q(m.host, '[data-wr-card]')!;
    assert.match(card.textContent!, /Couldn’t read this Mac just now\./); assert.ok(q(card, '[data-wr-again]'));
    readFails = false; await click(q(card, '[data-wr-again]'));
    assert.doesNotMatch(q(m.host, '[data-wr-card]')!.textContent!, /Couldn’t read/); assert.match(q(m.host, '[data-wr-card]')!.textContent!, /Chatterbox/);
  } finally { await m.unmount(); }
});

setStandingTransportForTests(null);
finishEvidenceSuite('v6.8.7.4 Gate 5 — What’s running on Health');
