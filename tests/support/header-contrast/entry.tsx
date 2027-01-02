// v6.9 session 3 (Gate A): the two pages tests/mounted-ui/v69-s3-header-and-contrast.tsx opens in headless Chrome (./run.mjs), with the app's
// own stylesheet. `?page=bench`: the real page header and Test Bench. `?page=blocks`: the shared buttons and red notice on the page and on a
// card, a code block, the six header tab strips and a chosen list filter. No network.
import '../../../src/index.css';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { TestBench } from '../../../src/pages/TestBench';
import { StudioPageHeader } from '../../../src/components/StudioRail';
import { PageHeaderNav } from '../../../src/components/LocalSurfaceHeader';
import { MessageContent } from '../../../src/components/MessageContent';
import { Button, ChipFilter, Surface } from '../../../src/components/ui';

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as T | null;
const $$ = (s: string, root: ParentNode = document) => Array.from(root.querySelectorAll<HTMLElement>(s));
const until = async (ok: () => unknown, what: string) => { const end = Date.now() + 8000; while (!ok()) { if (Date.now() > end) throw new Error(`${what} did not show`); await wait(20); } };
globalThis.fetch = (async () => new Response('{}', { headers: { 'Content-Type': 'application/json' } })) as unknown as typeof fetch;
const settle = async () => { await wait(60); for (const t of document.getAnimations()) if (t instanceof CSSTransition) t.finish(); };
const scheme = () => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
const shell = (children: React.ReactNode) => flushSync(() => createRoot($('#root')!).render(
  <div className="app-shell" data-ui="studio" data-space="hub" data-page="hub-bench" style={{ display: 'block' }}>
    <main className="main-content scrollbar-thin" style={{ height: '100vh', boxSizing: 'border-box' }}>{children}</main>
  </div>));

/* ── Test Bench under its header ── */
async function bench() {
  shell(<>
    <StudioPageHeader space="Hub · Studio" page="Test Bench" surfaceKey="hub-bench" hint="Qualify a candidate against known contracts. $0 deterministic." />
    <div data-page-mount="hub-bench" style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, minWidth: 0, width: '100%', height: '100%' }}><TestBench runs={[]} active /></div>
  </>);
  await until(() => $$('.studio-pagehead-row [data-page-header-nav="test-bench"] button').length === 4, 'the four views in the page header');
  await settle();
  const nav = $('[data-page-header-nav="test-bench"]')!, row = $('.studio-pagehead-row')!;
  const n = nav.getBoundingClientRect(), rw = row.getBoundingClientRect(), title = $('.studio-pagetitle')!.getBoundingClientRect();
  const hit = (a: DOMRect, b: DOMRect) => a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
  const inside = (o: DOMRect, i: DOMRect) => i.left >= o.left - 1 && i.right <= o.right + 1 && i.top >= o.top - 1 && i.bottom <= o.bottom + 1;
  const controls = $$('.bench :is(button, input, select, textarea, label, a[href], summary)').filter(e => e.getBoundingClientRect().height > 0);
  return { scheme: scheme(), width: innerWidth, controls: controls.length, onTitle: hit(n, title),
    onControls: controls.filter(c => hit(n, c.getBoundingClientRect())).map(c => c.textContent?.slice(0, 40)),
    clipped: [nav, ...$$('button', nav)].filter(b => b.scrollWidth > b.clientWidth + 1 || !inside(rw, b.getBoundingClientRect())).map(b => b.textContent),
    pageOver: Math.max(document.documentElement.scrollWidth - innerWidth, $('.bench')!.scrollWidth - $('.bench')!.clientWidth), navRight: Math.round(n.right) };
}

