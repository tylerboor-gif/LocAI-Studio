// ── ambient/background.ts (v6.8.5 M9) — the browser's view of the launcher's background layer ──
type Fetch = typeof fetch;
let fetchImpl: Fetch = (...a) => fetch(...a);
export function setBackgroundTransportForTests(f: Fetch | null): void { fetchImpl = f ?? ((...a) => fetch(...a)); }
const HEADERS = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
async function call<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetchImpl(`/launcher/tai/background/${path}`, body === undefined ? { headers: HEADERS } : { method: 'POST', headers: HEADERS, body: JSON.stringify(body) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(String(out?.error ?? `Background layer HTTP ${r.status}`));
  return out as T;
}
export interface BackgroundStatus { alwaysOn: boolean; leadMinutes: number; watch: 'off' | 'paused' | 'watching'; reason: string; nextReadAt: number | null; pending: number; upcoming: number }
export interface TaiReminder { id: string; title: string; start: string; location: string; dueAt: number; raised: boolean }
const asStatus = (s: Partial<BackgroundStatus>): BackgroundStatus => {
  if (typeof s?.alwaysOn !== 'boolean' || typeof s.watch !== 'string') throw new Error('The LocAI launcher did not answer with background status (restart LocAI with npm run dev).');
  return s as BackgroundStatus;
};
export const backgroundStatus = () => call<Partial<BackgroundStatus>>('status').then(asStatus);
export const setAlwaysOn = (enabled: boolean, leadMinutes?: number) => call<Partial<BackgroundStatus>>('always-on', { enabled, ...(leadMinutes ? { leadMinutes } : {}) }).then(asStatus);
export const pendingReminders = () => call<{ reminders?: unknown }>('reminders').then(r => (Array.isArray(r.reminders) ? r.reminders as TaiReminder[] : []));
export const markReminderRaised = (id: string) => call<{ ok: boolean }>('raised', { id });
