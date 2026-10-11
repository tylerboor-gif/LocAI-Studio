import '../support/setup';
import {strict as assert} from 'node:assert';
import React,{act} from 'react';
import TestRenderer from 'react-test-renderer';
import {replaySession3} from '../support/session3Replay';
import {useWorkspaceNavigation} from '../../src/utils/workspaceNavigation';
import {SpendTargetControl} from '../../src/components/SpendTargetControl';
import {WorkspaceParentNav} from '../../src/components/WorkspaceParentNav';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
function Nav(){return <>{useWorkspaceNavigation('roundtable')?.content}</>;}
await provesAsync({claim:'v6822.roundtable.one_budget_control',id:'v6823.room_session_rescope_retains_receipts_clears_live_notice',evidence:['production-mount','production-callsite','wire-request'],sourceRef:'Mounted RoundtableWorkspace + production replay broker → new session / old session'},async()=>{
await replaySession3({shape:'documented-both',hops:'sequential',order:['kimi','anthropic'],kimiSearch:true,spend:{spendCeiling:.001,spendPosture:{schema:1,mode:'advisory',targetUsd:.001,origin:'user-selection',confirmedAt:1}}},async(root,result)=>{
assert.ok(result.requests.length);assert.ok(result.spendNotice.includes('Advisory'));const before=JSON.stringify(result.requests);let nav!:TestRenderer.ReactTestRenderer;await act(async()=>{nav=TestRenderer.create(<Nav/>);});const original=nav.root.findByType(WorkspaceParentNav).props.selectedChild;
assert.equal(root.root.findAllByProps({'data-composer-options':'roundtable'})[0].findAll(n=>typeof n.type==='string'&&n.props['data-spend-live']!==undefined).length,0,'no duplicate lower meter');
await act(async()=>nav.root.findByType(WorkspaceParentNav).props.onNewChild(result.projectId));assert.equal(root.root.findAll(n=>typeof n.type==='string'&&n.props['data-spend-notice']!==undefined).length,0);assert.equal(root.root.findByType(SpendTargetControl).props.budget,null,'new session has no previous continuation projection');
await act(async()=>nav.root.findByType(WorkspaceParentNav).props.onSelect(result.projectId,original));assert.equal(root.root.findAll(n=>typeof n.type==='string'&&n.props['data-spend-notice']!==undefined).length,0);assert.equal(JSON.stringify(result.requests),before,'durable receipts are preserved');await act(async()=>nav.unmount());
});});
finishEvidenceSuite('Roundtable presentation scope; zero paid calls');
