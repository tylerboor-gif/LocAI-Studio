// ── pocket/welcomeClips.ts (v6.9 session 4, Gate B3) — the ways she welcomes him on this iPhone ──
//
// One line of hers is built in. He can add more: he has her say them on his Mac, puts the file in Files or iCloud Drive, and picks it here. They are kept in this phone's own
// storage and go nowhere: no Mac, no cloud. First Light takes them in turn, never the same one twice running. A clip has his words for it as its caption, or none.
import { FIRST_LIGHT_PATH } from '../../scripts/remote/first-light-files.mjs';

/** What First Light says at the end: its sound, and its words with the moment each is said (or whole, or none). */
export interface Welcome { id: string; words: ReadonlyArray<readonly [string, number]> | null; /** how long it is, as far as it is known */ seconds: number; bytes: () => Promise<ArrayBuffer> }
export interface WelcomeClip { id: string; name: string; caption: string; seconds: number; type: string; at: number; bytes: ArrayBuffer }
export const BUILT_IN = Object.freeze({ id: 'built-in', line: 'Welcome back, boss. What are we working on today?', seconds: 3.72,
  words: [['Welcome ', .44], ['back, ', .80], ['boss. ', 1.07], ['What ', 2.26], ['are ', 2.42], ['we ', 2.50], ['working ', 2.58], ['on ', 2.82], ['today?', 2.95]] as ReadonlyArray<readonly [string, number]>, /** when she is speaking in it */ said: [[.44, 1.5], [2.26, 3.33]] as ReadonlyArray<readonly [number, number]> });
export const MAX_BYTES = 2 * 1024 * 1024, MAX_SECONDS = 12, MAX_CAPTION = 120;
/** One more clip, on his Mac (Kyutai Pocket, her voice Azelma). */
export const RENDER_COMMAND = '~/locai-pocket/.venv/bin/pocket-tts generate --voice azelma --text "Ready when you are, boss." --output-path ~/Desktop/tia-welcome-2.wav';
const DB = 'tia-pocket-welcome-clips', STORE = 'clips', LAST = 'tia-pocket:first-light:last';
export class ClipProblem extends Error {}

const open = (): Promise<IDBDatabase> => new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => { r.result.createObjectStore(STORE, { keyPath: 'id' }); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked')); });
async function using<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> { const db = await open(); try { return await new Promise<T>((ok, no) => { const t = db.transaction(STORE, mode), r = f(t.objectStore(STORE)); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error ?? r.error); }); } finally { db.close(); } }
/** His clips, the oldest first. */
export const listClips = async (): Promise<WelcomeClip[]> => (await using('readonly', s => s.getAll() as IDBRequest<WelcomeClip[]>)).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
export const removeClip = (id: string): Promise<unknown> => using('readwrite', s => s.delete(id));
/** Unpairing leaves nothing of the app here (main.tsx). */
export const wipeClips = (): Promise<void> => new Promise(ok => { try { const r = indexedDB.deleteDatabase(DB); r.onsuccess = r.onerror = r.onblocked = () => ok(); } catch { ok(); } });

/** How long a sound is; it is really read, so a file that is not one is found out here and not in the film. */
async function secondsOf(bytes: ArrayBuffer): Promise<number> { const b = await new OfflineAudioContext(1, 1, 44_100).decodeAudioData(bytes.slice(0)); return b.duration; }
export async function readClip(file: Blob & { name?: string }, measure = secondsOf): Promise<Omit<WelcomeClip, 'id' | 'at' | 'caption'>> {
  if (!file.size) throw new ClipProblem('That file is empty.');
  if (file.size > MAX_BYTES) throw new ClipProblem('That file is over 2 MB, the most a clip can be.');
  const bytes = await file.arrayBuffer(); let seconds: number;
  try { seconds = await measure(bytes); } catch { throw new ClipProblem('This iPhone cannot read that as a sound. Use an MP3, a WAV or an M4A.'); }
  if (!(seconds > 0)) throw new ClipProblem('There is no sound in that file.');
  if (seconds > MAX_SECONDS) throw new ClipProblem(`That one is ${seconds.toFixed(1)} seconds long. A clip can be 12 seconds at most.`);
  return { name: (file.name ?? 'Clip').slice(0, 80), seconds, type: file.type || 'audio/mpeg', bytes };
}
export async function addClip(c: Omit<WelcomeClip, 'id' | 'at' | 'caption'>, caption = '', at = Date.now()): Promise<WelcomeClip> {
  const clip: WelcomeClip = { ...c, id: `clip-${crypto.randomUUID()}`, at, caption: caption.replace(/\s+/g, ' ').trim().slice(0, MAX_CAPTION) };
  try { await using('readwrite', s => s.put(clip)); } catch (e) { throw new ClipProblem(`This iPhone did not keep it: ${String((e as Error)?.message ?? e).slice(0, 120)}`); }
  return clip;
}

/** Whose turn it is: the one after the last, round and round. With two or more it is never the last one again. Pure. */
export function nextWelcome(ids: readonly string[], last: string | null): string { const all = [BUILT_IN.id, ...ids], i = last === null ? -1 : all.indexOf(last); return all[(i + 1) % all.length]!; }
export const builtIn: Welcome = { id: BUILT_IN.id, words: BUILT_IN.words, seconds: BUILT_IN.seconds, bytes: async () => { const r = await fetch(`${FIRST_LIGHT_PATH}voice.mp3`); if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); } };
/** What she says this time. Clips that cannot be read are as if there were none. */
export async function chooseWelcome(): Promise<Welcome> {
  let last: string | null = null; try { last = localStorage.getItem(LAST); } catch { /* there is none */ }
  const clips = await listClips().catch(() => [] as WelcomeClip[]), id = nextWelcome(clips.map(c => c.id), last), clip = clips.find(c => c.id === id);
  return clip ? { id, words: clip.caption ? [[clip.caption, .1]] : null, seconds: clip.seconds, bytes: async () => clip.bytes } : builtIn;
}
/** She said it: the next time it is another one's turn. */
export function said(id: string): void { try { localStorage.setItem(LAST, id); } catch { /* then it may be the same again */ } }
