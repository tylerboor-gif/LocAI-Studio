// ── InsightsTurns (v6.8.7.2 D7) — one log of what happened ──
// One table replaces four readouts: the last 50 turns' figures, TAI's decisions, what the model saw, and the turn metrics.
// Turn text is read from the local launcher only and stays on this Mac. Reads happen while this tab is visible (once, and on
// Refresh); nothing polls. Ty's rating and "Add to test set" are his clicks.
import { LOCAL_MODEL_PROFILES, nameOf, seatedName } from '../../utils/tai/localModels';   // v6.8.8.9 s5 (0.4)
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Button, ButtonRow, DetailPill, PageColumns, Readout, ReadoutGrid, Segmented, Select, Surface, SurfaceHead, TextArea, Toggle, Verdict as VerdictBlock } from '../ui';
import { flushTelemetry, queueTurnRecord, telemetrySummary, telemetryTurns, type IntelligenceSummary } from '../../utils/tai/telemetry/client';
import type { TaiTurnRecord } from '../../utils/tai/telemetry/types';
import { listModelSaw, type ModelSawRecord } from '../../utils/knowing/modelSaw';
import { verdictFor, type Verdict } from '../../utils/tai/insights/verdicts';
import { addToTestSet } from '../../utils/tai/insights/ownerSet';
import { Gap, VerdictLine, levelOf } from './parts';
import { TelemetryData } from './TelemetryData';
import { ModelSawPanel } from '../ModelSawPanel';
import { TaiTranscriptSheet } from '../TaiTranscriptHistory';
import { loadTaiTranscript, type TaiTranscriptRecord } from '../../utils/tai/transcriptStore';
import { downloadTaiTranscript } from '../../utils/tai/transcriptExport';
import { ExportButton } from '../ExportButton';
import { NO_FILTERS, budgetView, filterTurns, firstWords, firstWordsSeconds, givenView, modeLabel, routeLabel, seconds, slowStage, stageSegments, usedWeb, webSources, whoAggregateLabel, whoLabel, type ModelFilter, type RouteFilter } from './turnsView';
import type { InsightsTabProps } from './types';

const MODEL_OPTIONS: ReadonlyArray<{ value: ModelFilter; label: string }> = [
  { value: 'all', label: 'Any model' }, { value: 'apple', label: 'Apple' }, { value: 'qwen', label: whoAggregateLabel('qwen') }, { value: 'apple-then-qwen', label: whoAggregateLabel('apple-then-qwen') }, { value: 'cloud', label: 'TAI Cloud' }, { value: 'private-cloud', label: 'Private cloud' },
  // v6.8.8.9 s5 (0.4): one choice per local model
  ...LOCAL_MODEL_PROFILES.map(p => ({ value: `local:${p.key}` as ModelFilter, label: nameOf(p) })),
];
const ROUTE_OPTIONS: ReadonlyArray<{ value: RouteFilter; label: string }> = [
  { value: 'all', label: 'Any route' }, { value: 'rules', label: 'Rules' }, { value: 'apple-model', label: "Apple's decision" }, { value: 'keyword-fallback', label: 'Keyword fallback' }, { value: 'web', label: 'Looked up on the web' },
];
const RATINGS = [{ id: '0', label: 'No rating' }, ...[1, 2, 3, 4, 5].map(n => ({ id: String(n), label: String(n) }))] as const;
const pct = (x: number | null | undefined) => (x == null ? 'Not measured yet' : `${Math.round(x * 100)}%`);
const when = (at: number) => new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const MAX_TURNS = 300;

