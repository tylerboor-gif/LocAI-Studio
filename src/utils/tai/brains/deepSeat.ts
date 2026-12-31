// ── brains/deepSeat.ts (v6.8.8.2 Gate B) — who sits in the hybrid's deep seat ─────────────────────────────────────────────
// Ty, 11-24: "PCC (Apple Private Cloud Compute) becomes her deep brain by default"; AFM keeps the typed decision, routing and
// light answers; Qwen becomes on demand. The hybrid (hybridBrain.ts) hands every non-Apple answer to ONE responder: the
// decision's `qwen` (read "deep"), the thread it holds, web answers, host reads, the head start. This is that responder.
//
// Per turn it picks who answers and says which and why on the route (`deepBrain`, `deepWhy`). The private cloud gets what
// Qwen gets: it is Qwen's own responder on the launcher's private-cloud transport (qwenResponder.ts `transport: 'pcc'`).
// v6.8.8.2 after Gate B (Ty, 11-25; replaces B2's Qwen fallback and B4's start-up):
//   B7 · Qwen stays unloaded unless Ty picks him: the "Deep brain: Qwen" setting, his "Qwen first", or asking for Qwen by
//        name as the typed decision reads it (`routeRequest`; the router's "ask Qwen" rule stays for the obvious case).
//        pcc1-qwen-cold measured 12 s, too long to appear mid-conversation. A deep turn falls back private cloud → Apple
//        on device (already resident; no cold load): Apple's quota approaching or reached (one plain line the first time
//        in a day, naming Apple on device), fm serve down or the private cloud unavailable, the cloud not allowed (zero
//        egress, unreadable settings), a private-cloud error, timeout or abort before any text. When Qwen does load,
//        she says so once ("Loading Qwen."). Qwen still stops after QWEN_IDLE_STOP_MS unused.
//   B6 · a picture turn goes to the private-cloud responder, which shows the picture to Apple's private cloud when it
//        takes pictures (pcc-1's pcc1-image) and may be used, and otherwise to Apple's on-device model (respondImage
//        through LocAI Senses, as senses/deskLook.ts does); to Qwen only when Ty chose Qwen. "Raw pixels never leave the
//        Mac" was a planner suggestion, never Ty's rule.
//   B3 · no speculative private-cloud call: a head start carries `hold`; nothing is sent until the decision names the seat.
// v6.8.8.7 session 2 (Gate D, the depth chart; replaces B7's fallback to Apple on device):
//   D2 · when the private cloud cannot answer (at its limit in LocAI's own account, fm serve down, cloud not allowed, or an
//        error before any word), Cloud Pro answers if it can (brains/cloudPro.ts); if not, she tells him and he chooses:
//        try again, or Qwen (brains/deepChoice.ts: the pills beside the composer; a standing choice in Abilities). She
//        says once, in LocAI's own marked line, when the answering brain changes.
//   D3 · Apple on device no longer takes deep turns: its separate `deep` session kept its own transcript, out of reach of
//        the hybrid's clean-up, with what LocAI read written into its prompt; on 12-07 it said one line to four unrelated
//        questions. Apple still answers what the routing decision calls light (hybridBrain.ts).
//   D4 · whether the private cloud is ready is read at the start of every deep turn (the launcher's status), and forgotten
//        when a call fails, so a closed Terminal window is known before the next turn sends anything.
// v6.8.8.8 session 9 (Track 2, Gate P): Cloud Pro when he asks for it.
//   P1 · "Ask Cloud Pro" beside the composer (TaiDeepChoice.tsx, deepChoice.ts armCloudPro) marks his next message; the
//        hybrid hands that one message here with `deepPick: 'cloud-pro'`, and Cloud Pro answers it (the stage says she is
//        thinking it over with Cloud Pro). The message after goes back to the chart.
//        v6.8.8.8 s10 (P1, P2): the pill is gone; he asks in his own words ("Ask Cloud Pro, …", deepChoice.ts askedBrainOf)
//        and the hybrid hands that turn here the same way. Cloud Pro is asked as under the standing choice (s9A D2): its
//        instructions carry the bridge line, and its hand-off token sends the same turn on to the chart with its tools
//        (Cloud Pro is not asked again that turn). A plain answer: 1 Cloud Pro call, 0 private-cloud calls.
//   P2 · the standing choice "Cloud Pro" (DEEP_BRAIN_OPTIONS, between Private cloud and Qwen) keeps the private cloud in the
//        seat (loadDeepBrain reads it as `pcc`: the cloud consent, deep brain first and the command read are as they are) and
//        hands Cloud Pro the turns that need no tool. Which turns need a tool is read from what the turn's own brains do, never
//        from his words: LocAI's own record first (a Mac command the on-device read named and could not do, `tried`; a
//        look-up LocAI already made, `hostRead` / `hostData`), then the private cloud itself, asked with its tools as on every
//        deep-first turn: when it calls a tool, its turn stands (the look-up, remember, an errand's answer, a Mac command); when
//        it calls none, its words are held back and Cloud Pro answers instead. If Cloud Pro then cannot (its limit, not set up,
//        a failure), the private cloud's held words are the answer, so the fallback costs no second call; the limit is said once.
import { bindSignalToTurn } from '../origin/turnOrigin';   // v6.8.8.13 s5 (Gate 0)
import { seatPhraser, type DonePhraser } from '../mac/herWords';   // v6.8.8.9 s7 (Gate N)
import { seatedName } from '../localModels';   // v6.8.8.9 s5 (0.3)
import { noteDeepChange } from './deepChange';   // v6.8.8.9 s6 (0b.5)
import type { TaiResponder, TaiResponderContext } from '../responder';
import type { LocalBrainPreference } from '../localBrain';
import { lookFor, lookRequest, lookClarifying } from '../senses/look';

import { loadCloudPrefs, saveCloudPrefs } from '../cloudPrefs';
import { invalidatePccAccount, setMeanwhileWords } from './pccAccount';
import { loadDeepFallback, offerDeepChoice, type DeepFallback } from './deepChoice';
import { deepToolsOn, setDeepSettingReader, toolWordingNow, type DeepSeatBrain } from '../router/intents';
import { TURN_TOOLS, TURN_TOOLS_RULE, CALCULATE_TOOL, errandTool, wordedTools, toolRuleFor } from '../turn/tools';
import { browserUseAllowed } from '../browser/browserUsePrefs';   // v6.8.8.10 s4 (B4)
/** s4 (B4): the paid brain, with his Browser computer use switch on, is offered the errand tool for a task on a site as well. */
export const webErrandsFor = (brain?: DeepSeatBrain): boolean => brain === 'paid' && browserUseAllowed();
/** The five and calculate (v6.8.8.8 s1 D3: offered to every deep brain), the errand tool as it stands (v6.9 s6 A1); host.ts gives the whole list. */
const defaultTools = (c?: TaiResponderContext, brain?: DeepSeatBrain): TurnToolList => { const errand = errandTool({ question: c?.errandQuestion, earlier: c?.errandEarlier, web: webErrandsFor(brain) });
  return [...TURN_TOOLS.map(t => t.function.name === 'start_errand' ? errand as typeof t : t), CALCULATE_TOOL]; };
type TurnToolList = ReadonlyArray<typeof TURN_TOOLS[number]>;
import { runDeepTool, firstKnownCall, NO_WORDS_LINE, type DeepToolCall, type DeepToolDeps } from '../turn/deepTools';
import { startedOnTurn } from '../capabilities/actionTruth';   // v6.8.8.9 s8 (0.1)
import { paidMaySee } from './paidSight';   // v6.8.8.10 s3 (Gate C2)
import type { PrimeNextInput } from '../qwenResponder';   // v6.8.8.9 s2 (A3)
import { DEFAULT_LOCAL_MODEL, DEEP_BRAIN_KEY, LOCAL_MODEL_PROFILES, localModelKeyNow, localKeyOfStored, rememberLocalModel, seatedLocalModel } from '../localModels';   // v6.8.8.9 s2 (E3); s4 (G2)
import { loadTaiTransportPreference, saveTaiTransportPreference } from '../voicePrefs';   // v6.8.8.9 s2 (E2)
import { setQueryWriterChain, type QueryWriterId } from '../browser/queryWriter';
import { qwenToolsOn } from './localSeat';   // v6.8.8.11 s3 (Gate C)
import { cloudProReadiness, CLOUD_PRO_RECIPE, type CloudProReady } from './cloudPro';
import { beginWork, endWork } from '../hands/events';
import { subscribeTaiPrefs, taiPrefGet, taiPrefSet } from '../prefsStore';

/** The setting: who holds the deep seat. */
export type DeepBrain = 'pcc' | 'qwen';
/** v6.8.8.8 s9 (P2): what he chose in the Deep brain selector. `cloud-pro` keeps the private cloud in the seat (DeepBrain `pcc`)
 *  and hands Cloud Pro the turns that need no tool. */
export type DeepBrainChoice = DeepBrain | 'cloud-pro' | /** v6.8.8.9 s4 (G2): a local profile's key (scripts/local-models.json) */ (string & {});
/** Who answered a deep turn: the private cloud, Cloud Pro (D1, when the private cloud cannot), Qwen, or (v6.8.8.7 s3, L1)
 *  the paid brain he chose. */
