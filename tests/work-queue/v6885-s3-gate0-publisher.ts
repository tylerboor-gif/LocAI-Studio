// v6.8.8.5 session 3, Gate 0.3 and 0.5, the launcher side: the real publisher on the CI lane over scratch git repositories and a stand-in
// GitHub (the shared publisherFixture, production mode so the macOS dialog seam is asked).
//   0.3  a checkpoint under a NEW gate for a candidate that is exactly what the branch tip already holds returns the publication at
//        the tip: nothing is pushed twice (a job that stopped in its CI wait and continues asks again under a new gate).
//   0.5  `renew`: the same grant for the same job and branch, a new end, asked in the dialog (kind publishing-grant-renewal). Refused
//        when the owner declines, when the grant was revoked (GRANT_REVOKED), when a push is pending (CANDIDATE_MOVING), when the
//        branch is not as the publisher left it (BRANCH_MOVED), and for an end that is not later than the current one, already past,
//        or more than 24 hours ahead. A refused renewal changes nothing. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { GitHubFault } from '../../scripts/github/service.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
import { publisherFixture, fixtures } from '../support/publisherFixture';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const reasonOf = (reason: string | null, code?: string) => (e: unknown) => e instanceof GitHubFault && e.reason === reason && (code === undefined || e.code === code);
const HOUR = 3600000;
/** The CI lane's grant with the dialog seam recording what it was asked, and answering as `answer` says. */
function ciFixture() {
  const asked: Array<Record<string, unknown>> = []; const answer = { yes: true };
  const f = publisherFixture({ production: true, repository: true, native: (async (review: Record<string, unknown>) => { asked.push(review); if (!answer.yes) throw new Error('declined'); }) as never });
  const grant = (extra: Record<string, unknown> = {}) => f.auth({ issue: null, egress: 'github-source-only', environmentId: undefined, scripts: undefined, ...extra });
  const renew = (expiresAt: number, extra: Record<string, unknown> = {}) => f.call({ action: 'renew', ownerApproved: true, expiresAt, ...extra });
  const status = async () => (await f.call({ action: 'status' })) as { authorization: Record<string, any>; head: string; revoked: boolean; pending?: unknown; publications: any[] };
  return { f, asked, answer, grant, renew, status };
}
const edit = (f: ReturnType<typeof publisherFixture>, text: string) => writeFileSync(join(f.ws.repo, 'index.js'), `console.log(${JSON.stringify(text)});\n`);

