// v6.4.4.1 focused recovery contracts. Source-level and pure-state checks only:
// no browser automation, network access, or provider calls.
import { existsSync, readFileSync } from 'node:fs';
import {
  EMPTY_DESTINATION_MEMORY, rememberVisit, resolveDestinationProviders,
} from '../src/utils/destinationMemory';
import { providerSurfacesFor } from '../src/utils/providerSurfaces';

let passed = 0;
const test = (name: string, fn: () => void) => {
  try { fn(); passed += 1; console.log(`PASS ${name}`); }
  catch (e) { console.error(`FAIL ${name}\n  ${e instanceof Error ? e.message : String(e)}`); process.exitCode = 1; }
};
const assert = (ok: unknown, message: string) => { if (!ok) throw new Error(message); };
const equal = (a: unknown, b: unknown, message: string) => assert(JSON.stringify(a) === JSON.stringify(b), `${message}: got ${JSON.stringify(a)}`);
const uncommented = (path: string) => readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

test('new-provider Generate controls use the stable composer portal, not an external publish loop', () => {
  assert(!existsSync('src/utils/generateRail.tsx'), 'the duplicate external rail store is removed');
  const shell = uncommented('src/components/CloudStudio.tsx');
  assert(!/useGenerateRail|railKey/.test(shell), 'CloudStudio performs no rail state publication');
  const app = readFileSync('src/App.tsx', 'utf8');
  const dualStart = app.indexOf('const dualControlPage');
  const dual = app.slice(dualStart, app.indexOf('].includes(page)', dualStart));
  for (const route of ['zai-image', 'zai-video', 'alibaba-image', 'alibaba-video']) {
    assert(dual.includes(`'${route}'`), `${route} opts into the mature controls portal`);
  }
  const bar = readFileSync('src/components/FloatingCommandBar.tsx', 'utf8');
  assert(/useControlsSlot\(hostRef\)/.test(bar) && /createPortal\(/.test(bar), 'the existing page-keyed portal remains the one delivery path');
});

test('all four production routes resolve and mount their intended shared page', () => {
  const surfaces = providerSurfacesFor('generate', { zai: true, alibaba: true });
  equal(surfaces.find(s => s.id === 'zai')?.items.map(i => i.page), ['zai-image', 'zai-video'], 'Z.ai routes');
  equal(surfaces.find(s => s.id === 'alibaba')?.items.map(i => i.page), ['alibaba-image', 'alibaba-image-edit', 'alibaba-video'], 'Alibaba routes');
  const app = readFileSync('src/App.tsx', 'utf8');
  assert(/\(\['alibaba', 'zai'\] as const\)\.flatMap/.test(app), 'one production mount mapping owns all four');
  assert(/<ProviderImagePage/.test(app) && /<ProviderVideoPage/.test(app), 'both intended surfaces mount');
});

test('Generate, Interact, and Accounts keep independent topbar providers', () => {
  let memory = EMPTY_DESTINATION_MEMORY;
  memory = rememberVisit(memory, 'generate', 'xai', 'text-to-image');
  memory = rememberVisit(memory, 'interact', 'alibaba', 'alibaba-chat');
  memory = rememberVisit(memory, 'accounts', 'zai', 'zai-account');
  equal(resolveDestinationProviders(memory, 'projects', null), {
    generate: 'xai', interact: 'alibaba', accounts: 'zai',
  }, 'inactive destination identities are retained');
  equal(resolveDestinationProviders(memory, 'generate', 'gemini').generate, 'gemini', 'only the active destination uses its live provider');
  const bar = readFileSync('src/components/StudioTopBar.tsx', 'utf8');
  assert(/destinationProviders\[id\]/.test(bar), 'the production renderer consumes the per-destination map');
});

test('neutral Connections navigation cannot overwrite Account provider memory', () => {
  const memory = rememberVisit(EMPTY_DESTINATION_MEMORY, 'accounts', 'zai', 'zai-account');
  assert(rememberVisit(memory, 'accounts', null, 'connections') === memory, 'null provider is an idempotent no-op');
  const app = readFileSync('src/App.tsx', 'utf8');
  assert(/rememberVisit\(prev, activeDestination, providerForPage\(page\), page\)/.test(app), 'production records page ownership rather than the ambient space');
});

test('one physical rail width drives overlay, pinned rail, and reserved track', () => {
  const base = uncommented('src/styles/01-base.css');
  const rail = uncommented('src/styles/03-studio-chrome.css');
  const pinned = uncommented('src/styles/21-v6432.css');
  assert(/--settings-rail-w:\s*272px/.test(base), 'physical width authority exists');
  assert(/--rail-w:\s*var\(--settings-rail-w\)/.test(base), 'reserved width derives from it');
  assert(/grid-template-columns:\s*var\(--sidebar-w\) minmax\(0, 1fr\) var\(--rail-w\)/.test(base), 'center track can shrink without crossing the rail');
  assert(/\.srail-zone\s*\{[^}]*width:\s*var\(--settings-rail-w/.test(rail), 'overlay reads the authority');
  assert(/\.srail\s*\{[^}]*width:\s*100%/.test(rail), 'inner rail fills the zone');
  assert(/\.srail-zone\.pinned\s*\{[^}]*width:\s*var\(--settings-rail-w/.test(pinned), 'pinned rail reads the same authority');
});

test('a route with no rail does not leave a pinned overlay above the center canvas', () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  assert(/hide=\{uiMode === 'studio' && \(studioWelcome \|\| !showRail\)\}/.test(app), 'rail rendering and reservation share showRail');
  assert(/const showRail = page !== 'connections'/.test(app), 'Connections intentionally has no rail');
});

test('new-provider Account surfaces own the full remaining vertical area', () => {
  const css = readFileSync('src/styles/22-v644.css', 'utf8');
  const block = css.slice(css.indexOf('.app-shell:is([data-page="deepseek-account"'));
  for (const route of ['deepseek-account', 'zai-account', 'alibaba-account']) assert(block.includes(route), `${route} shares the rule`);
  assert(/padding-bottom:\s*0/.test(block), 'the unrelated floating-composer allowance is removed');
  assert(/overflow:\s*hidden/.test(block), 'the page delegates overflow to its existing internal scroller');
  assert(/\[data-page-mount\] > \.connections-page\s*\{[^}]*height:\s*100%[^}]*overflow-y:\s*auto/s.test(css), 'the existing bounded Account scroller remains');
});

test('the travelling sidebar marker is retired (v6.6.3.1 supersedes the v6.4.4 centring pin)', () => {
  const sidebar = readFileSync('src/components/StudioSidebar.tsx', 'utf8');
  assert(!/nav-marker|markerRef|getBoundingClientRect/.test(sidebar), 'no marker element or measurement remains');
  assert(/is-collapsed-active/.test(sidebar), 'a collapsed provider parent carries the stable active treatment');
});

test('Quick Ask is centered by the topbar with no inherited in-flow nudge', () => {
  const center = uncommented('src/styles/21-v6432.css');
  const quick = uncommented('src/styles/15-preview.css');
  assert(/\.topbar\s*\{\s*position:\s*relative/.test(center), 'topbar is the containing block');
  assert(/\.topbar-search-region\s*\{[^}]*left:\s*50%[^}]*translate\(-50%, -50%\)/s.test(center), 'region centers on both axes');
  const quickBlock = quick.slice(quick.indexOf('.quickask {'), quick.indexOf('.quickask-pill'));
  assert(!/margin-left|transform|left:/.test(quickBlock), 'the control carries no compensating offset');
});

test('v6.4.4 provider logic and visible shell contracts remain intact', () => {
  for (const file of ['src/pages/ProviderImage.tsx', 'src/pages/ProviderVideo.tsx']) {
    const src = readFileSync(file, 'utf8');
    assert(/boundedResult/.test(src), `${file} keeps bounded results`);
    assert(/accent=\{PROVIDER_TINT\[provider\]\}/.test(src), `${file} keeps provider loader accent`);
    assert(/outputUrl:/.test(src), `${file} keeps canonical history output`);
    assert(!/as unknown as HistoryEntry/.test(uncommented(file)), `${file} does not cast around history`);
  }
  const qwen = readFileSync('src/utils/alibaba.ts', 'utf8');
  const sync = qwen.slice(qwen.indexOf('export async function runQwenImage'), qwen.indexOf('export async function runWanVideo'));
  assert(!/X-DashScope-Async|awaitAlibabaJob|pollDashScopeTask/.test(sync), 'Qwen Image remains synchronous');
  assert(/parseQwenMultimodalImage/.test(sync), 'and keeps its direct parser');
});

console.log(`v6.4.4.1 recovery contracts: ${passed}/${passed + (process.exitCode ? 1 : 0)} reported ($0).`);
