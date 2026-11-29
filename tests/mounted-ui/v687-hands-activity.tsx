import { parseHTML, Event as DOMEvent } from 'linkedom';
import { PARKING_DOCUMENT } from '../../src/utils/tai/hands/surface';
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createActivityStore } from '../../scripts/tai-store/activity.mjs';
import { HandsPilotLab } from '../../src/components/HandsPilotLab';
import { TaiActivityLedger } from '../../src/components/TaiActivityLedger';
import { activityAppend, setActivityTransportForTests } from '../../src/utils/tai/activity/client';
import { beginAction, finishAction, actionRecords, resetActionRecordsForTests } from '../../src/utils/tai/capabilities/actionRecords';
import { pendingSummary, recoverPendingActivity, resetPendingActivityForTests } from '../../src/utils/tai/capabilities/pendingActivity';
import { createParkingRehearsal } from '../../src/utils/tai/hands/pilot';
import { handsActivityId, recoverHandsActivity } from '../../src/utils/tai/hands/activity';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

/* v6.8.8.3 Gate B: TIA's Activity page no longer shows the parking simulation (TaiActionsWorkspace lost its tab; the component and
   the pilot stay in the code). This proof keeps the pilot's guided hand-offs, receipts and restart recovery honest by mounting the
   same two components side by side, as the old workspace did: the simulation, and the ledger that its receipt opens. */
