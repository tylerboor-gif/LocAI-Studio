// ── DistillPlanModal.tsx (v6.9 S2, Gate C2) — "Distill to Build Plan", the same on TIA, Interact and the Roundtable ──
//
// One button and one window for all three. He sees who will write it and about what it costs before he presses; watches it being written; and has the plan to download or to open in the Hub
// under "Build from a plan". The work itself is utils/distillBuildPlan.ts: closing this window neither stops it nor loses it, and nothing is saved, sent or started without his press.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type SyntheticEvent } from 'react';
import { HubSheet } from './HubMissionControlUI';
import { MessageContent } from './MessageContent';
import { Button, Select } from './ui';
import { clearDistill, distillHost, distillKey, distillModels, distillState, normalizeTranscript, openPlanInHub, planFileName, quoteDistill, startDistill, startModel, stopDistill, subscribeDistill, subscribeDistillHost, withoutPrivate, type DistillModel, type DistillSource, type DistillState } from '../utils/distillBuildPlan';
import { zeroEgressBlocks } from '../utils/tai/cloudPrefs';
import { fmtUsd } from '../utils/hubCost';

const NAME = 'Distill to Build Plan';
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const costWords = (usd: number | null | undefined, known = 0): string => (usd === null ? (known > 0 ? `it cost at least ${fmtUsd(known)}` : 'what it cost is not known') : usd ? `it cost ${fmtUsd(usd)}` : 'it cost nothing');

/** The button. `source` is read when he opens the window, so a long conversation costs nothing until then. */
export function DistillButton({ kind, id, source, now, disabled }: { kind: DistillSource['kind']; id: string; source: () => DistillSource; /** the model this conversation is with */ now?: string; disabled?: boolean }) {
  const [open, setOpen] = useState(false), stay = (e: SyntheticEvent) => e.stopPropagation();   // a press in the window is not a press on the row the button stands in
  useEffect(() => { setOpen(false); }, [kind, id]);   // another conversation is on the page now
  const writing = useSyncExternalStore(subscribeDistill, () => distillState(distillKey({ kind, id }))?.phase === 'running', () => false);
  return <span className="distill" onClick={stay} onKeyDown={e => { if (e.key !== 'Escape') stay(e); }} data-distill={id}>
    <Button variant="secondary" size="sm" disabled={disabled} title={disabled ? 'Nothing has been said here yet' : 'Turns this conversation into a build plan the Hub can take'} onClick={() => setOpen(true)} data-distill-open>{writing ? 'Writing the plan…' : NAME}</Button>
    {open && <DistillPlanModal source={source()} now={now} onClose={() => setOpen(false)} />}
  </span>;
}

