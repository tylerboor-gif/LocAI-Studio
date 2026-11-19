// ── hubSaveStats.ts (v6.8.8 Gate S) — what the Hub's job saves cost, as numbers, for probe stage `hub-save` ──
//
// Ty's hub-tai receipt on f99e2e5b: 88 screen freezes over 50 ms during one Hub job, the five longest (2.2 to 4.5 s) all
// an unnamed user-callback in hub.ts. That callback was the job store's debounced save (hub.ts persist), which turned
// every stored job into one JSON block on the page's thread. This module counts what each save costs: how many jobs are
// stored, how many characters were written, how long serialising took (page thread), how long handing the values to
// IndexedDB took (page thread) and how long until the write committed (wall time). Numbers and flags only: never a job,
// a name, an id or content (house rule 1).
//
// The row is written to LocAI's local telemetry store (suite `hub-save`) for this exact commit, at most once a second,
// with the screen freezes since the first save of this run (perf/longTasks.ts) beside it.
import { freezesBetween, longTasksBetween } from './perf/longTasks';

export const HUB_SAVE_SUITE = 'hub-save';

/** One save, as the job store measured it. `format`: 1 = one block holding every job (before Gate S), 2 = one record per job. */
export interface SaveSample { format: 1 | 2; serializeMs: number; queueMs: number; commitMs: number; chars: number; records: number; deleted: number; jobsStored: number; storedChars: number; ok: boolean; at?: number }
/** The read at start-up: how many jobs, how many characters, how long the read and the decode took (ms). */
export interface LoadSample { format: 0 | 1 | 2; jobs: number; chars: number; readMs: number; decodeMs: number }
/** The one-time move from the old block to one record per job (Gate S part 2): the old block's size and what turning
 *  every job into text cost then, which is what each save cost before. Kept in the store's index, so every run reports it. */
export interface MoveSample { jobs: number; chars: number; serializeMs: number; writeMs: number; verifyMs: number; merged: boolean }

export interface HubSaveRow {
  /** 1 = one block holding every job; 2 = one record per job. */
  format: number;
  jobsStored: number; storedChars: number;
  /** Saves that wrote; saves that found nothing changed (format 2 only); saves that failed. */
  saves: number; savesNothingToWrite: number; savesFailed: number;
  /** Saves whose serialising alone took over 50 ms (a freeze by itself). */
  savesOver50Ms: number;
  savedCharsLast: number; savedCharsWorst: number; recordsLast: number; recordsWorst: number; recordsDeleted: number;
  serializeLastMs: number; serializeWorstMs: number; serializeMedianMs: number; serializeTotalMs: number;
  /** Handing the values to IndexedDB, on the page's thread (the browser copies each value here). */
  queueLastMs: number; queueWorstMs: number; queueMedianMs: number;
  /** Until the write committed (wall time; mostly off the page's thread). */
  writeLastMs: number; writeWorstMs: number; writeMedianMs: number; writeTotalMs: number;
  /** The longest save on the page's thread: serialising plus handing over. */
  saveWorstMs: number;
  loadFormat: number; loadJobs: number; loadChars: number; loadReadMs: number; loadDecodeMs: number;
  moved: boolean; movedJobs: number; movedChars: number; moveSerializeMs: number; moveWriteMs: number; moveVerifyMs: number; moveMerged: boolean;
  /** Screen freezes since the first save of this run: long tasks over 50 ms and the longest (ms). */
  longTasks: number; longTaskWorstMs: number;
}

const ms = (n: number) => Math.max(0, Math.round(Number(n) || 0));
const median = (xs: number[]) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]; };
const KEEP = 500;

let samples: SaveSample[] = [];
let counts = { saves: 0, nothing: 0, failed: 0, over50: 0, deleted: 0, serializeTotal: 0, writeTotal: 0 };
let worst = { chars: 0, records: 0, serialize: 0, queue: 0, write: 0, save: 0 };
let last: SaveSample | null = null;
let load: LoadSample | null = null, move: MoveSample | null = null;
let firstSaveAt = 0;
let stored = { format: 0, jobs: 0, chars: 0 };