export type DeepAnswerer = 'pcc' | 'qwen' | 'cloud-pro' | 'paid';
/** Why. `limited`: the private cloud is at its limit in LocAI's account (A2); `chosen-qwen`: he pressed Ask Qwen (D2). */
export type DeepWhy = 'private-cloud' | 'setting' | 'cloud-off' | 'image' | 'asked-qwen' | 'qwen-first' | 'chosen-qwen' | 'limited' | 'serve-down' | 'pcc-error' | /** v6.8.8.7 s3 (F5): its Terminal window is not open */ 'window-closed'
  | /** v6.8.8.7 s3 (L1.3): he chose the paid brain on its card; he pressed "Ask" with its name */ 'paid-chosen' | 'chosen-paid'
  | /** v6.8.8.8 s9 (P1): he pressed Ask Cloud Pro */ 'chosen-cloud-pro' | /** P2: his standing choice, a turn that needed no tool */ 'cloud-pro-chosen'
  | /** P2: his standing choice, a turn that needed a tool: the private cloud's */ 'needs-tool' | /** P1/P2: Cloud Pro could not (the route's cloudProTurn.fellBack says why) */ 'cloud-pro-cannot';
export { DEEP_BRAIN_KEY };   // v6.8.8.9 s4 (G2): kept in localModels.ts, which reads the local model it names
/* v6.8.8.9 s1 Gate C (C1): router/intents.ts reads his setting through this (deepSeatNow: the local seat while it is Qwen). */
setDeepSettingReader(() => loadDeepBrain());
/** v6.8.8.8 s9 (P2): Cloud Pro's line in the selector: what it is and what it is not. */
export const CLOUD_PRO_OPTION_LINE = 'Cloud Pro: deeper thinking, a whole reply after a wait, no tools; about 50 a day. A question that needs a tool (a look-up, remembering, an errand, a Mac command) goes to the private cloud for that turn; at its limit the private cloud answers.';
/* v6.8.8.9 s2 (E3): the third choice is named by the profile of the model on this Mac (scripts/local-models.json), "On this
   Mac: Qwen 3.5 4B"; his stored value stays `qwen`. */
export const LOCAL_OPTION_LABEL = `On this Mac: ${DEFAULT_LOCAL_MODEL.label}`;
/* v6.8.8.9 s4 (Gate S1, Ty 12-14): two rows. "Apple's cloud": Private cloud, Cloud Pro. "On this Mac": one choice per local
   model, by its profile's label and key (TaiModelSettings.tsx shows those whose folder is on this Mac). */
export const CLOUD_OPTIONS: ReadonlyArray<{ value: DeepBrainChoice; label: string; line?: string }> = [{ value: 'pcc', label: 'Private cloud' }, { value: 'cloud-pro', label: 'Cloud Pro', line: CLOUD_PRO_OPTION_LINE }];
export const localOptions = (): ReadonlyArray<{ value: DeepBrainChoice; label: string; tint: string }> => LOCAL_MODEL_PROFILES.map(p => ({ value: p.key, label: p.label, tint: p.tint }));
export const DEEP_BRAIN_OPTIONS: ReadonlyArray<{ value: DeepBrainChoice; label: string; line?: string }> = [...CLOUD_OPTIONS, ...localOptions()];
/* v6.8.8.9 s2 (E2, Ty 12-14: "Retire the Qwen model card"): the Qwen card left the side rail. A saved choice of it (its
   modes, spoken or text only) becomes the Apple + deep brain card with Deep brain set to the model on this Mac, once; its
   settings sections are on that card. Stored conversations and telemetry that name the old modes still read. */
export function retireQwenCard(): boolean {
  const saved = loadTaiTransportPreference();
  if (saved !== 'qwen-local' && saved !== 'qwen-text') return false;
  saveDeepBrain('qwen'); saveTaiTransportPreference('qwen-apple');
  return true;
}
/** [default] B4: Qwen is stopped after ten minutes unused while the private cloud holds the deep seat. */
export const QWEN_IDLE_STOP_MS = 10 * 60_000;
/** B7: said once each time Qwen is loaded for a turn. */
/* v6.8.8.9 s4 (G3): named by the local model in the seat (its profile's label). */
export const localLoadingLine = (): string => `Loading ${seatedLocalModel().label}.`;
export const QWEN_LOADING_LINE = `Loading ${DEFAULT_LOCAL_MODEL.label}.`;
const ASKED_QWEN = /^\s*(ask|use)\s+qwen\b/i;   // the router's own obvious-case rule; the typed decision reads the rest

// v6.8.8.13 s3 (Gate A1): through prefsStore.ts, so TIA Home reads the choice he made in a window (localStorage was the browser's alone).
/** B9 (Ty, 11-25): one control. A saved choice is read as it is; anything else stored reads Qwen (fail closed). With
 *  nothing saved yet, the retired Apple Cloud switch is migrated: Apple Cloud off → Qwen, on → Private cloud; cloud settings
 *  that cannot be read → Qwen (nothing leaves the Mac until Ty chooses), and nothing is saved then. */
export function loadDeepBrain(): DeepBrain {
  let v: string | null = null;
  try { v = taiPrefGet(DEEP_BRAIN_KEY); } catch { return 'qwen'; }
  if (v === 'pcc' || v === 'qwen') return v;
  if (v === 'cloud-pro') return 'pcc';   // v6.8.8.8 s9 (P2): Cloud Pro sits on the private cloud's seat
  if (localKeyOfStored(v)) return 'qwen';   // v6.8.8.9 s4 (G2): a local profile's key: a model on this Mac holds the seat
  if (v != null) return 'qwen';
  const p = loadCloudPrefs();
  if (p.unreadable) return 'qwen';
  const migrated: DeepBrain = p.appleCloud ? 'pcc' : 'qwen';
  if (!p.appleCloud && !p.appleCloudOffBySwitch) saveCloudPrefs({ appleCloudOffBySwitch: true });   // v6.9 s4: no brain was picked yet, so only the switch turned it off
  try { taiPrefSet(DEEP_BRAIN_KEY, migrated); } catch { /* read again next time */ }
  return migrated;
}
/** Saving the one control also sets the Apple Cloud lane's consent to match (the capability list and MacGPT's settings read
 *  it): Private cloud turns it on, Qwen turns it off. Zero egress is separate and stays the hard off. */
/** v6.8.8.8 s9 (P2): his choice as the selector shows it (Cloud Pro, or the seat). */
export function loadDeepBrainChoice(): DeepBrainChoice {
  try { if (taiPrefGet(DEEP_BRAIN_KEY) === 'cloud-pro') return 'cloud-pro'; } catch { /* read as the seat */ }
  const seat = loadDeepBrain();
  return seat === 'qwen' ? localModelKeyNow() : seat;   // G2: the local model by its key (his stored `qwen` reads as Qwen's)
}
/** v6.9 s4 (Gate 0): Apple cloud is off because he turned it off with its switch (or his settings cannot be read), so only the
 *  Mac may turn it on again. A model on this Mac being picked turns the lane off too, and that is no such ruling. Settings
 *  saved before the switch was recorded: a cloud brain chosen with the lane off can only have come from the switch. */
export function appleCloudOffAtMac(): boolean {
  const p = loadCloudPrefs();
  if (p.unreadable || p.appleCloudOffBySwitch) return true;
  if (p.appleCloud) return false;
  try { const v = taiPrefGet(DEEP_BRAIN_KEY); return v == null || v === 'pcc' || v === 'cloud-pro'; } catch { return true; }
}
/** `remote`: a paired phone picked it. A phone never undoes the switch: a cloud brain is refused before it comes here
 *  (link/mindSide.ts pickBrain), and here it changes nothing. `lent`: seated for one replay (insights/runSeat.ts), which is no
 *  choice of his, so the switch's off stays on the record. */
export function saveDeepBrain(v: DeepBrainChoice, o: { remote?: boolean; lent?: boolean } = {}): void {
  // G2: `qwen` (a caller that means "the model on this Mac") stores the local model he chose last; a profile's key is stored as it is.
  const local = v === 'qwen' ? localModelKeyNow() : localKeyOfStored(v), stored = local ?? v;
  const offAtMac = appleCloudOffAtMac();   // read before the choice below is stored: the stored brain is part of the answer
  if (o.remote && !local && offAtMac) return;
  if (local) rememberLocalModel(local);
  try { taiPrefSet(DEEP_BRAIN_KEY, stored); } catch { /* the earlier choice stands */ }
  saveCloudPrefs({ appleCloud: !local, appleCloudOffBySwitch: offAtMac && (!!local || o.lent === true) });   // Cloud Pro is Apple's cloud too; a cloud brain picked at the Mac ends the switch's off, a local one keeps it
  noteDeepChange();   // v6.8.8.9 s6 (0b.5): an error line from before this choice is not his now (deepChange.ts)
  deepRevision++; for (const f of [...deepListeners]) f();
}
/** v6.8.8.9 s6 (0b.5): when he last changed the Deep brain in this run of LocAI (deepChange.ts). */
export { deepBrainChangedAt } from './deepChange';
/* v6.8.8.2 U5: what shows the deep brain (the model card, its facts line) follows the setting as it changes. */
let deepRevision = 0;
const deepListeners = new Set<() => void>();
export const subscribeDeepBrain = (f: () => void) => { deepListeners.add(f); return () => { deepListeners.delete(f); }; };
export const deepBrainRevision = () => deepRevision;
/* Chosen in a window while TIA Home runs, or read for the first time from the Mac's copy: its readers here follow. */
subscribeTaiPrefs((key, elsewhere) => { if (key === '*' || (elsewhere && key === DEEP_BRAIN_KEY)) { deepRevision++; for (const f of [...deepListeners]) f(); } });

