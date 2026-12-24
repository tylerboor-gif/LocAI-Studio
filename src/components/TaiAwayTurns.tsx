// ── TaiAwayTurns.tsx (v6.8.8.13 session 4, Gate C2) — what he and TIA said while LocAI was closed ──
// TIA Home goes on without a window. When LocAI opens again, TIA Link brings what happened there (link/desktopLink.ts), and it stands at the
// end of the conversation until he has seen it. The conversation itself is saved like any other (Activity › Conversations).
import { useSyncExternalStore } from 'react';
import { desktopLink, dismissAway, subscribeDesktopLink } from '../utils/tai/link/desktopLink';
import { clockTime } from '../utils/tai/memory/handoverNote';
import { PERSONA_RECORD } from '../utils/tai/personaRecord';
import { Button } from './ui';

export const AWAY_SHOWN = 6;
export function TaiAwayTurns() {
  const { away, awayNotices } = useSyncExternalStore(subscribeDesktopLink, desktopLink, desktopLink);
  if (!away.length && !awayNotices.length) return null;
  const turns = away.slice(-AWAY_SHOWN), more = away.length - turns.length, first = Math.min(...away.map(t => t.at), ...awayNotices.map(n => n.at));
  const her = PERSONA_RECORD.writtenName;
  return <>
    <li data-tai-away={away.length}><small role="status">While LocAI was closed, from {clockTime(first)}{more > 0 ? ` · ${more} earlier in Activity › Conversations` : ''}</small></li>
    {turns.map(t => <li key={`away-${t.id}`} data-who={t.role === 'user' ? 'You' : 'TAI'} data-tai-away-turn={t.role}><strong>{t.role === 'user' ? (t.from ? `You, ${t.from}` : 'You') : her}</strong> <span>{t.text || (t.done ? '(no words)' : '…')}</span>{t.cancelled ? <small> stopped</small> : null}</li>)}
    {awayNotices.map(n => <li key={`away-n-${n.id}`} data-who="TAI" data-tai-away-notice><strong>{her}</strong> <span>{n.text}</span></li>)}
    <li><Button variant="quiet" size="sm" onClick={dismissAway} data-tai-away-seen>Got it</Button></li>
  </>;
}
