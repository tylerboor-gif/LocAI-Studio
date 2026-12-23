// v6.8.8.7 session 4, Gate H (H1, H2, H4), mounted: the two Mac abilities have "Asks first / On her own" on their cards (open an
// app, play and pause music or video), his choice is what the dispatcher reads, nothing else that creates gets the pills, and the
// "Read your calendar" card shows the Mac's calendars as pills (all on; one turned off re-arms the read with that calendar left
// out). A stand-in launcher keeps LocAI's consent ledger and lists three made-up calendars; no macOS prompt, no model, no
// network, nothing reads today's date. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiCapabilitiesView, abilityRuns, RUNS_TABS } from '../../src/components/TaiCapabilitiesView';
import { CalendarPills } from '../../src/components/TaiReadersPanel';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setDispatchInputsForTests, resetDispatcherForTests, dispatchSnapshot } from '../../src/utils/tai/capabilities/dispatch';
import { DECLARED_CAPABILITIES } from '../../src/utils/tai/capabilities/declared';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import type { TaiCapability } from '../../src/utils/tai/contracts';
import { CLOUD_PREF_DEFAULTS, loadCloudPrefs, saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests, capabilityAsksFirst } from '../../src/utils/tai/shortcutPrefs';
import { APP_OPEN_CAPABILITY, MEDIA_CAPABILITY } from '../../src/utils/tai/mac/commands';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = (ms = 60) => new Promise(r => setTimeout(r, ms));

