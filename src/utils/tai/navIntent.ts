// ── navIntent.ts (v6.8.5.3 Gate D2) — "take me to Projects": a clear owner request the HOST routes ───────────────────
//
// Navigation authority stays with LocAI. A turn whose WHOLE content is an imperative to go somewhere ("take me to
// Projects", "TAI, open the gallery", "go to Roundtable please") resolves deterministically against the production
// destinations (GLOBAL_DESTINATIONS) and is executed by the persistent TAI host through the same route authority as
// the Universal Composer's /destination commands. The model never navigates and never claims to: TAI's sentence is a
// host sentence, said only AFTER the route has committed ("Here's Projects."), or the truthful failure. A navigation
// verb with no known destination asks which one. Quoted text and questions ("how do I open projects?") are not requests.
import { GLOBAL_DESTINATIONS, type GlobalDestinationId } from '../../globalNavigation';
import { unquoted } from './senses/look';
import { personaWrittenNamePattern } from './personaRecord';
import type { TaiResponder, TaiResponderContext } from './responder';
import { dispatchCapability, registerCapabilityExecutor } from './capabilities/dispatch';
import { setCapabilityNavigatorProbe } from './capabilities/resolve';

export type NavRequest = { kind: 'go'; destination: GlobalDestinationId; label: string } | { kind: 'ask' };

