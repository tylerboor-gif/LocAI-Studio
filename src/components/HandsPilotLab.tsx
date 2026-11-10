import { useEffect, useState, useSyncExternalStore } from 'react';
import { Surface, SurfaceHead, Button, ButtonRow, Readout, ReadoutGrid, SettingRow, Toggle, Select, Disclosure } from './ui';
import { createParkingRehearsal, DUMMY_PARKING, type PilotPage } from '../utils/tai/hands/pilot';

/** Rehearsal only: there is deliberately no connection to a real parking site or native action transport. */
export function HandsPilotLab() {
  const [world] = useState(createParkingRehearsal), task = useSyncExternalStore(world.pilot.subscribe, world.pilot.snapshot);
  const [page, setPage] = useState<PilotPage>('search'), [covered, setCovered] = useState(true), [changedPrice, setChangedPrice] = useState(false);
  const [timeout, setTimeoutCase] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const terms = { ...DUMMY_PARKING, options: covered ? ['covered'] : [], lot: covered ? 'Dummy covered lot' : 'Dummy uncovered lot', amountMinor: changedPrice ? 7900 : 7200 };
  const act = async (fn: () => Promise<unknown>) => { setBusy(true); setError(''); try { await fn(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };
  useEffect(() => { let mounted = true; void world.pilot.open().catch(e => { if (mounted) setError(String(e)); }); return () => { mounted = false; world.pilot.dispose(); }; }, [world]);
  const money = (minor: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(minor / 100);
  return <Surface data-hands-pilot aria-labelledby="hands-pilot-title">
    <SurfaceHead id="hands-pilot-title" title="Hands parking rehearsal" help="A local fake site with dummy trip details. No account, real booking or charge." />
    <p className="ui-note" role="status" data-hands-state={task?.phase ?? 'loading'}>{task?.detail ?? 'Opening local rehearsal…'}</p>
    {error && <p className="ui-alert" role="alert" data-hands-error>{error}</p>}
    <ReadoutGrid>
      <Readout label="Task" value={task?.phase ?? 'Loading'} hint={task?.goal} />
      <Readout label="Requirement revision" value={task?.revision ?? '—'} />
      <Readout label="Simulated submissions this visit" value={world.attempts()} hint="No real transactions" data-hands-attempts />
      <Readout label="Confirmation" value={task?.confirmation ?? '—'} hint={`Email: ${task?.mail ?? 'pending'}`} />
    </ReadoutGrid>
    <SettingRow label="Fake page" help="Login and CAPTCHA require owner handoff. Inspect after changing a page." control={<Select label="Fake parking page" value={page} options={(['search', 'results', 'options', 'login', 'captcha', 'payment', 'confirmation'] as PilotPage[]).map(value => ({ value, label: value }))} onChange={value => { world.pilot.pause('Page changed. Inspect again before continuing.'); setPage(value); }} disabled={busy} />} />
    <SettingRow label="Covered parking requirement" help="A changed requirement invalidates old observations and approval." control={<Toggle label="Covered parking requirement" checked={covered} disabled={busy} onChange={value => { setCovered(value); void act(() => world.pilot.revise(value ? 'Find covered RDU parking' : 'Find RDU parking', value)); }} />} />
    <SettingRow label="Simulate a price change" help="A changed total always needs fresh inspection, proposal and approval." control={<Toggle label="Simulate price change" checked={changedPrice} disabled={busy} onChange={value => { world.pilot.pause('The fake price changed. Old approval is invalid.'); setChangedPrice(value); }} />} />
    <SettingRow label="Simulate a lost confirmation" help="The fake site accepts once, then times out. A second submission stays blocked." control={<Toggle label="Simulate lost confirmation" checked={timeout} disabled={busy} onChange={value => { setTimeoutCase(value); world.setFailure(value ? 'timeout-after-submit' : 'none'); }} />} />
    <ButtonRow>
      <Button onClick={() => void act(() => world.pilot.inspect(page, terms))} disabled={busy || !task} data-hands-inspect>Inspect fake page</Button>
      <Button onClick={() => void act(() => world.pilot.resume())} disabled={busy || task?.phase !== 'paused'} data-hands-resume>Resume task</Button>
      <Button onClick={() => void act(() => world.pilot.propose())} disabled={busy || !task?.observation} data-hands-propose>Prepare proposal</Button>
      <Button variant="danger" onClick={() => world.pilot.pause()} disabled={!task} data-hands-pause>Pause / Stop</Button>
      <Button variant="quiet" onClick={() => world.pilot.pause('Owner takeover. Inspect and explicitly resume.')} disabled={!task}>Owner takeover</Button>
      <Button variant="quiet" onClick={() => void act(() => world.pilot.revise('Rehearse a new dummy RDU trip', covered))} disabled={busy || !task || task.phase === 'uncertain' || task.phase === 'executing'}>New dummy trip</Button>
      <Button onClick={() => void act(() => world.pilot.reconcile())} disabled={busy || task?.phase !== 'uncertain'} data-hands-reconcile>Check fake site outcome</Button>
    </ButtonRow>
    {task?.proposal && <Surface level={2} data-hands-proposal>
      <SurfaceHead title="Exact simulation terms" help="Approval applies only to these terms and this requirement revision." />
      <dl className="ui-facts">
        <dt>Site</dt><dd>{task.proposal.terms.site}</dd><dt>Airport / lot</dt><dd>{task.proposal.terms.airport} · {task.proposal.terms.lot}</dd>
        <dt>Arrive / leave</dt><dd>{task.proposal.terms.arrival} / {task.proposal.terms.departure} · {task.proposal.terms.timezone}</dd>
        <dt>Vehicle / options</dt><dd>{task.proposal.terms.vehicle} · {task.proposal.terms.options.join(', ') || 'none'}</dd>
        <dt>Total including fees</dt><dd>{money(task.proposal.terms.amountMinor)} · fees {money(task.proposal.terms.feesMinor)} included</dd>
        <dt>Terms</dt><dd>{task.proposal.terms.materialTerms}</dd>
      </dl>
      <ButtonRow><Button onClick={() => void act(() => world.pilot.approve(task.proposal!.terms))} disabled={busy || task.phase === 'uncertain' || task.phase === 'confirmed'} data-hands-approve>Approve exact simulation</Button>
        <Button variant="primary" onClick={() => void act(() => world.pilot.submit())} disabled={busy || task.phase !== 'ready'} data-hands-submit>Submit simulation</Button></ButtonRow>
    </Surface>}
    <ButtonRow>
      <Button variant="quiet" disabled={busy || !task?.confirmation} onClick={() => void act(() => world.pilot.verifyMail('correct', task?.confirmation ?? null))}>Match fake email</Button>
      <Button variant="quiet" disabled={busy || !task?.confirmation} onClick={() => void act(() => world.pilot.verifyMail('unavailable', null))}>Email unavailable</Button>
    </ButtonRow>
    <Disclosure title="What this rehearsal proves">
      <p className="ui-note">Tests task recovery, exact approval, fresh observation tags, Stop, takeover and duplicate suppression against a fake site. It does not prove native Accessibility, AFM image understanding, Mail access or real-site compatibility. The selected live target remains parkrdu.com; live execution is disabled.</p>
    </Disclosure>
  </Surface>;
}
