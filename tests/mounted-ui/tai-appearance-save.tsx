// v6.8.5.1 #57 — Save appearance, mounted in the real Test Lab with the real launcher route and store (temporary folder).
// The owner tunes TAI's look, presses Save appearance beside the controls, and after a restart (module memory reset,
// remount) TAI comes back looking the same without Test Lab contacting anything as it renders. A failed save says so and
// changes nothing. With no browser copy (site data cleared), TAI Tuning → Appearance reads the file and restores it, and
// can step back to the previous save. Only the owner's choices are saved: no mode, session or adaptive state.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TestLab } from '../../src/pages/TestLab';
import { BannerSlot } from '../../src/components/TipsSlot';
import { __resetTaiSessionForTests } from '../../src/components/tai/TaiCompanion';
import { HORIZON_DEFAULTS } from '../../src/components/tai/horizon/horizonBus';
import { idbPutStrict } from '../../src/utils/idb';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

// ── the real launcher answers the appearance route; everything else is a stopped launcher ──
const dir = mkdtempSync(join(tmpdir(), 'locai-appearance-mounted-'));
const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_NATIVE_FIXTURE: '1', LOCAI_TAI_PREFERENCES_DIR: dir } as Record<string, string>)[k], platform: 'linux' });
const server = createServer(async (req, res) => { const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(new URL(req.url || '/', 'http://127.0.0.1'), req, json, res))) json(404, {}); });
await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
const port = (server.address() as { port: number }).port;
const appearanceCalls: Array<{ method: string; body?: Record<string, any> }> = [];
let failSaves = false;
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input); assert.ok(url.startsWith('/launcher/'), `no provider endpoint: ${url}`);
  const path = url.replace(/^\/launcher/, '').split('?')[0];
  if (path === '/tai/preferences/appearance') {
    appearanceCalls.push({ method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (failSaves && init?.method === 'POST') return Response.json({ error: 'LocAI could not write .locai/tai/preferences (disk full)' }, { status: 503 });
    return realFetch(`http://127.0.0.1:${port}${path}`, init);
  }
  return Response.json({ state: 'stopped', configured: { pythonExists: true, modelExists: true } });
}) as typeof fetch;
const g = globalThis as { getComputedStyle?: (el: Element) => unknown };
if (typeof g.getComputedStyle !== 'function') g.getComputedStyle = (el: Element) => ({ display: (el as HTMLElement).closest?.('[hidden]') ? 'none' : 'block', visibility: 'visible', getPropertyValue: () => '' });

const settle = async (ms = 80) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const props = (el: Element) => (el as unknown as Record<string, any>)[Object.keys(el).find(k => k.startsWith('__reactProps'))!];
let host!: HTMLDivElement, rail!: HTMLDivElement, usage!: HTMLDivElement, root!: ReturnType<typeof createRoot>;
async function launch() {
  host = document.createElement('div'); rail = document.createElement('div'); usage = document.createElement('div'); document.body.append(host, rail, usage);
  root = createRoot(host);
  await act(async () => root.render(<><BannerSlot /><TestLab active settingsRailEl={rail} usageRailEl={usage} onNavigate={async () => { throw Error('No automatic navigation'); }} /></>)); await settle();
  // v6.8.8.10 s5 (Gate A): the graphics controls live in the stage's Visuals drawer (portalled to the shell, opened from the readout's handle).
  if (!document.querySelector('[data-taui-drawer]')) { await act(async () => (host.querySelector('[data-taui-drawer-handle]') as HTMLButtonElement).click()); await settle(40); }
}
async function restart() { await act(async () => root.unmount()); host.remove(); rail.remove(); usage.remove(); __resetTaiSessionForTests(); await launch(); }
// v6.8.8.3 G2b: Photon ring and the other advanced sliders sit in the "Advanced horizon tuning" pill's popover (on the app shell, mounted only while open).
const openAdvanced = async () => { if (!document.querySelector('.ui-detail-popover label.tai-range')) await act(async () => (document.querySelector('[data-taui-drawer] .tai-horizon-advanced .ui-detail-pill') as HTMLButtonElement).click()); await settle(40); };
const range = (label: string) => [...document.querySelectorAll('[data-taui-drawer] label.tai-range'), ...document.querySelectorAll('.ui-detail-popover label.tai-range')].find(n => n.querySelector('span')?.textContent === label)!.querySelector('input')!;
const setRange = async (label: string, value: number) => { await act(async () => props(range(label)).onChange({ target: { value: String(value) } })); await settle(20); };
const quality = (name: string) => [...document.querySelectorAll('[data-taui-drawer] [role="radiogroup"][aria-label="Render quality"] button')].find(b => b.textContent === name) as HTMLButtonElement;
const state = () => document.querySelector('[data-taui-drawer] [data-appearance-state]')!;
const save = async () => { await act(async () => (document.querySelector('[data-taui-drawer] [data-tai-appearance-save] button') as HTMLButtonElement).click()); await settle(150); };
const copy = () => localStorage.getItem('locai.tai.appearance.v1');