// Spoken/typed names for each destination (lower-case). Forge/Comfy are retired; they are not offered.
const NAMES: Record<GlobalDestinationId, string[]> = {
  tia: ['tia', 'companion'],
  generate: ['generate', 'generation', 'image generation', 'video generation'],
  interact: ['interact', 'chat', 'chats'],
  projects: ['projects', 'project', 'my projects'],
  // Compare is retired; asking for it by name opens the Roundtable that replaced it.
  roundtable: ['roundtable', 'round table', 'roundtables', 'compare', 'comparison', 'comparisons'],
  hub: ['hub', 'the hub', 'mission control'],
  gallery: ['gallery', 'the gallery', 'my gallery', 'assets'],
  accounts: ['accounts', 'account', 'connections', 'settings'],
  forge: [], comfy: [],
};
const VERB = /^(?:please\s+)?(?:can you\s+|could you\s+|would you\s+)?(?:take me|bring me|go|head|switch|navigate|jump|open(?: up)?|show me|pull up|let'?s go)(?:\s+(?:to|over to|back to|into|on to|onto))?\s+/i;

// v6.8.8 Gate T (item 8): her name comes from the persona record (TIA as well as TAI).
const NAME_LEAD = new RegExp(`^\\s*(?:hey\\s+|ok(?:ay)?\\s+)?(?:${personaWrittenNamePattern()})\\b[\\s,.:!-]*`, 'i');

/** A navigation request, a navigation verb with no known destination ('ask'), or null (not a navigation turn). */
export function navigationRequest(text: string): NavRequest | null {
  let t = unquoted(text).replace(NAME_LEAD, '').trim();
  if (!t || /\?\s*$/.test(t) && !/^(?:can|could|would) you\b/i.test(t)) return null;      // a question about navigation is not one
  t = t.replace(/[.!\s]+$/, '').replace(/\s*,?\s*(?:please|thanks|thank you|now)$/i, '').trim().replace(/\?$/, '');
  const m = VERB.exec(t);
  if (!m) return null;
  const rest = t.slice(m[0].length).toLowerCase().replace(/^(?:the|my)\s+/, '').replace(/\s+(?:page|workspace|space|section|tab|screen)$/, '').trim();
  if (!rest || rest.split(/\s+/).length > 4) return rest ? null : { kind: 'ask' };
  for (const d of GLOBAL_DESTINATIONS) {
    if (d.id === 'forge' || d.id === 'comfy') continue;
    if ([d.id, d.label.toLowerCase(), ...NAMES[d.id]].includes(rest)) return { kind: 'go', destination: d.id, label: d.label };
  }
  // "open my camera" / "show me the screen" belong to the look grammar; only clear place words ask "which destination?"
  return /\b(?:page|workspace|space|section|place|tab|area)\b/.test(t.toLowerCase()) ? { kind: 'ask' } : null;
}

// ── the host's navigator (the persistent TAI host registers it; 'committed' only once the route has committed) ──────
export type NavOutcome = 'committed' | 'already' | 'failed';
type Navigator = (destination: GlobalDestinationId) => Promise<NavOutcome>;
let navigator: Navigator | null = null;
export function setTaiNavigator(fn: Navigator | null): () => void { navigator = fn; return () => { if (navigator === fn) navigator = null; }; }
export const taiCanNavigate = () => !!navigator;
setCapabilityNavigatorProbe(taiCanNavigate);

/* v6.8.6.2 Gate B — the destination change runs through the governed dispatcher as capability `nav.open` (a host rule:
   read-class, nothing leaves the Mac, never model-callable). The recognizer above and every sentence below are unchanged. */
registerCapabilityExecutor('nav.open', async (args) => {
  if (!navigator) return { value: 'failed' as NavOutcome };
  let outcome: NavOutcome = 'failed';
  try { outcome = await navigator(args.destination as GlobalDestinationId); } catch { outcome = 'failed'; }
  return { value: outcome, evidence: { destination: String(args.destination), outcome } };
});

const offered = () => GLOBAL_DESTINATIONS.filter(d => d.id !== 'forge' && d.id !== 'comfy').map(d => d.label).join(', ');

/** Run a navigation turn on the host and return TAI's truthful sentence, or null when the turn is not navigation. */
export async function hostNavigate(text: string, turn: { turnId?: string; sessionId?: string } = {}): Promise<{ text: string; reason: string } | null> {
  const req = navigationRequest(text);
  if (!req) return null;
  if (req.kind === 'ask') return { text: `Which destination? ${offered()}.`, reason: 'Navigation requested without a known destination: asked which one. Nothing opened.' };
  if (!navigator) return { text: `I can't open ${req.label} from here right now. Use the top navigation.`, reason: 'No host navigator registered; nothing opened.' };
  const run = await dispatchCapability<NavOutcome>({ id: 'nav.open', args: { destination: req.destination }, requestedBy: 'owner-intent', ...(turn.turnId ? { turnId: turn.turnId } : {}), ...(turn.sessionId ? { sessionId: turn.sessionId } : {}), why: `Open ${req.label}` });   // Gate S R2: the receipt carries its turn
  if (run.status === 'refused') return { text: run.reason, reason: `Navigation refused by the capability policy: ${run.reason}` };
  const outcome: NavOutcome = run.status === 'ran' ? run.result!.value : 'failed';
  return outcome === 'committed' ? { text: `Here's ${req.label}.`, reason: `Host navigation to ${req.destination} committed; said after the route changed.` }
    : outcome === 'already' ? { text: `You're already in ${req.label}.`, reason: `Already at ${req.destination}; nothing changed.` }
    : { text: `I couldn't open ${req.label}. You're still where you were.`, reason: `Host navigation to ${req.destination} did not commit; no arrival claimed.` };
}

/** Wrap a local responder: clear navigation turns are answered by the host (after the route commits), never the model. */
export function withNavigation<T extends TaiResponder>(responder: T): T {
  const wrapped = Object.create(responder) as T;
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    const nav = await hostNavigate(text, { turnId: context.currentTurnId, sessionId: context.sessionId });
    if (!nav) return responder.respond(text, context);
    context.onRoute?.({ answeredBy: 'none', tier: 'rules', reason: nav.reason });
    context.onText?.(nav.text);
    return nav.text;
  };
  return wrapped;
}

/* Dev builds only: the evidence harness (Playwright) drives a conversational navigation turn through the same host path the
   local responders use, without a local model running. */
if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV) (globalThis as { __taiHostNavigate?: typeof hostNavigate }).__taiHostNavigate = hostNavigate;