/** The job store calls this after every save that wrote (or failed to write). */
export function noteHubSave(s: SaveSample): void {
  try {
    const at = s.at ?? Date.now();
    if (!firstSaveAt) firstSaveAt = at - Math.ceil(s.serializeMs + s.queueMs) - 300;
    stored = { format: s.format, jobs: s.jobsStored, chars: s.storedChars };
    if (!s.ok) { counts.failed++; scheduleRow(); return; }
    counts.saves++; counts.deleted += s.deleted; counts.serializeTotal += s.serializeMs; counts.writeTotal += s.commitMs;
    if (s.serializeMs > 50) counts.over50++;
    worst = { chars: Math.max(worst.chars, s.chars), records: Math.max(worst.records, s.records), serialize: Math.max(worst.serialize, s.serializeMs), queue: Math.max(worst.queue, s.queueMs), write: Math.max(worst.write, s.commitMs), save: Math.max(worst.save, s.serializeMs + s.queueMs) };
    last = s; samples.push(s); if (samples.length > KEEP) samples = samples.slice(-KEEP);
    scheduleRow();
  } catch { /* measuring never breaks a save */ }
}
/** A save that found nothing to write (one record per job: no job changed). */
export function noteHubSaveNothing(): void { counts.nothing++; scheduleRow(); }
export function noteHubLoad(l: LoadSample): void { load = l; stored = { format: l.format, jobs: l.jobs, chars: l.chars }; }
export function noteHubMove(m: MoveSample | null): void { move = m; }

export function hubSaveRow(now = Date.now()): HubSaveRow {
  const lt = firstSaveAt ? longTasksBetween(firstSaveAt, now) : null;
  return {
    format: stored.format, jobsStored: stored.jobs, storedChars: stored.chars,
    saves: counts.saves, savesNothingToWrite: counts.nothing, savesFailed: counts.failed, savesOver50Ms: counts.over50,
    savedCharsLast: last?.chars ?? 0, savedCharsWorst: worst.chars, recordsLast: last?.records ?? 0, recordsWorst: worst.records, recordsDeleted: counts.deleted,
    serializeLastMs: ms(last?.serializeMs ?? 0), serializeWorstMs: ms(worst.serialize), serializeMedianMs: ms(median(samples.map(s => s.serializeMs))), serializeTotalMs: ms(counts.serializeTotal),
    queueLastMs: ms(last?.queueMs ?? 0), queueWorstMs: ms(worst.queue), queueMedianMs: ms(median(samples.map(s => s.queueMs))),
    writeLastMs: ms(last?.commitMs ?? 0), writeWorstMs: ms(worst.write), writeMedianMs: ms(median(samples.map(s => s.commitMs))), writeTotalMs: ms(counts.writeTotal),
    saveWorstMs: ms(worst.save),
    loadFormat: load?.format ?? 0, loadJobs: load?.jobs ?? 0, loadChars: load?.chars ?? 0, loadReadMs: ms(load?.readMs ?? 0), loadDecodeMs: ms(load?.decodeMs ?? 0),
    moved: !!move, movedJobs: move?.jobs ?? 0, movedChars: move?.chars ?? 0, moveSerializeMs: ms(move?.serializeMs ?? 0), moveWriteMs: ms(move?.writeMs ?? 0), moveVerifyMs: ms(move?.verifyMs ?? 0), moveMerged: !!move?.merged,
    longTasks: ms(lt?.count ?? 0), longTaskWorstMs: ms(lt?.worstMs ?? 0),
  };
}

// The row: at most once a second, after the save that changed it. hubProbeRows is loaded when first needed, so the job
// store (hub.ts) does not import the probe rows (which import the Hub).
let rowTimer: ReturnType<typeof setTimeout> | null = null, lastRowAt = 0;
let writer: ((row: HubSaveRow, extra?: { freezes?: ReturnType<typeof freezesBetween> }) => boolean) | null = null;
let rowsOn = true;
/* Only in the running app: the build defines __LOCAI_SOURCE__ (vite.config.ts, dev and build). A row without it names no
   commit, so the probe could never match it; and outside the app (tests) a save must not reach the network. */
const inApp = () => typeof __LOCAI_SOURCE__ !== 'undefined';
function scheduleRow(): void {
  if (!rowsOn || rowTimer || !inApp()) return;
  const wait = Math.max(0, 1000 - (Date.now() - lastRowAt));
  rowTimer = setTimeout(function hubSaveRowWrite() {
    rowTimer = null; lastRowAt = Date.now();
    void import('./hubProbeRows').then(m => {
      writer ??= m.probeRowWriter<HubSaveRow>(HUB_SAVE_SUITE);
      const now = Date.now();
      writer(hubSaveRow(now), firstSaveAt ? { freezes: freezesBetween(firstSaveAt, now) } : {});
    }).catch(() => null);
  }, wait);
}

/** Tests: start again, and optionally stop writing rows (so a test process is not kept waiting by the timer). */
export function resetHubSaveStatsForTests(opts: { rows?: boolean } = {}): void {
  samples = []; counts = { saves: 0, nothing: 0, failed: 0, over50: 0, deleted: 0, serializeTotal: 0, writeTotal: 0 };
  worst = { chars: 0, records: 0, serialize: 0, queue: 0, write: 0, save: 0 };
  last = null; load = null; move = null; firstSaveAt = 0; stored = { format: 0, jobs: 0, chars: 0 };
  if (rowTimer) clearTimeout(rowTimer);
  rowTimer = null; rowsOn = opts.rows ?? true;
}
