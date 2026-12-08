// v6.8.8.7 session 3, Gate L2 mounted: "The paid brain may see this", one toggle per source, all off. Real TaiCapabilitiesView (with
// TaiReadersPanel and the Brains card) over a stand-in launcher that keeps LocAI's consent ledger; no provider, no network, no macOS
// prompt. $0.
// Proves: every source's toggle is present on its own card (calendar, notes, Spotlight, desk, looks, memory, and Reminders, Contacts
// and the first Mail account's card, Mail once), all off; the three sources with no card (Shelf, Hands, errands) are on one card in
// Brains & Hub; a toggle changes only itself (no consent written, the card's own switch unmoved), is kept on this Mac (the one
// preference key), survives a remount, and turning it off removes it; the toggles move together wherever one is shown.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiCapabilitiesView } from '../../src/components/TaiCapabilitiesView';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS, loadCloudPrefs, saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests, setCapabilitySwitch } from '../../src/utils/tai/shortcutPrefs';
import { PAID_SIGHT_KEY, loadPaidSight, setPaidMaySee } from '../../src/utils/tai/brains/paidSight';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = (ms = 60) => new Promise(r => setTimeout(r, ms));

// ── a stand-in launcher: LocAI's consent ledger, Reminders lists, Mail accounts, macOS's answers ──────────────────
type Row = { id: string; kind: 'standing'; armed: boolean; standing?: boolean; canStand: boolean; scopes?: string[] | null; accounts?: string[] | null; exclude?: string[] | null; armedAt?: number | null; lastUsedAt?: number | null; expiresAt: null };
const STANDING = ['calendar-read', 'spotlight', 'reminders-read', 'mail-read', 'contacts-read', 'browser-read'];
let ledger: Record<string, Row> = {}, calls: Array<{ path: string; body?: Record<string, unknown> }> = [], perm: Record<string, string> = {};
const reset = (armed: Record<string, Partial<Row>> = {}, p: Record<string, string> = {}) => {
  ledger = Object.fromEntries(STANDING.map(id => [id, { id, kind: 'standing', armed: false, canStand: true, expiresAt: null, ...(armed[id] ? { armed: true, standing: true, armedAt: 1_700_000_000_000, ...armed[id] } : {}) } as Row]));
  calls = []; perm = { calendar: 'granted', reminders: 'granted', contacts: 'granted', ...p };
};
const writes = () => calls.filter(c => /consent\/(arm|disarm)$|requestAccess/.test(c.path + (c.body?.op ?? '')));
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
const frame = (result: unknown) => new Response(`${JSON.stringify({ t: 'result', result })}\n`);
setNativeTransportForTests((async (url: string, init?: RequestInit) => {
  const path = String(url).replace(/^\/launcher/, ''), body = init?.body ? JSON.parse(String(init.body)) : undefined;
  calls.push({ path, body });
  if (path === '/tai/native/consent') return json({ capabilities: Object.values(ledger), log: [] });
  if (path === '/tai/native/consent/arm') {
    const cap = String(body.capability);
    if (!STANDING.includes(cap)) return json({ error: 'asked each time' }, 400);
    if (cap === 'spotlight' && !(body.scopes?.length)) return json({ error: 'Choose at least one folder.' }, 400);
    ledger[cap] = { ...ledger[cap]!, armed: true, standing: !!body.standing, armedAt: 1_700_000_100_000, ...(body.scopes ? { scopes: body.scopes } : {}), ...(body.accounts ? { accounts: body.accounts } : {}), ...(body.exclude ? { exclude: body.exclude } : {}) };
    return json({ ok: true, expiresAt: null, standing: true });
  }
  if (path === '/tai/native/consent/disarm') { const cap = String(body.capability); const was = ledger[cap]!.armed; ledger[cap] = { ...ledger[cap]!, armed: false, scopes: null, accounts: null }; return json({ ok: true, wasArmed: was }); }
  if (path === '/tai/native/invoke') {
    if (body.module === 'reminders' && body.op === 'lists') return frame({ lists: [{ id: 'l1', name: 'Errands', open: 3 }] });
    if (body.module === 'mail' && body.op === 'accounts') return frame({ accounts: [{ id: 'acct-a', name: 'Home', kind: 'icloud', supported: true, enabled: true }, { id: 'acct-b', name: 'Work', kind: 'gmail', supported: true, enabled: true }] });
    if (body.op === 'requestAccess') { perm[body.module] = 'granted'; return frame({ permission: 'granted' }); }
  }
  return json({}, 404);
}) as typeof fetch);
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
setDispatchInputsForTests((): ResolverInputs => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [
  mod('calendar', { operations: ['upcoming', 'create', 'deleteCreated', 'requestAccess'], permission: { calendar: perm.calendar } }), mod('spotlight', { operations: ['search'] }),
  mod('reminders', { operations: ['read', 'lists', 'requestAccess'], permission: { reminders: perm.reminders } }), mod('contacts', { operations: ['search', 'contact', 'requestAccess'], permission: { contacts: perm.contacts } }),
  mod('mail', { operations: ['read', 'message', 'accounts'] }), mod('shortcuts', { operations: ['list', 'run'] }), mod('imageSource', { operations: ['look'] }), mod('language', { operations: ['analyze'] }) ] } } } as never,
  consent: { capabilities: Object.values(ledger) } as never, shortcuts: loadShortcutPrefs(), cloud: loadCloudPrefs(), reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': true, 'TAI ChatGPT': false }, navigator: true }));

