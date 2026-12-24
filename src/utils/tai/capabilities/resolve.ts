// ── capabilities/resolve.ts (v6.8.6.2 Gate A) — one snapshot of everything TIA can do, right now ─────────────────────
//
// `resolveTaiCapabilities(inputs)` is pure and deterministic: the same inputs give the same snapshot. It composes the
// code-declared records (declared.ts), the broker manifests (readiness), the launcher's consent ledger, the shortcut
// approvals (and, from Gate C, tool cards), the cloud-lane settings and the capability switches. Model facts stay in
// brains/manifests.ts (records carry a `brain:<id>` reference); prices are never copied. Unknown stays Unknown.
//
// The same snapshot feeds the dispatcher, the persona's capability facts, the Apple model's tool list, the "What TIA can
// do" view and the smoke panel. `loadCapabilityInputs()` gathers the live inputs (reads only; nothing is armed).
import type { CapabilityReadiness, TaiCapability, CapabilityEffect } from '../contracts';
import type { NativeApp, NativeConsentCapability, NativeModuleManifest } from '../nativeClient';
import { nativeCapabilities, nativeConsent } from '../nativeClient';
import { DECLARED_CAPABILITIES, HUB_CAPABILITY_ID, type DeclaredCapability } from './declared';
import { loadHubLimits, missingLimit, type HubLimits } from '../controls/limits';
import { deriveApproval } from './policy';
import { loadShortcutPrefs, type ShortcutPrefsDoc } from '../shortcutPrefs';
import { loadCloudPrefs, type CloudPrefs, type CloudPrefsRead } from '../cloudPrefs';
import { isReservedShortcut } from '../senses/shortcuts';
import { BRAIN_MANIFESTS } from '../brains/manifests';
import { pccServeStatus, type PccServeState } from '../brains/pccServe';

export interface NativeSnapshot { apps: Partial<Record<NativeApp, { state: string; lastError?: string | null; modules: NativeModuleManifest[] }>> }
export interface ResolverInputs {
  asOf: number;
  /** null: the launcher could not be asked (readiness of native entries is Unknown, never ready). */
  native: NativeSnapshot | null;
  consent: { capabilities: NativeConsentCapability[] } | null;
  shortcuts: ShortcutPrefsDoc;
  cloud: CloudPrefs;
  /** Reserved shortcuts present in the owner's Shortcuts (true/false), or null when not known. */
  reserved: Record<string, boolean | null>;
  /** Is a host navigator registered (TAI is mounted in the app)? */
  navigator: boolean;
  /** v6.8.7.5 Gate 8: is the Hub's engine registered with TAI (controls/taiHub.ts)? Absent: read live. */
  hub?: boolean;
  /** v6.8.7.5 Gate 8: the owner's two limits for Hub jobs TIA starts. Absent: read live. */
  hubLimits?: HubLimits;
  /** v6.8.8.9 s9 (S10): Apple's private cloud as the launcher's `fm serve` reports it (brains/pccServe.ts), which is how the
   *  private cloud answers since v6.8.8.2. Absent or null: not read (its card reads Unknown, never Ready or Not set up). */
  pcc?: { state: PccServeState; reason: string | null } | null;
}

export interface CapabilitySnapshot {
  asOf: number;
  entries: TaiCapability[];
  /** "Let TIA decide" (§4.2.1). */
  letTaiDecide: boolean;
  /** Per-input provenance, for the view and the smoke panel. */
  sources: { native: 'launcher' | 'unavailable'; consent: 'launcher-ledger' | 'unavailable'; shortcuts: 'shortcut approvals'; cloud: 'cloud-lane settings' };
}

const permissionOf = (m: NativeModuleManifest | undefined, key?: string): string => {
  if (!m) return 'Unknown';
  const p = m.permission;
  if (typeof p === 'string') return p;
  if (p && typeof p === 'object') return key ? String((p as Record<string, unknown>)[key] ?? 'Unknown') : String(Object.values(p as Record<string, unknown>)[0] ?? 'Unknown');
  return 'not-required';
};

