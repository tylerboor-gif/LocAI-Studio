import '../support/setup';
import {strict as assert} from 'node:assert';
import {acquireJobLease,renewJobLease,releaseJobLease,validateJobLease} from '../../src/utils/hubOwnership';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
await provesAsync({claim:'hub.lifecycle.crash_stop_resume_ownership',id:'hub.ownership.atomic_epoch_fencing',evidence:'production-behavior',sourceRef:'production claimController lease authority → same IndexedDB atomic boundary across independent claim attempts'},async()=>{
 const jobId='lease-competing-owners';const now=Date.now();
 const claims=await Promise.all([acquireJobLease(jobId,now),acquireJobLease(jobId,now)]);
 assert.equal(claims.filter(Boolean).length,1);
 const first=claims.find(Boolean)!;
 await renewJobLease(first,now+1);
 const second=await acquireJobLease(jobId,now+40000);assert.ok(second);assert.equal(second.epoch,first.epoch+1);
 await assert.rejects(()=>renewJobLease(first,now+40001),/Stale Hub execution owner: another scheduler took this job \(epoch 2, this one held 1\)/);
 await releaseJobLease(first);
 assert.equal(await acquireJobLease(jobId,now+40001),undefined,'stale release cannot unlock a newer epoch');
 await releaseJobLease(second);
 const third=await acquireJobLease(jobId,now+40002);assert.ok(third);assert.equal(third.epoch,second.epoch+1);await releaseJobLease(third);
});
await provesAsync({claim:'hub.lifecycle.crash_stop_resume_ownership',id:'hub.ownership.late_renewal_by_the_owner_is_not_stale',evidence:'production-behavior',sourceRef:'v6.8.8.5 session 3 Gate 0.2: renewJobLease / validateJobLease refuse only a different owner or epoch or a released lease, never lateness alone'},async()=>{
 const jobId='lease-late-owner';const now=Date.now();
 const first=(await acquireJobLease(jobId,now))!;assert.ok(first);
 /* The lease's 30 s ran out (a hidden page's heartbeat came once a minute) and nobody took the job: the owner's renewal stands. */
 await renewJobLease(first,now+10*60_000);
 await renewJobLease(first,now+10*60_000+1);
 assert.doesNotThrow(()=>validateJobLease(JSON.stringify({...first,expiresAt:now+30_000}),first,now+10*60_000),'a dispatch after the lease time is still the owner\'s');
 /* and a renewal never shortens the lease it extends */
 await renewJobLease(first,now);
 assert.equal(await acquireJobLease(jobId,now+5000),undefined,'the unexpired lease is still its owner\'s');
 /* released: said so; taken: said so */
 assert.throws(()=>validateJobLease(JSON.stringify({...first,stopped:true,expiresAt:0}),first),/Stale Hub execution owner: the job's ownership was released\./);
 assert.throws(()=>validateJobLease(JSON.stringify({...first,owner:'another',epoch:first.epoch+1}),first),/another scheduler took this job \(epoch \d+, this one held \d+\)/);
 assert.throws(()=>validateJobLease(undefined as never,first),/the job has no owner on record/);
 await releaseJobLease(first);
 await assert.rejects(()=>renewJobLease(first,now+11*60_000),/ownership was released/,'after its own release the lease is no longer the owner\'s');
});
finishEvidenceSuite('Hub durable execution ownership');