await provesAsync({ claim: ['v6851.saved_appearance'], id: 'v6851.e.save_appearance_survives_a_restart_without_render_time_requests', evidence: ['production-mount', 'production-callsite'], sourceRef: 'TaiCompanion Save appearance → TestLab onSave → saveAppearance → launcher /tai/preferences/appearance → createAppearanceStore; restart → cachedAppearance → TaiCompanion restore' }, async () => {
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  localStorage.removeItem('locai.tai.appearance.v1');
  await launch();
  try {
    assert.equal(appearanceCalls.length, 0, 'rendering Test Lab asks nothing');
    assert.equal(state().getAttribute('data-appearance-state'), 'none'); assert.match(state().textContent!, /Not saved yet/);
    await setRange('Volatility', 20); await save();
    await setRange('Volatility', 37); await act(async () => quality('Low').click()); await setRange('Horizon intensity', 130); await openAdvanced(); await setRange('Photon ring', 40);
    assert.equal(state().getAttribute('data-appearance-state'), 'unsaved');
    await save();
    assert.equal(state().getAttribute('data-appearance-state'), 'saved', state().textContent!);
    const sent = appearanceCalls.filter(c => c.method === 'POST').at(-1)!.body!;
    assert.deepEqual(Object.keys(sent.appearance).sort(), ['calm', 'horizon', 'quality', 'volatility'], 'the owner\'s look only');
    assert.deepEqual(Object.keys(sent.appearance.horizon).sort(), Object.keys(HORIZON_DEFAULTS).sort());
    assert.equal(sent.appearance.quality, 'low'); assert.equal(sent.appearance.volatility, 0.37); assert.equal(sent.appearance.horizon.intensity, 1.3); assert.equal(sent.appearance.horizon.ring, 0.4);
    const file = JSON.parse(readFileSync(join(dir, 'appearance.json'), 'utf8'));
    assert.equal(file.schema, 'locai-tai-appearance/1'); assert.equal(file.appearance.volatility, 0.37); assert.equal(file.appVersion, sent.appVersion);
    assert.ok(copy(), 'this browser keeps a copy of the saved file');
    // Restart: module memory gone, page remounted.
    const before = appearanceCalls.length;
    await restart();
    assert.equal(appearanceCalls.length, before, 'restoring on launch asks nothing');
    assert.equal(range('Volatility').getAttribute('value'), '37'); assert.equal(quality('Low').getAttribute('aria-checked'), 'true');
    await openAdvanced(); assert.equal(range('Horizon intensity').getAttribute('value'), '130'); assert.equal(range('Photon ring').getAttribute('value'), '40');
    assert.equal(state().getAttribute('data-appearance-state'), 'saved');
    // A failed save says so and changes nothing.
    failSaves = true; const copyBefore = copy(), fileBefore = readFileSync(join(dir, 'appearance.json'), 'utf8');
    await setRange('Volatility', 90); await save();
    const alert = document.querySelector('[data-taui-drawer] [data-tai-appearance-save] [role="alert"]');
    assert.ok(alert, 'a failure is shown as a failure'); assert.match(alert!.textContent!, /Not saved: .*disk full/);
    assert.equal(copy(), copyBefore); assert.equal(readFileSync(join(dir, 'appearance.json'), 'utf8'), fileBefore);
    failSaves = false;
  } finally { await act(async () => root.unmount()); host.remove(); rail.remove(); usage.remove(); }
});

await provesAsync({ claim: ['v6851.saved_appearance'], id: 'v6851.e.tuning_appearance_restores_from_the_file_and_steps_back', evidence: ['production-mount', 'production-callsite'], sourceRef: 'TaiCompanion graphics fold → SavedAppearanceFold → TaiAppearancePanel → readSavedAppearance / restorePreviousAppearance → cacheAppearance → TaiCompanion restore (hidden stage, same TAI)' }, async () => {
  localStorage.removeItem('locai.tai.appearance.v1');   // site data cleared, or a different port
  __resetTaiSessionForTests(); await launch();
  try {
    assert.equal(range('Volatility').getAttribute('value'), '55', 'no browser copy: the default look');
    // v6.8.6.3 Gate C (R-14): saved appearances moved from TAI Tuning → Appearance into the TAI Companion's graphics fold.
    // The file view is not mounted (and reads nothing) until the owner opens "Saved appearance".
    assert.equal(document.querySelector('[data-tai-appearance-panel]'), null, 'closed pill: nothing read');
    const fold = document.querySelector('[data-taui-drawer] [data-taui-visual-controls] [data-tai-saved-appearance]') as HTMLElement;   // v6.8.8.3 G2b: a DetailPill (a pill and a popover mounted only while open)
    assert.ok(fold, 'Saved appearance sits in the Visuals drawer graphics controls');
    await act(async () => (fold.querySelector('.ui-detail-pill') as HTMLButtonElement).click()); await settle(200);
    const panel = document.querySelector('[data-tai-appearance-panel]')!;
    assert.match(panel.querySelector('[data-appearance-file]')!.textContent!, /^Saved /);
    assert.equal(panel.querySelector('[data-appearance-copy]')!.getAttribute('data-appearance-copy'), 'copy', 'the copy was brought up to date');
    assert.equal(range('Volatility').getAttribute('value'), '37', 'and TAI uses the saved look again');
    const restore = [...panel.querySelectorAll('button')].find(b => b.textContent === 'Restore previous save') as HTMLButtonElement;
    assert.ok(restore && !restore.disabled);
    await act(async () => restore.click()); await settle(200);
    assert.equal(range('Volatility').getAttribute('value'), '20', 'one step back');
    assert.equal(JSON.parse(readFileSync(join(dir, 'appearance.json'), 'utf8')).appearance.volatility, 0.2);
  } finally { await act(async () => root.unmount()); host.remove(); rail.remove(); usage.remove(); await tai.native.shutdown(); await new Promise<void>(r => server.close(() => r())); }
});

finishEvidenceSuite('v6.8.5.1 #57 — Save appearance mounted in Test Lab with the real launcher store (temporary folder; no WebGL pixels or Mac restart claimed)');
