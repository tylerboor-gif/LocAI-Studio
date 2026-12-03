// v6.8.7.5 Gate 7 — stage hub-build, part `pr`: a draft pull request exists for the job's branch, is a draft, targets
// the branch the job's copy was staged from (the recorded base branch), and its title and body carry no closing keyword.
// The row carries a number made from the base branch's name, never the name; the probe makes the same number from the
// pull request's target on GitHub and compares the two. Read from LocAI's own record (the same `hub-build` row the page
// wrote for this commit) plus ONE read-only GitHub lookup: GET /pulls/{number} with the Keychain credential LocAI's
// GitHub integration already uses. The probe writes nothing, opens nothing and merges nothing.
//
// Numbers and flags only: the pull request's number, its counts, and true/false. Never its title, body, branch or diff.
// A lookup that fails is a FAIL with a code and the HTTP status, never "not run".
//
// v6.8.8.4 Gate E (E3): the documented success is a job with no ticket (branch locai/job-<id>) whose draft Ty has merged.
// The expected head is the branch the job's publishing grant names (grantBranchKey), not a pattern; a ticket job's head must
// also carry its issue number. The draft is recorded when it is opened (number, head, target, the commit it was opened at);
// after a merge the same pull request is reconciled by number (the one lookup), head, target and the commit CI tested.
// An "Integrate with the Hub" job also needs its model at zero gaps and Proven (answered in Interact after the restart).
import { askAndRead, notRunOf, say, count } from './hub-rows.mjs';
import { SUITE, metricsOf as runMetrics } from './hub-build-run.mjs';

