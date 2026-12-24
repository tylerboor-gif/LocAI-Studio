/**
 * v6.8.6.1 Gate D — where minutes go.
 *
 *   home     a LocAI Project (default "Meetings", created if missing through the existing project path). The minutes are
 *            one Markdown project file written through the single project writer (projectStore.setProjects), so they
 *            reach the project's context exactly like any other project file. The owner can move them per meeting.
 *   record   the structured minutes for the card, on this Mac beside her transcripts (macStore.ts; the browser's own store
 *            until v6.8.8.13 s3, and still when no launcher answers). Minutes NEVER expire; only the raw
 *            transcript in TAI's storage does (taiLibrary.ts).
 *   Notes    a COPY, through the owner's "TAI Save to Notes" shortcut: a reserved lane like "TAI Cloud", never offered
 *            among general approvals, run only on the owner's tap, explicit request, or the owner's auto-send setting.
 *   .md      Copy and Export use the same Markdown.
 */
import { useSyncExternalStore } from 'react';
import type { IdbValue } from '../../idb';
import { onMacStoreAttached, taiStoreAtomicUpdate, taiStoreGetStrict } from '../macStore';
import { ensureProjectsLoaded, flushProjects, getProjects, setProjects } from '../../projectStore';
import { newProject, type ProjectFile } from '../../projectChat';
import { NOTES_SHORTCUT, listTaiShortcuts, runShortcut, ShortcutRunError } from '../senses/shortcuts';
import { transcriptStatus, type ScribeSegment, type TranscriptStatus } from '../library/taiLibrary';
import { clockLabel, minutesMarkdown, type MeetingMinutes } from './minutes';
import { loadMinutesPrefs } from './scribePrefs';
import { sayDate } from '../dateWords';
import { dispatchCapability, registerCapabilityExecutor } from '../capabilities/dispatch';

/* v6.8.6.2 Gate B — saving minutes to a Project (`minutes.project-save`) and copying them to Apple Notes
   (`minutes.notes-send`) are capabilities run by the governed dispatcher; reading a project file back
   (`projects.file.read`) is the independent channel their verification uses (Gate E). Paths and sentences unchanged. */
registerCapabilityExecutor('projects.file.read', async (args) => {
  await ensureProjectsLoaded();
  const id = String(args.fileId ?? '');
  for (const p of getProjects()) { const f = p.files.find(x => x.id === id); if (f) return { value: f.text ?? '', evidence: { text: f.text ?? '', projectId: p.id, name: f.name } }; }
  throw new Error('That project file is not there.');
});

export const MINUTES_INDEX = 'tai:minutes:index:v1';
export const minutesKey = (id: string) => `tai:minutes:${id}`;
export interface MinutesRecord { id: string; meetingId: string; title: string; startedAt: number; sessionId: string | null; projectId: string | null; projectName: string | null; fileId: string | null; notes: { at: number; outcome: string } | null; savedAt: number }
interface MinutesIndex { version: 1; records: MinutesRecord[] }
const decode = (raw: IdbValue | undefined): MinutesIndex => { if (typeof raw !== 'string') return { version: 1, records: [] }; const v = JSON.parse(raw) as MinutesIndex; return v?.version === 1 && Array.isArray(v.records) ? v : { version: 1, records: [] }; };

let records: MinutesRecord[] = [], loaded = false;
const listeners = new Set<() => void>();
function changed() { for (const f of [...listeners]) { try { f(); } catch { /* keep going */ } } }
export const subscribeMinutes = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const minutesRecords = () => records;
export const useMinutesRecords = () => useSyncExternalStore(subscribeMinutes, minutesRecords, minutesRecords);
export async function loadMinutesIndex(): Promise<MinutesRecord[]> { records = decode(await taiStoreGetStrict(MINUTES_INDEX)).records; loaded = true; changed(); return records; }
onMacStoreAttached(() => { if (loaded) void loadMinutesIndex().catch(() => undefined); });   // v6.8.8.13 s3: read again from the Mac
export function resetMinutesDeliveryForTests() { records = []; loaded = false; notesCache = null; changed(); }
export async function loadMinutes(id: string): Promise<MeetingMinutes | null> { const raw = await taiStoreGetStrict(minutesKey(id)); return typeof raw === 'string' ? JSON.parse(raw) as MeetingMinutes : null; }

async function putRecord(r: MinutesRecord, minutes?: MeetingMinutes) {
  await taiStoreAtomicUpdate([MINUTES_INDEX], v => {
    const index = decode(v[MINUTES_INDEX]);
    index.records = [r, ...index.records.filter(x => x.id !== r.id)];
    return { [MINUTES_INDEX]: JSON.stringify(index), ...(minutes ? { [minutesKey(r.id)]: JSON.stringify(minutes) } : {}) };
  });
  if (!loaded) await loadMinutesIndex(); else { records = [r, ...records.filter(x => x.id !== r.id)]; changed(); }
}