export function InsightsTurns({ summary, visible, model }: InsightsTabProps) {
  const [turns, setTurns] = useState<TaiTurnRecord[] | null>(null);
  const [intel, setIntel] = useState<IntelligenceSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState({ ...NO_FILTERS, model: (model === 'both' ? 'all' : model) as ModelFilter });
  const [selected, setSelected] = useState<string | null>(null);
  const [ratings, setRatings] = useState<Record<string, number | null>>({});
  const [ratingNote, setRatingNote] = useState('');
  const [saw, setSaw] = useState<ModelSawRecord[]>([]);
  const [expected, setExpected] = useState('');
  const [setNote, setSetNote] = useState<{ turnId: string; text: string; failed: boolean } | null>(null);
  const [convo, setConvo] = useState<{ turnId: string; sessionId: string; record: TaiTranscriptRecord } | null>(null);
  const [convoNote, setConvoNote] = useState<{ turnId: string; text: string } | null>(null);
  const rows = useRef(new Map<string, HTMLElement>());
  const token = useRef(0);

  const load = useCallback(() => {
    const mine = ++token.current;
    Promise.all([telemetryTurns(MAX_TURNS), telemetrySummary().catch(() => null)])
      .then(([t, s]) => { if (mine !== token.current) return; setTurns(t.turns); setIntel(s); setError(null); })
      .catch(e => { if (mine === token.current) setError(`The turn log is not available: ${String((e as Error).message ?? e)}`); });
    listModelSaw({ limit: 500 }).then(r => { if (mine === token.current) setSaw(r); }).catch(() => undefined);
  }, []);
  useEffect(() => { if (visible) load(); return () => { token.current++; }; }, [visible, load]);
  useEffect(() => { setFilters(f => ({ ...f, model: (model === 'both' ? 'all' : model) as ModelFilter })); }, [model]);

  const verdicts = useMemo(() => {
    const m = new Map<string, Verdict>();
    for (const r of turns ?? []) m.set(r.turnId, verdictFor('first-words', firstWordsSeconds(r), undefined, { unmeasuredReason: 'No first-words time was recorded for this turn.' }));
    return m;
  }, [turns]);
  const ratingOf = useCallback((r: TaiTurnRecord) => (r.turnId in ratings ? ratings[r.turnId] : r.outcome?.ownerRating ?? null), [ratings]);
  const inRange = useMemo(() => (turns ?? []).filter(r => !summary?.since || r.at >= summary.since), [turns, summary?.since]);
  const shown = useMemo(() => filterTurns(inRange, filters, r => { const w = verdicts.get(r.turnId)?.word; return w === 'OK' || w === 'Struggling'; }, ratingOf), [inRange, filters, verdicts, ratingOf]);
  const turn = useMemo(() => (selected ? (turns ?? []).find(r => r.turnId === selected) ?? null : null), [turns, selected]);
  const set = <K extends keyof typeof filters>(k: K, v: (typeof filters)[K]) => setFilters(f => ({ ...f, [k]: v }));

  const move = (e: KeyboardEvent<HTMLElement>, id: string, i: number) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelected(id); return; }
    const next = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? shown.length - 1 : -1;
    if (next < 0 || next >= shown.length) return;
    e.preventDefault(); setSelected(shown[next].turnId); rows.current.get(shown[next].turnId)?.focus();
  };

  const rate = (r: TaiTurnRecord, n: number) => {
    const value = n === 0 ? null : n;
    setRatings(x => ({ ...x, [r.turnId]: value }));
    queueTurnRecord({ ...r, outcome: { ...r.outcome, ownerRating: value } });
    flushTelemetry().then(() => setRatingNote(value == null ? 'Rating removed.' : `Saved: ${value} of 5. TIA uses ratings to see which answers worked.`)).catch(() => setRatingNote('The rating could not be saved yet; it will be sent again.'));
  };
  const openConversation = (r: TaiTurnRecord) => {
    loadTaiTranscript(r.sessionId)
      .then(rec => rec ? (setConvoNote(null), setConvo({ turnId: r.turnId, sessionId: r.sessionId, record: rec })) : setConvoNote({ turnId: r.turnId, text: 'That conversation is no longer kept on this Mac, so it cannot be shown.' }))
      .catch(() => setConvoNote({ turnId: r.turnId, text: 'The conversation could not be read from this Mac.' }));
  };
  const addSample = (r: TaiTurnRecord) => addToTestSet({ prompt: r.text.prompt, expected, answer: r.text.response })
    .then(x => { setSetNote({ turnId: r.turnId, text: `Added to your test set, which now holds ${x.count} sample${x.count === 1 ? '' : 's'}. It stays on this Mac.`, failed: false }); setExpected(''); })
    .catch(e => setSetNote({ turnId: r.turnId, text: String((e as Error).message ?? e), failed: true }));

  if (error && !turns) return <Gap>{error}</Gap>;
  if (!turns) return <Gap>Reading the turn log…</Gap>;

  // ── the summary row: the last 50 turns, as the launcher measures them ──
  const saved = intel?.estimatedQwenTimeSaved;
  const modes = Object.entries(intel?.medianFirstWordMsByMode ?? {}).filter(([, v]) => v.medianMs != null);
  const summaryRow = (
    <Surface data-turns-summary>
      <SurfaceHead title="The last 50 turns" help="Worked out on this Mac from the turn records." actions={<Button variant="quiet" size="sm" onClick={load} data-turns-refresh>Refresh</Button>} />
      {intel && intel.window > 0 ? <>
        <ReadoutGrid>
          <Readout label="Answered by Apple" value={pct(intel.shareAnsweredByApple)} hint={`${intel.window} turns looked at`} data-turns-share-apple />
          <Readout label="Asked again within 30 seconds" data-turns-reask
            value={Object.entries(intel.reaskRateByAnswerer).filter(([k]) => k !== 'none').map(([k, v]) => `${whoAggregateLabel(k)} ${pct(v.rate)}`).join(' · ') || 'Not measured yet'}
            hint="Lower is better: asking again can mean the first answer missed." />
          <Readout label={`${seatedName()} time saved`} data-turns-saved
            value={saved?.perTurnMs != null ? `About ${seconds(saved.perTurnMs)} per Apple answer` : 'Not measured yet'}
            hint={saved?.perTurnMs != null ? `An estimate, not a measurement: ${seconds(saved.totalMs ?? null)} in all, from ${saved.appleN} Apple answers compared with ${saved.controlN} ${seatedName()}-only turns.` : saved?.reason ?? 'Not enough measured turns yet.'} />
        </ReadoutGrid>
        {modes.length ? modes.map(([m, v]) => <VerdictLine key={m} label={`Median time to first words · ${modeLabel(m)}`} v={verdictFor('first-words', (v.medianMs as number) / 1000, undefined, {})} extra={` · ${v.n} turn${v.n === 1 ? '' : 's'}`} />)
          : <Gap>No time to first words was recorded in these turns yet.</Gap>}
      </> : <Gap>No turns recorded yet. They appear here after you talk to TIA.</Gap>}
    </Surface>
  );

  const table = (
    <Surface data-turns-table>
      <SurfaceHead title="Turns" help={`${shown.length} of ${inRange.length} in this period. Choose one to see how it went.`} />
      <div className="ins-toolbar" data-turns-filters>
        <Select label="Model" value={filters.model} options={MODEL_OPTIONS} onChange={v => set('model', v)} />
        <Select label="Route" value={filters.route} options={ROUTE_OPTIONS} onChange={v => set('route', v)} />
        <Toggle label="Slow to start only" checked={filters.slow} onChange={v => set('slow', v)} showLabel data-filter="slow" />
        <Toggle label="Asked again only" checked={filters.reasked} onChange={v => set('reasked', v)} showLabel data-filter="reasked" />
        <Toggle label="Rated only" checked={filters.rated} onChange={v => set('rated', v)} showLabel data-filter="rated" />
        <Toggle label="With web sources only" checked={filters.sources} onChange={v => set('sources', v)} showLabel data-filter="sources" />
      </div>
      {shown.length ? (
        <div className="ins-turns-scroll">
          <table className="ins-turns" role="grid" aria-label="Turns">
            <thead><tr><th scope="col">When</th><th scope="col">What you asked</th><th scope="col">Who answered</th><th scope="col">Route</th><th scope="col">First words</th><th scope="col">Verdict</th><th scope="col">Your rating</th></tr></thead>
            <tbody>
              {shown.map((r, i) => {
                const v = verdicts.get(r.turnId) as Verdict, rt = ratingOf(r), isSel = r.turnId === selected;
                return (
                  <tr key={r.turnId} role="row" tabIndex={0} aria-selected={isSel} className={isSel ? 'is-selected' : undefined} data-turn={r.turnId}
                    ref={el => { if (el) rows.current.set(r.turnId, el); else rows.current.delete(r.turnId); }}
                    onClick={() => setSelected(r.turnId)} onKeyDown={e => move(e, r.turnId, i)}>
                    <td role="gridcell"><time dateTime={new Date(r.at).toISOString()}>{when(r.at)}</time></td>
                    <td role="gridcell" className="ins-turns-ask">{firstWords(r.text?.prompt ?? '') || 'Nothing was typed or heard'}</td>
                    <td role="gridcell">{whoLabel(r)}</td>
                    <td role="gridcell">{routeLabel(r)}</td>
                    <td role="gridcell">{v.basis === 'not-measured' ? 'Not measured' : v.display}</td>
                    <td role="gridcell"><VerdictBlock verdict={levelOf(v)} /></td>
                    <td role="gridcell">{rt == null ? 'Not rated' : `${rt} of 5`}</td>
                  </tr>);
              })}
            </tbody>
          </table>
        </div>
      ) : <Gap>{inRange.length ? 'No turns match these filters.' : 'No turns in this period.'}</Gap>}
    </Surface>
  );

  // Every model call LocAI made, not only TAI's turns: Chat, Projects, Hub and Roundtable too (read when opened).
  const everyCall = (
    <DetailPill lazy title="Every model call" hint="What each model was given, across TIA, Chat, Projects, Hub and Roundtable" data-turns-every-call>
      <ModelSawPanel />
    </DetailPill>
  );
  // v6.8.8.3 corrective G2: Turns keeps its own export and retention, on the page (no caret fold).
  const dataOnMac = (
    <Surface data-turns-data><SurfaceHead title="Data on this Mac" help="How long turns are kept, export, and delete" /><TelemetryData /></Surface>
  );

  const sheet = convo ? <TaiTranscriptSheet record={convo.record} session={convo.record.session} focusTurnId={convo.turnId} onClose={() => setConvo(null)}
    exportChoice={<ExportButton label="Export conversation" formats={['markdown', 'json']} disabled={!convo.record.session.turns.length} onExport={f => downloadTaiTranscript(convo.record, f === 'json' ? 'json' : 'md')} note="Retained text and delivery. No raw audio or captured images." />} /> : null;
  return <><PageColumns data-turns main={<>{summaryRow}{table}{everyCall}{dataOnMac}</>} side={turn
    ? <Inspector r={turn} v={verdicts.get(turn.turnId) as Verdict} rating={ratingOf(turn)} onRate={n => rate(turn, n)} ratingNote={ratingNote}
        saw={saw.find(s => s.turnId === turn.turnId) ?? null} expected={expected} setExpected={setExpected} onAdd={() => void addSample(turn)} setNote={setNote?.turnId === turn.turnId ? setNote : null}
        onOpenConversation={() => openConversation(turn)} convoNote={convoNote?.turnId === turn.turnId ? convoNote.text : null} />
    : <Surface data-turn-inspector-empty><Gap>Choose a turn to see how long each step took, what the model was given, and to rate it.</Gap></Surface>} />{sheet}</>;
}

