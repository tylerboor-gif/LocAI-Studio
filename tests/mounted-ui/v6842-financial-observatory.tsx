import '../support/setup';
import {strict as assert} from 'node:assert';
import React,{act} from 'react';
import TestRenderer from 'react-test-renderer';
import {idbAtomicUpdate,idbGetStrict} from '../../src/utils/idb';
import {FinancialObservatory} from '../../src/components/FinancialObservatory';
import {queryLedgerHistory} from '../../src/utils/ledgerHistory';
import {reconcileFinance,financeReconciliationAccumulator,saveFinanceSnapshot} from '../../src/utils/providerFinance';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
globalThis.fetch=async()=>{throw Error('No network/provider');};
const now=Date.now()-10000,writes:Record<string,string>={};
for(let n=0;n<120;n++){const r={id:'fixture-'+n,at:now-n*3600000,provider:n%2?'gpt':'gemini',model:n%2?'model-a':'model-b',space:n%3?'hub':'tai',usd:n%17===0?.002:.01,spendClassification:n%17===0?'unknown':'derived',economicRequestId:'req-'+n,inputTokens:10,outputTokens:2};writes['ledger:'+r.id]=JSON.stringify(r);}
await idbAtomicUpdate(['fixture:seed'],()=>writes);
type R=TestRenderer.ReactTestRenderer;type N=TestRenderer.ReactTestInstance;const text=(n:N|string):string=>typeof n==='string'?n:n.children.map(text).join('');const settle=()=>act(async()=>{await new Promise(r=>setTimeout(r,220));});
await provesAsync({claim:['v6842.observatory_evidence','v6842.observatory_drilldown','v6842.provider_attribution'],id:'v6842.observatory.same_scope_chart_table_filters_and_receipt_identity',evidence:'production-mount',sourceRef:'FinancialObservatory → queryLedgerHistory persisted snapshot → chart/model/paged table; independent fixture sums'},async()=>{
 let r!:R;await act(async()=>{r=TestRenderer.create(<FinancialObservatory/>);});await settle();
 const rows=()=>r.root.findAll(n=>n.type==='tr'&&n.props['data-ledger-record']);assert.equal(rows().length,50);assert.match(text(r.root),/120 matching Ledger records/);assert.match(text(r.root),/≥/);assert.match(text(r.root),/Unknown/);assert.doesNotMatch(text(r.root),/Projected MTD|Monthly Target|Forecast end/);
 const first=rows().map(n=>n.props['data-ledger-record']);await act(async()=>r.root.findAll(n=>n.type==='button'&&text(n)==='Next')[0].props.onClick());await settle();const second=rows().map(n=>n.props['data-ledger-record']);assert.equal(second.length,50);assert.ok(second.every(id=>!first.includes(id)));
 await act(async()=>r.root.findAll(n=>n.type==='select'&&n.props['aria-label']==='Ledger provider')[0].props.onChange({target:{value:'openai'}}));await settle();assert.match(text(r.root),/60 matching Ledger records/);assert.ok(rows().every(n=>String(n.props['data-ledger-record']).slice(8)%2===1));
 const history=await queryLedgerHistory({provider:'openai',from:Date.now()-30*86400000,to:Date.now()});assert.equal(history.summary.count,60);const expected=Object.values(writes).map(v=>JSON.parse(v)).filter(v=>v.provider==='gpt').reduce((s,v)=>s+v.usd,0);assert.ok(Math.abs(history.summary.knownUsd-expected)<1e-9);assert.ok(Math.abs(history.summary.buckets.reduce((s,b)=>s+b.knownUsd,0)-expected)<1e-9);
 const button=rows()[0].findAll(n=>n.type==='button')[0];await act(async()=>button.props.onClick());assert.equal(r.root.findAll(n=>n.props['aria-label']==='Selected Ledger receipt').length,1);assert.match(text(r.root),/fixture-/);assert.match(text(r.root),/No retained request trace/);
 const before=await idbGetStrict('ledger:fixture-0');await act(async()=>r.unmount());assert.equal(await idbGetStrict('ledger:fixture-0'),before,'inspection never mutates receipt');
});
await provesAsync({claim:'v6842.observatory_evidence',id:'v6842.reconciliation.stream_and_array_preserve_exact_scope_semantics',evidence:'production-behavior',sourceRef:'Existing reconcileFinance authority → shared bounded financeReconciliationAccumulator'},async()=>{
 const rows=Object.values(writes).map(v=>JSON.parse(v));const from=now-120*3600000,to=now+1;saveFinanceSnapshot({provider:'openai',kind:'actual-spend',source:'owner-console',amountUsd:.5,periodStart:from,periodEnd:to,note:'Synthetic fixture'});
 const array=reconcileFinance(rows,'openai',from,to),acc=financeReconciliationAccumulator('openai',from,to);rows.forEach(row=>acc.add(row));assert.deepEqual(acc.result(),array);assert.equal(array.actual?.amountUsd,.5);assert.equal(array.unresolvedCalls,4);assert.notEqual(array.knownSubtotal,array.actual?.amountUsd,'provider actual remains separate');
});
await provesAsync({claim:'v6842.observatory_evidence',id:'v6842.observatory.signed_credits_keep_exact_amounts_without_invalid_share_graphs',evidence:'production-mount',sourceRef:'Historical signed Ledger record → Observatory capability labels and exact transaction explorer'},async()=>{
 await idbAtomicUpdate(['fixture:credit'],()=>({'ledger:credit':JSON.stringify({id:'credit',economicRequestId:'credit',at:Date.now()-1000,provider:'gpt',model:'model-a',space:'hub',usd:-.25,spendClassification:'derived'})}));
 let r!:R;await act(async()=>{r=TestRenderer.create(<FinancialObservatory/>);});await settle();assert.match(text(r.root),/Signed credit records are present/);assert.equal(r.root.findAll(n=>n.props['data-history-bucket']).length,0,'unsupported signed chart is unavailable, not drawn as zero');assert.ok(r.root.findAll(n=>n.type==='tr'&&n.props['data-ledger-record']==='credit').length===1);await act(async()=>r.unmount());
});
await provesAsync({claim:'v6842.observatory_evidence',id:'v6842.observatory.unattributed_model_units_are_unavailable',evidence:'production-mount',sourceRef:'Unknown model attribution never advertises comparable token totals'},async()=>{
 await idbAtomicUpdate(['fixture:unattributed'],()=>({'ledger:unattributed':JSON.stringify({id:'unattributed',at:Date.now()-1000,provider:'gpt',space:'hub',usd:.001,inputTokens:100,outputTokens:20,spendClassification:'derived'})}));
 let r!:R;await act(async()=>{r=TestRenderer.create(<FinancialObservatory/>);});await settle();
 const row=r.root.findAll(n=>n.type==='tr'&&n.findAll(c=>c.type==='button'&&c.props.className==='fo-model-name'&&text(c).includes('Unrecorded model')).length>0)[0];assert.ok(row);assert.equal(text(row.findAllByType('td')[4]),'—Model units unavailable');await act(async()=>r.unmount());
});
finishEvidenceSuite('v6.8.4.2 scoped Observatory chart/records/reconciliation · provider-free');
