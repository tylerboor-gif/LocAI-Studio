import {economicSnapshot} from './durableBudget';
import {getJobs} from './hub';
import { idbGet } from './idb';
import { sha256Hex } from './sourceCapture';
import { fileBytes } from './executionFiles';
import { APP_VERSION } from '../types';
import { createZip } from './zip';
import { loadArtifactSnapshot } from './artifactSnapshots';
import { usedRuntimeCapabilities } from './runtimeCapabilityUsage';
import type { InteractiveArtifactRecord } from './interactiveArtifact';
export async function artifactPackage(record: InteractiveArtifactRecord): Promise<Blob> {
  const files = await loadArtifactSnapshot(record.id, record.revision);
  if (!files?.length) throw new Error('This revision has no durable pinned bytes.');
  const names = new Set<string>();
  for (const f of files) {
    if (!f.name || /(^\/|\\|(^|\/)\.\.(\/|$))/.test(f.name) || f.name === 'locai.artifact.json' || names.has(f.name)) throw new Error('Artifact package contains an unsafe or duplicate path.');
    names.add(f.name);
  }
  const metadata = { schemaVersion: 1, artifactId: record.id, revision: record.revision, title: record.title, entry: record.entry,
    exportedAt: new Date().toISOString(), appVersion: APP_VERSION, contentHash: record.contentHash, capabilities: usedRuntimeCapabilities(files), jobId: record.jobId, projectId: record.projectId, verifier: record.verifier, model: record.model, verification: record.verification, acceptance: record.acceptance, files: files.map(f => f.name) };
  const encode = (text: string) => new TextEncoder().encode(text);
  return createZip([...files.map(f => ({ name: f.name, data: fileBytes(f) })), { name: 'locai.artifact.json', data: encode(JSON.stringify(metadata, null, 2)) }]);
}

/** Package the exact document revision, never the mutable workspace. */
export async function executionArtifactPackage(artifactId: string, revision: number): Promise<Blob> {
  const raw = await idbGet(`artifact-manifest:${artifactId}:r${revision}`);
  const files = await loadArtifactSnapshot(artifactId, revision);
  if (typeof raw !== 'string' || !files?.length) throw new Error('Pinned execution revision is unavailable');
  const manifest = JSON.parse(raw) as { artifactId: string; revision: number; files: Array<{ name: string; sha256: string }> };
  if (manifest.artifactId !== artifactId || manifest.revision !== revision || files.length !== manifest.files.length) throw new Error('Artifact manifest identity mismatch');
  for (const file of files) if (manifest.files.find(f=>f.name===file.name)?.sha256 !== await sha256Hex(fileBytes(file))) throw new Error('Artifact bytes do not match the pinned manifest');
  return createZip([...files.map(f=>({name:f.name,data:fileBytes(f)})),{name:'locai.artifact.json',data:new TextEncoder().encode(JSON.stringify({...manifest,appVersion:APP_VERSION},null,2))}]);
}

/** One Hub package: current pinned revisions plus current outputs and lineage. */
export async function jobArtifactPackage(jobId:string,outputs:import('./executionFiles').ExecutionFile[],records:InteractiveArtifactRecord[],lineage:unknown[]):Promise<Blob> {
  const current=new Map<string,import('./executionFiles').ExecutionFile>();
  const refs=new Map<string,{id:string;revision:number}>();
  for(const f of outputs)if(f.artifactId)refs.set(f.artifactId,{id:f.artifactId,revision:f.artifactRevision??1});
  for(const ref of refs.values()){
    await executionArtifactPackage(ref.id,ref.revision); // Validate immutable manifest hashes.
    for(const file of (await loadArtifactSnapshot(ref.id,ref.revision))??[])current.set(file.name,file);
  }
  for(const record of records){
    await artifactPackage(record);
    for(const file of (await loadArtifactSnapshot(record.id,record.revision))??[])current.set(file.name,file);
  }
  // The current output authority decides collisions; stale snapshot-only copies never replace it.
  for(const file of outputs)current.set(file.name,file);
  if(!current.size)throw new Error('No current job outputs are available.');
  for(const name of current.keys())if(name==='locai.job.json')throw new Error('Reserved job manifest path');
  return createZip([...current.values()].map(f=>({name:f.name,data:fileBytes(f)})).concat([{name:'locai.job.json',data:new TextEncoder().encode(JSON.stringify({schemaVersion:1,jobId,acceptance:(()=>{const job=getJobs().find(j=>j.id===jobId);return {contract:job?.acceptanceContract,evidence:job?.acceptanceEvidence,exceptions:job?.acceptanceExceptions};})(),economics:(()=>{const job=getJobs().find(j=>j.id===jobId);return job?economicSnapshot({id:`hub:${jobId}:job`,ceilingUsd:job.settings.jobCeilingUsd,committedUsd:job.totalUsd}):undefined;})(),appVersion:APP_VERSION,artifacts:records.map(r=>({id:r.id,revision:r.revision,contentHash:r.contentHash})),executionRevisions:[...refs.values()],lineage,files:[...current.keys()]},null,2))}]));
}
