// ── roundtableStore.ts (v6.9 S2, Gate B1) — every Roundtable, in one list with one writer ──
//
// The tables live under `chatproj:compare` (the name of a space retired long ago; it is never renamed). Until now the Roundtable page kept a copy of its own and saved it whole on
// every change, so a table written there by anything else (his iPhone, "Open in Roundtable" from a project) was lost at the page's next save. This holds the list as projectStore.ts
// holds the projects: whoever changes it changes this, the page shows this, and only this writes it. A change is a function of the list as it is now, never of a copy.
//
// LocAI open in two tabs: a change is kept until it is stored. Under a lock that both tabs take, it is made again on what is stored at that moment, so neither tab ever writes its own
// older list over what the other has just saved; and each tells the other, which reads the list again.
import { idbGetStrict, idbPutStrict } from './idb';
import type { ChatProject } from './projectChat';
import type { RoundtableMessage } from './roundtable';

type Change = (now: ChatProject[]) => ChatProject[];
const KEY = 'chatproj:compare', NONE: ChatProject[] = [];
/** `known`: the stored text that `list` was read from or written to. `waiting`: what has been changed since and is not stored yet, in its order. */
let list: ChatProject[] = NONE, loaded = false, known: string | null = null, waiting: Change[] = [], loading: Promise<void> | null = null, turn: Promise<void> = Promise.resolve(), asked = false;
const listeners = new Set<() => void>();
const emit = () => { for (const f of [...listeners]) { try { f(); } catch { /* one reader never stops the others */ } } };

export const roundtables = (): ChatProject[] => list;
export const roundtablesLoaded = (): boolean => loaded;
export const subscribeRoundtables = (f: () => void): (() => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const roundtableById = (id: string): ChatProject | null => list.find(p => p.id === id) ?? null;

/** What is stored, when it is not what this list came from: the list is that, with everything still waiting made on it again. Throws when it cannot be read: then nothing is written over it. */
async function catchUp(): Promise<boolean> {
  const got = await idbGetStrict(KEY), text = typeof got === 'string' ? got : null; if (loaded && text === known) return false;
  let stored: ChatProject[] = []; try { const v: unknown = text ? JSON.parse(text) : []; if (Array.isArray(v)) stored = v as ChatProject[]; } catch { /* not a list any more: begun anew, as before */ }
  list = waiting.reduce((l, f) => f(l), stored); known = text; return true;
}
const inTurn = (f: () => Promise<void>): Promise<void> => (turn = turn.then(f, f));
const alone = <T,>(f: () => Promise<T>): Promise<T> => { const l = (globalThis.navigator as Navigator | undefined)?.locks; return l?.request ? (l.request('locai-roundtables', f) as Promise<T>) : f(); };

/** Reads the store, and again when it is asked again; what is still on its way to it stays. */
export function loadRoundtables(): Promise<void> {
  others(); let fresh = false;
  loading ??= inTurn(async () => { try { fresh = await catchUp(); } catch (e) { console.warn('[roundtables] could not be read', e); } loading = null; if (!loaded || fresh) { loaded = true; emit(); } });
  return loading;
}
export const ensureRoundtablesLoaded = (): Promise<void> => (loaded ? Promise.resolve() : loadRoundtables());

let channel: BroadcastChannel | null = null;
function others(): BroadcastChannel | null {
  if (channel || typeof BroadcastChannel === 'undefined') return channel;
  channel = new BroadcastChannel('locai-roundtables'); channel.onmessage = () => { if (loaded) void loadRoundtables(); }; (channel as { unref?: () => void }).unref?.(); return channel;
}
function save(): void {
  if (asked) return; asked = true;
  void inTurn(async () => {
    asked = false; let fresh = false;
    try {
      await alone(async () => { fresh = await catchUp(); const n = waiting.length, text = JSON.stringify(list); await idbPutStrict(KEY, text); known = text; waiting = waiting.slice(n); });
      others()?.postMessage('saved');
    } catch (e) { console.warn('[roundtables] could not be stored; kept here and tried again at the next change', e); }
    if (fresh) emit();
  });
}
/** Changes the list as it is at this moment. Everything that shows it is told at once. `change` may be made again on a newer list, so it must depend on nothing but what it is given. */
export function updateRoundtables(change: ChatProject[] | Change): void {
  if (!loaded) { void ensureRoundtablesLoaded().then(() => updateRoundtables(change)); return; }
  const f: Change = typeof change === 'function' ? change : () => change, next = f(list); if (next === list) return;
  list = next; waiting.push(f); save(); emit();
}
/** Resolves once everything changed so far is stored, or could not be. */
export async function flushRoundtables(): Promise<void> { do await turn; while (asked); }

export const patchRoundtable = (id: string, patch: Partial<ChatProject> | ((p: ChatProject) => Partial<ChatProject>)): void => updateRoundtables(now => now.map(p => (p.id === id ? { ...p, ...(typeof patch === 'function' ? patch(p) : patch), updatedAt: Date.now() } : p)));
export const appendRoundtableMessage = (projectId: string, chatId: string, msg: RoundtableMessage): void => patchRoundtable(projectId, p => ({ chats: p.chats.map(c => (c.id === chatId ? { ...c, messages: [...c.messages, msg], updatedAt: Date.now() } : c)) }));
export const addRoundtableSpend = (projectId: string, speaker: string, usd: number): void => { if (usd) updateRoundtables(now => now.map(p => (p.id === projectId ? { ...p, spend: { ...(p.spend ?? {}), [speaker]: ((p.spend as Record<string, number> | undefined)?.[speaker] ?? 0) + usd } } : p))); };

/* ── what is being answered now ──
   One answer at a time in a conversation, whoever asked for it. The page and his iPhone take their turn here, so the page can show what the phone has asked, as it is written, and
   its Stop is a real one. */
export interface RoundtableRun { /** 'page', or the name of who asked */ from: string; speaker: string | null; text: string; stop: () => void }
const runs = new Map<string, RoundtableRun>(), runListeners = new Set<() => void>();
const key = (projectId: string, chatId: string) => `${projectId}:${chatId}`, tellRuns = () => { for (const f of [...runListeners]) { try { f(); } catch { /* as above */ } } };
export const subscribeRoundtableRuns = (f: () => void): (() => void) => { runListeners.add(f); return () => { runListeners.delete(f); }; };
export const roundtableRun = (projectId: string, chatId: string): RoundtableRun | null => runs.get(key(projectId, chatId)) ?? null;
/** Null: something is being answered there already. */
export function beginRoundtableRun(projectId: string, chatId: string, from: string, stop: () => void): { tell: (speaker: string | null, text: string) => void; end: () => void } | null {
  const k = key(projectId, chatId); if (runs.has(k)) return null; runs.set(k, { from, speaker: null, text: '', stop }); tellRuns();
  return { tell: (speaker, text) => { if (!runs.has(k)) return; runs.set(k, { from, speaker, text, stop }); tellRuns(); }, end: () => { if (runs.delete(k)) tellRuns(); } };
}
