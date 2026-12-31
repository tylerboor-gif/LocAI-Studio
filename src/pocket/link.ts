// ── pocket/link.ts (v6.8.8.14 session 1, Gate B) — this phone's line to TIA, and what is asked over it ──
//
// The line itself is the one every LocAI page uses (src/utils/tai/link/client.ts): it connects, proves this phone by its key, comes back by itself, and
// keeps what he asked until Home answered. Here is what is the phone's own: where Home is, why the door is shut when it is, and one
// store the screens read.
import { createTiaLinkClient, newIntentId, type Ack, type LinkClientOptions, type LinkStatus } from '../utils/tai/link/client';
import { LINK, approvalRecord, approveText, canonicalJson, passkeyText, type EventBodies, type IntentBodies, type IntentType, type LinkApproval, type LinkEvent } from '../utils/tai/link/protocol';
import { shownText } from '../../scripts/remote/link-rules.mjs';
import { hex, sha256, signProof, signText, type PocketDevice } from './deviceKey';
import { faceOptions, type FaceAnswer, type FaceReady } from './passkey';
import { answerTo, asked, EMPTY, reduce, type PocketState, type Sending } from './state';

/** Why Home's door is shut, asked over plain HTTPS: a browser does not tell a page why its WebSocket was refused. */
export type Door = 'open' | 'zero-egress' | 'off' | 'identity' | 'unreachable' | 'other';
export interface Spend { capUsd: number; spentUsd: number; heldUsd: number; day: string }
export interface PocketView extends PocketState { line: LinkStatus; door: Door; spend: Spend | null }
export interface PocketLinkOptions {
  device: Pick<PocketDevice, 'id' | 'keys'>; version: string;
  /** Sound and words of hers for the voice (talk.ts): not part of the picture. */
  onVoice?: (e: Extract<LinkEvent, { type: 'voice.go' | 'voice.busy' | 'voice.ack' | 'voice.heard' | 'voice.said' }>) => void;
  onEvent?: (e: LinkEvent) => void;
  /* tests */ host?: string; secure?: boolean; f?: typeof fetch; client?: Partial<LinkClientOptions>;
}
const VOICE: ReadonlySet<string> = new Set(['voice.go', 'voice.busy', 'voice.ack', 'voice.heard', 'voice.said']);
/** Something settled on the Mac that trying again cannot change; the phone's key is of no more use. */
export const REMOVED: ReadonlySet<string> = new Set(['revoked', 'auth']);

