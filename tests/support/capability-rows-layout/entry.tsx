// v6.8.8 K2 (item 9; cards since v6.8.8.3 corrective G2) — the page the capability-rows layout test opens in headless Chrome (tests/mounted-ui/
// v688-k2-capability-rows-layout.ts, run by ./run.mjs): TAI › What TAI can do (the real TaiCapabilitiesWorkspace) with the
// app's own stylesheet, at the browser's full width. A stand-in launcher answers LocAI's consent list, the Reminders lists,
// the Mail accounts and macOS's answers (Calendar not asked yet, so one row shows "Cannot run" and its one button); every
// other request answers 404. Nothing is captured or sent.
import '../../../src/index.css';
import { createRoot } from 'react-dom/client';
import { TaiCapabilitiesView } from '../../../src/components/TaiCapabilitiesView';
import { SettingLayout } from '../../../src/components/ui';
import { setDispatchInputsForTests } from '../../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../../src/utils/tai/capabilities/resolve';
import { loadShortcutPrefs } from '../../../src/utils/tai/shortcutPrefs';
import { loadCloudPrefs } from '../../../src/utils/tai/cloudPrefs';

const STANDING = ['calendar-read', 'spotlight', 'reminders-read', 'mail-read', 'contacts-read', 'browser-read'];
const ledger = STANDING.map(id => ({ id, kind: 'standing', canStand: true, expiresAt: null, armed: id === 'spotlight' || id === 'mail-read' || id === 'browser-read', standing: true, armedAt: 1_700_000_000_000,
  ...(id === 'spotlight' ? { scopes: ['/fixture/a', '/fixture/b'] } : {}), ...(id === 'mail-read' ? { accounts: ['acct-a'] } : {}) }));
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
const frame = (result: unknown) => new Response(`${JSON.stringify({ t: 'result', result })}\n`);
globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
  const path = String(url).replace(/^\/launcher/, ''), body = init?.body ? JSON.parse(String(init.body)) : {};
  if (path === '/tai/native/consent') return json({ capabilities: ledger, log: [] });
  if (path === '/tai/native/invoke' && body.module === 'reminders' && body.op === 'lists') return frame({ lists: [{ id: 'l1', name: 'Errands', open: 3 }, { id: 'l2', name: 'Groceries', open: 7 }] });
  if (path === '/tai/native/invoke' && body.module === 'mail' && body.op === 'accounts') return frame({ accounts: [{ id: 'acct-a', name: 'Home', kind: 'icloud', supported: true, enabled: true }, { id: 'acct-b', name: 'Work', kind: 'gmail', supported: true, enabled: true }] });
  return json({}, 404);
}) as typeof fetch;
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
setDispatchInputsForTests((): ResolverInputs => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [
  mod('calendar', { operations: ['upcoming', 'create', 'deleteCreated', 'requestAccess'], permission: { calendar: 'not-requested' } }), mod('spotlight', { operations: ['search'] }),
  mod('reminders', { operations: ['read', 'lists'], permission: { reminders: 'granted' } }), mod('contacts', { operations: ['search', 'contact'], permission: { contacts: 'granted' } }),
  mod('mail', { operations: ['read', 'message', 'accounts'] }), mod('shortcuts', { operations: ['list', 'run'] }), mod('imageSource', { operations: ['look'] }), mod('language', { operations: ['analyze'] })] } } } as never,
  consent: { capabilities: ledger } as never, shortcuts: loadShortcutPrefs(), cloud: loadCloudPrefs(), reserved: { 'TAI Save to Notes': true, 'TAI Read Note': false, 'TAI Cloud': true, 'TAI ChatGPT': false }, navigator: true }));

type Box = { left: number; top: number; right: number; bottom: number; width: number; height: number };
const boxOf = (e: Element | null): Box | null => { if (!e) return null; const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

/** Every ability card's boxes, at the width the browser has now (v6.8.8.3 corrective G2: cards, not rows). */
async function run() {
  await wait(300);
  const rows = Array.from(document.querySelectorAll<HTMLElement>('[data-tai-capabilities] [data-tai-capability]')).filter(r => r.offsetParent !== null);
  return {
    width: window.innerWidth, scrollWidth: document.documentElement.scrollWidth,
    rows: rows.map(r => {
      const head = r.querySelector(':scope > .ui-card-head'), label = head?.querySelector('.ui-card-title') ?? null, status = head?.querySelector('[data-tai-ability-status]') ?? null;
      const control = head?.querySelector(':scope > .ui-card-control') ?? null, text = r.querySelector(':scope > .ui-card-text');
      const children = Array.from(r.querySelectorAll<HTMLElement>('*')).filter(e => e.offsetParent !== null && e.getClientRects().length);
      const out = children.filter(e => { const b = e.getBoundingClientRect(), o = r.getBoundingClientRect(); return b.width > 0 && (b.left < o.left - 1 || b.right > o.right + 1); }).length;
      return { id: r.getAttribute('data-tai-capability'), cls: r.className, row: boxOf(r), head: boxOf(head), label: boxOf(label), status: boxOf(status), control: boxOf(control), text: boxOf(text),
        switches: r.querySelectorAll(':scope > .ui-card-head [role="switch"]').length, allSwitches: Array.from(r.querySelectorAll('[role="switch"]')).filter(s => !s.closest('[data-tai-paid-sight]')).length, cannotRun: /Cannot run/.test(r.textContent ?? ''), out };
    }),
    rawPills: document.querySelectorAll('[data-tai-capabilities] .locai-pill').length,
    oldRows: document.querySelectorAll('[data-tai-capabilities] .ui-setting-row:not(.is-beside)').length,
  };
}
(window as unknown as { capLayout: unknown }).capLayout = { run };
// v6.8.8.9 s9 (S1): the workspace opens on Controls (the masters, no ability card); every area's cards are the view with no group.
createRoot(document.getElementById('root')!).render(<main data-page style={{ padding: 24, boxSizing: 'border-box', background: 'var(--bg)' }}>{/* v6.8.8.11 s2: as the page gives it (TaiWorkspaceFrame.tsx): a setting's control beside its label */}<SettingLayout kind="beside"><TaiCapabilitiesView /></SettingLayout></main>);
