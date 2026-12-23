// ── useBackgroundWork.ts (v6.8.8.11 session 2, Gate A; Ty 12-22, locked) — her background work, read once by the host ──
// The marks (jobs/background.ts: the sleep pass and a check-up) and the note's job on her own queue become what the stage shows
// (TaiDelivery's nodes, with their actions) and the one look she wears (TaiCompanion's `background`). It asks nothing.
import { useMemo, useSyncExternalStore } from 'react';
import { backgroundNow, backgroundRevision, noteJob, subscribeBackground, type BackgroundKind } from '../utils/tai/jobs/background';
import { taiJobs } from '../utils/tai/jobs/client';
import { requestLabView } from '../utils/tai/insights/labNav';
import { requestTestLabView } from '../utils/tai/hostBridge';
import { sleepPause } from '../utils/tai/sleep/client';
import { BACKGROUND_LABEL } from './tai/backgroundLook';
import type { WorkNode } from './TaiDelivery';

const openCheckup = (tab: 'health' | 'scoreboard') => ({ id: 'open-checkup', label: 'Open in Check-up', run: () => { requestLabView({ lens: 'tai', tab }); } });
/** What he can do about each kind. Pausing sleep lasts until he turns it on again, and says so. */
function actionsFor(kind: BackgroundKind, cancel?: () => void): WorkNode['actions'] {
  if (kind === 'dreaming') return [openCheckup('health'), { id: 'pause-sleep', label: 'Pause sleep', run: async () => { await sleepPause(true); return 'Paused. She will not sleep again until you turn it back on in Check-up › System & Spend.'; } }];
  if (kind === 'checkup-running') return [openCheckup('scoreboard'), ...(cancel ? [{ id: 'cancel', label: 'Stop', run: cancel }] : [])];
  return [{ id: 'open-memory', label: 'Open Memory', run: () => { requestTestLabView('tai-memory'); } }, ...(cancel ? [{ id: 'cancel', label: 'Cancel', run: cancel }] : [])];
}
export function useBackgroundWork(): { nodes: readonly WorkNode[]; look: BackgroundKind | null } {
  const marks = useSyncExternalStore(subscribeBackground, backgroundRevision, backgroundRevision);
  const board = useSyncExternalStore(taiJobs.subscribe, () => taiJobs.version, () => taiJobs.version);
  return useMemo(() => {
    const now = backgroundNow(noteJob(taiJobs.jobs(), id => { taiJobs.cancel(id, 'never-mind'); }));
    return { look: now[0]?.kind ?? null, nodes: now.map(w => ({ kind: w.kind, label: BACKGROUND_LABEL[w.kind], line: w.line, since: w.since, ...(w.sinceSeen ? { sinceSeen: true } : {}), ...(w.level !== undefined ? { level: w.level } : {}), actions: actionsFor(w.kind, w.cancel) })) };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the two revisions are the stores' own
  }, [marks, board]);
}
