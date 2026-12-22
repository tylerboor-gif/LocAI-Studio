// v6.8.8.7 session 3, Gate L2 mounted; rewritten in session 4 (Gate P5) and again in v6.8.8.11 session 5 (Gate C2; Ty 12-22,
// locked): each source's "Cloud may see" is on its own row, beside its On; the card that listed them again and the tags are
// gone; Overview's "What cloud brains may see" is all of them together. Real TaiCapabilitiesView and TaiCapabilitiesWorkspace
// over a stand-in launcher that keeps LocAI's consent ledger; no provider, no network, no macOS prompt. $0.
// Proves: every source is off and nothing is stored on opening; a row changes only itself (no consent written, its own On
// switch unmoved), is kept on this Mac in the one key, survives a remount, and off removes it; a change made elsewhere shows at
// once; the Overview master turns every source off and back on the ones that were on; Zero-egress turns every source off and
// leaves the paid card, and a row turned on while it is on turns it off and says so.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiCapabilitiesView } from '../../src/components/TaiCapabilitiesView';
import { TaiCapabilitiesWorkspace } from '../../src/components/TaiCapabilitiesWorkspace';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS, loadCloudPrefs, saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests, setCapabilitySwitch } from '../../src/utils/tai/shortcutPrefs';
import { PAID_SIGHT_KEY, loadPaidSight, setPaidMaySee, ZERO_EGRESS_OFF_LINE } from '../../src/utils/tai/brains/paidSight';
import { paidChoice, selectPaidCard, resetPaidBrainForTests } from '../../src/utils/tai/brains/paidBrain';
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


const CARDS: Array<[string, string]> = [['calendar', 'sense.calendar.read'], ['notes', 'notes.read'], ['spotlight', 'sense.spotlight.search'], ['desk', 'sense.desk.look'], ['look', 'sense.look'], ['memory', 'memory.recall'], ['reminders', 'sense.reminders.read'], ['contacts', 'sense.contacts.read']];
const clearSight = () => { localStorage.removeItem(PAID_SIGHT_KEY); };

