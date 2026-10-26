import '../support/setup';
import {strict as assert} from 'node:assert';
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {PreviewPane} from '../../src/components/PreviewPane';
import {openPreview,closePreview} from '../../src/utils/preview';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
await provesAsync({claim:undefined as never,id:'v6854.lint.preview_parse_errors_and_formats_preserved',evidence:['production-mount','production-behavior'],sourceRef:'Actual PreviewPane CSV/JSON and malformed JSON after parser-only catch boundary repair'},async()=>{
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 try{
  await act(async()=>root.render(<PreviewPane/>));
  const show=async(name:string,text:string)=>{await act(async()=>openPreview({kind:'file',name,title:name,text}));};
  await show('fixture.csv','Name,Value\nAlpha,42');assert.equal(host.querySelectorAll('th').length,2);assert.match(host.textContent??'',/Alpha/);assert.match(host.textContent??'',/42/);
  await show('fixture.json','{"answer":42}');assert.doesNotMatch(host.textContent??'',/Invalid JSON/);assert.match(host.textContent??'',/answer/);
  await show('broken.json','{"incomplete":');assert.match(host.textContent??'',/Invalid JSON/);assert.match(host.textContent??'',/incomplete/);
 }finally{await act(async()=>{closePreview();root.unmount();});host.remove();}
});
finishEvidenceSuite('Parser boundary lint repair preserves real preview formats and invalid-source fallback');
