// ── repoIntel.ts (v6.6.6.9 WS-B) — READ-ONLY LocAI source, gated ────────────
//
// Repository Intelligence may be AVAILABLE without being INJECTED. Automatic
// retrieval for a turn requires BOTH:
//   1. the current prompt says "LocAI" (case-insensitive) OR the owner armed
//      LocAI Source for this conversation/session; and
//   2. the prompt expresses SOURCE-RELEVANT intent (implementation, bug,
//      behaviour, code path, UI implementation, registry, pricing impl…).
// "LocAI looks great today" never retrieves. Off always wins.
// Evidence is bounded (top files × small windows, hard line budget) and every
// use shows a receipt. Nothing here can write: the launcher exposes only
// status / search / read.

import { noteRepositorySnapshot } from './memoryTool';

export type LocaiSourceMode = 'off' | 'auto' | 'armed';

const TRIGGER = /\blocai\b/i;
const SOURCE_INTENT = new RegExp([
  'implement', 'implementation', 'architecture', '\\bcode\\b', 'code ?path', '\\bsource\\b', '\\bbug\\b', 'broken', '\\berror\\b', 'exception', 'crash', 'stack',
  'regression', 'troubleshoot', 'debug', '\\bfix\\b', 'why (?:is|does|do|are|did|isn\'t|doesn\'t|won\'t|can\'t)', 'how (?:is|does|do) .{0,40}(?:work|implemented|built|computed|decided)',
  'where (?:is|are|does|do)', 'which (?:file|function|component|module)', '\\bfile\\b', 'function', 'component', 'module', 'registry', 'pricing (?:logic|implementation|code|registry)',
  '\\bhook\\b', 'endpoint', 'schema', 'renders?', 'rendering', '\\bui\\b', 'layout', '\\bcss\\b', 'popover', 'overflow', 'escap', 'z-?index', 'state (?:machine|store)', 'behaviou?r', 'verifier', 'planner', 'bridge',
].join('|'), 'i');

export interface GateDecision { eligible: boolean; reason: 'off' | 'no-trigger' | 'no-source-intent' | 'triggered' | 'armed' }

/** THE gate. Pure. */
export function locaiSourceGate(prompt: string, mode: LocaiSourceMode): GateDecision {
  if (mode === 'off') return { eligible: false, reason: 'off' };
  if (mode === 'armed') return { eligible:true,reason:'armed' };
  const text = String(prompt ?? '');
  const triggered = TRIGGER.test(text);
  if (!triggered) return { eligible: false, reason: 'no-trigger' };
  if (!SOURCE_INTENT.test(text)) return { eligible: false, reason: 'no-source-intent' };
  return { eligible: true, reason: triggered ? 'triggered' : 'armed' };
}

export interface RepoHit { path: string; hash: string; startLine: number; endLine: number; symbol?: string; reason: string; text: string }
export interface RepoSearchResult { snapshot: string; indexedAt: number; query: string; files: number; lines: number; hits: RepoHit[]; readOnly: true }
export interface RepoReadResult { snapshot: string; path: string; hash: string; startLine: number; endLine: number; text: string; readOnly: true }

/** Transport (injectable for $0 tests; production = the local launcher). */
export interface RepoTransport {
  status(): Promise<{ snapshot: string; indexedAt: number; files: number; readOnly: true; operations: readonly string[] }>;
  search(query: string, opts?: { k?: number; lineBudget?: number; scope?:string }): Promise<RepoSearchResult>;
  list?(path?:string):Promise<{snapshot:string;paths:string[];readOnly:true}>;
  read(path: string, start?: number, end?: number): Promise<RepoReadResult>;
}
export const launcherRepoTransport: RepoTransport = {
  async status() { const r = await fetch('/launcher/source/status'); if (!r.ok) throw new Error(`LocAI Source unavailable (${r.status})`); return r.json(); },
  async search(query, opts = {}) { const r = await fetch('/launcher/source/search', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, ...opts }) }); if (!r.ok) throw new Error(`LocAI Source unavailable (${r.status})`); return r.json(); },
  async list(path='') { const r=await fetch('/launcher/source/list',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({path})});if(!r.ok)throw new Error(`LocAI Source list unavailable (${r.status})`);return r.json(); },
  async read(path, start, end) { const r = await fetch('/launcher/source/read', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path, start, end }) }); if (!r.ok) throw new Error(`LocAI Source read refused (${r.status})`); return r.json(); },
};
let transport: RepoTransport = launcherRepoTransport;
export function setRepoTransport(t: RepoTransport | null): void { transport = t ?? launcherRepoTransport; }
export function repoTransport(): RepoTransport { return transport; }

/** The compact receipt shown whenever source evidence was used. */
export function sourceReceipt(r: Pick<RepoSearchResult, 'snapshot' | 'files' | 'lines'>): string {
  return `LocAI Source · read only · snapshot ${r.snapshot} · ${r.files} file${r.files === 1 ? '' : 's'} / ${r.lines} relevant line${r.lines === 1 ? '' : 's'}`;
}

/** Bounded model context: header with the receipt + per-window provenance. Never the whole repo. */
export function formatSourceContext(r: RepoSearchResult): string {
  const blocks = r.hits.map(h => `--- ${h.path}:${h.startLine}-${h.endLine}${h.symbol ? ` (${h.symbol})` : ''} · content ${h.hash} ---\n${h.text}`);
  return [
    `[${sourceReceipt(r)}]`,
    'Read-only evidence from the CURRENT LocAI source snapshot. It outranks any remembered description of LocAI\'s code. You cannot edit the repository; to change LocAI, propose a Work Queue ticket or a Repair with Hub request.',
    ...blocks,
  ].join('\n\n');
}

/** Provenance refs (WS-D) for anything derived from this evidence. */
export function sourceRefsOf(r: RepoSearchResult): import('./memorySourceRefs').MemorySourceRef[] {
  return r.hits.map(h => ({ kind: 'repository', repositorySnapshot: r.snapshot, path: h.path, sourceHash: h.hash, symbol: h.symbol, lineStart: h.startLine, lineEnd: h.endLine, retrievedAt: r.indexedAt }));
}

/** Gate + retrieve in one call for a surface turn. Returns null when not eligible. */
export async function retrieveForTurn(prompt: string, mode: LocaiSourceMode, opts: { k?: number; lineBudget?: number } = {}): Promise<{ gate: GateDecision; result: RepoSearchResult | null; error?: string }> {
  const gate = locaiSourceGate(prompt, mode);
  if (!gate.eligible) return { gate, result: null };
  try { const result = await transport.search(prompt, opts); noteRepositorySnapshot(result.snapshot); return { gate, result }; }
  catch (e) { return { gate, result: null, error: String((e as Error)?.message ?? e) }; }
}
