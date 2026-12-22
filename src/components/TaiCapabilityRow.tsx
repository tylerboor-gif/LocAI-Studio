// ── TaiCapabilityRow.tsx (v6.8.8 K2, item 9) — one row per capability on TAI › What TIA can do ──────────────────────────
// Ty, 2026-11-20: the two lists disagreed. Causes: TaiReadersPanel built its rows from SettingRow + Toggle while
// TaiCapabilitiesView built `tai-capability-row` by hand with raw `locai-pill` buttons; in the second list the Toggle set
// the capability switch while the consent line's "Turn off" disarmed LocAI's consent ledger, so one row could read On,
// "Cannot run" and "LocAI: off" together. Both lists now draw each capability with the shared SettingRow (chips on a line
// under the label, the facts at the row's full width, the shared Toggle and Button) and the pieces here:
//   · the six standing reads (consent.mjs STANDING_READS) have ONE switch meaning "TIA may use this": it reads On only
//     when the capability switch is set AND standing consent is armed, so a row shows exactly what was true before it;
//   · "Cannot run" only when macOS has not granted access, with the one button that asks macOS (from an owner click);
//   · a capability whose permission is a row of the top list (Reminders, Mail, Contacts, web pages) is not listed below.
// consent.mjs arm() writes LocAI's own ledger only and never asks macOS, so no switch here raises a macOS prompt.
import type { HTMLAttributes, ReactNode } from 'react';
import { Button } from './ui';
import type { TaiCapability } from '../utils/tai/contracts';
import { DECLARED_CAPABILITIES } from '../utils/tai/capabilities/declared';
import { nativeInvoke } from '../utils/tai/nativeClient';

/** consent.mjs STANDING_READS: the reads that may stay on until Ty turns them off. arm() refuses every other one. */
export const STANDING_READS = Object.freeze(['calendar-read', 'spotlight', 'reminders-read', 'mail-read', 'contacts-read', 'browser-read', /** v6.8.8.10 s2 (Gate A) */ 'desktop-finder', 'desktop-browser', 'desktop-clipboard'] as const);
/** The ledger ids whose rows are in the top list (TaiReadersPanel); the list below does not repeat them. */
export const TOP_LIST_LEDGERS = Object.freeze(['reminders-read', 'mail-read', 'contacts-read', 'browser-read']);

/** The consent ledger id a capability's consent lives under, or null. */
export function ledgerOf(id: string): string | null {
  const d = DECLARED_CAPABILITIES.find(x => x.id === id);
  return d?.consentFrom.kind === 'ledger' ? d.consentFrom.id : null;
}
/** The standing read a capability is (its ledger id), or null. */
export function standingReadOf(id: string): string | null {
  const l = ledgerOf(id);
  return l && ((STANDING_READS as readonly string[]).includes(l) || l === 'save-folder' || l === 'documents-write') ? l : null;   // v6.8.8.2 E3: TIA's standing writes (v6.8.8.9 s3: and her documents' folders)
}
/** Shown in the top list, so not again below. */
export const inTopList = (id: string) => { const l = ledgerOf(id); return !!l && TOP_LIST_LEDGERS.includes(l); };

const EFFECT: Record<string, string> = { read: 'Looks up', configure: 'Changes a setting', create: 'Creates', send: 'Sends', delete: 'Deletes', spend: 'Spends', unknown: 'Unknown effect' };
const POLICY: Record<string, string> = { auto: 'Runs on its own', free: 'Runs freely', ask: 'Asks first', 'always-ask': 'Asks every time' };
const READINESS: Record<string, string> = { ready: 'Ready', 'not-ready': 'Not ready', unavailable: 'Unavailable', 'not-set-up': 'Not set up', unknown: 'Unknown' };
const COST: Record<string, string> = { free: '$0', 'quota-metered': '$0 to LocAI · daily limit applies', billed: 'Billed', unknown: 'Cost unknown' };

/** macOS's own answer when it has not granted access (denied, not asked yet, restricted; write-only for a read), else null. */
export function macBlocked(c: TaiCapability): string | null {
  const p = c.access?.platform;
  if (!p) return null;
  if (p === 'denied' || p === 'not-requested' || p === 'restricted') return p;
  return p === 'write-only' && c.effect !== 'create' ? p : null;
}
const MAC: Record<string, { name: string; pane: string }> = { calendar: { name: 'Calendar', pane: 'Calendars' }, reminders: { name: 'Reminders', pane: 'Reminders' }, contacts: { name: 'Contacts', pane: 'Contacts' } };
const moduleOf = (id: string) => { const d = DECLARED_CAPABILITIES.find(x => x.id === id); return d?.readinessFrom.kind === 'native' ? d.readinessFrom.module : null; };

/** The chips under a row's label: what it does, whether it is ready, how it runs, and whether TIA's model may call it. */
export function CapabilityChips({ c, on, callable = false }: { c: TaiCapability; on: boolean; callable?: boolean }) {
  const blocked = macBlocked(c), standing = !!standingReadOf(c.id);
  // One answer for "how it runs": Cannot run only when macOS has not granted access; a standing read that is off says
  // nothing more (its switch says Off); any other refusal needs setting up first (the facts say why).
  const policy = blocked ? 'Cannot run' : standing ? (on ? POLICY.auto : null) : c.approval.policy === 'refused' ? 'Needs setting up' : POLICY[c.approval.policy] ?? null;
  return <>
    <span className="tai-chip" data-effect={c.effect}>{EFFECT[c.effect] ?? c.effect}</span>
    <span className="tai-chip" data-state={c.readiness === 'ready' ? 'ready' : c.readiness === 'unknown' ? 'unknown' : 'missing'} title={c.readinessReason}>{READINESS[c.readiness]}</span>
    {policy && <span className="tai-chip is-passive" data-tai-capability-policy={blocked ? 'refused' : c.approval.policy} title={c.approval.source}>{policy}</span>}
    {callable && <span className="tai-chip is-passive" data-tai-capability-callable>TIA can call it</span>}
  </>;
}

