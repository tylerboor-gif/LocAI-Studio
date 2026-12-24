// v6.8.8.12 session 2B (A2): the page tests/mounted-ui/v68812-s2b-squad-layout.tsx opens in headless Chrome (./run.mjs): the real Squad
// page on Models & Roles with the app's own stylesheet, beside a settings rail, inside the ancestors the app gives it. Every provider
// is "connected" with a made-up key; nothing reaches a network.
import '../../../src/index.css';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { useState } from 'react';
import { HubAccountPage } from '../../../src/components/HubAccount';
import { modelRoster } from '../../../src/utils/hubRoster';
import { ensurePresetsLoaded, saveRolePreset } from '../../../src/utils/hub';
import { idbPut } from '../../../src/utils/idb';
import { PROVIDER_CONNECTIONS } from '../../../src/utils/providerConnections';

globalThis.fetch = (async () => new Response('{}', { headers: { 'Content-Type': 'application/json' } })) as typeof fetch;
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const until = async (ok: () => unknown, what: string) => { const end = Date.now() + 10_000; while (!ok()) { if (Date.now() > end) throw new Error(`${what} did not show; the page says: ${document.body.textContent?.slice(0, 300)}`); await wait(20); } };
const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as T | null;
const $$ = (s: string) => Array.from(document.querySelectorAll<HTMLElement>(s));

const SPEAKER: Record<string, string> = { openai: 'gpt' };
const catalogs: Record<string, Array<{ id: string; label: string }>> = {};
for (const m of modelRoster() as unknown as Array<{ provider: string; model: string; label: string; surfaces: string[] }>) if (m.surfaces.includes('squad')) (catalogs[SPEAKER[m.provider] ?? m.provider] ??= []).push({ id: m.model, label: m.label });
const connections = PROVIDER_CONNECTIONS.map(c => ({ ...c, connected: true, credentialPresent: true, configComplete: true, configValues: {} }));

function Page() {
  const [rail, setRail] = useState<HTMLDivElement | null>(null);
  return (
    <div className="app-shell" data-ui="studio" data-space="hub" data-page="hub-account" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 320px' }}>
      <main className="main-content scrollbar-thin" style={{ height: '100vh', boxSizing: 'border-box', minWidth: 0 }}>
        <div data-page-mount="hub-account" style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, minWidth: 0, width: '100%' }}>
          <HubAccountPage active connections={connections as never} catalogs={catalogs as never} settingsRailEl={rail} onStartJob={() => undefined} />
        </div>
      </main>
      <aside ref={setRail} data-rail style={{ height: '100vh', overflow: 'auto', padding: 14, boxSizing: 'border-box', background: 'var(--bg2)' }} />
    </div>);
}
async function run() {
  /* Every view starts from the same Squad: over DevTools (the CI Mac) all views share one browser profile, so what the view before
     saved (his own role, the model it equipped) would still be here. */
  localStorage.clear(); await idbPut('hub:presets', '{}');
  flushSync(() => createRoot($('#root')!).render(<Page />));
  await until(() => $$('[data-party-slot]').length === 6 && $$('[data-squad-model]').length > 5, `the party and the bench (${$$('[data-party-slot]').length} slots, ${$$('[data-squad-model]').length} models)`);
  await wait(150);
  /* How each state of the key looks, and its text's contrast over what is really behind it (the colours painted in order on a canvas). */
  const paint = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  const lum = () => { const [r, g, b] = [...paint.getImageData(0, 0, 1, 1).data].map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!; };
  const look = (e: HTMLElement) => {
    const chain: HTMLElement[] = []; for (let x: HTMLElement | null = e; x; x = x.parentElement) chain.unshift(x);
    paint.fillStyle = matchMedia('(prefers-color-scheme: dark)').matches ? '#000' : '#fff'; paint.fillRect(0, 0, 1, 1);
    for (const x of chain) { paint.fillStyle = getComputedStyle(x).backgroundColor; paint.fillRect(0, 0, 1, 1); }
    const back = lum(), css = getComputedStyle(e); paint.fillStyle = css.color; paint.globalAlpha = Number(css.opacity); paint.fillRect(0, 0, 1, 1); paint.globalAlpha = 1; const ink = lum();
    return { color: css.color, line: css.textDecorationLine, border: css.borderTopStyle, contrast: (Math.max(ink, back) + 0.05) / (Math.min(ink, back) + 0.05) };
  };
  const main = $('main')!, over = (sel: string) => $$(sel).filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.dataset.partySlot ?? e.dataset.squadModel ?? sel);
  const cols = (sel: string) => new Set($$(sel).map(e => Math.round(e.getBoundingClientRect().left))).size;
  const before = { overflow: Math.max(main.scrollWidth - main.clientWidth, document.documentElement.scrollWidth - innerWidth), slotColumns: cols('[data-party-slot]'), slotOverflow: over('[data-party-slot]'), front: $$('[data-squad-front] [data-squad-model]').length,
    legacyOpen: $$('[data-squad-legacy] [data-squad-model]').length, tileOverflow: over('[data-squad-model]'), benchColumns: cols('[data-squad-front] [data-squad-model]'), partyTop: Math.round($('[data-squad-party]')!.getBoundingClientRect().top), sheet: !!$('[data-rail] [data-character-sheet]'),
    skill: Object.fromEntries(['proven', 'documented', 'unsupported', 'unknown'].map(k => [k, look($(`.sq-key .is-${k}`)!)])), ink: getComputedStyle(main).color, scheme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light' };
  /* v6.8.8.12 s3 (B1): a role of his own beside the six, and the seat he clicked taking the next model he clicks. */
  await ensurePresetsLoaded();
  flushSync(() => saveRolePreset({ name: 'Product Manager', icon: '◈', kind: 'worker', provider: 'anthropic', model: 'claude-sonnet-5-5', ceilingUsd: 1, canWrite: false, tools: {}, brief: 'You keep the job to what was asked.' }));
  await until(() => $$('[data-party-slot]').length === 7, 'his own role');
  const slot = () => $('[data-party-slot="implementer"]')!, modelIn = () => slot().querySelector<HTMLElement>('[data-slot-model]')!.dataset.slotModel, had = modelIn();
  const at = slot().getBoundingClientRect(), hit = document.elementFromPoint(at.left + 24, at.bottom - 60)?.closest<HTMLElement>('[data-equip-slot]');
  flushSync(() => hit?.click());
  await until(() => $('[data-equip-banner]'), 'the banner');
  const can = $$('[data-equip="can"]'), found = { hit: hit?.dataset.equipSlot, can: can.length, worn: $$('[data-equip="worn"]').length, words: can[0]?.querySelector('.sq-equip')?.textContent ?? '' };
  const next = can.find(c => !c.hasAttribute('data-legacy'))!, wanted = next.dataset.squadModel;
  main.scrollTop = 900; await wait(60);
  const bannerTop = Math.round($('[data-equip-banner]')!.getBoundingClientRect().top - main.getBoundingClientRect().top);
  main.scrollTop = 0;
  flushSync(() => next.click());
  await wait(60);
  const equip = { ...found, bannerTop, had, now: modelIn(), wanted, fresh: slot().className.includes('is-fresh'), overflow: Math.max(main.scrollWidth - main.clientWidth, document.documentElement.scrollWidth - innerWidth), slotOverflow: over('[data-party-slot]'), presetsHidden: $('[data-preset-slots]')!.offsetParent === null };
  return { ...before, equip };
}
(window as unknown as { nmLayout: unknown }).nmLayout = { run };
