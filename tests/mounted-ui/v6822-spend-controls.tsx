import '../support/setup';
import {strict as assert} from 'node:assert';
import React,{act} from 'react';
import TestRenderer from 'react-test-renderer';
import {SpendTargetControl} from '../../src/components/SpendTargetControl';
import {SpendingPosture} from '../../src/components/SpendingPosture';
import {selectedPosture,roundtablePosture,newDefaultPosture} from '../../src/utils/spendPosture';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
const text=(n:any):string=>typeof n==='string'?n:(n?.children??[]).map(text).join('');
await provesAsync({claim:['v6822.spend.posture_explicit','v6822.roundtable.one_budget_control'],id:'v6822.ui.posture_explicit_selection',evidence:['production-mount','production-behavior'],sourceRef:'SpendTargetControl mounted → selectedPosture persistence'},async()=>{
 let next:any;let root!:TestRenderer.ReactTestRenderer;
 await act(async()=>{root=TestRenderer.create(<SpendTargetControl posture={roundtablePosture({spendCeiling:1})} onChange={p=>next=p}/>);});
 assert.match(text(root.toJSON()),/Inherited Hard Stop/);
 await act(async()=>root.root.find(n=>n.props['data-spend-mode-option']==='advisory').props.onClick());assert.equal(next.mode,'advisory');assert.ok(next.confirmedAt);
 await act(async()=>root.update(<SpendTargetControl posture={newDefaultPosture(1)} onChange={p=>next=p}/>));
 await act(async()=>root.root.find(n=>n.props['data-spend-mode-option']==='hard').props.onClick());assert.equal(next.mode,'hard');assert.equal(next.origin,'user-selection');assert.ok(next.confirmedAt);
 await act(async()=>root.unmount());
});
await provesAsync({claim:'v6822.spend.hub_authority_parity',id:'v6822.ui.hub_fullsend_hard_truth',evidence:['production-mount','production-behavior'],sourceRef:'SpendingPosture: selected Hard Stop stays visible under Full Send'},async()=>{
 let root!:TestRenderer.ReactTestRenderer;
 await act(async()=>{root=TestRenderer.create(<SpendingPosture state="active" ceilingUsd={2} posture={selectedPosture('hard',2)} fullSend={{armedAt:1,uncapped:true,uncappedConfirmedAt:1}} onArm={()=>{}} onDisarm={()=>{}}/>);});
 assert.match(text(root.toJSON()),/Hard Stop \$2.00 kept/);assert.doesNotMatch(text(root.toJSON()),/No hard stop|Advisory target/);
 await act(async()=>root.update(<SpendingPosture state="inactive" ceilingUsd={2} posture={newDefaultPosture(2)} onArm={()=>{}} onDisarm={()=>{}}/>));
 assert.match(text(root.toJSON()),/continue authorized work/);assert.equal(root.root.find(n=>n.props['data-hub-posture']==='advisory').props['data-hub-posture-origin'],'new-default');
 await act(async()=>root.unmount());
});
finishEvidenceSuite('v6.8.2.2 owner spending controls · $0');
