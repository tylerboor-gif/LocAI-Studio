// ── scripts/tai-native/native-operations.mjs (v6.8.8.8 session 4, W2) — what each native module may be asked, written once ──
//
// The operations of every module of LocAI's four Mac apps (LocAI Senses, LocAI Voice, LocAI Browser, LocAI Vault, and the `system`
// module each carries), as their Swift manifests name them. The launcher's ledger (consent.mjs `capabilityFor`) refuses an
// operation a module does not have from this list, and the stand-ins (fixture-senses.mjs, fixture-broker.mjs,
// fixture-browser.mjs) take their manifests from it and ask the ledger before they answer. A test
// (tests/live-session/v6888-s4-gate-w.ts) holds this list equal to the Swift manifests both ways, as
// apple-decide-kinds.mjs holds decide's kinds. A new Swift operation is added here or the build's test fails.
//
// Before W2 each held its own list: Senses gained media.play, apps.openURL and apps.browsers in session 3, the stand-in
// listed them, and the ledger refused them on a real Mac.

import { VAULT_OPERATIONS } from './vault-rules.mjs';

/** Every module's operations, by module id (the ids are unique across the apps; `system` is in each). */
export const NATIVE_OPERATIONS = Object.freeze({
  'system': Object.freeze(['ping', 'wait', 'echo', 'resources']),
  // LocAI Senses (Senses/SensesModules.swift)
  appleModel: Object.freeze(['availability', 'open', 'prewarm', 'respond', 'decide', 'close', 'toolResult', 'discard', 'countTokens', 'respondImage']),
  imageSource: Object.freeze(['list', 'targets', 'cameras', 'look']),
  vision: Object.freeze(['recognizeText', 'recognizeTable']),
  hands: Object.freeze(['availability', 'inspect', 'interpret', 'verify', 'invalidate', 'supervision', 'readFront', 'target']),
  handsExecutor: Object.freeze(['availability', 'acquire', 'release', 'press', 'type', 'select', 'scroll', 'insert']),
  language: Object.freeze(['embed', 'identify', 'entities', 'contentWords']),
  calendar: Object.freeze(['requestAccess', 'calendars', 'upcoming', 'create', 'deleteCreated', 'createdStatus']),
  spotlight: Object.freeze(['search']),
  shortcuts: Object.freeze(['list', 'run', 'cancel', 'open']),
  reminders: Object.freeze(['requestAccess', 'lists', 'read', 'create', 'createdStatus']),
  mail: Object.freeze(['accounts', 'list', 'message']),
  volume: Object.freeze(['classify']),
  handPose: Object.freeze(['track', 'desk', 'replay']),
  contacts: Object.freeze(['requestAccess', 'search', 'contact']),
  privateCloud: Object.freeze(['quota']),
  objectLift: Object.freeze(['standby', 'release', 'lift', 'scanInputs']),
  notify: Object.freeze(['status', 'post', 'show', 'cancel', 'pending']),
  afm2Probe: Object.freeze(['pccProfile']),
  apps: Object.freeze(['open', 'find', 'openURL', 'browsers']),
  media: Object.freeze(['control', 'play', 'library', /** v6.8.8.9 s6 (M1b): the player now, read only */ 'state']),
  desktopBridge: Object.freeze(['finderSelection', 'browserTab', 'clipboard']),   // v6.8.8.10 s2 (Gate A): desktop-bridge.mjs DESKTOP_BRIDGE_OPS
  // LocAI Voice (Voice/VoiceModule.swift)
  voice: Object.freeze(['hello', 'voices', 'inputs', 'start', 'stop', 'speak', 'playAudio', 'replyEnd', 'turnBoundary', 'interrupt', 'bargeIn', 'bargeInStats', 'voiceLog', 'turnTrial', 'smartTurn', 'turnScore', /** v6.8.8.9 s8 (A3) */ 'turnClips', 'turnClip', 'turnClipDrop', 'ambientStats', 'interruptionDiagnostics', 'tuning', 'levels', 'interruptionPolicy', 'scribeStart', 'scribeStop', 'scribeCancel', 'scribeStatus', /** v6.8.8.13 s1 (A5, D56) */ 'holdForRemote', 'releaseFromRemote', 'remoteAudioStart', 'remoteAudioChunk', 'remoteAudioEnd']),
  // LocAI Browser (Browser/BrowserModule.swift)
  browser: Object.freeze(['status', 'open', 'navigate', 'back', 'observe', 'stale', 'highlight', 'extract', 'results', 'act', 'snapshot', 'show', 'close', 'fetchPages']),
  // LocAI Vault (Vault/VaultModule.swift), v6.8.8.13 s1 (A1): asked by the launcher itself (vault-client.mjs), never by a page (consent.mjs)
  vault: VAULT_OPERATIONS,
});

/** The launcher's own steps, decided by the same ledger but never sent to a Mac app under these names: a picture Ty gave
 *  her (services.mjs /tai/native/give), the lifted cut-out's look (/tai/native/lift-look), a saved note (files) and a
 *  document's copy (documents, v6.8.8.9 s3). */
export const LAUNCHER_STEPS = Object.freeze({
  imageSource: Object.freeze(['give']),
  objectLift: Object.freeze(['look']),
  files: Object.freeze(['saveMarkdown']),
  documents: Object.freeze(['write']),   // v6.8.8.9 s3 (D1.5): the document worker's copies (scripts/locai-doc-service.mjs)
});

/** The operations a module has (its Swift manifest's), or null for a module no Mac app has. */
export const operationsOf = (module) => NATIVE_OPERATIONS[module] ? [...NATIVE_OPERATIONS[module]] : null;

/** Why the ledger refuses this operation for lack of it, in the ledger's own words, or null when the module has it. Pure. */
export function nativeOperationProblem(module, op) {
  const m = String(module ?? ''), o = String(op ?? '');
  const has = NATIVE_OPERATIONS[m], steps = LAUNCHER_STEPS[m];
  if (!has && !steps) return `There is no native module ${m.slice(0, 40)}.`;
  if (has?.includes(o) || steps?.includes(o)) return null;
  return `${m} has no governed operation ${o.slice(0, 40)}.`;
}
