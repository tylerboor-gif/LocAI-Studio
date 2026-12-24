// v6.8.8.13 session 2, Gate C5 — the page tests/mounted-ui/v68813-s2-topbar-layout.tsx opens in headless Chrome (./run.mjs): the
// real StudioTopBar with its real Quick Ask, New models and Ticket pills, inside the app's header, with every stylesheet. The
// right-hand side is App's markup copied with made-up figures; `loaded` is the fullest it gets (eight seats, a failed job, a
// waiting space, the longest backup words).
import '../../../src/index.css';
import '../../../src/utils/hub';   // loaded first, as in the app: the price tables import each other in a ring
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { SeatSpend, StudioTopBar } from '../../../src/components/StudioTopBar';
import { QuickAsk } from '../../../src/components/QuickAsk';
import { NewModelsIndicator } from '../../../src/components/NewModelsIndicator';
import { TicketPill } from '../../../src/components/TicketIntake';
import { GLOBAL_DESTINATIONS } from '../../../src/globalNavigation';

globalThis.fetch = (async () => new Response('{}', { headers: { 'Content-Type': 'application/json' } })) as typeof fetch;
const frames = () => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0))));
const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as T | null;
const SEATS = ['xAI', 'GPT', 'Gemini', 'Kimi', 'Claude', 'DeepSeek', 'GLM', 'Qwen'].map(label => ({ label, glyph: '●', usd: 1234.5678 }));

function Bar({ loaded }: { loaded: boolean }) {
  return <div className="app-shell" data-ui="studio" data-space="xai">
    <header className="topbar">
      <StudioTopBar mark={<div className="topbar-logo"><span className="logo-grok">Grok</span><span className="logo-studio">Studio</span></div>}
        version="0.0.0.0" onOpenReleases={() => {}} activeDestination="hub" activeProvider={null} destinationProviders={{}} onWelcome={false}
        onGoWelcome={() => {}} onSwitchDestination={() => {}} gpuHolder={null} seatRoster={['xai', 'gpt', 'gemini']}
        attention={loaded ? GLOBAL_DESTINATIONS.map(d => ({ space: d.id, note: 'A job is waiting for your approval' })) as never : []}
        quickAsk={<QuickAsk geminiKey="k" models={[{ id: 'gemini-3.5-flash-lite' }] as never} onSpend={() => {}} />}
        ticketTrigger={<><NewModelsIndicator onOpen={() => {}} /><TicketPill providers={[]} /></>} />
      <div className="topbar-right">
        <div className="total-spend" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {loaded && <button className="queue-chip-fail" data-queue>⚠ generation failed</button>}
          <button title="Reset session spend to $0.00">↺</button>
          {loaded ? <SeatSpend seats={SEATS} /> : <><span className="bar-word">Session: </span><strong>$0.0000</strong></>}
          <span className="bar-sep" aria-hidden>·</span>
          <span className="bar-note">Last export:&nbsp;<strong>{loaded ? '30 minutes ago' : 'never'}</strong></span>
          <button data-export>⬇</button>
          <span className="bar-sep" aria-hidden>·</span>
          <button className="locai-pill about-utility" aria-label="About LocAI">ⓘ <span className="bar-label">About LocAI</span></button>
          <button data-archive aria-label="Archive never backed up" style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11 }}>⛨ <span className="bar-label">{loaded ? 'Archive backup out of date' : 'Archive backed up'}</span></button>
        </div>
        <button className="btn btn-ghost btn-icon" data-logout>Log out</button>
      </div>
    </header>
  </div>;
}

const name = (e: Element) => `${e.tagName.toLowerCase()}.${String((e as HTMLElement).className).split(' ')[0]} "${(e.textContent || (e as HTMLInputElement).placeholder || '').trim().slice(0, 24)}"`;

