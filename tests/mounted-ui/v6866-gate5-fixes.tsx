// v6.8.6.6 Gate 5 — the owner's composer fix and the ambient expiry carry-forward from the v6.8.6.5 RCA.
//  5a: the destination list opens only when "/" is typed first (full and Mini composers), never on focus, click or an
//      empty-field ArrowDown; deleting the "/" or Esc closes it.
//  5c: an ambient-listening consent past its time is expired wherever it is read: the raw expiry, status and
//      authorization agree, the ledger's own expire event comes once, and nothing re-arms it.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { LabComposer } from '../../src/components/LabComposer';
import { useLabComposer } from '../../src/utils/testLab/useLabComposer';
import { createConsentLedger } from '../../scripts/tai-native/consent.mjs';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';
import { prohibitedLauncherCalls } from '../support/launcherRoutes';

const settle = async () => { await act(async () => { await new Promise(r => setTimeout(r, 30)); }); };
const props = (el: Element) => (el as unknown as Record<string, Record<string, (e?: unknown) => void>>)[Object.keys(el).find(k => k.startsWith('__reactProps'))!];
const type = async (host: Element, text: string) => { await act(async () => props(host.querySelector('#tl-command')!).onChange({ target: { value: text } })); await settle(); };
const key = async (host: Element, k: string) => { await act(async () => props(host.querySelector('#tl-command')!).onKeyDown({ key: k, preventDefault() {} })); await settle(); };
const menuOpen = (host: Element) => !!host.querySelector('#tl-commands');

for (const presentation of ['full', 'mini'] as const) {
  await provesAsync({ claim: undefined as never, id: `v6866.g5a.slash_menu_only_on_slash.${presentation}`, evidence: ['production-mount', 'production-behavior'], sourceRef: 'LabComposer textarea (no focus/click opener) + useLabComposer.update/onKeyDown' }, async () => {
    function Harness() { const m = useLabComposer({ active: true, onNavigate: async () => 'committed' }); return <LabComposer m={m} quick presentation={presentation} conversationHint="Talk to TAI" />; }
    const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
    try {
      await act(async () => root.render(<Harness />)); await settle();
      const input = host.querySelector('#tl-command')!;
      const p = props(input);
      if (p.onFocus) await act(async () => p.onFocus({}));
      if (p.onClick) await act(async () => p.onClick({}));
      await settle();
      assert.equal(menuOpen(host), false, 'clicking or focusing the empty field does not open the destination list');
      await key(host, 'ArrowDown'); assert.equal(menuOpen(host), false, 'ArrowDown in an empty field does not open it');
      await type(host, 'hello'); assert.equal(menuOpen(host), false, 'ordinary text does not open it');
      await type(host, ''); await type(host, '/'); assert.equal(menuOpen(host), true, '"/" as the first character opens it');
      await type(host, ''); assert.equal(menuOpen(host), false, 'deleting the "/" closes it');
      await type(host, '/gen'); assert.equal(menuOpen(host), true);
      await key(host, 'Escape'); assert.equal(menuOpen(host), false, 'Esc closes it');
      if (p.onClick) await act(async () => props(host.querySelector('#tl-command')!).onClick({}));
      await settle(); assert.equal(menuOpen(host), false, 'a click does not reopen it after Esc');
    } finally { await act(async () => root.unmount()); host.remove(); }
  });
}

proves({ claim: undefined as never, id: 'v6866.g5c.ambient_expiry_is_consistent_everywhere', evidence: 'production-behavior', sourceRef: 'consent.mjs expiresAt → expireStanding; status; authorize(voice,start,{ambient})' }, () => {
  let t = new Date(2026, 10, 9, 10, 0).getTime();
  const ledger = createConsentLedger({ selfRoot: mkdtempSync(join(tmpdir(), 'v6866-ambient-')), now: () => t, write: false });
  const events: string[] = [];
  ledger.onChange((e: { capability: string; action: string; reason?: string }) => { if (e.capability === 'ambient-listening') events.push(`${e.action}:${e.reason ?? ''}`); });
  const armed = ledger.arm('ambient-listening', { minutes: 1 });
  assert.equal(ledger.expiresAt('ambient-listening'), armed.expiresAt);
  assert.equal(ledger.authorize('voice', 'start', { ambient: true }, null).ok, true, 'armed: allowed');
  // Time passes the expiry and nobody has run the expiry timer yet (the RCA's race): every reader agrees it ended.
  t = armed.expiresAt! + 1;
  assert.equal(ledger.expiresAt('ambient-listening'), null, 'the raw expiry reads as ended');
  assert.deepEqual(events, ['arm:', 'expire:timeout'], 'reading it reported the expiry once, in order');
  const caps = ledger.state() as Array<{ id: string; armed: boolean | null; expiresAt: number | null }>;
  const row = caps.find(c => c.id === 'ambient-listening');
  assert.ok(row, 'status lists ambient listening'); assert.equal(row!.armed, false); assert.equal(row!.expiresAt, null);
  const denied = ledger.authorize('voice', 'start', { ambient: true }, null);
  assert.equal(denied.ok, false, 'authorization denies it'); assert.equal((denied as { code?: string }).code, 'consent');
  ledger.expireDue();
  assert.deepEqual(events, ['arm:', 'expire:timeout'], 'the timer arriving late adds no second expiry and re-arms nothing');
});

proves({ claim: undefined as never, id: 'v6866.g5c.route_aware_counter_still_forbids_side_effects', evidence: 'production-behavior', sourceRef: 'tests/support/launcherRoutes.ts (used by tai-void-composer and v684-tai-stage)' }, () => {
  const allowed = [{ method: 'POST', path: '/launcher/tai/pocket/trace' }, { method: 'GET', path: '/launcher/tai/pocket/voices' }, { method: 'GET', path: '/launcher/tai/retired/background-presence' },
    { method: 'GET', path: '/launcher/tai/remote/stop?after=0&wait=0' }, { method: 'GET', path: '/launcher/tai/native/consent' }];
  assert.deepEqual(prohibitedLauncherCalls(allowed), [], 'the captured local readiness calls are not sends, spends or mic starts');
  const forbidden = [{ method: 'POST', path: '/launcher/tai/speech/command' }, { method: 'POST', path: '/launcher/tai/local/start' }, { method: 'POST', path: '/launcher/tai/local/generate' },
    { method: 'POST', path: '/launcher/tai/native/consent/arm' }, { method: 'POST', path: '/launcher/tai/native/look' }, { method: 'POST', path: '/launcher/tai/remote/send' },
    { method: 'GET', path: '/launcher/providers/openai' }, { method: 'POST', path: '/launcher/tai/pocket/load' }, { method: 'PUT', path: '/launcher/tai/memory/x' }];
  assert.equal(prohibitedLauncherCalls(forbidden).length, forbidden.length, 'every mic start, model session, consent change, capture, send and provider call is still caught');
});

finishEvidenceSuite();
