/**
 * v6.8.3 Gate A — launcher client for the local Governor worker's LIFECYCLE only
 * (status / start / stop). It cannot decide: decisions go through the versioned adapter
 * (governor/adapter → governor/laya) from Decision Lab alone.
 */
export interface GovernorWorkerStatus { state: "stopped" | "starting" | "ready" | "missing" | "failed" | "port-in-use"; owned: boolean; pid?: number; coldStartMs?: number | null; lastError?: string | null; configured?: { python: string; pythonExists: boolean; model: string | null; candidate?: "configured" | "none"; port: number; runtime: string }; health?: Record<string, unknown> | null; retryAfterMs?: number; stderrTail?: string[] }
const launcher = (path: string, init: RequestInit = {}) => fetch(`/launcher${path}`, { ...init, headers: { "X-LocAI-Client": "locai-app", ...(init.body ? { "Content-Type": "application/json" } : {}), ...(init.headers ?? {}) } });
export async function governorWorkerStatus(): Promise<GovernorWorkerStatus | { state: "launcher-offline"; error: string }> {
  try { const r = await launcher("/governor/status"); if (!r.ok) return { state: "launcher-offline", error: `Launcher HTTP ${r.status}` }; return await r.json(); }
  catch { return { state: "launcher-offline", error: "The LocAI launcher is not running. Start LocAI with npm run dev." }; }
}
export async function governorWorkerAction(action: "launch" | "stop"): Promise<{ ok: boolean; message: string }> {
  try { const r = await launcher(`/governor/${action}`, { method: "POST", body: "{}" }); const b = await r.json().catch(() => ({})); return { ok: r.ok, message: b.error ?? b.note ?? (r.ok ? "Requested." : `HTTP ${r.status}`) }; }
  catch (e) { return { ok: false, message: String(e) }; }
}
