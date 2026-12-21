// ── browser/computerUseDriver.ts (v6.8.8.10 session 4, Gate B2) — one executor for a provider's computer use, inside LocAI Browser ──
// [Ty, 12-20: "Provider Computer Use strictly inside LocAI Browser, off by default, over step-runner + commit-rules; never
// desktop pixel-clicking".] A paid brain (Claude's browser_toolset_20260801, Gemini's computer_use) asks for actions; this
// executor answers them over LocAI Browser's own operations only (open, navigate, back, observe, extract, act, snapshot,
// show) and never anything else on the Mac:
//  · an element is named by a ref LocAI handed out ("ref_N", from LocAI Browser's own observed eN), or by a point on the
//    screenshot LocAI took, which is resolved to the smallest observed control whose bounds contain it (hit-testing over
//    observe's bounds). A point on no control is refused; nothing is ever clicked by coordinates.
//  · every press, type or select is classified first by scripts/tai-native/commit-rules.mjs on the observed control (the
//    same file LocAI Browser runs again inside the page before acting, act.js nativeRefusal): a password or one-time-code
//    field pauses at `sign-in`, a card field or a control that takes payment pauses at `payment`, and any other Commit step
//    (book, reserve, send, delete, post, a POST form's submit…) stops at `commit` for Ty. The executor never presses a
//    commit step: Ty presses it himself in her window, which comes forward for him. Only interact-tier steps run, and each
//    goes through the dispatcher's `browser.act` (Activity, the task's consent, LocAI Browser's own checks).
//  · https only; no downloads, no uploads, no tabs, no scripts, no raw keys (Enter presses the field's own submit control,
//    classified like any press); at most MAX_COMPUTER_USE_STEPS actions in one run.
// Pure apart from the `ops` it is handed (tests pass stand-ins whose operations are LocAI Browser's: house rule 22).
import { classifyStep, takesPayment, isExcludedField, type ObservedControl } from '../../../../scripts/tai-native/commit-rules.mjs';

export const MAX_COMPUTER_USE_STEPS = 12;
/** LocAI Browser's window (BrowserModule.swift: 1180 × 820); its live snapshot is 640 wide (BROWSER_LIVE_WIDTH). */
export const BROWSER_VIEWPORT = Object.freeze({ width: 1180, height: 820 });
/** How many screenshots a run keeps in what the model is sent (older ones become a line saying so). */
export const KEEP_SCREENSHOTS = 2;

export interface ObservedElement extends ObservedControl { ref: string; role: string; name: string; context?: string; bounds?: { x: number; y: number; w: number; h: number }; inViewport?: boolean; value?: string; placeholder?: string; options?: string[] }
export interface Observation { observationId: string; url: string; title: string; elements: ObservedElement[] }
/** LocAI Browser's operations, as the driver uses them. */
export interface BrowserOps {
  open(url: string): Promise<{ url: string; title: string }>;
  navigate(url: string): Promise<{ url: string; title: string }>;
  back(): Promise<{ url: string; title: string }>;
  observe(): Promise<Observation>;
  extract(): Promise<{ text: string }>;
  act(o: { observationId: string; ref: string; kind: 'press' | 'type' | 'select' | 'scroll'; value?: string; expectedOrigin: string }): Promise<void>;
  snapshot(): Promise<{ mimeType: string; data: string; width: number; height: number }>;
  show(): Promise<void>;
  wait(ms: number): Promise<void>;
}
/** Where a run stopped for Ty, and on what. */
export type PauseState = 'sign-in' | 'payment' | 'commit' | 'provider-confirm';
export interface Pause { state: PauseState; control: string | null; url: string; rules: string[] }
/** One answer to one action: text, a picture, or an error; a pause ends the run. */
export type DriverResult = { ok: true; text: string; image?: { mimeType: string; data: string }; url?: string } | { ok: false; error: string; pause?: Pause };

/** A target: an element ref LocAI handed out, or a point (screenshot pixels, or Gemini's 0–999 grid). */
export type Target = { ref: string } | { x: number; y: number; space: 'screenshot' | 'normalized' };

export const REF_OF = (eRef: string) => `ref_${eRef.replace(/^e/, '')}`;
const E_OF = (ref: string) => (/^ref_(\d+)$/.exec(String(ref ?? '').trim()) ? `e${/^ref_(\d+)$/.exec(String(ref).trim())![1]}` : null);
const originOf = (u: string) => { try { return new URL(u).origin; } catch { return ''; } };
const TEXT_ROLES = new Set(['textbox', 'searchbox', 'combobox', 'spinbutton']);
const clip = (s: unknown, n: number) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

