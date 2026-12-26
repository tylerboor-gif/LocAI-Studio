// ── pocket/pairing.ts (v6.8.8.14 session 1, Gate A2) — three words, the same on both screens ──
//
// The phone's half of what scripts/remote/remote-tai.mjs answers at POST and GET /link/v1/pair (link-identity.mjs says why it goes in this order):
//   1. he types the code his Mac shows; the phone makes its key and sends only a seal over it;
//   2. Home sends its own key and number, and the phone shows what it had sealed;
//   3. each side makes the three words by itself. He compares them: "they match" is said at the Mac, "they're different" on either.
// Nothing counts as paired until Home says so. However else it ends, the key made for it is deleted.
import { PAIR_PATH, loadDevice, makeKeys, publicHalf, random32, saveDevice, sealOf, wipeDevice, wordsFor, type PocketDevice } from './deviceKey';

export const PAIR_LOOK_MS = 1500;
export class PairError extends Error { constructor(message: string, readonly kind: 'code' | 'refused' | 'blocked' | 'offline' = 'refused') { super(message); } }
type Fetch = typeof fetch;
const OFFLINE = 'Your Mac did not answer. Check that LocAI is running there and that Tailscale is on here.';
/** What he typed, as the Mac makes codes: letters and digits, capitals. */
export const cleanCode = (s: string): string => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

async function call(f: Fetch, path: string, body?: unknown): Promise<Record<string, unknown>> {
  let r: Response; try { r = await f(path, { cache: 'no-store', ...(body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) }); } catch { throw new PairError(OFFLINE, 'offline'); }
  const b = await r.json().catch(() => ({})) as Record<string, unknown>;
  if (!r.ok) throw new PairError(typeof b.error === 'string' ? b.error : `Your Mac answered ${r.status}.`, b.reason === 'zero-egress' ? 'blocked' : r.status === 403 ? 'code' : 'refused');
  return b;
}
/** Steps 1 and 2. The words are kept with the key, so a page that was closed meanwhile goes on where it was. */
export async function beginPairing(code: string, name: string, f: Fetch = (...a) => fetch(...a), now = Date.now): Promise<PocketDevice> {
  const typed = cleanCode(code);
  if (typed.length !== 8) throw new PairError('The code on your Mac has 8 letters and digits.', 'code');
  const keys = await makeKeys(), { jwk, raw } = await publicHalf(keys), nonce = random32();
  const first = await call(f, PAIR_PATH, { code: typed, name, commit: await sealOf(raw, nonce) });
  const id = String(first.id ?? ''), homeKey = String(first.homePublicKey ?? ''), homeNonce = String(first.homeNonce ?? '');
  if (!id || !homeKey || !homeNonce) throw new PairError('Your Mac’s answer was not one this app knows. Is LocAI up to date there?');
  await call(f, PAIR_PATH, { id, publicKey: jwk, nonce });
  const words = await wordsFor({ code: typed, homeKey, deviceKey: raw, homeNonce, deviceNonce: nonce });
  const d: PocketDevice = { state: 'pending', id, name, keys, pairedAt: now(), words, until: typeof first.expiresAt === 'number' ? first.expiresAt : now() + 5 * 60_000 };
  await saveDevice(d);
  return d;
}
/** Has he said they match, at the Mac? A line that is down is not an answer. */
export async function pairingStatus(d: PocketDevice, f: Fetch = (...a) => fetch(...a)): Promise<'waiting' | 'paired' | 'refused' | 'offline'> {
  try { const b = await call(f, `${PAIR_PATH}?id=${encodeURIComponent(d.id)}`); return b.status === 'paired' || b.status === 'refused' ? b.status : 'waiting'; } catch { return 'offline'; }
}
/** Waits for the Mac's answer. Resolves with the paired phone; throws when it is over any other way, with the key already deleted. */
export async function finishPairing(d: PocketDevice, { signal, f = (...a) => fetch(...a), every = PAIR_LOOK_MS, now = Date.now }: { signal?: AbortSignal; f?: Fetch; every?: number; now?: () => number } = {}): Promise<PocketDevice> {
  for (;;) {
    if (signal?.aborted) throw new DOMException('left', 'AbortError');
    const s = await pairingStatus(d, f);
    if (signal?.aborted) throw new DOMException('left', 'AbortError');
    if (s === 'paired') { const { words: _w, until: _u, ...rest } = d, done: PocketDevice = { ...rest, state: 'paired', pairedAt: now() }; await saveDevice(done); if (signal?.aborted) throw new DOMException('left', 'AbortError'); return done; }
    if (s === 'refused') { await wipeDevice(); throw new PairError('Your Mac did not accept this pairing: the words were different there, or it took too long. Nothing was paired.', 'refused'); }
    // Offline is no answer, however long: he may have said yes at the Mac already, and only the Mac knows.
    await new Promise<void>(r => { const t = setTimeout(done, every); function done() { clearTimeout(t); signal?.removeEventListener('abort', done); r(); } signal?.addEventListener('abort', done); });
  }
}
/** "They're different": Home is told, which also undoes a yes already given there, and nothing of it stays here, whether Home could be told or
 *  not. The caller has stopped `finishPairing` first. Throws when this phone could not delete the key. */
export async function abortPairing(d: PocketDevice, f: Fetch = (...a) => fetch(...a)): Promise<{ told: boolean }> {
  let told = true; try { await call(f, PAIR_PATH, { id: d.id, cancel: true }); } catch { told = false; }
  await wipeDevice();
  return { told };
}
export { loadDevice };
