// ── TaiControls.tsx (v6.8.8.9 session 9, Gate S; v6.8.8.11 session 5, Gate C2) — Abilities › Overview ──
// Four readouts, then nine master cards, each its toggle on the title line, one plain sentence, its switches as pills and where they
// live. Every master and every pill is the contract's (capabilities/controls.ts): a pill is the same switch as the one on its
// ability's row, never a copy, and a master off remembers what was on and brings it back.
// v6.8.8.11 s5 (Ty 12-22, locked): what only repeated another place is gone: the brain in the seat, its settings read back as bars and
// "Always the same" (the side rail owns the brain), "What they may spend" (Spending money's own pills), "What they may do" (the paid
// card's own tools) and the sentence about what she learns (Check-up, one press away).
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Badge, Button, Card, CardGrid, Stat, StatStrip, Toggle, type Tone } from './ui';
import { masterCount, masterOf, masterOn, rememberedOf, setMaster, subscribeControls, controlsRevision, type ControlMaster, type ControlSwitch, type MasterId } from '../utils/tai/capabilities/controls';
import { nativeConsent } from '../utils/tai/nativeClient';
import { heyTiaOn, readHeyTia } from '../utils/tai/ambient/heyTia';
import { disarmAmbient, getAmbient } from '../utils/tai/ambient/ambient';
import { HeyTiaLine, QuietHoursRow } from './TaiVoiceEngines';
import { loadCloudPrefs } from '../utils/tai/cloudPrefs';
import { requestLabView } from '../utils/tai/insights/labNav';
import { CloudSettingsBanner } from './TaiCapabilitiesView';

/** The nine masters, in the contract's order. */
export const OVERVIEW_MASTERS: readonly MasterId[] = Object.freeze(['zero-egress', 'spending', 'files', 'outside', 'own', 'hands', 'microphone', 'camera', 'cloud-see']);
/** Masters whose switches carry news when on (amber): money and reaching outside. */
const WARN: ReadonlySet<MasterId> = new Set(['spending', 'outside', 'cloud-see']);
/** The ledger rows that are on only with a folder chosen (the ability's own card asks for it). */
const FOLDER_LEDGERS: ReadonlySet<string> = new Set(['save-folder', 'documents-write', 'spotlight']);
export const ALWAYS_ASKS_LINE = 'Always asks, whatever is set here: sending, deleting and paying. She never types into a password field and never touches an app on your never-touch list.';
export const ZERO_EGRESS_DIMS_LINE = 'Zero-egress is on, so no cloud or paid brain is asked. These are kept as you left them and apply again when you turn it off.';

/** A master card's chip: its words and its tone. Pure. */
export function masterChip(m: Pick<ControlMaster, 'id' | 'inverted'>, on: boolean, n: { on: number; of: number }): { text: string; tone: Tone } {
  if (m.inverted) return on ? { text: 'On: nothing leaves', tone: 'good' } : { text: `${n.on} of ${n.of} may leave`, tone: 'neutral' };
  const text = n.on === 0 ? 'Off' : n.on === n.of ? 'All on' : `${n.on} of ${n.of} on`;
  return { text, tone: n.on === 0 ? 'neutral' : WARN.has(m.id) ? 'warn' : 'good' };
}
/** The four readouts on top, from the masters. Pure over what it is given. */
export function controlReadouts(r: { zeroEgress: boolean; leaving: number; spending: number; own: { on: number; of: number }; listening: boolean }) {
  return [
    { id: 'leaves', label: 'Leaves this Mac', value: r.zeroEgress || r.leaving === 0 ? 'Nothing' : `${r.leaving} ${r.leaving === 1 ? 'way' : 'ways'} out`, tone: (r.zeroEgress || r.leaving === 0 ? 'good' : 'neutral') as Tone, hint: r.zeroEgress ? 'Zero-egress is on' : 'Zero-egress is off' },
    { id: 'spend', label: 'Can spend money', value: r.spending === 0 ? 'Nothing' : `${r.spending} ${r.spending === 1 ? 'thing' : 'things'}`, tone: (r.spending ? 'warn' : 'neutral') as Tone, hint: 'Paying always asks first' },
    { id: 'own', label: 'Acts without asking', value: `${r.own.on} of ${r.own.of}`, tone: 'neutral' as Tone, hint: 'Sends and deletes always ask' },
    { id: 'listening', label: 'Listening', value: r.listening ? 'Always' : 'When you start', tone: (r.listening ? 'warn' : 'neutral') as Tone, hint: r.listening ? 'Wakes on “Hey TIA”' : 'The microphone button starts it' },
  ];
}

