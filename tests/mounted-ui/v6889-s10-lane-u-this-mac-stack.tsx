// v6.8.8.9 session 10 (Z1, Z2), rewritten for v6.8.8.11 session 5 (Gate C2: four rooms), mounted: TIA › Abilities, the real TaiCapabilitiesWorkspace. Z2 (PLAN session 6: "The Mac
// commands card joins the stacked cards"): opened at This Mac by its tab, the Mac commands card is one of the cards of This Mac's
// own card grid, the same shared Card as its neighbours, in no other card, and a card like them: its title line with a chip, its
// line, one row of pills (no list of setting rows, no two-way choice per kind). Z1: Controls has a root name of its own (not the
// side rail's `tai-controls`) and its sections in the board's order (readouts, TIA on this Mac, the brain in the seat, cloud and
// paid brains). A stand-in launcher answers an empty consent list and 404; no Mac, no model, no network, no clock of today. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiCapabilitiesWorkspace } from '../../src/components/TaiCapabilitiesWorkspace';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS, loadCloudPrefs, saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import { resetCommandKindsForTests } from '../../src/utils/tai/router/commandRead';
import { ALL_READ_KINDS } from '../../src/utils/tai/router/commandRead';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = (ms = 60) => new Promise(r => setTimeout(r, ms));
const answer = async (url: RequestInfo | URL) => {
  const path = String(url).replace(/^\/launcher/, '');
  if (path === '/tai/native/consent') return new Response(JSON.stringify({ capabilities: [], log: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  return new Response('{}', { status: 404, headers: { 'Content-Type': 'application/json' } });
};
setNativeTransportForTests(answer as typeof fetch);
globalThis.fetch = answer as typeof fetch;
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
const inputs = (): ResolverInputs => ({ asOf: 1_900_000_000_000, native: { apps: { senses: { state: 'ready', modules: [
  mod('apps', { operations: ['open', 'find', 'openURL', 'browsers'] }), mod('media', { operations: ['control', 'play'] }), mod('shortcuts', { operations: ['list', 'run'] }), mod('spotlight', { operations: ['search'] })] } } } as never,
  consent: { capabilities: [] } as never, shortcuts: loadShortcutPrefs(), cloud: loadCloudPrefs(), reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': true, 'TAI ChatGPT': false }, navigator: true });
const fresh = () => { resetShortcutPrefsForTests(); resetCommandKindsForTests(); resetDispatcherForTests(); setDispatchInputsForTests(inputs); saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS }); };

const q = (sel: string, within: ParentNode) => within.querySelector(sel) as HTMLElement | null, qa = (sel: string, within: ParentNode) => [...within.querySelectorAll(sel)] as HTMLElement[];
const mount = async () => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(<TaiCapabilitiesWorkspace />); await settle(120); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const click = async (el: Element | null) => { assert.ok(el, 'the control is there'); await act(async () => { (el as HTMLElement).click(); await settle(120); }); await act(async () => { await settle(120); }); };

await provesAsync({ ...C, id: 'v6889.s10.z2.the_mac_commands_card_is_one_of_the_advanced_stacked_cards_the_same_card_as_its_neighbours_and_in_no_other_card', sourceRef: 'TaiCapabilitiesView (Automations & Retention › Advanced: CardGrid of Let TIA decide, MacCommandPills, MusicLibraryPill, DeepFallbackCard); MacCommandPills.tsx' }, async () => {
  fresh(); const m = await mount();
  try {
    // v6.8.8.11 s5 (Gate C2, rule 19): the card moved from This Mac to Advanced, under Automations & Retention
    await click(q('[role="tab"][data-tab="automations"]', m.host)); await click(q('[data-tai-advanced-toggle]', m.host));
    const section = q('[data-tai-ability-group="advanced"]', m.host); assert.ok(section, 'Advanced is open');
    const grid = q(':scope > .ui-card-grid', section!); assert.ok(grid, "Advanced's card grid");
    const card = q('[data-tai-mac-command-pills]', m.host); assert.ok(card, 'the Mac commands card is there');
    assert.equal(card!.parentElement, grid, 'it is a card of that grid, the stack its neighbours are in');
    assert.equal(card!.parentElement!.closest('.ui-card'), null, 'in no other card');
    assert.equal(qa('.ui-card', card!).length, 0, 'no card in it');
    const cards = [...grid!.children] as HTMLElement[];
    assert.ok(cards.length >= 3, `it has its neighbours (${cards.length})`);
    const shared = ['ui-surface', 'ui-surface--1', 'ui-card'];
    assert.deepEqual(cards.filter(c => !shared.every(k => c.classList.contains(k))).map(c => c.className), [], 'every one is the same shared Card at the same level');
    for (const sel of ['[data-tai-music-library-pill]', '[data-tai-let-tai-decide]']) assert.equal(q(sel, m.host)?.parentElement, grid, `${sel} is in the same stack`);
    const head = q(':scope > .ui-card-head', card!); assert.ok(head && /Mac commands/.test(head.textContent!), 'its title line');
    assert.ok(q('[data-tai-mac-commands-chip]', head!), 'its chip on the title line');
    assert.ok(q(':scope > .ui-card-text', card!), 'its line under the title');
    assert.equal(q('.ui-list', card!), null, 'no list of setting rows'); assert.equal(qa('[role="radiogroup"], [role="radio"]', card!).length, 0, 'no two-way choice per kind');
    const pills = qa('[data-tai-mac-kind]', card!); assert.equal(pills.length, ALL_READ_KINDS.length, 'a pill per kind');
    assert.ok(pills.every(p => p.parentElement === pills[0]!.parentElement && p.tagName === 'BUTTON' && p.classList.contains('ui-chip')), 'one row of the shared chip pills');
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6889.s10.z1.controls_has_a_root_name_of_its_own_and_its_sections_in_the_boards_order', sourceRef: 'TaiControls.tsx (tai-controls-page; tai-controls-masters); 96-v6889-tai-controls.css' }, async () => {
  fresh(); const m = await mount();
  try {
    const page = q('[data-tai-controls]', m.host); assert.ok(page, 'Abilities opens on Overview');
    assert.ok(page!.classList.contains('tai-controls-page'), `its own root name (${page!.className})`);
    assert.ok(!page!.classList.contains('tai-controls'), "not the side rail's controls name, whose rules shrink and centre its blocks");
    const blocks = [...page!.children].map(c => c.getAttribute('data-tai-controls-group') ?? (c.hasAttribute('data-tai-controls-readouts') ? 'readouts' : c.hasAttribute('data-tai-always-asks') ? 'always' : 'other'));
    assert.deepEqual(blocks.filter(b => b !== 'other'), ['readouts', 'masters', 'always'], "the board's order");
    assert.equal(qa('[data-tai-controls-readouts] [data-tai-readout]', page!).length, 4, 'four readouts in the one strip');
    assert.ok(q('[data-tai-controls-group="masters"]', page!)!.classList.contains('tai-controls-masters'));
    assert.equal(qa('[data-tai-controls-group="masters"] > .ui-card-grid > [data-tai-control-master]', page!).length, 9, 'the nine masters in one grid');
  } finally { await m.unmount(); }
});

finishEvidenceSuite('v6.8.8.9 session 10 (Z1, Z2) — Abilities: Overview has its own root and order; the Mac commands card is one of the stacked cards');
