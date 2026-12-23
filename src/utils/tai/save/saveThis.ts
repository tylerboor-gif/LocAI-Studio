/* ── save/saveThis.ts (v6.8.8.2 Gate E, E3) — "Save this": TIA writes a file herself ─────────────────────────────────────
 * Reached only through the typed decision (`request: save`, router v6). A second typed read on Apple's on-device model
 * says what Ty wants saved (this conversation, a write-up of what was decided or planned, or notes) and where (a LocAI
 * Project, Apple Notes, or the Mac folder he approved once). Then it runs through the governed dispatcher, as a
 * capability: the Project save is minutes' path generalised (`minutes.project-save`), Notes is `minutes.notes-send`,
 * the folder is `files.save-folder` (standing consent `save-folder`, scoped to that one folder; Markdown only; never over an
 * existing file). She says where it went only after the dispatcher reports it ran (house rule 4); she does not offer to
 * open it, since nothing here opens a file yet (a question for Ty);
 * anything else is said as it is. Her lines are LocAI's own (host-marked). No phrase list anywhere. */
import type { TaiResponderContext } from '../responder';
import type { TaiTurnRoute, TaiTurnV1 } from '../sessionProtocol';
import { nativeInvoke, launcherPost } from '../nativeClient';
import { dispatchCapability } from '../capabilities/dispatch';
import { whileWorking } from '../hands/events';
import { saveMarkdownToProject } from '../scribe/minutesDelivery';
import { NOTES_SHORTCUT, runShortcut } from '../senses/shortcuts';
import { sayDate } from '../dateWords';

export const SAVE_WHAT = ['conversation', 'write-up', 'notes'] as const;
export const SAVE_WHERE = ['project', 'apple-notes', 'folder', 'unsaid'] as const;
export type SaveWhat = typeof SAVE_WHAT[number];
export type SaveWhere = typeof SAVE_WHERE[number];
export interface SaveAsk { what: SaveWhat; where: SaveWhere; project: string }
/** [default] where a save goes when Ty names no place: this Project. */
export const DEFAULT_SAVE_PROJECT = 'TIA';
export const SAVE_READ_INSTRUCTIONS = 'Ty asked Tia to save something. Read what he wants saved: the conversation itself, a write-up of what was decided or planned, or notes. Read where: a LocAI Project, Apple Notes, his save folder on the Mac, or he did not say. project: the Project name he said, else empty.';
export const SAVE_READ_SCHEMA = Object.freeze({ name: 'SaveRequest', fields: [
  { name: 'what', kind: 'enum', choices: [...SAVE_WHAT], description: 'What to save.' },
  { name: 'where', kind: 'enum', choices: [...SAVE_WHERE], description: 'Where to save it.' },
  { name: 'project', kind: 'string', description: 'The Project name he said, or empty.' },
] });
export const WRITE_UP_PROMPT = 'Write up what Ty and you decided or planned in this conversation as a short Markdown document: a title line starting with "# ", then the points as a list. Only what was actually said; nothing invented. Return only the document.';
export const NOTES_PROMPT = 'Write short Markdown notes of this conversation: a title line starting with "# ", then the main points as a list. Only what was actually said. Return only the notes.';

export interface SaveDeps {
  read?: (text: string, signal?: AbortSignal) => Promise<SaveAsk>;
  /** The deep seat writes a document from the conversation (the hybrid passes its own). */
  write: (prompt: string, signal?: AbortSignal) => Promise<string>;
  toProject?: (project: string, fileName: string, text: string) => Promise<{ projectName: string; fileId: string }>;
  toNotes?: (title: string, body: string) => Promise<{ outcome: string }>;
  toFolder?: (name: string, text: string) => Promise<{ path: string; name: string; folder: string }>;
  now?: () => Date;
}
export type SaveThis = (text: string, context: TaiResponderContext, deps: SaveDeps) => Promise<string>;