export function createPocketLink(o: PocketLinkOptions) {
  const host = o.host ?? location.host, secure = o.secure ?? location.protocol === 'https:', f: typeof fetch = o.f ?? ((...a) => fetch(...a));
  let state = EMPTY, door: Door = 'open', spend: Spend | null = null, view: PocketView;
  const listeners = new Set<() => void>();
  /** v6.9 s5: a booking's step is one phone's: the one he said yes from. Another of his phones is told of it and can do nothing with it. */
  const mine = (s: PocketState): PocketState => (s.approvals.some(a => a.tier === 'booking' && a.device !== o.device.id) ? { ...s, approvals: s.approvals.filter(a => a.tier !== 'booking' || a.device === o.device.id) } : s);
  const tell = () => { view = { ...mine(state), line: client.status(), door, spend }; for (const l of [...listeners]) l(); };
  async function where() {
    let to: Door = 'unreachable';
    try { const r = await f(LINK.path.remote, { cache: 'no-store' }); if (r.status === 426) to = 'open'; else { const why = (await r.json().catch(() => ({})) as { reason?: string }).reason; to = why === 'zero-egress' || why === 'off' || why === 'identity' ? why : 'other'; } } catch { /* nobody there */ }
    if (to !== door) { door = to; tell(); }
    return to === 'open' ? { url: `${secure ? 'wss' : 'ws'}://${host}${LINK.path.remote}`, protocols: [LINK.subprotocol] } : null;
  }
  const client = createTiaLinkClient({
    where, composer: () => state.composer?.contract ?? null, works: () => Object.values(state.works).filter(w => !w.done && !w.asking).map(w => w.id), app: { name: 'TIA for iPhone', version: o.version }, device: o.device.id, sign: text => signText(o.device.keys, text),
    onEvent: e => { if (VOICE.has(e.type)) { o.onVoice?.(e as never); return; } state = reduce(state, e); if ((e.type === 'response.completed' || e.type === 'make.done' || e.type === 'ask.done') && e.body.spentUsd !== undefined) void lookSpend(); o.onEvent?.(e); tell(); },
    onStatus: s => { if (s.state === 'ready') void lookSpend(); if (s.why === 'zero-egress' || s.why === 'off') door = s.why; tell(); },
    ...o.client,
  });
  view = { ...state, line: client.status(), door, spend };
  /** What this phone's paid messages cost today. An older Home does not know the question. */
  async function lookSpend() { if (!state.features.includes('spend')) return; const a = await client.send('spend', {}); if (a.ok && a.result) { spend = a.result as unknown as Spend; tell(); } }
  /** Asks Home for the action as it stands now, writes the words for its fields here, and signs them only if they are the ones Home shows and the ones he was reading. */
  async function signed(shown: LinkApproval): Promise<{ ok: true; a: LinkApproval & { challenge: string; passkey?: { id: string; rpId: string } }; digest: string; signature: string } | { ok: false; ack: Ack }> {
    const c = await client.send('approval.challenge', { requestId: shown.requestId });
    if (!c.ok) return { ok: false, ack: c };
    const a = c.result as unknown as LinkApproval & { challenge: string; passkey?: { id: string; rpId: string } };
    const no = (reason: string) => ({ ok: false as const, ack: { id: c.id, ok: false, code: 'stale', reason } });
    if (a.requestId !== shown.requestId || a.capabilityId !== shown.capabilityId || a.shown !== shown.shown) return no('It changed while you were looking at it. Read it again.');
    if (shownText(a) !== a.shown) return no('The words your Mac sent do not say what it would do, so this phone did not sign. Look at it on your Mac.');
    const digest = hex(await sha256(canonicalJson(approvalRecord(a, a.shown, a.challenge))));
    return { ok: true, a, digest, signature: await signText(o.device.keys, approveText(digest, o.device.id)) };
  }
  const patch = (id: string, p: Partial<Sending>) => { state = { ...state, sending: state.sending.map(m => (m.id === id ? { ...m, ...p } : m)) }; tell(); };

  return {
    start: () => client.start(), stop: () => client.stop(), wake: () => client.wake(), lastSeq: () => client.lastSeq(),
    view: () => view, subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
    send: <T extends IntentType>(type: T, body: IntentBodies[T], id?: string): Promise<Ack> => client.send(type, body, id), tell: <T extends IntentType>(type: T, body: IntentBodies[T]) => client.tell(type, body), lookSpend,
    /** A make or an ask. It stands among his works from the moment he asks, and it is over only when Home says so: an answer that never came is not a no, or he would pay
     *  for it twice. */
    async begin<T extends 'make' | 'ask'>(type: T, body: IntentBodies[T], id: string): Promise<Ack> {
      const note = (p: Parameters<typeof asked>[2]) => { state = asked(state, id, p); tell(); }; note({ asking: true });
      const a = await client.send(type, body, id), over = state.works[id]?.done;
      if (a.ok) note({ asking: false }); else if (a.code === 'failed') note(over ? { asking: false } : { asking: false, unsure: true, line: 'Your Mac has not said whether it began' }); else if (a.code === 'interrupted') note({ asking: false, done: true, ok: false, lost: true, line: a.reason ?? 'LocAI on your Mac started again meanwhile. Look there: it may be done, and it may be billed.' }); else note(null);
      return a;
    },
    /** Stops one of them. Home may never have begun it: then it is over here and now. */
    async halt(id: string): Promise<Ack> { const a = await client.send('stop', { make: id }), w = state.works[id]; if (a.ok && a.result?.stopped === 'before it began' && w && !w.done && !w.asking) { state = asked(state, id, { done: true, ok: false, stopped: true, line: 'Stopped. Nothing was sent.' }); tell(); } return a; },
    /** A typed message. It stands in the conversation at once, and says what became of it. */
    async say(text: string): Promise<Ack> {
      const said = text.trim().slice(0, LINK.maxText), id = newIntentId();
      state = { ...state, sending: [...state.sending, { id, text: said, at: Date.now(), state: 'sending' }] }; tell();
      const a = await client.send('say', { text: said }, id), asked = typeof a.result?.turn === 'string' ? a.result.turn : undefined;
      if (!a.ok) patch(id, { state: 'failed', why: a.reason ?? 'Your Mac did not take it.' });
      else if (state.turns.some(t => t.asked === asked && asked)) { state = { ...state, sending: state.sending.filter(m => m.id !== id) }; tell(); }   // she had it before the answer came
      else patch(id, { state: 'sent', ...(asked ? { asked } : {}) });
      return a;
    },
    /** A spoken one, already hers (`voice.heard`): it stands there until her mind has it as a turn. */
    spoken(text: string, asked: string, instead?: string) { if (state.turns.some(t => t.asked === asked)) return;
      if (instead && state.turns.some(t => t.asked === instead)) { state = { ...state, turns: state.turns.map(t => (t.asked === instead ? { ...t, text, asked } : t)) }; tell(); return; }   // he went on speaking: the same message, longer
      state = { ...state, sending: [...state.sending.filter(m => m.asked !== instead || !instead), { id: asked, text, at: Date.now(), state: 'sent', asked }] }; tell(); },
    drop(id: string) { state = { ...state, sending: state.sending.filter(m => m.id !== id) }; tell(); },
    /** One picture of his to the address Home gives for exactly these bytes (v6.8.8.14 s2, B2). For her: her answer comes as this phone's message `turn`. */
    async give(p: { blob: Blob; sha256: string; width: number; height: number }, to: 'her' | 'composer' | 'gallery', text = ''): Promise<{ ok: true; picture?: string; turn?: string } | { ok: false; code?: string; reason: string }> {
      const type = p.blob.type === 'image/png' ? 'image/png' as const : 'image/jpeg' as const, a = await client.send('look', { source: 'phone', for: to, sha256: p.sha256, bytes: p.blob.size, type, width: p.width, height: p.height, ...(text ? { text } : {}) });
      if (!a.ok || typeof a.result?.url !== 'string') return { ok: false, code: a.code, reason: a.reason ?? 'Your Mac did not take the picture.' };
      try {
        const r = await f(a.result.url, { method: 'POST', headers: { 'Content-Type': type }, body: p.blob, cache: 'no-store' }), b = await r.json().catch(() => ({})) as { picture?: string; turn?: string; error?: string; reason?: string };
        if (!r.ok) return { ok: false, code: b.reason, reason: b.error ?? 'Your Mac did not take the picture.' };
        if (b.turn && !state.turns.some(t => t.asked === b.turn)) { state = { ...state, sending: [...state.sending, { id: b.turn, text: text || 'What is this?', at: Date.now(), state: 'sent', asked: b.turn }] }; tell(); }
        return { ok: true, ...(b.picture ? { picture: b.picture } : {}), ...(b.turn ? { turn: b.turn } : {}) };
      } catch { return { ok: false, code: 'gone', reason: `The picture did not reach your Mac.${to === 'her' ? ' Nothing was shown to her.' : ''}` }; }
    },
    /** Stops this one reply. */
    stopReply: (responseId: string) => client.send('stop', { responseId }),
    /** The answer to this message of his, begun or not. */ stopAsked: (asked: string) => client.send('stop', { asked }),
    replyOf(asked: string): string | null { return answerTo(state.turns, state.turns.findIndex(t => t.asked === asked))?.responseId ?? null; },
    /** His yes to exactly what is on the sheet. */
    async approve(shown: LinkApproval): Promise<Ack> {
      const s = await signed(shown); if (!s.ok) return s.ack;
      return client.send('approve', { requestId: s.a.requestId, digest: s.digest, challenge: s.a.challenge, signature: s.signature });
    },
    /** v6.9 s5: a booking's step takes Face ID as well. Everything that takes time is done here, before the touch that Safari shows Face ID for. */
    async prepareFace(shown: LinkApproval): Promise<{ ok: true; face: FaceReady } | { ok: false; ack: Ack }> {
      const s = await signed(shown); if (!s.ok) return s;
      if (!s.a.passkey) return { ok: false, ack: { id: '', ok: false, code: 'no-passkey', reason: 'Your Mac did not name this phone’s passkey. Set it up again in This iPhone.' } };
      const challenge = await sha256(passkeyText(s.digest, o.device.id)) as Uint8Array<ArrayBuffer>;
      return { ok: true, face: { requestId: s.a.requestId, digest: s.digest, challenge: s.a.challenge, signature: s.signature, until: Date.now() + LINK.approvalChallengeMs, options: faceOptions(s.a.passkey, challenge) } };
    },
    /** Both answers, his key's and Face ID's, over the same digest. */
    approveWithFace: (f: FaceReady, passkey: FaceAnswer): Promise<Ack> => client.send('approve', { requestId: f.requestId, digest: f.digest, challenge: f.challenge, signature: f.signature, passkey }),
    decline: (requestId: string) => client.send('decline', { requestId }),
  };
}
export type PocketLink = ReturnType<typeof createPocketLink>;
export { signProof };
export type SleepEvent = EventBodies['sleep'];
