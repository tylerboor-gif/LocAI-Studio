// v6.7 Phase H — a deterministic EMULATED browser/DOM for the production `iframeRuntimeRunner`.
//
// What runs for real: `iframeRuntimeRunner` itself, the `srcdoc` it composes (guest shim + the artifact's own scripts + the runner script),
// a real `MessageChannel`, and the real host bridge (`connectRuntimePort` → permission, authority, spend policy, schema, receipts).
// What is emulated: the browser's iframe + DOM plumbing — a `linkedom` document, an <iframe> whose `srcdoc` scripts execute in a Node `vm`
// context, and window/message delivery. This is NOT a real browser. Evidence produced here must be labelled
//   "production runner code · emulated browser/DOM"
// and never as proof of a real browser (OWNER_SMOKE I remains that proof). No headless browser, no network.
import { parseHTML } from 'linkedom';
import vm from 'node:vm';

export const EMULATED_EVIDENCE_LABEL = 'production runner code · emulated browser/DOM';
type Listener = (e: unknown) => void;
const G = globalThis as unknown as Record<string, unknown>;

export function installEmulatedBrowser(): { restore: () => void; frames: number } {
  const { document } = parseHTML('<!doctype html><html><head></head><body></body></html>');
  const hostListeners = new Map<string, Set<Listener>>();
  const hostWindow: Record<string, unknown> = {
    setTimeout, clearTimeout, setInterval, clearInterval,
    addEventListener: (t: string, fn: Listener) => { (hostListeners.get(t) ?? hostListeners.set(t, new Set()).get(t)!).add(fn); },
    removeEventListener: (t: string, fn: Listener) => { hostListeners.get(t)?.delete(fn); },
  };
  hostWindow.window = hostWindow;
  const deliverToHost = (t: string, e: unknown) => { for (const fn of [...(hostListeners.get(t) ?? [])]) fn(e); };

  // track every MessageChannel so nothing keeps the process alive after a test
  const RealMC = globalThis.MessageChannel; const channels: MessageChannel[] = [];
  G.MessageChannel = class extends RealMC { constructor() { super(); channels.push(this); } };

  const saved = { document: G.document, window: G.window, flag: G.__LOCAI_EMULATED_BROWSER__ };
  G.document = document; G.window = hostWindow; G.__LOCAI_EMULATED_BROWSER__ = true;
  const state = { frames: 0 };

  const origCreate = document.createElement.bind(document);
  (document as unknown as { createElement: (t: string) => unknown }).createElement = (tag: string) => {
    const el = origCreate(tag) as Record<string, any>;
    if (String(tag).toLowerCase() !== 'iframe') return el;
    const guestListeners = new Map<string, Set<Listener>>();
    const guestDispatch = (t: string, e: unknown) => { for (const fn of [...(guestListeners.get(t) ?? [])]) fn(e); };
    const guestParent = { postMessage: (msg: unknown) => queueMicrotask(() => deliverToHost('message', { data: msg, source: contentWindow })) };
    const contentWindow = { postMessage: (msg: unknown, _origin: string, transfer?: unknown[]) => queueMicrotask(() => guestDispatch('message', { data: msg, ports: transfer ?? [], source: guestParent })) };
    Object.defineProperty(el, 'contentWindow', { get: () => contentWindow });
    const frameLoad: Listener[] = [];
    const origAdd = el.addEventListener.bind(el);
    el.addEventListener = (t: string, fn: Listener, o?: unknown) => { if (t === 'load') frameLoad.push(fn); else origAdd(t, fn, o); };
    el.__boot = () => {
      state.frames++;
      const html: string = el.srcdoc ?? el.getAttribute?.('srcdoc') ?? '';
      const parsed = parseHTML(html).document;
      const scripts = [...parsed.querySelectorAll('script')].filter((s: any) => !s.getAttribute('src')).map((s: any) => s.textContent ?? '');
      const win: Record<string, unknown> = {
        parent: guestParent, document: parsed, console, setTimeout, clearTimeout, setInterval, clearInterval, Promise, JSON, Math, Date, Error, TypeError, RangeError,
        Map, Set, Array, Object, Number, String, RegExp, Symbol, queueMicrotask, MessageChannel: G.MessageChannel,
        addEventListener: (t: string, fn: Listener) => { (guestListeners.get(t) ?? guestListeners.set(t, new Set()).get(t)!).add(fn); },
        removeEventListener: (t: string, fn: Listener) => { guestListeners.get(t)?.delete(fn); },
      };
      win.window = win; win.self = win; win.globalThis = win;
      const ctx = vm.createContext(win);
      for (const [i, src] of scripts.entries()) { try { vm.runInContext(src, ctx, { filename: `srcdoc-script-${i}.js` }); } catch { /* like a browser: a throwing top-level script is the artifact's problem */ } }
      guestDispatch('load', {});               // the guest window's load …
      for (const fn of frameLoad.splice(0)) fn({});   // … then the <iframe> element's load, as in a browser
    };
    return el;
  };
  const body = document.body as unknown as { appendChild: (n: any) => unknown };
  const origAppend = body.appendChild.bind(body);
  body.appendChild = (node: any) => { const r = origAppend(node); if (node?.__boot) setTimeout(() => node.__boot(), 0); return r; };

  return {
    get frames() { return state.frames; },
    restore: () => {
      for (const c of channels) { try { c.port1.close(); c.port2.close(); } catch { /* */ } }
      G.MessageChannel = RealMC; G.document = saved.document; G.window = saved.window;
      if (saved.flag === undefined) delete G.__LOCAI_EMULATED_BROWSER__; else G.__LOCAI_EMULATED_BROWSER__ = saved.flag;
    },
  };
}
