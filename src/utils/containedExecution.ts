import { healTool,healDiff } from './healClient';
import { sha256Hex } from './sourceCapture';
import { fileBytes, type ExecutionFile } from './executionFiles';
import type { HubJob, HubRole, HubTask } from './hub';
/** One full, fingerprint-checked reader for execution inputs and acceptance.
 * A bounded reviewer never substitutes a worker summary for unavailable source. */
export async function readContainedSourceFiles(jobId:string,options:{canWrite:boolean;taskId?:string;signal?:AbortSignal},limits:{maxBytes?:number;textOnly?:boolean}={}) {
  const listing=await healTool(jobId,'workspace_list',{},options);
  if(!listing.ok||listing.truncated||!Array.isArray(listing.files))throw new Error('Authorized contained workspace listing is incomplete');
  const items=listing.files as Array<{path:string;bytes:number}>;
  if(items.some(f=>typeof f.path!=='string'||!Number.isFinite(f.bytes)||f.bytes<0))throw new Error('Contained source listing contains invalid metadata');
  if(limits.maxBytes!=null&&items.reduce((n,f)=>n+f.bytes,0)>limits.maxBytes)throw new Error('Contained source exceeds the bounded acceptance envelope; decompose the approved review');
  const files:ExecutionFile[]=[],fingerprints=new Map<string,string>();let bytes=0;
  for(const item of items){
    options.signal?.throwIfAborted();
    const read=await healTool(jobId,'workspace_read',{path:item.path,from:1,to:1e9},options);
    if(!read.ok){if(!limits.textOnly&&/not a text|binary/i.test(String(read.error)))continue;throw new Error(`Contained source could not be read completely: ${item.path}`);}
    const text=String(read.text??'').split('\n').map(line=>line.replace(/^\s*\d+\t/,'')).join('\n');
    if(await sha256Hex(text)!==read.fingerprint)throw new Error(`Contained source is incomplete: ${item.path}`);
    bytes+=new TextEncoder().encode(text).length;
    if(limits.maxBytes!=null&&bytes>limits.maxBytes)throw new Error('Contained source exceeds the bounded acceptance envelope; decompose the approved review');
    fingerprints.set(item.path,String(read.fingerprint));files.push({name:item.path,text});
  }
  return {files:files.sort((a,b)=>a.name.localeCompare(b.name)),fingerprints};
}
export async function containedAcceptanceSnapshot(jobId:string,signal?:AbortSignal){
  const {files,fingerprints}=await readContainedSourceFiles(jobId,{canWrite:false,signal},{maxBytes:128000,textOnly:true});
  if(!files.length)throw new Error('The contained source is empty; no artifact content is available to grade');
  const diff=await healDiff(jobId);
  if(!diff.ok||!Array.isArray(diff.changes))throw new Error('Contained source diff is unavailable; acceptance cannot grade a worker summary');
  for(const change of diff.changes){
    if(change.kind==='deleted'?fingerprints.has(change.path):fingerprints.get(change.path)!==change.afterHash)throw new Error('Contained source changed during capture; recheck the final revision');
  }
  const changes=diff.changes.map(({path,kind,beforeHash,afterHash})=>({path,kind,beforeHash,afterHash}));
  const diffText=diff.changes.map(c=>c.diff||`${c.kind} ${c.path}`).join('\n');
  const fileHashes=[...fingerprints].sort(([a],[b])=>a.localeCompare(b)).map(([path,sha256])=>({path,sha256}));
  const fingerprint=await sha256Hex(JSON.stringify({fileHashes,changes}));
  return {files,changes,diffText,fingerprint,sourceEvidence:{authority:'contained-copy' as const,fingerprint,files:fileHashes,changes}};
}
/** Use the existing scoped read-before-write authority, never a live repository mount. */
export async function containedExecutionCopies(job: HubJob, role: HubRole, task: HubTask): Promise<{ files: ExecutionFile[]; importFiles: (files: ExecutionFile[]) => Promise<void> }> {
  const options = { canWrite: role.canWrite && job.codeJob?.mode === 'fix', taskId: task.id };
  if (!options.canWrite) throw new Error('This contained workspace is read-only for this role');
  const {files,fingerprints}=await readContainedSourceFiles(job.id,options);
  return { files, importFiles: async outputs => {
    // Validate every output before the first authorized write. Binary deliverables do not become source edits.
    const changes = await Promise.all(outputs.map(async file => ({ file, text: new TextDecoder('utf-8', { fatal: true }).decode(fileBytes(file)), hash: await sha256Hex(fileBytes(file)) })));
    for (const { file, text, hash } of changes) {
      if (fingerprints.get(file.name) === hash) continue;
      const written = await healTool(job.id, 'workspace_write', { path: file.name, content: text, expect_fingerprint: fingerprints.get(file.name) }, options);
      if (!written.ok) throw new Error(`Contained output refused: ${String(written.error ?? file.name)}`);
    }
  } };
}
