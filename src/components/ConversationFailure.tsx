// v6.7.9.2 §12 (CP-05/06/10) — one shared conversational failure / participation grammar for Interact,
// Projects and Roundtable. Collapsed summary answers: what happened, whether a provider call was sent,
// whether the seat completed/skipped/failed, why, and what the owner can do. Diagnostics are secondary.
// It adapts the existing typed failure classes (classifyHubFailure); it is not a parallel taxonomy.
import { classifyHubFailure } from '../utils/hubFailure';
import { safeProviderMessage } from '../utils/providerExecutionError';

export interface StructuredConversationFailure {
  stage: 'preflight' | 'dispatch' | 'provider' | 'tool' | 'render' | 'delivery';
  class: string; title: string; safeMessage: string; sentToProvider: boolean;
  retryable?: boolean; provider?: string; model?: string; action?: string;
}

/** Adapt a raw error/reason into the shared structured failure (safe, bounded, typed). */
export function structuredConversationFailure(raw: unknown, ctx: { sentToProvider?: boolean; provider?: string; model?: string } = {}): StructuredConversationFailure {
  /* v6.8.8.13 s2 (C2): his Stop is not the provider failing. */
  if ((raw as { name?: unknown } | null)?.name === 'AbortError' && ctx.sentToProvider === false) return { stage: 'preflight', class: 'stopped', title: 'Stopped', safeMessage: 'Stopped before anything was sent. Nothing is owed.', sentToProvider: false, retryable: false, provider: ctx.provider, model: ctx.model };
  if ((raw as { name?: unknown } | null)?.name === 'AbortError') return { stage: 'dispatch', class: 'stopped', title: 'Stopped', safeMessage: 'Stopped before the reply ended. What the provider had counted is in the receipt; it may bill what it had written too.', sentToProvider: true, retryable: false, provider: ctx.provider, model: ctx.model };
  const text = safeProviderMessage(String((raw as { message?: unknown })?.message ?? raw ?? '')).slice(0, 400);
  const evidence = raw as { requestSent?: boolean; evidence?: { requestStarted?: boolean } };
  const sent = ctx.sentToProvider ?? evidence?.requestSent ?? evidence?.evidence?.requestStarted;
  const cls = classifyHubFailure(text);
  const preflight = sent === false || (sent !== true && /before (the )?provider|nothing was sent|spend preflight|spend policy|ceiling|not configured|cannot run yet|Unknown pricing|request suppressed/i.test(text));
  const resolution = (raw as {detail?: {resolution?: string}})?.detail?.resolution;
  const action = resolution ?? (cls === 'credential-required' ? 'Check this provider’s key in Accounts.' : cls === 'cost-uncertainty' ? 'Not a key problem: an earlier charge is unpriced. Allow Unknown spend for this turn, or start a new turn.' : cls === 'usage-limit' ? 'Wait and retry, or choose another seat.' : /ceiling|spend/i.test(text) ? 'Raise the ceiling or allow Unknown spend for this run.' : cls === 'transport' || cls === 'timeout' ? 'Retry the turn.' : undefined);
  return { stage: preflight ? 'preflight' : cls === 'provider-response' || cls === 'provider-contract' ? 'provider' : 'dispatch', class: cls, title: preflight ? 'Not sent' : 'Provider call failed', safeMessage: text || 'No reason was recorded.', sentToProvider: !preflight, retryable: ['transport', 'timeout', 'usage-limit'].includes(cls), provider: ctx.provider, model: ctx.model, action };
}

export function ConversationFailureView({ failure, who }: { failure: StructuredConversationFailure; who?: string }) {
  return <details className="conversation-failure" data-conversation-failure={failure.class} data-sent={String(failure.sentToProvider)}>
    <summary><span className="conversation-failure-title">{who ? `${who} · ` : ''}{failure.title}</span><span className="hub-fine"> · {failure.sentToProvider ? 'request was sent' : 'nothing was sent'}{failure.action ? ` · ${failure.action}` : ''}</span><span className="conversation-failure-reason">{failure.safeMessage.length > 160 ? failure.safeMessage.slice(0, 160) + '…' : failure.safeMessage}</span></summary>
    <div className="hub-fine" data-failure-diagnostics>{failure.safeMessage} <span>· class {failure.class} · stage {failure.stage}{failure.retryable ? ' · retryable' : ''}</span></div>
  </details>;
}

/** Roundtable finished participation: configured = completed + skipped + failed; failed seats never vanish. */
export function roundtableParticipation(recent: Array<{ participation?: { status: 'completed' | 'skipped' | 'failed' }; producedFiles?: unknown[] }>, configured: number) {
  const seats = new Map<string, typeof recent[number]>();
  recent.forEach((m, i) => { if (m.participation) seats.set((m as { speaker?: string }).speaker ?? `turn-${i}`, m); });
  const latest = [...seats.values()];
  const completed = latest.filter(m => m.participation?.status === 'completed').length, skipped = latest.filter(m => m.participation?.status === 'skipped').length, failed = latest.filter(m => m.participation?.status === 'failed').length;
  return { completed, skipped, failed, configured, delivered: recent.some(m => (m.producedFiles?.length ?? 0) > 0) };
}

export function ConversationFailureList({ entries }: { entries: Array<{ who: string; status: 'skipped' | 'failed'; reason?: string; failure?: StructuredConversationFailure }> }) {
  if (!entries.length) return null;
  return <div className="conversation-failure-list" data-participation-failures>{entries.map((e, i) => <ConversationFailureView key={i} who={`${e.who} ${e.status}`} failure={e.failure ?? structuredConversationFailure(e.reason ?? (e.status === 'skipped' ? 'No priced request was authorized — nothing was sent.' : 'The seat failed.'), { sentToProvider: e.status === 'failed' })} />)}</div>;
}
