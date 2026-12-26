// ── standing/todayNow.ts (v6.9 session 1, Gate B) — what todayTruth reads, from its keepers in this page ──
//
// The cards that are up, what waits (needsTy.ts), her offers less the ones he answered here, her proposals. Read by Today (TaiToday.tsx) and by what the
// Mac tells his iPhone (link/mindSide.ts), so both start from the same facts, and an offer he put away on Today is gone from the phone at once too.
import { activeNeeds, subscribeNeeds, type Need } from '../../needsTy';
import { approvalLine, getPendingApprovals, isHers, subscribeApprovals } from '../../toolApproval';
import { openProposals } from '../analyst/finding';
import { declaredCapability } from '../capabilities/declared';
import { findingsNow, subscribeFindings } from '../analyst/store';
import { subscribeSleepChanges } from '../sleep/client';
import { subscribeStanding } from './client';
import { lastBeat, subscribeBeat } from './live';
import type { Suggestion } from './board';
import type { WaitingCard } from './todayTruth';

const listeners = new Set<() => void>();
let revision = 0;
/** The offers he answered, of one beat: an offer's id is the same at the next beat, and if she makes it again there it is a new offer. */
let answered: { beat: unknown; ids: Set<string> } = { beat: null, ids: new Set() };
const answeredHere = () => { const beat = lastBeat(); if (answered.beat !== beat) answered = { beat, ids: new Set() }; return answered.ids; };
/** He took an offer up or put it away: it is gone from every list until a beat makes it again. */
export function answerSuggestion(id: string): void { const ids = answeredHere(); if (ids.has(id)) return; ids.add(id); revision += 1; for (const f of [...listeners]) f(); }
export const suggestionsNow = (): Suggestion[] => { const ids = answeredHere(); return (lastBeat()?.suggestions ?? []).filter(s => !ids.has(s.id)); };
export const cardsNow = (): WaitingCard[] => getPendingApprovals().map(a => ({ id: a.id, at: a.at, line: approvalLine(a, declaredCapability(a.name)?.title), ...(isHers(a) ? { view: 'tai-companion' } : {}) }));
export const needsNow = (): readonly Need[] => activeNeeds();
export const proposalsNow = () => openProposals(findingsNow());
export const answeredRevision = () => revision;
export function subscribeAnswered(f: () => void): () => void { listeners.add(f); return () => { listeners.delete(f); }; }
/** Anything of his day changed here (a loop closed, an offer or an idea answered, a change looked at, a beat). Not what waits for a decision: that
 *  goes to his phone by itself, as it changes. */
export function subscribeToday(f: () => void): () => void { const offs = [subscribeStanding(f), subscribeAnswered(f), subscribeFindings(f), subscribeSleepChanges(f), subscribeBeat(f)]; return () => { for (const off of offs) off(); }; }
export function subscribeDecisions(f: () => void): () => void { const offs = [subscribeNeeds(f), subscribeApprovals(f)]; return () => { for (const off of offs) off(); }; }
