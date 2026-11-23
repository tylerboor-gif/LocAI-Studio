// ── micIntent.ts (v6.8.6 Gate E) — "use my iPhone mic", "use the Mac mic", "use the default mic" ──
// Deterministic host handling (like navigation): the owner's words pick from the inputs LocAI Voice last listed, with the
// camera picker's rules (a kind word, or a device's distinctive name words; several matches → TIA asks which). The choice
// applies the next time the microphone starts and never changes the macOS system input setting.
import type { TaiResponder, TaiResponderContext } from './responder';
import { loadMicPrefs, chooseMic, listMicInputs, type MicInput } from './micPrefs';
import { dispatchCapability, registerCapabilityExecutor } from './capabilities/dispatch';

/* v6.8.6.2 Gate B — the choice is applied by the governed dispatcher as capability `mic.choose` (create-class host rule,
   Run freely by default: the v6.8.6 behavior). Recognition and the spoken sentences are unchanged. */
registerCapabilityExecutor('mic.choose', async (args) => {
  const uid = typeof args.uid === 'string' && args.uid ? args.uid : null;
  chooseMic(uid, uid ? String(args.name ?? '') : null);
  return { value: uid, evidence: { uid: uid ?? 'system-default' } };
});

export type MicChoice = { uid: null } | { uid: string; name: string } | { ambiguous: string[] } | { none: string };
const REQUEST = /^\s*(?:(?:hey|ok(?:ay)?)\s+)?(?:tai[\s,.:!-]+)?(?:please\s+)?(?:(?:can|could)\s+you\s+)?(?:use|switch to|change to|listen (?:through|with|on))\s+(?:my\s+|the\s+|your\s+)?(.{1,60}?)\s+(?:mic|microphone)\b[\s.!?]*$/i;
const GENERIC = new Set(['mic', 'microphone', 'my', 'the', 'input', 'audio', 'fixture']);
const words = (s: string) => s.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^\p{L}\p{N} ]+/gu, ' ').split(/\s+/).filter(w => w.length >= 2 && !GENERIC.has(w));

/** The microphone named by the owner's request, or null when the turn is not a microphone request. */
export function micChoiceRequest(text: string, inputs: readonly MicInput[]): MicChoice | null {
  const m = REQUEST.exec(text);
  if (!m) return null;
  const said = m[1].toLowerCase().trim();
  if (/^(?:default|system(?: default)?|normal|usual|mac'?s default)$/.test(said)) return { uid: null };
  const kind = /\b(?:iphone|phone)\b/.test(said) ? 'iphone' : /\b(?:mac|built ?in|internal)\b/.test(said) ? 'built-in' : /\busb\b/.test(said) ? 'usb' : /\b(?:bluetooth|airpods)\b/.test(said) ? 'bluetooth' : null;
  let hits = kind ? inputs.filter(i => i.kind === kind) : [];
  if (!hits.length) { const w = words(said); hits = w.length ? inputs.filter(i => { const iw = words(i.name); return w.every(x => iw.includes(x)); }) : []; }
  if (hits.length === 1) return { uid: hits[0].uid, name: hits[0].name };
  if (hits.length > 1) return { ambiguous: hits.map(h => h.name) };
  return { none: kind === 'built-in' ? 'This Mac reported no built-in microphone.' : kind === 'iphone' ? 'I don’t see your iPhone’s microphone right now. Unlock the iPhone near this Mac with Continuity on, then try again.' : `I don’t see a microphone called ${m[1].trim()}.` };
}

/** Wrap a TAI responder (voice modes) with the microphone request. Lists inputs first when none are known yet. */
export function withMicChoice<T extends TaiResponder>(responder: T, deps: { list?: typeof listMicInputs } = {}): T {
  const wrapped = Object.create(responder) as T;
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    if (!REQUEST.test(text)) return responder.respond(text, context);
    let inputs = loadMicPrefs().known;
    try { inputs = (await (deps.list ?? listMicInputs)()).inputs; } catch { /* the last listing stands */ }
    const c = micChoiceRequest(text, inputs);
    if (!c) return responder.respond(text, context);
    let reply: string;
    if ('none' in c) reply = c.none;
    else if ('ambiguous' in c) reply = `Which one: ${c.ambiguous.join(', or ')}?`;
    else {
      const run = await dispatchCapability({ id: 'mic.choose', args: { uid: c.uid ?? '', name: c.uid ? c.name : '' }, requestedBy: 'owner-intent', turnId: context.currentTurnId, sessionId: context.sessionId, signal: context.signal, why: 'Choose a microphone' });
      reply = run.status === 'ran' ? `Okay, I’ll use ${c.uid ? c.name : 'the system default microphone'} from the next time the mic starts. Your Mac’s own input setting stays as it is.` : run.reason;
    }
    context.onRoute?.({ answeredBy: 'none', tier: 'rules', reason: 'Microphone choice (host rule).' });
    context.onText?.(reply);
    return reply;
  };
  return wrapped;
}
