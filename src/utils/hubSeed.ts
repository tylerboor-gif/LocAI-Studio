// ── hubSeed.ts (v6.1.2) — "HAND THIS TO A CREW", FROM ANYWHERE ──────────────
// Projects and the Roundtable seed Hub jobs through props, because each has one
// mount and a parent that owns the transition. The Memory pane has SIX mounts
// (one per account board) and no parent that knows about the Hub, so threading
// a callback through all of them would be the hand-enumerated list this project
// keeps paying for — miss one board and that button silently does nothing.
//
// One store, one writer, one reader: App subscribes once and performs the space
// transition; anything that wants a crew calls `requestHubJob`.

import type { RepairPacket } from './benchHandoff';
import type { WorkContextPacket } from './workHandoff';

export interface HubSeedRequest {
  /** Job name, pre-filled in the composer. */
  name: string;
  /** The goal text. The composer opens with it and the user can edit before paying. */
  goal: string;
  /** Which shared project the crew works in. */
  projectId: string;
  /** File names to put in scope, if the caller knows them. */
  files?: string[] | Array<{name:string;text:string}>;
  researchTarget?: {packetId:string;requestId:string};
  /** A job preset id to start from. */
  presetId?: string;
  /** Work Queue Self-Heal authority. Prose is only a rendering of this packet. */
  workContext?: WorkContextPacket;
  /**
   * ── v6.6.6.1 recovery §1.1 — THE REPAIR PAYLOAD, STRUCTURED ──────────────
   *
   * ⚠️ Before this field existed, `Send to Hub for Fix` built a perfectly good
   * `RepairPacket` and then threw it away, passing only a prose `goal`. The
   * resulting job was a bug REPORT, not an evidence-linked repair: nothing
   * downstream could read the failed run id, the candidate identity, the frozen
   * plan or the failing assertions, so the model had to rediscover — at cost —
   * what the bench had already established for free.
   *
   * The goal text may still summarise. This is the authority.
   */
  repairPacket?: RepairPacket;
  /** The frozen plan the failed run was graded against (§1.4). */
  buildPlan?: import('./bench/receipts').FrozenPlanReceipt;
  /** The contained workspace holding the exact failed candidate (§1.3). */
  candidateWorkspaceId?: string;
  /** Standalone job: the repair is about a candidate, not a Project. */
  standalone?: boolean;
}

let pending: HubSeedRequest | null = null;
const listeners = new Set<(r: HubSeedRequest) => void | boolean>();
const PENDING_KEY = 'locai:hub:pending-handoff:v1';

export function rememberPendingHubSeed(req: HubSeedRequest): void {
  pending = req;
  try { localStorage.setItem(PENDING_KEY, JSON.stringify(req)); } catch { /* subscriber still receives the in-memory packet */ }
}
export function clearPendingHubSeed(): void {
  pending = null;
  try { localStorage.removeItem(PENDING_KEY); } catch { /* no storage */ }
}

/** Ask for a Hub job. Nothing is created and nothing is charged: the composer
 *  opens with this filled in and waits for the user. */
export function requestHubJob(req: HubSeedRequest): boolean {
  if(req.researchTarget){
    if(!listeners.size&&takePendingHubSeed())return false;
    for(const fn of [...listeners]){try{if(fn(req)===false)return false;}catch{return false;}}
    rememberPendingHubSeed(req);return true;
  }
  rememberPendingHubSeed(req);
  for (const fn of [...listeners]) { try { fn(req); } catch { /* keep going */ } }
  return true;
}
export function subscribeHubSeed(fn: (r: HubSeedRequest) => void | boolean): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
/** Whatever was last asked for, for a listener that mounts late. */
export function takePendingHubSeed(): HubSeedRequest | null {
  if (pending) return pending;
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    return raw ? JSON.parse(raw) as HubSeedRequest : null;
  } catch { return null; }
}