export const minutesFileName = (m: MeetingMinutes) => {
  const d = new Date(m.startedAt), date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return `Minutes – ${m.title.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)} – ${date}.md`;
};

/** Write the minutes into a project (created if missing). Returns where they went. */
export async function saveMinutesToProject(m: MeetingMinutes, projectName: string, previous?: { projectId: string | null; fileId: string | null }): Promise<{ projectId: string; projectName: string; fileId: string }> {
  return saveMarkdownToProject(projectName.trim() || 'Meetings', minutesFileName(m), minutesMarkdown(m), previous);
}
/** v6.8.8.2 E3: minutes' project save, generalised to any document (a conversation, notes, a plan, a write-up): one
 *  Markdown file in a LocAI Project (created if missing). Returns where it went. */
export async function saveMarkdownToProject(projectName: string, fileName: string, text: string, previous?: { projectId: string | null; fileId: string | null }): Promise<{ projectId: string; projectName: string; fileId: string }> {
  /* v6.8.8.13 s3 (Gate A): Projects are kept in LocAI's window. TIA Home has none open, so nothing is "saved" into a list that is not
     there: it says so, and the words are still in the conversation. */
  if (typeof indexedDB === 'undefined') throw new Error('Your Projects open with LocAI’s window. Open LocAI and ask me again.');
  await ensureProjectsLoaded();
  const want = projectName.trim() || 'TIA';
  let project = getProjects().find(p => p.name.trim().toLowerCase() === want.toLowerCase());
  if (!project) { const base = newProject(want); project = { ...base, lastActiveChatId: base.chats[0]?.id }; setProjects(prev => [...prev, project!]); }
  const at = Date.now();
  const file: ProjectFile = { id: `f_${at}_${Math.random().toString(36).slice(2, 8)}`, name: fileName, bytes: new TextEncoder().encode(text).length, source: 'model', text, addedAt: at, revisions: [] };
  const target = project.id;
  setProjects(prev => prev.map(p => {
    if (previous?.projectId && p.id === previous.projectId && p.id !== target) return { ...p, files: p.files.filter(f => f.id !== previous.fileId), updatedAt: at };   // moved, not copied
    if (p.id !== target) return p;
    const files = previous?.projectId === target ? p.files.filter(f => f.id !== previous.fileId) : p.files;
    return { ...p, files: [...files, file], updatedAt: at };
  }));
  await flushProjects();
  return { projectId: target, projectName: project.name, fileId: file.id };
}

/** A finished meeting: keep the structured minutes, save them to the minutes project, and copy to Notes if the owner set that. */
export async function deliverMinutes(m: MeetingMinutes, opts: { sessionId?: string | null } = {}): Promise<MinutesRecord> {
  const prefs = loadMinutesPrefs();
  let where: { projectId: string | null; projectName: string | null; fileId: string | null } = { projectId: null, projectName: null, fileId: null };
  const text = minutesMarkdown(m);
  const run = await dispatchCapability<{ projectId: string; projectName: string; fileId: string }>({ id: 'minutes.project-save', args: { project: prefs.project, title: m.title, text }, requestedBy: 'owner-intent', sessionId: opts.sessionId ?? undefined, why: `Save the minutes of ${m.title}`,
    exec: async () => { const w = await saveMinutesToProject(m, prefs.project); return { value: w, evidence: { ...w } }; } });
  if (run.status === 'ran') where = run.result!.value;   // otherwise the card says it was not saved to a project
  const r: MinutesRecord = { id: m.id, meetingId: m.meetingId, title: m.title, startedAt: m.startedAt, sessionId: opts.sessionId ?? null, ...where, notes: null, savedAt: Date.now() };
  await putRecord(r, m);
  if (prefs.autoSendToNotes) await sendMinutesToNotes(m.id).catch(() => undefined);
  return records.find(x => x.id === r.id) ?? r;
}

/** Move one meeting's minutes to another project (from the card). */
export async function moveMinutes(id: string, projectName: string): Promise<MinutesRecord | null> {
  const r = records.find(x => x.id === id), m = await loadMinutes(id);
  if (!r || !m) return null;
  const where = await saveMinutesToProject(m, projectName, { projectId: r.projectId, fileId: r.fileId });
  const next = { ...r, ...where };
  await putRecord(next);
  return next;
}

