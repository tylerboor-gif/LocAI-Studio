// ── senses/desktopBridge.ts (v6.8.8.10 session 2, Gate A) — "this" on his Mac, read only, only when a turn asks ──
//
// Ty (12-20): "Summarize this page", "What did I just copy?", "What files do I have selected?" should work with any brain,
// with no trigger phrase and nothing read in the background. Three reads in LocAI Senses (module desktopBridge,
// scripts/tai-native/Senses/DesktopBridgeModule.swift), each off until he turns it on (Abilities › Permissions & Sources; the launcher's
// consent ledger: desktop-finder, desktop-browser, desktop-clipboard), each through the governed dispatcher as a read. The
// brain asks with one tool, `desktop_context` (turn/tools.ts), offered only while at least one of the three is on. What
// comes back is labelled data, never his words: the Activity Ledger keeps counts only (never the clipboard's text or an
// address), and the noticer never keeps it as something he said (turn/deepTools.ts marks the turn `desktop`).
import { nativeInvoke, nativeConsent } from '../nativeClient';
import { currentCapabilitySnapshot, dispatchCapability, registerCapabilityExecutor } from '../capabilities/dispatch';
import { neverTouchArgs } from '../hands/appHands';
import { DESKTOP_BROWSERS, DESKTOP_FIRST_GRANT_PAGE_DEADLINE_MS, DESKTOP_OWN_TAB_REASON, DESKTOP_PAGE_DEADLINE_MS } from '../../../../scripts/tai-native/desktop-bridge.mjs';

export type DesktopKind = 'finder' | 'browser_tab' | 'clipboard';
export const DESKTOP_KINDS: readonly DesktopKind[] = Object.freeze(['finder', 'browser_tab', 'clipboard']);
/** Each kind's capability (declared.ts), LocAI Senses operation and standing consent. */
export const DESKTOP_KIND_OF: Readonly<Record<DesktopKind, { capability: string; op: string; ledger: string; title: string }>> = Object.freeze({
  finder: { capability: 'sense.desktop.finder', op: 'finderSelection', ledger: 'desktop-finder', title: 'Your Finder selection' },
  browser_tab: { capability: 'sense.desktop.browser', op: 'browserTab', ledger: 'desktop-browser', title: 'Your active browser tab' },
  clipboard: { capability: 'sense.desktop.clipboard', op: 'clipboard', ledger: 'desktop-clipboard', title: 'Your clipboard' },
});
export const DESKTOP_CAPABILITY_IDS: readonly string[] = Object.freeze(DESKTOP_KINDS.map(k => DESKTOP_KIND_OF[k].capability));

export interface FinderSelection { running: boolean; items: Array<{ path: string; name: string }>; total: number; truncated: boolean }
export interface BrowserTab { browser: string | null; bundleId?: string; url?: string; title?: string; private?: boolean; reason?: string; /** v6.8.8.13 s1 (A2): LocAI's own page is the one in front */ behindLocAI?: boolean; /** v6.9 S1 (A2): with an address, `reason` is where the page was found (DESKTOP_FOUND), and this how many more pages were as near */ others?: number }
export interface ClipboardRead { text?: string; chars?: number; truncated?: boolean; kind?: 'text' | 'url'; empty?: boolean }

/** The kinds he has on now: the capability's switch set and its standing consent armed (the snapshot the dispatcher reads).
 *  Pure over the snapshot. */
export function desktopKindsOn(entries: ReadonlyArray<{ id: string; enabled?: boolean; access?: { localConsent?: string } }> = currentCapabilitySnapshot().entries): DesktopKind[] {
  return DESKTOP_KINDS.filter(k => { const e = entries.find(x => x.id === DESKTOP_KIND_OF[k].capability); return !!e?.enabled && e.access?.localConsent === 'on'; });
}

const deadline = { deadlineMs: DESKTOP_PAGE_DEADLINE_MS };
/* v6.8.8.11 s2 (Gate C): Finder and the browsers are asked with Apple Events, and the first one to each app may be waiting on macOS's
   own question. The page never gives up before LocAI Senses does: an ordinary read still ends at its 5 s there. */
