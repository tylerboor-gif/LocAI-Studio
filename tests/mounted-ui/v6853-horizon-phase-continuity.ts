import '../support/setup';
import {strict as assert} from 'node:assert';
import {horizon,horizonFrame,__resetHorizonForTests,__setHorizonTimeForTests,HORIZON_DEFAULTS,subscribeHorizon,type HorizonState} from '../../src/components/tai/horizon/horizonBus';
import {proves,finishEvidenceSuite} from '../support/evidence';
const g=globalThis as any;g.innerWidth=1440;g.innerHeight=1000;

/* v6.8.5.3 Gate S — the volatile-TAI hex stutter. 300 s at 60 fps, energy as the old 250 ms poll published it (0.02
   steps, 4 Hz) plus state changes. The swirl (sin of the osc phase) and the beam position must never jump, and the
   result must not depend on app uptime. The old formula is evaluated alongside to prove the harness sees the defect. */
const TAU=Math.PI*2,wrap=(d:number)=>Math.abs(((d+Math.PI)%TAU+TAU)%TAU-Math.PI);
const STATES:HorizonState[]=['rest','listening','processing','speaking','rest','interrupted','processing'];
function run(t0:number){
 __resetHorizonForTests();__setHorizonTimeForTests(t0);
 let energy=0;
 const detach=horizon.attach({anchor:()=>({x:700,y:500,radius:150}),stage:()=>({x:300,y:80,w:800,h:840}),energy:()=>energy});
 horizon.publish({mode:'full',settings:{...HORIZON_DEFAULTS,hexBreath:1}});
 const swirl:number[]=[],beam:number[]=[],oldSwirl:number[]=[],oldBeam:number[]=[];
 const N=300*60;
 for(let i=0;i<=N;i++){
  const ms=i*1000/60;
  if(i%15===0){const k=Math.floor(i/15);energy=Math.round((0.5+0.45*Math.sin(k*0.37)*Math.cos(k*0.11))*50)/50;}   // 4 Hz staircase of 0.02 steps
  if(i%(60*7)===0)horizon.publish({state:STATES[(i/(60*7))%STATES.length]});
  const u=horizonFrame(ms).u;
  swirl.push(u.oscPhase);beam.push(u.beamPhase);oldSwirl.push(u.time*u.osc);oldBeam.push(u.time*u.beam);
 }
 detach();
 return {swirl,beam,oldSwirl,oldBeam};
}
const maxJumpRatio=(phase:number[])=>{const d=phase.slice(1).map((p,i)=>wrap(p-phase[i]));const s=[...d].sort((a,b)=>a-b);const med=Math.max(s[s.length>>1],1e-6);return {max:Math.max(...d),med,ratio:Math.max(...d)/med};};

proves({claim:undefined as never,id:'v6853.horizon.phase_continuity_under_energy_staircase',evidence:'deterministic-behavior',sourceRef:'horizonBus horizonFrame → integrated u_oscPhase/u_beamPhase; continuous eased energy'},()=>{
 const a=run(0),b=run(10_000);
 // Confirm step: the pre-fix formula (time × changing speed) jumps, and jumps more with uptime.
 const oldA=maxJumpRatio(b.oldSwirl);
 assert.ok(oldA.max>0.15,`harness reproduces the old phase teleport at 10,000 s uptime (max ${oldA.max.toFixed(3)} rad)`);
 assert.ok(maxJumpRatio(b.oldBeam).max>1,'old beam formula jumps at state changes');
 for(const [name,ph] of [['swirl',a.swirl],['beam',a.beam]] as const){
  const j=maxJumpRatio(ph);
  // Speeds ease (state profile) and energy eases at rate 10/s, so the step may grow smoothly, never teleport.
  assert.ok(j.max<0.035,`${name}: max frame step ${j.max.toFixed(4)} rad stays a continuous dt × speed`);
  assert.ok(j.ratio<12,`${name}: max/median frame step ${j.ratio.toFixed(2)} is a small multiple`);
 }
 assert.deepEqual(a.swirl,b.swirl,'swirl phase identical at 0 s and 10,000 s uptime');
 assert.deepEqual(a.beam,b.beam,'beam phase identical at 0 s and 10,000 s uptime');
});
proves({claim:undefined as never,id:'v6853.horizon.energy_never_remeasures_anchor',evidence:'deterministic-behavior',sourceRef:'horizon.publish energy-only → no dirty/notify; reduced motion freezes phases'},()=>{
 __resetHorizonForTests();let measures=0,notified=0;
 const detach=horizon.attach({anchor:()=>{measures++;return {x:500,y:400,radius:100};},stage:()=>null});
 horizon.publish({mode:'full'});horizonFrame(0);horizonFrame(16);const m0=measures;
 const un=subscribeHorizon(()=>notified++);
 for(let i=0;i<20;i++){horizon.publish({energy:i/20});horizonFrame(32+i*16);}
 assert.equal(measures,m0,'energy publishes never trigger an anchor re-measure');
 assert.equal(notified,0,'energy publishes never wake listeners');
 horizon.publish({reduced:true});const p=horizonFrame(500).u;const q=horizonFrame(900).u;
 assert.equal(p.oscPhase,q.oscPhase);assert.equal(p.beamPhase,q.beamPhase);
 un();detach();__resetHorizonForTests();
});
finishEvidenceSuite('v6.8.5.3 Gate S horizon phase continuity');