/** v6.8.8.3 corrective G2: the one status chip on an ability's card (the reference's "Ready", "Not set up", "Mail not
 *  open"): Cannot run when macOS has not granted access, else its readiness. What it does and how it runs are on the card. */
export function AbilityStatus({ c }: { c: TaiCapability }) {
  // A ready ability that a rule refuses until it is set up (the Hub before both job limits are set) says so.
  const blocked = macBlocked(c), setup = !blocked && c.readiness === 'ready' && !standingReadOf(c.id) && c.approval.policy === 'refused';
  return <span className="tai-chip" data-tai-ability-status={blocked ? 'refused' : setup ? 'needs-setup' : c.readiness} data-state={blocked || setup ? 'missing' : c.readiness === 'ready' ? 'ready' : c.readiness === 'unknown' ? 'unknown' : 'missing'}
    title={blocked ? undefined : setup ? c.approval.source : c.readinessReason}>{blocked ? 'Cannot run' : setup ? 'Needs setting up' : READINESS[c.readiness]}</span>;
}
const when = (t?: number | null) => t ? new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : null;
const where = (c: TaiCapability) => c.egress ?? (c.residency === 'this-mac' ? 'Nothing leaves this Mac.' : c.residency);
/** The facts line, at the row's full width: what leaves the Mac, cost, its check afterwards, why it is not ready, and for
 *  a standing read macOS's own state, how long it is on and when TIA last used it. */
export function capabilityFacts(c: TaiCapability, extra: ReadonlyArray<string | null | false | undefined> = []): string {
  const a = c.access, standing = !!standingReadOf(c.id), blocked = !!macBlocked(c), parts: string[] = [`${where(c)}`, COST[c.cost.basis] ?? c.cost.basis];
  if (c.verification) parts.push(`checked afterwards through ${c.verification.postcheck.capabilityId}`);
  // macOS refusing access is said once, in plain words, by MacAccessNote under the row
  if (c.readiness !== 'ready' && c.readinessReason && !blocked) parts.push(c.readinessReason);
  else if (!standing && c.approval.policy === 'refused') parts.push(c.approval.source.replace(/^\w+ · /, ''));
  if (a && standing) {
    if (a.platform && !blocked) parts.push(`macOS: ${a.platform}`);
    if (a.localConsent === 'on' && a.localKind === 'temporary' && a.localExpiresAt) parts.push(`on for today, until ${new Date(a.localExpiresAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`);
    if (a.localConsent === 'on' && a.localKind === 'standing' && a.localSince) parts.push(`on since ${when(a.localSince)}`);
    if (a.localConsent === 'unknown') parts.push('LocAI could not read its consent list');
    parts.push(`last used ${when(a.lastUsedAt) ?? 'not yet'}`);
  }
  for (const x of extra) if (x) parts.push(x);
  return parts.join(' · ');
}

/** When macOS has not granted access: the plain words, and (when macOS can still ask) the one button that asks it. */
export function MacAccessNote({ c, onAsked }: { c: TaiCapability; onAsked: () => void }): ReactNode {
  const p = macBlocked(c), mod = moduleOf(c.id), mac = mod ? MAC[mod] : null;
  if (!p || !mod || !mac) return null;
  if (p === 'not-requested') return <p className="ui-note" data-tai-mac-access={mod}>macOS has not been asked for {mac.name} access yet, so TIA can’t use this.{' '}
    <Button size="sm" onClick={() => void nativeInvoke('senses', mod, 'requestAccess', {}, { deadlineMs: 120000 }).catch(() => null).finally(onAsked)} data-tai-mac-ask={mod}>Ask macOS for {mac.name} access</Button></p>;
  return <p className="ui-note" data-tai-mac-access={mod}>macOS does not let LocAI use your {mac.name.toLowerCase()} ({p}), so TIA can’t use this. Allow LocAI in System Settings › Privacy &amp; Security › {mac.pane}.</p>;
}

/* ── v6.8.8.11 s5 (Gate C2; Ty 12-22, locked): one source, one row ──
   A source's three answers stood on three tabs: on or off on its card, "Asks first / On her own" under it, and whether a cloud brain
   may see it on a card of its own under Brains & Hub. They stand side by side here, right after the source's name. */
export function SourceHead() {
  return <div className="tai-source is-head" aria-hidden="true"><span>Source</span><span>On</span><span>How she uses it</span><span>Cloud may see</span></div>;
}
export function SourceRow({ title, status, control, runs, cloud, description, foot, children, className, ...rest }: { title: ReactNode; status?: ReactNode; control?: ReactNode; /** Ask first / On her own, or its fixed answer */ runs?: ReactNode; /** whether a paid or realtime brain may be sent it */ cloud?: ReactNode; description?: ReactNode; foot?: ReactNode } & Omit<HTMLAttributes<HTMLDivElement>, 'title'>) {
  return <div className={`tai-source${className ? ` ${className}` : ''}`} role="group" {...rest}>
    <div className="tai-source-what"><span className="tai-source-title">{title}{status}</span>{description && <p className="tai-source-says">{description}</p>}</div>
    <div className="tai-source-on">{control}</div>
    <div className="tai-source-runs">{runs}</div>
    <div className="tai-source-cloud">{cloud ?? <span className="ui-note">Stays here</span>}</div>
    {(children || foot) && <div className="tai-source-more">{children}{foot && <p className="tai-source-foot">{foot}</p>}</div>}
  </div>;
}
