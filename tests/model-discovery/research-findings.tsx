import '../support/setup';
import {GEMINI_RESEARCH_FORMAT,RESEARCH_TARGET_ID} from '../support/fixtures/reissue-iii/gemini-research-format';
import {strict as assert} from 'node:assert';
import {act} from 'react';
import TestRenderer from 'react-test-renderer';
import {ResearchEvidenceInspector} from '../../src/components/ResearchEvidenceInspector';
import {ResearchTargetPill} from '../../src/components/ResearchTargetPill';
import {learnAndIntegrate,packetFor} from '../../src/utils/modelDiscovery';
import {researchDraft,snapshotResearch,researchHubSeed} from '../../src/utils/researchTarget';
import {researchFindings} from '../../src/utils/researchFindings';
import {exportMessageFrom} from '../../src/utils/conversationExport';
import {proves,provesAsync,finishEvidenceSuite} from '../support/evidence';
const packet=learnAndIntegrate({provider:'kimi',model:'kimi-k3.1-owner-fixture',firstSeenAt:1});
const target=snapshotResearch(researchDraft(packet),'Research this exact target',{surface:'interact',conversation:'unchanged'});
const response=`# Research for ${packet.model}
| Field | Candidate value | Confidence / verification claim | Source |
| --- | --- | --- | --- |
| limits.context | 256K | Verified · high | https://example.com/official-context |
| modalities.input | text, image | Medium | https://example.com/modalities |
| pricing.input | $1 / million tokens | PASS | |
| tools.functionCalling | Supported | Verified | https://example.com/tools |

## Draft integration contract
\`\`\`json
{"model":"${packet.model}","provider":"kimi","facts":{"limits.maxOutput":{"value":"64K","confidence":"high","source":"https://example.com/output"}}}
\`\`\`
## Independent V&V (model narration)
PASS. This is not an actual LocAI verification receipt.`;
proves({claim:'models.qualification_packet',id:'v6854.ii.research.structured_proposals_not_authority',evidence:'production-behavior',sourceRef:'researchFindings deterministic table/labeled JSON projection with original immutable packet and evidence export'},()=>{
 const rows=researchFindings(target,response),get=(field:string)=>rows.find(r=>r.field===field)!;
 assert.equal(get('limits.context').value,'256K');assert.match(get('limits.context').claim!,/Verified/);assert.deepEqual(get('limits.context').sources,['https://example.com/official-context']);assert.equal(get('limits.maxOutput').value,'64K');assert.ok(get('pricing.input').issues.some(s=>s.includes('No associated source')));
 assert.equal(target.packet.facts['limits.context'].status,'unknown');assert.equal(packetFor('kimi',packet.model)!.state,'unqualified');
 const exportable=exportMessageFrom({role:'assistant',content:response,researchTarget:target}),reloaded=JSON.parse(JSON.stringify(exportable));assert.equal(reloaded.content,response);assert.deepEqual(reloaded.researchTarget,target);
 const file=researchHubSeed(target,{text:response,model:'gemini-fixture',incomplete:true}).files![0];assert.ok(typeof file!=='string');const evidence=JSON.parse(file.text);assert.deepEqual(evidence.target,target);assert.equal(evidence.result.text,response);assert.equal(evidence.result.status,'incomplete');
});
proves({claim:'models.qualification_packet',id:'v6854.ii.research.ambiguous_and_wrong_target_unresolved',evidence:'production-behavior',sourceRef:'Bounded parser never picks between conflicting values or borrows neighboring model IDs'},()=>{
 const conflicting=response.replace('| modalities.input', '| limits.context | 1M | PASS | https://example.com/conflict |\n| modalities.input');const row=researchFindings(target,conflicting).find(r=>r.field==='limits.context')!;assert.equal(row.value,undefined);assert.ok(row.issues.some(s=>s.includes('Conflicting')));assert.equal(row.evidence.length,2);
 for(const text of ['Maybe the context is huge.',response.replaceAll(packet.model,packet.model+'-next'),`# ${packet.model}\n## Candidate qualification\n\`\`\`json\n{ broken\n\`\`\``])assert.ok(researchFindings(target,text).every(r=>r.value===undefined));
 const seats=`Research: ${packet.model}\n| Model ID | Field | Value | Source |\n| --- | --- | --- | --- |\n| neighboring-model | limits.context | 1M | https://example.com/neighbor |\n| ${packet.model} | limits.context | 128K | https://example.com/target |`;
 assert.equal(researchFindings(target,seats).find(r=>r.field==='limits.context')!.value,'128K');

 const neighbor=`Target: ${packet.model}\n## Model: neighboring-model-2\n| Field | Value |\n| --- | --- |\n| limits.context | 2M |`;
 assert.equal(researchFindings(target,neighbor).find(r=>r.field==='limits.context')!.value,undefined);
 const known=snapshotResearch({...researchDraft(packet),packet:{...packet,facts:{...packet.facts,'limits.context':{status:'known',value:'128K',source:'owner verified',asOf:'2026-10-25'}}}},'Research',{surface:'interact',conversation:'fixture'});
 assert.ok(researchFindings(known,response).find(r=>r.field==='limits.context')!.issues.some(s=>s.includes('Differs from the canonical')));assert.equal(known.packet.facts['limits.context'].value,'128K');
 assert.ok(researchFindings(target,'x'.repeat(170000)).every(r=>r.value===undefined));
});
await provesAsync({claim:'models.qualification_packet',id:'v6854.ii.research.real_inspector_findings_first_raw_collapsed',evidence:['production-mount','production-behavior'],sourceRef:'Production compact ResearchTargetPill → separate full inspector; original raw reply and packet unchanged'},async()=>{
 let r!:TestRenderer.ReactTestRenderer;await act(async()=>{r=TestRenderer.create(<ResearchTargetPill target={target} result={{text:response,provider:'gemini',model:'gemini-research-fixture',incomplete:true}}/>);});
 try{await act(async()=>r.root.findByProps({className:'research-target-pill'}).props.onClick());const json=JSON.stringify(r.toJSON());assert.match(json,/candidate findings/);assert.equal(r.root.findAllByType('pre').length,0);assert.match(json,/256K/);assert.match(json,/Requires verification/);assert.match(json,/not independently verified/);assert.match(json,/Incomplete research/);assert.equal(r.root.findAllByType(ResearchEvidenceInspector).length,0);const view=r.root.findAllByType('button').find(n=>n.children.join('')==='View full research evidence')!;assert.ok(view);await act(async()=>view.props.onClick());const inspector=r.root.findByType(ResearchEvidenceInspector);assert.equal(inspector.props.result.text,response);assert.deepEqual(inspector.props.target,target);assert.equal(r.root.findAllByProps({className:'research-target-popover'}).length,0);const raw=r.root.findByProps({className:'research-raw-choice'}).findByType('input');await act(async()=>raw.props.onChange({target:{checked:true}}));assert.equal(r.root.findByProps({'data-research-raw-reply':true}).children.join(''),response);}finally{await act(async()=>r.unmount());}
});
proves({claim:'models.qualification_packet',id:'v6854.iii.research.owner_header_format',evidence:'production-behavior',sourceRef:'Reconstructed owner-described Gemini evidence table format; raw owner response unavailable'},()=>{
 const p=learnAndIntegrate({provider:'kimi',model:RESEARCH_TARGET_ID,firstSeenAt:1}),t=snapshotResearch(researchDraft(p),'Research',{surface:'interact',conversation:'fixture'});
 const findings=researchFindings(t,GEMINI_RESEARCH_FORMAT);assert.equal(findings.find(f=>f.field==='limits.context')!.value,'1,048,576 tokens');assert.equal(findings.find(f=>f.field==='tools.functionCalling')!.value,'Supported');assert.ok(findings.filter(f=>f.value).length>=6);assert.equal(t.packet.facts['limits.context'].status,'unknown');
});
finishEvidenceSuite('Returned Research Target candidate values and preserved canonical/raw evidence; no independent verification inferred');
