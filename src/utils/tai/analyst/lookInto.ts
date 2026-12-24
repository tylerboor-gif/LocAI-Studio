// ── analyst/lookInto.ts (v6.8.8 Gate A, item 2) — "look into it": the one runner both subjects use ──
//
// lookInto(subject, deps): gather read-only sources → deterministic candidates → a local model judges each with a typed
// answer that must cite a source label → LocAI verifies the answer in code (verify.ts) → a Finding is written with its
// evidence. A candidate the model is unsure about, or whose citation fails, is dropped and counted, never written.
// Every dependency (the reads, the local-model ask, the clock, the store) is injected, so tests run with fakes and
// nothing here can reach a paid or cloud model: the only model is the `ask` it is given.
import type { Finding } from './finding';
import { runCleanup, type CleanupDeps, type CleanupResult } from './cleanup';
import { preparePacket, type PacketDeps, type PacketResult } from './packet';
import { readWhole } from './wholeRead';

export type LookSubject = { subject: 'cleanup' } | { subject: 'model-packet'; modelKey: string };
export type LookDeps<S extends LookSubject> = S extends { subject: 'cleanup' } ? CleanupDeps : PacketDeps;
export type LookResult<S extends LookSubject> = S extends { subject: 'cleanup' } ? CleanupResult : PacketResult;

export async function lookInto<S extends LookSubject>(subject: S, deps: LookDeps<S>): Promise<LookResult<S>> {
  if (subject.subject === 'cleanup') return runCleanup(deps as CleanupDeps) as Promise<LookResult<S>>;
  const d = deps as PacketDeps;
  if (d.model.key !== (subject as { modelKey: string }).modelKey) throw new Error('lookInto: the packet deps are for a different model.');
  return (d.whole ? readWhole(d) : preparePacket(d)) as Promise<LookResult<S>>;
}

/** The findings a run wrote (both subjects). */
export const writtenBy = (r: CleanupResult | PacketResult): Finding[] => 'written' in r ? r.written : r.finding ? [r.finding] : [];