export { SUITE };
export const OWNER_TIME = 'Expected owner time: under a minute.';
export const ASK = 'PR: in LocAI open Hub › Mission Control › the same repository job › Job tab, and scroll to the line “Draft pull request”. Answer y when it shows.';
/* The words GitHub treats as closing an issue when followed by its number (docs: "Linking a pull request to an issue"). */
/** The same number the page makes from the base branch's name (src/utils/hubProbeRows.ts branchKey: FNV-1a, 32-bit). */
export function branchKey(name) { let h = 0x811c9dc5; for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 0x01000193) >>> 0; return h; }
export const CLOSING = /\b(close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s*:?\s+(?:https?:\/\/\S+\/issues\/|[\w.-]+\/[\w.-]+)?#?\d+/i;

/** The one read-only lookup on the owner's Mac. Returns { status, pr } and never throws. */
export async function lookUpPull(ctx, number) {
  try {
    if (ctx.githubGet) return await ctx.githubGet(`/pulls/${number}`);
    const { createKeychainStore } = await import('../../github/credentials.mjs');
    const { createGitHubService } = await import('../../github/service.mjs');
    const service = createGitHubService({ credentialStore: createKeychainStore() });
    return { status: 200, pr: await service.request('GET', `/pulls/${number}`, { fresh: true }) };
  } catch (e) {
    const status = Number(e?.status ?? e?.httpStatus ?? 0);
    return { status: Number.isFinite(status) && status > 0 ? status : 0, pr: null };
  }
}

export function classifyPr(row, lookup = null, rows = row ? 1 : 0) {
  const m = row?.metrics ?? {}, pr = lookup?.pr ?? null;
  const issue = count(m.issueNumber);
  const metrics = {
    rows, repositoryJob: m.repositoryJob === true, fromTicket: m.fromTicket === true, prExists: m.prExists === true, prNumber: count(m.prNumber), prDraft: m.prDraft === true, prTargetsBase: m.prTargetsBase === true, baseBranchRecorded: count(m.baseBranchKey) > 0, ticketInReview: m.ticketInReview === true,
    lookedUp: !!lookup, githubStatus: count(lookup?.status), ghFound: !!pr, ghOpen: pr?.state === 'open', ghDraft: pr?.draft === true, ghMerged: pr?.merged === true, ghTargetsBase: !!pr && count(m.baseBranchKey) > 0 && branchKey(String(pr.base?.ref ?? '')) === count(m.baseBranchKey),
    grantBranchRecorded: count(m.grantBranchKey) > 0, recordHeadIsGrantBranch: count(m.prHeadKey) > 0 && count(m.prHeadKey) === count(m.grantBranchKey),
    recordShaIsChecked: count(m.prShaKey) > 0 && count(m.prShaKey) === count(m.checkedShaKey),
    ghHeadIsJobBranch: !!pr && count(m.grantBranchKey) > 0 && branchKey(String(pr.head?.ref ?? '')) === count(m.grantBranchKey)
      && (issue > 0 ? new RegExp(`^locai/issue-${issue}-job-[A-Za-z0-9][A-Za-z0-9._-]*$`) : /^locai\/job-[A-Za-z0-9][A-Za-z0-9._-]*$/).test(String(pr.head?.ref ?? '')),
    ghHeadIsCheckedCommit: !!pr && count(m.checkedShaKey) > 0 && branchKey(String(pr.head?.sha ?? '')) === count(m.checkedShaKey),
    integratesModel: m.integratesModel === true, modelGaps: count(m.modelGaps), modelProven: m.modelProven === true, modelsIntegrated: count(m.modelsIntegrated), modelsWithoutGaps: count(m.modelsWithoutGaps),
    ghClosingKeyword: !!pr && (CLOSING.test(String(pr.title ?? '')) || CLOSING.test(String(pr.body ?? ''))),
    ghCommits: count(pr?.commits), ghChangedFiles: count(pr?.changed_files), ghAdditions: count(pr?.additions), ghDeletions: count(pr?.deletions),
  };
  if (!row) return { status: 'not-run', code: 'NO_BUILD_ROW', metrics };
  /* The record first (what LocAI opened), then GitHub's pull request against it. A merged pull request passes only when it
     is the recorded draft: same number (it was looked up by it), head, target and checked commit. */
  const fail = !metrics.repositoryJob ? 'NOT_A_REPOSITORY_JOB'
    : !metrics.prExists || !metrics.prNumber ? 'NO_DRAFT_PR_RECORDED'
      : !metrics.prDraft ? 'RECORD_SAYS_NOT_A_DRAFT'
        : !metrics.baseBranchRecorded ? 'NO_BASE_BRANCH_RECORDED'
        : !metrics.prTargetsBase ? 'RECORD_SAYS_TARGET_NOT_THE_BASE_BRANCH'
          : !metrics.grantBranchRecorded ? 'NO_GRANT_BRANCH_RECORDED'
          : !metrics.recordHeadIsGrantBranch ? 'RECORD_SAYS_HEAD_NOT_THE_GRANT_BRANCH'
          : !metrics.recordShaIsChecked ? 'RECORD_SAYS_DRAFT_NOT_THE_CHECKED_COMMIT'
          : !lookup ? 'GITHUB_NOT_LOOKED_UP'
            : !pr ? (metrics.githubStatus === 404 ? 'PR_NOT_FOUND_ON_GITHUB' : 'GITHUB_LOOKUP_FAILED')
              : !metrics.ghMerged && !metrics.ghOpen ? 'PR_CLOSED'
                : !metrics.ghMerged && !metrics.ghDraft ? 'PR_NOT_A_DRAFT'
                  : !metrics.ghTargetsBase ? 'PR_TARGET_NOT_THE_BASE_BRANCH'
                    : !metrics.ghHeadIsJobBranch ? 'PR_NOT_FROM_THE_JOB_BRANCH'
                      : !metrics.ghHeadIsCheckedCommit ? 'PR_HEAD_NOT_THE_CHECKED_COMMIT'
                        : metrics.ghClosingKeyword ? 'PR_HAS_A_CLOSING_KEYWORD'
                          : metrics.integratesModel && metrics.ghMerged && metrics.modelGaps > 0 ? 'MODEL_STILL_HAS_GAPS'
                            : metrics.integratesModel && metrics.ghMerged && !metrics.modelProven ? 'MODEL_NOT_PROVEN_IN_INTERACT' : null;
  if (fail) return { status: 'fail', code: fail, metrics };
  if (metrics.ghMerged) return { status: 'pass', code: metrics.integratesModel ? 'MERGED_AS_RECORDED_MODEL_PROVEN' : 'MERGED_AS_RECORDED', metrics };
  return { status: 'pass', code: metrics.ticketInReview ? 'DRAFT_PR_READY_TICKET_IN_REVIEW' : 'DRAFT_PR_READY', metrics };
}

export async function run(ctx) {
  say(ctx, OWNER_TIME);
  const r = await askAndRead(ctx, { suite: SUITE, ask: ASK, ready: m => m?.repositoryJob === true && m?.prExists === true, waitingFor: 'the Hub page’s record of a draft pull request for a repository job' });
  const nr = notRunOf(r); if (nr) return nr;
  const recorded = runMetrics(r.row).prExists && count(r.row?.metrics?.prNumber) > 0;
  if (recorded) say(ctx, 'Looking the pull request up on GitHub (read only, one request)…');
  const lookup = recorded ? await lookUpPull(ctx, count(r.row.metrics.prNumber)) : null;
  const out = classifyPr(r.row, lookup, r.rows);
  return { ...out, metrics: { ...out.metrics, waitedMs: r.waitedMs } };
}
