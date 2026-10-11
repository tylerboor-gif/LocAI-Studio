import { verifyExecutionOutputs } from './executionVerification';
import { sha256Hex } from './sourceCapture';
import { binaryFile, fileBytes, type ExecutionFile } from './executionFiles';
import { pinArtifactSnapshot } from './artifactSnapshots';
import { idbGet, idbPutStrict } from './idb';
import type { ProjectFile, ProjectArtifact } from './projectChat';
/** Raw document assets, not extracted prose, are mounted for capable runtimes. */
export async function executionInputs(files: ProjectFile[]): Promise<ExecutionFile[]> {
  return Promise.all(files.map(async file => {
    if (file.encoding === 'base64') return { name: file.name, text: '', encoding: file.encoding, dataBase64: file.dataBase64, mimeType: file.mimeType ?? file.mime };
    const raw = file.rawKey ? await idbGet(file.rawKey) : null;
    if (raw instanceof Blob) { const bytes=new Uint8Array(await raw.arrayBuffer()); const mime=file.mime ?? raw.type; return /^(text\/|application\/(json|javascript|xml))/.test(mime) ? { name:file.name,text:new TextDecoder('utf-8',{fatal:true}).decode(bytes),mimeType:mime } : binaryFile(file.name,bytes,mime); }
    return { name: file.name, text: file.text };
  }));
}
/** Pinned identity precedes publication; never claim delivery from RAM alone. */
export async function pinExecutionOutputs(scopeId: string, files: ExecutionFile[], required: string[] = []): Promise<string> {
  await verifyExecutionOutputs(files,required);
  for (const file of files) if (file.encoding === 'base64') {
    const asset=file as ExecutionFile & {id?:string;rawKey?:string}; asset.id=`execution-asset-${await sha256Hex(`${scopeId}/${file.name}`)}-${(await sha256Hex(fileBytes(file))).slice(0,16)}`;asset.rawKey=`project-source:${asset.id}`;
    await idbPutStrict(asset.rawKey,new Blob([fileBytes(file) as Uint8Array<ArrayBuffer>],{type:file.mimeType}));
  }
  const id = `execution-${scopeId}-${(await sha256Hex(JSON.stringify(await Promise.all(files.map(async f=>[f.name,await sha256Hex(fileBytes(f))]))))).slice(0,24)}`;
  const manifest = { schemaVersion: 1, artifactId: id, revision: 1, required, files: await Promise.all(files.map(async file => ({ name: file.name, mimeType: file.mimeType, bytes: fileBytes(file).length, sha256: await sha256Hex(fileBytes(file)) }))) };
  await idbPutStrict(`artifact-manifest:${id}:r1`, JSON.stringify(manifest));
  for (const file of files) { file.artifactId = id; file.artifactRevision = 1; }
  if (!await pinArtifactSnapshot(id,1,files)) throw new Error('Execution deliverables could not be durably pinned');
  return id;
}
export function mergeExecutionOutputs(previous: ProjectFile[], files: ExecutionFile[]): ProjectFile[] {
  const next = [...previous];
  for (const file of files) {
    const i = next.findIndex(f => f.name === file.name), old = next[i];
    if (old && old.text === file.text && old.encoding === file.encoding && old.dataBase64 === file.dataBase64) continue;
    const updated: ProjectFile = { ...old, ...file, id: old?.id ?? (file as ProjectFile).id ?? crypto.randomUUID(), bytes: fileBytes(file).length, source: 'model', addedAt: Date.now(), revisions: old ? [{ text: old.text, at: Date.now(), by: 'Execution environment' }, ...(old.revisions ?? [])].slice(0,20) : [] };
    if (i >= 0) next[i] = updated; else next.push(updated);
  }
  return next;
}

/** Reuses the existing file-artifact registry; the provider environment never owns a result. */
export function executionArtifactReferences(projectId: string, files: ExecutionFile[], chatId?: string): ProjectArtifact[] {
  return files.filter(f=>f.artifactId).map(file=>({id:crypto.randomUUID(),kind:'file',ref:`project-file:${projectId}/${file.name}`,title:file.name,createdAt:Date.now(),chatId,executionRevision:{artifactId:file.artifactId!,revision:file.artifactRevision??1},note:'Verified structural execution output; immutable bytes pinned. Owner acceptance is separate.'}));
}
