// ── Conversation export (v4.8) ───────────────────────────────────────────────
//
// Chat, Code, Projects and Roundtable transcripts out of the app in a form that
// survives it. Three formats, because they answer different questions:
//
//   markdown — for reading and pasting somewhere else. The default.
//   json     — evidence-preserving: every field in EVIDENCE_FIELDS survives export (v6.7.9.2 §15). It is
//              NOT a dump of opaque provider payloads; markdown/text are human transcripts and omit evidence.
//   text     — for pasting where markdown would be noise.
//
// WHAT IS DELIBERATELY NOT INCLUDED: API keys, obviously, but also inline image
// base64. A conversation with six attachments would otherwise produce a
// multi-megabyte file that no editor opens comfortably, and the images are in
// the Gallery already. Attachments are listed by name and size instead — the
// same honesty as the composer chips: state what is missing rather than
// pretending it is there.

export interface ExportMessage {
  researchTarget?: import('./researchTarget').ResearchTarget;
  requestedModel?:string;effectiveModel?:string;servedModel?:string;responseProvider?:string;
  role: string;
  content: string;
  timestamp?: number;
  speaker?: string;
  imageDataUri?: string;
  attachments?: Array<{ name: string; chars: number; state: string }>;
  toolEvents?: Array<{ tool: string; title: string; code?: string; output?: string; links?: string[] }>;
  /* v6.7.9.2 §15 (CP-09) — normalized conversational evidence promised by the JSON export. */
  turnId?: string; provider?: string; model?: string;
  workLog?: unknown[]; usage?: { inputTokens?: number; outputTokens?: number; cost?: number; receipt?: unknown };
  sourceReceipt?: unknown; sourceRefs?: unknown[];
  participation?: { status: string; reason?: string }; deliveryWarning?: string;
  producedFiles?: import('../types').ProducedFile[]; elapsedMs?: number;
  failure?: import('../components/ConversationFailure').StructuredConversationFailure;
}

/** The exact fields the evidence-preserving JSON export promises to keep (roundtrip-tested). */
export const EVIDENCE_FIELDS = ['researchTarget','requestedModel','effectiveModel','servedModel','responseProvider','role','content','timestamp','speaker','turnId','provider','model','toolEvents','workLog','usage','sourceReceipt','sourceRefs','participation','failure','deliveryWarning','producedFiles','elapsedMs'] as const;

/** One shared adapter from any persisted Project / Roundtable / Interact message to export evidence. */
export function exportMessageFrom(m: Record<string, any>): ExportMessage {
  const pick = (k: string) => (m[k] === undefined ? {} : { [k]: m[k] });
  return {
    ...pick('researchTarget'), role: m.role, content: m.content ?? '', ...pick('requestedModel'), ...pick('effectiveModel'), ...pick('servedModel'), ...pick('responseProvider'), ...(m.ts !== undefined ? { timestamp: m.ts } : pick('timestamp')),
    ...pick('speaker'), ...(m.turnId !== undefined ? pick('turnId') : m.id !== undefined ? { turnId: m.id } : {}), ...pick('provider'), ...pick('model'), ...pick('toolEvents'), ...pick('workLog'),
    ...(m.inputTokens !== undefined || m.outputTokens !== undefined || m.cost !== undefined || m.receipt !== undefined ? { usage: { inputTokens: m.inputTokens, outputTokens: m.outputTokens, cost: m.cost, receipt: m.receipt } } : {}),
    ...pick('sourceReceipt'), ...pick('sourceRefs'), ...pick('participation'), ...pick('failure'), ...pick('deliveryWarning'),
    ...(m.producedFiles ? { producedFiles: m.producedFiles.map((f: import('../types').ProducedFile) => ({ ...f })) } : {}), ...pick('elapsedMs'),
  };
}

export interface ExportBundle {
  title: string;
  /** 'Chat' | 'Code' | 'Project' | 'Roundtable' — what produced this. */
  surface: string;
  provider?: string;
  model?: string;
  systemPrompt?: string;
  messages: ExportMessage[];
}

export type ExportFormat = 'markdown' | 'json' | 'text';

function stamp(ts?: number): string {
  if (!ts) return '';
  try { return new Date(ts).toLocaleString(); } catch { return ''; }
}

function who(m: ExportMessage): string {
  if (m.speaker) return m.speaker;
  return m.role === 'user' ? 'You' : m.role === 'assistant' ? 'Assistant' : m.role;
}

/** v6.8.5.1 #61 — a seat that failed, was skipped or stopped early is said so in the readable formats
 *  too; an empty failed seat used to read as a bare "(empty)". Full detail stays in JSON. */
