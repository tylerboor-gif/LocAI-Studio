// v6.8.8 Gate C — the page the rail layout test opens in headless Chrome (tests/mounted-ui/v688-gate-c-rail-layout.ts, run
// by ./run.mjs). TAI's settings rail at 270 px with the app's own stylesheet: the real Apple Cloud card (AppleCloudSettings)
// and, beneath it, the real Ambient listening card with Wake phrases and time open (AmbientListeningSetting, off). No
// launcher: every request answers 404, which the rail treats as "not checked". Nothing is captured or sent.
import '../../../src/index.css';
import { createRoot } from 'react-dom/client';
import { AppleCloudSettings } from '../../../src/components/TaiCloudLanes';
import { AmbientListeningSetting } from '../../../src/components/TaiAlwaysOnPanel';

export const RAIL_PX = 270;
globalThis.fetch = (async () => new Response('{}', { status: 404, headers: { 'Content-Type': 'application/json' } })) as typeof fetch;

type Box = { left: number; top: number; right: number; bottom: number; width: number; height: number };
const boxOf = (e: Element | null): Box | null => { if (!e) return null; const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
const q = (sel: string) => document.querySelector(sel);
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

/** The boxes that matter, in the scheme the browser is emulating now. */
async function run() {
  await wait(150);
  const card = q('[data-tai-cloud-use]'), group = card?.querySelector('[role="radiogroup"]') ?? null;
  const radios = group ? Array.from(group.querySelectorAll<HTMLElement>('[role="radio"]')) : [];
  const wake = q('[data-tai-ambient-setup]'), heyTy = q('[role="switch"][aria-label="Also wake on Hey Ty"]');
  return {
    dark: matchMedia('(prefers-color-scheme: dark)').matches,
    rail: boxOf(q('[data-rail]')), card: boxOf(card), group: boxOf(group), help: boxOf(q('[data-tai-cloud-use-help]')),
    radios: radios.map(r => ({ text: r.textContent, box: boxOf(r), truncated: r.scrollWidth > r.clientWidth + 1, checked: r.getAttribute('aria-checked') })),
    groupClass: group?.className ?? null,
    ambient: boxOf(q('[data-tai-ambient-setting] > div')),
    wake: boxOf(wake), heyTy: boxOf(heyTy), heyTyClass: heyTy?.className ?? null,
    fields: Array.from(wake?.querySelectorAll('input') ?? []).map(i => boxOf(i)),
    cardBg: card ? getComputedStyle(card).backgroundColor : null, cardText: card ? getComputedStyle(card).color : null,
  };
}
(window as unknown as { railLayout: unknown }).railLayout = { run };
const off = { armed: false, wakePhrases: ['Hey TAI'], until: null, endedBy: null };
createRoot(document.getElementById('root')!).render(
  <aside data-rail style={{ width: RAIL_PX, padding: 10, boxSizing: 'border-box', background: 'var(--bg)' }}>
    <div className="tai-contextual-settings">
      <AppleCloudSettings />
      <AmbientListeningSetting ambient={off} modeLabel="Qwen + Apple Intelligence" canArm onArm={() => undefined} onDisarm={() => undefined} />
    </div>
  </aside>);
