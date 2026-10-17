// ── senses/capabilities.ts (v6.8.5 M6) — every native sense as a CapabilityState: live readiness, macOS permission,
// LocAI consent and policy, in one place for the capability cards, the Acceptance panel and persona facts.
import { nativeCapabilities, nativeConsent, type NativeConsentCapability, type NativeModuleManifest } from '../nativeClient';
import { CAPABILITY_CONTRACT_VERSION, type CapabilityState } from '../contracts';
import { CAMERA_STATUS_TEXT, TAI_CAMERA_USE } from '../cameraPolicy';

export interface SenseSpec { id: string; title: string; module: string; consent: string; permissionKey?: string; what: string }
export const SENSES: readonly SenseSpec[] = Object.freeze([
  { id: 'vision-text', title: 'Text in images', module: 'vision', consent: 'vision-text', what: 'Reads text in an image you drop onto TAI, on this Mac.' },
  { id: 'screen-capture', title: 'Screen capture', module: 'imageSource', consent: 'screen-capture', permissionKey: 'screen', what: 'One capture of a window or display you choose, read for text. Asked every time; nothing kept.' },
  { id: 'camera', title: 'Camera source', module: 'imageSource', consent: 'camera-smoke', permissionKey: 'camera', what: CAMERA_STATUS_TEXT },
  { id: 'language', title: 'Language', module: 'language', consent: 'language', what: 'Sentence meaning, language and names in text TAI already has (memory and routing).' },
  { id: 'calendar-read', title: 'Calendar read', module: 'calendar', consent: 'calendar-read', permissionKey: 'calendar', what: 'Your upcoming events, when you ask TAI about your schedule.' },
  { id: 'calendar-create', title: 'Calendar create', module: 'calendar', consent: 'calendar-create', permissionKey: 'calendar', what: 'One event, only after you confirm its preview card. No edits or deletes.' },
  { id: 'spotlight', title: 'Spotlight', module: 'spotlight', consent: 'spotlight', what: 'File names and details in folders you choose. Contents are never read.' },
]);

const permissionOf = (m: NativeModuleManifest | undefined, key?: string): string => {
  if (!m) return 'Unknown';
  const p = m.permission;
  if (typeof p === 'string') return p;
  if (p && typeof p === 'object' && key) return String((p as Record<string, unknown>)[key] ?? 'Unknown');
  return 'not-required';
};
const consentOf = (c: NativeConsentCapability | undefined): CapabilityState['consent'] =>
  !c ? 'denied' : c.kind === 'per-use' ? 'not-armed' : c.armed ? 'allowed' : 'not-armed';

export interface SenseState extends CapabilityState { spec: SenseSpec; ledger: NativeConsentCapability | null; appState: string }

/** Read once (no polling). A sense whose app is not running reads as its app state, never as ready. */
export async function senseStates(): Promise<SenseState[]> {
  const [caps, consent] = await Promise.all([nativeCapabilities(false, true), nativeConsent()]);   // fresh: permissions change while the app runs
  const senses = caps.apps.senses;
  return SENSES.map(spec => {
    const m = senses?.modules?.find(x => x.id === spec.module);
    const ledger = consent.capabilities.find(c => c.id === spec.consent) ?? null;
    const readiness = senses?.state !== 'ready' ? `app-${senses?.state ?? 'stopped'}` : m?.readiness ?? 'unavailable';
    return { contract: CAPABILITY_CONTRACT_VERSION, id: spec.id, app: 'senses', version: m?.version ?? '—', readiness,
      permission: spec.permissionKey ? permissionOf(m, spec.permissionKey) : permissionOf(m),
      consent: consentOf(ledger ?? undefined), ...(spec.id === 'camera' && !TAI_CAMERA_USE ? { policyBlocked: CAMERA_STATUS_TEXT } : {}),
      spec, ledger, appState: senses?.state ?? 'stopped' };
  });
}
