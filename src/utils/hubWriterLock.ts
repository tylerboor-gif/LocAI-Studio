// ── hubWriterLock.ts (v6.8.7.5 Gate 6b, change C1) — one writer at a time in a code job ──
//
// A code job keeps ONE staged copy. Two tasks that write to it at once could interleave edits to the same files, so a
// task whose seat may write waits while another writing task runs. Read-only tasks run alongside. Jobs without a staged
// code workspace are unchanged.
import type { HubJob, HubRole } from './hub';

export const seatWrites = (seat: Pick<HubRole, 'canWrite'> | undefined | null) => !!seat && seat.canWrite === true;

/** May this seat start now? `inFlight` are the seats already running or picked in this scheduler pass. */
export function writerMayStart(job: Pick<HubJob, 'codeJob'>, seat: Pick<HubRole, 'canWrite'>, inFlight: ReadonlyArray<Pick<HubRole, 'canWrite'> | undefined>): boolean {
  if (!job.codeJob || !seatWrites(seat)) return true;
  return !inFlight.some(seatWrites);
}
