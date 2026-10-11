import '../support/setup';
import {strict as assert} from 'node:assert';
import {acquireJobLease,renewJobLease,releaseJobLease} from '../../src/utils/hubOwnership';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
await provesAsync({claim:'hub.lifecycle.crash_stop_resume_ownership',id:'hub.ownership.atomic_epoch_fencing',evidence:'production-behavior',sourceRef:'production claimController lease authority → same IndexedDB atomic boundary across independent claim attempts'},async()=>{
 const jobId='lease-competing-owners';const now=Date.now();
 const claims=await Promise.all([acquireJobLease(jobId,now),acquireJobLease(jobId,now)]);
 assert.equal(claims.filter(Boolean).length,1);
 const first=claims.find(Boolean)!;
 await renewJobLease(first,now+1);
 const second=await acquireJobLease(jobId,now+40000);assert.ok(second);assert.equal(second.epoch,first.epoch+1);
 await assert.rejects(()=>renewJobLease(first,now+40001),/Stale Hub execution owner/);
 await releaseJobLease(first);
 assert.equal(await acquireJobLease(jobId,now+40001),undefined,'stale release cannot unlock a newer epoch');
 await releaseJobLease(second);
 const third=await acquireJobLease(jobId,now+40002);assert.ok(third);assert.equal(third.epoch,second.epoch+1);await releaseJobLease(third);
});
finishEvidenceSuite('Hub durable execution ownership');
