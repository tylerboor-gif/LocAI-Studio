// ── projectStore.ts (v6.0) — ONE PROJECT STORE, EVERY PROVIDER ───────────────
// Projects used to live under chatproj:<provider>, so "the same project" in
// Claude and Grok were two objects that shared nothing — Ty was pasting files
// between them by hand. The archive is provider-neutral and vendors are lenses
// on it; projects are now the same. One list under chatproj:all; each CHAT
// carries the provider that owns it; files, instruction, notes and the
// project's memory tier (keyed by project id, so it needs no change) are shared.
//
// Single writer. Five keep-alive workspaces each holding their own copy and
// saving the whole list was a last-write-wins clobber waiting to happen the
// moment the list was shared. This module owns the list; workspaces subscribe.
//
// Roundtables (chatproj:compare) are sessions, not projects, and stay where
// they are. The Hub reads this store.

import { useSyncExternalStore, useCallback } from 'react';
import { normalizeProject } from './projectModel';
import { idbGet, idbPut } from './idb';
import type { ChatProject, ProviderId } from './projectChat';

export const UNIFIED_KEY = 'chatproj:all';
const LEGACY: ProviderId[] = ['xai', 'gpt', 'gemini', 'kimi', 'claude'];

let projects: ChatProject[] = [];
let loaded = false;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
function emit() { for (const fn of [...listeners]) { try { fn(); } catch { /* keep going */ } } }

/** Migrate five per-provider lists into one. Same-named projects from different
 *  providers are MERGED: files by name (newest wins), chats concatenated and
 *  tagged, instruction/notes from the first non-empty. Legacy keys are left in
 *  place (read-only provenance; the archive exporter skips nothing). */
async function migrate(): Promise<ChatProject[]> {
  const merged: ChatProject[] = [];
  for (const p of LEGACY) {
    let list: ChatProject[] = [];
    try {
      const raw = await idbGet(`chatproj:${p}`);
      if (typeof raw === 'string' && raw) list = JSON.parse(raw) as ChatProject[];
    } catch { list = []; }
    for (const proj of list) {
      const tagged: ChatProject = {
        ...proj,
        origin: proj.origin ?? p,
        chats: proj.chats.map(c => ({ ...c, provider: c.provider ?? p })),
      };
      const twin = merged.find(m => m.name.trim().toLowerCase() === tagged.name.trim().toLowerCase());
      if (!twin) { merged.push(tagged); continue; }
      // Merge into the twin.
      const files = [...twin.files];
      for (const f of tagged.files) {
        const i = files.findIndex(x => x.name === f.name);
        if (i < 0) files.push(f);
        else if ((f.addedAt ?? 0) > (files[i].addedAt ?? 0)) files[i] = f;
      }
      twin.files = files;
      twin.chats = [...twin.chats, ...tagged.chats];
      twin.systemPrompt = twin.systemPrompt || tagged.systemPrompt;
      twin.notes = twin.notes || tagged.notes;
      twin.spend = { ...(twin.spend ?? {}), ...(tagged.spend ?? {}) };
      twin.updatedAt = Math.max(twin.updatedAt, tagged.updatedAt);
      twin.mergedFrom = [...(twin.mergedFrom ?? []), `${p}:${tagged.id}`];
    }
  }
  return merged;
}

export function ensureProjectsLoaded(): Promise<void> {
  if (loaded) return Promise.resolve();
  if (loading) return loading;
  loading = (async () => {
    try {
      const raw = await idbGet(UNIFIED_KEY);
      if (typeof raw === 'string' && raw) {
        const parsed = JSON.parse(raw) as ChatProject[];
        // v6.4 (B1) — legacy chat.provider becomes origin metadata on read.
        projects = Array.isArray(parsed) ? parsed.map(normalizeProject) : [];
      } else {
        projects = (await migrate()).map(normalizeProject);
        await idbPut(UNIFIED_KEY, JSON.stringify(projects));
      }
    } catch (e) {
      console.warn('[projects] load failed', e);
      projects = [];
    }
    loaded = true;
    emit();
  })();
  return loading;
}

let saveTimer: number | null = null;
function persist() {
  if (saveTimer !== null) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    saveTimer = null;
    void idbPut(UNIFIED_KEY, JSON.stringify(projects)).catch(e => console.warn('[projects] save failed', e));
  }, 250);
}

/**
 * v6.6.6 §23 — write now rather than on the debounce. Durability that depends
 * on a timer having fired is not durability, and a reload test that waits for
 * one is testing the timer.
 */
export async function flushProjects(): Promise<void> {
  if (saveTimer !== null) { window.clearTimeout(saveTimer); saveTimer = null; }
  await idbPut(UNIFIED_KEY, JSON.stringify(projects));
}

/**
 * A full reload simulation: drop everything cached in memory, keeping whatever
 * reached storage. Mirrors `__resetConversationsForTests`. Do NOT make it clear
 * storage — that is how a durability test stops proving durability.
 */
export function __resetProjectsForTests(): void {
  projects = [];
  loaded = false;
  loading = null;
  if (saveTimer !== null) { window.clearTimeout(saveTimer); saveTimer = null; }
}

export function getProjects(): ChatProject[] { return projects; }
export function isProjectsLoaded(): boolean { return loaded; }
export function subscribeProjects(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
/** The one writer. Accepts a value or an updater, like a setState. */
export function setProjects(next: ChatProject[] | ((prev: ChatProject[]) => ChatProject[])): void {
  if (!loaded) return;   // never flush an empty list over real data on a slow open
  projects = typeof next === 'function' ? next(projects) : next;
  emit();
  persist();
}

/** React binding. Every workspace sees the same list and writes through the
 *  same setter; a write in the Claude space is visible in the Grok space
 *  immediately, with no reload and no second copy. */
export function useSharedProjects(): [ChatProject[], typeof setProjects, boolean] {
  const list = useSyncExternalStore(subscribeProjects, getProjects, getProjects);
  const ready = useSyncExternalStore(subscribeProjects, isProjectsLoaded, isProjectsLoaded);
  const set = useCallback(setProjects, []);
  return [list, set, ready];
}