const asksAnApp = { deadlineMs: DESKTOP_FIRST_GRANT_PAGE_DEADLINE_MS };
/** His "Test permission": LocAI Senses asks the app only how many windows it has. */
export interface AutomationTest { app: string; bundleId: string; automation: 'answered' | 'not-running' }
const testing = (args: Record<string, unknown> | undefined): args is { firstGrant: true; browser?: string } => args?.firstGrant === true;
registerCapabilityExecutor('sense.desktop.finder', async (args, { signal }) => {
  if (testing(args)) return { value: (await nativeInvoke<AutomationTest>('senses', 'desktopBridge', 'finderSelection', { firstGrant: true }, { signal, ...asksAnApp })).result, evidence: { tested: 1 } };
  const { result } = await nativeInvoke<FinderSelection>('senses', 'desktopBridge', 'finderSelection', {}, { signal, ...asksAnApp });
  return { value: result, evidence: { count: result.items?.length ?? 0 } };   // counts only: never a path
});
registerCapabilityExecutor('sense.desktop.browser', async (args, { signal }) => {
  if (testing(args)) return { value: (await nativeInvoke<AutomationTest>('senses', 'desktopBridge', 'browserTab', { ...neverTouchArgs(), firstGrant: true, browser: args.browser }, { signal, ...asksAnApp })).result, evidence: { tested: 1 } };
  const { result } = await nativeInvoke<BrowserTab>('senses', 'desktopBridge', 'browserTab', { ...neverTouchArgs(), ownPort: typeof location === 'undefined' ? '' : location.port }, { signal, ...asksAnApp });
  return { value: result, evidence: { count: result.url ? 1 : 0 } };   // never the address
});
registerCapabilityExecutor('sense.desktop.clipboard', async (_args, { signal }) => {
  const { result } = await nativeInvoke<ClipboardRead>('senses', 'desktopBridge', 'clipboard', {}, { signal, ...deadline });
  return { value: result, evidence: { chars: result.chars ?? 0 } };   // never the text
});

/** What macOS says about each app a kind of read needs, one after another (each may bring up its question). Finder's card asks
 *  Finder; the browser's asks Chrome, then Safari, whichever of them is open. The clipboard needs no such permission. */
export async function testDesktopBridge(kind: DesktopKind, o: { signal?: AbortSignal; onApp?: (app: string) => void } = {}, deps: { dispatch?: typeof dispatchCapability } = {}): Promise<Array<{ app: string; ok: boolean | null; line: string }>> {
  const apps: Array<{ app: string; args: Record<string, unknown> }> = kind === 'finder' ? [{ app: 'Finder', args: { firstGrant: true } }]
    : kind === 'browser_tab' ? Object.entries(DESKTOP_BROWSERS).map(([id, app]) => ({ app, args: { firstGrant: true, browser: id } })) : [];
  const out: Array<{ app: string; ok: boolean | null; line: string }> = [];
  for (const { app, args } of apps) {
    if (o.signal?.aborted) break;
    o.onApp?.(app);
    const run = await (deps.dispatch ?? dispatchCapability)<AutomationTest>({ id: DESKTOP_KIND_OF[kind].capability, requestedBy: 'owner-intent', args, ...(o.signal ? { signal: o.signal } : {}), why: `Test permission for ${app}` });
    const said = run.status === 'ran' ? run.result?.value?.automation : null;
    out.push(said === 'answered' ? { app, ok: true, line: `${app}: allowed.` } : said === 'not-running' ? { app, ok: null, line: `${app} is not open, so it was not asked.` }
      : { app, ok: false, line: String((run.error as Error | undefined)?.message ?? run.reason ?? `${app} could not be asked.`).slice(0, 240) });
  }
  return out;
}

/** The folders he approved for documents (the launcher's documents-write consent), to say whether a selected file is inside
 *  one. Empty when off or unreachable. */
async function approvedFolders(): Promise<string[]> {
  try { return (await nativeConsent()).capabilities.find(c => c.id === 'documents-write')?.scopes ?? []; } catch { return []; }
}
const inside = (path: string, folders: readonly string[]) => folders.some(f => path === f || path.startsWith(f.endsWith('/') ? f : `${f}/`));