type Row = { id: string; kind: 'standing'; armed: boolean; standing?: boolean; canStand: boolean; exclude?: string[] | null; armedAt?: number | null; lastUsedAt?: number | null; expiresAt: null };
const CALENDARS = [{ id: 'cal-studio', name: 'Studio', account: 'iCloud' }, { id: 'cal-home', name: 'Home', account: 'iCloud' }, { id: 'cal-travel', name: 'Travel', account: 'Gmail' }, { id: 'cal-home-2', name: 'Home', account: 'Gmail' }];
let ledger: Record<string, Row> = {}, calls: Array<{ path: string; body?: Record<string, any> }> = [], calendarsFail = false;
const reset = (armed = false) => { ledger = { 'calendar-read': { id: 'calendar-read', kind: 'standing', armed, canStand: true, expiresAt: null, ...(armed ? { standing: true, armedAt: 1_700_000_000_000 } : {}) } }; calls = []; calendarsFail = false; };
const arms = () => calls.filter(c => c.path === '/tai/native/consent/arm');
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
const frame = (f: Record<string, unknown>) => new Response(`${JSON.stringify(f)}\n`);
setNativeTransportForTests((async (url: string, init?: RequestInit) => {
  const path = String(url).replace(/^\/launcher/, ''), body = init?.body ? JSON.parse(String(init.body)) : undefined;
  calls.push({ path, body });
  if (path === '/tai/native/consent') return json({ capabilities: Object.values(ledger), log: [] });
  if (path === '/tai/native/consent/arm') { ledger[body.capability] = { ...ledger[body.capability]!, armed: true, standing: !!body.standing, armedAt: 1_700_000_100_000, ...(body.exclude ? { exclude: body.exclude } : {}) }; return json({ ok: true, expiresAt: null, standing: true }); }
  if (path === '/tai/native/consent/disarm') { ledger[body.capability] = { ...ledger[body.capability]!, armed: false }; return json({ ok: true, wasArmed: true }); }
  if (path === '/tai/native/invoke' && body.module === 'calendar' && body.op === 'calendars') return calendarsFail ? frame({ t: 'error', code: 'denied', message: 'Calendar access is denied for LocAI Senses.' }) : frame({ t: 'result', result: { calendars: CALENDARS } });
  return json({}, 404);
}) as typeof fetch);
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
setDispatchInputsForTests((): ResolverInputs => ({ asOf: 1_900_000_000_000, native: { apps: { senses: { state: 'ready', modules: [
  mod('calendar', { operations: ['calendars', 'upcoming', 'create', 'deleteCreated', 'requestAccess'], permission: { calendar: 'granted' } }), mod('apps', { operations: ['open', 'find'] }), mod('media', { operations: ['control'] }), mod('shortcuts', { operations: ['list', 'run'] }) ] } } } as never,
  consent: { capabilities: Object.values(ledger) } as never, shortcuts: loadShortcutPrefs(), cloud: loadCloudPrefs(), reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': true, 'TAI ChatGPT': false }, navigator: true }));

const host = document.createElement('div'); document.body.appendChild(host);
let root: ReturnType<typeof createRoot>;
const q = (sel: string, within: ParentNode = host) => within.querySelector(sel) as HTMLElement | null, qa = (sel: string, within: ParentNode = host) => [...within.querySelectorAll(sel)] as HTMLElement[];
const click = async (el: Element | null) => { assert.ok(el, 'the control is there'); await act(async () => { (el as HTMLElement).click(); await settle(); }); await act(async () => { await settle(); }); };
const mountView = async () => { root = createRoot(host); await act(async () => { root.render(<TaiCapabilitiesView />); await settle(120); }); await act(async () => { await settle(120); }); };
const mountPills = async () => { root = createRoot(host); await act(async () => { root.render(<CalendarPills />); await settle(120); }); await act(async () => { await settle(120); }); };
const unmount = async () => { await act(async () => root.unmount()); };
const fresh = (armed = false) => { resetShortcutPrefsForTests(); resetDispatcherForTests(); saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS }); reset(armed); };
const card = (id: string) => q(`[data-tai-capability="${id}"]`);
const runs = (id: string) => q('[role="radiogroup"]', card(id)!);
const picked = (id: string) => qa('[role="radio"]', runs(id)!).find(b => b.getAttribute('aria-checked') === 'true')?.dataset.segment;
const pill = (id: string) => q(`[data-tai-calendar="${id}"]`);

try {
  await provesAsync({ ...C, id: 'v6887.s4.h12.the_two_mac_cards_have_asks_first_and_on_her_own_and_his_choice_is_what_the_dispatcher_reads', sourceRef: 'TaiCapabilitiesView abilityRuns (create, code-declared, mac.*) → setCapabilityAsksFirst; resolve.ts ownerCreateChoice' }, async () => {
    fresh(); await mountView();
    try {
      for (const id of [APP_OPEN_CAPABILITY, MEDIA_CAPABILITY]) {
        assert.ok(card(id), `${id} has a card`); assert.ok(card(id)!.classList.contains('tai-source'), 'the source row'); const g = runs(id); assert.ok(g, `${id}: Asks first / On her own`);
        assert.deepEqual(qa('[role="radio"]', g!).map(b => b.textContent), RUNS_TABS.map(t => t.label), 'Asks first · On her own'); assert.equal(picked(id), 'own', 'v6.8.8.8 s3 (C4, Ty 12-09): a new everyday action runs On her own (was Asks first)');
        assert.equal(capabilityAsksFirst(id), false, 'nothing is stored until he chooses');
        const policy = async () => (await dispatchSnapshot(id)).entries.find(e => e.id === id)!.approval.policy;
        resetDispatcherForTests(); assert.equal(await policy(), 'free', 'and the dispatcher runs it at once');
        await click(q('[data-segment="ask"]', runs(id)!)); assert.equal(picked(id), 'ask'); assert.ok(!(loadShortcutPrefs().capabilitiesFree ?? []).includes(id)); assert.ok((loadShortcutPrefs().capabilitiesAsk ?? []).includes(id), 'capabilitiesAsk holds it');
        resetDispatcherForTests(); assert.equal(await policy(), 'ask', 'a pill he set stands: it asks');
        await click(q('[data-segment="own"]', runs(id)!)); assert.equal(picked(id), 'own'); assert.ok((loadShortcutPrefs().capabilitiesFree ?? []).includes(id), 'capabilitiesFree holds it'); assert.ok(!(loadShortcutPrefs().capabilitiesAsk ?? []).includes(id));
        resetDispatcherForTests(); assert.equal(await policy(), 'free', 'and it runs at once again');
        await click(q('[data-segment="ask"]', runs(id)!)); assert.equal(picked(id), 'ask');
      }
      await click(q('[data-segment="own"]', runs(APP_OPEN_CAPABILITY)!)); assert.equal(picked(MEDIA_CAPABILITY), 'ask', 'one card\'s pill never moves the other\'s'); assert.equal(picked(APP_OPEN_CAPABILITY), 'own');
      // what must not get the pills: another create (the calendar event), a send, a delete
      // rewritten for v6.8.8.9 s9 (S8, Ty 12-18): a calendar event has the pills too, Asks first (its preview card) by default
      assert.ok(runs('sense.calendar.create') !== null, 'a calendar event has the pills'); assert.equal(picked('sense.calendar.create'), 'ask', 'Asks first by default'); assert.equal(calls.filter(c => c.path.includes('/arm')).length, 0, 'choosing a pill writes no consent');
    } finally { await unmount(); }
  });

  await provesAsync({ ...C, id: 'v6887.s4.h12.abilityRuns_gives_the_choice_only_to_code_declared_mac_creates_that_may_run_freely_or_ask', sourceRef: 'TaiCapabilitiesView abilityRuns (v6.8.8.9 s9 S8: and an event and a reminder)' }, async () => {
    const of = (id: string) => ({ ...(DECLARED_CAPABILITIES.find(c => c.id === id)!), approval: { policy: 'ask' } }) as unknown as TaiCapability;
    const base = { ...of(APP_OPEN_CAPABILITY), provenance: { declaredBy: 'code' } } as unknown as TaiCapability;
    const as = (o: Record<string, unknown>) => ({ ...base, ...o, approval: { ...(base as { approval: object }).approval, ...(o.approval as object ?? {}) } }) as unknown as TaiCapability;
    assert.deepEqual(abilityRuns(as({}), true), { kind: 'choice', own: false }); assert.deepEqual(abilityRuns(as({ approval: { policy: 'free' } }), true), { kind: 'choice', own: true }); assert.deepEqual(abilityRuns(as({}), false), { kind: 'choice', own: false }, 'Let TIA decide is about her tool calls, not LocAI running his command');
    for (const [why, o] of [['an always-ask policy', { approval: { policy: 'always-ask' } }], ['a send', { effect: 'send' }], ['a delete', { effect: 'delete' }], ['a spend', { effect: 'spend' }]] as Array<[string, Record<string, unknown>]>) assert.deepEqual(abilityRuns(as(o), true), { kind: 'fixed', text: 'Asks every time' }, `${why}: Asks every time, no choice`);
    // rewritten for v6.8.8.9 s9 (S8, Ty 12-18): an event and a reminder take the same pill (resolve.ts OWN_CHOICE_CARD_IDS); any other id that is not mac.* does not
    assert.equal(abilityRuns(as({ id: 'minutes.notes-send' }), true).kind, 'fixed', 'only mac.* ids, an event and a reminder'); assert.equal(abilityRuns(as({ provenance: { declaredBy: 'owner' } }), true).kind, 'fixed', 'an ability he declared himself is not given it');
    assert.equal(of('sense.calendar.create').effect, 'create'); assert.deepEqual(abilityRuns({ ...of('sense.calendar.create'), provenance: { declaredBy: 'code' } } as unknown as TaiCapability, true), { kind: 'choice', own: false }, 'an event: Asks first by default, with the choice');
    assert.deepEqual(abilityRuns({ ...of('sense.reminders.create'), provenance: { declaredBy: 'code' } } as unknown as TaiCapability, true), { kind: 'choice', own: false }, 'a reminder too');
  });

  await provesAsync({ ...C, id: 'v6887.s4.h4.the_calendar_card_shows_the_macs_calendars_as_pills_all_on_and_turning_one_off_re_arms_the_read_without_it', sourceRef: 'TaiReadersPanel CalendarPills → calendarList, nativeConsentArm(calendar-read, { standing, exclude })' }, async () => {
    // not on: no pills (nothing is listed for a read that is off)
    fresh(false); await mountView();
    try { assert.equal(q('[data-tai-calendar-lists]'), null, 'off: no pills'); assert.equal(calls.filter(c => c.body?.op === 'calendars').length, 0, 'and the Mac is not asked for the list'); } finally { await unmount(); }
    fresh(true); await mountView();
    try {
      const lists = q('[data-tai-calendar-lists]', card('sense.calendar.read')!); assert.ok(lists, 'on: the pills are on the calendar card'); assert.equal(lists!.getAttribute('role'), 'group'); assert.equal(lists!.getAttribute('aria-label'), 'Calendars she may read');
      assert.deepEqual(qa('[data-tai-calendar]', lists!).map(b => b.dataset.taiCalendar), CALENDARS.map(c => c.id), 'one pill each, in the Mac\'s order');
      assert.deepEqual(qa('[data-tai-calendar]', lists!).map(b => b.textContent), ['Studio', 'Home · iCloud', 'Travel', 'Home · Gmail'], 'the account only where two share a name');
      for (const c of CALENDARS) { assert.equal(pill(c.id)!.getAttribute('aria-pressed'), 'true', `${c.name}: on`); assert.ok(pill(c.id)!.classList.contains('is-selected')); }
      assert.equal(qa('input[type="checkbox"], select', lists!).length, 0, 'no raw checkbox or dropdown'); assert.ok(pill('cal-travel')!.getAttribute('aria-label')!.includes('Include Travel (Gmail)'));
      assert.equal(arms().length, 0, 'looking changes nothing');
      calls = []; await click(pill('cal-travel'));
      assert.deepEqual(arms().map(c => [c.body!.capability, c.body!.standing, c.body!.exclude]), [['calendar-read', true, ['cal-travel']]], 'one arm, standing, with that calendar left out'); assert.equal(pill('cal-travel')!.getAttribute('aria-pressed'), 'false'); assert.equal(pill('cal-studio')!.getAttribute('aria-pressed'), 'true', 'the others stay on');
      calls = []; await click(pill('cal-home-2')); assert.deepEqual(arms().map(c => c.body!.exclude), [['cal-travel', 'cal-home-2']], 'what he left out before stays left out');
      calls = []; await click(pill('cal-travel')); assert.deepEqual(arms().map(c => c.body!.exclude), [['cal-home-2']], 'turning it back on removes only it'); assert.equal(pill('cal-travel')!.getAttribute('aria-pressed'), 'true');
      calls = []; await click(pill('cal-home-2')); assert.deepEqual(arms().map(c => c.body!.exclude), [[]], 'all back on: nothing left out'); assert.equal(qa('[data-tai-calendar][aria-pressed="false"]').length, 0);
      assert.equal(calls.filter(c => c.path.includes('disarm')).length, 0, 'a pill never turns the read off');
    } finally { await unmount(); }
  });

  await provesAsync({ ...C, id: 'v6887.s4.h4.the_pills_read_what_the_ledger_holds_and_say_why_when_the_mac_will_not_list', sourceRef: 'TaiReadersPanel CalendarPills (nativeConsent exclude; calendarList failure)' }, async () => {
    fresh(true); ledger['calendar-read']!.exclude = ['cal-studio']; await mountPills();
    try {
      assert.equal(pill('cal-studio')!.getAttribute('aria-pressed'), 'false', 'a calendar already left out reads off'); assert.equal(pill('cal-home')!.getAttribute('aria-pressed'), 'true');
      calls = []; await click(pill('cal-home')); assert.deepEqual(arms().map(c => c.body!.exclude), [['cal-studio', 'cal-home']]);
    } finally { await unmount(); }
    fresh(true); calendarsFail = true; await mountPills();
    try { assert.equal(q('[data-tai-calendar-lists]'), null); assert.match(q('[data-tai-calendar-why]')!.textContent!, /Calendar access is denied for LocAI Senses/, 'the reason, in LocAI Senses\' words'); assert.equal(arms().length, 0); } finally { await unmount(); }
    fresh(true); const kept = CALENDARS.splice(0); await mountPills();
    try { assert.equal(host.innerHTML, '', 'no calendars: nothing to show'); } finally { await unmount(); CALENDARS.push(...kept); }
  });
} finally { setNativeTransportForTests(null); setDispatchInputsForTests(null); resetShortcutPrefsForTests(); saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS }); host.remove(); }

finishEvidenceSuite('v6.8.8.7 s4 Gate H · the Mac abilities\' Asks first / On her own, and the calendar pills · mounted · $0');