/* ── colours as Chrome computes them: rgb(), rgba() and color-mix's color(srgb r g b / a) ── */
type C = [number, number, number, number];
function parse(s: string): C {
  const nums = (t: string) => t.split(/[\s,/]+/).filter(Boolean).map(Number);
  let m = /^rgba?\(([^)]*)\)$/.exec(s);
  if (m) { const [r, g, b, a = 1] = nums(m[1]!); return [r! / 255, g! / 255, b! / 255, a]; }
  m = /^color\(srgb ([^)]*)\)$/.exec(s);
  if (m) { const [r, g, b, a = 1] = nums(m[1]!); return [r!, g!, b!, a]; }
  throw new Error(`a colour the test cannot read: ${s}`);
}
const over = (top: C, under: C): C => [0, 1, 2].map(i => top[i]! * top[3] + under[i]! * (1 - top[3])).concat(1) as C;
const lum = (c: C) => { const l = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * l(c[0]) + 0.7152 * l(c[1]) + 0.0722 * l(c[2]); };
const ratio = (a: C, b: C) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };
/** An element's words against every background between it and `ground` (the box painted with the page's --bg). */
function contrast(el: HTMLElement, ground: HTMLElement) {
  const layers: C[] = [];
  for (let e: HTMLElement | null = el; e && e !== ground; e = e.parentElement) layers.push(parse(getComputedStyle(e).backgroundColor));
  const page = parse(getComputedStyle(ground).backgroundColor);
  if (page[3] !== 1) throw new Error('the page colour --bg is not opaque');
  const behind = layers.reverse().reduce((u, t) => over(t, u), page);
  return Math.round(ratio(over(parse(getComputedStyle(el).color), behind), behind) * 100) / 100;
}

/* ── the shared blocks ── */
const SURFACES = ['squad', 'ledger', 'decision-lab', 'tia-checkup', 'about', 'test-bench'];
const three = <><Button variant="primary" data-c="primary">Run it</Button><Button variant="danger" data-c="danger">Delete it</Button><div className="ui-alert" data-c="alert">It did not work.</div></>;
async function blocks() {
  shell(<div data-ground style={{ background: 'var(--bg)' }}>
    <div data-on="page">{three}</div>
    <Surface data-on="surface">{three}</Surface>
    {SURFACES.map(s => <PageHeaderNav key={s} label={s} surface={s}><button type="button" role="tab" className="on">Chosen</button><button type="button" role="tab">Other</button></PageHeaderNav>)}
    <ChipFilter label="Which" value="a" onChange={() => {}} chips={[{ id: 'a', label: 'Chosen' }, { id: 'b', label: 'Other' }]} />
    <button type="button" data-before>before the code</button>
    <MessageContent text={'```html\n<p>hello</p>\n```'} />
  </div>);
  await until(() => $$('[data-code-actions] button').length === 3, 'the code block’s buttons');
  await settle();
  const ground = $('[data-ground]')!;
  const ratios = Object.fromEntries(['page', 'surface'].flatMap(on => ['primary', 'danger', 'alert'].map(c => [`${c} on the ${on}`, contrast($(`[data-on="${on}"] [data-c="${c}"]`)!, ground)])));
  const look = (e: HTMLElement) => { const c = getComputedStyle(e); return `${c.backgroundColor} | ${c.borderTopColor} | ${c.color}`; };
  const pills = Object.fromEntries(SURFACES.map(s => [s, look($(`[data-page-header-nav="${s}"] button.on`)!)]));
  const code = $$('[data-code-actions] button').map(b => ({ name: b.textContent!.replace(/^\W+/, ''), height: b.getBoundingClientRect().height, font: parseFloat(getComputedStyle(b).fontSize), type: b.getAttribute('type') }));
  return { scheme: scheme(), ratios, pills, unchosen: look($('[data-page-header-nav="squad"] button:not(.on)')!), chip: look($('.ui-chip.is-selected')!), code };
}
/** After a real Tab press: what has the keyboard, and the ring it shows. */
async function focused() {
  await settle();
  const e = document.activeElement as HTMLElement, c = getComputedStyle(e);
  return { name: e.textContent!.replace(/^\W+/, ''), keyboard: e.matches(':focus-visible'), ring: c.boxShadow !== 'none' || (c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) > 0) };
}
(window as unknown as { nmLayout: unknown }).nmLayout = { bench, blocks, focused, before: () => $('[data-before]')!.focus() };