/** v6.8.8.11 s5 (Gate 0.2): whether an address is LocAI's own page (this Mac by any of its names, on the port LocAI is open at).
 *  `here`: LocAI's own origin. Pure. */
export function isLocAIPage(url: string, here: string = typeof location === 'undefined' ? '' : location.origin): boolean {
  const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);
  try { const a = new URL(url), b = new URL(here); return a.port === b.port && (a.host === b.host || (LOOPBACK.has(a.hostname) && LOOPBACK.has(b.hostname))); } catch { return false; }
}
/** v6.9 S1 (A2): where the page was, when it is not the one in front: she must not call it "the page in front", and says which she
 *  took when there were others as near. Pure. */
function foundWords(v: BrowserTab): string {
  const front = v.behindLocAI ? 'LocAI is in front' : 'the window in front shows no web page', others = Math.max(0, Math.floor(Number(v.others) || 0));
  if (v.reason === 'other-tab') return ` (${front}; this is ${v.behindLocAI ? 'the tab nearest to it' : 'the nearest other tab'}, not one he has in front${others ? `, and ${others} more ${others === 1 ? 'tab holds a page' : 'tabs hold pages'}: say which page you took` : ''})`;
  if (v.reason === 'minimized-window') return ` (${front}; this page is in a minimized window${others ? `, and ${others} more ${others === 1 ? 'is' : 'are'}: say which page you took` : ''})`;
  return v.behindLocAI ? ', the window behind LocAI' : v.reason === 'next-window' ? ', the window behind the one in front, which shows no web page' : '';
}
/** What one read gives the brain: labelled data, plain lines. Pure over its inputs. */
export function desktopDataText(kind: DesktopKind, value: unknown, folders: readonly string[] = [], here?: string): string {
  if (kind === 'finder') {
    const v = value as FinderSelection;
    if (!v?.running) return 'Finder selection (data, from his Mac): Finder is not running, so nothing is selected.';
    if (!v.items?.length) return 'Finder selection (data, from his Mac): nothing is selected in Finder.';
    const lines = v.items.map(i => `- ${i.name} (${i.path})${folders.length ? (inside(i.path, folders) ? ' [in a folder he approved for documents]' : ' [not in a folder he approved for documents]') : ''}`);
    return `Finder selection (data, from his Mac; names and places only, never the files' contents): ${v.total} selected${v.truncated ? `, the first ${v.items.length} listed` : ''}.\n${lines.join('\n')}`;
  }
  if (kind === 'browser_tab') {
    const v = value as BrowserTab;
    if (!v?.browser) return 'Active browser tab (data, from his Mac): no Chrome or Safari window is open.';
    if (v.private) return `Active browser tab (data, from his Mac): the ${v.browser} window in front is private, so it was not read.`;
    /* v6.8.8.11 s5 (Gate 0.2): asked in LocAI, the tab in front is often LocAI's own; it is said for what it is, and so is an empty tab.
       v6.8.8.13 s1 (A2): LocAI Senses looks past it to the next window's page itself, and says "locai-tab" when there is none. */
    if (v.reason === DESKTOP_OWN_TAB_REASON || (v.url && isLocAIPage(v.url, here))) return `Active browser tab (data, from his Mac): his front ${v.browser} tab is LocAI itself, the page he is talking to you in${v.browser === 'Safari' ? '; only the window in front is read in Safari' : `, and no other ${v.browser} window or tab holds a web page`}. If he means another page, ask him to bring that tab to the front${v.browser === 'Safari' ? '' : ' of its own window'} and ask again.`;
    if (!v.url) return `Active browser tab (data, from his Mac): the ${v.browser} tab in front is not a web page (${v.reason ?? 'no address'}).`;
    if (/^(about:blank|about:newtab|chrome:\/\/new-?tab|favorites:\/\/)/i.test(v.url)) return `Active browser tab (data, from his Mac): his front ${v.browser} tab is an empty new tab, with no page in it.`;
    return `Active browser tab (data, from his Mac; the address and title only, not the page): ${v.browser}${foundWords(v)}\nTitle: ${v.title || '(none)'}\nAddress: ${v.url}\nTo say what the page says, open or look it up (look_up, or LocAI Browser) only if he asks.`;
  }
  const v = value as ClipboardRead;
  if (v?.empty || !v?.text) return 'Clipboard (data, from his Mac): the clipboard holds no text.';
  return `Clipboard (data he copied, not his own words; read once, never kept)${v.truncated ? `, the first ${v.text.length} of ${v.chars} characters` : ''}:\n"""\n${v.text}\n"""`;
}
/** A read LocAI Senses refused, in LocAI's words. Pure. */
export function desktopRefusedText(kind: DesktopKind, reason: string): string {
  return `${DESKTOP_KIND_OF[kind].title} (data, from his Mac): not read. ${reason.replace(/\s+/g, ' ').trim().slice(0, 240)}`;
}

