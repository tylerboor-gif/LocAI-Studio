// ── insights/ownerSet.ts (v6.8.7.2 D7, D8) — "Add to test set": Ty's private dataset, kept on the Mac ──
//
// One sample is {prompt, expected notes Ty typed, the answer}. It goes to the launcher, which appends it under
// `.locai/tai/evals/` (never in git, never off the Mac). Only Ty's click calls this. The Turns tab and the Workbench share it.
type Fetch = typeof fetch;
let fetchImpl: Fetch = (...a) => fetch(...a);
export function setOwnerSetTransportForTests(f: Fetch | null): void { fetchImpl = f ?? ((...a) => fetch(...a)); }
const HEADERS = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };

/** `model` names who wrote the answer (for example "apple" or "qwen"), when known. */
export interface OwnerSample { prompt: string; expected: string; answer: string; model?: string }

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetchImpl(`/launcher/tai/evals/owner-set${path}`, { headers: HEADERS, ...init });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((body as { error?: string }).error ?? `LocAI answered ${r.status}.`);
  return body as T;
}
/** Add one sample to Ty's own test set. Resolves with how many samples the set now holds. */
export const addToTestSet = (sample: OwnerSample) => call<{ added: true; count: number }>('', { method: 'POST', body: JSON.stringify(sample) });
/** How many samples Ty's own test set holds (never their text). */
export const testSetCount = () => call<{ count: number }>('');