/* ── Apple Notes (reserved lane) ── */
let notesCache: { at: number; ready: boolean; reason?: string } | null = null;
/** Is the owner's "TAI Save to Notes" shortcut there? Cached briefly; a missing one disables the pill with the reason. */
export async function notesReadiness(force = false): Promise<{ ready: boolean; reason?: string }> {
  if (!force && notesCache && Date.now() - notesCache.at < 30000) return notesCache;
  try {
    const l = await listTaiShortcuts();
    notesCache = l.names.includes(NOTES_SHORTCUT) ? { at: Date.now(), ready: true } : { at: Date.now(), ready: false, reason: `Set up “${NOTES_SHORTCUT}” to enable` };
  } catch (e) { notesCache = { at: Date.now(), ready: false, reason: `Shortcuts are not reachable: ${String((e as Error)?.message ?? e).slice(0, 120)}` }; }
  return notesCache;
}
/** Copy one meeting's minutes to Apple Notes through the reserved shortcut. */
export async function sendMinutesToNotes(id: string, opts: { again?: boolean } = {}): Promise<{ outcome: 'sent' | 'missing' | 'failed' | 'duplicate'; text: string }> {
  const m = await loadMinutes(id), r = records.find(x => x.id === id);
  if (!m || !r) return { outcome: 'failed', text: 'I couldn’t find those minutes.' };
  const ready = await notesReadiness(true);
  if (!ready.ready) return { outcome: 'missing', text: `${ready.reason ?? 'The Notes shortcut is not set up'}. The recipe is in TIA’s Shortcuts panel.` };
  try {
    const body = minutesMarkdown(m);
    const run = await dispatchCapability({ id: 'minutes.notes-send', args: { body, title: m.title }, requestedBy: 'owner-intent', why: `Copy the minutes of ${m.title} to Notes`, readinessCheckedByBinding: true,
      ...(opts.again ? { duplicateConfirmed: true } : {}),
      exec: async () => { const out = await runShortcut(NOTES_SHORTCUT, body, { auth: { kind: 'notes' } }); return { value: out, evidence: { outcome: out.outcome } }; } });
    if (run.status === 'duplicate') return { outcome: 'duplicate', text: run.reason };
    if (run.status !== 'ran') throw run.error ?? new Error(run.reason);
    await putRecord({ ...r, notes: { at: Date.now(), outcome: 'sent' } });
    return { outcome: 'sent', text: 'Sent the minutes to Notes.' };
  } catch (e) {
    const reason = e instanceof ShortcutRunError ? e.message : String((e as Error)?.message ?? e);
    await putRecord({ ...r, notes: { at: Date.now(), outcome: 'failed' } });
    return { outcome: 'failed', text: `Notes didn’t take the minutes: ${reason.slice(0, 160)}` };
  }
}
/** "Send the minutes to Notes": the most recent meeting. */
export async function sendLatestMinutesToNotes() {
  if (!loaded) await loadMinutesIndex();
  const latest = [...records].sort((a, b) => b.startedAt - a.startedAt)[0];
  return latest ? sendMinutesToNotes(latest.id) : { outcome: 'failed' as const, text: 'There are no minutes yet.' };
}

/** What the card's transcript link says ("Transcript removed after 30 days."). */
export function transcriptLinkText(s: TranscriptStatus): string {
  if (s.state === 'retained') return `Transcript · ${s.entry.segments} segments`;
  if (s.state === 'expired') return `Transcript removed after ${s.retentionDays ?? '?'} days.`;
  if (s.state === 'deleted') return 'Transcript deleted.';
  if (s.state === 'discarded') return 'Transcript discarded.';
  return 'No transcript was saved.';
}
export const minutesTranscriptStatus = (m: MeetingMinutes) => transcriptStatus(m.provenance.transcriptId);

/** Export .md (the same Markdown as the project file). */
/** The full transcript as Markdown: one line per segment with its wall-clock time; gaps and interruptions said plainly. */
export function transcriptMarkdown(m: MeetingMinutes, segs: readonly ScribeSegment[]): string {
  const line = (s: ScribeSegment) => `- **${clockLabel(s.wallStart)}** ${s.kind === 'speech' ? s.text ?? '' : s.kind === 'gap' ? '_(inaudible or unrecognized)_' : '_(capture interrupted)_'}`;
  return [`# Transcript: ${m.title}`, '', `${sayDate(m.startedAt, { year: 'always' })} · ${clockLabel(m.startedAt)}–${clockLabel(m.endedAt)}`, '', ...segs.map(line), ''].join('\n');
}
export function exportTranscriptMarkdown(m: MeetingMinutes, segs: readonly ScribeSegment[], doc: Document = document) {
  const blob = new Blob([transcriptMarkdown(m, segs)], { type: 'text/markdown' }), url = URL.createObjectURL(blob);
  const a = doc.createElement('a'); a.href = url; a.download = minutesFileName(m).replace(/^Minutes/, 'Transcript'); a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function exportMinutesMarkdown(m: MeetingMinutes, doc: Document = document) {
  const blob = new Blob([minutesMarkdown(m)], { type: 'text/markdown' }), url = URL.createObjectURL(blob);
  const a = doc.createElement('a'); a.href = url; a.download = minutesFileName(m); a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
