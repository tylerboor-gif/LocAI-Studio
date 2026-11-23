// ── controls/turn.ts (v6.8.7.5 Gate 8) — a conversation turn and the Hub ──
//
// Size decides (item 5). Whether a request is answered here or becomes a Hub job is read from the turn's own routing
// decision: its `work_size` field (router/intents.ts), judged by the amount of work the message asks for. Whether the
// message is about one of TIA's Hub jobs is that decision's `hub_request`. There is no phrase list here or anywhere:
// this file only acts on what the decision said, and its rules only guard (the switch, the limits, who is asking).
//
// The brain (brains/hybridBrain.ts) asks three things of this sense:
//   fact()     what the decision is told about the Hub (null without the Hub's engine: the decision is then unchanged);
//   mine()     this turn was made here at the Mac, so it could be a Hub turn. For such a turn the brain takes the routing
//              decision before anyone answers, whether the switch is on or off: off, a request the decision reads as a
//              job is refused in plain words, never answered as chat. Turns LocAI's own rules already recognize as
//              something else (small talk, a sum, a conversion, a definition, a calendar read, a look, a file search)
//              take no decision and wait for nothing, and neither does a paired device's turn or a trigger's;
//   run()      act on the decision: start a job, report, carry an answer, stop, or say whose it is to do. Null: this is
//              not a Hub turn; answer as usual.
import type { TaiResponderContext } from '../responder';
import type { HubDecision, HubFact, HubSense } from './seam';
import { nonLocalInFlight, resolveOrigin } from '../origin/turnOrigin';
import type { HubJob } from '../../hub';
import { noteHub, noteRefusedOff, pokeTaiHub } from './bridge';
import { loadHubLimits } from './limits';
import { HUB_OFF, carryAnswer, hubFactLine, hubGuard, ownerOnlyFor, reportOn, startFromWords, stopHubJob, taiHubHost, taiHubView } from './taiHub';

export const AMBIENT_HUB_LINE = 'I only take Hub requests when you’re talking to me directly. Type it, or say it in a conversation with me.';

/** A turn Ty made here at the Mac: not a paired device's, not a trigger's. */
function local(context: Pick<TaiResponderContext, 'currentTurnId' | 'signal'>): boolean {
  const r = resolveOrigin({ turnId: context.currentTurnId, signal: context.signal });
  return r.origin.kind === 'local' && (r.bound || nonLocalInFlight() === 0);
}
const ambient = (context: { origin?: string }) => context.origin === 'ambient-wake' || context.origin === 'ambient-follow-up';

/** The job the decision means: its number in the fact line; else the only one listed; for an answer, the only one asking. */
function pick(decision: HubDecision, fact: HubFact): { job: HubJob | null; ask?: string } {
  const jobs = taiHubHost()?.jobs() ?? [], listed = fact.listed.map(id => jobs.find(j => j.id === id)).filter((j): j is HubJob => !!j);
  const byNumber = decision.hubJob ? listed[decision.hubJob - 1] : undefined;
  if (byNumber) return { job: byNumber };
  const asking = listed.filter(j => taiHubView(j).phase === 'asking');
  if (decision.hubRequest === 'answer' && asking.length === 1) return { job: asking[0] };
  if (listed.length === 1) return { job: listed[0] };
  return { job: null, ask: listed.length ? `Which Hub job do you mean? ${listed.map((j, i) => `${i + 1}: “${j.name}”`).join(', ')}.` : 'I haven’t started any Hub job to do that with.' };
}

export const taiHubSense: HubSense = {
  fact: () => { try { return hubFactLine(); } catch { return null; } },
  mine: context => { try { return !!taiHubHost() && local(context); } catch { return false; } },
  async run(decision, text, context, fact) {
    const request = decision.hubRequest && decision.hubRequest !== 'none' ? decision.hubRequest : decision.workSize === 'job' ? 'start' as const : null;
    if (!request) return null;
    if (!local(context)) return null;                      // a paired device or a trigger: answered as usual; nothing starts
    const off = hubGuard();
    if (off) { if (off === HUB_OFF) noteRefusedOff(); pokeTaiHub(); return off; }
    if (ambient(context)) return AMBIENT_HUB_LINE;         // heard, not addressed: TIA spends nothing on the wake word alone
    const turn = { turnId: context.currentTurnId, sessionId: context.sessionId ?? null };
    if (request === 'start') {
      const limits = loadHubLimits();
      const started = await startFromWords(text, turn);
      if (started.jobId) noteHub(started.jobId, s => { s.startedSwitchOn = true; s.startedLimitsSet = limits.perJobUsd != null && limits.perDayUsd != null; });
      pokeTaiHub();
      return started.text;
    }
    const { job, ask } = pick(decision, fact);
    if (request === 'decide') return ownerOnlyFor(job);
    if (!job) return ask ?? null;
    if (request === 'report') return reportOn(job);
    if (request === 'stop') { const r = stopHubJob(job); pokeTaiHub(); return r.text; }
    const carried = carryAnswer(job, text);
    if (carried.ok) noteHub(job.id, s => { s.carried++; if (context.origin === 'active-speech') s.spoken++; if (carried.questionId) s.carriedIds.push(carried.questionId); });
    return carried.text;
  },
};
