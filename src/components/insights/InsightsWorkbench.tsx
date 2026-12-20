// ── InsightsWorkbench (v6.8.7.2 D8) — ask a model one question and see how it did ──
// Nothing runs until Ty clicks Ask or Ask both. The answer streams into a Surface, then Readouts show Ready, First words,
// Total time, Writing speed and Length. A routing decision shows as labelled fields with a valid / not valid verdict.
import { useEffect, useRef, useState } from 'react';
import { seatedName } from '../../utils/tai/localModels';
import { Button, ButtonRow, DetailPill, PageColumns, Readout, ReadoutGrid, Select, SettingRow, Surface, SurfaceHead, TextArea, Toggle, Verdict as VerdictBlock } from '../ui';
import { verdictFor, type Verdict } from '../../utils/tai/insights/verdicts';
import { addToTestSet } from '../../utils/tai/insights/ownerSet';
import { ask, DEFAULT_SETTINGS, LENGTH_TOKENS, ROUTE_FIELDS, STYLE_TEMPERATURE, seconds, writingSpeedWps, type AskModel, type AskOutcome, type AskSettings } from '../../utils/tai/insights/workbench';
import { MODEL_NAMES } from '../../utils/tai/insights/view';
import { levelOf } from './parts';
import { ApplePictureTrial } from './ApplePictureTrial';
import { ReplayTrialCard } from './ConversationReplay';   // v6.8.8.9 s9 (K2): the arrangement and wording pills
import type { InsightsTabProps } from './types';

const MODEL_OPTIONS = [{ value: 'apple' as const, label: 'Apple' }, { value: 'qwen' as const, get label() { return seatedName(); } /* v6.8.8.9 s6 (0b.6) */ }];
const FORMAT_OPTIONS = [{ value: 'text' as const, label: 'Free text' }, { value: 'route' as const, label: 'Routing decision' }];
const STYLE_OPTIONS = [{ value: 'precise' as const, label: 'Precise' }, { value: 'balanced' as const, label: 'Balanced' }, { value: 'creative' as const, label: 'Creative' }];
const LENGTH_OPTIONS = [{ value: 'short' as const, label: 'Short' }, { value: 'medium' as const, label: 'Medium' }, { value: 'long' as const, label: 'Long' }];
const verdictHint = (v: Verdict) => <VerdictBlock verdict={levelOf(v)} meaning={v.meaning} />;

function Readouts({ o, model }: { o: AskOutcome; model: AskModel }) {
  const fw = seconds(o.firstWordsMs), total = seconds(o.totalMs), wps = writingSpeedWps(o);
  const first = verdictFor('first-words', fw, undefined, { flags: { model }, unmeasuredReason: o.valid != null ? 'A routing decision arrives all at once, so there are no first words to time.' : "The model didn't report when it started writing." });
  const speed = verdictFor('writing-speed', wps, undefined, { flags: { model }, estimate: !o.tokensExact, unmeasuredReason: o.valid != null ? 'A routing decision is too short to measure a writing speed.' : 'Not enough to measure a speed.' });
  return (
    <ReadoutGrid data-wb-readouts={model}>
      <Readout label="Ready" value={o.ready.ok ? 'Ready' : 'Not ready'} tone={o.ready.ok ? 'ok' : 'bad'} hint={o.ready.detail || (o.ready.ok ? 'The model started.' : 'The model could not start.')} data-wb-readout="ready" />
      <Readout label="First words" value={fw == null ? 'Not measured' : fw} unit={fw == null ? undefined : 's'} hint={verdictHint(first)} data-wb-readout="first-words" data-ins-verdict={first.word} />
      <Readout label="Total time" value={total == null ? 'Not measured' : total} unit={total == null ? undefined : 's'} hint={total == null ? 'The model did not finish.' : 'From asking to the last word. Nothing to compare it with yet.'} data-wb-readout="total-time" />
      <Readout label="Writing speed" value={wps == null ? 'Not measured' : wps} unit={wps == null ? undefined : 'words/s'} hint={<>{verdictHint(speed)}{wps != null && !o.tokensExact ? ' Estimate.' : ''}</>} data-wb-readout="writing-speed" data-ins-verdict={speed.word} />
      <Readout label="Length" value={o.tokens == null ? 'Not measured' : o.tokensExact ? o.tokens : `about ${o.tokens}`} unit={o.tokens == null ? undefined : 'tokens'} hint={o.tokens == null ? 'Nothing was written.' : o.tokensExact ? 'Counted by the model.' : 'Estimate: the model does not count its tokens.'} data-wb-readout="length" data-wb-exact={o.tokensExact ? 'yes' : 'no'} />
    </ReadoutGrid>
  );
}

