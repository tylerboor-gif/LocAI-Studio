// ── hubNewJob.ts (v6.8.8.12 session 1, Gate B) — what the new-job page says at the top, from the draft itself ──
//
// Pure: the four figures (goal, crew, sources, planning estimate) and the one thing that still needs Ty before the job can be
// created. The page (components/HubNewJob.tsx) draws them; nothing here reads a store or spends.
import { attachedLine } from './hubBrief';
import type { HubBrief } from './hubBrief';
import { formatTimecode } from './audioClip';
import type { Tone } from '../components/ui';

export interface Figure { value: string; hint: string; tone?: Tone }
const n = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
const short = (s: string, max = 90) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t; };

export function goalFigure(goal: string): Figure {
  const words = goal.trim().split(/\s+/).filter(Boolean).length;
  return words ? { value: n(words, 'word'), hint: short(goal) } : { value: 'Not written', hint: 'Say what done looks like', tone: 'warn' };
}

export interface SeatLook { provider: string; kind: 'lead' | 'worker'; canWrite: boolean }
const names = (seats: readonly SeatLook[], labelOf: (p: string) => string) => [...new Set(seats.map(s => labelOf(s.provider)))];
const list = (xs: readonly string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
/** "Claude leads, GPT builds, Gemini checks": who leads, who may write, who only reads. */
export function crewFigure(seats: readonly SeatLook[], labelOf: (p: string) => string): Figure {
  if (!seats.length) return { value: 'No seats', hint: 'Add someone to do the work', tone: 'warn' };
  const part = (who: string[], one: string, many: string) => (who.length ? [`${list(who)} ${who.length === 1 ? one : many}`] : []);
  return {
    value: n(seats.length, 'seat'),
    hint: [...part(names(seats.filter(s => s.kind === 'lead'), labelOf), 'leads', 'lead'), ...part(names(seats.filter(s => s.kind !== 'lead' && s.canWrite), labelOf), 'builds', 'build'), ...part(names(seats.filter(s => s.kind !== 'lead' && !s.canWrite), labelOf), 'checks', 'check')].join(', '),
  };
}

export interface SourcesLook { projectFiles: readonly string[]; roundtable: readonly string[]; attached: readonly string[]; repository?: string; clip?: { name: string; seconds: number; whole: boolean }; earlierJob?: string }
/** What the crew works from, counted: files, one audio clip with its length, a repository copy, an earlier job. */
export function sourcesFigure(s: SourcesLook): Figure {
  const files = [...s.projectFiles, ...s.roundtable, ...s.attached];
  const parts = [...(files.length ? [n(files.length, 'file')] : []), ...(s.clip ? [`1 ${s.clip.whole ? 'track' : 'clip'} · ${formatTimecode(s.clip.seconds)}`] : []), ...(s.repository ? ['1 repository'] : []), ...(s.earlierJob ? ['1 earlier job'] : [])];
  if (!parts.length) return { value: 'None', hint: 'The crew works from the goal alone' };
  return { value: parts.length > 2 ? n(files.length + parts.length - (files.length ? 1 : 0), 'source') : parts.join(' + '), hint: short([...(s.clip ? [s.clip.name] : []), ...(s.repository ? [s.repository] : []), ...(s.earlierJob ? [`carries on from ${s.earlierJob}`] : []), ...files].join(', ')) };
}

export function estimateFigure(e: { known: boolean; low: number; high: number; targetUsd: number; mode: 'advisory' | 'hard' }, usd: (v: number) => string): Figure {
  const target = e.targetUsd > 0 ? `Target $${e.targetUsd.toFixed(2)} · ${e.mode === 'hard' ? 'Hard stop' : 'Advisory'}` : 'No target set';
  return { value: !e.known ? 'Unknown' : e.high <= 0 ? '—' : usd(e.low) === usd(e.high) ? usd(e.high) : `${usd(e.low)}–${usd(e.high)}`, hint: e.known ? target : `The Lead’s price is not known · ${target}` };
}

/** The one thing that still needs Ty before Create, in a few words; null when nothing does. */
export function draftNeeds(d: { goal: string; seats: number; requirements: readonly string[] }): string | null {
  if (!d.goal.trim()) return 'write the goal';
  if (!d.seats) return 'add a seat';
  return d.requirements[0] ? d.requirements[0].replace(/\.$/, '').replace(/^[A-Z](?=[a-z]*(?:\s|$))/, c => c.toLowerCase()) : null;
}

/* The goal carries one sentence naming the files attached to the job (hubBrief.ts attachedLine, as the box's goal does), so the
   Lead knows of them when it plans. The page shows and edits the goal without it. */
const ATTACHED = /\n*The owner attached (?:one file|\d+ files) to this job[^\n]*\.\s*$/;
export const goalWithoutAttached = (goal: string): string => goal.replace(ATTACHED, '');
export const goalWithAttached = (goal: string, attached: HubBrief['attached'] | undefined): string => {
  const own = goalWithoutAttached(goal);
  return attached ? `${own}\n\n${attachedLine(attached)}` : own;
};