/** S10: the private cloud's readiness from `fm serve`'s state (the launcher's record). Pure. */
export function pccReadiness(p: ResolverInputs['pcc']): { readiness: CapabilityReadiness; reason?: string; source: string } {
  const source = 'fm serve (the launcher)';
  if (!p) return { readiness: 'unknown', reason: "Apple's private cloud has not been checked yet.", source };
  if (p.state === 'ready') return { readiness: 'ready', source };
  if (p.state === 'missing' || p.state === 'unsupported') return { readiness: 'unavailable', reason: p.reason ?? 'fm is not on this Mac.', source };
  if (p.state === 'starting' || p.state === 'restarting') return { readiness: 'not-ready', reason: "Apple's private cloud is starting.", source };
  return { readiness: 'not-ready', reason: p.reason ?? `fm serve is ${p.state}.`, source };
}
/** Readiness from the live manifests, the way capabilityFromManifest reads them; never guessed. */
export function readinessOf(d: DeclaredCapability, inp: ResolverInputs): { readiness: CapabilityReadiness; reason?: string; source: string } {
  const r = d.readinessFrom;
  switch (r.kind) {
    case 'always': return { readiness: 'ready', source: 'LocAI code' };
    case 'host': if (r.check === 'hub') return (inp.hub ?? hubProbe()) ? { readiness: 'ready', source: 'the Hub in this window' } : { readiness: 'not-ready', reason: 'The Hub is not loaded in this window yet.', source: 'the Hub in this window' };
      return inp.navigator ? { readiness: 'ready', source: 'host navigator' } : { readiness: 'unavailable', reason: 'TIA is not mounted in the app.', source: 'host navigator' };
    case 'not-in-this-build': return { readiness: 'unavailable', reason: r.reason, source: 'declared' };
    case 'reserved-shortcut': {
      const present = inp.reserved[r.name];
      return present === true ? { readiness: 'ready', source: 'Shortcuts listing' }
        : present === false ? { readiness: 'not-set-up', reason: `Add a shortcut named “${r.name}” to your TAI folder in Shortcuts.`, source: 'Shortcuts listing' }
        : { readiness: 'unknown', reason: 'Shortcuts have not been listed yet.', source: 'Shortcuts listing' };
    }
    case 'lane': {
      /* v6.8.8.9 s9 (S10). Cause (Ty: the private cloud's card read "Needs setting up" while it was answering): its readiness
         was the "TAI Cloud" shortcut's presence, which has not answered a turn since v6.8.8.2; the private cloud answers
         through `fm serve`, and its card now reads that. MacGPT still runs through its shortcut. */
      if (r.lane === 'apple-cloud') return pccReadiness(inp.pcc);
      const name = 'TAI ChatGPT', present = inp.reserved[name];
      return present === true ? { readiness: 'ready', source: `Shortcuts listing · ${BRAIN_MANIFESTS[r.lane].label}` }
        : present === false ? { readiness: 'not-set-up', reason: `Add a shortcut named “${name}” to your TAI folder in Shortcuts.`, source: 'Shortcuts listing' }
        : { readiness: 'unknown', reason: 'Shortcuts have not been listed yet.', source: 'Shortcuts listing' };
    }
    case 'native': {
      if (!inp.native) return { readiness: 'unknown', reason: 'The launcher did not answer.', source: 'broker manifest' };
      const app = inp.native.apps[r.app];
      if (!app || app.state !== 'ready') return { readiness: 'unavailable', reason: `LocAI ${r.app === 'senses' ? 'Senses' : 'Voice'} is ${app?.state ?? 'not running'}.`, source: 'broker manifest' };
      const m = app.modules.find(x => x.id === r.module);
      if (!m) return { readiness: 'unavailable', reason: `This LocAI ${r.app === 'senses' ? 'Senses' : 'Voice'} build has no ${r.module} module.`, source: 'broker manifest' };
      if (d.binding.op && Array.isArray(m.operations) && !m.operations.includes(d.binding.op)) return { readiness: 'unavailable', reason: `This build’s ${r.module} module has no ${d.binding.op} operation; rebuild LocAI Senses.`, source: `broker manifest ${m.id}@${m.version}` };
      if (m.readiness !== 'ready') return { readiness: m.readiness === 'unknown' ? 'unknown' : 'not-ready', reason: String(m.readinessReason || m.readiness), source: `broker manifest ${m.id}@${m.version}` };
      if (r.permissionKey) {
        const p = permissionOf(m, r.permissionKey);
        const writeOnlyOk = d.effect === 'create' && p === 'write-only';
        if (p !== 'granted' && !writeOnlyOk) return { readiness: p === 'Unknown' ? 'unknown' : 'not-set-up', reason: `macOS ${r.permissionKey} access is ${p}.`, source: `broker manifest ${m.id}@${m.version}` };
      }
      return { readiness: 'ready', source: `broker manifest ${m.id}@${m.version}` };
    }
  }
}

