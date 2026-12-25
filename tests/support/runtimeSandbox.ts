// v6.6.6.8 AR2 — headless Runtime II sandbox for $0 tests (and, injected, for
// Hub verification under Node). It runs the REAL guest shim and the artifact's
// own scripts in an isolated vm context with an inert DOM, joined to the REAL
// host through a REAL MessageChannel via `connectRuntimePort` — the same path
// the browser viewer uses. No provider key exists anywhere in this context.
import vm from 'node:vm';
import { RUNTIME_GUEST_JS } from '../../src/utils/artifactRuntimeGuest';
import { connectRuntimePort } from '../../src/utils/runtimeDeps';
import type { RuntimeDeps, RuntimeSession } from '../../src/utils/artifactRuntimeHost';

function inertElement(): unknown {
  const el: Record<string, unknown> = {
    textContent: '', innerHTML: '', value: '', disabled: false, style: {}, dataset: {}, children: [],
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    addEventListener() {}, removeEventListener() {}, appendChild(c: unknown) { return c; }, removeChild() {}, append() {}, replaceChildren() {},
    setAttribute() {}, getAttribute() { return null; }, querySelector() { return inertElement(); }, querySelectorAll() { return []; }, focus() {}, click() {},
  };
  return el;
}

export interface SandboxResult { value?: unknown; error?: string; guestMessages: unknown[] }

/** Evaluate scripts, deliver the host init, then await `window.locaiSelfTest()` if the artifact defines it. */
export async function runArtifactHeadless(a: { scripts: string[]; session: RuntimeSession; deps: RuntimeDeps; timeoutMs?: number; call?: (win: Record<string, unknown>) => Promise<unknown> }): Promise<SandboxResult> {
  const listeners: Array<(e: unknown) => void> = [];
  const guestMessages: unknown[] = [];
  const parent = { postMessage() {} };
  const document = { getElementById: () => inertElement(), querySelector: () => inertElement(), querySelectorAll: () => [], createElement: () => inertElement(), addEventListener() {}, body: inertElement(), readyState: 'complete' };
  const win: Record<string, unknown> = {
    parent, document, console, setTimeout, clearTimeout, Promise, JSON, Math, Date, Error, Map, Set, Array, Object, Number, String, RegExp,
    addEventListener: (t: string, fn: (e: unknown) => void) => { if (t === 'message') listeners.push(fn); },
    removeEventListener() {},
  };
  win.window = win; win.self = win; win.globalThis = win;
  const ctx = vm.createContext(win);
  vm.runInContext(RUNTIME_GUEST_JS, ctx, { filename: 'locai-runtime-guest.js' });
  for (const [i, src] of a.scripts.entries()) vm.runInContext(src, ctx, { filename: `artifact-${i}.js` });
  const { port1, port2 } = new MessageChannel();
  // Observe what the guest receives (to prove no secret ever crosses).
  connectRuntimePort(a.session, port1, a.deps, (msg, transfer) => { for (const l of listeners) l({ data: msg, ports: transfer, source: parent }); }, port2);
  const origPost = port1.postMessage.bind(port1);
  (port1 as unknown as { postMessage: (m: unknown) => void }).postMessage = (m: unknown) => { guestMessages.push(m); origPost(m); };
  const timeout = new Promise<never>((_, rej) => setTimeout(() => rej(new Error('sandbox timeout')), a.timeoutMs ?? 5000));
  try {
    const run = a.call ? a.call(win) : typeof win.locaiSelfTest === 'function' ? (win.locaiSelfTest as () => Promise<unknown>)() : Promise.resolve({ __locaiNotRegistered: true });
    const value = await Promise.race([run, timeout]);
    return { value, guestMessages };
  } catch (e) {
    return { error: String((e as Error)?.message ?? e), guestMessages };
  } finally {
    port1.close(); port2.close();
  }
}

/** The vm sandbox as a RuntimeSandboxRunner, for Hub verification under Node (injected). */
export const vmRuntimeRunner = async (a: { files: Array<{ name: string; text: string }>; entry: string; session: RuntimeSession; deps: RuntimeDeps; timeoutMs: number }) => {
  const html = a.files.find(f => f.name === a.entry)?.text ?? '';
  const scripts: string[] = [];
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const src = /\bsrc\s*=\s*["']([^"']+)["']/i.exec(m[1])?.[1];
    if (src) { const f = a.files.find(x => x.name === src.replace(/^\.\//, '')); if (f) scripts.push(f.text); }
    else if (m[2].trim()) scripts.push(m[2]);
  }
  const r = await runArtifactHeadless({ scripts, session: a.session, deps: a.deps, timeoutMs: a.timeoutMs });
  return { value: r.value, error: r.error };
};

/**
 * v6.6.6.9 final recovery B2 — OWNER-PATH sandbox: the production-composed
 * document (composeSrcdoc, CSP included) parsed into a REAL DOM (linkedom), the
 * real guest shim + the artifact's own inline scripts executed against it, joined
 * to the real host over a real MessageChannel. Real controls, real DOM events.
 */
export async function mountArtifactDom(a: { files: Array<{ name: string; text: string }>; entry?: string; session: RuntimeSession; deps: RuntimeDeps }) {
  const { parseHTML } = await import('linkedom');
  const { composeSrcdoc } = await import('../../src/utils/interactiveArtifact');
  const composed = composeSrcdoc(a.files, a.entry ?? 'index.html');
  const { window: w, document: doc, Event } = parseHTML(composed) as unknown as { window: Record<string, unknown>; document: Document; Event: typeof globalThis.Event };
  // The sealed page's lockdown (scripts/remote/sealed-lockdown.mjs) takes a browser's own classes away, and this DOM has none of them: it is proven in a
  // real browser (scripts/remote/sealed-preview-webrtc.test.mjs), and left out here.
  for (const s of doc.querySelectorAll('script[data-locai-sealed]')) s.remove();
  const scripts = [...doc.querySelectorAll('script')].map(s => { const t = s.textContent ?? ''; s.remove(); return t; });
  const listeners: Array<(e: unknown) => void> = [];
  const parent = { postMessage() {} };
  const win: Record<string, unknown> = {
    document: doc, parent, console, setTimeout, clearTimeout, Promise, JSON, Math, Date, Error, Map, Set, Array, Object, Number, String, RegExp, Event,
    addEventListener: (t: string, fn: (e: unknown) => void) => { if (t === 'message') listeners.push(fn); },
    removeEventListener() {},
  };
  win.window = win; win.self = win;
  const ctx = vm.createContext(win);
  vm.runInContext(RUNTIME_GUEST_JS, ctx);
  for (const src of scripts) vm.runInContext(src, ctx);
  const { port1, port2 } = new MessageChannel();
  connectRuntimePort(a.session, port1, a.deps, (msg, transfer) => { for (const l of listeners) l({ data: msg, ports: transfer, source: parent }); }, port2);
  return { win, doc, Event, composed, close: () => { port1.close(); port2.close(); } };
}
