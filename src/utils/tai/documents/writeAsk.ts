// ── documents/writeAsk.ts (v6.8.8.9 session 4, Gate D2) — writing documents is off: asked for once, at the moment ──────────
// Ty's first try (12-14): "Make the 2nd bullet point of the attached document shorter." was refused DOCUMENTS_WRITE_OFF (no
// folder approved for documents) and nothing told him what to turn on. Now, when a write is refused for that, LocAI says what
// is needed in one line and shows one card: approve this folder for documents. His yes arms the same standing consent
// "Your documents" in Abilities arms (`documents-write`, scoped to that one folder; Abilities shows it On with 1 folder) and
// the same edit runs, without his asking again. His no writes nothing. The card names the folder and the file; approving it
// is bound to that folder only (house rule 2).
import { requestToolApproval } from '../../toolApproval';
import { nativeConsent, nativeConsentArm } from '../nativeClient';
import { setCapabilitySwitch } from '../shortcutPrefs';
import { PERSONA_RECORD } from '../personaRecord';
import { folderToApprove, DOCUMENTS_FOLDER_REVIEW_TOOL, DOCUMENT_NEW_COPY_TOOL, DOCUMENT_PDF_COPY_TOOL, newCopyName, pdfCopyName, type DocumentInPlay } from './inPlay';
export { DOCUMENTS_FOLDER_REVIEW_TOOL };

/** The Abilities card the yes turns on (capabilities/declared.ts) and its ledger consent (scripts/tai-native/consent.mjs). */
export const DOCUMENTS_CAPABILITY = 'files.documents';
export const DOCUMENTS_CONSENT = 'documents-write';

/** His save folder, if he approved one (the `save-folder` consent's scope), or null. */
export async function saveFolderNow(): Promise<string | null> {
  try { const l = await nativeConsent(); const f = l.capabilities?.find(c => c.id === 'save-folder'); return (f?.scopes ?? [])[0] ?? null; } catch { return null; }
}
/** The folder the card offers for this document (inPlay.ts folderToApprove), or null when none is known. */
export async function documentsFolderFor(doc: DocumentInPlay | null): Promise<string | null> { return folderToApprove(doc, doc?.source === 'attached' || !doc ? await saveFolderNow() : null); }
export interface FolderAnswer { approved: boolean; folder: string | null; /** why the yes could not turn it on */ failed?: string }
/** The card, and on yes the consent armed for that one folder. Never throws. */
export async function askDocumentsFolder(o: { doc: DocumentInPlay | null; op: 'edit' | 'create' | 'export'; signal?: AbortSignal; folder?: string | null }): Promise<FolderAnswer> {
  const folder = o.folder !== undefined ? o.folder : await documentsFolderFor(o.doc);
  const args: Record<string, unknown> = { folder: folder ?? '', ...(o.doc ? { file: o.doc.name } : {}), op: o.op };
  const answer = await requestToolApproval({ name: DOCUMENTS_FOLDER_REVIEW_TOOL, args, provider: 'tai-local', providerLabel: `${PERSONA_RECORD.writtenName} · documents on this Mac`, ...(o.signal ? { signal: o.signal } : {}) });
  const chosen = String(answer.args.folder ?? '').trim();
  if (!answer.approved || !chosen.startsWith('/')) return { approved: false, folder: chosen || folder };
  try { await nativeConsentArm(DOCUMENTS_CONSENT, { standing: true, scopes: [chosen] }); setCapabilitySwitch(DOCUMENTS_CAPABILITY, true); }
  catch (e) { return { approved: false, folder: chosen, failed: String((e as Error)?.message ?? e).slice(0, 160) }; }
  return { approved: true, folder: chosen };
}
/* v6.8.8.9 s8 (0.5): a file LocAI cannot change (a PDF, a file with macros, another kind): the card offers her rewritten lines
   as a new Word file, exactly these lines and this name (house rule 2: his yes is bound to what was shown). Never throws. */
export async function askNewWordCopy(o: { doc: DocumentInPlay; lines: readonly string[]; signal?: AbortSignal }): Promise<{ approved: boolean; name: string }> {
  const name = newCopyName(o.doc.name), args: Record<string, unknown> = { file: o.doc.name, name, lines: [...o.lines] };
  try {
    const a = await requestToolApproval({ name: DOCUMENT_NEW_COPY_TOOL, args, provider: 'tai-local', providerLabel: `${PERSONA_RECORD.writtenName} · a new Word file on this Mac`, ...(o.signal ? { signal: o.signal } : {}) });
    return { approved: a.approved && JSON.stringify(a.args) === JSON.stringify(args), name };
  } catch { return { approved: false, name }; }
}
/* v6.8.8.9 s9 (0.5): a PDF edit, on his yes: a Word copy of its text with these changes, and a new PDF from it. The card shows
   both names and every change (house rule 2: the yes is bound to exactly these). Never throws. */
export async function askPdfCopy(o: { doc: DocumentInPlay; changes: ReadonlyArray<{ op: string; part: number; text?: string }>; signal?: AbortSignal }): Promise<{ approved: boolean; name: string }> {
  const name = pdfCopyName(o.doc.name), args: Record<string, unknown> = { file: o.doc.name, word: `${name}.docx`, pdf: `${name}.pdf`, changes: o.changes.map(c => ({ ...c })) };
  try {
    const a = await requestToolApproval({ name: DOCUMENT_PDF_COPY_TOOL, args, provider: 'tai-local', providerLabel: `${PERSONA_RECORD.writtenName} · a new Word file and PDF on this Mac`, ...(o.signal ? { signal: o.signal } : {}) });
    return { approved: a.approved && JSON.stringify(a.args) === JSON.stringify(args), name };
  } catch { return { approved: false, name }; }
}