function accessOf(d: DeclaredCapability, inp: ResolverInputs): TaiCapability['access'] | undefined {
  /* v6.8.8.9 s3: a ledger-backed write that needs no Mac app (readiness `always`: the save folder, her documents' folders)
     has its consent read too; it has no macOS permission. Before, its card read Off after he turned it on. */
  if (d.consentFrom.kind !== 'ledger' || (d.readinessFrom.kind !== 'native' && !(d.readinessFrom.kind === 'always' && (d.consentFrom as { needsScopes?: boolean }).needsScopes))) return undefined;
  const r = d.readinessFrom.kind === 'native' ? d.readinessFrom : null, m = r ? inp.native?.apps[r.app]?.modules.find(x => x.id === r.module) : undefined;
  const row = inp.consent?.capabilities.find(x => x.id === (d.consentFrom as { id: string }).id);
  const standing = !!(row as { standing?: boolean } | undefined)?.standing && !!row?.armed;
  return { platform: m && r?.permissionKey ? permissionOf(m, r.permissionKey) : null, localConsent: !inp.consent ? 'unknown' : row?.armed ? 'on' : 'off', localExpiresAt: row?.armed ? row.expiresAt ?? null : null,
    localKind: row?.kind === 'per-use' ? 'per-use' : standing ? 'standing' : 'temporary',
    canStand: !!(row as { canStand?: boolean } | undefined)?.canStand, localSince: row?.armed ? (row as { armedAt?: number | null }).armedAt ?? null : null, lastUsedAt: (row as { lastUsedAt?: number | null } | undefined)?.lastUsedAt ?? null };
}
/** Plain words for a ledger-backed read that macOS allows but LocAI's temporary consent does not (CAL-02). */
export function consentOffReason(c: Pick<TaiCapability, 'title' | 'access'>): string | null {
  const a = c.access;
  if (!a || a.localConsent === 'on') return null;
  return a.localConsent === 'unknown' ? `${c.title}: LocAI could not read its consent ledger.`
    : `${c.title} is off in LocAI${a.platform === 'granted' ? ' (macOS still allows it; that permission lasts)' : ''}. Turn it on in Test Lab → Native capabilities${a.canStand ? ': for today, or until you turn it off' : ''}.`;
}