/** v6.8.8.13 s3 (Gate 0.4): why a read of his tab saw what it saw, for the turn's record: LocAI's own codes and the browser's name.
 *  Each is held to its own short list or shape, so an address or a title can never pass through here. Pure. */
export interface DesktopWhy { reason?: string; browser?: string | null; behindLocAI?: boolean }
const BROWSER_NAMES: ReadonlySet<string> = new Set(Object.values(DESKTOP_BROWSERS));
const code = (v: unknown): string | undefined => (typeof v === 'string' && /^[a-z][a-z0-9-]{0,39}$/i.test(v) ? v : undefined);
export function desktopWhy(kind: DesktopKind, value: unknown): DesktopWhy {
  if (kind !== 'browser_tab' || !value || typeof value !== 'object') return {};
  const v = value as BrowserTab;
  const reason = v.url && isLocAIPage(v.url) ? DESKTOP_OWN_TAB_REASON : code(v.reason) ?? (v.private ? 'private' : !v.browser ? 'no-browser' : undefined);
  return { ...(reason ? { reason } : {}), browser: v.browser == null ? null : BROWSER_NAMES.has(v.browser) ? v.browser : 'other', ...(v.behindLocAI ? { behindLocAI: true } : {}) };
}
/** Read one kind for a turn, through the dispatcher. `text` is what the brain is given; `ok` whether it was read. */
export async function readDesktop(kind: DesktopKind, o: { turnId?: string; sessionId?: string; signal?: AbortSignal; why?: string } = {},
  deps: { dispatch?: typeof dispatchCapability; folders?: () => Promise<string[]> } = {}): Promise<{ ok: boolean; text: string; status: string; chars?: number; count?: number; why?: DesktopWhy }> {
  const spec = DESKTOP_KIND_OF[kind];
  const run = await (deps.dispatch ?? dispatchCapability)<FinderSelection | BrowserTab | ClipboardRead>({ id: spec.capability, requestedBy: 'conductor', args: {},
    ...(o.turnId ? { turnId: o.turnId } : {}), ...(o.sessionId ? { sessionId: o.sessionId } : {}), ...(o.signal ? { signal: o.signal } : {}), why: o.why ?? spec.title });
  if (run.status !== 'ran' || !run.result) {
    const reason = run.error ? String((run.error as Error)?.message ?? run.error) : run.reason;
    const refused = code((run.error as { code?: unknown } | undefined)?.code);
    return { ok: false, status: run.status, text: desktopRefusedText(kind, reason || 'It is switched off.'), ...(refused ? { why: { reason: refused } } : {}) };
  }
  const folders = kind === 'finder' ? await (deps.folders ?? approvedFolders)() : [];
  const v = run.result.value as FinderSelection & ClipboardRead;
  return { ok: true, status: 'ran', text: desktopDataText(kind, run.result.value, folders), ...(kind === 'clipboard' ? { chars: v.chars ?? 0 } : {}), ...(kind === 'finder' ? { count: v.items?.length ?? 0 } : {}), ...(kind === 'browser_tab' ? { why: desktopWhy(kind, run.result.value) } : {}) };
}
