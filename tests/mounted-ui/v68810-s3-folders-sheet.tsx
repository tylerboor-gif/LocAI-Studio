// v6.8.8.10 session 3, Gate 0 (0.4) mounted: the "Folders TIA may search" sheet opens on the app shell, out of the capability card.
// Cause (Ty's 12-20 Abilities > This Mac: the sheet opened inside the narrow card, its text box squeezed over the card's text): it was
// rendered in the card's own glass surface. The real TaiCapabilitiesView and ui onShell over a stand-in launcher (a consent ledger,
// as v688-k2-capability-rows.tsx keeps). Mounted, $0, no macOS prompt.
// Proves: switching Find files on opens the sheet with no [data-tai-capability] ancestor, under .app-shell when one exists (else body),
// and it still takes folders and arms; the Your documents sheet is outside its card the same way; closing it removes it.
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
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v688.k2.one_row_per_capability', evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = (ms = 60) => new Promise(r => setTimeout(r, ms));

// ── a stand-in launcher: LocAI's consent ledger, Reminders lists, Mail accounts, macOS's answers ──────────────────
type Row = { id: string; kind: 'standing'; armed: boolean; standing?: boolean; canStand: boolean; scopes?: string[] | null; accounts?: string[] | null; exclude?: string[] | null; armedAt?: number | null; lastUsedAt?: number | null; expiresAt: null };
const STANDING = ['calendar-read', 'spotlight', 'reminders-read', 'mail-read', 'contacts-read', 'browser-read', 'documents-write'];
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
    if ((cap === 'spotlight' || cap === 'documents-write') && !(body.scopes?.length)) return json({ error: 'Choose at least one folder.' }, 400);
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


const shell = document.querySelector('.app-shell') as HTMLElement;   // the test document's own shell (tests/support/setup.ts)
const shellParent = shell.parentElement!;
const gq = (sel: string) => document.querySelector(sel) as HTMLElement | null;

try {
  await provesAsync({ ...C, id: 'v68810.s3.0_4.the_folders_sheet_is_rendered_outside_the_capability_card_under_the_app_shell', sourceRef: 'TaiCapabilitiesView folders Popover; ui/index.tsx onShell' }, async () => {
    fresh();
    await mount();
    try {
      for (const id of ['sense.spotlight.search', 'files.documents']) {
        await click(sw(id));
        const sheet = gq('[data-tai-folders-sheet][role="dialog"]');
        assert.ok(sheet, `${id}: switching it on opens the folder sheet`);
        assert.equal(sheet!.closest('[data-tai-capability]'), null, `${id}: not inside a capability card`);
        assert.equal(host.contains(sheet), false, `${id}: not inside the page's own tree`);
        assert.ok(shell.contains(sheet), `${id}: it sits under .app-shell`); assert.ok(sheet!.closest('.app-shell'));
        assert.equal(writes().length, 0, 'nothing is armed before a folder is chosen');
        await click(gq('[data-tai-folders-cancel]'));
        assert.equal(gq('[data-tai-folders-sheet]'), null, `${id}: closed`);
      }
      // it still works from the shell: choose a folder, turn on
      await click(sw('sense.spotlight.search'));
      const area = gq('[data-tai-folders]')!;
      await act(async () => { (area as unknown as Record<string, Record<string, (e: unknown) => void>>)[Object.keys(area).find(k => k.startsWith('__reactProps$'))!]!.onChange({ target: { value: '/fixture/one\n' } }); await settle(); });
      await click(gq('[data-tai-folders-save]'));
      assert.deepEqual(writes().map(c => [c.path, c.body?.capability, c.body?.scopes]), [['/tai/native/consent/arm', 'spotlight', ['/fixture/one']]]);
      assert.equal(gq('[data-tai-folders-sheet]'), null); assert.equal(checked('sense.spotlight.search'), 'true');
    } finally { await unmount(); }
  });

  await provesAsync({ ...C, id: 'v68810.s3.0_4.with_no_app_shell_the_sheet_sits_under_the_body_and_still_outside_the_card', sourceRef: 'ui/index.tsx onShell (fallback)' }, async () => {
    fresh(); shell.remove();   // no shell: onShell falls back to body
    await mount();
    try {
      await click(sw('sense.spotlight.search'));
      const sheet = gq('[data-tai-folders-sheet][role="dialog"]');
      assert.ok(sheet); assert.equal(sheet!.closest('[data-tai-capability]'), null); assert.equal(sheet!.closest('.app-shell'), null);
      assert.ok(sheet!.closest('.ui-popover-layer')!.parentElement === document.body, 'its layer is a child of body');
      await click(gq('[data-tai-folders-cancel]'));
    } finally { await unmount(); shellParent.appendChild(shell); }
  });
} finally { setNativeTransportForTests(null); setDispatchInputsForTests(null); resetShortcutPrefsForTests(); saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS }); host.remove(); if (!shell.isConnected) shellParent.appendChild(shell); }

finishEvidenceSuite('v68810-s3-folders-sheet · mounted · $0');
