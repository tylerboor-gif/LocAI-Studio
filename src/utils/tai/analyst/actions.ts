// ── analyst/actions.ts (v6.8.8 Gate A, item 2) — what Ty's buttons on a proposal do ──
//
// None of these starts a job, sends anything or writes to GitHub:
//   · Dismiss: the proposal goes, and is never proposed again.
//   · Open in Work Queue: Hub › Work Queue with that issue selected; Ty resolves or closes it there (existing actions).
//   · File as a ticket: the New ticket sheet, prefilled; Ty presses Create. A draft Ty has started is never touched.
//   · Make a draft job: a Hub draft through the same store every "hand this to a crew" uses (hubSeed.requestHubJob); it
//     opens in the composer and waits for Ty. It is not started.
// Each is recorded in TIA Activity with ids and codes only (no titles, no issue text).
import { activityAppend, type ActivityEntryInput } from '../activity/client';
import { dismissFinding, markFindingActed } from './store';
import type { Finding, FindingAction } from './finding';

export const DRAFT_KEPT_LINE = 'You have a ticket draft in progress; I’ll keep this until it’s filed or discarded.';
export interface ActionHost {
  requestWorkQueueFocus(issue: number): void;
  ticketDraftDirty(): Promise<boolean>;
  prefillTicket(t: NonNullable<Finding['ticket']>): void;
  openTicketSheet(): void;
  openDraftJob(j: { name: string; goal: string }): boolean;
  record(entry: ActivityEntryInput): Promise<unknown>;
}
export type ActionOutcome = { ok: true; text: string } | { ok: false; kept?: boolean; text: string };

/** The Activity entry for one action on a proposal: ids and codes only. Pure. */
export function proposalActivity(f: Finding, action: FindingAction, outcome: 'ran' | 'declined', at = Date.now()): ActivityEntryInput {
  const refs = f.evidence.map(e => `${e.kind}:${e.kind === 'commit' ? e.ref.slice(0, 12) : e.ref}`).slice(0, 10);
  return {
    id: `act-analyst-${at.toString(36)}-${Math.random().toString(36).slice(2, 6)}`, createdAt: at, capabilityId: 'analyst.proposal', title: `TIA’s proposal · ${action}`,
    method: 'host-rule', effect: action === 'dismiss' || action === 'open-in-work-queue' ? 'read' : 'create', status: outcome, reason: `${f.kind} · ${f.code}`,
    why: { turnId: null, sessionId: null, paraphrase: `Ty pressed ${action} on proposal ${f.id.slice(0, 80)}`, requestedBy: 'owner-intent', origin: 'local' },
    where: { app: null, shortcut: null, module: 'analyst' }, approval: null, inputs: f.id.slice(0, 120), verification: { spec: null, channel: null }, duplicateKey: null, undo: null,
    evidence: { findingId: f.id.slice(0, 120), kind: f.kind, code: f.code, action, refs }, money: null, globalLedgerRefs: [],
  };
}

export async function actOnProposal(f: Finding, action: FindingAction, host: ActionHost): Promise<ActionOutcome> {
  const rec = (outcome: 'ran' | 'declined') => host.record(proposalActivity(f, action, outcome)).catch(() => undefined);
  if (!f.actions.includes(action)) return { ok: false, text: 'That doesn’t fit this proposal.' };
  if (action === 'dismiss') { await dismissFinding(f.id); await rec('ran'); return { ok: true, text: 'Dismissed. I won’t propose it again.' }; }
  if (action === 'open-in-work-queue') {
    if (!f.focusIssue) return { ok: false, text: 'This proposal has no issue to open.' };
    host.requestWorkQueueFocus(f.focusIssue); await markFindingActed(f.id); await rec('ran');
    return { ok: true, text: `Issue #${f.focusIssue} will be selected when Hub › Work Queue opens. Resolve or close it there; nothing changes on GitHub until you do.` };
  }
  if (action === 'file-as-ticket') {
    if (!f.ticket) return { ok: false, text: 'This proposal has no ticket to file.' };
    if (await host.ticketDraftDirty()) { await rec('declined'); return { ok: false, kept: true, text: DRAFT_KEPT_LINE }; }
    host.prefillTicket(f.ticket); host.openTicketSheet(); await markFindingActed(f.id); await rec('ran');
    return { ok: true, text: 'The New ticket sheet is open with this filled in. Nothing is filed until you press Create.' };
  }
  if (!f.job) return { ok: false, text: 'This proposal has no job to draft.' };
  if (!host.openDraftJob(f.job)) { await rec('declined'); return { ok: false, text: 'The Hub didn’t take the draft. Nothing was started.' }; }
  await markFindingActed(f.id); await rec('ran');
  return { ok: true, text: 'A Hub draft is open with this filled in. It hasn’t started; run it yourself if you want it.' };
}

/** The real host (Today): Work Queue focus, the one ticket draft, the topbar sheet, the Hub seed store, TIA Activity. */
export async function liveActionHost(): Promise<ActionHost> {
  const [tickets, draft, seed] = await Promise.all([import('../../tickets'), import('../../ticketDraft'), import('../../hubSeed')]);
  return {
    requestWorkQueueFocus: n => tickets.requestWorkQueueFocus(n),
    ticketDraftDirty: async () => { await draft.ensureTicketDraftLoaded(); return draft.ticketDraftIsDirty(); },
    prefillTicket: t => draft.patchTicketDraft({ type: t.type, title: t.title.slice(0, 200), description: t.description, githubDraftId: undefined, githubOperationId: undefined }),
    openTicketSheet: () => draft.requestTicketSheet(),
    openDraftJob: j => seed.requestHubJob({ name: j.name, goal: j.goal, projectId: '', standalone: true }),
    record: e => activityAppend(e, AbortSignal.timeout(3000)),
  };
}
