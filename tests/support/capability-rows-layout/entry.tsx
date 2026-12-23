// v6.8.8 K2 (item 9; cards since v6.8.8.3 corrective G2) — the page the capability-rows layout test opens in headless Chrome (tests/mounted-ui/
// v688-k2-capability-rows-layout.ts, run by ./run.mjs): TAI › What TAI can do (the real TaiCapabilitiesWorkspace) with the
// app's own stylesheet, at the browser's full width. A stand-in launcher answers LocAI's consent list, the Reminders lists,
// the Mail accounts and macOS's answers (Calendar not asked yet, so one row shows "Cannot run" and its one button); every
// other request answers 404. Nothing is captured or sent.
import '../../../src/index.css';
import { createRoot } from 'react-dom/client';
import { TaiCapabilitiesView } from '../../../src/components/TaiCapabilitiesView';
import { TaiWorkspaceFrame } from '../../../src/components/TaiWorkspaceFrame';
import { TaiMemoryPanel } from '../../../src/components/TaiMemoryPanel';
import { TaiTriggersPanel } from '../../../src/components/TaiTriggersPanel';
import { TaiAllowed } from '../../../src/components/TaiAllowed';
import { TaiKeepSettings } from '../../../src/components/TaiKeepSettings';
import { LookSourcesSettings } from '../../../src/components/LookSourcesSettings';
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
  // the Memory page: made-up memories
  if (path === '/tai/memory/status') return json({ manifest: {}, memories: 1, bySource: {}, vectors: {}, pending: 0, path: '/made-up', journal: '', embedderAvailable: false });
  if (path.startsWith('/tai/memory/list')) return json({ memories: [{ id: 'm1', text: 'A made-up memory that is long enough to wrap. '.repeat(8), kind: 'fact', source: 'owner', sourceRefs: [], createdAt: 1_700_000_000_000, updatedAt: 1_700_000_000_000, labels: ['studio'] }] });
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

/** Every source row's boxes and each page's width, at the width the browser has now. */
async function run() {
  await wait(400);
  const rows = Array.from(document.querySelectorAll<HTMLElement>('[data-tai-capabilities] [data-tai-capability]')).filter(r => r.offsetParent !== null);
  const widths = Object.fromEntries([['abilities', '[data-tai-capabilities]'], ['memory', '[data-tai-memory]'], ['checkup', '.ins-lens > *']].map(([k, sel]) => [k, boxOf(document.querySelector(sel!))?.width ?? 0]));
  // v6.8.8.11 Gate Z.0: what each pane is given and takes. A pane that is not drawn has no box.
  const shown = (sel: string) => Array.from(document.querySelectorAll<HTMLElement>(sel)).filter(e => e.offsetParent !== null).map(e => boxOf(e)!);
  const canvas = Object.fromEntries([['abilities', 'tai-capabilities'], ['memory', 'tai-memory']].map(([k, a]) => [k, boxOf(document.querySelector(`[data-tai-workspace="${a}"] > .tai-workspace-content`))?.width ?? 0]));
  return {
    width: window.innerWidth, scrollWidth: document.documentElement.scrollWidth, widths, canvas,
    lens: boxOf(document.querySelector('.ins-lens'))?.width ?? 0,
    groups: shown('[data-tai-permission-groups] > section'), perms: boxOf(document.querySelector('[data-tai-permission-groups]')),
    split: shown('[data-tai-auto-split] > *'), memory: ['.tmem-side', '.tmem-pane', '.tmem-brief'].map(s => shown(s)[0] ?? null),
    rows: rows.map(r => {
      const q = (s: string) => boxOf(r.querySelector(s));
      const children = Array.from(r.querySelectorAll<HTMLElement>('*')).filter(e => e.offsetParent !== null && e.getClientRects().length);
      const out = children.filter(e => { const b = e.getBoundingClientRect(), o = r.getBoundingClientRect(); return b.width > 0 && (b.left < o.left - 1 || b.right > o.right + 1); }).length;
      return { id: r.getAttribute('data-tai-capability'), cls: r.className, row: boxOf(r), title: q(':scope > .tai-source-what > .tai-source-title'), says: q('.tai-source-says'), control: q(':scope > .tai-source-on > *'),
        runs: q(':scope > .tai-source-runs'), cloud: q(':scope > .tai-source-cloud'), onSwitches: r.querySelectorAll(':scope > .tai-source-on [role="switch"]').length, cannotRun: /Cannot run/.test(r.textContent ?? ''), out };
    }),
    rawPills: document.querySelectorAll('[data-tai-capabilities] .locai-pill').length,
  };
}
(window as unknown as { capLayout: unknown }).capLayout = { run };
// v6.8.8.11 s5 (Gate C) and Gate Z.0: each page as the app gives it, inside TaiWorkspaceFrame (the page's own width, 98-v68811-tia-pages.css).
createRoot(document.getElementById('root')!).render(<main data-page style={{ padding: 24, boxSizing: 'border-box', background: 'var(--bg)' }}>
  <TaiWorkspaceFrame area="tai-capabilities"><TaiCapabilitiesView automations={<TaiTriggersPanel />} own={<TaiAllowed />} keep={<TaiKeepSettings />} vision={<LookSourcesSettings />} /></TaiWorkspaceFrame>
  <TaiWorkspaceFrame area="tai-memory"><TaiMemoryPanel /></TaiWorkspaceFrame>
  <div className="ins-lens"><div>Check-up</div></div>
</main>);
