// ── hubCarryOnto.ts (v6.8.8.5 session 4, Gate F2 design A; Ty 12-04: built in this session) ────────────────────────────
//
// A repository job's grant is bound to the commit its copy was staged from: every checkpoint is built from that commit and
// the job branch only moves forward from its last push (scripts/github/publisher.mjs). When the target branch has moved on
// and the draft conflicts (PR #122: 36 commits, 8 files), the job itself cannot be re-based. "Carry onto the new tip" starts
// a NEW job instead: the same repository and crew, a copy staged from the folder as it is now (Ty pulls first), the old
// job's diff attached as a file, and a brief that says apply this change here, keeping the newer code's shape where both
// changed the same lines. It gets its own estimate, sheet, grant, CI run and draft, and its draft names the old job. The
// publisher is unchanged. Nothing here spends: the new job plans only after its estimate is shown, like any other start.
import type { HubJob } from './hub';

/** The old job's diff is capped at 80,000 characters when it is recorded (hubCodeJob.ts); a cut diff cannot be carried whole. */
export const CARRY_DIFF_MAX = 80_000;
export const CARRY_FILE = 'previous-change.txt';

export interface CarryOffer { enabled: boolean; reason?: string }
/** Offered on a repository job with a pushed candidate whose target moved or whose draft GitHub says cannot merge. Pure. */
export function carryOffer(job: HubJob | undefined): CarryOffer {
  if (!job?.build || !job.codeJob) return { enabled: false, reason: 'Only a repository job can be carried onto a new tip.' };
  const change = job.codeJob.change;
  if (!change?.diffText?.trim()) return { enabled: false, reason: 'This job has no change to carry.' };
  if (change.diffText.length >= CARRY_DIFF_MAX) return { enabled: false, reason: `This job's change is larger than LocAI keeps whole (${CARRY_DIFF_MAX.toLocaleString('en-US')} characters of diff), so it cannot be carried as one file. Bring it over by hand.` };
  if (job.codeJob.source?.kind !== 'root') return { enabled: false, reason: 'This job was not staged from a registered folder.' };
  const pr = job.build.pr;
  /* A draft GitHub already merged or closed (PR #122 was completed by a merge on the build branch) has nothing to carry. */
  if (pr?.state === 'merged') return { enabled: false, reason: `Pull request #${pr.number} is already merged; there is nothing to carry.` };
  if (pr?.state === 'closed') return { enabled: false, reason: `Pull request #${pr.number} was closed; start a new job for this change if it is still wanted.` };
  const moved = !!pr?.targetMoved || pr?.mergeable === false || job.build.events.some(e => e.kind === 'base' && /has moved \d+ commits? since this job was staged/.test(e.text));
  if (!moved) return { enabled: false, reason: "The target has not moved since this job was staged, so its own draft is the way on." };
  return { enabled: true };
}

/** The new job's brief. Pure. */
export function carryBrief(job: HubJob): { name: string; ask: string; acceptance: string[]; file: { name: string; text: string; bytes: number } } {
  const pr = job.build?.pr, change = job.codeJob!.change!;
  const target = pr?.target ?? job.build?.base?.branch ?? 'the branch';
  const from = (pr?.targetMoved?.from ?? job.build?.base?.head ?? '').slice(0, 7);
  const ask = [
    `Bring the change of the earlier job "${job.name}"${pr ? ` (pull request #${pr.number})` : ''} onto the current tip of ${target}.`,
    `That change was written on commit ${from || 'an older commit'}; ${target} has moved on since${pr?.mergeable === false ? ', and GitHub reports the two conflict' : ''}.`,
    `The change is attached as ${CARRY_FILE} (a unified diff, ${change.files.length} file${change.files.length === 1 ? '' : 's'}). Make the same change to this copy.`,
    'Where the newer code changed the same lines, keep the newer code\'s shape and carry the change\'s intent into it; never restore what the newer code removed or moved.',
    'Change nothing the earlier change did not touch, and add no new facts: every fact, source, date and price comes from the attached change as written.',
  ].join(' ');
  const acceptance = [
    ...(job.acceptanceContract?.criteria ?? []).filter(c => c.required !== false).map(c => c.statement),
    `The same change, on the current tip of ${target}, passes the CI Mac's checks.`,
  ];
  return { name: `Carry onto ${target}: ${job.name}`.slice(0, 120), ask, acceptance, file: { name: CARRY_FILE, text: change.diffText!, bytes: new TextEncoder().encode(change.diffText!).length } };
}

/** A carrier still on its way: it exists, is not archived, and has not stopped without a draft. Pure. */
export const carrierLive = (carrier: Pick<HubJob, 'status' | 'archivedAt' | 'build'> | undefined): boolean =>
  !!carrier && !carrier.archivedAt && !(carrier.status === 'stopped' && !carrier.build?.pr);

/** The line the new job's draft and thread say. */
export const carriedLine = (c: NonNullable<HubJob['carriedFrom']>): string =>
  `Carries the change of job "${c.name}"${c.pr ? ` (pull request #${c.pr.number})` : ''} onto the current tip${c.diffHash ? ` (its diff ${c.diffHash.slice(0, 8)})` : ''}.`;