const clip = (s: string, n: number) => s.replace(/\s+/g, ' ').trim().slice(0, n);
export const appleSaveRead = async (text: string, signal?: AbortSignal): Promise<SaveAsk> => {
  const { result } = await nativeInvoke<{ values: Record<string, unknown> }>('senses', 'appleModel', 'decide', { prompt: `Ty said: "${clip(text, 300)}"`, instructions: SAVE_READ_INSTRUCTIONS, schema: SAVE_READ_SCHEMA, temperature: 0 }, { signal, deadlineMs: 4000, trace: false });
  const v = result.values ?? {};
  return { what: (SAVE_WHAT as readonly unknown[]).includes(v.what) ? v.what as SaveWhat : 'conversation', where: (SAVE_WHERE as readonly unknown[]).includes(v.where) ? v.where as SaveWhere : 'unsaid', project: typeof v.project === 'string' ? clip(v.project, 60) : '' };
};
/** This conversation as Markdown: Ty's and her lines as they were delivered (an interrupted reply says so). Pure. */
export function conversationMarkdown(history: readonly TaiTurnV1[], title: string): string {
  const lines: string[] = [`# ${title}`, ''];
  for (const t of history) {
    if (t.id === 'assist-summary' || t.id.startsWith('sense-') || t.id.startsWith('carried')) continue;
    const text = t.role === 'user' ? (t.status === 'final' ? t.text : '') : (t.delivery === 'cancelled' || t.delivery === 'interrupted') ? (t.heardText ? `${t.heardText} [interrupted]` : '') : (t.generatedText ?? '');
    if (text.trim()) lines.push(`**${t.role === 'user' ? 'Ty' : 'TIA'}:** ${text.trim()}`, '');
  }
  return lines.join('\n').trimEnd() + '\n';
}
/** The document's title: its first "# " line, else a dated default. Pure. */
export function documentTitle(doc: string, fallback: string): string { const m = /^#\s+(.+)$/m.exec(doc); return clip(m?.[1] ?? fallback, 80) || fallback; }
export const fileNameFor = (title: string) => `${title.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'TIA'}.md`;

/** v6.8.8.6 Gate V (V1): she shows working while she writes and saves it. */
export const saveThis: SaveThis = (text, context, deps) => whileWorking(`save:${context.currentTurnId ?? Date.now()}`, 'Saving this', () => saveThisNow(text, context, deps));
const saveThisNow: SaveThis = async (text, context, deps) => {
  const say = (line: string, reason: string, ran = false) => {
    context.onRoute?.({ answeredBy: 'none', tier: 'rules', reason, host: { kind: 'status', whole: true }, ...(ran ? {} : {}) } as TaiTurnRoute);
    context.onText?.(line); return line;
  };
  const signal = context.signal;
  let ask: SaveAsk;
  try { ask = await (deps.read ?? appleSaveRead)(text, signal); } catch { ask = { what: 'conversation', where: 'unsaid', project: '' }; }
  // v6.8.8.8 s7 Gate S: the document's heading says its day the one way she says a date (dateWords.ts), with the year, as
  // a kept document is read in years to come; the file name follows the heading.
  const day = sayDate(deps.now?.() ?? new Date(), { year: 'always' });
  // The document: this conversation exactly, or the deep seat's write-up of it.
  let doc: string;
  if (ask.what === 'conversation') doc = conversationMarkdown(context.history ?? [], `Conversation with TIA – ${day}`);
  else {
    try { doc = String(await deps.write(ask.what === 'write-up' ? WRITE_UP_PROMPT : NOTES_PROMPT, signal) ?? '').trim(); } catch { doc = ''; }
    if (!doc) return say("I couldn't write that up just now, so nothing was saved.", 'Save this: the deep seat wrote nothing; nothing saved.');
  }
  if (!/[\p{L}\p{N}]/u.test(doc.replace(/^#.*$/m, ''))) return say("There's nothing in this conversation to save yet, so I didn't save anything.", 'Save this: an empty conversation; nothing saved.');
  const title = documentTitle(doc, ask.what === 'conversation' ? `Conversation with TIA – ${day}` : `TIA notes – ${day}`), file = fileNameFor(title);
  const where = ask.where === 'unsaid' ? 'project' : ask.where;
  const base = { requestedBy: 'owner-intent' as const, ...(context.currentTurnId ? { turnId: context.currentTurnId } : {}), ...(context.sessionId ? { sessionId: context.sessionId } : {}), ...(signal ? { signal } : {}) };
  try {
    if (where === 'project') {
      const project = ask.project || DEFAULT_SAVE_PROJECT;
      const run = await dispatchCapability<{ projectName: string; fileId: string }>({ id: 'minutes.project-save', args: { project, title, text: doc }, why: `Save “${title}” to a Project`, ...base,
        exec: async () => { const w = await (deps.toProject ?? saveMarkdownToProject)(project, file, doc); return { value: w, evidence: { ...w } }; } });
      if (run.status !== 'ran') return say(`I didn't save it: ${run.reason ?? 'the save did not run'}.`, `Save this: Project save ${run.status}.`);
      return say(`Saved “${file}” in your ${run.result!.value.projectName} project. You'll find it under Projects.`, 'Save this: saved to a Project (dispatcher ran).', true);
    }
    if (where === 'apple-notes') {
      const run = await dispatchCapability<{ outcome: string }>({ id: 'minutes.notes-send', args: { body: doc, title }, why: `Copy “${title}” to Notes`, readinessCheckedByBinding: true, ...base,
        exec: async () => { const out = await (deps.toNotes ?? (async (_t: string, body: string) => runShortcut(NOTES_SHORTCUT, body, { auth: { kind: 'notes' } })))(title, doc); return { value: out, evidence: { outcome: out.outcome } }; } });
      if (run.status !== 'ran') return say(`I didn't save it to Notes: ${run.reason ?? 'the shortcut did not run'}.`, `Save this: Notes ${run.status}.`);
      return say(`Saved “${title}” to Apple Notes.`, 'Save this: sent to Apple Notes (dispatcher ran).', true);
    }
    const run = await dispatchCapability<{ path: string; name: string; folder: string }>({ id: 'files.save-folder', args: { name: file }, why: `Save “${file}” to your folder`, ...base,
      exec: async () => { const w = await (deps.toFolder ?? ((name: string, body: string) => launcherPost<{ path: string; name: string; folder: string }>('/tai/native/save-markdown', { name, text: body })))(file, doc); return { value: w, evidence: { path: w.path } }; } });
    if (run.status !== 'ran') return say(`I didn't save it to your folder: ${run.reason ?? 'the save did not run'}. You choose the folder once in Abilities › Permissions & Sources › Save to your folder.`, `Save this: folder save ${run.status}.`);
    return say(`Saved “${run.result!.value.name}” in ${run.result!.value.folder}.`, 'Save this: saved to the folder Ty approved (dispatcher ran).', true);
  } catch (e) {
    return say(`I didn't save it: ${clip(String((e as Error)?.message ?? e), 160)}.`, 'Save this: failed before saving.');
  }
};
