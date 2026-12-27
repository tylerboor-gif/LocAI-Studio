// ── roundtableStore.ts (v6.9 S2, Gate B1) — every Roundtable, in one list with one writer ──
//
// The tables live under `chatproj:compare` (the name of a space retired long ago; it is never renamed). Until now the Roundtable page kept a copy of its own and saved it whole on
// every change, so a table written there by anything else (his iPhone, "Open in Roundtable" from a project) was lost at the page's next save. This holds the list as projectStore.ts
// holds the projects: whoever changes it changes this, the page shows this, and only this writes it. A change is a function of the list as it is now, never of a copy.
//
// LocAI open in two tabs: each tells the other that it saved, and the other reads the list again, so neither writes an old one over a new one.
import { loadProjects, saveProjects, type ChatProject } from './projectChat';
import type { RoundtableMessage } from './roundtable';

const STORE = 'compare' as const, NONE: ChatProject[] = [];
let list: ChatProject[] = NONE, loaded = false, dirty = false, loading: Promise<void> | null = null, saving: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();
const emit = () => { for (const f of [...listeners]) { try { f(); } catch { /* one reader never stops the others */ } } };

export const roundtables = (): ChatProject[] => list;
export const roundtablesLoaded = (): boolean => loaded;
export const subscribeRoundtables = (f: () => void): (() => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const roundtableById = (id: string): ChatProject | null => list.find(p => p.id === id) ?? null;

/** Reads the store, and again when it is asked again; never over a change that is still on its way to it. */
export function loadRoundtables(): Promise<void> {
  loading ??= (async () => {
    try { await saving; const next = await loadProjects(STORE); if (!dirty) list = next; loaded = true; } finally { loading = null; }
    emit();
  })();
  return loading;
}
export const ensureRoundtablesLoaded = (): Promise<void> => (loaded ? Promise.resolve() : loadRoundtables());

let channel: BroadcastChannel | null = null;
function others(): BroadcastChannel | null {
  if (channel || typeof BroadcastChannel === 'undefined') return channel;
  channel = new BroadcastChannel('locai-roundtables'); channel.onmessage = () => { if (loaded && !dirty) void loadRoundtables(); }; (channel as { unref?: () => void }).unref?.(); return channel;
}
function save(): void {
  if (dirty) return; dirty = true;
  queueMicrotask(() => { dirty = false; const now = list; saving = saving.then(() => saveProjects(STORE, now)).then(() => { others()?.postMessage('saved'); }); });
}
/** Changes the list as it is at this moment. Everything that shows it is told at once. */
export function updateRoundtables(change: ChatProject[] | ((now: ChatProject[]) => ChatProject[])): void {
  if (!loaded) { void ensureRoundtablesLoaded().then(() => updateRoundtables(change)); return; }
  const next = typeof change === 'function' ? change(list) : change; if (next === list) return;
  list = next; others(); save(); emit();
}
/** Resolves once everything changed so far is stored. */
export async function flushRoundtables(): Promise<void> { await Promise.resolve(); await saving; }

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
