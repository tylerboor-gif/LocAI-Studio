// v6.8.8.8 session 3, Gate C (C4), mounted: the Abilities page's This Mac group says in one line what runs at his word, the four
// everyday cards (open an app, music controls, play something you name, open a page or a search) show "On her own" until he
// sets a pill, a pill he sets stands and moves no other card, and a calendar event and a reminder keep their own review (no pill).
// A stand-in launcher with the apps and media modules ready; nothing reads today's date; no Mac, no model, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiCapabilitiesView, EVERYDAY_LINE } from '../../src/components/TaiCapabilitiesView';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setDispatchInputsForTests, resetDispatcherForTests, dispatchSnapshot } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS, loadCloudPrefs, saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import { APP_OPEN_CAPABILITY, MEDIA_CAPABILITY, MEDIA_PLAY_CAPABILITY, BROWSER_CAPABILITY } from '../../src/utils/tai/mac/commands';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = (ms = 60) => new Promise(r => setTimeout(r, ms));
setNativeTransportForTests((async (url: string) => {
  const path = String(url).replace(/^\/launcher/, '');
  if (path === '/tai/native/consent') return new Response(JSON.stringify({ capabilities: [], log: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  return new Response('{}', { status: 404 });
}) as typeof fetch);
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
const inputs = (): ResolverInputs => ({ asOf: 1_900_000_000_000, native: { apps: { senses: { state: 'ready', modules: [
  mod('calendar', { operations: ['calendars', 'upcoming', 'create', 'deleteCreated', 'requestAccess'], permission: { calendar: 'granted' } }), mod('apps', { operations: ['open', 'find', 'openURL', 'browsers'] }), mod('media', { operations: ['control', 'play'] }), mod('shortcuts', { operations: ['list', 'run'] }) ] } } } as never,
  consent: { capabilities: [] } as never, shortcuts: loadShortcutPrefs(), cloud: loadCloudPrefs(), reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': true, 'TAI ChatGPT': false }, navigator: true });
setDispatchInputsForTests(inputs);

const host = document.createElement('div'); document.body.appendChild(host);
let root: ReturnType<typeof createRoot>;
const q = (sel: string, within: ParentNode = host) => within.querySelector(sel) as HTMLElement | null, qa = (sel: string, within: ParentNode = host) => [...within.querySelectorAll(sel)] as HTMLElement[];
const click = async (el: Element | null) => { assert.ok(el, 'the control is there'); await act(async () => { (el as HTMLElement).click(); await settle(); }); await act(async () => { await settle(); }); };
const mount = async (group?: 'mac' | 'web') => { root = createRoot(host); await act(async () => { root.render(group ? <TaiCapabilitiesView group={group} /> : <TaiCapabilitiesView />); await settle(120); }); await act(async () => { await settle(120); }); };
const unmount = async () => { await act(async () => root.unmount()); };
const fresh = () => { resetShortcutPrefsForTests(); resetDispatcherForTests(); setDispatchInputsForTests(inputs); saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS }); };
const card = (id: string) => q(`[data-tai-capability="${id}"]`);
const picked = (id: string) => qa('[role="radio"]', q('[role="radiogroup"]', card(id)!)!).find(b => b.getAttribute('aria-checked') === 'true')?.dataset.segment;
const FOUR = [APP_OPEN_CAPABILITY, MEDIA_CAPABILITY, MEDIA_PLAY_CAPABILITY, BROWSER_CAPABILITY];

try {
  await provesAsync({ ...C, id: 'v6888.s3.c4.the_this_mac_group_says_what_runs_at_his_word_in_one_line_where_the_cards_sit', sourceRef: 'TaiCapabilitiesView EVERYDAY_LINE (data-tai-everyday-line) in the mac section' }, async () => {
    fresh(); await mount();
    try {
      const lines = qa('[data-tai-everyday-line]'); assert.equal(lines.length, 1, 'one line');
      const section = q('[data-tai-ability-group="mac"]'); assert.ok(section, 'the This Mac group'); assert.ok(section!.contains(lines[0]!), 'inside the This Mac group'); assert.equal(lines[0]!.textContent, EVERYDAY_LINE);
      assert.match(EVERYDAY_LINE, /^Opening an app, music, playing something you name, and a page or a search run when you ask, unless you set one to Asks first\./); assert.match(EVERYDAY_LINE, /An event and a reminder ask first unless you set them to On her own; your shortcuts still ask as before\.$/, 'v6.8.8.9 s9 (S8): an event and a reminder have the pill');
      for (const id of FOUR) assert.ok(section!.contains(card(id)), `${id}'s card is in the group the line is over`);
      assert.equal(qa('[data-tai-everyday-line]', q('[data-tai-ability-group="web"]') ?? document.createElement('div')).length, 0, 'not repeated in another group');
    } finally { await unmount(); }
    fresh(); await mount('web');
    try { assert.equal(qa('[data-tai-everyday-line]').length, 0, 'a view of another group does not carry it'); } finally { await unmount(); }
  });

  await provesAsync({ ...C, id: 'v6888.s3.c4.the_four_everyday_cards_show_on_her_own_until_he_sets_a_pill_and_a_pill_he_set_stands', sourceRef: 'TaiCapabilitiesView abilityRuns → setCapabilityAsksFirst; resolve.ts ownerCreateChoice; declared.ts defaultChoice free' }, async () => {
    fresh(); await mount();
    try {
      for (const id of FOUR) { assert.ok(card(id), `${id} has a card`); assert.equal(picked(id), 'own', `${id}: On her own by default`); }
      assert.deepEqual(loadShortcutPrefs().capabilitiesFree ?? [], [], 'nothing is stored until he chooses'); assert.deepEqual(loadShortcutPrefs().capabilitiesAsk ?? [], []);
      const policy = async (id: string) => (await dispatchSnapshot(id)).entries.find(e => e.id === id)!.approval.policy;
      resetDispatcherForTests(); for (const id of FOUR) assert.equal(await policy(id), 'free', `${id}: runs at his word`);
      await click(q('[data-segment="ask"]', q('[role="radiogroup"]', card(BROWSER_CAPABILITY)!)!)); assert.equal(picked(BROWSER_CAPABILITY), 'ask'); assert.ok((loadShortcutPrefs().capabilitiesAsk ?? []).includes(BROWSER_CAPABILITY));
      resetDispatcherForTests(); assert.equal(await policy(BROWSER_CAPABILITY), 'ask', 'the dispatcher asks first for it'); for (const id of FOUR.filter(x => x !== BROWSER_CAPABILITY)) { assert.equal(picked(id), 'own', `${id} not moved`); assert.equal(await policy(id), 'free'); }
    } finally { await unmount(); }
    // a pill he set before stands after a reload
    await mount();
    try { assert.equal(picked(BROWSER_CAPABILITY), 'ask', 'still Asks first'); assert.equal(picked(MEDIA_PLAY_CAPABILITY), 'own'); } finally { await unmount(); }
  });

  /* rewritten for v6.8.8.9 s9 (S8, Ty 12-18): an event and a reminder have the same "Asks first / On her own" pill, Asks first by
     default (their review card); tests/live-session/v6889-s9-gate-s-own.ts proves what each choice does at the dispatcher. */
  await provesAsync({ ...C, id: 'v6889.s9.s8.an_event_has_the_asks_first_or_on_her_own_pill_and_asks_first_by_default', sourceRef: 'TaiCapabilitiesView abilityRuns (mac.* creates, OWN_CHOICE_CARD_IDS) → setCapabilityAsksFirst; resolve.ts ownerStricter' }, async () => {
    fresh(); await mount();
    try {
      assert.ok(card('sense.calendar.create'), 'the event card'); assert.equal(picked('sense.calendar.create'), 'ask', 'Asks first by default');
      await click(q('[data-segment="own"]', q('[role="radiogroup"]', card('sense.calendar.create')!)!)); assert.equal(picked('sense.calendar.create'), 'own');
      assert.ok((loadShortcutPrefs().capabilitiesFree ?? []).includes('sense.calendar.create'), 'his choice is stored');
      resetDispatcherForTests(); assert.equal((await dispatchSnapshot('sense.calendar.create')).entries.find(e => e.id === 'sense.calendar.create')!.approval.policy, 'free', 'the dispatcher reads it');
    } finally { await unmount(); }
  });
} finally { /* each test unmounts its own tree */ }

finishEvidenceSuite('v6.8.8.8 session 3 Gate C (C4) — the Abilities page: everyday commands run On her own, said once where the cards sit');