function SimulationHarness() {
  const [view, setView] = useState<'history' | 'simulation'>('history'), [receipt, setReceipt] = useState<string | null>(null);
  return <div>
    <button id="parking-simulation-tab" onClick={() => setView('simulation')}>Parking simulation</button>
    <div hidden={view !== 'history'}><TaiActivityLedger focusId={receipt} /></div>
    <div hidden={view !== 'simulation'}><HandsPilotLab active={view === 'simulation'} onShowHistory={id => { setReceipt(id); setView('history'); }} /></div>
  </div>;
}
const dir = mkdtempSync(join(tmpdir(),'locai-hands-history-')), store = createActivityStore({dir});
let offline=false;
const originalFetch=globalThis.fetch;
const server=createServer(async(req,res)=>{
  await store.handle(new URL(req.url!,'http://127.0.0.1'),req,(code:number,body:unknown)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(body));});
});
await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
const port=(server.address() as {port:number}).port;
setActivityTransportForTests((async(url,init)=>offline?Response.json({error:'simulated Activity outage'},{status:503}):originalFetch(String(url).replace(/^\/launcher/,`http://127.0.0.1:${port}`),init)) as typeof fetch);
globalThis.fetch=(async()=>Response.json({triggers:[],runs:[],pending:[],loadError:null,now:Date.now()})) as typeof fetch;
const host=document.createElement('div');document.body.append(host);let root=createRoot(host);
const settle=async()=>act(async()=>{await new Promise(r=>setTimeout(r,10));});
const until=async(test:()=>boolean,label:string)=>{for(let i=0;i<450&&!test();i++)await settle();assert.ok(test(),label);};
const click=async(selector:string)=>{const e=host.querySelector<HTMLElement>(selector);assert.ok(e,selector);await act(async()=>{e.click();});await settle();};
const choose=async(value:string)=>{await click('[aria-label^="Parking simulation scenario:"]');await click(`[role="option"][data-value="${value}"]`);};
const attachFrame = async () => {
  await until(() => !!host.querySelector('iframe'), 'visible browsing surface mounted');
  const frame = host.querySelector('iframe')!;
  const { document: site } = parseHTML(PARKING_DOCUMENT);
  Object.defineProperty(frame, 'contentDocument', { value: site, configurable: true });
  await act(async () => frame.dispatchEvent(new DOMEvent('load')));
  await settle();
};
// v6.8.8.3 corrective G2: a receipt opens the inspector; the full detail is the Receipt popover (opened on demand).
const openReceipt=async()=>{await until(()=>!!host.querySelector('[data-tai-activity-inspector]'),'the picked receipt shows its inspector');if(!host.querySelector('[data-tai-activity-detail]'))await click('[data-tai-activity-receipt]');await until(()=>!!host.querySelector('[data-tai-activity-detail]'),'receipt detail opens');};
const state=()=>host.querySelector('[data-hands-state]')?.getAttribute('data-hands-state');
const readyButton=()=>!(host.querySelector('[data-hands-pilot] [data-hands-continue], [data-hands-pilot] [data-hands-approve], [data-hands-pilot] [data-hands-start], [data-hands-pilot] [data-hands-resume], [data-hands-pilot] [data-hands-reconcile], [data-hands-history]') as HTMLButtonElement|null)?.disabled;
const E={claim:undefined as never,evidence:['production-mount','production-callsite','production-behavior'] as const,sourceRef:'HandsPilotLab + TaiActivityLedger (retired from the Activity page in v6.8.8.3 Gate B) → guided HandsPilot → actual Activity HTTP handler / SQLite store and durable pending journal'};
try {
  await provesAsync({...E,id:'v687.hands.activity_guides_handoffs_records_and_recovers_after_restart'},async()=>{
    resetActionRecordsForTests();resetPendingActivityForTests();
    await act(async()=>root.render(<SimulationHarness/>));await attachFrame();
    await until(()=>!!host.querySelector('[data-hands-start]')&&readyButton(),'Start Simulation is ready');
    assert.equal(host.textContent!.includes('Inspect fake page'),false);
    await click('#parking-simulation-tab');await choose('owner-handoff');await act(async()=>{(host.querySelector('[data-hands-start]') as HTMLElement).click();(host.querySelector('[data-hands-start]') as HTMLElement).click();});
    await until(()=>host.querySelector('[data-hands-stage]')?.getAttribute('data-hands-stage')==='login'&&readyButton(),'automatic steps reach handoff');
    assert.equal(store.list({limit:100}).filter((e:any)=>e.title==='Parking simulation started').length,1,'rapid duplicate Start is ignored');
    assert.equal(host.querySelector('iframe')!.contentDocument!.querySelector('main')!.getAttribute('data-page'), 'login', 'observation follows the actual local webpage');
    assert.match(host.querySelector('[data-hands-handoff]')!.textContent!,/no password/);assert.equal(host.querySelector('[data-hands-approve]'),null);
    await click('[data-hands-continue]');await until(()=>host.querySelector('[data-hands-stage]')?.getAttribute('data-hands-stage')==='captcha'&&readyButton(),'CAPTCHA handoff');
    await click('[data-hands-continue]');await until(()=>!!host.querySelector('[data-hands-proposal]')&&readyButton(),'review');
    await click('[data-hands-pause]');await until(()=>state()==='paused','paused');await click('[data-hands-resume]');await until(()=>state()==='planning'&&readyButton(),'explicitly resumed');
    await click('[data-hands-approve]');await until(()=>state()==='confirmed'&&readyButton(),'fake confirmation');
    assert.match(host.querySelector('[data-hands-attempts]')!.textContent!,/1/);
    await click('[data-hands-history]');await openReceipt();
    assert.ok(store.list({limit:100}).some((e:any)=>e.method==='simulation'&&e.evidence.actionId&&e.status==='ran'));
    assert.match(host.querySelector('[data-tai-activity]')!.textContent!,/Recorded simulation/);
    assert.match(host.querySelector('[data-tai-activity-detail]')!.textContent!,/DEMO-123/,'receipt includes the exact approved vehicle, options and price');
    await click('#parking-simulation-tab');
    const another=[...host.querySelectorAll('button')].find(e=>e.textContent==='Start another simulation')!;await act(async()=>another.click());await settle();
    await choose('lost-confirmation');await click('[data-hands-start]');await until(()=>host.querySelector('[data-hands-stage]')?.getAttribute('data-hands-stage')==='payment'&&readyButton(),'new simulation automatically reaches review');

    await click('[data-hands-approve]');await until(()=>state()==='uncertain','lost confirmation remains uncertain');
    assert.equal(host.querySelector('[data-hands-approve]'),null);const attempted=actionRecords().at(-1)!;assert.equal(attempted.outcome,'uncertain');
    await act(async()=>root.unmount());root=createRoot(host);await act(async()=>root.render(<SimulationHarness/>));await attachFrame();
    await until(()=>state()==='uncertain'&&readyButton(),'uncertainty restored');await click('#parking-simulation-tab');
    await click('[data-hands-reconcile], [data-hands-history]');await until(()=>state()==='confirmed'&&readyButton(),'read-only reconciliation');
    assert.equal(actionRecords().at(-1)!.outcome,'uncertain');assert.match(host.querySelector('[data-hands-attempts]')!.textContent!,/1/);
    await click('[data-hands-history]');await openReceipt();await until(()=>host.querySelector('[data-tai-activity-detail]')?.textContent?.includes('later read-only')??false,'later check appears beside original receipt');
    assert.match(host.querySelector('[data-tai-activity]')!.textContent!,/Confirmed later/);
    assert.equal(host.querySelectorAll('[data-hands-run]').length, 2, 'restart and reconciliation preserve one card per run');
  });
  await provesAsync({...E,id:'v687.hands.activity_outage_recovers_receipt_without_replaying_effect'},async()=>{
    const world=createParkingRehearsal();await world.pilot.open();
    try {
      await world.pilot.startSimulation('standard',true);for(let i=0;i<3;i++)await world.pilot.continueSimulation();
      await world.pilot.changeCovered(false);assert.ok(store.get(world.pilot.snapshot()!.receiptId!),'the current revision links to its actual receipt');await world.pilot.continueSimulation();
      offline=true;await world.pilot.approveSimulation(world.pilot.snapshot()!.proposal!.terms);
      assert.equal(world.pilot.snapshot()!.phase,'confirmed');assert.equal(world.attempts(),1);assert.ok(pendingSummary().unrecorded>0);
      offline=false;await recoverPendingActivity(activityAppend);assert.equal(pendingSummary().unrecorded,0);assert.equal(world.attempts(),1);
      assert.ok(store.get(handsActivityId(world.pilot.snapshot()!.actionId!)),'receipt recovered into actual store');
    }finally{offline=false;world.pilot.dispose();}
  });
  await provesAsync({...E,id:'v687.hands.legacy_receipt_backfill_is_once_and_respects_owner_deletion'},async()=>{
    const legacy='hands-fixture:legacy-owner:1';beginAction({actionId:legacy,activityId:legacy,capabilityId:'hands.fixture.commit',title:'Local parking simulation',paramsDigest:'legacy-digest',params:'Old dummy RDU trip',approval:{by:'owner',at:1,policy:'exact fixture'},attemptedAt:1,turnId:null});finishAction(legacy,'completed','Dummy confirmation observed.');
    const world=createParkingRehearsal();await world.pilot.open();
    try {
      assert.equal(await recoverHandsActivity({...world.pilot.snapshot()!,activityBackfilled:false}),true);await world.pilot.noteActivityBackfilled();
      const id=handsActivityId(legacy);assert.ok(store.get(id));assert.equal(store.get(id).evidence.recovered,true);
      store.remove([id]);assert.equal(await recoverHandsActivity(world.pilot.snapshot()),false);assert.equal(store.get(id),null,'an owner-deleted historical simulation is not resurrected');
    }finally{world.pilot.dispose();}
  });
}finally{
  await act(async()=>root.unmount());host.remove();globalThis.fetch=originalFetch;setActivityTransportForTests(null);
  await new Promise<void>(r=>server.close(()=>r()));store.close();rmSync(dir,{recursive:true,force:true});
}
finishEvidenceSuite('Guided simulation and real Activity receipts; fake site and dummy data only');
