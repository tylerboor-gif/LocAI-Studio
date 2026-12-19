// v6.8.8.9 session 8 (Gate T, T5): the star on a reply. Pressed it keeps that reply as an example for the student whichever
// brain said it (teacher/favorites.ts); pressed again it removes it. The shared IconButton, named, aria-pressed, and the filled
// glyph (not colour alone) when on. Only on an assistant reply with text.
import { useState, useSyncExternalStore } from 'react';
import { IconButton } from './ui';
import { favoritesRevision, isFavorite, subscribeFavorites, toggleFavorite } from '../utils/tai/teacher/favorites';
import type { TaiSessionV1 } from '../utils/tai/sessionProtocol';

export function StarReply({ session, turnId }: { session: Pick<TaiSessionV1, 'sessionId' | 'turns' | 'mode'>; turnId: string }) {
  useSyncExternalStore(subscribeFavorites, favoritesRevision, favoritesRevision);
  const [busy, setBusy] = useState(false);
  const turn = session.turns.find(t => t.id === turnId) as ({ role: string; generatedText?: string; heardText?: string } | undefined);
  if (!turn || turn.role !== 'assistant' || !String(turn.generatedText ?? turn.heardText ?? '').trim()) return null;
  const on = isFavorite(turnId);
  const press = async () => { setBusy(true); try { await toggleFavorite({ sessionId: session.sessionId, turns: session.turns, replyId: turnId, mode: session.mode }); } finally { setBusy(false); } };
  return <IconButton icon={on ? 'star-filled' : 'star'} label={on ? 'Unstar this reply' : 'Star this reply'} aria-pressed={on} disabled={busy} data-tai-favorite={on ? 'on' : 'off'} className="tai-star" onClick={() => void press()} />;
}
