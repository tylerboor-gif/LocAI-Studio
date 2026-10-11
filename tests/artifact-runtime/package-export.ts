import '../support/setup';
import { strict as assert } from 'node:assert';
import AdmZip from 'adm-zip';
import { pinArtifactSnapshot } from '../../src/utils/artifactSnapshots';
import { artifactPackage } from '../../src/utils/artifactPackage';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
await provesAsync({claim: 'artifact.package',id:'artifact.export.pinned_bytes_and_safe_metadata',evidence:['production-behavior','artifact'],sourceRef:'artifactPackage → loadArtifactSnapshot → createZip'}, async()=>{
 const record={id:'exported',revision:1,title:'Pinned test',entry:'index.html',model:'grok-4.7',verification:'pass',acceptance:'candidate',contentHash:'test-hash',jobId:'j',projectId:'p',privateKey:'DO-NOT-EXPORT',reasoning:'PRIVATE'} as never;
 await pinArtifactSnapshot('exported',1,[{name:'index.html',text:'<p>r1</p>'},{name:'app.js',text:'console.log("r1")'}]);
 await pinArtifactSnapshot('exported',2,[{name:'index.html',text:'<p>r2</p>'}]);
 const blob=await artifactPackage(record); const zip=new AdmZip(Buffer.from(await blob.arrayBuffer()));
 assert.deepEqual(zip.getEntries().map(e=>e.entryName).sort(),['app.js','index.html','locai.artifact.json']);
 assert.equal(zip.readAsText('index.html'),'<p>r1</p>'); const meta=zip.readAsText('locai.artifact.json');
 assert.doesNotMatch(meta,/DO-NOT-EXPORT|PRIVATE|privateKey|reasoning/); assert.equal(JSON.parse(meta).revision,1);
 await assert.rejects(()=>artifactPackage({...record as object,id:'absent'} as never),/pinned bytes/);
});
finishEvidenceSuite('Artifact package export');
