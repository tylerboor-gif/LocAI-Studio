// ── TaiControls.tsx (v6.8.8.9 session 9, Gate S) — Abilities › Controls ──
// The board Ty approved ("Abilities › Controls", 12-18): four readouts on top; "TIA on this Mac", eight master cards, each its
// toggle on the title line, one plain sentence, its switches as pills and a "Changes:" line naming where they live; "The brain
// in the seat" (the Deep brain choice, the same setting the side rail holds, with the paid brains among the others, and that
// brain's settings); "Cloud and paid brains", dimmed with one line while Zero-egress is on. Every master and every pill is
// the contract's (capabilities/controls.ts): a pill is the same switch as the one on its ability's card, never a copy, and a
// master off remembers what was on and brings it back. Built from the shared blocks (Card, Toggle, Stat, the chip pill).
// v6.8.8.9 s10 (Z1): the page fills its page, as the board: the readouts in one row, the masters in a grid across the page.
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Badge, Card, CardGrid, Stat, StatStrip, Toggle, type Tone } from './ui';
import { masterCount, masterOf, masterOn, rememberedOf, setMaster, subscribeControls, controlsRevision, type ControlMaster, type ControlSwitch, type MasterId } from '../utils/tai/capabilities/controls';
import { nativeConsent } from '../utils/tai/nativeClient';
import { heyTiaOn, readHeyTia } from '../utils/tai/ambient/heyTia';
import { disarmAmbient, getAmbient } from '../utils/tai/ambient/ambient';
import { HeyTiaLine, QuietHoursRow } from './TaiVoiceEngines';
import { loadCloudPrefs } from '../utils/tai/cloudPrefs';
import { CLOUD_OPTIONS, localOptions, loadDeepBrainChoice, saveDeepBrain, subscribeDeepBrain, deepBrainRevision, type DeepBrainChoice } from '../utils/tai/brains/deepSeat';
import { cloudProReadiness, CLOUD_PRO_RECIPE } from '../utils/tai/brains/cloudPro';
import { readLocalSeatStatus } from '../utils/tai/brains/localSeat';
import { LOCAL_MODEL_PROFILES, nameOf } from '../utils/tai/localModels';
import { paidCardStandingNote, subscribePaidBrainAllowed, paidBrainAllowedRevision } from '../utils/tai/brains/paidBrainPrefs';   // v6.8.8.10 s5 (0.1)
import { paidChoice, draftFor, paidModelOf, paidToolOffers, selectPaidCard, setPaidChoice, subscribePaidChoice, paidChoiceRevision, providerName, type PaidProvider } from '../utils/tai/brains/paidChoice';
import { localControls, modelConfigValues, subscribeModelConfig, modelConfigVersion, type NumberControl } from '../utils/tai/modelConfig';

/** The masters of "TIA on this Mac", in the board's order (the contract's order; "What they may see" is the cloud group's). */
export const LOCAL_MASTERS: readonly MasterId[] = Object.freeze(['zero-egress', 'spending', 'files', 'outside', 'own', 'hands', 'microphone', 'camera']);
/** Masters whose switches carry news when on (amber): money and reaching outside. */
const WARN: ReadonlySet<MasterId> = new Set(['spending', 'outside', 'cloud-see']);
/** The ledger rows that are on only with a folder chosen (the ability's own card asks for it). */
const FOLDER_LEDGERS: ReadonlySet<string> = new Set(['save-folder', 'documents-write', 'spotlight']);
export const ALWAYS_ASKS_LINE = 'Always asks, whatever is set here: sending, deleting and paying. She never types into a password field and never touches an app on your never-touch list.';
export const ZERO_EGRESS_DIMS_LINE = 'Zero-egress is on, so no cloud or paid brain is asked. These controls are kept as you left them and apply again when you turn it off.';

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
      if (!scopes.length) throw new Error(`${s.label}: choose its folder on its card under This Mac first.`);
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
    {problem && <p className="ui-alert" role="alert" data-tai-controls-problem>{problem}</p>}
    <StatStrip className="tai-controls-readouts" data-tai-controls-readouts>
      {readouts.map(r => <Stat key={r.id} label={r.label} value={r.value} tone={r.tone} hint={r.hint} data-tai-readout={r.id} />)}
    </StatStrip>
    <section className="ui-card-section tai-controls-masters" data-tai-controls-group="local">
      <div className="ui-card-section-head"><h3>TIA on this Mac</h3><span>Her free brains: Apple on this Mac and the models on this Mac. These decide what she may do here.</span></div>
      <CardGrid className="tai-controls-grid">{LOCAL_MASTERS.map(id => card(id, false, id === 'microphone' ? <><HeyTiaLine /><QuietHoursRow /></> : id === 'camera' ? <p className="ui-card-text tai-controls-line" data-tai-camera-sources>Your screen, Webcam, iPhone camera and Desk view. A look keeps numbers and a description, never the picture.</p> : null))}</CardGrid>
    </section>
    <BrainInTheSeat />
    <section className={`ui-card-section tai-controls-cloud${zero ? ' is-dimmed' : ''}`} data-tai-controls-group="cloud" data-dimmed={zero ? 'true' : 'false'} aria-disabled={zero || undefined}>
      <div className="ui-card-section-head"><h3>Cloud and paid brains</h3><span>Apple’s private cloud, Cloud Pro, the paid brains and the realtime voices: what leaves the Mac for them, and what they may do.</span></div>
      {zero && <p className="ui-note" role="status" data-tai-cloud-dimmed-line>{ZERO_EGRESS_DIMS_LINE}</p>}
      <CardGrid className="tai-controls-grid tai-controls-dim">
        {card('cloud-see', zero)}
        <CloudMayDo disabled={zero} />
        <Card title="What they may spend" description="What may cost money with a cloud brain. Each paid turn shows its cost; there is no hidden spend." data-tai-cloud-card="spend"
          foot="Changes: the same switches as Spending money.">
          <Pills label="What they may spend" switches={masterOf('spending').switches} disabled={zero} busy={busy} onSwitch={s => void flipSwitch(masterOf('spending'), s)} />
        </Card>
        <Card title="What she learns from them" description="A paid answer, a realtime conversation and a reply you mark Favorite become references her free brains practise against at night. Nothing is taught to the paid brain." data-tai-cloud-card="learns"
          foot="Changes: Check-up › Health › Sleep." />
      </CardGrid>
    </section>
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