function seatNotes(m: ExportMessage): string[] {
  const notes: string[] = [];
  if(m.researchTarget)notes.push(`Research Target: ${m.researchTarget.packet.provider} / ${m.researchTarget.packet.model} · packet ${m.researchTarget.packet.id} · request ${m.researchTarget.requestId} (candidate research, not qualification)`);
  if (m.participation && m.participation.status !== 'completed') notes.push(`Seat ${m.participation.status}${m.participation.reason ? ` — ${m.participation.reason}` : ''}`);
  if (m.failure) notes.push(`Failure: ${m.failure.title}${m.failure.safeMessage ? ` — ${m.failure.safeMessage}` : ''}`);
  if (m.deliveryWarning) notes.push(`Delivery warning: ${m.deliveryWarning}`);
  return notes;
}

function toMarkdown(b: ExportBundle): string {
  const head = [
    `# ${b.title}`,
    '',
    `**${b.surface}**${b.provider ? ` · ${b.provider}` : ''}${b.model ? ` · ${b.model}` : ''}`,
    `Exported ${new Date().toLocaleString()} · ${b.messages.length} messages`,
    '',
  ];
  if (b.systemPrompt?.trim()) {
    head.push('> **System prompt**', ...b.systemPrompt.trim().split('\n').map(l => `> ${l}`), '');
  }
  head.push('---', '');

  const body = b.messages.map(m => {
    const parts = [`### ${who(m)}${m.timestamp ? `  \n*${stamp(m.timestamp)}*` : ''}`, ''];
    if (m.attachments?.length) {
      parts.push(
        m.attachments
          .map(a => `- 📎 ${a.name} (${a.chars.toLocaleString()} chars${a.state === 'full' ? '' : `, ${a.state}`})`)
          .join('\n'),
        '',
      );
    }
    if (m.imageDataUri) parts.push('*[image attached — see the Gallery]*', '');
    parts.push(m.content || '*(empty)*', '');
    const notes = seatNotes(m);
    if (notes.length) parts.push(...notes.map(n => `> ${n}`), '');
    for (const t of m.toolEvents ?? []) {
      parts.push(`<details><summary>${t.tool} — ${t.title}</summary>`, '');
      if (t.code) parts.push('```', t.code, '```', '');
      if (t.output) parts.push('```', t.output, '```', '');
      if (t.links?.length) parts.push(t.links.map((u, i) => `${i + 1}. ${u}`).join('\n'), '');
      parts.push('</details>', '');
    }
    return parts.join('\n');
  });

  return [...head, ...body].join('\n');
}

function toText(b: ExportBundle): string {
  const lines = [
    b.title,
    `${b.surface}${b.provider ? ` / ${b.provider}` : ''}${b.model ? ` / ${b.model}` : ''}`,
    `Exported ${new Date().toLocaleString()}`,
    '='.repeat(60),
    '',
  ];
  for (const m of b.messages) {
    lines.push(`${who(m).toUpperCase()}${m.timestamp ? `  (${stamp(m.timestamp)})` : ''}`);
    if (m.attachments?.length) {
      lines.push(...m.attachments.map(a => `  [file] ${a.name} — ${a.chars.toLocaleString()} chars, ${a.state}`));
    }
    if (m.imageDataUri) lines.push('  [image attached]');
    lines.push(m.content || '(empty)');
    lines.push(...seatNotes(m).map(n => `  [${n}]`), '');
  }
  return lines.join('\n');
}

/** Strips image bytes; keeps everything a re-import would need. */
function toJson(b: ExportBundle): string {
  return JSON.stringify({
    ...b,
    exportedAt: new Date().toISOString(),
    messages: b.messages.map(m => ({
      ...m,
      imageDataUri: m.imageDataUri ? '[image omitted from export — see the Gallery]' : undefined,
    })),
  }, null, 2);
}

export function renderExport(b: ExportBundle, format: ExportFormat): string {
  if (format === 'json') return toJson(b);
  if (format === 'text') return toText(b);
  return toMarkdown(b);
}

/** Filesystem-safe, and never empty — an untitled chat still gets a name. */
export function exportFilename(b: ExportBundle, format: ExportFormat): string {
  const ext = format === 'json' ? 'json' : format === 'text' ? 'txt' : 'md';
  const safe = (b.title || b.surface || 'conversation')
    .replace(/[^A-Za-z0-9 _-]/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'conversation';
  const d = new Date();
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return `${safe}_${day}.${ext}`;
}

/** Hands the file to the browser and returns its name; throws if the file could not be made. */
export function downloadConversation(b: ExportBundle, format: ExportFormat): string {
  const text = renderExport(b, format);
  const name = exportFilename(b, format);
  const mime = format === 'json' ? 'application/json' : 'text/plain';
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoked on the next tick: revoking synchronously can cancel the download
  // in Safari before it has read the blob.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return name;
}

/** v6.7.9.2 §14 (CP-08) — the raw "tool details" dump is compatibility for transcripts saved before
 *  structured events / work-log rows / turn identity existed. A new turn never qualifies, whatever
 *  words its prose contains. */
export function isLegacyToolTranscript(m: { role?: string; turnId?: string; toolEvents?: unknown[]; workLog?: unknown[] }, hasArtifacts: boolean): boolean {
  return m.role === 'assistant' && !m.turnId && !m.toolEvents?.length && !m.workLog?.length && hasArtifacts;
}