function RouteFields({ o }: { o: AskOutcome }) {
  if (!o.values) return null;
  return (
    <div className="wb-route" data-wb-route>
      <p className="wb-route-verdict" data-wb-route-valid={o.valid ? 'valid' : 'not-valid'}>
        <VerdictBlock verdict={o.valid ? 'good' : 'struggling'} label={o.valid ? 'Valid decision' : 'Not a valid decision'} />
        {!o.valid && o.problems.length > 0 && <span className="wb-route-problems">{o.problems.join('. ')}.</span>}
      </p>
      <dl className="wb-fields">{ROUTE_FIELDS.map(f => <div key={f.key}><dt>{f.label}</dt><dd>{f.format(o.values![f.key])}</dd></div>)}</dl>
    </div>
  );
}

function Answer({ model, o, stream, busy }: { model: AskModel; o: AskOutcome | null; stream: string; busy: boolean }) {
  const route = o?.values != null;
  return (
    <Surface data-wb-answer={model}>
      <SurfaceHead title={MODEL_NAMES[model]} help={busy ? 'Answering…' : undefined} />
      {route ? <RouteFields o={o!} /> : (
        <div className="wb-text" aria-live="polite" data-wb-text={model}>{o?.text || stream || (busy ? '' : 'No answer.')}</div>
      )}
      {o?.error && <p className="wb-error" role="status" data-wb-error={model}>{o.error}</p>}
      {o && <Readouts o={o} model={model} />}
      {o && o.raw != null && <DetailPill title="Raw output" data-wb-raw={model}><pre className="wb-raw">{JSON.stringify(o.raw, null, 2)}</pre></DetailPill>}
    </Surface>
  );
}

