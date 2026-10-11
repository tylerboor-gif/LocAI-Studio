import { fileBytes, safeExecutionPath, validateExecutionFiles, type ExecutionFile } from './executionFiles';

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}
/** Read bounded ZIP32 members and validate their actual bytes, not only PK magic. */
export async function verifiedZipMembers(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50 && i + 22 + view.getUint16(i + 20, true) === bytes.length) { end = i; break; }
  }
  if (end < 0 || view.getUint16(end + 4, true) || view.getUint16(end + 6, true)) throw new Error('Invalid or multi-volume ZIP');
  const count = view.getUint16(end + 10, true), centralSize = view.getUint32(end + 12, true);
  let at = view.getUint32(end + 16, true), expanded = 0;
  if (count > 2000 || count !== view.getUint16(end + 8, true) || at + centralSize !== end) throw new Error('Incomplete ZIP directory');
  const members = new Map<string, Uint8Array>();
  for (let i = 0; i < count; i++) {
    if (at + 46 > end || view.getUint32(at, true) !== 0x02014b50) throw new Error('Invalid ZIP member');
    const flags = view.getUint16(at + 8, true), method = view.getUint16(at + 10, true);
    const checksum = view.getUint32(at + 16, true), compressed = view.getUint32(at + 20, true), size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true), extra = view.getUint16(at + 30, true), comment = view.getUint16(at + 32, true), local = view.getUint32(at + 42, true);
    if (flags & 1 || ![0, 8].includes(method) || size > 32 * 1024 * 1024 || (expanded += size) > 64 * 1024 * 1024) throw new Error('ZIP encryption, compression or expansion is not authorized');
    if (at + 46 + nameLength + extra + comment > end || local + 30 > bytes.length || view.getUint32(local, true) !== 0x04034b50) throw new Error('Truncated ZIP member');
    const name = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(at + 46, at + 46 + nameLength));
    const directory = name.endsWith('/'); safeExecutionPath(directory ? name.slice(0, -1) : name);
    if (members.has(name)) throw new Error('Duplicate ZIP member');
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    if (start + compressed > view.getUint32(end + 16, true)) throw new Error('ZIP data overlaps directory');
    const localName = new TextDecoder().decode(bytes.subarray(local + 30, local + 30 + view.getUint16(local + 26, true)));
    if (localName !== name || view.getUint16(local + 8, true) !== method) throw new Error('ZIP member identity mismatch');
    let data = bytes.slice(start, start + compressed);
    if (method === 8) {
      const reader = new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
      const chunks: Uint8Array[] = []; let length = 0;
      try {
        for (;;) { const part = await reader.read(); if (part.done) break; length += part.value.length; if (length > size) throw new Error('ZIP expansion exceeds declared size'); chunks.push(part.value); }
      } finally { await reader.cancel(); }
      data = new Uint8Array(length); let offset = 0; for (const chunk of chunks) { data.set(chunk, offset); offset += chunk.length; }
    }
    if (data.length !== size || crc32(data) !== checksum) throw new Error('ZIP member size/CRC mismatch');
    members.set(name, data); at += 46 + nameLength + extra + comment;
  }
  if (at !== end) throw new Error('ZIP directory contains undeclared entries');
  return members;
}
/** Structural verification before durable publication; interactive runtime declarations remain separate. */
export async function verifyExecutionOutputs(files: ExecutionFile[], required: string[] = []): Promise<void> {
  validateExecutionFiles(files, required);
  for (const file of files) {
    const ext = file.name.split('.').pop()?.toLowerCase(), bytes = fileBytes(file);
    if (ext === 'pdf') {
      const text = new TextDecoder('latin1').decode(bytes), match = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(text);
      const offset = match ? Number(match[1]) : -1;
      if (offset < 0 || offset >= bytes.length || !/^(xref\b|\d+\s+\d+\s+obj\b)/.test(text.slice(offset)) || !/\/Type\s*\/Catalog\b/.test(text) || !/\/Type\s*\/Pages\b/.test(text) || !/\/Type\s*\/Page\b/.test(text)) throw new Error(`Invalid PDF structure: ${file.name}`);
    }
    if (['zip', 'docx', 'xlsx', 'pptx'].includes(ext ?? '')) {
      const members = await verifiedZipMembers(bytes);
      if (ext !== 'zip') {
        const main = ext === 'docx' ? 'word/document.xml' : ext === 'xlsx' ? 'xl/workbook.xml' : 'ppt/presentation.xml';
        const root = ext === 'docx' ? 'document' : ext === 'xlsx' ? 'workbook' : 'presentation';
        if (!members.has('[Content_Types].xml') || !members.has('_rels/.rels') || !members.has(main)) throw new Error(`Incomplete Office document: ${file.name}`);
        const xml = new TextDecoder('utf-8', { fatal: true }).decode(members.get(main)!);
        if (!new RegExp(`<([A-Za-z_][\\w.-]*:)?${root}\\b`).test(xml) || !new RegExp(`</([A-Za-z_][\\w.-]*:)?${root}>`).test(xml)) throw new Error(`Invalid Office main document: ${file.name}`);
        if (ext === 'xlsx' && ![...members.keys()].some(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))) throw new Error('Workbook has no worksheet');
        if (ext === 'pptx' && ![...members.keys()].some(n => /^ppt\/slides\/slide\d+\.xml$/.test(n))) throw new Error('Presentation has no slide');
      }
    }
  }
}