/** "What they may do": the paid brain's own tools from its record, the same switches as its settings in the side rail. */
function CloudMayDo({ disabled }: { disabled: boolean }) {
  useSyncExternalStore(subscribePaidChoice, paidChoiceRevision, paidChoiceRevision);
  const [why, setWhy] = useState('');
  const c = paidChoice(), m = c ? paidModelOf(c.model) : undefined, offers = m ? paidToolOffers(m) : [], on = new Set(c?.tools ?? []);
  const flip = (id: string) => { if (!c) return; try { setPaidChoice({ ...c, tools: on.has(id) ? [...on].filter(x => x !== id) : [...on, id] }); setWhy(''); } catch (e) { setWhy((e as Error).message); } };
  return <Card title="What they may do" data-tai-cloud-card="do" description="A cloud brain uses the same tools and hands as her free brains, under the same cards and limits."
    foot={m ? `Changes: ${m.label}’s own tools, in its settings.` : 'Choose a paid brain under The brain in the seat to see its own tools.'}>
    {offers.length > 0 && <div className="ui-chipfilter tai-controls-pills" role="group" aria-label={`${m!.label}’s own tools`}>
      {offers.map(t => <button key={t.id} type="button" className={`ui-chip${on.has(t.id) ? ' is-selected' : ''}`} aria-pressed={on.has(t.id)} disabled={disabled} data-tai-paid-tool-pill={t.id} onClick={() => flip(t.id)}>{t.label}</button>)}
    </div>}
    {why && <p className="ui-alert" role="alert">{why}</p>}
  </Card>;
}

