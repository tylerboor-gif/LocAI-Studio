// ── controls/bridge.ts (v6.8.7.5 Gate 8) — one job, two views ──
//
// A Hub job TIA started is also a TAI job. This file keeps the TAI view of it: a row on Today's "What TIA is working on"
// (`waiting-on-you` when a member asks, the plan waits for Go, or a result waits for Ty's decision), with its result and
// a link to the job in the Hub. The row is a VIEW: the Hub keeps the job, nothing is copied into TAI's jobs store, and
// the row's state is always the Hub's (jobs/queue.ts `mirror`).
//
// It is also where TIA does the things that happen between turns, each once:
//   · the plan became ready → TIA presses Go only inside the rule (taiHub.ts goRule); otherwise it says the plan is ready,
//     what it costs, and that it is waiting on Ty;
//   · a member asked → TIA answers from something Ty already said for this job (and says that it did), or relays the
//     question to Ty;
//   · a result arrived → "it's waiting on you" (never "done": that is only said once the Hub says it was accepted).
// What it says is spoken when a conversation is on and nobody is speaking; otherwise the row on Today carries it.
//
// It also writes the numbers-and-flags row that probe stage `hub-tai` reads (hubProbeRows.ts taiRow): counts only.
import type { HubJob } from '../../hub';
import { taiJobs } from '../jobs/client';
import type { JobQueue } from '../jobs/queue';
import { taiPrefGet, taiPrefSet } from '../prefsStore';
import { subscribeShortcutPrefs } from '../shortcutPrefs';
import { loadHubLimits, subscribeHubLimits } from './limits';
import { answerFromFact, stoodDownLine, goIfAllowed, hubSwitchedOn, noteWatched, standDown, subscribeTaiHubHost, taiHubHost, taiHubJobs, taiHubView, type SameQuestion } from './taiHub';

export const HUB_JOB_KIND = 'hub';
export const hubRowId = (jobId: string) => `hub-${jobId}`;

/* ── what TIA did for each job, as counts (the probe row; nothing else reads them) ── */
export interface HubJobStats { startedSwitchOn: boolean; startedLimitsSet: boolean; relayed: number; carried: number; spoken: number; fromFact: number; goByTai: number; carriedIds: string[] }
const STATS_KEY = 'locai:tai:hub-stats:v1', KEEP = 12;
const blank = (): HubJobStats => ({ startedSwitchOn: false, startedLimitsSet: false, relayed: 0, carried: 0, spoken: 0, fromFact: 0, goByTai: 0, carriedIds: [] });
let stats: Record<string, HubJobStats> | null = null, refusedOff = 0;
const allStats = () => { if (!stats) { try { stats = JSON.parse(taiPrefGet(STATS_KEY) ?? '{}') ?? {}; } catch { stats = {}; } } return stats!; };
export const hubJobStats = (jobId: string): HubJobStats => ({ ...blank(), ...allStats()[jobId] });
export function noteHub(jobId: string, patch: (s: HubJobStats) => void): void {
  const all = allStats(), s = { ...blank(), ...all[jobId] };
  patch(s); s.carriedIds = s.carriedIds.slice(-20); all[jobId] = s;
  const keys = Object.keys(all); for (const k of keys.slice(0, Math.max(0, keys.length - KEEP))) delete all[k];
  try { taiPrefSet(STATS_KEY, JSON.stringify(all)); } catch { /* kept for this session */ }
}
/** TIA refused a Hub request because the switch is off (reported by the probe; never judged). */
export const noteRefusedOff = () => { refusedOff++; };
export const refusedWhileOff = () => refusedOff;
export function resetHubBridgeForTests(): void { stats = {}; refusedOff = 0; announced.clear(); try { taiPrefSet(STATS_KEY, null); } catch { /* none */ } }

export interface BridgeDeps {
  queue?: JobQueue;
  /** say one host line in the live conversation (scribeSession.sayHostLine); false when it could not */
  say?: (text: string) => Promise<boolean>;
  conversation?: () => { live: boolean; replyActive: boolean; ownerSpeaking: boolean };
  /** is a later question the same as one Ty already answered for this job? (the model on this Mac; absent: exact match only) */
  judge?: SameQuestion;
  /** the probe row for the newest job TIA started (default: none) */
  writeRow?: (job: HubJob | null) => void;
  retryMs?: number; tries?: number; set?: (fn: () => void, ms: number) => unknown;
}

const announced = new Set<string>();
const lowerFirst = (t: string) => `${t[0]?.toLowerCase() ?? ''}${t.slice(1)}`;
function announce(deps: BridgeDeps, line: string, tries = 0): void {
  if (!deps.say || !deps.conversation) return;                       // Today's row carries it
  const c = deps.conversation();
  if (!c.live) return;
  if ((c.replyActive || c.ownerSpeaking) && tries < (deps.tries ?? 40)) { (deps.set ?? ((fn, ms) => setTimeout(fn, ms)))(() => announce(deps, line, tries + 1), deps.retryMs ?? 1500); return; }
  void deps.say(line).catch(() => false);
}