export function DistillPlanModal({ source, now, onClose }: { source: DistillSource; now?: string; onClose: () => void }) {
  const key = distillKey(source), host = useSyncExternalStore(subscribeDistillHost, distillHost, () => null), state = useSyncExternalStore(subscribeDistill, () => distillState(key), () => null);
  const sealed = !!zeroEgressBlocks(), models = useMemo(() => (host ? distillModels(host) : []), [host]), [picked, setPicked] = useState<string | null>(null), [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const all = useMemo(() => normalizeTranscript(source), [source]);
  const model = models.find(m => m.id === picked && !(sealed && !m.local)) ?? startModel(models, now, sealed);
  const seen = useMemo(() => (model && !model.local && host ? withoutPrivate(all, source, host.permitted()) : all), [all, model, host, source]), held = seen.filter(t => t.withheld);
  const heldWhat = [...new Set(held.flatMap(t => t.withheld!.split(', ')))].join(', '), run = state?.run, plan = run?.plan;
  useEffect(() => { setNote(null); }, [state?.phase]);
  const download = useCallback(() => {
    if (!plan) return; const name = planFileName(plan.title);
    try { const url = URL.createObjectURL(new Blob([plan.markdown], { type: 'text/markdown' })), a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000); setNote({ ok: true, text: `Download started: ${name}` }); }
    catch (e) { setNote({ ok: false, text: `The download failed: ${(e as Error)?.message ?? e}` }); }
  }, [plan]);
  const toHub = async () => { if (!run) return; try { await openPlanInHub(run); onClose(); } catch (e) { setNote({ ok: false, text: String((e as Error)?.message ?? e) }); } };
  const footer = state?.phase === 'running' ? <Button variant="danger" onClick={() => stopDistill(key)} data-distill-stop>Stop</Button>
    : plan ? <><Button variant="quiet" onClick={() => clearDistill(key)} data-distill-again>Write it again</Button><Button variant="secondary" onClick={download} data-distill-download>Download .md</Button><Button variant="primary" disabled={!run!.receipt} title={run!.receipt ? 'Opens a new job in the Hub with this under “Build from a plan”. You start it there.' : run!.refused} onClick={() => void toHub()} data-distill-hub>Open in Hub › Build from a plan</Button></>
    : <Button variant="primary" disabled={!model || !seen.some(t => t.text.trim())} onClick={() => { if (model) void startDistill(source, model); }} data-distill-start>{state ? 'Try again' : 'Write the plan'}</Button>;
  return <HubSheet title={NAME} subtitle={`${source.title} · ${count(all.length, 'turn')}`} wide className="distill-sheet" onClose={onClose} footer={footer}>
    {state?.phase === 'running' ? <Writing s={state} /> : plan ? <>
      <p className="distill-line" data-distill-done>{plan.claims.length ? `${count(plan.claims.length, 'claim')}, each with the turn it comes from. ` : ''}{state!.model.label} wrote it from {count(state!.turns, 'turn')}; {costWords(state!.spentUsd, state!.knownUsd)}.{all.length > state!.turns ? ` ${count(all.length - state!.turns, 'turn')} came after it.` : ''}</p>
      {run!.refused && <p className="ui-alert" role="alert" data-distill-refused>The Hub cannot take this one yet. {run!.refused}</p>}
      {(plan.ungrounded.length > 0 || plan.unnamedFiles.length > 0 || state!.withheld > 0) && <p className="distill-line" data-distill-check>Check before you build: {[plan.ungrounded.length ? `${count(plan.ungrounded.length, 'claim')} had no turn behind ${plan.ungrounded.length === 1 ? 'it' : 'them'} and ${plan.ungrounded.length === 1 ? 'was' : 'were'} left out` : '', plan.unnamedFiles.length ? `${count(plan.unnamedFiles.length, 'file')} in it ${plan.unnamedFiles.length === 1 ? 'was' : 'were'} never named in the conversation` : '', state!.withheld ? `${count(state!.withheld, 'turn')} stayed on this Mac and ${state!.withheld === 1 ? 'was' : 'were'} not read` : ''].filter(Boolean).join('; ')}. The end of the plan says which.</p>}
      {state!.marked > 0 && <p className="distill-line" data-distill-private>{count(state!.marked, 'turn')} it read {state!.marked === 1 ? 'carries' : 'carry'} {state!.markedWhat}, so the plan may too. Read it before you open it in the Hub, whose crew may be paid models.</p>}
      <div className="distill-plan" tabIndex={0} role="region" aria-label="The plan" data-distill-plan><MessageContent text={plan.markdown} /></div>
    </> : <>
      <p className="distill-line">One plan from everything said here: the goal, what was decided, the files, the steps in order, how each is checked, and a list of claims the Hub holds the work to. You read it first; nothing starts from here.</p>
      {state?.phase === 'failed' && <p className="ui-alert" role="alert" data-distill-failed>{state.error}{state.spentUsd === null || state.spentUsd ? ` So far ${costWords(state.spentUsd, state.knownUsd)}.` : ''}</p>}
      {state?.phase === 'stopped' && <p className="distill-line" role="status" data-distill-stopped>Stopped; {costWords(state.spentUsd, state.knownUsd)}.</p>}
      {model ? <div className="distill-who"><span className="distill-label">Written by</span>
        <Select label="Written by" width="lg" portal value={model.id} onChange={setPicked} data-distill-model options={models.map(m => ({ value: m.id, label: m.label, hint: m.local ? 'On this Mac, free' : sealed ? 'Zero-egress is on' : undefined, disabled: sealed && !m.local }))} />
        <span className="distill-cost" data-distill-cost>{costLine(model, quoteDistill(model, seen))}</span></div>
        : <p className="ui-alert" role="alert">{host ? 'No model can write it: add a key under Account, or set up the model on this Mac.' : 'LocAI is still opening.'}</p>}
      {sealed && <p className="distill-line" data-distill-sealed>Zero-egress is on, so only the model on this Mac can write it.</p>}
      {held.length > 0 && <p className="distill-line" data-distill-held>{count(held.length, 'turn')} stay{held.length === 1 ? 's' : ''} on this Mac, because {held.length === 1 ? 'it carries' : 'they carry'} {heldWhat}. {model!.label} is told that {held.length === 1 ? 'it is' : 'they are'} there, and not what {held.length === 1 ? 'it says' : 'they say'}. The model on this Mac reads everything.</p>}
    </>}
    {note && <p className={note.ok ? 'distill-line' : 'ui-alert'} role={note.ok ? 'status' : 'alert'} data-distill-note>{note.text}</p>}
  </HubSheet>;
}
const costLine = (m: DistillModel, usd: number | null): string => (m.local ? 'Free. It writes one part at a time and takes some minutes.' : usd === null ? 'LocAI has no price for this model.' : `About ${fmtUsd(usd)}, guessed from its length.`);

function Writing({ s }: { s: DistillState }) {
  const box = useRef<HTMLDivElement | null>(null);
  useEffect(() => { const el = box.current; if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 160) el.scrollTop = el.scrollHeight; }, [s.text]);   // it follows the writing, until he scrolls up
  return <><p className="distill-line" role="status" data-distill-step>{s.model.label}: {s.step}. You can close this; it goes on.</p><div ref={box} className="distill-plan" tabIndex={0} role="region" aria-label="The plan so far" data-distill-draft>{s.text ? <MessageContent text={s.text} /> : null}</div></>;
}
