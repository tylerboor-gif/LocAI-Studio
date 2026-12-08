// ── TaiPaidDeepCard (v6.8.8.7 session 3, Gate L1.1) — the paid deep brain, on the rail beside the Deep brain choice ──
// One card built on the rail's brain cards: Gemini's cobalt or Claude's Clay, by the model in it. Every Gemini and Claude
// model LocAI holds a record for, as pills; each with the settings its record allows (thinking or effort levels with the
// record's default, and output). Gemini 4 Hydrogen is pre-selected. Nothing is chosen until Ty turns it on, and then for
// this run of LocAI only: the choice is never saved, and it changes nothing about the private cloud. Pills and toggles;
// no dropdown.
import { useState, useSyncExternalStore } from 'react';
import { Segmented, Toggle } from './ui';
import { requestTestLabView } from '../utils/tai/hostBridge';
import { loadDeepBrain, subscribeDeepBrain, deepBrainRevision } from '../utils/tai/brains/deepSeat';
import { paidModels, paidModelOf, paidChoice, setPaidChoice, subscribePaidChoice, paidChoiceRevision, paidReadiness, paidSpend, paidSpendWords, subscribePaidSpend, paidSpendRevision,
  loadGeminiKeyTier, saveGeminiKeyTier, providerName, PAID_DEFAULT_MODEL, PAID_DEFAULT_OUTPUT, type PaidProvider } from '../utils/tai/brains/paidBrain';

/** Output steps a card offers, bounded by the record's own cap. Pure. */
export const outputSteps = (cap: number): number[] => [1024, 2048, 4096, 8192, 16384].filter(n => n <= cap);
const levelWord = (l: string) => (l === 'xhigh' ? 'Extra high' : l === 'max' ? 'Max' : `${l[0]!.toUpperCase()}${l.slice(1)}`);