function consentOf(d: DeclaredCapability, inp: ResolverInputs): { inPlace: boolean; card?: string; source: string } {
  const c = d.consentFrom;
  switch (c.kind) {
    case 'none-needed': return { inPlace: true, source: 'no consent needed' };
    case 'owner-phrase': return { inPlace: true, source: 'your explicit request' };
    case 'card': return { inPlace: false, card: c.card, source: c.card };
    /* v6.8.8.9 s9 (S10): the lane's own switch is its on/off (switchOf); what may stop it beyond that is the hard off, Zero-egress
       or cloud settings that cannot be read. Before, the switch was read twice, and a switch that was off (the Deep brain on a
       model on this Mac) read "Needs setting up" while the private cloud still answered his sleep and his reads. */
    case 'cloud-pref': { const unreadable = !!(inp.cloud as Partial<CloudPrefsRead>).unreadable;
      return { inPlace: !inp.cloud.zeroEgress && !unreadable, source: unreadable ? 'cloud settings could not be read' : inp.cloud.zeroEgress ? 'Zero-egress is on' : 'cloud-lane settings' }; }
    case 'ledger': {
      const row = inp.consent?.capabilities.find(x => x.id === c.id);
      const armed = !!row && row.kind !== 'per-use' && row.armed === true && (!c.needsScopes || !!row.scopes?.length);
      return { inPlace: armed, card: c.card, source: inp.consent ? `consent ledger · ${c.id}` : 'consent ledger unavailable' };
    }
  }
}

function switchOf(d: DeclaredCapability, inp: ResolverInputs): { on: boolean; source: string } {
  if (d.switchFrom === 'not-switchable') return { on: true, source: 'always on (no switch)' };
  if (d.switchFrom === 'cloud-pref') return { on: inp.cloud.appleCloud === true, source: 'cloud-lane settings · Apple Cloud' };
  if (d.defaultOff) return { on: (inp.shortcuts.capabilitiesOn ?? []).includes(d.id), source: 'capability switches (off until you turn it on)' };
  return { on: !(inp.shortcuts.capabilitiesOff ?? []).includes(d.id), source: 'capability switches' };
}

/** v6.8.8.9 s9 (S8): the create abilities whose review card he may set to "On her own" (default "Asks first"). */
export const OWN_CHOICE_CARD_IDS: ReadonlySet<string> = new Set(['sense.calendar.create', 'sense.reminders.create']);
/** His pill on a create ability: On her own (free), Asks first (ask), or not chosen yet (null: the declared default). */
const ownerCreateChoice = (id: string, inp: ResolverInputs): 'free' | 'ask' | null =>
  (inp.shortcuts.capabilitiesAsk ?? []).includes(id) ? 'ask' : (inp.shortcuts.capabilitiesFree ?? []).includes(id) ? 'free' : null;
function fromDeclared(d: DeclaredCapability, inp: ResolverInputs): TaiCapability {
  const { readinessFrom: _r, consentFrom: _c, defaultChoice, switchFrom: _s, ...base } = d;
  const ready = readinessOf(d, inp), consent = consentOf(d, inp), sw = switchOf(d, inp);
  const approval = d.effect === 'read'
    ? deriveApproval({ effect: d.effect, consentInPlace: consent.inPlace, existingCard: consent.card })
    : d.effect === 'spend' ? deriveApproval({ effect: d.effect, ownerSpendLimits: d.id === HUB_CAPABILITY_ID && !missingLimit(inp.hubLimits ?? loadHubLimits()) })
    /* v6.8.8.7 s4 (H): a create ability's "Asks first" / "On her own" pill is the owner's choice (it was the declared default only). */
    /* v6.8.8.9 s9 (S8, Ty 12-18): an event and a reminder take the same pill. Their card is the default ("Asks first"); set to
       "On her own", no card (the draft is still checked against his words; the dispatcher still asks for a trigger or a phone). */
    : deriveApproval({ effect: d.effect, defaultChoice, ownerChoice: d.effect === 'create' ? ownerCreateChoice(d.id, inp) : null, ownerStricter: d.consentFrom.kind === 'card' && !(OWN_CHOICE_CARD_IDS.has(d.id) && ownerCreateChoice(d.id, inp) === 'free') ? 'ask' : null, choiceSource: consent.source });
  const access = accessOf(d, inp);
  return { ...base, readiness: ready.readiness, ...(ready.reason ? { readinessReason: ready.reason } : {}), approval, enabled: sw.on, ...(access ? { access } : {}),
    sources: { readiness: ready.source, approval: consent.source, enabled: sw.source, cost: d.cost.ref ?? 'declared', ...(d.cost.ref?.startsWith('brain:') ? { model: d.cost.ref } : {}) } };
}

