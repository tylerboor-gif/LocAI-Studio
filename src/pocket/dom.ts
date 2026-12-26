// ── pocket/dom.ts (v6.8.8.14 session 2, Gate A) — small pieces of page for what rides on the liquid ──
//
// The composer's words and buttons are placed by its springs sixty times a second, so they are plain elements and not React's. They are made here, by name and by property: the
// page's own policy allows no style written into markup, and what a model or he wrote is only ever text.
import { PATHS, type IconName } from './parts';
type Child = Node | string | null | undefined | false;
type Props = { class?: string; text?: string; vars?: Record<string, string | number>; on?: Record<string, (e: Event) => void> } & { [k: string]: unknown };
/** An element with its attributes (`aria-*`, `data-*`, others as properties where they are ones), custom properties and children. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, p: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(p)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = String(v); else if (k === 'text') e.textContent = String(v); else if (k === 'vars') for (const [n, x] of Object.entries(v as Record<string, string | number>)) e.style.setProperty(n, String(x));
    else if (k === 'on') for (const [n, f] of Object.entries(v as Record<string, (e: Event) => void>)) e.addEventListener(n, f);
    else if (k.includes('-') || k === 'role' || k === 'for') e.setAttribute(k, String(v)); else (e as unknown as Record<string, unknown>)[k] = v;
  }
  if (tag === 'button' && !p.type) (e as unknown as HTMLButtonElement).type = 'button';
  e.append(...children.filter((c): c is Node | string => !!c)); return e;
}
const NS = 'http://www.w3.org/2000/svg';
export function icon(name: IconName, cls = ''): SVGSVGElement { const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', `ico ${cls}`); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', PATHS[name]); s.append(p); return s; }
export const css = (c: readonly number[]) => `rgb(${c.map(v => Math.round(v * 255)).join(' ')})`;
export const dot = (c: readonly number[], cls = '') => h('i', { class: `dt ${cls}`, vars: { '--d': css(c) }, 'aria-hidden': 'true' });
/** How much larger his text is than iOS's own size, as far as a drop can hold it. */
export const scale = (): number => Math.min(1.3, Math.max(1, (Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 17) / 17));
/** Dollars as LocAI writes a small one. */
export const cash = (n: number): string => (n >= .995 ? `$${n.toFixed(2)}` : n >= .01 ? `$${(Math.round(n * 1000) / 1000).toFixed(3).replace(/0$/, '')}` : n > 0 ? 'under $0.01' : '$0');
/** Closer, where small ones are read side by side. */
export const exact = (n: number): string => (n > 0 && n < .01 ? `$${n.toFixed(4)}` : cash(n));
export const about = (n: number): string => (n < .01 && n > 0 ? cash(n) : `≈ ${cash(n)}`);