/* v6.8.8.6 session 3 (C6): which brain answers deep turns right now, as the last availability check found it, for the
   model card. Cause: availability() said "ready" whenever nothing was ready (its last line), and the card only named the
   setting ("Apple's private cloud") even when Apple on device or Qwen would answer. */
export interface DeepNow { brain: DeepAnswerer | null; reason: string | null; at: number }
let deepNow: DeepNow | null = null;
const deepNowListeners = new Set<() => void>();
export const lastDeepNow = () => deepNow;
export const subscribeDeepNow = (f: () => void) => { deepNowListeners.add(f); return () => { deepNowListeners.delete(f); }; };
function noteDeepNow(brain: DeepAnswerer | null, reason: string | null): void { deepNow = { brain, reason, at: Date.now() }; for (const f of [...deepNowListeners]) { try { f(); } catch { /* a reader never breaks the check */ } } }

/** A turn about a picture or a look (B6): the private-cloud responder takes it; Cloud Pro takes no pictures. Pure. */
export const pictureTurn = (i: { text: string; context: Pick<TaiResponderContext, 'routeIntent'>; image?: boolean }): boolean =>
  !!(i.image || i.context.routeIntent === 'look' || lookFor(i.text) || lookRequest(i.text) || lookClarifying());
/** Who answers this deep turn, and why; `none`: the private cloud cannot, and the depth chart decides (D2). Pure. */
export function chooseDeep(i: { setting: DeepBrain; text: string; context: Pick<TaiResponderContext, 'routeIntent' | 'routeRequest' | 'deepPick'>; preference: LocalBrainPreference; limited: boolean; pccReady: boolean; image?: boolean;
  /** House rule 1: zero egress, or cloud settings that cannot be read, keep every turn on this Mac. */ cloudAllowed?: boolean }): { brain: 'pcc' | 'qwen' | 'none'; why: DeepWhy } {
  if (i.setting === 'qwen') return { brain: 'qwen', why: 'setting' };
  if (i.preference === 'qwen-first') return { brain: 'qwen', why: 'qwen-first' };
  if (i.context.deepPick === 'qwen') return { brain: 'qwen', why: 'chosen-qwen' };
  if (i.context.routeRequest === 'qwen' || ASKED_QWEN.test(i.text)) return { brain: 'qwen', why: 'asked-qwen' };
  // B6: the private-cloud responder takes every picture turn; it shows the picture to the private cloud or to Apple on device.
  if (pictureTurn(i)) return { brain: 'pcc', why: 'image' };
  if (i.cloudAllowed === false) return { brain: 'none', why: 'cloud-off' };
  if (i.limited) return { brain: 'none', why: 'limited' };
  if (!i.pccReady) return { brain: 'none', why: 'serve-down' };
  return { brain: 'pcc', why: 'private-cloud' };
}
const abortError = () => new DOMException('Deep seat cancelled', 'AbortError');

/* ── D2: her words when the private cloud cannot answer (LocAI's own lines, host-marked; never given to a model) ── */
const clock = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
type CannotWhy = 'limited' | 'serve-down' | 'pcc-error' | 'cloud-off' | 'window-closed';
/* v6.8.8.7 s3 (F5): on 12-08 every deep turn got fm's "not available in this context" (the private cloud's Terminal
   window was not open) in about 10 ms and she said "Apple's private cloud didn't answer that" each time. That is the
   private cloud down, not a failed answer: the launcher starts its route choice again (the window) and she says so. */
const cannot = (why: CannotWhy, until: number | null) => why === 'limited' ? `Apple's private cloud is at its limit${until ? ` until about ${clock(until)}` : ''}`
  : why === 'window-closed' ? "Apple's private cloud needs its own Terminal window, which isn't open; LocAI is reopening it"
  : why === 'serve-down' ? "Apple's private cloud isn't running right now" : why === 'cloud-off' ? 'Nothing may leave this Mac right now' : "Apple's private cloud didn't answer that";
/** The one line when the answering brain changes. Pure. */
export function switchLine(to: DeepAnswerer, why: CannotWhy | null, until: number | null): string {
  if (to === 'pcc' || !why) return "Apple's private cloud is answering again.";
  return `${cannot(why, until)}, so ${to === 'cloud-pro' ? 'Cloud Pro is answering' : `${seatedName()} is answering on this Mac`}.`;
}
/** What she says when no brain of the chart could answer and he chooses (the pills are beside the message box). Pure.
 *  v6.8.8.7 s3 (L1.3): with a paid model chosen and able to answer, it is one of the choices, by name. */
export function askLine(why: CannotWhy, until: number | null, o: { cloudProTried: boolean; retry: boolean; paid?: string | null }): string {
  const head = `${cannot(why, until)}${o.cloudProTried ? ", and Cloud Pro couldn't answer either" : ''}.`;
  const paid = o.paid ? `, or ask ${o.paid} on your own key` : '';
  return o.retry ? `${head} You can try again, or have ${seatedName()} answer on this Mac${paid}: the choice is beside the message box.`
    : `${head} You can have ${seatedName()} answer on this Mac${paid} (the choice is beside the message box)${until ? `, or ask again after about ${clock(until)}` : ''}.`;
}
/* ── L1.3: the paid brain's own lines (LocAI's, host-marked; never given to a model) ── */
/** Said with its first words when it starts answering (before it answers). Pure. */
export const paidAnsweringLine = (name: string) => `${name} is answering.`;
/** Said once, when the paid brain he chose cannot answer and the chart goes on. Pure. */
export function paidCannotLine(name: string, why: 'no-key' | 'failed' | 'withheld' | 'switch-off', withheld?: string): string {
  return why === 'no-key' ? `${name} has no key in Accounts, so the next brain in line answers.`
    : why === 'switch-off' ? `Paid brain is off in Abilities › Overview, so the next brain in line answers.`   // s5 Z0.2
    : why === 'withheld' ? `${name} may not see ${withheld ?? 'what this needs'}, so the next brain in line answers.`
    : `${name} didn't answer that, so the next brain in line answers.`;
}
/* ── v6.8.8.8 s9 (Gate P): Cloud Pro's own lines (LocAI's, host-marked; never given to a model) ── */
/** The stage's line while Cloud Pro works on a turn. */
export const CLOUD_PRO_THINKING = 'Thinking it over with Cloud Pro';
export const CLOUD_PRO_WORK_ID = 'deep-seat-cloud-pro';
export type CloudProCannot = 'limited' | 'not-set-up' | 'unavailable' | 'failed' | 'cloud-off' | 'picture';
/** Said when Cloud Pro was his pick or his choice and cannot answer this turn; `to` is who answers instead. Pure. */
export function cloudProCannotLine(why: CloudProCannot, until: number | null = null, to = "Apple's private cloud is answering"): string {
  return why === 'limited' ? `Cloud Pro is at its limit${until ? ` until about ${clock(until)}` : ''}, so ${to}.`
    : why === 'not-set-up' ? `“TAI Cloud Pro” isn't on this Mac, so ${to}. ${CLOUD_PRO_RECIPE}`
    : why === 'unavailable' ? `LocAI couldn't reach Cloud Pro just now, so ${to}.`
    : why === 'cloud-off' ? "Nothing may leave this Mac right now, so Cloud Pro wasn't asked."
    : why === 'picture' ? "Cloud Pro takes no pictures, so Apple's private cloud is looking."
    : `Cloud Pro didn't answer that, so ${to}.`;
}
/* v6.8.8.8 s9A (D2, Ty 12-13: "Definitely don't double dip where it isn't necessary"). Under his standing choice Cloud Pro
   answers a deep turn first, alone (1 Cloud Pro call, no private-cloud call). Its instructions carry one line naming what
   LocAI has tools for; when the turn needs one, Cloud Pro replies with only LocAI's hand-off token, and the same turn goes to
   the private cloud with its tools (1 Cloud Pro call and 1 private-cloud call). */
/** D2: LocAI's declared hand-off token (never said: matched, then dropped). */
export const CLOUD_PRO_HANDOFF_TOKEN = 'LOCAI_TOOLS_NEEDED';
/** v6.8.8.11 s3 (A1): it names her eyes too, so "fit check" under Cloud Pro goes to a brain that can look. */
/** D2: the one line Cloud Pro's instructions carry (a turn fact, as the private cloud's prompt carries its facts). */
export const CLOUD_PRO_BRIDGE_LINE = `LocAI has tools for web search, his calendar and reminders, memory, reading and typing in his windows, looking through his camera or at his screen, and errands. When this turn needs one of them, reply with only ${CLOUD_PRO_HANDOFF_TOKEN}.`;
/** D2: whether Cloud Pro's whole reply is the hand-off token (whitespace, quotes and closing punctuation aside). Pure. */
/* v6.8.8.9 s8 (0.1). Cause (Ty's 12-18 conversation tai-mxtnhkst-yg6gjc, r1, Gemma in the seat: "Type milk and eggs in
   notes" was read on this Mac as acting in an app (router/commandRead.ts `in_app`) and handed to the deep brain, which
   answered "I've typed "milk and eggs" into Notes." with no tool call; it was spoken, and said again when he asked "Are you
   sure?"). Nothing after the read used the fact that the turn was read as an act. Now, on such a turn, her words are held;
   when her answer ends with no call and nothing ran on the turn, she is asked once more, silently, as the cure round asks
   (the `tried` slot); a call then runs as any call; with none, LocAI's own line is said. Every seat. */
