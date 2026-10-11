/** Provider workbenches are copies. These bytes, imported locally, are authority. */
export interface ExecutionFile { id?: string; rawKey?: string; artifactId?: string; artifactRevision?: number; name: string; text: string; encoding?: 'base64'; dataBase64?: string; mimeType?: string; }
export function safeExecutionPath(name: string): string {
  if (!name || name.length > 512 || /[\\\x00-\x1f]/.test(name) || name.startsWith('/') || /^[a-z]:/i.test(name) || name.split('/').some(p => !p || p === '.' || p === '..')) throw new Error(`Unsafe execution file path: ${name}`);
  return name;
}
export function fileBytes(file: ExecutionFile): Uint8Array {
  if (file.encoding !== 'base64') return new TextEncoder().encode(file.text);
  const binary = atob(file.dataBase64 ?? file.text); return Uint8Array.from(binary, c => c.charCodeAt(0));
}
export function binaryFile(name: string, bytes: Uint8Array, mimeType = 'application/octet-stream'): ExecutionFile {
  safeExecutionPath(name); let encoded = '';
  for (let i = 0; i < bytes.length; i += 16384) encoded += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return { name, text: '', dataBase64: btoa(encoded), encoding: 'base64', mimeType };
}
export function validateExecutionFiles(files: ExecutionFile[], required: string[] = []): void {
  const names = new Set<string>();
  for (const file of files) {
    safeExecutionPath(file.name); if (names.has(file.name)) throw new Error(`Duplicate execution output: ${file.name}`); names.add(file.name);
    const bytes = fileBytes(file); if (bytes.length > 32 * 1024 * 1024) throw new Error('Execution output exceeds the 32 MiB file limit');
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (['pdf','docx','xlsx','pptx','zip'].includes(ext ?? '') && file.encoding !== 'base64') throw new Error(`Binary deliverable represented as text: ${file.name}`);
    if (ext === 'pdf' && (new TextDecoder().decode(bytes.subarray(0,5)) !== '%PDF-' || !new TextDecoder().decode(bytes.subarray(Math.max(0,bytes.length-1024))).includes('%%EOF'))) throw new Error(`Invalid PDF output: ${file.name}`);
    if (['docx','xlsx','pptx','zip'].includes(ext ?? '') && !(bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3 && bytes[3] === 4)) throw new Error(`Invalid ZIP/Office output: ${file.name}`);
    const expected = ext === 'pdf' ? 'application/pdf' : ext === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : ext === 'xlsx' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : ext === 'pptx' ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation' : ext === 'zip' ? 'application/zip' : undefined;
    if (expected && file.mimeType && file.mimeType !== expected && file.mimeType !== 'application/octet-stream') throw new Error(`MIME mismatch for ${file.name}`);
  }
  for (const name of required) if (!names.has(safeExecutionPath(name))) throw new Error(`Required execution output missing: ${name}`);
}

/** Egress filename is disposable provider metadata. Canonical paths never change. */
export async function executionUploadName(canonicalPath:string):Promise<string> {
 safeExecutionPath(canonicalPath);
 const {sha256Hex}=await import('./sourceCapture');const hash=(await sha256Hex(canonicalPath)).slice(0,12);
 const leaf=canonicalPath.split('/').pop()!;const dot=leaf.lastIndexOf('.');const ext=dot>0?leaf.slice(dot).replace(/[^A-Za-z0-9.]/g,'').slice(0,16):'';
 const stem=(dot>0?leaf.slice(0,dot):leaf).normalize('NFKD').replace(/[^A-Za-z0-9_-]/g,'_').replace(/^_+|_+$/g,'').slice(0,90)||'file';
 return `${stem}_${hash}${ext}`;
}
export interface ExecutionUploadMapping {canonicalPath:string;providerFilename:string;providerFileId:string;mountPath:string}