/** Is every control of the bar whole, apart from every other, inside the bar, and what a click at its centre reaches? */
function measure() {
  const bar = $('.topbar')!, edge = bar.getBoundingClientRect(), dests = $('.studio-dests')!, list = dests.getBoundingClientRect();
  const steps = (bar.dataset.tight ?? '').split(' ').filter(Boolean), scrolls = steps.includes('scroll');
  const found: string[] = [];
  const controls = [...bar.querySelectorAll('.studio-mark, .studio-version, .studio-dest, .topbar-search-region :is(button, input), .topbar-right :is(button, strong, .bar-note)')]
    .filter(e => !e.closest('.quickask-pop') && e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden');
  controls.forEach((e, i) => {
    const r = e.getBoundingClientRect(), tab = e.classList.contains('studio-dest');
    if (scrolls && tab) return;   // the row scrolls: a tab out of sight is reached by scrolling it
    if (r.left < edge.left - 0.5 || r.right > edge.right + 0.5) found.push(`outside the bar: ${name(e)}`);
    if (tab && (r.left < list.left - 0.5 || r.right > list.right + 0.5)) found.push(`clipped by the tab row: ${name(e)}`);
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!hit || !(e === hit || e.contains(hit))) found.push(`covered: ${name(e)} by ${hit ? name(hit) : 'nothing'}`);
    for (const o of controls.slice(i + 1)) {
      if (o.contains(e) || e.contains(o) || (scrolls && o.classList.contains('studio-dest'))) continue;
      const q = o.getBoundingClientRect();
      if (Math.min(r.right, q.right) - Math.max(r.left, q.left) > 0.5 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 0.5) found.push(`${name(e)} overlaps ${name(o)}`);
    }
  });
  const region = $('.topbar-search-region')!, rr = region.getBoundingClientRect(), right = $('.topbar-right')!.getBoundingClientRect();
  return {
    steps, found: found.slice(0, 12), tabs: bar.querySelectorAll('.studio-dest').length,
    position: getComputedStyle(region).position, order: rr.left >= list.right - 0.5 && rr.right <= right.left + 0.5,
    words: [...bar.querySelectorAll('.topbar-right .bar-label')].filter(e => e.getBoundingClientRect().width > 0).length,
    tabsCut: dests.scrollWidth - dests.clientWidth, rightInside: right.right <= edge.right + 0.5,
  };
}

let root: ReturnType<typeof createRoot> | null = null;
async function mount(loaded: boolean) {
  root?.unmount(); root = createRoot($('#root')!);
  flushSync(() => root!.render(<Bar key={String(loaded)} loaded={loaded} />));
  await document.fonts.ready; await frames();
}
/** A narrower bar in the same window: what the row does when room is taken away and then given back. */
async function at(width: number | null) { $<HTMLElement>('.app-shell')!.style.width = width ? `${width}px` : ''; await frames(); return measure(); }

async function run() {
  await mount(false); const plain = measure();
  await mount(true); const loaded = measure();
  const narrow = await at(760), back = await at(null);
  // Short of room for the field: it is a button, and pressing it opens the field inside its own panel.
  const short = await at(1100);
  let ask: unknown = null;
  const button = $<HTMLButtonElement>('.quickask-open')!;
  if (button.getBoundingClientRect().width > 0) {
    button.click(); await frames();
    const field = $<HTMLInputElement>('.quickask-input')!, f = field.getBoundingClientRect(), p = $('.quickask-pop')?.getBoundingClientRect();
    const hit = document.elementFromPoint(f.left + f.width / 2, f.top + f.height / 2);
    ask = { focused: document.activeElement === field, inPanel: !!p && f.width > 100 && f.left >= p.left && f.right <= p.right && f.top >= p.top && f.bottom <= p.bottom, onTop: hit === field };
  }
  return { plain, loaded, narrow, back, short: short.steps, ask, scheme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light', ink: getComputedStyle($('.studio-dest')!).color };
}
(window as unknown as { tbLayout: unknown }).tbLayout = { run };