/* ── S5: The brain in the seat ── */
type SeatPick = DeepBrainChoice | `paid:${PaidProvider}`;
const PAID_PILLS: ReadonlyArray<{ id: SeatPick; provider: PaidProvider }> = [{ id: 'paid:gemini', provider: 'gemini' }, { id: 'paid:anthropic', provider: 'anthropic' }];
/** The pill selected now: the paid brain while one is chosen, else his Deep brain choice. Pure over what it is given. */
export function seatPickOf(paid: { model: string } | null, choice: DeepBrainChoice): SeatPick {
  const p = paid ? paidModelOf(paid.model)?.provider : undefined;
  return p ? `paid:${p}` : choice;
}
/** The line under the choice. Pure. */
export function seatLine(pick: SeatPick): string {
  if (pick.startsWith('paid:')) return 'Paid: every turn shows its cost, within what you allow under “What they may spend”.';
  if (pick === 'pcc' || pick === 'cloud-pro') return 'Apple’s private cloud: free within your daily allowance.';
  return 'On this Mac: free, private, nothing leaves.';
}
export function BrainInTheSeat() {
  useSyncExternalStore(subscribeDeepBrain, deepBrainRevision, deepBrainRevision);
  useSyncExternalStore(subscribePaidChoice, paidChoiceRevision, paidChoiceRevision);
  useSyncExternalStore(subscribePaidBrainAllowed, paidBrainAllowedRevision, paidBrainAllowedRevision);
  useSyncExternalStore(subscribeModelConfig, modelConfigVersion, modelConfigVersion);
  const [installed, setInstalled] = useState<readonly string[] | null>(null), [note, setNote] = useState('');
  useEffect(() => { let live = true; void readLocalSeatStatus().then(st => { if (!live) return; const list = st?.configured?.profiles; setInstalled(list ? list.filter(p => p.pythonExists && p.modelExists).map(p => p.key) : null); }); return () => { live = false; }; }, []);
  const choice = loadDeepBrainChoice(), pick = seatPickOf(paidChoice(), choice);
  const locals = localOptions().filter(o => (installed ? installed.includes(o.value) : o.value === choice));
  const pills: ReadonlyArray<{ id: SeatPick; label: string }> = [...CLOUD_OPTIONS.map(o => ({ id: o.value as SeatPick, label: o.label })), ...locals.map(o => ({ id: o.value as SeatPick, label: o.label })),
    ...PAID_PILLS.map(p => ({ id: p.id, label: `Paid: ${providerName(p.provider)}` }))];
  /* The same choice the side rail's Deep brain selector makes (deepSeat.ts saveDeepBrain; Cloud Pro checked afresh first), and
     the paid brain the same as its card (paidChoice.ts). Choosing a free brain leaves the paid one. */
  const choose = async (id: SeatPick) => {
    const paid = PAID_PILLS.find(p => p.id === id);
    if (paid) { setPaidChoice(draftFor(paid.provider)); setNote(paidCardStandingNote() ?? ''); return; }   // s5 Z0.2: chosen at once; answering waits on the switch
    if (id === 'cloud-pro') { const r = await cloudProReadiness({ fresh: true }).catch(() => null); if (r && !r.ready && r.why === 'not-set-up') { setNote(`Cloud Pro isn't set up on this Mac, so nothing changed. ${CLOUD_PRO_RECIPE}`); return; } }
    selectPaidCard(false); saveDeepBrain(id as DeepBrainChoice); setNote('');
  };
  const local = LOCAL_MODEL_PROFILES.find(p => p.key === pick);
  return <section className="ui-card-section tai-controls-seat" data-tai-controls-group="seat">
    <div className="ui-card-section-head"><h3>The brain in the seat</h3><span>The same choice the side rail shows.</span></div>
    <CardGrid className="tai-controls-grid">
      <Card title="Deep brain" description="Who answers what Apple on this Mac hands on. The paid brains are chosen here with the others." data-tai-seat-choice={pick} foot={seatLine(pick)}>
        <div className="ui-chipfilter tai-controls-pills" role="radiogroup" aria-label="Deep brain">
          {pills.map(p => <button key={p.id} type="button" role="radio" aria-checked={p.id === pick} className={`ui-chip${p.id === pick ? ' is-selected' : ''}`} data-tai-seat-pill={p.id} onClick={() => void choose(p.id)}>{p.label}</button>)}
        </div>
        {note && <p className="ui-note" role="status" data-tai-seat-note>{note}</p>}
      </Card>
      {local ? <LocalParams profile={local} /> : <Card title="Settings" data-tai-seat-params="none" description={pick.startsWith('paid:') ? 'The paid model’s own settings are on its card in Accounts.' : 'Set by Apple. Nothing here can move.'} />}
      <Card title="Always the same" description="Apple on this Mac reads every turn first and runs your everyday commands. It is free, private and set by Apple, so there is nothing to slide." foot="No slider is shown where nothing can move." data-tai-seat-apple />
    </CardGrid>
  </section>;
}
/** A local model's settings as it uses them now (the side rail's sliders change them): each value and where it sits. */
function LocalParams({ profile }: { profile: (typeof LOCAL_MODEL_PROFILES)[number] }) {
  const values = modelConfigValues().qwen as unknown as Record<string, number | null>, controls = localControls(profile).filter((c): c is NumberControl => c.kind === 'number' && c.key !== 'maxTokens');
  return <Card title={`${nameOf(profile)}’s settings`} data-tai-seat-params={profile.key} data-provider={profile.tint === 'gemma' ? 'gemma' : 'qwen'} foot="Changed in the side rail, under its parameters.">
    <ul className="ui-list tai-controls-params" aria-label={`${nameOf(profile)}’s settings`}>
      {controls.map(c => { const v = values[c.key] ?? null, pct = v == null ? 0 : Math.round(((v - c.min) / (c.max - c.min)) * 100);
        return <li key={c.key} className="ui-list-row" data-tai-seat-param={c.key}>
          <span className="ui-list-title">{c.label} <strong>{v == null ? (c.nullLabel ?? 'Default') : v}</strong></span>
          <span className="tai-controls-bar" aria-hidden="true"><span style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} /></span>
          {c.hint && <span className="ui-list-meta">{c.hint}</span>}
        </li>; })}
    </ul>
  </Card>;
}
