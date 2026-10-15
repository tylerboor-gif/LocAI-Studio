import '../support/setup';
import { strict as assert } from 'node:assert';
import { idbAtomicUpdate, idbGetStrict, idbKeys } from '../../src/utils/idb';
import { queryLedgerHistory, readLedgerHotTail } from '../../src/utils/ledgerHistory';
import { ensureLedgerLoaded, getLedger, projectLedgerReceipt, flushLedgerProjections, subscribeLedger, type LedgerRow } from '../../src/utils/ledger';
import { ensureTelemetryLoaded, getExecutions, subscribeTelemetry } from '../../src/utils/telemetry';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
globalThis.fetch = async () => { throw Error('No provider or network allowed'); };
const origin = Date.UTC(2026, 0, 1), money = (n: number) => Math.round(n * 1e9) / 1e9;
let populated = 0;
async function populate(n: number) {
  const writes: Record<string, string> = {};
  for (let i = populated; i < n; i++) {
    const id = i === 0 ? 'economic-replay-old' : i % 2 ? `economic-req-${i}` : `timestamp-${i}`;
    const row: LedgerRow = { id, at: origin + Math.floor(i / 2), space: i % 3 ? 'hub' : 'tai', provider: i % 2 ? 'gpt' : 'openai', model: 'fixture-model', usd: i === 0 ? 1 : .001, spendClassification: i === 1 ? 'unknown' : 'derived', economicRequestId: i === 0 ? 'replay-old' : 'req-'+i, inputTokens: 10, outputTokens: 2, note: 'Original retained receipt', billing: { pricingConfidence: i === 1 ? 'unknown' : 'derived', knownSubtotalUsd: i === 0 ? 1 : .001 } };
    writes['ledger:'+id] = JSON.stringify(row);
    writes['telemetry:exec:'+id] = JSON.stringify({ id, at: row.at, surface: row.space, provider: 'openai', model: row.model, usd: row.usd, spendClassification: row.spendClassification });
  }
  await idbAtomicUpdate(['fixture:ledger-seed'], () => writes); populated = n;
}
await provesAsync({claim:'v6842.ledger_history',id:'v6842.history.bounded_chronological_paging_and_complete_scope',evidence:'production-behavior',sourceRef:'idbVisitPrefixStrict → queryLedgerHistory / readLedgerHotTail; real fake-indexeddb transactions, mixed key order and equal timestamps'},async()=>{
  assert.equal((await queryLedgerHistory()).summary.count,0);
  for(const size of [1,3999,4000,4001,6000]){
    await populate(size);const page=await queryLedgerHistory({}, {limit:37});
    assert.equal(page.summary.count,size);assert.equal(page.scanned,size);assert.equal(page.complete,true);assert.ok(page.rows.length<=37);
    assert.equal(money(page.summary.knownUsd),money(1+(size-1)*.001));assert.equal(page.summary.unknown,size>1?1:0,'Unknown exposure stays distinct from known contribution');
    const tail=await readLedgerHotTail();assert.equal(tail.length,Math.min(size,4000));assert.equal(tail.at(-1)!.at,origin+Math.floor((size-1)/2));
    if(size>4000)assert.ok(tail.every(r=>r.at>=origin+Math.floor((size-4000)/2)),'hot window is chronological, not lexical');
  }
  const oldest=await queryLedgerHistory({order:'oldest'},{limit:1});assert.equal(oldest.rows[0].id,'economic-replay-old','oldest-first is a globally ordered page, not a reversed recent page');
  const filter={from:origin+2800,to:origin+3000,provider:'gpt'};let cursor=null,ids:string[]=[];
  do{const p=await queryLedgerHistory(filter,{limit:53,cursor});assert.equal(p.summary.count,400);ids.push(...p.rows.map(r=>r.storageKey));cursor=p.nextCursor;}while(cursor);
  assert.equal(ids.length,400);assert.equal(new Set(ids).size,400,'ties do not duplicate/skip across pages');
  const p=await queryLedgerHistory(filter,{limit:1});await assert.rejects(()=>queryLedgerHistory({space:'tai'},{cursor:p.nextCursor}),/cursor does not match/);
  const hub=await queryLedgerHistory({space:'hub'});assert.equal(hub.summary.count,4000);assert.equal(hub.summary.providers.length,1,'provider aliases normalize before attribution');
});
await provesAsync({claim:'v6842.ledger_projection',id:'v6842.history.evicted_receipt_noop_and_causal_late_actual',evidence:'production-behavior',sourceRef:'projectLedgerReceipt strict atomic compare; original revision retained; telemetry and hot-window no-op'},async()=>{
  await ensureLedgerLoaded();await ensureTelemetryLoaded();assert.equal(getLedger().length,4000);assert.ok(!getLedger().some(r=>r.economicRequestId==='replay-old'));assert.ok(!getExecutions().some(r=>r.id==='economic-replay-old'));
  const key='ledger:economic-replay-old',raw=String(await idbGetStrict(key)),old=JSON.parse(raw) as LedgerRow;let ledgerEmits=0,executionEmits=0;
  const off=subscribeLedger(()=>ledgerEmits++),offE=subscribeTelemetry(()=>executionEmits++);
  const input={...old,economicRequestId:'replay-old',at:Date.now()};
  for(let i=0;i<10;i++)await projectLedgerReceipt(input);await flushLedgerProjections();
  assert.equal(await idbGetStrict(key),raw,'replay retains exact original bytes and timestamp');assert.equal(ledgerEmits,0);assert.equal(executionEmits,0);assert.equal((await idbKeys('ledger:')).length,6000);assert.equal((await idbKeys('telemetry:exec:')).length,6000);
  const actual={...input,usd:1.5,spendClassification:'measured' as const,billing:{knownSubtotalUsd:1.5,pricingConfidence:'actual' as const,reconciliationStatus:'provider-actual' as const}};
  await projectLedgerReceipt(actual);await flushLedgerProjections();const corrected=JSON.parse(String(await idbGetStrict(key))) as LedgerRow;
  assert.equal(corrected.at,old.at);assert.equal(corrected.usd,1.5);assert.equal(corrected.receiptRevision,1,'one causal revision for the actual correction');assert.equal(await idbGetStrict(corrected.previousReceiptRef!),raw,'exact original preserved before correction');assert.equal(ledgerEmits,1,'one Ledger publish for the actual correction');assert.equal(executionEmits,1,'one execution publish for the actual correction');
  for(let i=0;i<10;i++)await projectLedgerReceipt(actual);await projectLedgerReceipt(input);await flushLedgerProjections();
  assert.equal(ledgerEmits,1,'replay and downgrade do not re-publish Ledger');assert.equal(executionEmits,1,'replay and downgrade do not re-publish execution');assert.equal(JSON.parse(String(await idbGetStrict(key))).usd,1.5,'lower confidence replay cannot devalue actual');
  const summary=(await queryLedgerHistory()).summary;assert.equal(summary.count,6000);assert.equal(money(summary.knownUsd),money(1.5+5999*.001));assert.equal((await idbKeys('ledger-revision:')).length,1,'one immutable old-receipt archive');
  off();offE();
});
await provesAsync({claim:'v6842.ledger_history',id:'v6842.history.signed_legacy_amounts_are_not_zeroed',evidence:'production-behavior',sourceRef:'Persisted legacy signed Ledger row → bounded historical query'},async()=>{const row={id:'legacy-credit',economicRequestId:'legacy-credit',at:origin,space:'hub',provider:'gpt',usd:-.25,spendClassification:'derived'};await idbAtomicUpdate(['fixture:credit'],()=>({'ledger:legacy-credit':JSON.stringify(row)}));const page=await queryLedgerHistory({requestId:'legacy-credit'});assert.equal(page.summary.knownUsd,-.25);assert.equal(page.summary.signedCredits,1);assert.equal(page.summary.unknown,0);});
finishEvidenceSuite('v6.8.4.2 bounded historical Ledger read and replay identity · no owner data/provider calls');