/** An approved owner shortcut as a capability. Its tool card (Gate C) says what it does; without one, its effect is
 *  unknown and it asks every time (treated as send) and is never model-callable. */
function fromShortcut(s: ShortcutPrefsDoc['shortcuts'][number], inp: ResolverInputs): TaiCapability | null {
  if (isReservedShortcut(s.name) || !s.approval) return null;
  const sensesReady = inp.native?.apps.senses?.state === 'ready';
  const card = s.card ?? null;
  const effect: CapabilityEffect | 'unknown' = card?.effect ?? 'unknown';
  const askFirst = s.approval === 'ask';
  const approval = effect === 'read' ? deriveApproval({ effect, consentInPlace: true, ownerStricter: askFirst ? 'ask' : null, choiceSource: 'Ask first' })
    : effect === 'create' ? deriveApproval({ effect, ownerChoice: s.approval, choiceSource: askFirst ? 'your approval (Ask first)' : 'your approval (Run freely)' })
    : deriveApproval({ effect, ownerStricter: askFirst ? 'ask' : null, choiceSource: 'Ask first' });
  const inputs: TaiCapability['inputs'] = !card ? { type: 'unknown', note: 'Add tool details to say what it takes in.' } : card.input === 'none' ? { type: 'none' } : card.input === 'text' ? { type: 'text', maxChars: 24000 } : card.input === 'file' ? { type: 'file', ...(card.inputFileType ? { mime: card.inputFileType } : {}) } : { type: 'unknown', note: 'Other input.' };
  const outputs: TaiCapability['outputs'] = !card ? { type: 'unknown', note: 'Add tool details to say what it gives back.' } : card.output === 'text' ? { type: 'text', maxChars: 24000 } : card.output === 'file' ? { type: 'file' } : card.output === 'nothing' ? { type: 'none' } : { type: 'unknown', note: 'Not sure.' };
  const v = card?.verifyWith;
  const verification: TaiCapability['verification'] = v ? { channel: 'independent', postcheck: { capabilityId: `shortcut:${v.shortcut}`,
    expect: v.expect === 'non-empty' ? { kind: 'non-empty', field: 'text' } : { kind: 'text-match', field: 'text', expectedArg: 'input', mode: v.expect === 'equals-input' ? 'normalized' : 'contains' } } } : null;
  return {
    id: `shortcut:${s.name}`, title: s.name, description: (card?.description || `Your shortcut “${s.name}”.`).slice(0, 200), method: 'shortcut',
    binding: { app: 'senses', module: 'shortcuts', op: 'run', shortcutName: s.name, handler: 'shortcut.run' },
    inputs, outputs, effect, residency: 'this-mac', egress: card ? (card.effect === 'send' ? 'Whatever the shortcut sends, to whom it sends it (your tool card says it sends something).' : null) : null,
    cost: { basis: card?.effect === 'spend' ? 'billed' : card ? 'free' : 'unknown' },
    // LocAI Senses not answering is Unknown here, not refused: the run path reports it truthfully (v6.8.6 behavior).
    readiness: s.missing ? 'unavailable' : sensesReady ? 'ready' : 'unknown', ...(s.missing ? { readinessReason: 'Not in your TAI folder any more.' } : !sensesReady ? { readinessReason: inp.native ? 'LocAI Senses is not running.' : 'The launcher did not answer.' } : {}),
    approval, modelCallable: !!card && card.effect === 'read' && (card.input === 'none' || card.input === 'text') && card.output === 'text',
    verification, provenance: { declaredBy: 'owner-tool-card', version: card ? `card@${card.at}` : 'no card' },
    enabled: s.enabled !== false, sources: { readiness: 'shortcut approvals + broker', approval: `your approval (${s.approval === 'free' ? 'Run freely' : 'Ask first'})${card ? ' + tool card' : ' · no tool card'}`, enabled: 'shortcut approvals', cost: card ? 'tool card' : 'unknown' },
  };
}

