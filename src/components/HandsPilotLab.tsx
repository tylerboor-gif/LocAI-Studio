import { TripPreparation } from './TripPreparation';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Surface, SurfaceHead, Button, ButtonRow, Readout, ReadoutGrid, SettingRow, Toggle, Select, Disclosure } from './ui';
import { createDOMParkingSurface, PARKING_DOCUMENT, type ParkingSurface } from '../utils/tai/hands/surface';
import { createParkingRehearsal, DUMMY_PARKING, type PilotScenario } from '../utils/tai/hands/pilot';
import { handsActivityId, recoverHandsActivity } from '../utils/tai/hands/activity';
import { actionRecords, actionRecordsRevision, subscribeActionRecords } from '../utils/tai/capabilities/actionRecords';
import { pendingRecords, pendingActivityRevision, subscribePendingActivity } from '../utils/tai/capabilities/pendingActivity';

const STEPS = ['Find parking', 'Choose a lot', 'Check options', 'Review booking', 'Check outcome'];
const SCENARIOS = [
  { value: 'standard', label: 'A normal booking' },
  { value: 'owner-handoff', label: 'Sign-in and CAPTCHA handoffs' },
  { value: 'lost-confirmation', label: 'A lost confirmation' },
] as const;
const money = (minor: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(minor / 100);

/** Guided local simulation. The host validates each transition and exact approval. */
export function HandsPilotLab({ onShowHistory, active = true }: { onShowHistory?: (id: string) => void; active?: boolean }) {
  const [world] = useState(() => createParkingRehearsal(true)), task = useSyncExternalStore(world.pilot.subscribe, world.pilot.snapshot);
  useSyncExternalStore(subscribeActionRecords, actionRecordsRevision, actionRecordsRevision);
  useSyncExternalStore(subscribePendingActivity, pendingActivityRevision, pendingActivityRevision);
  const [scenario, setScenario] = useState<PilotScenario>('standard'), [covered, setCovered] = useState(true);
  const [setup, setSetup] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [surface, setSurface] = useState<ParkingSurface | null>(null);
  const frame = useRef<HTMLIFrameElement | null>(null);
  const inFlight = useRef(false);
  const act = async (fn: () => Promise<unknown>) => { if (inFlight.current) return; inFlight.current = true; setBusy(true); setError(''); try { await fn(); } catch (e) { setError((e as Error).message); } finally { inFlight.current = false; setBusy(false); } };
  useEffect(() => {
    let mounted = true;
    void world.pilot.open().then(async () => {
      const t = world.pilot.snapshot()!;
      if (mounted) { setSetup(!t.started); setScenario(t.scenario ?? 'standard'); setCovered(t.constraints.includes('covered')); }
      if (await recoverHandsActivity(t) && mounted) await world.pilot.noteActivityBackfilled();
    }).catch(e => { if (mounted) setError(String(e)); });
    return () => { mounted = false; world.pilot.dispose(); };
  }, [world]);
  useEffect(() => { if (surface && task) world.pilot.bindSurface(surface); }, [surface, !!task, world]);
  useEffect(() => {
    const invalidate = () => world.pilot.invalidateTarget();
    const hide = () => { if (document.hidden) invalidate(); };
    window.addEventListener('resize', invalidate); document.addEventListener('visibilitychange', hide);
    return () => { window.removeEventListener('resize', invalidate); document.removeEventListener('visibilitychange', hide); };
  }, [world]);
  useEffect(() => {
    if (!task?.observation) return;
    const timer = setTimeout(() => world.pilot.invalidateTarget('Observation expired. Resume to refresh the visible target.'), Math.max(0, 30000 - (Date.now() - task.observation.at)));
    return () => clearTimeout(timer);
  }, [task?.observation, world]);
  useEffect(() => { if (!active && world.pilot.snapshot()?.started) world.pilot.invalidateTarget('Workspace hidden. Resume explicitly to observe again.'); }, [active, world]);
  const page = task?.page ?? 'search', terms = task?.proposal?.terms ?? task?.terms ?? DUMMY_PARKING;
  const step = page === 'search' ? 0 : page === 'results' ? 1 : page === 'options' || page === 'login' || page === 'captcha' ? 2 : page === 'payment' && task?.phase !== 'uncertain' ? 3 : 4;
  const paused = task?.phase === 'paused', uncertain = task?.phase === 'uncertain', confirmed = task?.phase === 'confirmed';
  const attempts = actionRecords().filter(r => r.capabilityId === 'hands.fixture.commit' && r.actionId.startsWith(`hands-fixture:${task?.id}:`)).length;
  const waitingReceipts = pendingRecords().filter(r => r.entry.method === 'simulation' && r.state === 'unrecorded').length;
  const beginSetup = () => { if (task && !confirmed) world.pilot.pause('Paused while you prepare a new simulation.'); setSetup(true); setError(''); };
  const bookingDetails = <Surface level={2} data-hands-proposal data-tai-avoid>
        <SurfaceHead level={4} title="Exact dummy booking details" />
        <dl className="tai-activity-detail">
          <dt>Site / lot</dt><dd>{terms.site} · {terms.airport} · {terms.lot}</dd>
          <dt>Arrive / leave</dt><dd>{terms.arrival} / {terms.departure} · {terms.timezone}</dd>
          <dt>Vehicle / options</dt><dd>{terms.vehicle} · {terms.options.join(', ') || 'none'}</dd>
          <dt>Total including fees</dt><dd>{money(terms.amountMinor)} · {money(terms.feesMinor)} fees included</dd>
          <dt>Terms</dt><dd>{terms.materialTerms}</dd>
        </dl>
      </Surface>;
  return <Surface data-hands-pilot aria-labelledby="hands-pilot-title">
    <SurfaceHead id="hands-pilot-title" title="Parking simulation" help="Practice a parking booking with dummy trip details. Every simulation is recorded in Activity history. No real reservation or charge. Start automatically advances safe steps; exact approval is always yours." />
    {error && <p className="ui-alert" role="alert" data-hands-error>{error}</p>}
    <p className="ui-note" role="status" aria-live="polite" data-hands-state={task?.phase ?? 'loading'}>{task?.detail ?? 'Opening your simulation…'}</p>
    <ButtonRow className="hands-workspace-controls" data-hands-controls>
      <Button variant="danger" disabled={!task?.started || paused || uncertain || confirmed} data-hands-pause onClick={() => world.pilot.pause('Simulation paused. No queued step will resume automatically.')}>Pause / Stop</Button>
      <Button variant="quiet" data-hands-takeover disabled={!task?.started || paused || uncertain || confirmed} onClick={() => world.pilot.pause('Owner takeover. Automatic steps stopped; resume explicitly.')}>Take over</Button>
    </ButtonRow>
    <Surface level={2} data-hands-browser data-tai-avoid>
      <SurfaceHead level={4} title="SIMULATION · local parking webpage" help="TIA reads and clicks this local page. Gold outlines mark the current observed target." />
      <iframe ref={frame} title="SIMULATION local parking webpage" sandbox="allow-same-origin" srcDoc={PARKING_DOCUMENT} style={{ width: '100%', height: 420, border: 0 }} onLoad={() => {
        const doc = frame.current?.contentDocument; if (!doc?.querySelector('main')) return;
        const next = createDOMParkingSurface(doc, () => world.pilot.invalidateTarget('Local page scrolled. Resume to refresh targets.')); setSurface(next);
        doc.addEventListener('pointerdown', () => world.pilot.invalidateTarget('Owner takeover in the local page. Resume explicitly.'), true);
        doc.addEventListener('keydown', () => world.pilot.invalidateTarget('Owner takeover by keyboard. Resume explicitly.'), true);
      }} />
    </Surface>
    {setup ? <>
      <SettingRow label="Practice scenario" help="Choose a normal flow or practice handing control back and recovering a missing confirmation." control={<Select label="Parking simulation scenario" value={scenario} options={SCENARIOS} onChange={setScenario} disabled={busy} />} />
      <SettingRow label="Covered parking" help="Use a dummy covered lot for this trip." control={<Toggle label="Covered parking requirement" checked={covered} onChange={setCovered} disabled={busy} />} />
      <p className="ui-note">Dummy trip: RDU · January 12–15, 2027 · America/New_York · vehicle DEMO-123.</p>
      <ButtonRow>
        <Button variant="primary" disabled={busy || !task || !surface || uncertain} data-hands-start onClick={() => void act(async () => { await world.pilot.startSimulation(scenario, covered); setSetup(false); await world.pilot.demonstrate(); })}>{busy ? 'Starting…' : 'Start Simulation'}</Button>
        {task?.started && <Button variant="quiet" disabled={busy} onClick={() => setSetup(false)}>Return to current simulation</Button>}
      </ButtonRow>
    </> : <>
      <p className="ui-note" role="status" data-hands-presence={task?.activity ?? 'preparing'}>TIA · {task?.activity ?? 'preparing'} · deterministic local simulation</p>
      <p className="ui-note" data-hands-source>Source: {task?.observation?.surface?.source ?? 'Local simulation surface · awaiting observation'}{task?.observation ? ` · captured ${new Date(task.observation.at).toLocaleTimeString()} · observation ${task.observation.id}` : ''}</p>
      <p className="ui-note" data-hands-next>Next: {task?.observation?.surface?.label ?? (confirmed ? 'Review confirmed dummy outcome' : 'Observe the local page')} · {task?.detail}</p>
      <ol className="ui-note" aria-label="Simulation progress" data-hands-progress>{STEPS.map((label, i) => <li key={label} aria-current={step === i ? 'step' : undefined} data-hands-step={i} data-step-state={i < step ? 'complete' : i === step ? 'current' : 'next'}>{label}{i < step ? ' · complete' : i === step ? ' · current' : ''}</li>)}</ol>
      <ReadoutGrid>
        <Readout label="Current step" value={paused ? 'Paused' : uncertain ? 'Check outcome' : confirmed ? 'Confirmed' : STEPS[step]} />
        <Readout label="Simulation attempts" value={attempts} hint="Includes earlier visits; no real transactions" data-hands-attempts />
        <Readout label="Confirmation" value={task?.confirmation ?? 'Pending'} hint={`Simulated email: ${task?.mail ?? 'pending'}`} data-hands-confirmation />
      </ReadoutGrid>
      {page === 'payment' && !uncertain && !confirmed && bookingDetails}
      <Surface level={2} data-hands-stage={page}>
        <SurfaceHead level={4} title={paused ? 'Paused safely' : uncertain ? 'The booking may have succeeded' : confirmed ? 'Simulation confirmed' : page === 'login' ? 'Your turn · simulated sign-in' : page === 'captcha' ? 'Your turn · simulated CAPTCHA' : STEPS[step]} />
        {paused ? <p className="ui-note">Resume refreshes the current page. You will review and approve again before any simulated submission.</p>
          : uncertain ? <p className="ui-note">Check the saved dummy booking before doing anything else. This reads its outcome and never submits another booking.</p>
          : confirmed ? <p className="ui-note">The dummy booking details match the confirmation. A missing email never causes another submission.</p>
          : page === 'login' || page === 'captcha' ? <p className="ui-note" data-hands-handoff>TIA has stopped for you. This simulation uses no password, card or real CAPTCHA; press the handoff button to continue.</p>
          : page === 'search' ? <p className="ui-note">Your dummy trip is ready. Find parking to see the available lot.</p>
          : page === 'results' ? <p className="ui-note">{terms.lot} · {money(terms.amountMinor)} total, including {money(terms.feesMinor)} fees. Choose this lot to continue.</p>
          : page === 'options' ? <p className="ui-note">{terms.options.includes('covered') ? 'Covered parking selected.' : 'Uncovered parking selected.'} Review the full booking before approving.</p>
          : <p className="ui-note">Review every detail above. Approve and simulate booking authorizes these exact dummy terms and makes one simulated submission.</p>}
        <ButtonRow>
          {paused ? <Button variant="primary" disabled={busy} data-hands-resume onClick={() => void act(async () => { await world.pilot.resumeSimulation(); await world.pilot.demonstrate(); })}>Resume simulation</Button>
            : uncertain ? <Button variant="primary" disabled={busy} data-hands-reconcile onClick={() => void act(() => world.pilot.reconcile())}>Check booking outcome</Button>
            : confirmed ? <Button variant="primary" disabled={busy || task?.mail === 'matched'} data-hands-mail onClick={() => void act(() => world.pilot.verifyMail('correct', task?.confirmation ?? null))}>{task?.mail === 'matched' ? 'Email matched' : 'Check confirmation email'}</Button>
            : page === 'payment' ? <Button variant="primary" disabled={busy || !task?.proposal} data-hands-approve onClick={() => void act(() => world.pilot.approveSimulation(structuredClone(task!.proposal!.terms)))}>{busy ? 'Checking and submitting…' : 'Approve and simulate booking'}</Button>
            : <Button variant="primary" disabled={busy} data-hands-continue onClick={() => void act(() => world.pilot.demonstrate(page === 'login' || page === 'captcha'))}>{page === 'search' ? 'Find parking' : page === 'results' ? 'Choose this lot' : page === 'login' ? 'Simulate sign-in complete' : page === 'captcha' ? 'Simulate CAPTCHA complete' : 'Review booking'}</Button>}
        </ButtonRow>
      </Surface>
      {(confirmed || uncertain) && bookingDetails}
      <p className="ui-note" role="status" data-hands-receipt-status>{waitingReceipts ? 'Your simulation receipt is saved on this Mac and waiting for Activity history. Nothing will be run again.' : 'Simulation receipts appear in Activity history, including paused and uncertain outcomes.'}</p>
      <ButtonRow>
        {onShowHistory && <Button data-hands-history disabled={busy} onClick={() => onShowHistory(task?.receiptId ?? handsActivityId(task?.actionId ?? `${task?.id}:${task?.revision}:started`))}>View receipt in history</Button>}
        <Button variant="quiet" disabled={busy || uncertain} onClick={beginSetup}>Start another simulation</Button>
      </ButtonRow>
      <Disclosure title="Practice changes">
        <SettingRow label="Covered parking requirement" help="Changing this revises the task and clears the old proposal and approval." control={<Toggle label="Change covered parking requirement" checked={task?.constraints.includes('covered') ?? true} disabled={busy || uncertain || confirmed} onChange={v => void act(() => world.pilot.changeCovered(v))} />} />
        <ButtonRow>
          <Button disabled={busy || uncertain || confirmed || page !== 'payment'} data-hands-price-change onClick={() => void act(() => world.pilot.changePrice())}>Simulate price change</Button>
          <Button disabled={busy || !confirmed} onClick={() => void act(() => world.pilot.verifyMail('unavailable', null))}>Simulate unavailable email</Button>
        </ButtonRow>
      </Disclosure>
    </>}
    <TripPreparation saved={task?.tripPreparation} active={active} onSave={draft => world.pilot.saveTripPreparation(draft)} />
    <Disclosure title="Simulation limits"><p className="ui-note">This exercises local task, approval and recovery safeguards with dummy data. This webpage uses DOM controls. The separate native rehearsal is in Native capabilities; real parking bookings remain unavailable.</p></Disclosure>
  </Surface>;
}