const sws = (s: string) => qa(`[data-tai-cloud-may-see="${s}"]`);
const paidSwitch = (s: string) => sws(s)[0] ?? null;
const onOf = (s: string) => paidSwitch(s)?.getAttribute('aria-checked') === 'true';
const workspace = async () => { root = createRoot(host); await act(async () => { root.render(<TaiCapabilitiesWorkspace />); await settle(120); }); };
const tab = (label: string) => click(qa('.tai-ability-tabs [role="tab"]').find(t => t.textContent === label) ?? null);
const master = () => q('[data-tai-control-master="cloud-see"] .ui-card-head [role="switch"]');
const zeroMaster = () => q('[data-tai-control-master="zero-egress"] .ui-card-head [role="switch"]');
try {
  await provesAsync({ ...C, id: 'v6887.s4.p5.every_source_has_its_switch_on_its_own_row_all_off_and_nothing_is_stored_on_opening', sourceRef: 'TaiCapabilitiesView / TaiReadersPanel row → CloudMaySee; PAID_SIGHT_OF_CAPABILITY' }, async () => {
    fresh(); clearSight(); await mount();
    try {
      const rows = PAID_SEEABLE.filter(x => sws(x.source).length);
      assert.ok(rows.length >= 8, `${rows.length} sources have their switch on a row`);
      for (const [source, cap] of CARDS) assert.ok(q(`[data-tai-capability="${cap}"] > .tai-source-cloud [data-tai-cloud-may-see="${source}"]`), `${cap}: ${source} on its own row`);
      assert.ok(qa('[data-tai-mail-account]').every(a => a.querySelector('.tai-source-cloud [data-tai-cloud-may-see="mail"]')), 'each Mail account row has it');
      assert.ok(rows.every(x => sws(x.source).every(s => s.getAttribute('aria-checked') === 'false')), 'all off');
      assert.equal(q('[data-tai-paid-sight-card], [data-tai-paid-sight-tag]'), null, 'no second list of them');
      assert.equal(localStorage.getItem(PAID_SIGHT_KEY), null, 'opening the page stores nothing'); assert.equal(writes().length, 0);
    } finally { await unmount(); }
  });

  await provesAsync({ ...C, id: 'v6887.s4.p5.a_row_changes_only_itself_is_kept_and_survives_a_remount', sourceRef: 'CloudMaySee Toggle → setPaidMaySee' }, async () => {
    fresh(); clearSight(); await mount();
    try {
      const own = checked('sense.calendar.read');
      await click(paidSwitch('calendar'));
      assert.equal(onOf('calendar'), true);
      assert.deepEqual(loadPaidSight(), { calendar: true }); assert.deepEqual(JSON.parse(localStorage.getItem(PAID_SIGHT_KEY)!), { calendar: true }, 'kept on this Mac in the one key');
      assert.equal(onOf('mail'), false, 'no other source moved'); assert.equal(checked('sense.calendar.read'), own, 'the row\'s own On switch did not move');
      assert.equal(writes().length, 0, 'no consent was armed or disarmed'); assert.equal(ledger['calendar-read']!.armed, false);
      await click(paidSwitch('mail')); await click(paidSwitch('memory'));
      assert.deepEqual(loadPaidSight(), { calendar: true, mail: true, memory: true });
      assert.ok(sws('mail').every(s => s.getAttribute('aria-checked') === 'true'), 'every Mail account row follows');
    } finally { await unmount(); }
    await mount();
    try {
      for (const s of ['calendar', 'mail', 'memory']) assert.equal(onOf(s), true, `${s} is still on after a remount`);
      assert.equal(onOf('notes'), false);
      await click(paidSwitch('calendar'));
      assert.equal(onOf('calendar'), false); assert.deepEqual(loadPaidSight(), { mail: true, memory: true }, 'off removes it');
      await act(async () => { setPaidMaySee('notes', true); await settle(); });
      assert.equal(onOf('notes'), true, 'a change made elsewhere shows at once');
      assert.equal(writes().length, 0);
    } finally { await unmount(); clearSight(); }
  });

  await provesAsync({ ...C, id: 'v6887.s4.p5.the_overview_master_turns_every_source_off_and_brings_back_those_that_were_on', sourceRef: 'TaiControls → controls.ts setMaster(cloud-see)' }, async () => {
    fresh(); clearSight(); setPaidMaySee('calendar', true); setPaidMaySee('shelf', true); await workspace();
    try {
      await click(master()); assert.deepEqual(loadPaidSight(), {}, 'every source off');
      await click(master()); assert.deepEqual(loadPaidSight(), { calendar: true, shelf: true }, 'the ones that were on');
      assert.equal(writes().length, 0, 'no consent was written');
    } finally { await unmount(); clearSight(); }
  });

  await provesAsync({ ...C, id: 'v6887.s4.p6.zero_egress_turns_every_source_off_and_leaves_the_paid_card_and_a_row_turns_it_off', sourceRef: 'TaiControls Zero-egress master → setZeroEgress; CloudMaySee → setPaidMaySee' }, async () => {
    fresh(); clearSight(); resetPaidBrainForTests(); setPaidMaySee('calendar', true); setPaidMaySee('memory', true); await workspace();
    try {
      selectPaidCard(true); assert.ok(paidChoice());
      await click(zeroMaster()); assert.equal(loadCloudPrefs().zeroEgress, true);
      assert.deepEqual(loadPaidSight(), {}, 'every source is off'); assert.equal(paidChoice(), null, 'the paid card is left');
      await click(zeroMaster()); assert.equal(loadCloudPrefs().zeroEgress, false); assert.equal(paidChoice(), null, 'the card does not come back');
      // a source turned on while Zero-egress is on turns Zero-egress off, and its row says so
      await click(zeroMaster()); assert.equal(loadCloudPrefs().zeroEgress, true);
      await tab('Permissions & Sources');
      assert.ok(sws('calendar').every(s => s.getAttribute('aria-checked') === 'false'), 'the rows show them off');
      await click(paidSwitch('notes'));
      assert.equal(loadCloudPrefs().zeroEgress, false, 'Zero-egress is off now'); assert.deepEqual(loadPaidSight(), { notes: true });
      assert.equal(q('[data-tai-paid-sight-zero]')!.textContent, ZERO_EGRESS_OFF_LINE);
    } finally { await unmount(); clearSight(); resetPaidBrainForTests(); }
  });
} finally { setNativeTransportForTests(null); setDispatchInputsForTests(null as never); resetDispatcherForTests(); }
finishEvidenceSuite('v6.8.8.7 s4 Gate P5 mounted: what a paid brain may see is on each source\'s own row');