/** An https address, or null (a bare host is read as https; any other scheme is refused). Pure. */
export function httpsUrl(raw: unknown): string | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  try { const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`); return u.protocol === 'https:' && !u.username && !u.password ? u.href : null; } catch { return null; }
}
/** The observed page as a compact tree: one line per control, `[ref_N] role "name" (context)`. Pure. */
export function pageTree(o: Pick<Observation, 'url' | 'title' | 'elements'>, filter: 'all' | 'interactive' | 'viewport' = 'viewport', max = 20_000): string {
  const lines = [`Page: ${clip(o.title, 120)} (${o.url})`];
  for (const e of o.elements) {
    if (filter === 'viewport' && e.inViewport === false) continue;
    const bits = [`[${REF_OF(e.ref)}] ${e.role || e.tag} "${clip(e.name, 80)}"`];
    if (e.context) bits.push(`(${clip(e.context, 60)})`);
    if (e.excluded) bits.push('[yours: password, card or code]');
    else if (e.value) bits.push(`= "${clip(e.value, 60)}"`);
    if (e.placeholder && !e.value) bits.push(`placeholder "${clip(e.placeholder, 40)}"`);
    if (e.options?.length) bits.push(`options: ${e.options.slice(0, 12).map(x => clip(x, 30)).join(' | ')}`);
    if (e.enabled === false) bits.push('[disabled]');
    lines.push(bits.join(' '));
  }
  const out = lines.join('\n');
  return out.length > max ? `${out.slice(0, max)}\n[cut at ${max} characters: ask for a smaller part]` : out;
}
/** Up to 20 controls whose name, context, placeholder or role share a word with the query. Pure. */
export function findElements(o: Pick<Observation, 'elements'>, query: string): ObservedElement[] {
  const words = String(query ?? '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 1);
  if (!words.length) return [];
  const scored = o.elements.map(e => { const hay = `${e.name} ${e.context ?? ''} ${e.placeholder ?? ''} ${e.role}`.toLowerCase(); return { e, n: words.filter(w => hay.includes(w)).length }; });
  return scored.filter(s => s.n > 0).sort((a, b) => b.n - a.n).slice(0, 20).map(s => s.e);
}
/** A point in the page's CSS pixels from a provider's point: screenshot pixels scaled by the window over the shot's width,
 *  or Gemini's 0–999 grid over the window. Pure. */
export function pagePoint(t: { x: number; y: number; space: 'screenshot' | 'normalized' }, shot: { width: number; height: number } | null, view = BROWSER_VIEWPORT): { x: number; y: number } | null {
  const x = Number(t.x), y = Number(t.y);
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0) return null;
  if (t.space === 'normalized') return x > 999 || y > 999 ? null : { x: (x / 1000) * view.width, y: (y / 1000) * view.height };
  const w = shot?.width || view.width, h = shot?.height || (w * view.height) / view.width;
  if (x > w || y > h) return null;
  return { x: (x * view.width) / w, y: (y * view.height) / h };
}
/** The smallest observed control whose bounds contain the point, or null. Never a guess. Pure. */
export function hitTest(o: Pick<Observation, 'elements'>, p: { x: number; y: number }): ObservedElement | null {
  let best: ObservedElement | null = null, area = Infinity;
  for (const e of o.elements) {
    const b = e.bounds;
    if (!b || b.w <= 0 || b.h <= 0 || e.inViewport === false) continue;
    if (p.x < b.x || p.y < b.y || p.x > b.x + b.w || p.y > b.y + b.h) continue;
    if (b.w * b.h < area) { best = e; area = b.w * b.h; }
  }
  return best;
}
/** Whether a step may run, or where it stops for Ty (commit-rules.mjs, the one rule set). Pure. */
export function stepWall(e: ObservedElement, kind: 'press' | 'type' | 'select', url: string): Pause | null {
  if (isExcludedField(e)) return { state: takesPayment(e) && !/password/i.test(String(e.inputType ?? '')) ? 'payment' : 'sign-in', control: clip(e.name, 80) || null, url, rules: ['excluded-field'] };
  const d = classifyStep(e, kind);
  if (d.tier !== 'commit') return null;
  if (takesPayment(e)) return { state: 'payment', control: clip(e.name, 80) || null, url, rules: d.rules };
  if (d.rules.some(r => /name-word:(sign in|log in|sign-in|log-in|signin|login)/.test(r)) || e.form?.sensitive) return { state: 'sign-in', control: clip(e.name, 80) || null, url, rules: d.rules };
  return { state: 'commit', control: clip(e.name, 80) || null, url, rules: d.rules };
}
/** A run's screenshots, oldest first; returns which to keep in what the model is sent (the newest KEEP_SCREENSHOTS). Pure. */
export function keptScreenshots<T>(shots: readonly T[], keep = KEEP_SCREENSHOTS): { kept: T[]; dropped: number } {
  return { kept: shots.slice(Math.max(0, shots.length - keep)), dropped: Math.max(0, shots.length - keep) };
}

/** The executor for one run. `startUrl` is opened first (https only). */
export function createComputerUseDriver(ops: BrowserOps, o: { maxSteps?: number } = {}) {
  const maxSteps = o.maxSteps ?? MAX_COMPUTER_USE_STEPS;
  let obs: Observation | null = null, shot: { width: number; height: number } | null = null, focus: string | null = null, steps = 0, url = '', paused: Pause | null = null;
  const fresh = async () => { obs = await ops.observe(); url = obs.url; return obs; };
  const elementOf = async (t: Target): Promise<ObservedElement | string> => {
    const o = obs ?? await fresh();
    if ('ref' in t) { const e = E_OF(t.ref); const el = e ? o.elements.find(x => x.ref === e) : null; return el ?? `Error: ${clip(t.ref, 20)} is stale or not found on the current page. Re-read the page to get fresh references.`; }
    const p = pagePoint(t, shot);
    if (!p) return 'Error: that point is outside the page.';
    return hitTest(o, p) ?? 'Error: there is no control at that point that LocAI can act on. Read the page and use a ref.';
  };
  const stop = (p: Pause): DriverResult => { paused = p; void ops.show().catch(() => undefined); return { ok: false, error: `Stopped for Ty: ${p.state === 'commit' ? `"${p.control ?? 'that button'}" is a final action, so it needs his yes; he presses it himself` : p.state === 'payment' ? 'this step takes payment, so it is his' : p.state === 'sign-in' ? 'the site wants him signed in; he signs in himself' : 'the provider asked for his confirmation'}. LocAI did nothing more.`, pause: p }; };
  async function act(e: ObservedElement, kind: 'press' | 'type' | 'select', value?: string): Promise<DriverResult> {
    const wall = stepWall(e, kind, url);
    if (wall) return stop(wall);
    const o = obs!;
    await ops.act({ observationId: o.observationId, ref: e.ref, kind, ...(value !== undefined ? { value } : {}), expectedOrigin: originOf(o.url) });
    obs = null;   // the page may have changed: refs are read again before the next act
    const after = await fresh().catch(() => null);
    return { ok: true, text: kind === 'press' ? `Pressed ${REF_OF(e.ref)} "${clip(e.name, 60)}".` : `Set ${REF_OF(e.ref)} "${clip(e.name, 60)}".`, ...(after ? { url: after.url } : {}) };
  }
  /** One action. A refusal is an error result (the run goes on); a pause ends the run. */
  async function run(a: { kind: string; target?: Target; text?: string; url?: string; value?: unknown; query?: string; direction?: string; seconds?: number; filter?: string }): Promise<DriverResult> {
    if (paused) return { ok: false, error: 'Not executed: the run stopped for Ty.' };
    if (++steps > maxSteps) return { ok: false, error: `Not executed: this run has used its ${maxSteps} steps. Tell Ty what you found so far.` };
    try {
      switch (a.kind) {
        case 'navigate': {
          if (a.url === 'back') { const r = await ops.back(); obs = null; url = r.url; return { ok: true, text: `Went back to ${r.url}.`, url: r.url }; }
          if (a.url === 'reload' || a.url === 'forward') return { ok: false, error: `Error: ${a.url} is not available in LocAI Browser.` };
          const u = httpsUrl(a.url); if (!u) return { ok: false, error: 'Error: Navigation refused. Only https addresses open in LocAI Browser.' };
          const r = await ops.navigate(u); obs = null; focus = null; url = r.url; return { ok: true, text: `Opened ${r.url} ("${clip(r.title, 80)}").`, url: r.url };
        }
        case 'read_page': { const o = await fresh(); return { ok: true, text: pageTree(o, a.filter === 'all' ? 'all' : 'viewport'), url: o.url }; }
        case 'find': { const o = await fresh(); const hits = findElements(o, a.query ?? ''); return { ok: true, text: hits.length ? pageTree({ ...o, elements: hits }, 'all') : `Nothing on the page matches "${clip(a.query, 60)}".`, url: o.url }; }
        case 'get_page_text': { const t = await ops.extract(); return { ok: true, text: clip(t.text, 30_000) || '(the page shows no text)', url }; }
        case 'screenshot': { const s = await ops.snapshot(); shot = { width: s.width, height: s.height }; await fresh().catch(() => null); return { ok: true, text: `Screenshot of ${url}, ${s.width}×${s.height}.`, image: { mimeType: s.mimeType, data: s.data }, url }; }
        case 'wait': { await ops.wait(Math.min(5, Math.max(0, Number(a.seconds) || 1)) * 1000); obs = null; return { ok: true, text: 'Waited.', url }; }
        case 'scroll': {
          const o = obs ?? await fresh(); const any = o.elements.find(e => e.inViewport !== false) ?? o.elements[0];
          if (!any) return { ok: false, error: 'Error: nothing on the page to scroll.' };
          const dy = a.direction === 'up' ? -600 : a.direction === 'down' || !a.direction ? 600 : 0;
          if (!dy) return { ok: false, error: 'Error: LocAI Browser scrolls up and down only.' };
          await ops.act({ observationId: o.observationId, ref: any.ref, kind: 'scroll', value: String(dy), expectedOrigin: originOf(o.url) }); obs = null; return { ok: true, text: `Scrolled ${dy > 0 ? 'down' : 'up'}.`, url };
        }
        case 'click': {
          const e = await elementOf(a.target!); if (typeof e === 'string') return { ok: false, error: e };
          if (TEXT_ROLES.has(e.role) || (e.tag === 'input' && !e.submit && !['checkbox', 'radio'].includes(String(e.inputType))) || e.tag === 'textarea') {
            const wall = stepWall(e, 'type', url); if (wall) return stop(wall);
            focus = e.ref; return { ok: true, text: `Focused ${REF_OF(e.ref)} "${clip(e.name, 60)}".`, url };
          }
          return act(e, 'press');
        }
        case 'type': {
          if (a.target) { const e = await elementOf(a.target); if (typeof e === 'string') return { ok: false, error: e }; focus = e.ref; }
          const o = obs ?? await fresh(), e = focus ? o.elements.find(x => x.ref === focus) : null;
          if (!e) return { ok: false, error: 'Error: no field has focus. Click a text field first.' };
          return act(e, 'type', String(a.text ?? '').slice(0, 500));
        }
        case 'form_input': {
          const e = await elementOf(a.target!); if (typeof e === 'string') return { ok: false, error: e };
          if (typeof a.value === 'boolean' || ['checkbox', 'radio'].includes(String(e.inputType))) return act(e, 'press');
          return act(e, e.tag === 'select' ? 'select' : 'type', String(a.value ?? '').slice(0, 500));
        }
        case 'key': {
          const k = String(a.text ?? '').trim().toLowerCase();
          if (k !== 'enter' && k !== 'return') return { ok: false, error: 'Error: LocAI Browser takes no raw keys. Press the button by its ref instead.' };
          const o = obs ?? await fresh(), f = focus ? o.elements.find(x => x.ref === focus) : null;
          const sub = f?.form ? o.elements.find(x => x.submit && x.form && JSON.stringify(x.form) === JSON.stringify(f.form)) : null;
          return sub ? act(sub, 'press') : { ok: false, error: 'Error: the focused field has no button to submit it. Press the page\'s button by its ref.' };
        }
        default: return { ok: false, error: `Error: ${clip(a.kind, 30)} is not available in LocAI Browser.` };
      }
    } catch (err) {
      const code = String((err as { code?: string })?.code ?? '');
      if (code === 'payment-is-his') return stop({ state: 'payment', control: null, url, rules: ['in-page:payment-is-his'] });
      if (code === 'commit-tier') return stop({ state: 'commit', control: null, url, rules: ['in-page:commit-tier'] });
      if (code === 'excluded-field') return stop({ state: 'sign-in', control: null, url, rules: ['in-page:excluded-field'] });
      obs = null;
      return { ok: false, error: `Error: ${code === 'stale-observation' ? 'the page changed; read it again for fresh refs' : clip((err as Error)?.message ?? err, 200)}.` };
    }
  }
  return { run, stop, get steps() { return steps; }, get paused() { return paused; }, get url() { return url; },
    async start(startUrl: string): Promise<DriverResult> { const u = httpsUrl(startUrl); if (!u) return { ok: false, error: 'Only https addresses open in LocAI Browser.' }; const r = await ops.open(u); url = r.url; return { ok: true, text: `Opened ${r.url} ("${clip(r.title, 80)}").`, url: r.url }; } };
}
export type ComputerUseDriver = ReturnType<typeof createComputerUseDriver>;
