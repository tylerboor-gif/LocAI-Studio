// v6.8.8.7 session 3, Gate L2 mounted; rewritten in session 4 (Gate P5, Ty 12-08: a toggle inside every card "landed kind of
// sloppily"): ONE card, "What the paid brain may see", in Brains & Hub, and a small tag on each source's own card. Real
// TaiCapabilitiesView (with TaiReadersPanel and the Brains card) over a stand-in launcher that keeps LocAI's consent ledger; no
// provider, no network, no macOS prompt. $0.
// Proves: the one card has one row (a toggle) per source, all off, and one "Every source" control; each source's own card carries
// only the tag "Paid brain: off" (no toggle inside it), the tag leads to the card and follows its row; a row changes only itself
// (no consent written, the ability card's own switch unmoved), is kept on this Mac (the one preference key), survives a remount,
// and turning it off removes it; "Every source" turns all on or all off; a change made elsewhere shows at once; the Zero-egress
// card turns every source off and leaves the paid card, a row turned on while it is on turns it off and the card says so.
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
import { PAID_SIGHT_KEY, loadPaidSight, setPaidMaySee, ZERO_EGRESS_OFF_LINE } from '../../src/utils/tai/brains/paidSight';
import { paidChoice, selectPaidCard, resetPaidBrainForTests } from '../../src/utils/tai/brains/paidBrain';
import { takePaidSightRequest } from '../../src/components/TaiPaidSight';
import { PAID_SEEABLE } from '../../src/utils/tai/sourcePolicy';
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