function Inspector({ r, v, rating, onRate, ratingNote, saw, expected, setExpected, onAdd, setNote, onOpenConversation, convoNote }: {
  r: TaiTurnRecord; v: Verdict; rating: number | null; onRate: (n: number) => void; ratingNote: string; saw: ModelSawRecord | null;
  expected: string; setExpected: (s: string) => void; onAdd: () => void; setNote: { text: string; failed: boolean } | null; onOpenConversation: () => void; convoNote: string | null;
}) {
  const segs = stageSegments(r), slow = slowStage(segs, v.word), total = segs.reduce((n, s) => n + (s.ms ?? 0), 0);
  const given = givenView(r, saw), budget = budgetView(r.route?.contextManifest), sources = usedWeb(r) ? webSources(r) : [];
  const list = (title: string, xs: string[]) => xs.length ? <li data-given={title}><strong>{title}</strong><ul>{xs.map((x, i) => <li key={i}>{x}</li>)}</ul></li> : null;
  return (
    <Surface data-turn-inspector={r.turnId}>
      <SurfaceHead title={firstWords(r.text?.prompt ?? '', 48) || 'This turn'} help={`${when(r.at)} · ${whoLabel(r)} · ${routeLabel(r)}`} />
      <VerdictLine label="Time to first words" v={v} />
      <ButtonRow>
        <Button variant="secondary" size="sm" onClick={onOpenConversation} disabled={!r.sessionId} data-turn-open-conversation>See it in the conversation</Button>
      </ButtonRow>
      {!r.sessionId && <p className="ins-fine" data-turn-conversation-reason>This turn has no conversation recorded with it, so there is nothing to open.</p>}
      {convoNote && <p className="ins-fine is-bad" role="status" data-turn-conversation-note>{convoNote}</p>}

      <h4 className="ins-sub">How the time went</h4>
      {total > 0 && (
        <div className="ins-timeline" aria-hidden="true" data-turn-timeline>
          {segs.map(s => s.ms != null && s.ms > 0 && <span key={s.id} className={`ins-timeline-seg is-${s.id}${slow === s.id ? ' is-slow' : ''}`} style={{ flexGrow: s.ms }} />)}
        </div>
      )}
      <ol className="ins-stages" aria-label="Heard, understood, routed, first words, finished">
        {segs.map(s => (
          <li key={s.id} data-stage={s.id} data-slow={slow === s.id ? 'true' : undefined}>
            <span>{s.label}</span><span>{seconds(s.ms)}</span>{slow === s.id && <span className="ins-slow-mark"> · the slowest step before the first words</span>}
          </li>))}
      </ol>

      <h4 className="ins-sub">What the model was given</h4>
      {given.basis === 'none' ? <Gap>Not recorded for this turn.</Gap> : (
        <>
          <ul className="ins-given" data-given-basis={given.basis}>
            {list('In full', given.full)}{list('In part', given.partial)}{list('By name only', given.byName)}{list('Summaries', given.summaries)}
            {given.leftOut.length ? <li data-given="Left out"><strong>Left out</strong><ul>{given.leftOut.map((o, i) => <li key={i}>{o.what}: {o.why}.</li>)}</ul></li> : null}
          </ul>
          {!given.full.length && !given.partial.length && !given.byName.length && !given.leftOut.length && <Gap>Nothing beyond your message was recorded.</Gap>}
        </>
      )}
      {budget ? (
        <ReadoutGrid data-context-budget>
          <Readout label="Context used" value={budget.used} hint={`Room for ${budget.window}, with ${budget.reserve} kept for the answer. ${budget.counting}.`} tone={budget.over ? 'bad' : undefined} />
          <Readout label="Over the limit" value={budget.over ? 'Yes, some of it was cut' : 'No'} />
        </ReadoutGrid>
      ) : <Gap>The context budget was not recorded for this turn.</Gap>}
      {budget && <DetailPill title="Where the room went"><ul className="ins-given">{budget.slices.map(s => <li key={s.label}>{s.label}: {s.text}</li>)}</ul></DetailPill>}

      {usedWeb(r) && (
        <>
          <h4 className="ins-sub">Sources</h4>
          {sources.length ? <ul className="ins-sources" data-turn-sources>{sources.map(s => <li key={s.url}><span>{s.title}</span> <span className="ins-fine">{s.url}</span></li>)}</ul> : <Gap>This answer came from the web, but the pages were not recorded.</Gap>}
        </>
      )}

      <h4 className="ins-sub">Your rating</h4>
      <Segmented label="Your rating, out of 5" tabs={RATINGS} value={String(rating ?? 0) as (typeof RATINGS)[number]['id']} onChange={id => onRate(Number(id))} />
      {ratingNote && <p className="ins-fine" role="status" data-rating-note>{ratingNote}</p>}

      <h4 className="ins-sub">Add to test set</h4>
      <p className="ins-fine">Keeps this question and answer in your own test set on this Mac, so a check-up can use it. Say what a good answer looks like.</p>
      <TextArea aria-label="What a good answer looks like" value={expected} onChange={e => setExpected(e.target.value)} rows={3} width="full" placeholder="For example: names the right city" />
      <ButtonRow><Button variant="primary" onClick={onAdd} disabled={!r.text?.prompt} data-add-to-test-set>Add to test set</Button></ButtonRow>
      {setNote && <p className={`ins-fine${setNote.failed ? ' is-bad' : ''}`} role="status" data-test-set-note>{setNote.text}</p>}
    </Surface>
  );
}
