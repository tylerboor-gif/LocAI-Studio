// ── RoundtableBrief.tsx (v6.8.7.5 Gate 9, item 2) — THE BRIEF A ROUNDTABLE HANDS THE HUB ──
//
// Shown at the top of the Roundtable's "Send to Hub" sheet: the ask, the acceptance lines and the open questions for the
// Lead, read from the room's agreed outcome by utils/roundtable.ts (briefFromRoundtable). Every line can be edited.
// "Start in the Hub" starts the job through hubCommands.start, the same as the Hub's one box: the Lead plans, nothing runs
// until Go, and the picked files travel as job files held on this Mac until Go.

import { TextArea } from './ui';
import type { RoomBrief } from '../utils/roundtable';

export interface BriefDraft { ask: string; acceptance: string; open: string; source: RoomBrief['source']; verdict?: string }

export const briefDraftOf = (b: RoomBrief): BriefDraft => ({ ask: b.ask, acceptance: b.acceptance.join('\n'), open: b.open.join('\n'), source: b.source, verdict: b.verdict });
export const linesOf = (text: string): string[] => text.split('\n').map(l => l.replace(/^\s*[-*•]\s*/, '').trim()).filter(Boolean);

const SOURCE: Record<RoomBrief['source'], string> = {
  'stated-brief': 'The chair wrote this brief with its verdict.',
  'your-outcome': 'Read from the outcome you typed.',
  chair: 'Read from the chair’s verdict turn.',
  'last-reply': 'Read from the last reply in this session.',
  none: 'Nothing has been said in this session yet. Type the ask yourself.',
};

export function RoundtableBriefFields({ draft, onChange }: { draft: BriefDraft; onChange: (next: BriefDraft) => void }) {
  return (
    <section className="rt-brief" data-rt-brief={draft.source} aria-label="Brief for the Hub">
      <p className="hub-fine"><strong>Brief for the Hub</strong>{draft.verdict ? ` · room verdict ${draft.verdict}` : ''} · {SOURCE[draft.source]} Edit any line.</p>
      <label className="hub-field"><span>What do you want?</span>
        <TextArea width="full" rows={3} data-rt-brief-ask value={draft.ask} onChange={e => onChange({ ...draft, ask: e.target.value })} /></label>
      <label className="hub-field"><span>How will you know it is right? (one per line)</span>
        <TextArea width="full" rows={3} data-rt-brief-acceptance value={draft.acceptance} onChange={e => onChange({ ...draft, acceptance: e.target.value })} /></label>
      <label className="hub-field"><span>Open questions for the Lead (the room’s dissent; one per line)</span>
        <TextArea width="full" rows={2} data-rt-brief-open value={draft.open} onChange={e => onChange({ ...draft, open: e.target.value })} /></label>
    </section>
  );
}