export function resolveTaiCapabilities(inp: ResolverInputs): CapabilitySnapshot {
  const declared = DECLARED_CAPABILITIES.map(d => fromDeclared(d, inp));
  const owned = inp.shortcuts.shortcuts.map(s => fromShortcut(s, inp)).filter((x): x is TaiCapability => !!x).sort((a, b) => a.id.localeCompare(b.id));
  return { asOf: inp.asOf, entries: [...declared, ...owned], letTaiDecide: inp.shortcuts.letTaiDecide !== false,
    sources: { native: inp.native ? 'launcher' : 'unavailable', consent: inp.consent ? 'launcher-ledger' : 'unavailable', shortcuts: 'shortcut approvals', cloud: 'cloud-lane settings' } };
}

/* ── live inputs ── */
const RESERVED = ['TAI Save to Notes', 'TAI Read Note', 'TAI Cloud', 'TAI ChatGPT'];
let reservedCache: { at: number; value: Record<string, boolean | null> } | null = null;
let navigatorProbe: () => boolean = () => false;
/** v6.8.7.5 Gate 8: is the Hub's engine registered with TAI? (controls/taiHub.ts sets the probe.) */
let hubProbe: () => boolean = () => false;
export function setCapabilityHubProbe(f: () => boolean) { hubProbe = f; }
export function setCapabilityNavigatorProbe(f: () => boolean) { navigatorProbe = f; }
export const navigatorAvailable = () => navigatorProbe();
export function resetCapabilityInputsForTests() { reservedCache = null; }

export async function loadCapabilityInputs(opts: { now?: number; listReserved?: () => Promise<string[]>; force?: boolean; /** S10: tests' stand-in for the launcher's fm serve status */ pccStatus?: () => Promise<{ state: PccServeState; reason?: string | null }> } = {}): Promise<ResolverInputs> {
  const now = opts.now ?? Date.now();
  const [native, consent, pcc] = await Promise.all([nativeCapabilities(false).catch(() => null), nativeConsent().catch(() => null),
    (opts.pccStatus ?? pccServeStatus)().then(s => (typeof s?.state === 'string' ? { state: s.state, reason: s.reason ?? null } : null), () => null)]);   // S10: a read of fm serve's state; nothing is sent to Apple
  let reserved: Record<string, boolean | null> = Object.fromEntries(RESERVED.map(n => [n, null]));
  if (!opts.force && reservedCache && now - reservedCache.at < 30000) reserved = reservedCache.value;
  else if (native?.apps.senses?.state === 'ready') {
    try {
      const names = opts.listReserved ? await opts.listReserved() : (await (await import('../senses/shortcuts')).listTaiShortcuts()).names;
      reserved = Object.fromEntries(RESERVED.map(n => [n, names.includes(n)]));
      reservedCache = { at: now, value: reserved };
    } catch { /* stays Unknown */ }
  }
  return { asOf: now, native: native as NativeSnapshot | null, consent, shortcuts: loadShortcutPrefs(), cloud: loadCloudPrefs(), reserved, navigator: navigatorProbe(), pcc };
}

/** The live snapshot. */
export async function taiCapabilitySnapshot(opts: Parameters<typeof loadCapabilityInputs>[0] = {}): Promise<CapabilitySnapshot> {
  return resolveTaiCapabilities(await loadCapabilityInputs(opts));
}