export function TaiPaidDeepCard() {
  useSyncExternalStore(subscribePaidChoice, paidChoiceRevision);
  useSyncExternalStore(subscribePaidSpend, paidSpendRevision);
  useSyncExternalStore(subscribeDeepBrain, deepBrainRevision);
  const chosen = paidChoice(), models = paidModels(), qwenSeat = loadDeepBrain() === 'qwen';
  const [draft, setDraft] = useState(() => {
    const m = paidModelOf(chosen?.model ?? PAID_DEFAULT_MODEL) ?? models[0]!;
    return { model: m.id, level: chosen?.level ?? m.defaultLevel, maxOutput: chosen?.maxOutput ?? Math.min(PAID_DEFAULT_OUTPUT, m.maxOutput) };
  });
  const [error, setError] = useState('');
  const m = paidModelOf(draft.model) ?? models[0]!, provider: PaidProvider = m.provider, on = !!chosen;
  const apply = (next: typeof draft, turnOn = on) => {
    setDraft(next);
    try { setPaidChoice(turnOn ? next : null); setError(''); } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };
  const pickModel = (id: string) => { const x = paidModelOf(id); if (x) apply({ model: x.id, level: x.defaultLevel, maxOutput: Math.min(draft.maxOutput, x.maxOutput) }); };
  const ready = paidReadiness(), name = providerName(provider);
  const keyLine = on && !ready.ready && ready.why === 'no-key' ? ready.reason
    : provider === 'gemini' ? `Uses your Gemini key from Accounts › Gemini${loadGeminiKeyTier() === 'paid' ? ' (paid tier, on your word)' : '; say there whether it is on the paid tier'}.`
    : 'Uses your Claude key from Accounts › Claude.';
  return <section className="taui-model-settings taui-paid-brain" data-provider={provider === 'gemini' ? 'gemini' : 'claude'} data-tai-paid-card={on ? 'on' : 'off'} aria-label="Paid deep brain">
    <h4 className="taui-open-head">Paid deep brain</h4>
    <Toggle label="Answers deep turns" showLabel checked={on} onChange={v => apply(draft, v)} data-tai-paid-on />
    <p className="tai-fine taui-control-note">{on
      ? `${m.label} answers the questions that need thought, on your own ${name} key, for this run of LocAI only. Apple's private cloud stays as it is, and answers when ${m.label} cannot.`
      : 'Off: TIA costs nothing. Turned on, the model you pick answers the questions that need thought, on your own key, until LocAI restarts. What it may see is in Abilities.'}</p>
    <div className="taui-control" data-tai-paid-provider>
      <div className="taui-control-head"><span>Provider</span></div>
      <Segmented label="Provider" fill columns={2} value={provider} tabs={[{ id: 'gemini', label: 'Gemini' }, { id: 'anthropic', label: 'Claude' }]}
        onChange={p => { const first = models.find(x => x.provider === p && (p !== 'gemini' || x.id === PAID_DEFAULT_MODEL)) ?? models.find(x => x.provider === p); if (first) pickModel(first.id); }} />
    </div>
    <div className="taui-control" data-tai-paid-models>
      <div className="taui-control-head"><span>Model</span><strong>{m.label}</strong></div>
      <div className="locai-pill-group" role="radiogroup" aria-label="Model">{models.filter(x => x.provider === provider).map(x =>
        <button key={x.id} type="button" role="radio" aria-checked={x.id === m.id} className={`locai-pill${x.id === m.id ? ' on' : ''}`} data-tai-paid-model={x.id} onClick={() => pickModel(x.id)}>{x.label.replace(/^(Gemini 4|Claude) /, '')}</button>)}</div>
    </div>
    <div className="taui-control" data-tai-paid-level>
      <div className="taui-control-head"><span>{m.levelName}</span><strong>{levelWord(draft.level)}{draft.level === m.defaultLevel ? ' (its default)' : ''}</strong></div>
      <div className="locai-pill-group" role="radiogroup" aria-label={m.levelName}>{m.levels.map(l =>
        <button key={l} type="button" role="radio" aria-checked={l === draft.level} className={`locai-pill${l === draft.level ? ' on' : ''}`} onClick={() => apply({ ...draft, level: l })}>{levelWord(l)}</button>)}</div>
    </div>
    <div className="taui-control" data-tai-paid-output>
      <div className="taui-control-head"><span>Output</span><strong>{draft.maxOutput.toLocaleString('en-US')} tokens</strong></div>
      <div className="locai-pill-group" role="radiogroup" aria-label="Output">{outputSteps(m.maxOutput).map(n =>
        <button key={n} type="button" role="radio" aria-checked={n === draft.maxOutput} className={`locai-pill${n === draft.maxOutput ? ' on' : ''}`} onClick={() => apply({ ...draft, maxOutput: n })}>{n >= 1024 ? `${n / 1024}K` : n}</button>)}</div>
      <p className="tai-fine taui-control-note">Up to {m.maxOutput.toLocaleString('en-US')} by its record; a spoken answer needs far less.</p>
    </div>
    <p className="tai-fine taui-control-note" role="status" data-tai-paid-key={ready.ready ? 'ready' : ready.why}>{keyLine} <button type="button" className="locai-pill" onClick={() => requestTestLabView('tai-capabilities')}>What it may see</button></p>
    {/* Deep brain on Qwen is his "everything stays on this Mac": the paid brain does not override it. */}
    {on && qwenSeat && <p className="tai-fine taui-control-note" role="status" data-tai-paid-held>Your Deep brain is set to Qwen, so everything stays on this Mac and the paid brain does not answer. Set Deep brain to Private cloud to use it.</p>}
    {on && <p className="tai-fine taui-control-note" role="status" data-tai-paid-spend>Spent: {paidSpendWords(paidSpend())}.</p>}
    {error && <p className="tn-error" role="alert">{error}</p>}
  </section>;
}

/** L1.4: Accounts › Gemini: his word that this key is on Gemini's paid tier (one setting he can see). TIA's paid brain sends
 *  it with each Gemini call (`credentialTier: 'paid'`); without it the tier is unknown and the engine says so once. */
export function GeminiKeyTierSetting() {
  useSyncExternalStore(subscribePaidChoice, paidChoiceRevision);
  const paid = loadGeminiKeyTier() === 'paid';
  return <div className="taui-control" data-gemini-key-tier={paid ? 'paid' : 'unknown'}>
    <Toggle label="This key is on Gemini's paid tier" showLabel checked={paid} onChange={v => saveGeminiKeyTier(v)} />
    <p className="tai-fine">On your word: LocAI cannot see a key's tier. On the paid tier Google says it does not use what you send to improve its products. TIA's paid deep brain sends this with each Gemini call.</p>
  </div>;
}