export const ACT_ROUND_LINE = 'You answered without calling a tool, so nothing was typed or pressed on this Mac. Call the tool now, or say in one sentence that it was not done.';
/* v6.8.8.9 s8 (0.3). Cause (Ty's 12-18 replay under Gemma, "As she is", c1: the row's reply was empty): session 2's C2 gave
   LocAI's line after a tool that ran and said nothing; the local seat answering with no call and no words left the turn
   silent. Now LocAI says so in its own line, marked as LocAI's. */
export { NO_WORDS_LINE } from '../turn/deepTools';   // v6.8.8.10 s1 (0.3): defined beside the tool runner, which says it too
export const NOT_ACTED_LINE = "I didn't do that. Nothing was typed or pressed on this turn.";
export const isHandOff = (reply: string): boolean => reply.trim().replace(/^[\s"'`“”‘’*_]+|[\s"'`“”‘’*_.!?,;:…]+$/gu, '') === CLOUD_PRO_HANDOFF_TOKEN;
/** D2: the stage's line while the private cloud takes a turn Cloud Pro handed over. */
export const PCC_HANDOFF_THINKING = "Apple's private cloud is handling this";
export const PCC_HANDOFF_WORK_ID = 'deep-seat-pcc-handoff';
const CANNOT = new Set<DeepWhy>(['limited', 'serve-down', 'pcc-error', 'cloud-off', 'window-closed']);

/** v6.8.8.7 s3 (L1): the paid brain as the chart reads it now: chosen or not, its name, whether it can answer, and (L2) the
 *  sources of this turn and the conversation it may not see. */
export interface PaidSeatState { chosen: boolean; name: string | null; ready: boolean; why?: 'not-chosen' | 'no-key' | 'switch-off'; withheld?: string | null }
export interface DeepSeatDeps {
  pcc: TaiResponder; qwen: TaiResponder;
  /** L1: the paid deep brain (qwenResponder.ts transport `paid`), and what the chart knows of it for this turn. */
  paid?: TaiResponder; paidState?: (context: TaiResponderContext) => PaidSeatState;
  /** L2: may the paid brain write the search (the writer quotes the last exchange): nothing in those turns is withheld from it. */
  paidMayWrite?: (history: TaiResponderContext['history']) => boolean;
  /** D1: Cloud Pro, the private cloud's understudy (the "TAI Cloud Pro" shortcut). Without it the chart goes on to ask or Qwen. */
  cloudPro?: TaiResponder;
  setting?: () => DeepBrain; preference?: () => LocalBrainPreference;
  /** House rule 1: may anything leave this Mac for Apple's cloud now (no zero egress, settings readable)? */
  cloudAllowed?: () => boolean;
  /** A2: until when the private cloud is limited in LocAI's own account (pccAccount.ts), or null. Apple's gauge does not
   *  count fm serve, so it never decides who answers. */
  limit?: () => Promise<number | null>;
  /** D2: the standing choice (deepChoice.ts) and the offer to him. */
  fallback?: () => DeepFallback; offer?: typeof offerDeepChoice;
  /** T2: whether the private cloud gets the deep brain's tools this turn (default router/intents.ts deepToolsOn: on for the
   *  private cloud since v6.8.8.8 session 3, LIVE_DEEP_TOOLS), and what runs them (turn/deepTools.ts). */
  tools?: () => boolean; toolDeps?: DeepToolDeps; runTool?: typeof runDeepTool;
  /** v6.8.8.7 s4 (H): the tools this turn (each deep brain's named list, turn/tools.ts turnToolsFor; the host passes it).
   *  Default here (tests): the five and calculate. */
  toolList?: (/** v6.8.8.7 s5 (F4): the turn's context (its errand question) */ context?: TaiResponderContext, /** v6.8.8.8 s2 (P1): whose list */ brain?: DeepSeatBrain) => TurnToolList;
  now?: () => number; idleStopMs?: number;
  /** v6.8.8.8 s9 (P2): his standing choice is Cloud Pro (default: the Deep brain selector, loadDeepBrainChoice). */
  cloudProChosen?: () => boolean;
  /** v6.8.8.8 s9 (P1, P2): whether Cloud Pro can answer now, and why not (default cloudPro.ts cloudProReadiness: the launcher's
   *  account for its limit, LocAI Senses' Shortcuts list for the shortcut). */
  cloudProState?: () => Promise<CloudProReady>;
  /** v6.8.8.8 s8 (Gate M): after a paid answer, keep what the private cloud would have been asked for that turn beside it
   *  (teacher/teacher.ts keepTeacherAsk; the host wires it). Absent: nothing is kept. */
  teacher?: (i: import('../teacher/teacher').TeacherInput) => Promise<unknown>;
  /** v6.8.8.9 s8 (Gate T, T3): keep one example for a student (teacher/teacher.ts keepExample). */
  example?: (i: import('../teacher/teacher').ExampleInput) => Promise<unknown>;
}
export function createDeepSeat(d: DeepSeatDeps): TaiResponder & { readonly lastBrain: DeepAnswerer | null; readonly qwenPrepared: boolean; /** s7 (N6) */ localPhraser(text: string, context: TaiResponderContext): DonePhraser | null } {
  const setting = d.setting ?? loadDeepBrain, preference = d.preference ?? (() => 'automatic' as LocalBrainPreference), fallback = d.fallback ?? loadDeepFallback;
  let pccPrepared = false, qwenPrepared = false, qwenPreparing: Promise<void> | null = null, lastBrain: DeepAnswerer | null = null, idle: ReturnType<typeof setTimeout> | null = null, closed = false;
  /** Who answered the last deep turn, for the one line when that changes; `qwen-chosen` (his setting or his asking) never says one. */
  let lastDeep: DeepAnswerer | 'qwen-chosen' | null = null, cloudProKnown: boolean | null = null;
  /** L1/L2: the conversation as the last deep turn saw it (the query writer's chain asks the paid brain only when it may see it). */
  let lastHistory: TaiResponderContext['history'] = [];
  /** L1.3: what LocAI last said about the paid brain not answering (said once while it stays the same). */
  let paidNoteSaid: string | null = null;
  /** v6.8.8.8 s9 (P2): why LocAI last said Cloud Pro could not answer under his standing choice (said once while the why stays;
   *  Cloud Pro answering again clears it). */
  let proNoteSaid: CloudProCannot | null = null;
  const cloudProChosen = () => !!d.cloudPro && (d.cloudProChosen ?? (() => loadDeepBrainChoice() === 'cloud-pro'))();
  const proState = async (): Promise<CloudProReady> => { try { return await (d.cloudProState ?? (() => cloudProReadiness()))(); } catch (e) { return { ready: false, why: 'unavailable', reason: String((e as Error)?.message ?? e).slice(0, 160) }; } };
  // A3: the chip's "who answers meanwhile", from the chart as it stands.
  setMeanwhileWords(() => {
    const f = fallback(), pro = (f !== 'ask' || cloudProChosen()) && cloudProKnown !== false && !!d.cloudPro;
    return pro ? 'Cloud Pro answers deep questions meanwhile.' : f === 'cloud-pro-qwen' ? `${seatedName()} answers deep questions meanwhile, on this Mac.` : `She asks you meanwhile: try again later, or ${seatedName()} on this Mac.`;
  });
  /* v6.8.8.7 s3 (F6): the query writer is asked of the chart's brains that can answer now, in the chart's order (the
     private cloud when it is not limited and its launcher says it is up; Cloud Pro when the standing choice allows it and
     its shortcut is ready); Apple's typed writer is asked after them (queryWriter.ts). Qwen never writes queries. */
  setQueryWriterChain(async () => {
    const out: QueryWriterId[] = [];
    if (d.cloudAllowed?.() === false) return out;
    // L1: the paid brain he chose writes first, when it can answer and may see what the writer reads (L2).
    const p = d.paid && d.paidState ? d.paidState({ turnIndex: 0, history: lastHistory }) : null;
    if (p?.chosen && p.ready && !p.withheld && (d.paidMayWrite?.(lastHistory) ?? true)) out.push('paid');
    if (setting() !== 'pcc') return out;
    if (!(await limitNow())) { const a = await (d.pcc.availability?.() ?? Promise.resolve({ available: true })).catch(() => ({ available: false })); if (a.available) out.push('pcc'); }
    if (fallback() !== 'ask' && d.cloudPro) { const a = await (d.cloudPro.availability?.() ?? Promise.resolve({ available: true })).catch(() => ({ available: false })); if (a.available) out.push('cloud-pro'); }
    return out;
  });
  const stopQwenLater = () => {
    if (idle) clearTimeout(idle);
    if (setting() !== 'pcc') return;   // with Qwen in the seat it stays as today
    idle = setTimeout(() => { idle = null; if (qwenPrepared && !closed && setting() === 'pcc') { qwenPrepared = false; void d.qwen.close?.(); } }, d.idleStopMs ?? QWEN_IDLE_STOP_MS);
    (idle as { unref?: () => void }).unref?.();
  };
  /** Prepares Qwen; true when this call loaded him (he was not loaded before). */
  const ensureQwen = async (signal: AbortSignal): Promise<boolean> => {
    if (qwenPrepared) return false;
    const mine = !qwenPreparing;
    qwenPreparing ??= Promise.resolve(d.qwen.prepare?.(signal)).then(() => { qwenPrepared = true; }).finally(() => { qwenPreparing = null; });
    await qwenPreparing;
    return mine;
  };
  /* D4: the launcher's status is read at the start of every deep turn (a loopback read), so fm serve that stopped, or a
     Terminal window that was closed, is known before anything is sent; a failed call forgets it too. */
  const ensurePcc = async (signal: AbortSignal) => { try { await d.pcc.prepare?.(signal); pccPrepared = true; return true; } catch { pccPrepared = false; return false; } };
  const limitNow = async (): Promise<number | null> => { try { return (await d.limit?.()) ?? null; } catch { return null; } };
  /** LocAI's own words before her answer (C2's host mark: never given back to a model as hers or his). */
  const say = (context: TaiResponderContext, line: string) => {
    const lead = `${line} `;
    context.onRoute?.({ answeredBy: 'qwen', host: { kind: 'status', leadChars: lead.length } });
    context.onText?.(lead);
    return lead;
  };
  /** B3: a head start sends nothing until the decision names the deep seat (or drops it). */
  const waitHold = async (context: TaiResponderContext, signal: AbortSignal) => {
    if (!context.hold) return;
    await Promise.race([context.hold, new Promise<never>((_, reject) => { if (signal.aborted) reject(abortError()); signal.addEventListener('abort', () => reject(abortError()), { once: true }); })]);
    if (signal.aborted) throw abortError();
  };

  /* v6.8.8.9 s1 Gate C (C4): one path for every brain in the deep seat (the private cloud, the paid brain, a model on this
     Mac): it is offered its named list (`toolsOffer`), and what it called is run by LocAI (turn/deepTools.ts) with that brain
     as the seat, under the same checks and cards whoever called. A tool that cannot run leaves her words, or, with none,
     the same brain answers the turn without tools. */
  /* v6.8.8.9 s2 (B1): in the seat's own wording (router/intents.ts toolWordingNow; W0, today's, for the private cloud and the
     paid brain, so their requests are what they were). */
  const toolsOffer = (context: TaiResponderContext, brain: DeepSeatBrain, calls: DeepToolCall[]) => { const w = toolWordingNow(brain);
    const tools = wordedTools((d.toolList ?? defaultTools)(context, brain), w);   // s3 (0.1): the rule names desktop_context while it is offered
    return { turnTools: { tools, rule: toolRuleFor(w, tools), onCall: (c: DeepToolCall) => { calls.push(c); } } }; };
  /** v6.8.8.9 s8 (Gate T, T1): the local student for this turn: his Deep brain is a model on this Mac (its own responder, its
   *  tools in her wording when they are on); null otherwise. */
  const localStudent = (context: TaiResponderContext) => { if (setting() !== 'qwen') return null; const on = deepToolsOn('local'), o = toolsOffer(context, 'local', []);
    return { seat: d.qwen, tools: on ? o.turnTools.tools : null, rule: o.turnTools.rule }; };
  async function runWhatItCalled(seat: TaiResponder, text: string, out: string, calls: DeepToolCall[], context: TaiResponderContext, onText: ((t: string) => void) | undefined, signal: AbortSignal, /** v6.8.8.11 s4 (Gate C): which brain called */ lane: DeepSeatBrain, /** v6.8.8.9 s3 (A3): the local seat */ keepTools = false): Promise<string> {
    try { return await (d.runTool ?? runDeepTool)({ text, words: out, calls, context: { ...context, hold: undefined, onText }, seat, lane, ...(d.toolDeps ? { deps: d.toolDeps } : {}), ...(keepTools ? { keepTools: true } : {}) }); }
    catch (e) {
      if (signal.aborted || (e as Error)?.name === 'AbortError') throw e;
      context.onRoute?.({ answeredBy: 'qwen', deepTool: { called: calls.map(c => c.name.slice(0, 40)).slice(0, 4), ran: null, outcome: 'failed' } });
      // s7 (H3): the cure round's tools are not handed on: a seat other than the local one is asked again with none, as before.
      return out.trim() ? out : await seat.respond(text, { ...context, ...(keepTools ? {} : { turnTools: undefined }), hold: undefined, onText });
    }
  }

  /** s8 (0.1): her answer on a turn read as acting in an app (`actExpected`), with her words held: a call runs as any call
   *  (her held words are not said; LocAI's line or hers about the deed is); none and nothing ran on the turn, she is asked
   *  once more, silently, with her tools and the round's line; a call then runs; none again, LocAI's own line. */
  async function actOrSay(seat: TaiResponder, brain: DeepSeatBrain, text: string, out: string, calls: DeepToolCall[], context: TaiResponderContext, onText: ((t: string) => void) | undefined, signal: AbortSignal, keepTools = false): Promise<string> {
    const asWords = (c: TaiResponderContext) => ({ ...c, ...toolsOffer(c, brain, []) });
    if (firstKnownCall(calls)) { context.onRoute?.({ answeredBy: 'qwen', actExpected: 'in_app', rounds: 0 }); return runWhatItCalled(seat, text, '', calls, asWords(context), onText, signal, brain, keepTools); }
    if (startedOnTurn(context.currentTurnId)) { if (out) onText?.(out); return out; }   // something ran on the turn by another path: her words stand
    const asked: DeepToolCall[] = [];
    await seat.respond(text, { ...context, ...toolsOffer(context, brain, asked), onText: () => {}, onThought: undefined, onRoute: undefined, cloudAuto: undefined, hold: undefined, afterTool: true, tried: ACT_ROUND_LINE })
      .catch(e => { if (signal.aborted || (e as Error)?.name === 'AbortError') throw e; return ''; });
    if (signal.aborted) throw abortError();
    if (firstKnownCall(asked)) { context.onRoute?.({ answeredBy: 'qwen', actExpected: 'in_app', actRan: true, rounds: 1 }); return runWhatItCalled(seat, text, '', asked, asWords(context), onText, signal, brain, keepTools); }
    context.onRoute?.({ answeredBy: 'none', host: { kind: 'status', whole: true }, actExpected: 'in_app', actRan: false, rounds: 1, reason: 'The read named acting in an app; the deep brain called no tool, and none when asked once more: LocAI said nothing was done (0.1).' });
    context.onText?.(NOT_ACTED_LINE);
    return NOT_ACTED_LINE;
  }
  async function askQwen(text: string, context: TaiResponderContext, why: DeepWhy, extra: Record<string, unknown> = {}, lead0 = ''): Promise<string> {
    const signal = context.signal ?? new AbortController().signal;
    context.onRoute?.({ answeredBy: 'qwen', deepBrain: 'qwen', localModel: seatedLocalModel().key /* s5 (0.4) */, deepWhy: why, ...extra });
    let lead = lead0 ? say(context, lead0) : '';
    // B7: when Qwen loads, she says so once (a cold load is about 12 s on Ty's Mac). Not when Qwen holds the seat by setting.
    if (!qwenPrepared && setting() === 'pcc') { lead += say(context, localLoadingLine()); context.onRoute?.({ answeredBy: 'qwen', qwenLoaded: true }); }
    await ensureQwen(signal);
    if (signal.aborted) throw abortError();
    lastBrain = 'qwen'; lastDeep = CANNOT.has(why) ? 'qwen' : 'qwen-chosen';
    /* v6.8.8.9 s1 Gate C (C5, C6): Qwen in the seat by his setting, with "Qwen uses her tools" on, is given the local
       seat's list, and LocAI runs what she calls as it does for the private cloud. Never on a turn LocAI already read
       something for. With the switch off this request is exactly as before.
       v6.8.8.11 s3 (Gate C): the switch says she uses her tools, however the turn came to her: by his setting, his "Qwen first",
       his asking for her, or as the private cloud's understudy. Before, only the first was given them, so a turn of deep brain
       first that came to her any other way could look nothing up, keep nothing and see nothing. */
    const withTools = why !== 'image' && !context.hostRead && !context.hostData && localTools();
    const calls: DeepToolCall[] = [];
    /* v6.8.8.9 s2 (A3): the turn's route as the session merges it (each part over the last), so after a tool turn Qwen's
       next warm read is rendered from the turn as it was kept: the call, its result and LocAI's line. */
    let routeSoFar: Record<string, unknown> = {};
    const ctx: TaiResponderContext = withTools ? { ...context, onRoute: (r) => { routeSoFar = { ...routeSoFar, ...r }; context.onRoute?.(r); } } : context;
    try {
      const actHeld = withTools && context.actExpected === 'in_app';   // s8 (0.1): her words held on a turn read as an act
      const out = await d.qwen.respond(text, withTools ? { ...ctx, ...toolsOffer(ctx, 'local', calls), ...(actHeld ? { onText: () => {} } : {}) } : ctx);
      if (actHeld) return lead + await actOrSay(d.qwen, 'local', text, out, calls, ctx, ctx.onText, signal, true);
      if (!calls.length) {
        if (out.trim() || signal.aborted || context.tried) return lead + out;   // a deed LocAI said before her (`tried`) stands alone
        ctx.onRoute?.({ answeredBy: 'none', host: { kind: 'status', ...(lead ? { tailChars: NO_WORDS_LINE.length } : { whole: true }) }, reason: 'The local seat answered with no words and no call: LocAI said so (0.3, C2).' });
        ctx.onText?.(NO_WORDS_LINE);
        return lead + NO_WORDS_LINE;
      }
      const reply = lead + await runWhatItCalled(d.qwen, text, out, calls, { ...ctx, ...toolsOffer(ctx, 'local', []) }, ctx.onText, signal, 'local', true);   // A3: asked again with the same tools
      if (!signal.aborted) (d.qwen as { primeNext?: (o: PrimeNextInput) => void }).primeNext?.({ history: context.history, currentTurnId: context.currentTurnId, ...(context.replyTurnId ? { replyTurnId: context.replyTurnId } : {}), userText: text, reply, route: routeSoFar });
      return reply;
    } finally { stopQwenLater(); }
  }
  /** L1.3: the paid brain answers; she says which brain is answering with its first words. A failure before any word is
   *  thrown (the chart goes on); once words are out it is thrown marked `spoke` (nothing more is tried). */
  async function askPaid(text: string, context: TaiResponderContext, why: DeepWhy, name: string): Promise<string> {
    const signal = context.signal ?? new AbortController().signal;
    bindSignalToTurn(signal, context.currentTurnId);   // v6.8.8.13 s5 (Gate 0): a head start has a signal of its own; the paid brain is this turn's
    await waitHold(context, signal);
    await d.paid!.prepare?.(signal);
    const change = lastDeep !== 'paid' ? paidAnsweringLine(name) : '';
    let lead = '', spoke = false;
    context.onRoute?.({ answeredBy: 'qwen', deepBrain: 'paid', deepWhy: why, paidModel: name });
    /* v6.8.8.7 s4 (P8): under the same setting as the private cloud's, the paid brain is given her turn tools as its
       engine's client tools; what it calls is run by turn/deepTools.ts with the paid brain as the seat, as the private
       cloud's is. Not on a turn LocAI already read something for. */
    const withTools = !context.hostRead && !context.hostData && (d.tools ?? (() => deepToolsOn('paid')))();   // M4: the paid model's own setting
    const calls: DeepToolCall[] = [];
    const onText = (t: string) => { if (t) { if (change && !lead) lead = say(context, change); spoke = true; } context.onText?.(t); };
    try {
      const actHeld = withTools && context.actExpected === 'in_app';   // s8 (0.1)
      const out = await d.paid!.respond(text, { ...context, hold: undefined, onText: actHeld ? () => {} : onText, ...(withTools ? toolsOffer(context, 'paid', calls) : {}) });
      lastBrain = 'paid'; lastDeep = 'paid'; paidNoteSaid = null;
      // Gate M: in the background, never awaited (a failure keeps nothing).
      // v6.8.8.9 s8 (T1): with his Deep brain on a model on this Mac, the local seat's request for the turn is kept too.
      if (d.teacher) void d.teacher({ text, context, model: name, answer: out, calls: [...calls], pcc: d.pcc, toolRule: TURN_TOOLS_RULE,
        pccTools: (d.tools ?? (() => deepToolsOn('pcc')))() ? (d.toolList ?? defaultTools)(context, 'pcc') : null, local: localStudent(context) }).catch(() => undefined);
      if (actHeld) return lead + await actOrSay(d.paid!, 'paid', text, out, calls, context, onText, signal);
      if (!calls.length) return lead + out;
      if (change && !lead) lead = say(context, change);
      /* v6.8.8.9 s7 (H3). Cause (Ty's 12-18 private-cloud Notes turn had no `cure`; Qwen's had one): only the local seat was
         handed the turn's tools for the cure round (turn/deepTools.ts skips it without `turnTools`). The paid brain is handed
         them as the local seat is; its answer after a call is still asked with none (deepTools.ts `again`). */
      return lead + await runWhatItCalled(d.paid!, text, out, calls, { ...context, ...toolsOffer(context, 'paid', []) }, onText, signal, 'paid');
    } catch (e) { if (spoke || calls.length) Object.assign(e as object, { spoke: true }); throw e; }
  }
  /** D2: the private cloud cannot answer this turn: Cloud Pro if the chart allows it and it can, then Qwen or his choice. */
  async function whenPccCannot(text: string, context: TaiResponderContext, why: CannotWhy, until: number | null, extra: Record<string, unknown> = {}, /** s10: Cloud Pro handed this turn over already (it is not asked again) */ proHandedOff = false): Promise<string> {
    const signal = context.signal ?? new AbortController().signal, f = fallback(), cloudAllowed = d.cloudAllowed?.() !== false;
    await waitHold(context, signal);
    let proTried = false;
    /* v6.8.8.11 s3 (Gate C): Cloud Pro takes no tools. When the model on this Mac is next in line and uses hers, Cloud Pro is asked
       with its hand-off line, as under his standing choice: a turn that needs a tool goes on to her, and one LocAI's own read
       says needs one (a Mac command it named) goes to her at once. */
    const toolsNext = f === 'cloud-pro-qwen' && localTools() && !context.hostRead && !context.hostData;
    if (toolsNext && (context.tried || context.actExpected)) proHandedOff = true;
    // v6.8.8.8 s9 (P2): with Cloud Pro his standing choice, it answers when the private cloud cannot, whatever the chart says.
    if ((f !== 'ask' || cloudProChosen()) && cloudAllowed && d.cloudPro && !proHandedOff) {
      const a = await (d.cloudPro.availability?.() ?? Promise.resolve({ available: true })).catch(() => ({ available: false }));
      cloudProKnown = a.available;
      if (a.available) {
        proTried = true;
        // The line goes with Cloud Pro's first words, so it is never said for a Cloud Pro that then failed.
        const change = lastDeep !== 'cloud-pro' ? switchLine('cloud-pro', why, until) : '';
        let lead = '';
        context.onRoute?.({ answeredBy: 'qwen', deepBrain: 'cloud-pro', deepWhy: why, ...extra });
        try {
          const asked: TaiResponderContext = { ...context, hold: undefined, onText: t => { if (change && !lead) lead = say(context, change); context.onText?.(t); } };
          const r = toolsNext ? await cloudProFirst(text, asked) : { out: await d.cloudPro.respond(text, asked) };
          if ('out' in r) { lastBrain = 'cloud-pro'; lastDeep = 'cloud-pro'; return lead + r.out; }
          extra = { ...extra, cloudProTurn: { by: 'understudy', pccAsked: false, tool: true, handOff: true } };
        } catch (e) {
          if (signal.aborted || (e as Error)?.name === 'AbortError' || lead) throw e;
          extra = { ...extra, cloudProError: String((e as Error)?.message ?? e).slice(0, 160) };
        }
      }
    }
    if (f === 'cloud-pro-qwen') return askQwen(text, context, why, extra, lastDeep !== 'qwen' ? switchLine('qwen', why, until) : '');
    // D2: she tells him and he chooses. Trying again is a real choice only when the private cloud is not at its limit
    // (LocAI sends it nothing until its wait has passed) and the cloud may be used at all.
    // L1.3: the paid brain he chose is one of the choices, by name, when it can answer and may see this turn.
    // v6.8.8.13 s5 (Gate 0): the button is the Mac's and asks as the Mac, so it names the Mac's own paid brain, never a phone's.
    const p = d.paid && d.paidState ? d.paidState({ ...context, currentTurnId: undefined, signal: undefined }) : null, paidName = p?.chosen && p.ready && !p.withheld && cloudAllowed ? p.name : null;
    const retry = why !== 'limited' && why !== 'cloud-off', line = askLine(why, until, { cloudProTried: proTried, retry, paid: paidName });
    context.onRoute?.({ answeredBy: 'none', deepWhy: why, deepAsked: true, host: { kind: 'status', whole: true }, ...extra });
    context.onText?.(line);
    (d.offer ?? offerDeepChoice)({ text, retry, until, paid: paidName });
    lastBrain = null; lastDeep = null;
    return line;
  }

  /** v6.8.8.8 s9 (P1, P2): Cloud Pro answers this turn (a whole reply; no tools, no pictures), while the stage says so. */
  async function thinkWithCloudPro(text: string, context: TaiResponderContext): Promise<string> {
    beginWork(CLOUD_PRO_WORK_ID, CLOUD_PRO_THINKING);
    try {
      await d.cloudPro!.prepare?.(context.signal ?? new AbortController().signal);   // its readiness (read at most every 30 s), as availability() does
      const out = await d.cloudPro!.respond(text, { ...context, hold: undefined, turnTools: undefined });
      lastBrain = 'cloud-pro'; proNoteSaid = null;
      return out;
    } finally { endWork(CLOUD_PRO_WORK_ID); }
  }
  /** s9A (D2), s10 (P2): Cloud Pro answers first and alone, its instructions carrying the bridge line; its words are held until
   *  it is known they are not the hand-off token. `handOff`: the token, dropped (never said); the turn goes on with tools. */
  async function cloudProFirst(text: string, context: TaiResponderContext): Promise<{ out: string } | { handOff: true }> {
    const proSaid: string[] = [];
    const reply = await thinkWithCloudPro(text, { ...context, onText: (t: string) => { proSaid.push(t); }, capabilities: [...(context.capabilities ?? []), { id: 'cloud-pro-hand-off', sentence: CLOUD_PRO_BRIDGE_LINE }] });
    if (isHandOff(reply)) return { handOff: true };
    for (const t of proSaid) context.onText?.(t);
    return { out: reply };
  }
  /** Gate C: whether the model on this Mac answers with her tools now (in the seat: its live or the replay's setting; elsewhere his switch too). */
  const localTools = (): boolean => deepToolsOn('local') && (setting() === 'qwen' || qwenToolsOn());
  const cannotOf = (e: unknown): CloudProCannot => ((e as { code?: unknown })?.code === 'limited' ? 'limited' : 'failed');
  const fellBack = (context: TaiResponderContext, by: 'picked' | 'chosen', why: CloudProCannot, pccAsked = false, extra: Record<string, unknown> = {}) =>
    context.onRoute?.({ answeredBy: 'qwen', deepWhy: 'cloud-pro-cannot', cloudProTurn: { by, pccAsked, tool: false, fellBack: why }, ...extra });
  /** P1, s10 (P2): he asked for Cloud Pro: this one turn goes to Cloud Pro. When it cannot, her line says so and why, and the
   *  turn goes on through the chart as any other (`lead` is that line). `handOff`: Cloud Pro said the turn needs LocAI's
   *  tools; it goes on through the chart with them, and Cloud Pro is not asked again. */
  async function askCloudProPicked(text: string, context: TaiResponderContext, s: DeepBrain, paidCard: boolean): Promise<{ out: string } | { lead: string } | { handOff: true }> {
    const signal = context.signal ?? new AbortController().signal;
    const to = s === 'qwen' ? `${seatedName()} is answering on this Mac` : paidCard ? 'the brain you chose is answering' : "Apple's private cloud is answering";
    const not = (why: CloudProCannot, until: number | null = null, extra: Record<string, unknown> = {}) => { fellBack(context, 'picked', why, false, extra); return { lead: say(context, cloudProCannotLine(why, until, to)) }; };
    if (!d.cloudPro) return not('unavailable');
    if (d.cloudAllowed?.() === false) return not('cloud-off');
    if (pictureTurn({ text, context })) return not('picture');
    await waitHold(context, signal);
    const st = await proState();
    cloudProKnown = st.ready;
    if (!st.ready) return not(st.why, st.until ?? null);
    context.onRoute?.({ answeredBy: 'qwen', deepBrain: 'cloud-pro', deepWhy: 'chosen-cloud-pro', cloudProTurn: { by: 'picked', pccAsked: false, tool: false } });
    let r: { out: string } | { handOff: true };
    try { r = await cloudProFirst(text, context); }
    catch (e) {
      if (signal.aborted || (e as Error)?.name === 'AbortError') throw e;
      return not(cannotOf(e), null, { cloudProError: String((e as Error)?.message ?? e).slice(0, 160) });
    }
    if ('out' in r) return r;
    // The hand-off (s10): the token is dropped; the brain the chart names takes the turn with its tools.
    context.onRoute?.({ answeredBy: 'qwen', deepWhy: 'needs-tool', cloudProTurn: { by: 'picked', pccAsked: s === 'pcc' && !paidCard, tool: true, handOff: true } });
    return r;
  }

  const seatNow = (): DeepAnswerer | null => lastBrain ?? (loadDeepBrain() === 'qwen' ? 'qwen' : null);
  return {
    source: 'qwen-local', streaming: true,
    /* v6.8.8.9 s5 (0.7). Cause (12-17: the session's model read "apple-private-cloud-compute" with Gemma seated): before any
       turn, `lastBrain` is null and the label and model fell to the private cloud. Before a turn they are the seat's. */
    get label() { const b = seatNow(); return b === 'qwen' ? d.qwen.label : b === 'cloud-pro' && d.cloudPro ? d.cloudPro.label : b === 'paid' && d.paid ? d.paid.label : d.pcc.label; },
    get model() { const b = seatNow(); return b === 'qwen' ? d.qwen.model : b === 'cloud-pro' && d.cloudPro ? d.cloudPro.model : b === 'paid' && d.paid ? d.paid.model : d.pcc.model; },
    get lastBrain() { return lastBrain; },
    get qwenPrepared() { return qwenPrepared; },
    /** v6.8.8.9 s7 (N6): when the on-device read ran a command and no deep brain was asked, a local model in the seat says what
     *  was done; null when the seat is another brain (the caller asks Apple's on-device model: the private cloud and the paid
     *  brain are never called only to phrase a result). */
    localPhraser(text: string, context: TaiResponderContext): DonePhraser | null {
      if (setting() !== 'qwen' || (d.paid && d.paidState?.({ turnIndex: 0, history: lastHistory }).chosen)) return null;
      // s8 (0.2): with her tools and their rule when she holds the seat with them, so her request starts as a turn's does.
      return seatPhraser(d.qwen, text, context, deepToolsOn('local') ? { tools: toolsOffer(context, 'local', []).turnTools } : {});
    },
    /* C6: the truth, in the order respond() would choose: the private cloud (when the cloud is allowed), then the chart:
       Cloud Pro, then Qwen when the chart says so. With "ask", she can still answer every turn (she asks him), so the seat
       is ready and the reason says why. The last answer is kept for the model card (lastDeepNow). */
    async availability() {
      type Avail = { available: boolean; reason?: string; state?: import('../sessionProtocol').TaiReadiness };
      const check = async (r: TaiResponder | undefined): Promise<Avail> => (r?.availability ? await r.availability().catch((e: unknown): Avail => ({ available: false, reason: String((e as Error)?.message ?? e).slice(0, 160) })) : { available: !!r });
      // L1: the paid brain he chose answers deep turns first, when it can.
      if (d.paid && d.paidState && d.cloudAllowed?.() !== false) { const p = d.paidState({ turnIndex: 0, history: lastHistory }); if (p.chosen && p.ready) { noteDeepNow('paid', p.name ? `${p.name}, on your own key.` : null); return { available: true, state: 'ready' as const }; } }
      if (setting() === 'pcc') {
        const cloudAllowed = d.cloudAllowed?.() !== false;
        let why: string | null = !cloudAllowed ? 'Nothing may leave this Mac now (zero egress, or the cloud settings cannot be read).' : null;
        const until = cloudAllowed ? await limitNow() : null;
        if (!why && until) why = `Apple's private cloud is at its limit until about ${clock(until)}.`;
        if (!why) {
          const a = await check(d.pcc); pccPrepared = a.available;
          if (a.available) {
            // v6.8.8.8 s9 (P2): his standing choice: Cloud Pro answers what needs no tool, when it can.
            if (cloudProChosen()) { const p = await proState(); cloudProKnown = p.ready; if (p.ready) { noteDeepNow('cloud-pro', "A question that needs a tool goes to Apple's private cloud."); return { available: true, state: 'ready' as const }; } noteDeepNow('pcc', p.reason); return { available: true, state: 'ready' as const }; }
            noteDeepNow('pcc', null); return { available: true, state: 'ready' as const };
          }
          why = a.reason ?? 'The private cloud is not reachable.';
        }
        const f = fallback();
        if ((f !== 'ask' || cloudProChosen()) && cloudAllowed && d.cloudPro) { const p = await check(d.cloudPro); cloudProKnown = p.available; if (p.available) { noteDeepNow('cloud-pro', why); return { available: true, state: 'ready' as const, reason: why }; } }
        if (f === 'cloud-pro-qwen') { const q = await check(d.qwen); if (q.available) { noteDeepNow('qwen', why); return { available: true, state: 'ready' as const, reason: why }; } }
        const reason = `${why} She will ask you who answers: try again, or ${seatedName()}.`;
        noteDeepNow(null, reason);
        return { available: true, state: 'ready' as const, reason };
      }
      const q = await check(d.qwen);
      noteDeepNow(q.available ? 'qwen' : null, q.available ? null : q.reason ?? `${seatedName()} is not ready.`);
      return q.available ? { available: true, state: q.state ?? 'ready' as const } : { available: false, state: q.state ?? 'unavailable' as const, reason: q.reason ?? `${seatedName()} is not ready.` };
    },
    async prepare(signal) {
      closed = false;
      // B7: with the private cloud in the seat, only it is made ready; Qwen waits for Ty to pick him (or the chart to).
      if (setting() === 'pcc') { if (d.cloudAllowed?.() !== false) await ensurePcc(signal); return; }
      await ensureQwen(signal);
    },
    async close() {
      closed = true; if (idle) { clearTimeout(idle); idle = null; }
      const jobs: Array<Promise<void>> = [];
      if (pccPrepared) { pccPrepared = false; jobs.push(Promise.resolve(d.pcc.close?.())); }
      if (qwenPrepared) { qwenPrepared = false; jobs.push(Promise.resolve(d.qwen.close?.())); }
      if (d.cloudPro) jobs.push(Promise.resolve(d.cloudPro.close?.()));
      await Promise.allSettled(jobs);
    },
    async respond(text, context) {
      /* v6.8.8.8 s9 (P1), s10 (P2): he asked for Cloud Pro for this message ("Ask Cloud Pro, …"): Cloud Pro answers it, before
         the setting, his preference or the paid card (his asking is the newer word); when it cannot, its line goes before the
         chart's answer; when it hands the turn over, the chart takes it with its tools. */
      if (context.deepPick === 'cloud-pro') {
        const paidCard = !!d.paid && !!d.paidState && d.cloudAllowed?.() !== false && d.paidState(context).chosen;
        const r = await askCloudProPicked(text, context, setting(), paidCard);
        if ('out' in r) return r.out;
        if ('handOff' in r) return chart(text, { ...context, deepPick: undefined }, true);
        return r.lead + await chart(text, { ...context, deepPick: undefined });
      }
      return chart(text, context);
    },
  };
  /** The chart as it stands (every deep turn but one he picked Cloud Pro for). `proHandedOff` (s10): Cloud Pro was asked for
   *  this turn by name and handed it over: it is not asked again, and the stage says the private cloud is handling it. */
  async function chart(text: string, context: TaiResponderContext, proHandedOff = false): Promise<string> {
      const signal = context.signal ?? new AbortController().signal;
      const s = setting(), cloudAllowed = d.cloudAllowed?.() !== false;
      /* v6.8.8.6 session 3 (C7): Qwen by setting, by preference, by his pick or by his asking is decided before anything
         is awaited (the account read and the private cloud's status are not waited on for a turn that will not use them). */
      /* v6.8.8.7 s4 (P1): selecting "Apple + Paid Cloud" is the choice, so the Deep brain setting (Qwen) does not pre-empt it;
         his "Qwen first", his Ask Qwen pick and his asking for Qwen still do. If the paid brain cannot answer, the chart
         goes on under the setting as before. */
      const paidCard = !!d.paid && !!d.paidState && cloudAllowed && d.paidState(context).chosen;
      const early = chooseDeep({ setting: paidCard ? 'pcc' : s, text, context, preference: preference(), limited: false, pccReady: true, cloudAllowed: true });
      if (early.brain === 'qwen') return askQwen(text, context, early.why);
      lastHistory = context.history ?? [];
      /* L1.3: when he has chosen the paid brain (or pressed "Ask" with its name), it answers this deep turn first; a picture
         stays with the private cloud (L2: pictures and looks are a source it may not see unless he says so). When it cannot
         (no key, a source it may not see, an error before any word) the chart goes on as session 2 built it, and LocAI says
         so once. */
      let paidLead = '';
      /* v6.8.8.10 s3 (Gate C2): a picture turn goes to the paid brain too when his "pictures and looks" switch is on
         (paidSight.ts); with it off it stays with the private cloud or Apple on this Mac, as before. */
      if (d.paid && d.paidState && (early.why !== 'image' || paidMaySee('look')) && cloudAllowed && (context.deepPick === 'paid' || d.paidState(context).chosen)) {
        const p = d.paidState(context), name = p.name ?? 'The paid brain';
        let note: string | null = null;
        if (p.withheld) { note = paidCannotLine(name, 'withheld', p.withheld); context.onRoute?.({ answeredBy: 'qwen', paidWithheld: p.withheld }); }
        else if (!p.ready) note = p.why === 'no-key' || p.why === 'switch-off' ? paidCannotLine(name, p.why) : null;
        else {
          try { return await askPaid(text, context, context.deepPick === 'paid' ? 'chosen-paid' : 'paid-chosen', name); }
          catch (e) {
            if (signal.aborted || (e as Error)?.name === 'AbortError' || (e as { spoke?: boolean })?.spoke) throw e;
            // L2.3: the responder refused before sending: this turn needs a source he left off.
            const w = (e as { code?: string; withheld?: string }).code === 'withheld' ? (e as { withheld?: string }).withheld ?? null : null;
            note = w ? paidCannotLine(name, 'withheld', w) : paidCannotLine(name, 'failed');
            context.onRoute?.({ answeredBy: 'qwen', ...(w ? { paidWithheld: w } : { paidError: String((e as Error)?.message ?? e).slice(0, 160) }) });
          }
        }
        if (note && note !== paidNoteSaid) { paidLead = say(context, note); paidNoteSaid = note; }
        if (lastDeep === 'paid') lastDeep = null;   // the chart goes on: the next brain is a change, said with its words
      }
      // L1.3: what LocAI said about the paid brain goes before whoever answers instead.
      const rest = await (async (): Promise<string> => {
        const until = s === 'pcc' && cloudAllowed ? await limitNow() : null;
        const pccReady = s === 'pcc' && cloudAllowed && !until && await ensurePcc(signal);
        const pick = chooseDeep({ setting: s, text, context, preference: preference(), limited: !!until, pccReady, cloudAllowed });
        if (pick.brain === 'qwen') return askQwen(text, context, pick.why);
        if (pick.brain === 'none') return whenPccCannot(text, context, pick.why as CannotWhy, until, {}, proHandedOff);
        await waitHold(context, signal);
        // D2: back on the private cloud after another brain answered: one line, with its first words.
        const back = lastDeep === 'cloud-pro' || lastDeep === 'qwen' ? switchLine('pcc', null, null) : '';
        let spoke = false, lead = '';
        // B6: a picture turn's own responder says on the route who looked (the private cloud or Apple on device).
        context.onRoute?.({ answeredBy: 'qwen', deepBrain: 'pcc', deepWhy: proHandedOff && pick.why === 'private-cloud' ? 'needs-tool' : pick.why });
        lastBrain = 'pcc';
        /* T2 (live since v6.8.8.8 session 3): with the deep brain's tools on, the private cloud may call a tool of its list
           (turn/tools.ts, the short list), and LocAI runs it through what exists (turn/deepTools.ts). Not on a picture, and not on a turn LocAI already read
           something for (it answers from that). */
        const withTools = pick.why !== 'image' && !context.hostRead && !context.hostData && (d.tools ?? (() => deepToolsOn('pcc')))();   // M4: the private cloud's own setting
        /* v6.8.8.8 s9 (P2), s9A (D2): his standing choice is Cloud Pro. A turn LocAI's own record says needed a tool (a Mac
           command the read named and could not do; a look-up LocAI already made) is the private cloud's, as before.
           Otherwise Cloud Pro answers first and alone (its words held until it is known they are not the hand-off token):
           its answer is the turn's (1 Cloud Pro call, no private-cloud call); the hand-off token sends the same turn to the
           private cloud with its tools, while the stage says so. When Cloud Pro cannot, the line is said once and the private
           cloud answers. */
        let proLead = '', handedOff = proHandedOff && pick.why === 'private-cloud';
        if (pick.why === 'private-cloud' && !context.deepPick && !proHandedOff && cloudProChosen()) {
          if (context.tried || context.hostRead || context.hostData) context.onRoute?.({ answeredBy: 'qwen', deepBrain: 'pcc', deepWhy: 'needs-tool', cloudProTurn: { by: 'chosen', pccAsked: true, tool: true } });
          else {
            const st = await proState();
            cloudProKnown = st.ready;
            if (!st.ready) {
              if (st.why !== proNoteSaid) { proLead = say(context, cloudProCannotLine(st.why, st.until ?? null)); proNoteSaid = st.why; }
              fellBack(context, 'chosen', st.why, true);
            } else {
              context.onRoute?.({ answeredBy: 'qwen', deepBrain: 'cloud-pro', deepWhy: 'cloud-pro-chosen', cloudProTurn: { by: 'chosen', pccAsked: false, tool: false } });
              try {
                const r = await cloudProFirst(text, context);
                if ('out' in r) return r.out;
                // The hand-off: the token is dropped (never said), and the private cloud takes the turn with its tools.
                handedOff = true; lastBrain = 'pcc';
                context.onRoute?.({ answeredBy: 'qwen', deepBrain: 'pcc', deepWhy: 'needs-tool', cloudProTurn: { by: 'chosen', pccAsked: true, tool: true, handOff: true } });
              } catch (e) {
                if (signal.aborted || (e as Error)?.name === 'AbortError') throw e;
                const why = cannotOf(e);
                if (why !== proNoteSaid) { proLead = say(context, cloudProCannotLine(why)); proNoteSaid = why; }
                fellBack(context, 'chosen', why, true, { deepBrain: 'pcc', cloudProError: String((e as Error)?.message ?? e).slice(0, 160) });
                lastBrain = 'pcc';
              }
            }
          }
        }
        if (handedOff) beginWork(PCC_HANDOFF_WORK_ID, PCC_HANDOFF_THINKING);
        const calls: DeepToolCall[] = [], actHeld = withTools && context.actExpected === 'in_app';   // s8 (0.1)
        const onText = (t: string) => { if (t) { if (handedOff) endWork(PCC_HANDOFF_WORK_ID); if (!spoke && back && pick.why !== 'image') lead = say(context, back); spoke = true; } context.onText?.(t); };
        let out: string;
        try {
          out = await d.pcc.respond(text, { ...context, hold: undefined, onText: actHeld ? () => {} : onText, ...(withTools ? toolsOffer(context, 'pcc', calls) : {}) });
          if (pick.why !== 'image') lastDeep = 'pcc';
        } catch (e) {
          if (handedOff) endWork(PCC_HANDOFF_WORK_ID);
          pccPrepared = false;   // D4: a failed call forgets "ready"; the next turn reads the launcher's status again
          invalidatePccAccount();   // A2: a failed call may have been Apple's refusal for the limit; the chip and the next turn read it fresh
          if (signal.aborted || (e as Error)?.name === 'AbortError' || spoke || pick.why === 'image') throw e;   // Ty stopped it, words were out, or a look (its own refusal)
          const limited = await limitNow(), windowClosed = (e as { code?: unknown })?.code === 'not-in-this-context';
          return whenPccCannot(text, context, limited ? 'limited' : windowClosed ? 'window-closed' : 'pcc-error', limited, { deepError: String((e as Error)?.message ?? e).slice(0, 160) }, proHandedOff);
        }
        if (handedOff) endWork(PCC_HANDOFF_WORK_ID);
        /* v6.8.8.9 s8 (T3): his Deep brain is a model on this Mac and the private cloud answered this turn: its answer is a free
           reference for the local student (in the background; never on a turn with a Mac command). */
        { const ls = localStudent(context); if (ls && d.example && pick.why !== 'image') void d.example({ text, context, model: 'private cloud', reference: { text: out, tool: calls[0]?.name ?? null }, student: 'local', by: 'pcc', seat: ls }).catch(() => undefined); }
        if (actHeld) return proLead + await actOrSay(d.pcc, 'pcc', text, out, calls, context, onText, signal);
        if (!calls.length) return proLead + lead + out;
        lead = proLead + lead;
        // The tool could not run: her words stand, or the private cloud answers the turn without tools (runWhatItCalled).
        // v6.8.8.9 s7 (H3): handed the turn's tools for the cure round, as the local seat is.
        return lead + await runWhatItCalled(d.pcc, text, out, calls, { ...context, ...toolsOffer(context, 'pcc', []) }, onText, signal, 'pcc');
      })();
      return paidLead + rest;
  }
}
