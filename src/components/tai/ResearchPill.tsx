// ── tai/ResearchPill.tsx (v6.8.8.12 session 2B, 0.3; Ty 12-23) — Mini TIA says she is looking a new model up ──
// Her fact gathering goes on beside the conversation, and Mini TIA showed only "processing". While a look-up runs a pill under her
// names the model and how far it is, and a ring pulses round her (101-v68812-s2b.css, on the dock that holds this pill). It listens
// for itself, so a step of the look-up draws this pill and nothing else of hers.
import { useSyncExternalStore } from 'react';
import { packetRunningNow, subscribePacketRuns } from '../../utils/tai/analyst/runs';

/** "Claude Opus 5.6" and "claude-opus-5-6" are both "Opus 5.6"; any other name stays as its provider writes it. Pure. */
export function shortModelName(name: string): string {
  const m = /^claude[- ](.+)$/i.exec(name.trim());
  if (!m) return name.trim();
  return m[1].replace(/-(\d+)-(\d{1,2})(?=$|-)/, ' $1.$2').replace(/-/g, ' ').replace(/^\w/, c => c.toUpperCase());
}
export function ResearchPill() {
  const run = useSyncExternalStore(subscribePacketRuns, packetRunningNow, packetRunningNow);
  if (!run) return null;
  const name = shortModelName(run.name ?? run.key.split(':').slice(1).join(':')), note = 'You can keep talking to her; she does this on the side.';
  return (
    <div className="tai-research" data-tai-research={run.key} title={`TIA is looking up the facts on ${name}${run.reader ? ` with ${run.reader}` : ''}: ${run.step.toLowerCase()}. ${note} They land on its card in Hub › Squad › New models.`}>
      <span className="tai-research-dot" aria-hidden />
      <span role="status">Looking up {name}…</span>
      {run.total > 0 && <span className="tai-research-count" aria-hidden>{run.done} of {run.total}</span>}
      <span className="tai-research-note">{note}</span>
    </div>
  );
}