const PAID = (s: string) => q(`[data-tai-paid-sight-card] [data-tai-paid-sight="${s}"]`);
const paidSwitch = (s: string) => q(`[data-tai-paid-sight-card] [data-tai-paid-sight="${s}"] [role="switch"]`);
const tag = (s: string) => q(`[data-tai-paid-sight-tag="${s}"]`);
const CARDS: Array<[string, string]> = [['calendar', 'sense.calendar.read'], ['notes', 'notes.read'], ['spotlight', 'sense.spotlight.search'], ['desk', 'sense.desk.look'], ['look', 'sense.look'], ['memory', 'memory.recall'], ['reminders', 'sense.reminders.read'], ['contacts', 'sense.contacts.read']];
try {
  await provesAsync({ ...C, id: 'v6887.s4.p5.one_card_has_a_row_per_source_all_off_and_each_source_card_carries_only_a_tag', sourceRef: 'TaiPaidSight TaiPaidSightCard, PaidSightTag; TaiCapabilitiesView PAID_SIGHT_OF_CAPABILITY; TaiReadersPanel' }, async () => {
    fresh(); clearSight(); await mount();
    try {
      const sourceOrder = PAID_SEEABLE.map(x => x.source);
      assert.equal(qa('[data-tai-paid-sight-card]').length, 1, 'one card, however many sources');
      const brains = q('[data-tai-paid-sight-card]')!;
      assert.match(brains.textContent ?? '', /What the paid brain may see/);
      assert.deepEqual([...brains.querySelectorAll('[data-tai-paid-sight]')].map(e => e.getAttribute('data-tai-paid-sight')), sourceOrder, 'one row per source, in the source list\'s order');
      assert.deepEqual([...sourceOrder].sort(), PAID_SEEABLE.map(x => x.source).sort(), 'every source the code lists, once'); assert.ok(sourceOrder.length >= 13 && sourceOrder.includes('documents' as never), 'the twelve of v6.8.8.7 and, from v6.8.8.9 s3 D3, documents');
      assert.ok(sourceOrder.every(s => PAID(s)!.getAttribute('data-on') === 'off' && paidSwitch(s)!.getAttribute('aria-checked') === 'false'), 'all off');
      assert.ok(brains.querySelector('[data-tai-paid-sight-all]') || q('[data-tai-paid-sight-all]'), 'one control for every source');
      assert.match(brains.querySelector('[data-state]')?.textContent ?? '', new RegExp(`^0 of ${PAID_SEEABLE.length} on$`), 'the card says how many are on');
      // each source's own card: only a tag, no toggle
      for (const [source, cap] of CARDS) {
        const card = q(`[data-tai-capability="${cap}"]`); assert.ok(card, `${cap} has a card`);
        const t = card!.querySelector(`[data-tai-paid-sight-tag="${source}"]`); assert.ok(t, `${cap}: the tag for ${source} is on its card`);
        assert.equal(t!.textContent, 'Paid brain: off'); assert.equal(t!.getAttribute('data-on'), 'off'); assert.equal(t!.tagName, 'BUTTON');
        assert.equal(card!.querySelectorAll('[data-tai-paid-sight-tag]').length, 1, `${cap}: one tag on the card`);
        assert.equal(card!.querySelector('[data-tai-paid-sight], [data-tai-paid-sight-card]'), null, `${cap}: no toggle inside the source's card`);
        assert.doesNotMatch(card!.textContent ?? '', /The paid brain may see this|a paid deep brain is never sent/i, `${cap}: the old toggle's words are gone`);
      }
      const accounts = qa('[data-tai-mail-account]'); assert.ok(accounts.length >= 1);
      assert.ok(accounts.every(a => a.querySelector('[data-tai-paid-sight-tag="mail"]')?.textContent === 'Paid brain: off'), 'each Mail account\'s card has the tag');
      assert.equal(localStorage.getItem(PAID_SIGHT_KEY), null, 'opening the page stores nothing'); assert.equal(writes().length, 0);
    } finally { await unmount(); }
  });

  await provesAsync({ ...C, id: 'v6887.s4.p5.a_row_changes_only_itself_is_kept_survives_a_remount_and_its_tag_follows_and_leads_to_the_card', sourceRef: 'TaiPaidSightCard Toggle → setPaidMaySee; PaidSightTag → requestPaidSightCard' }, async () => {
    fresh(); clearSight(); await mount();
    try {
      const own = checked('sense.calendar.read');
      await click(paidSwitch('calendar'));
      assert.equal(PAID('calendar')!.getAttribute('data-on'), 'on');
      assert.deepEqual(loadPaidSight(), { calendar: true }); assert.deepEqual(JSON.parse(localStorage.getItem(PAID_SIGHT_KEY)!), { calendar: true }, 'kept on this Mac in the one key');
      assert.equal(tag('calendar')!.textContent, 'Paid brain: on', 'the source card\'s tag follows its row'); assert.equal(tag('mail')!.textContent, 'Paid brain: off', 'no other source moved');
      assert.equal(PAID('mail')!.getAttribute('data-on'), 'off'); assert.equal(checked('sense.calendar.read'), own, 'the ability card\'s own switch did not move');
      assert.equal(writes().length, 0, 'no consent was armed or disarmed'); assert.equal(ledger['calendar-read']!.armed, false);
      await click(paidSwitch('shelf')); await click(paidSwitch('mail')); await click(paidSwitch('memory'));
      assert.deepEqual(loadPaidSight(), { calendar: true, shelf: true, mail: true, memory: true });
      assert.ok(qa('[data-tai-paid-sight-tag="mail"]').every(t => t.textContent === 'Paid brain: on'), 'every Mail account\'s tag follows');
      assert.match(q('[data-tai-paid-sight-card] [data-state]')?.textContent ?? '', new RegExp(`^4 of ${PAID_SEEABLE.length} on$`));
      // the tag leads to the card
      takePaidSightRequest(); await click(tag('notes')); assert.equal(takePaidSightRequest(), true, 'pressing a tag asks for the card'); assert.equal(takePaidSightRequest(), false, 'once');
    } finally { await unmount(); }
    await mount();
    try {
      for (const s of ['calendar', 'shelf', 'mail', 'memory']) assert.equal(PAID(s)!.getAttribute('data-on'), 'on', `${s} is still on after a remount`);
      assert.equal(PAID('notes')!.getAttribute('data-on'), 'off');
      await click(paidSwitch('calendar'));
      assert.equal(PAID('calendar')!.getAttribute('data-on'), 'off'); assert.deepEqual(loadPaidSight(), { shelf: true, mail: true, memory: true }, 'off removes it');
      await act(async () => { setPaidMaySee('notes', true); await settle(); });
      assert.equal(PAID('notes')!.getAttribute('data-on'), 'on', 'a change made elsewhere shows at once'); assert.equal(tag('notes')!.textContent, 'Paid brain: on');
      assert.equal(writes().length, 0);
    } finally { await unmount(); clearSight(); }
  });

  await provesAsync({ ...C, id: 'v6887.s4.p5.every_source_turns_all_on_or_all_off_and_says_nothing_of_zero_egress_when_it_was_off', sourceRef: 'TaiPaidSightCard (data-tai-paid-sight-all) → setAllPaidSight' }, async () => {
    fresh(); clearSight(); await mount();
    try {
      const all = () => q('[data-tai-paid-sight-all]')!.closest('[role="switch"]') ?? q('[data-tai-paid-sight-all]')!.querySelector('[role="switch"]') ?? q('[data-tai-paid-sight-all]')!;
      await click(all());
      assert.deepEqual(Object.keys(loadPaidSight()).sort(), PAID_SEEABLE.map(x => x.source).sort(), 'every source on'); assert.ok(PAID_SEEABLE.every(x => PAID(x.source)!.getAttribute('data-on') === 'on'));
      assert.ok(qa('[data-tai-paid-sight-tag]').every(t => t.textContent === 'Paid brain: on'), 'every tag follows');
      assert.equal(q('[data-tai-paid-sight-zero]'), null, 'Zero-egress was not on: no line about it');
      await click(all()); assert.deepEqual(loadPaidSight(), {}, 'every source off'); assert.equal(localStorage.getItem(PAID_SIGHT_KEY), '{}');
      assert.ok(PAID_SEEABLE.every(x => PAID(x.source)!.getAttribute('data-on') === 'off'));
      assert.equal(writes().length, 0, 'no consent was written');
    } finally { await unmount(); clearSight(); }
  });

  await provesAsync({ ...C, id: 'v6887.s4.p6.the_zero_egress_card_turns_every_source_off_and_leaves_the_paid_card_and_a_row_turns_it_off', sourceRef: 'TaiCapabilitiesView Zero-egress card → setZeroEgress; TaiPaidSightCard → setPaidMaySee' }, async () => {
    fresh(); clearSight(); resetPaidBrainForTests(); await mount();
    try {
      const zeroSwitch = () => q('[data-tai-zero-egress] [role="switch"]')!;
      await click(paidSwitch('calendar')); await click(paidSwitch('memory')); selectPaidCard(true);
      assert.deepEqual(loadPaidSight(), { calendar: true, memory: true }); assert.ok(paidChoice()); assert.equal(q('[data-tai-zero-egress]')!.getAttribute('data-tai-zero-egress'), 'off');
      await click(zeroSwitch());
      assert.equal(q('[data-tai-zero-egress]')!.getAttribute('data-tai-zero-egress'), 'on'); assert.equal(loadCloudPrefs().zeroEgress, true);
      assert.deepEqual(loadPaidSight(), {}, 'every source is off'); assert.ok(PAID_SEEABLE.every(x => PAID(x.source)!.getAttribute('data-on') === 'off'), 'and the card shows them off'); assert.equal(paidChoice(), null, 'the paid card is left');
      assert.ok(qa('[data-tai-paid-sight-tag]').every(t => t.textContent === 'Paid brain: off'));
      await click(zeroSwitch());
      assert.equal(loadCloudPrefs().zeroEgress, false); assert.deepEqual(loadPaidSight(), {}, 'turning Zero-egress off brings no source back'); assert.equal(paidChoice(), null, 'nor the card');
      // a source turned on while Zero-egress is on turns Zero-egress off, and the card says so
      await click(zeroSwitch()); assert.equal(loadCloudPrefs().zeroEgress, true);
      await click(paidSwitch('notes'));
      assert.equal(loadCloudPrefs().zeroEgress, false, 'Zero-egress is off now'); assert.equal(q('[data-tai-zero-egress]')!.getAttribute('data-tai-zero-egress'), 'off'); assert.deepEqual(loadPaidSight(), { notes: true });
      assert.equal(q('[data-tai-paid-sight-zero]')!.textContent, ZERO_EGRESS_OFF_LINE);
    } finally { await unmount(); clearSight(); resetPaidBrainForTests(); }
  });
} finally { setNativeTransportForTests(null); setDispatchInputsForTests(null as never); resetDispatcherForTests(); }
finishEvidenceSuite('v6.8.8.7 s4 Gate P5 mounted: one card for what the paid brain may see, a tag on each source card');
