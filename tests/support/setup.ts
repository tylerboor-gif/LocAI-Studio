// v6.4 deterministic suite — browser globals for Node. Imported first by
// tests/v64-contracts.tsx. $0: no network, no provider calls.
import 'fake-indexeddb/auto';
import { parseHTML } from 'linkedom';

const { document } = parseHTML('<!doctype html><html><body><div class="app-shell"><header class="topbar"></header></div></body></html>');
const memoryStorage = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => (m.has(k) ? (m.get(k) as string) : null),
    setItem: (k: string, v: string) => { m.set(k, String(v)); },
    removeItem: (k: string) => { m.delete(k); },
    clear: () => m.clear(),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() { return m.size; },
  };
};
const g = globalThis as Record<string, unknown>;
const events = new EventTarget();
const testDownloads: string[] = [];
const createElement = document.createElement.bind(document);
document.createElement = ((tagName: string, options?: ElementCreationOptions) => {
  const element = createElement(tagName, options);
  if (tagName.toLowerCase() === 'a') {
    element.click = () => { testDownloads.push((element as HTMLAnchorElement).download); };
  }
  return element;
}) as typeof document.createElement;
g.window = globalThis;
g.document = document;
g.__v64downloads = testDownloads;
g.localStorage = memoryStorage();
g.sessionStorage = memoryStorage();
g.addEventListener = events.addEventListener.bind(events);
g.removeEventListener = events.removeEventListener.bind(events);
g.dispatchEvent = events.dispatchEvent.bind(events);
g.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
g.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
g.requestAnimationFrame = (cb: (t: number) => void) => setTimeout(() => cb(Date.now()), 0);
g.cancelAnimationFrame = (id: number) => clearTimeout(id);
g.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
g.confirm = () => true;
g.alert = () => {};
g.IS_REACT_ACT_ENVIRONMENT = true;
