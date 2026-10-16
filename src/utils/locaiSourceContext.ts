import { SOURCE_UNAVAILABLE, SOURCE_PRECEDENCE } from './locaiSourceAuthority';
// ── locaiSourceContext.ts (v6.6.6.9 WS-C) — ONE plumbing, three personalities ──
//
// Interact, Projects and Roundtable consume the SAME read-only Repository
// Intelligence through this builder, each in its own UX:
//   · gate retrieval   — only when locaiSourceGate says so (LocAI + intent, or armed)
//   · Pin              — specific retrieved refs (path + line range), never the repo
//   · Deep Work digest — a reusable SUBSYSTEM MAP (files, symbols, imports) grounded
//                        in the index; it replaces raw lines on later turns
//   · seat follow-up   — a Roundtable seat asks for more with a bounded directive
// Everything returned is bounded and carries a receipt + source refs. Nothing
// here can write, and nothing is written to memory automatically (D5).
import { locaiSourceGate, repoTransport, sourceReceipt, sourceRefsOf, type LocaiSourceMode, type RepoSearchResult, type RepoReadResult } from './repoIntel';
import type { MemorySourceRef } from './memorySourceRefs';
import { noteRepositorySnapshot } from './memoryTool';

export interface LocaiDigest { snapshot: string; topic: string; text: string; refs: MemorySourceRef[]; createdAt: number }
export interface LocaiSourceState { mode: LocaiSourceMode; pins?: MemorySourceRef[]; digest?: LocaiDigest }
export interface LocaiSourceContext { context: string; receipt: string; refs: MemorySourceRef[]; snapshot: string; retrieved: boolean; pinned: number; digest: boolean }

const PIN_LINES = 80;          // per pin
const MAX_PINS = 6;

/** Build this turn's LocAI Source context, or null when nothing applies. */
export async function buildLocaiSourceContext(prompt: string, s: LocaiSourceState, opts: { lineBudget?: number } = {}): Promise<LocaiSourceContext | null> {
  if (s.mode === 'off') return null;
  const gate = locaiSourceGate(prompt, s.mode);
  const blocks: string[] = []; const refs: MemorySourceRef[] = [];
  const failures:string[]=[];
  let snapshot = ''; const files = new Set<string>(); let lines = 0; let retrieved = false;
  if (gate.eligible) {
    try {
      const r: RepoSearchResult = await repoTransport().search(prompt, { k: 6, lineBudget: opts.lineBudget ?? 320 });
      snapshot = r.snapshot; retrieved = r.hits.length > 0; noteRepositorySnapshot(r.snapshot);
      for (const h of r.hits) { blocks.push(`--- ${h.path}:${h.startLine}-${h.endLine}${h.symbol ? ` (${h.symbol})` : ''} · content ${h.hash} ---\n${h.text}`); files.add(h.path); lines += h.endLine - h.startLine + 1; }
      refs.push(...sourceRefsOf(r));
    } catch(e) { failures.push(String((e as Error).message??e)); }
  }
  const pins = (s.pins ?? []).slice(0, MAX_PINS);
  for (const p of pins) {
    if (!p.path) continue;
    try {
      const start = p.lineStart ?? 1; const end = Math.min(p.lineEnd ?? start + PIN_LINES - 1, start + PIN_LINES - 1);
      const r: RepoReadResult = await repoTransport().read(p.path, start, end);
      snapshot ||= r.snapshot;
      blocks.push(`--- PINNED ${r.path}:${r.startLine}-${r.endLine} · content ${r.hash} ---\n${r.text}`); files.add(r.path); lines += r.endLine - r.startLine + 1;
      refs.push({ kind: 'repository', repositorySnapshot: r.snapshot, path: r.path, sourceHash: r.hash, lineStart: r.startLine, lineEnd: r.endLine, symbol: p.symbol, retrievedAt: Date.now() });
    } catch(e) { failures.push(String((e as Error).message??e)); }
  }
  if (s.digest) { blocks.unshift(`--- SUBSYSTEM DIGEST "${s.digest.topic}" (snapshot ${s.digest.snapshot}) ---\n${s.digest.text}`); snapshot ||= s.digest.snapshot; refs.push(...s.digest.refs); }
  if (failures.length) blocks.unshift(SOURCE_UNAVAILABLE+' '+failures.join('; '));
  if (gate.eligible) blocks.unshift(SOURCE_PRECEDENCE);
  if (!blocks.length) return null;
  const receipt = (failures.length?'LocAI Source · unavailable · ':'')+sourceReceipt({ snapshot: snapshot || s.digest?.snapshot || '?', files: files.size, lines });
  const staleDigest = s.digest && snapshot && s.digest.snapshot !== snapshot ? ` The digest was prepared from snapshot ${s.digest.snapshot} and is STALE for code truth; the retrieved/pinned lines win.` : '';
  return {
    context: [`[${receipt}${pins.length ? ` · ${pins.length} pinned` : ''}${s.digest ? ' · digest' : ''}]`, `Live retrieved/pinned lines are current source; any digest is historical until checked against current snapshot. It outranks any remembered description of LocAI's code.${staleDigest} You cannot edit the repository; propose a Work Queue ticket or a Repair with Hub request instead.`, ...blocks].join('\n\n'),
    receipt, refs, snapshot, retrieved, pinned: pins.length, digest: !!s.digest,
  };
}