const host = document.createElement('div'); document.body.appendChild(host);
let root: ReturnType<typeof createRoot>;
const q = (sel: string) => host.querySelector(sel) as HTMLElement | null, qa = (sel: string) => [...host.querySelectorAll(sel)] as HTMLElement[];
const click = async (el: Element | null) => { assert.ok(el, 'the control is there'); await act(async () => { (el as HTMLElement).click(); await settle(); }); await act(async () => { await settle(); }); };
const mount = async () => { root = createRoot(host); await act(async () => { root.render(<TaiCapabilitiesView />); await settle(120); }); await act(async () => { await settle(120); }); };
const unmount = async () => { await act(async () => root.unmount()); };
const sw = (id: string) => q(`[data-tai-capability="${id}"] [role="switch"]`);
const checked = (id: string) => sw(id)?.getAttribute('aria-checked');
const rowText = (id: string) => q(`[data-tai-capability="${id}"]`)?.textContent ?? '';
const fresh = (armed: Record<string, Partial<Row>> = {}, p: Record<string, string> = {}) => { resetShortcutPrefsForTests(); resetDispatcherForTests(); saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS }); reset(armed, p); };


const clearSight = () => { localStorage.removeItem(PAID_SIGHT_KEY); };

const PAID = (s: string) => q(`[data-tai-paid-sight="${s}"]`);
const paidSwitch = (s: string) => q(`[data-tai-paid-sight="${s}"] [role="switch"]`);
const CARDS: Array<[string, string]> = [['calendar', 'sense.calendar.read'], ['notes', 'notes.read'], ['spotlight', 'sense.spotlight.search'], ['desk', 'sense.desk.look'], ['look', 'sense.look'], ['memory', 'memory.recall'], ['reminders', 'sense.reminders.read'], ['contacts', 'sense.contacts.read']];
try {
  await provesAsync({ ...C, id: 'v6887.s3.l2.every_source_has_its_toggle_on_its_own_card_all_off', sourceRef: 'TaiCapabilitiesView PAID_SIGHT_OF_CAPABILITY; TaiReadersPanel; TaiPaidSightCard' }, async () => {
    fresh(); clearSight(); await mount();
    try {
      for (const [source, cap] of CARDS) {
        const card = q(`[data-tai-capability="${cap}"]`); assert.ok(card, `${cap} has a card`);
        const t = card!.querySelector(`[data-tai-paid-sight="${source}"]`); assert.ok(t, `${cap}: the paid-sight toggle for ${source} is on its card`);
        assert.equal(t!.getAttribute('data-on'), 'off', `${source} starts off`); assert.equal(card!.querySelectorAll('[data-tai-paid-sight]').length, 1, `${cap}: one toggle on the card`);
        assert.match(t!.textContent ?? '', source === 'memory' ? /The paid brain may see her memory of you/ : /The paid brain may see this/);
        assert.match(t!.textContent ?? '', /Off: a paid deep brain is never sent .*; Apple's private cloud answers those questions\./);
      }
      assert.equal(qa('[data-tai-paid-sight="mail"]').length, 1, 'Mail has one toggle, however many accounts'); assert.ok(q('[data-tai-mail-account]')!.querySelector('[data-tai-paid-sight="mail"]'), 'on the first account\'s card');
      const brains = q('[data-tai-paid-sight-card]'); assert.ok(brains, 'the Brains & Hub card for sources with no card of their own');
      assert.deepEqual([...brains!.querySelectorAll('[data-tai-paid-sight]')].map(e => e.getAttribute('data-tai-paid-sight')), ['shelf', 'hands', 'errand']);
      assert.match(brains!.textContent ?? '', /What a paid deep brain may see/);
      assert.deepEqual(qa('[data-tai-paid-sight]').map(e => e.getAttribute('data-tai-paid-sight')).sort(), ['calendar', 'contacts', 'desk', 'errand', 'hands', 'look', 'mail', 'memory', 'notes', 'reminders', 'shelf', 'spotlight'], 'twelve toggles, one for each source');
      assert.ok(qa('[data-tai-paid-sight]').every(e => e.getAttribute('data-on') === 'off' && e.querySelector('[role="switch"]')!.getAttribute('aria-checked') === 'false'), 'all off');
      assert.equal(localStorage.getItem(PAID_SIGHT_KEY), null, 'opening the page stores nothing'); assert.equal(writes().length, 0);
    } finally { await unmount(); }
  });

  await provesAsync({ ...C, id: 'v6887.s3.l2.a_toggle_changes_only_itself_is_kept_and_survives_a_remount', sourceRef: 'TaiPaidSight PaidSightToggle → setPaidMaySee' }, async () => {
    fresh(); clearSight(); await mount();
    try {
      const own = checked('sense.calendar.read');
      await click(paidSwitch('calendar'));
      assert.equal(PAID('calendar')!.getAttribute('data-on'), 'on'); assert.match(PAID('calendar')!.textContent ?? '', /A paid deep brain you choose is sent your calendar when a question needs it\./);
      assert.deepEqual(loadPaidSight(), { calendar: true }); assert.deepEqual(JSON.parse(localStorage.getItem(PAID_SIGHT_KEY)!), { calendar: true }, 'kept on this Mac in the one key');
      assert.equal(PAID('mail')!.getAttribute('data-on'), 'off', 'no other source moved'); assert.equal(checked('sense.calendar.read'), own, 'the card\'s own switch did not move');
      assert.equal(writes().length, 0, 'no consent was armed or disarmed'); assert.equal(ledger['calendar-read']!.armed, false);
      await click(paidSwitch('shelf')); await click(paidSwitch('mail')); await click(paidSwitch('memory'));
      assert.deepEqual(loadPaidSight(), { calendar: true, shelf: true, mail: true, memory: true });
      assert.match(PAID('memory')!.textContent ?? '', /sent her memory of you/);
    } finally { await unmount(); }
    await mount();
    try {
      for (const s of ['calendar', 'shelf', 'mail', 'memory']) assert.equal(PAID(s)!.getAttribute('data-on'), 'on', `${s} is still on after a remount`);
      assert.equal(PAID('notes')!.getAttribute('data-on'), 'off');
      await click(paidSwitch('calendar'));
      assert.equal(PAID('calendar')!.getAttribute('data-on'), 'off'); assert.deepEqual(loadPaidSight(), { shelf: true, mail: true, memory: true }, 'off removes it');
      await act(async () => { setPaidMaySee('notes', true); await settle(); });
      assert.equal(PAID('notes')!.getAttribute('data-on'), 'on', 'a change made elsewhere shows at once');
      assert.equal(writes().length, 0);
    } finally { await unmount(); clearSight(); }
  });
} finally { setNativeTransportForTests(null); setDispatchInputsForTests(null as never); resetDispatcherForTests(); }
finishEvidenceSuite('v6.8.8.7 s3 Gate L2 mounted: the paid brain\'s sight toggles on the ability cards and the Brains card');
