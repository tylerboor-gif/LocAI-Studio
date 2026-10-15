import '../support/setup';
import { strict as assert } from 'node:assert';
import { exactGeminiTextRates,exactTextPrice } from '../../src/utils/exactPricing';
import { exactPriceRecord,exactPriceRecords } from '../../src/utils/pricingRegistry';
import { profileFor } from '../../src/utils/modelProfile';
import { publishedTextPrices } from '../../src/utils/pricingProvenance';
import { normalizeUsage,settleUsage,estimateInteractionsUsd } from '../../src/utils/geminiInteractionsEngine';
import { proves,finishEvidenceSuite } from '../support/evidence';
const M='gemini-4-argon';
proves({claim:['pricing.single_authority','pricing.gemini_intro_boundary','v6841.argon_economics'],id:'argon.dated_rates_registry_profile_settlement_cache_truth',evidence:'production-behavior',sourceRef:'Canonical Gemini dated table → exact resolver / registry / profile / usage settlement'},()=>{
  for(const [date,input,output,cache] of [['2026-10-15',2,10,.1],['2026-11-30',2,10,.1],['2026-12-01',4,20,.2],['2027-01-01',4,20,.2]] as const){
    const r=exactGeminiTextRates(M,date)!;assert.deepEqual([r.input,r.output,r.cache],[input,output,cache]);
    const p=exactTextPrice('gemini',M,{date})!,g=exactPriceRecord('gemini',M,'text-tokens',date)!;
    assert.deepEqual([p.input,p.output,p.cachedInput],[input,output,cache]);assert.deepEqual([g.input,g.output,g.cachedInput],[input,output,cache]);assert.equal(g.checkedAt,'2026-10-15');assert.match(g.note!,/implicit-cache hits only/);
    const published=publishedTextPrices([{provider:'gemini',model:M}],Date.parse(date+'T12:00:00Z'))[0];assert.deepEqual([published.inputPerM,published.outputPerM],[input,output]);assert.equal(published.source.asOf,'2026-10-15');
    const u=normalizeUsage({total_input_tokens:100,total_cached_tokens:25,total_output_tokens:10,total_thought_tokens:5});
    const receipt=settleUsage(M,u,{date});assert.ok(Math.abs(receipt.usd!-((100-u.cachedInputTokens)*input+u.cachedInputTokens*cache+u.billedOutputTokens*output)/1e6)<1e-12);assert.equal(receipt.pricingAsOf,date);assert.match(receipt.source!,/thinking/);
  }
  assert.equal(exactTextPrice('gemini',M,{date:'2026-09-30'}),null,'new evidence is never retroactively applied to frozen historical dates');
  assert.equal(exactPriceRecords('2026-09-30').some(r=>r.model===M),false);
  assert.equal(publishedTextPrices([{provider:'gemini',model:M}],Date.parse('2026-09-30T12:00:00Z'))[0].status,'unknown');
  assert.deepEqual([profileFor('gemini',M)!.pricing.inputPerMTok,profileFor('gemini',M)!.pricing.outputPerMTok],[exactTextPrice('gemini',M)!.input,exactTextPrice('gemini',M)!.output]);
  const pdf=estimateInteractionsUsd(M,[{type:'user_input',content:[{type:'document',uri:'https://example.invalid/fixture.pdf'}]}],100);assert.ok(pdf.kind==='partial-estimate' && pdf.unknownComponents.some(c=>c.includes('document')),'unmeasured document tokens remain Unknown, never zero-cost input');
});
finishEvidenceSuite('Exact published Argon rates and deterministic settlement; no entitlement or provider invoice acceptance');
