/**
 * v6.8.8 Gate A item 9 — "How TIA is set up", in her settings rail: one plain line each for her conversation style, her
 * working mode, Apple's profile for the last turn, and her tools. It shows; it sets nothing. Where a thing is set
 * somewhere else (her tools, in What TIA can do) it offers the rail's jump there, as the rail's history link does.
 * Live: it reads the session the rail is drawn from (each turn's record) and listens to the style and working-mode stores,
 * the way the rail's working mode and Conversation style do.
 */
import { useSyncExternalStore } from 'react';
import { CapabilityCard } from './CapabilityCard';
import { Button } from './ui';
import { TAI_PROFILES } from '../utils/tai/communicationProfile';
import { loadTaiProfile, subscribeTaiBehavior, taiBehaviorVersion } from '../utils/tai/behaviorPrefs';
import { WORKING_MODES, lastWorkingStateRan, loadWorkingMode, subscribeWorkingMode, workingModeRevision, type WorkingProfile } from '../utils/tai/workingMode';
import type { TaiSessionV1, TaiAssistantTurnV1 } from '../utils/tai/sessionProtocol';
import { deepLabelOf } from '../utils/tai/brains/deepBrainNames';

/** What each working state puts first, in Ty's words (the states are chosen in workingMode.ts). */
export const WORKING_FOCUS: Readonly<Record<WorkingProfile, string>> = {
  conversation: 'answering what you just asked',
  research: 'the sources you gave her or allowed',
  planning: 'planning the steps with you',
  inspection: 'what you showed her',
  execution: 'a task she is carrying out for you',
  verification: 'checking a task that just finished',
};
const nameOf = (state: string) => WORKING_MODES.find(m => m.value === state)?.label ?? null;
const ANSWERED: Record<string, string> = { cloud: 'a cloud model' };

/** The line for Apple's profile, from the last reply's turn record (route.appleProfile). */
export function appleProfileLine(last: TaiAssistantTurnV1 | undefined): string {
  // v6.8.8.4 A5: the deep seat by the brain its record names ("Qwen" only when Qwen sat in it).
  const p = last?.route?.appleProfile, picks = 'LocAI picks light or tool for each of Apple’s turns; the deep brain has none.';
  if (p) return `${p.name === 'tool' ? 'Tool' : 'Light'} for the last turn. LocAI picks it; the deep brain has none.`;
  if (!last) return `No reply yet. ${picks}`;
  const deep = last.route?.answeredBy === 'qwen' || last.route?.answeredBy === 'apple-then-qwen';
  const who = last.route ? (deep ? deepLabelOf(last.route) ?? 'the deep brain' : ANSWERED[last.route.answeredBy]) : undefined;
  if (who) return `None for the last turn: ${who} answered it. ${picks}`;
  return `Not recorded for the last turn. ${picks}`;
}

/** The working-mode line: the pin, or Auto's pick for the last reply, and that state's one focus. */
export function workingModeLine(mode: ReturnType<typeof loadWorkingMode>, ranOnLastReply: string | null | undefined, local: boolean): string {
  if (mode !== 'auto') return `Pinned to ${nameOf(mode)}: ${WORKING_FOCUS[mode]}.`;
  if (!local) return 'Auto. Used when TIA runs on this Mac; this session takes none.';
  const ran = ranOnLastReply && ranOnLastReply in WORKING_FOCUS ? ranOnLastReply as WorkingProfile : null;
  return ran ? `Auto chose ${nameOf(ran)} for the last reply: ${WORKING_FOCUS[ran]}.` : 'Auto. It picks for each reply; no reply yet.';
}

export function TaiSetupCard({ session, local, onOpenCapabilities }: { session: TaiSessionV1; local: boolean; onOpenCapabilities?: () => void }) {
  useSyncExternalStore(subscribeTaiBehavior, taiBehaviorVersion, taiBehaviorVersion);
  useSyncExternalStore(subscribeWorkingMode, workingModeRevision, workingModeRevision);
  const style = TAI_PROFILES.find(p => p.id === loadTaiProfile());
  const last = [...session.turns].reverse().find((t): t is TaiAssistantTurnV1 => t.role === 'assistant');
  const mode = loadWorkingMode();
  const rows: Array<{ id: string; label: string; line: string; jump?: { label: string; onClick: () => void } }> = [
    { id: 'style', label: 'Conversation style', line: `${style?.label ?? 'Not set'}. Your choice, set below; it changes how she talks, nothing else.` },
    { id: 'working', label: 'Working mode', line: workingModeLine(mode, last?.route?.workingState ?? lastWorkingStateRan(), local) },
    { id: 'apple-profile', label: 'Apple’s profile', line: appleProfileLine(last) },
    { id: 'tools', label: 'Tools', line: 'Set only in Abilities. LocAI approves every action.',
      ...(onOpenCapabilities ? { jump: { label: 'Open Abilities', onClick: onOpenCapabilities } } : {}) },
  ];
  return <CapabilityCard label="How TIA is set up" data-tai-setup>
    <dl className="taui-model-truth tai-setup-lines">
      {rows.map(r => <div key={r.id} className="taui-model-fact" data-tai-setup-row={r.id}>
        <dt>{r.label}</dt>
        <dd data-tai-setup-line>{r.line}{r.jump && <> <Button variant="quiet" size="sm" data-tai-setup-jump={r.id} onClick={r.jump.onClick}>{r.jump.label}</Button></>}</dd>
      </div>)}
    </dl>
  </CapabilityCard>;
}