try {
  await provesAsync({ ...C, id: 'v6885.s3.g0.a_new_gate_for_the_candidate_at_the_branch_tip_returns_that_publication_and_pushes_nothing',
    sourceRef: 'publisher.checkpoint atTip (findLast pushed, sha = r.head, same wip, same candidateFingerprint) → remoteTip check' }, async () => {
    const { f, grant } = ciFixture(); const a = await grant();
    edit(f, 'ci one');
    const first = await f.call({ action: 'checkpoint', gate: 'ci-1', wip: true });
    assert.equal(first.state, 'pushed'); assert.equal(f.git(f.remote, ['rev-parse', `refs/heads/${a.branch}`]), first.sha);
    const writes = f.writes.length;
    /* the job stopped in its CI wait and continues: a NEW gate, the same candidate */
    const again = await f.call({ action: 'checkpoint', gate: 'ci-1-continued', wip: true });
    assert.equal(again.sha, first.sha, 'the publication at the tip is returned'); assert.equal(again.state, 'pushed');
    assert.equal(f.writes.length, writes, 'nothing was written to GitHub: no second push');
    assert.equal(f.git(f.remote, ['rev-parse', `refs/heads/${a.branch}`]), first.sha, 'the tip is unchanged');
    assert.equal(f.git(f.remote, ['rev-list', '--count', `${f.baseSHA}..refs/heads/${a.branch}`]), '1', 'one commit on the branch, not two');
    /* a candidate that is not the one at the tip is still pushed under a new gate */
    edit(f, 'ci two');
    const second = await f.call({ action: 'checkpoint', gate: 'ci-2', wip: true });
    assert.notEqual(second.sha, first.sha); assert.equal(second.parentSHA, first.sha); assert.ok(f.writes.length > writes, 'a different candidate is pushed');
    /* and the same candidate as that new tip, under yet another gate, is not */
    const w2 = f.writes.length; assert.equal((await f.call({ action: 'checkpoint', gate: 'ci-2-continued', wip: true })).sha, second.sha); assert.equal(f.writes.length, w2);
    /* the branch moved since: the same candidate is refused, not returned as if it were still the tip */
    f.git(f.remote, ['update-ref', `refs/heads/${a.branch}`, f.baseSHA, second.sha]);
    await assert.rejects(() => f.call({ action: 'checkpoint', gate: 'ci-2-after-move', wip: true }), reasonOf('BRANCH_MOVED', 'conflict'));
  });

  await provesAsync({ ...C, id: 'v6885.s3.g0.renew_extends_the_same_grant_after_the_dialog_and_keeps_every_other_term',
    sourceRef: 'publisher.renewal → native(kind publishing-grant-renewal) → journal authorization.expiresAt / renewals' }, async () => {
    const { f, asked, grant, renew, status } = ciFixture(); const a = await grant({ expiresAt: Date.now() + HOUR });
    edit(f, 'renewal'); const pushed = await f.call({ action: 'checkpoint', gate: 'ci-1', wip: true });
    const dialogs = asked.length; const until = Date.now() + 5 * HOUR;
    const b = await renew(until);
    assert.equal(asked.length, dialogs + 1, 'the owner was asked once, in the dialog');
    const review = asked.at(-1)!;
    assert.equal(review.kind, 'publishing-grant-renewal'); assert.equal(review.jobId, f.ws.jobId); assert.equal(review.branch, a.branch);
    assert.equal(review.lastPushed, pushed.sha, 'the dialog names the last commit pushed'); assert.equal(review.expiresAt, new Date(until).toISOString()); assert.equal(review.endedOrEnds, new Date(a.expiresAt).toISOString());
    assert.match(String(review.effect), /same grant, for the same job and branch/);
    assert.equal(b.expiresAt, until); assert.equal(b.renewals, 1); assert.ok(b.renewedAt > 0);
    for (const k of ['branch', 'baseSHA', 'jobId', 'repository', 'allowedPaths', 'contractSHA256', 'spendLimitUSD', 'lane', 'dependencyChanges']) assert.deepEqual(b[k], a[k], `${k} is unchanged`);
    const s = await status(); assert.equal(s.authorization.expiresAt, until); assert.equal(s.head, pushed.sha, 'the journal still has its head'); assert.equal(s.revoked, false);
    /* a grant that was in effect when renewed can be renewed again, later still */
    assert.equal((await renew(until + HOUR)).renewals, 2);
    /* and the job pushes again on its own branch under the renewed grant */
    edit(f, 'after renewal'); const next = await f.call({ action: 'checkpoint', gate: 'ci-2', wip: true });
    assert.equal(next.parentSHA, pushed.sha); assert.equal(next.branch, a.branch);
    /* a job that has not pushed yet can renew too (the branch does not exist, as the publisher left it) */
    const fresh = ciFixture(); await fresh.grant({ expiresAt: Date.now() + HOUR }); assert.equal((await fresh.renew(Date.now() + 2 * HOUR)).renewals, 1);
  });

  await provesAsync({ ...C, id: 'v6885.s3.g0.renew_is_refused_when_declined_revoked_pending_moved_or_the_end_is_not_later_or_too_far',
    sourceRef: 'publisher.renewal: OWNER_DECLINED, GRANT_REVOKED, CANDIDATE_MOVING, BRANCH_MOVED, end bounds; a refusal changes nothing' }, async () => {
    const { f, asked, answer, grant, renew, status } = ciFixture(); const a = await grant({ expiresAt: Date.now() + HOUR });
    edit(f, 'refusals'); const pushed = await f.call({ action: 'checkpoint', gate: 'ci-1', wip: true });
    const same = async (what: string) => { const s = await status(); assert.equal(s.authorization.expiresAt, a.expiresAt, `${what}: the end is unchanged`); assert.equal(s.authorization.renewals, undefined, `${what}: not renewed`); };
    const later = Date.now() + 3 * HOUR; let dialogs = asked.length;
    /* the owner declines in the dialog */
    answer.yes = false; await assert.rejects(() => renew(later), reasonOf('OWNER_DECLINED', 'forbidden')); assert.equal(asked.length, dialogs + 1, 'he was asked'); await same('declined'); answer.yes = true; dialogs = asked.length;
    /* the page's own flag is not the owner's answer */
    await assert.rejects(() => f.call({ action: 'renew', expiresAt: later }), reasonOf('OWNER_DECLINED', 'forbidden')); assert.equal(asked.length, dialogs, 'no dialog for a call without ownerApproved');
    /* an end that is not later than the current one, already past, not a number, or more than 24 h ahead: refused before he is asked */
    for (const [what, at] of [['equal to the current end', a.expiresAt], ['earlier than the current end', a.expiresAt - 1000], ['already past', Date.now() - 1000], ['NaN', Number.NaN], ['more than 24 hours ahead', Date.now() + 24 * HOUR + 60000]] as Array<[string, number]>) {
      await assert.rejects(() => renew(at), (e: unknown) => e instanceof GitHubFault && e.code === 'invalid', what); await same(what);
    }
    assert.equal(asked.length, dialogs, 'none of those asked him');
    /* a push in progress */
    const key = `publisher:${f.ws.jobId}`; const rec = f.journal.get(key); f.journal.set(key, { ...rec, pending: { gate: 'g', wip: true, candidateFingerprint: 'x' } });
    await assert.rejects(() => renew(later), reasonOf('CANDIDATE_MOVING', 'conflict')); f.journal.set(key, rec); await same('pending');
    /* the branch moved since the publisher's last push */
    f.git(f.remote, ['update-ref', `refs/heads/${a.branch}`, f.baseSHA, pushed.sha]);
    await assert.rejects(() => renew(later), reasonOf('BRANCH_MOVED', 'conflict')); await same('moved');
    f.git(f.remote, ['update-ref', `refs/heads/${a.branch}`, pushed.sha]);
    assert.equal((await renew(later)).renewals, 1, 'as the publisher left it, it renews');
    assert.equal(asked.length, dialogs + 1, 'only the accepted renewal asked him');
    /* a revoked grant is not renewed (its own proof below says why); a job with no grant has nothing to renew */
    await f.call({ action: 'revoke' });
    await assert.rejects(() => renew(later + HOUR), (e: unknown) => e instanceof GitHubFault && e.code === 'forbidden'); assert.equal(asked.length, dialogs + 1, 'a revoked grant asks nothing');
    await assert.rejects(() => ciFixture().renew(Date.now() + HOUR), reasonOf('NO_GRANT', 'forbidden'));
  });

  await provesAsync({ ...C, id: 'v6885.s3.g0.renewing_a_revoked_grant_carries_the_named_reason_GRANT_REVOKED',
    sourceRef: 'publisher.renewal fail(forbidden, GRANT_REVOKED) → service.mjs GitHubFault keeps a reason only if it is in REFUSAL_REASONS → hubBuild REFUSAL_SENTENCE.GRANT_REVOKED' }, async () => {
    const { f, asked, grant, renew } = ciFixture(); await grant({ expiresAt: Date.now() + HOUR });
    edit(f, 'revoked'); await f.call({ action: 'checkpoint', gate: 'ci-1', wip: true }); await f.call({ action: 'revoke' }); const dialogs = asked.length;
    await assert.rejects(() => renew(Date.now() + 3 * HOUR), reasonOf('GRANT_REVOKED', 'forbidden'));
    assert.equal(asked.length, dialogs, 'he was not asked');
  });
} finally { for (const d of fixtures) rmSync(d, { recursive: true, force: true }); }
finishEvidenceSuite('v6885-s3-gate0-publisher');