/** One pass over the jobs TIA started. Each thing is acted on once (by its own key), then every row is brought up to date. */
export async function syncTaiHub(deps: BridgeDeps = {}): Promise<void> {
  const queue = deps.queue ?? taiJobs, host = taiHubHost();
  if (!host) return;
  for (const first of taiHubJobs()) {
    const v = taiHubView(first);
    if (v.phase === 'planning') noteWatched(first.id);
    if (v.phase === 'asking') for (const ask of v.asks) {
      if (announced.has(`ask:${ask.id}`)) continue;
      announced.add(`ask:${ask.id}`);
      const mine = ask.kind === 'member' ? await answerFromFact(first, ask, deps.judge) : null;
      if (mine) { noteHub(first.id, s => { s.fromFact++; }); announce(deps, mine.text); }
      else { noteHub(first.id, s => { s.relayed++; }); announce(deps, `${ask.who} on the Hub job “${first.name}” asks: “${ask.text}” Tell me your answer and I’ll pass it on.`); }
    }
    else if (v.phase === 'plan-ready') {
      const key = `plan:${first.id}:${first.planRevision ?? 0}`;
      if (!announced.has(key)) {
        announced.add(key);
        const r = await goIfAllowed(first.id);
        if (r.went) noteHub(first.id, s => { s.goByTai++; });
        announce(deps, r.spoken);   // v6.8.8 U2 (item 5): the short form; the row keeps the path
      }
    }
    else if (v.phase === 'result') {
      const key = `result:${first.id}:${v.toAccept ? first.finalReview?.requestedAt ?? 1 : 0}`;
      /* v6.8.8 U2 (item 5) — cause G: each line said the job's name and then the full path to it, which repeats the
         name (8 to 13 s aloud). Said now: what changed and what waits on Ty, once (taiHub.ts `spoken`); the row on Today
         keeps the full line with the path. */
      if (!announced.has(key)) { announced.add(key); announce(deps, v.spoken ?? v.line); }
    }
    else if (v.phase === 'held' && !v.quiet) {   // item 6: a held job is said aloud only when something is known to wait on Ty or to have stopped
      const key = `held:${first.id}:${v.line}`;
      if (!announced.has(key)) { announced.add(key); announce(deps, `About “${first.name}”: ${lowerFirst(v.spoken ?? v.line)}`); }
    }
  }
  // Bring every row up to date from the Hub's record as it is now (an action above may have moved a job on).
  const now = taiHubJobs(), ids = new Set(now.map(j => j.id));
  for (const job of now) {
    const v = taiHubView(job), summary = job.summary?.trim().slice(0, 600) || null, stopped = stoodDownLine(job);
    /* v6.8.8 Gate 0b (item 3) — a job that had already ended (accepted, or stopped) before this run of LocAI first saw it
       is not put on TAI's board. Every job TIA ever started stays in the Hub, so after each restart this pass mirrored the
       old accepted ones as new rows: ended "now", "You asked", with a result. The standing layer (standing/live.ts) speaks
       any finished row with a result it has not said in this run, so TIA said the old acceptance aloud again, and Today
       listed it under "What TIA is working on". A job that ends while its row is on the board still moves to done/stopped
       there (Gate 8): that is the one time it is said. */
    if ((v.state === 'done' || v.state === 'cancelled') && !queue.get(hubRowId(job.id))) continue;
    queue.mirror({ id: hubRowId(job.id), kind: HUB_JOB_KIND, title: `Hub job: ${job.name}`, state: v.state, progress: stopped ? `${stopped} ${v.line}` : v.line, createdAt: job.tai!.startedAt, hub: { jobId: job.id },
      result: v.phase === 'accepted' ? (summary ?? 'Accepted.') : v.phase === 'result' ? summary : null }, () => { standDown(job.id); pokeTaiHub(); });
  }
  for (const row of queue.jobs()) if (row.hub && row.kind === HUB_JOB_KIND && !ids.has(row.hub.jobId)) queue.unmirror(row.id);
  try { deps.writeRow?.(now[0] ?? null); } catch { /* a row that could not be written never breaks the bridge */ }
}

let poke: (() => void) | null = null;
/** Something changed on TAI's side (a start, a stop, a refusal): bring the rows and the probe row up to date now. */
export function pokeTaiHub(): void { if (poke) poke(); else void syncTaiHub().catch(() => undefined); }

/** Keep the two views in step while LocAI is open. Returns the stop function. Passes never overlap; a change during a
 *  pass runs one more afterwards. */
export function startTaiHubBridge(deps: BridgeDeps = {}): () => void {
  let running = false, again = false, stopped = false;
  const offs: Array<() => void> = [];
  const pass = () => {
    if (stopped) return;
    if (running) { again = true; return; }
    running = true;
    void syncTaiHub(deps).catch(() => undefined).finally(() => { running = false; if (again) { again = false; pass(); } });
  };
  let offJobs: (() => void) | null = null;
  const attach = () => { offJobs?.(); offJobs = taiHubHost()?.subscribe?.(pass) ?? null; pass(); };
  offs.push(subscribeTaiHubHost(attach), subscribeShortcutPrefs(pass), subscribeHubLimits(pass));
  attach();
  poke = pass;
  return () => { stopped = true; if (poke === pass) poke = null; offJobs?.(); for (const off of offs) off(); };
}

/** For the probe row: the switch and the limits as they are now. */
export const hubSettingsNow = () => { const l = loadHubLimits(); return { hubOn: hubSwitchedOn(), perJobUsd: l.perJobUsd, perDayUsd: l.perDayUsd }; };