export function InsightsWorkbench({ model: lensModel, context }: InsightsTabProps) {
  const [prompt, setPrompt] = useState(context?.prompt ?? '');
  const [expected, setExpected] = useState(context?.expected ?? '');
  const [model, setModel] = useState<AskModel>(context?.model === 'qwen' || (!context?.model && lensModel === 'qwen') ? 'qwen' : 'apple');
  const [settings, setSettings] = useState<AskSettings>(DEFAULT_SETTINGS);
  const [outcomes, setOutcomes] = useState<Partial<Record<AskModel, AskOutcome>>>({});
  const [streams, setStreams] = useState<Partial<Record<AskModel, string>>>({});
  const [asked, setAsked] = useState<AskModel[]>([]);
  const [busy, setBusy] = useState<AskModel | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const set = <K extends keyof AskSettings>(k: K, v: AskSettings[K]) => setSettings(s => ({ ...s, [k]: v }));

  // A failure opened from Skills arrives with its question and what was expected; the old answers no longer belong to it.
  useEffect(() => {
    if (!context?.prompt) return;
    setPrompt(context.prompt); setExpected(context.expected ?? ''); setOutcomes({}); setStreams({}); setAsked([]); setNote(null);
    if (context.model === 'apple' || context.model === 'qwen') setModel(context.model);
  }, [context]);
  useEffect(() => () => abort.current?.abort(), []);

  const run = async (models: AskModel[]) => {
    abort.current?.abort(); const ac = new AbortController(); abort.current = ac;
    setOutcomes({}); setStreams({}); setAsked(models); setNote(null);
    for (const m of models) {
      if (ac.signal.aborted) break;
      setBusy(m);
      const o = await ask(m, { prompt, settings, signal: ac.signal, onText: d => setStreams(s => ({ ...s, [m]: (s[m] ?? '') + d })) })
        .catch((e): AskOutcome => ({ model: m, ready: { ok: false, detail: '' }, text: '', values: null, valid: null, problems: [], firstWordsMs: null, totalMs: null, tokens: null, tokensExact: false, error: String((e as Error)?.message ?? e), raw: null }));
      setOutcomes(s => ({ ...s, [m]: o }));
    }
    setBusy(null);
  };
  const stop = () => abort.current?.abort();
  const add = async (m: AskModel) => {
    const o = outcomes[m]; if (!o) return;
    const answer = o.values ? JSON.stringify(o.values) : o.text;
    try { await addToTestSet({ prompt, expected, answer, model: m }); setNote(`Added to your test set with ${MODEL_NAMES[m]}'s answer. It stays on this Mac.`); }
    catch (e) { setNote(`Could not add it: ${String((e as Error)?.message ?? e)}`); }
  };

  const routeMode = settings.format === 'route';
  const canAsk = !busy && prompt.trim().length > 0;
  const answered = asked.filter(m => outcomes[m] && (outcomes[m]!.text || outcomes[m]!.values));
  const main = (
    <>
      <Surface data-wb-ask>
        <SurfaceHead title="Ask a model" help="Type a question and see how the model handles it. Nothing is asked until you click." />
        <TextArea width="full" rows={4} aria-label="Question" value={prompt} onChange={e => setPrompt(e.target.value)} placeholder="In one sentence, what does a limiter do?" data-wb-prompt />
        <ButtonRow>
          <Button variant="primary" disabled={!canAsk} onClick={() => void run([model])} data-wb-ask-one>Ask</Button>
          <Button variant="secondary" disabled={!canAsk || routeMode} onClick={() => void run(['apple', 'qwen'])} data-wb-ask-both>Ask both</Button>
          {busy && <Button variant="quiet" onClick={stop} data-wb-stop>Stop</Button>}
        </ButtonRow>
        {routeMode && <p className="ins-fine">Only Apple makes routing decisions, so Ask both is off for this format.</p>}
        {busy && <p className="ins-run-state" role="status" data-wb-busy>{MODEL_NAMES[busy]} is answering…</p>}
      </Surface>
      {asked.length > 0 && (
        <div className={`wb-answers${asked.length > 1 ? ' is-pair' : ''}`} data-wb-answers>
          {asked.map(m => <Answer key={m} model={m} o={outcomes[m] ?? null} stream={streams[m] ?? ''} busy={busy === m} />)}
        </div>
      )}
      {answered.length > 0 && (
        <Surface data-wb-keep>
          <SurfaceHead title="Add to test set" help="Keep this question, what you expected and the answer in your own test set, so future check-ups ask it too. It stays on this Mac." />
          <TextArea width="full" rows={2} aria-label="What you expected" value={expected} onChange={e => setExpected(e.target.value)} placeholder="What a good answer should say or do" data-wb-expected />
          <ButtonRow>
            {answered.map(m => <Button key={m} variant="secondary" onClick={() => void add(m)} data-wb-add={m}>{answered.length > 1 ? `Add ${MODEL_NAMES[m]}'s answer to test set` : 'Add to test set'}</Button>)}
          </ButtonRow>
          {note && <p className="ins-run-state" role="status" data-wb-note>{note}</p>}
        </Surface>
      )}
      <ReplayTrialCard />
      <ApplePictureTrial />
    </>
  );
  const side = (
    <Surface data-wb-settings>
      <SurfaceHead title="Settings" />
      <SettingRow label="Model" help="Who answers when you click Ask." control={<Select label="Model" value={model} options={MODEL_OPTIONS} onChange={setModel} width="sm" />} />
      <SettingRow label="Use TIA's personality" help="Answers the way TIA does in conversation." control={<Toggle label="Use TIA's personality" checked={settings.personality} onChange={v => set('personality', v)} />} />
      <SettingRow label="Warm up first" help="Gets the model ready before timing, so loading doesn't slow the first words." control={<Toggle label="Warm up first" checked={settings.warm} onChange={v => set('warm', v)} />} />
      <SettingRow label="Answer format" help="A routing decision is how Apple sorts a request before anyone answers it." control={<Select label="Answer format" value={settings.format} options={FORMAT_OPTIONS} onChange={v => set('format', v)} width="sm" />} />
      <SettingRow label="Style" help="How adventurous the wording is." control={
        <div className="wb-control">
          <Select label="Style" value={settings.style} options={STYLE_OPTIONS} onChange={v => set('style', v)} width="sm" />
          <DetailPill title="Exact value" data-wb-style-exact><p>Temperature {STYLE_TEMPERATURE[settings.style]}</p></DetailPill>
        </div>} />
      <SettingRow label="Length" help="How long an answer may be." control={
        <div className="wb-control">
          <Select label="Length" value={settings.length} options={LENGTH_OPTIONS} onChange={v => set('length', v)} width="sm" />
          <DetailPill title="Exact value" data-wb-length-exact><p>Up to {LENGTH_TOKENS[settings.length]} tokens</p></DetailPill>
        </div>} />
    </Surface>
  );
  return <div data-ins-workbench><PageColumns main={main} side={side} /></div>;
}