export function TaiControls() {
  useSyncExternalStore(subscribeControls, controlsRevision, controlsRevision);
  useEffect(() => { void readHeyTia(); }, []);
  const [busy, setBusy] = useState<string | null>(null), [problem, setProblem] = useState('');
  const zero = loadCloudPrefs().zeroEgress === true;
  /** One change at a time; a failure is said, never swallowed. Turning "Hey TIA" off also ends the listening that is on. */
  const run = async (key: string, f: () => unknown) => {
    setBusy(key);
    try {
      await f();
      if (!heyTiaOn() && getAmbient().armed && key.startsWith('microphone')) await disarmAmbient('owner');
      setProblem('');
    } catch (e) { setProblem((e as Error).message); }
    setBusy(null);
  };
  const flipSwitch = (m: ControlMaster, s: ControlSwitch) => run(`${m.id}:${s.id}`, async () => {
    const next = !s.on();
    if (next && s.ledger && FOLDER_LEDGERS.has(s.ledger)) {
      // A folder ability is on only with its folder: the one LocAI's consent already names, else its card asks for it.
      const scopes = (await nativeConsent().catch(() => null))?.capabilities?.find(x => x.id === s.ledger)?.scopes ?? [];
      if (!scopes.length) throw new Error(`${s.label}: choose its folder on its row under Permissions & Sources first.`);
      return s.set(true, scopes);
    }
    return s.set(next);
  });
  const readouts = controlReadouts({ zeroEgress: zero, leaving: masterCount('zero-egress').on, spending: masterCount('spending').on, own: masterCount('own'), listening: heyTiaOn() });
  const card = (id: MasterId, dimmed = false, extra?: ReactNode) => <MasterCard key={id} m={masterOf(id)} busy={busy} disabled={dimmed}
    onMaster={on => void run(id, async () => {
      const remembered = rememberedOf(id).length > 0;
      await setMaster(id, on);   // never throws: a switch that failed is left as it was
      // A master of one switch is that switch (Microphone always on is "Hey TIA"): on with nothing remembered turns it on.
      const one = masterOf(id).switches;
      if (on && !remembered && !masterOn(id) && one.length === 1 && !masterOf(id).inverted) await one[0]!.set(true);
      if (masterOn(id) !== on) throw new Error(`${masterOf(id).title} is still ${on ? 'off' : 'on'}: ${on ? 'none of its switches came on. Turn one on by its pill.' : 'a switch could not be turned off.'}`);
    })} onSwitch={s => void flipSwitch(masterOf(id), s)}>{extra}</MasterCard>;
  /* v6.8.8.9 s10 (Z1): the page has a root name of its own. `tai-controls` is the side rail's (51-v681-tai.css gives it
     `flex-wrap: wrap; align-items: center`), which shrank every block of this page to its content in the middle of the page. */
  return <div className="tai-controls-page" data-tai-controls>
    <CloudSettingsBanner />
    {problem && <p className="ui-alert" role="alert" data-tai-controls-problem>{problem}</p>}
    <StatStrip className="tai-controls-readouts" data-tai-controls-readouts>
      {readouts.map(r => <Stat key={r.id} label={r.label} value={r.value} tone={r.tone} hint={r.hint} data-tai-readout={r.id} />)}
    </StatStrip>
    <section className="ui-card-section tai-controls-masters" data-tai-controls-group="masters">
      <div className="ui-card-section-head"><h3>What she may do</h3><span>One switch for each kind. Every pill is the same switch as the one on its own row.</span></div>
      <CardGrid className="tai-controls-grid">{OVERVIEW_MASTERS.map(id => card(id, id === 'cloud-see' && zero, id === 'microphone' ? <><HeyTiaLine /><QuietHoursRow /></> : id === 'camera' ? <p className="ui-card-text tai-controls-line" data-tai-camera-sources>Your screen, Webcam, iPhone camera and Desk view. A look keeps numbers and a description, never the picture.</p>
        : id === 'cloud-see' && zero ? <p className="ui-note" role="status" data-tai-cloud-dimmed-line>{ZERO_EGRESS_DIMS_LINE}</p> : null))}</CardGrid>
    </section>
    <p className="ui-note"><Button variant="quiet" size="sm" onClick={() => requestLabView('health')} data-tai-learns-link>What she learns from paid and realtime answers · Check-up</Button></p>
    <p className="tai-fine" data-tai-always-asks>{ALWAYS_ASKS_LINE}</p>
  </div>;
}

/** One master: its toggle on the title line beside its chip, its sentence, its switches as pills, where they live. */
function MasterCard({ m, busy, disabled, onMaster, onSwitch, children }: { m: ControlMaster; busy: string | null; disabled: boolean; onMaster: (on: boolean) => void; onSwitch: (s: ControlSwitch) => void; children?: ReactNode }) {
  const on = masterOn(m.id), n = masterCount(m.id), chip = masterChip(m, on, n);
  return <Card className="tai-controls-master" data-tai-control-master={m.id} data-on={on ? 'on' : 'off'} title={m.title}
    status={<Badge tone={chip.tone} data-tai-master-chip>{chip.text}</Badge>}
    control={<Toggle label={m.title} checked={on} disabled={disabled || busy !== null} onChange={onMaster} showState={false} />}
    description={m.says} foot={`Changes: ${m.changes}`}>
    <Pills label={`${m.title}: what it switches`} switches={m.switches} disabled={disabled} busy={busy} onSwitch={onSwitch} inverted={m.inverted} />
    {children}
  </Card>;
}
/** The switches as pills: the black pill is on. For Zero-egress a lit pill is a way out that is open. */
function Pills({ label, switches, disabled, busy, onSwitch, inverted = false }: { label: string; switches: readonly ControlSwitch[]; disabled: boolean; busy: string | null; onSwitch: (s: ControlSwitch) => void; inverted?: boolean }) {
  return <div className="ui-chipfilter tai-controls-pills" role="group" aria-label={label}>
    {switches.map(s => { const on = s.on(); return <button key={s.id} type="button" className={`ui-chip${on ? ' is-selected' : ''}`} aria-pressed={on} disabled={disabled || busy !== null}
      data-tai-control-switch={s.id} title={inverted ? (on ? 'May leave this Mac' : 'Kept on this Mac') : undefined} onClick={() => onSwitch(s)}>{s.label}</button>; })}
  </div>;
}
