// v6.8.8.12 session 2B (A2): the page tests/mounted-ui/v68812-s2b-squad-layout.tsx opens in headless Chrome (./run.mjs): the real Squad
// page on Models & Roles with the app's own stylesheet, beside a settings rail, inside the ancestors the app gives it. Every provider
// is "connected" with a made-up key; nothing reaches a network.
import '../../../src/index.css';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { useState } from 'react';
import { HubAccountPage } from '../../../src/components/HubAccount';
import { modelRoster } from '../../../src/utils/hubRoster';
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
  flushSync(() => createRoot($('#root')!).render(<Page />));
  await until(() => $$('[data-party-slot]').length === 6 && $$('[data-squad-model]').length > 5, `the party and the bench (${$$('[data-party-slot]').length} slots, ${$$('[data-squad-model]').length} models)`);
  await wait(150);
  const main = $('main')!, over = (sel: string) => $$(sel).filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.dataset.partySlot ?? e.dataset.squadModel ?? sel);
  const cols = (sel: string) => new Set($$(sel).map(e => Math.round(e.getBoundingClientRect().left))).size;
  return { overflow: Math.max(main.scrollWidth - main.clientWidth, document.documentElement.scrollWidth - innerWidth), slotColumns: cols('[data-party-slot]'), slotOverflow: over('[data-party-slot]'), front: $$('[data-squad-front] [data-squad-model]').length,
    legacyOpen: $$('[data-squad-legacy] [data-squad-model]').length, tileOverflow: over('[data-squad-model]'), benchColumns: cols('[data-squad-front] [data-squad-model]'), partyTop: Math.round($('[data-squad-party]')!.getBoundingClientRect().top), sheet: !!$('[data-rail] [data-character-sheet]'),
    skill: Object.fromEntries(['proven', 'documented', 'unsupported', 'unknown'].map(k => [k, getComputedStyle($(`.sq-key .is-${k}`)!).color])), scheme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light' };
}
(window as unknown as { nmLayout: unknown }).nmLayout = { run };
