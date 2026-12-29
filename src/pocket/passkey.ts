// ── pocket/passkey.ts (v6.9 session 5) — Face ID for one thing: his yes to a booking's step ──
//
// iOS keeps the passkey and asks him before it signs: with Face ID, or with his passcode, which iOS lets stand in for it. LocAI cannot tell which, so
// the app says both. It is made for this Mac's own address, counts only after his yes at the Mac (scripts/remote/remote-tai.mjs), and signs one
// approval at a time, over what stood on this screen (scripts/remote/link-passkey.mjs).
//
// Safari shows Face ID only right after a touch. So whatever takes time is done before (`begin`, link.ts `prepareFace`), and `create` and `get` are
// called in the touch itself, with nothing to wait for in front of them.
import type { Ack } from '../utils/tai/link/client';
import type { PocketLink } from './link';
import { b64url } from './deviceKey';

export type PasskeyState = { state: 'on' | 'waiting' | 'off'; /** since when */ since?: number; /** he said no at the Mac */ refused?: boolean };
type Bytes = Uint8Array<ArrayBuffer>;
const bytes = (s: string): Bytes => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)) as Bytes;
export class PasskeyProblem extends Error { constructor(message: string, readonly code = '') { super(message); } }
const answer = (a: Ack): PasskeyState => { if (!a.ok) throw new PasskeyProblem(a.reason ?? 'Your Mac did not take that.', a.code); return a.result as unknown as PasskeyState; };
/** Why there can be none here, or null. */
export const noPasskeys = (): string | null => (typeof PublicKeyCredential === 'undefined' || !navigator.credentials ? 'This browser has no passkeys. Open TIA from the Home Screen.' : null);
export const passkeyState = async (link: PocketLink): Promise<PasskeyState> => answer(await link.send('passkey', { op: 'state' }));
export const passkeyOff = async (link: PocketLink): Promise<PasskeyState> => answer(await link.send('passkey', { op: 'off' }));

/** What iOS is asked to make, ready for the touch. */
export async function beginPasskey(link: PocketLink): Promise<CredentialCreationOptions> {
  const a = await link.send('passkey', { op: 'begin' }); answer(a);
  const r = a.result as { challenge: string; rpId: string; user: string; name: string };
  return { publicKey: { rp: { id: r.rpId, name: 'TIA' }, user: { id: bytes(r.user), name: r.name, displayName: 'TIA: your yes to a booking' }, challenge: bytes(r.challenge), pubKeyCredParams: [{ type: 'public-key', alg: -7 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, attestation: 'none', timeout: 60_000 } };
}
/** Makes it, in the touch, and shows it to the Mac. It opens nothing until he has said yes there. */
export async function makePasskey(link: PocketLink, ready: CredentialCreationOptions): Promise<PasskeyState> {
  let c: PublicKeyCredential | null;
  try { c = await navigator.credentials.create(ready) as PublicKeyCredential | null; } catch (e) { throw refusedBy(e, 'No passkey was made.'); }
  const r = c?.response as AuthenticatorAttestationResponse | undefined;
  if (!c || typeof r?.getAuthenticatorData !== 'function') throw new PasskeyProblem('This iPhone’s Safari does not give what your Mac needs. Update iOS, then try again.');
  return answer(await link.send('passkey', { op: 'register', id: b64url(c.rawId), authenticatorData: b64url(r.getAuthenticatorData()), clientDataJSON: b64url(r.clientDataJSON) }));
}
const refusedBy = (e: unknown, what: string) => new PasskeyProblem((e as { name?: string })?.name === 'NotAllowedError' ? `${what} Face ID was cancelled, or iOS did not ask.` : `${what} iOS said: ${String((e as Error)?.message ?? e).slice(0, 160)}`, 'face');

/** One approval, ready to be confirmed: what his own key has signed already, and what Face ID is to sign. */
export interface FaceReady { requestId: string; digest: string; challenge: string; signature: string; until: number; options: CredentialRequestOptions }
export type FaceAnswer = { id: string; authenticatorData: string; clientDataJSON: string; signature: string };
export const faceOptions = (p: { id: string; rpId: string }, challenge: Bytes): CredentialRequestOptions => ({ publicKey: { rpId: p.rpId, challenge, allowCredentials: [{ type: 'public-key', id: bytes(p.id), transports: ['internal'] }], userVerification: 'required', timeout: 60_000 } });
/** Face ID, in the touch. */
export async function askFace(f: FaceReady): Promise<FaceAnswer> {
  let c: PublicKeyCredential | null;
  try { c = await navigator.credentials.get(f.options) as PublicKeyCredential | null; } catch (e) { throw refusedBy(e, 'Nothing was pressed.'); }
  if (!c) throw new PasskeyProblem('Nothing was pressed. iOS gave no answer.', 'face');
  const r = c.response as AuthenticatorAssertionResponse;
  return { id: b64url(c.rawId), authenticatorData: b64url(r.authenticatorData), clientDataJSON: b64url(r.clientDataJSON), signature: b64url(r.signature) };
}
