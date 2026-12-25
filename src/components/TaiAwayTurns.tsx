// ── TaiAwayTurns.tsx (v6.8.8.13 session 4, Gate C2; Gate Z.0.1) — what he and TIA said while LocAI was closed ──
// TIA Home goes on without a window. When LocAI opens again, TIA Link brings what happened there (link/desktopLink.ts). It lights a neuron
// of its own on her network (TaiDelivery `away`; Ty, 12-25: it stood under the transcript and crowded the stage), and this is what that
// neuron opens. Close puts the card away and leaves the neuron; Got it says he has seen it (dismissAway), and the neuron goes out. The
// conversation itself is saved like any other (Activity › Conversations).
import { clockTime } from '../utils/tai/memory/handoverNote';
import { PERSONA_RECORD } from '../utils/tai/personaRecord';
import type { LinkNotice, LinkTurn } from '../utils/tai/link/protocol';
import { Button, ButtonRow } from './ui';

export const AWAY_SHOWN = 6;
/** What the neuron says: "3 while LocAI was closed"; null when there is nothing. Pure. */
export const awayLabel = (turns: number, notices: number): string | null => (turns + notices > 0 ? `${turns + notices} while LocAI was closed` : null);
export function TaiAwayTurns({ away, notices, onClose, onSeen }: { away: readonly LinkTurn[]; notices: readonly LinkNotice[]; onClose: () => void; onSeen: () => void }) {
  if (!away.length && !notices.length) return null;
  const turns = away.slice(-AWAY_SHOWN), more = away.length - turns.length, first = Math.min(...away.map(t => t.at), ...notices.map(n => n.at));
  const her = PERSONA_RECORD.writtenName;
  return <article className="tai-thought-open" data-tai-away={away.length}>
    <p className="tai-drawer-pitch">While LocAI was closed</p>
    <p className="ui-note" data-tai-away-since>From {clockTime(first)}{more > 0 ? ` · ${more} earlier in Activity › Conversations` : ''}</p>
    <ol className="tai-thought-scroll tai-away-list" tabIndex={0} aria-label="What was said while LocAI was closed">
      {turns.map(t => <li key={t.id} data-who={t.role === 'user' ? 'You' : 'TAI'} data-tai-away-turn={t.role}><strong>{t.role === 'user' ? (t.from ? `You, ${t.from}` : 'You') : her}</strong> <span>{t.text || (t.done ? '(no words)' : '…')}</span>{t.cancelled ? <small> stopped</small> : null}</li>)}
      {notices.map(n => <li key={`n-${n.id}`} data-who="TAI" data-tai-away-notice><strong>{her}</strong> <span>{n.text}</span></li>)}
    </ol>
    <ButtonRow>
      <Button size="sm" variant="secondary" onClick={onSeen} data-tai-away-seen title="You have seen it. The light goes out.">Got it</Button>
      <Button size="sm" variant="quiet" onClick={onClose} data-tai-away-close title="The light stays, so you can open this again.">Close</Button>
    </ButtonRow>
  </article>;
}