/**
 * Deep Work for LocAI Source: a reusable SUBSYSTEM MAP for a topic — file list,
 * symbols per file, and 1-line anchors — grounded in the index. $0 (no model).
 * Later turns carry this map instead of raw source.
 */
export async function prepareLocaiDigest(topic: string): Promise<LocaiDigest> {
  const r = await repoTransport().search(topic, { k: 8, lineBudget: 400 });
  const byFile = new Map<string, { symbols: Set<string>; ranges: string[] }>();
  for (const h of r.hits) {
    const e = byFile.get(h.path) ?? { symbols: new Set<string>(), ranges: [] };
    if (h.symbol) e.symbols.add(h.symbol);
    e.ranges.push(`${h.startLine}-${h.endLine}`);
    byFile.set(h.path, e);
  }
  const text = [...byFile.entries()].map(([p, e]) => `${p} · lines ${e.ranges.join(', ')}${e.symbols.size ? ` · symbols ${[...e.symbols].join(', ')}` : ''}`).join('\n').slice(0, 2400);
  return { snapshot: r.snapshot, topic: topic.slice(0, 120), text, refs: sourceRefsOf(r), createdAt: Date.now() };
}

/* ── Roundtable seat follow-up reads ──────────────────────────────────────────
   A seat asks for more with ONE line per read:  [[locai-read src/x.ts:120-180]]
   At most 2 per seat reply, each ≤ 80 lines; served read-only with a receipt. */
export interface SeatReadRequest { path: string; start: number; end: number }
export function parseSeatReadRequests(reply: string): SeatReadRequest[] {
  const out: SeatReadRequest[] = [];
  for (const m of String(reply ?? '').matchAll(/\[\[locai-read\s+([A-Za-z0-9_./-]+?)(?::(\d+)(?:-(\d+))?)?\]\]/g)) {
    if (out.length >= 2) break;
    const start = Math.max(1, Number(m[2] ?? 1)); const end = Math.max(start, Math.min(Number(m[3] ?? start + 79), start + 79));
    if (m[1].includes('..')) continue;
    out.push({ path: m[1], start, end });
  }
  return out;
}
export async function serveSeatReads(reqs: SeatReadRequest[], seat: string): Promise<{ blocks: string[]; refs: MemorySourceRef[] }> {
  const blocks: string[] = []; const refs: MemorySourceRef[] = [];
  for (const q of reqs) {
    try {
      const r = await repoTransport().read(q.path, q.start, q.end);
      blocks.push(`--- ${seat} requested ${r.path}:${r.startLine}-${r.endLine} · LocAI Source · read only · snapshot ${r.snapshot} ---\n${r.text}`);
      refs.push({ kind: 'repository', repositorySnapshot: r.snapshot, path: r.path, sourceHash: r.hash, lineStart: r.startLine, lineEnd: r.endLine, seat, retrievedAt: Date.now() });
    } catch { blocks.push(`--- ${seat} requested ${q.path}: refused (outside the LocAI source index) ---`); }
  }
  return { blocks, refs };
}

/** The ONE line a Roundtable/Project system prompt adds so seats know how to ask. */
export const LOCAI_SOURCE_SEAT_HINT = 'When authorized for this turn, use locai_source_search/list/read iteratively to inspect current code. LocAI Source is available read-only. To read more of the LocAI repository, put a line like [[locai-read src/utils/hub.ts:120-180]] in your reply (at most 2, ≤ 80 lines each). You cannot edit the repository.';
