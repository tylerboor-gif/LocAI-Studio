import { executionArtifactPackage } from '../../src/utils/artifactPackage';
import { readZip } from '../../src/utils/archiveExport';
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createZip } from '../../src/utils/zip';
import { binaryFile, fileBytes } from '../../src/utils/executionFiles';
import { verifyExecutionOutputs } from '../../src/utils/executionVerification';
import { pinExecutionOutputs } from '../../src/utils/executionImport';
import { loadArtifactSnapshot } from '../../src/utils/artifactSnapshots';
import { idbGet } from '../../src/utils/idb';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const encode = (s:string) => new TextEncoder().encode(s);
await provesAsync({claim:'artifact.execution_binary_roundtrip',id:'execution.document_byte_roundtrip',evidence:'production-behavior',sourceRef:'verifyExecutionOutputs → pinExecutionOutputs → immutable snapshot and manifest'},async()=>{
  const files=[];
  for(const [ext,main,xml,extra] of [
    ['docx','word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Resume</w:t></w:r></w:p></w:body></w:document>',null],
    ['xlsx','xl/workbook.xml','<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheets><sheet name="Resume" sheetId="1"/></sheets></workbook>','xl/worksheets/sheet1.xml'],
    ['pptx','ppt/presentation.xml','<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldIdLst><p:sldId id="256"/></p:sldIdLst></p:presentation>','ppt/slides/slide1.xml'],
    ['zip','resume.txt','Resume',null],
  ] as const){
    const entries=[{name:main,data:encode(xml)}];
    if(ext!=='zip')entries.push({name:'[Content_Types].xml',data:encode('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>')},{name:'_rels/.rels',data:encode('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>')});
    if(extra)entries.push({name:extra,data:encode(ext==='xlsx'?'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData/></worksheet>':'<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree/></p:cSld></p:sld>')});
    files.push(binaryFile(`resume.${ext}`,new Uint8Array(await createZip(entries).arrayBuffer())));
  }
  files.push({name:'source.txt',text:'Authorized source'});
  await verifyExecutionOutputs(files,files.map(f=>f.name));
  const id=await pinExecutionOutputs('document-fixture',files,files.map(f=>f.name));
  const pinned=(await loadArtifactSnapshot(id,1))!;
  assert.equal(pinned.length,5);
  for(let i=0;i<files.length;i++)assert.deepEqual(fileBytes(pinned[i]),fileBytes(files[i]));
  const manifest=JSON.parse(await idbGet(`artifact-manifest:${id}:r1`) as string);assert.equal(manifest.files.length,5);assert.match(manifest.files[0].sha256,/^[a-f0-9]{64}$/);
  const damaged=fileBytes(files[3]).slice();damaged[40]^=1;
  await assert.rejects(()=>verifyExecutionOutputs([binaryFile('broken.zip',damaged)]));
  await assert.rejects(()=>verifyExecutionOutputs(files,['missing.pdf']),/Required execution output missing/);
  const packaged=await executionArtifactPackage(id,1);const entries=await readZip(packaged);assert.ok(entries.some(f=>f.name==='locai.artifact.json'));
  files[0].dataBase64='';assert.notEqual(pinned[0].dataBase64,'','live mutation cannot alter pinned bytes');
});
finishEvidenceSuite('Execution binary imports · $0');
