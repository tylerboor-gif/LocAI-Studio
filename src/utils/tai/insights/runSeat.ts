// ── insights/runSeat.ts (v6.8.8.9 session 9, Gate K1) — the brain a conversation replay runs in, for that run only ──
// The replay types its sentences through her real conversation, so it runs whoever sits in the deep seat. A replay he starts
// for a brain (or for All, one after another) seats that brain for the run and puts his own choice back the moment it ends,
// however it ends, as the close-9 probe seats a model and puts his Deep brain setting back. His other switches are not
// touched: the run is her as she is set up now.
import { loadDeepBrainChoice, saveDeepBrain, type DeepBrainChoice } from '../brains/deepSeat';
import { paidChoice, setPaidChoice, type PaidChoice } from '../brains/paidChoice';
import { PCC_ID } from '../brains/brainList';
import { loadCloudPrefs, saveCloudPrefs } from '../cloudPrefs';

export interface SeatDeps { deep?: () => DeepBrainChoice; saveDeep?: (v: DeepBrainChoice) => void; paid?: () => PaidChoice | null; setPaid?: (c: PaidChoice | null) => void }
/** Seats the brain for one run (`pcc`, `local:<key>` or the chosen paid model, `paid:<id>`) and returns what puts his choice
 *  back. A paid brain runs only while it is his choice (it is offered only then), so nothing changes for it. */
export function seatForRun(brainId: string, d: SeatDeps = {}): () => void {
  const deep = d.deep ?? loadDeepBrainChoice, saveDeep = d.saveDeep ?? saveDeepBrain, paid = d.paid ?? paidChoice, setPaid = d.setPaid ?? setPaidChoice;
  const was = { deep: deep(), paid: paid() };
  if (brainId.startsWith('paid:')) return () => undefined;
  const want: DeepBrainChoice | null = brainId === PCC_ID ? 'pcc' : brainId.startsWith('local:') ? brainId.slice(6) : null;
  if (!want) return () => undefined;
  if (was.paid) setPaid(null);
  const moved = was.deep !== want, { appleCloud, appleCloudOffBySwitch, unreadable } = loadCloudPrefs();
  if (moved) saveDeep(want);
  /* v6.9 s4 (Gate 0): seating a brain sets the Apple cloud lane with it, so putting his choice back puts the lane back as well,
     and whether his switch is what turned it off. Before, a replay left Apple cloud on that he had turned off. */
  return () => { if (moved) { saveDeep(was.deep); if (!unreadable) saveCloudPrefs({ appleCloud, appleCloudOffBySwitch }); } if (was.paid) setPaid(was.paid); };
}
