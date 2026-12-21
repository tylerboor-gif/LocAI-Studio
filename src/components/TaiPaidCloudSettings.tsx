// ── TaiPaidCloudSettings (v6.8.8.7 session 4, Gate P; was TaiPaidDeepCard, session 3 L1.1) — "Apple + Paid Cloud"'s settings ──
// Shown under TIA's brain list only while the "Apple + Paid Cloud" card is selected, as each other brain shows its
// parameters (TaiModelSettings). Selecting the card is the choice; there is no "Answers deep turns" toggle any more. The
// provider (Gemini or Claude) as pills; the latest line-up as pills, Hydrogen for Gemini and Sonnet 5.5 for Claude; the
// model's thinking or effort levels and output from its record; its own tools from its record, as toggles, all off.
// The choice is for this run of LocAI only (brains/paidChoice.ts). Pills and toggles; no dropdown.
import { useState, useSyncExternalStore } from 'react';
import { Segmented, Toggle } from './ui';
import { paidModels, paidModelOf, paidChoice, paidDraft, draftFor, setPaidChoice, spokenLevel, subscribePaidChoice, paidChoiceRevision, paidToolOffers, providerName, type PaidChoice, type PaidProvider } from '../utils/tai/brains/paidChoice';
import { paidReadiness, paidSpend, paidSpendWords, subscribePaidSpend, paidSpendRevision, loadGeminiKeyTier, saveGeminiKeyTier } from '../utils/tai/brains/paidBrain';
import { requestPaidSightCard } from './TaiPaidSight';
import { browserUseChosen, subscribeBrowserUse, browserUseRevision } from '../utils/tai/browser/browserUsePrefs';   // v6.8.8.10 s4 (B1)

/** Output steps a card offers, bounded by the record's own cap. Pure. */
export const outputSteps = (cap: number): number[] => [1024, 2048, 4096, 8192, 16384].filter(n => n <= cap);
const levelWord = (l: string) => (l === 'xhigh' ? 'Extra high' : l === 'max' ? 'Max' : `${l[0]!.toUpperCase()}${l.slice(1)}`);
/** A pill's short name: "Hydrogen", "Sonnet 5.5". Pure. */
export const pillName = (label: string) => label.replace(/^(Gemini 4|Claude) /, '');

export function TaiPaidCloudSettings() {
  useSyncExternalStore(subscribePaidChoice, paidChoiceRevision);
  useSyncExternalStore(subscribePaidSpend, paidSpendRevision);
  useSyncExternalStore(subscribeBrowserUse, browserUseRevision);
  const models = paidModels(), current: PaidChoice = paidChoice() ?? paidDraft();
  const [error, setError] = useState('');
  const m = paidModelOf(current.model) ?? models[0]!, provider: PaidProvider = m.provider;
  const apply = (next: PaidChoice) => { try { setPaidChoice(next); setError(''); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } };
  const pickModel = (id: string) => { const x = paidModelOf(id); if (x) apply({ model: x.id, level: spokenLevel(x), maxOutput: Math.min(current.maxOutput, x.maxOutput), tools: [] }); };
  const ready = paidReadiness(), name = providerName(provider), offers = paidToolOffers(m), on = new Set(current.tools ?? []);
  const keyLine = !ready.ready && ready.why === 'no-key' ? ready.reason
    : provider === 'gemini' ? `Uses your Gemini key from Accounts › Gemini${loadGeminiKeyTier() === 'paid' ? ' (paid tier, on your word)' : '; say there whether it is on the paid tier'}.`
    : 'Uses your Claude key from Accounts › Claude.';
  return <section className="taui-model-section taui-paid-brain" data-provider={provider === 'gemini' ? 'gemini' : 'claude'} data-tai-paid-settings aria-label="Apple + Paid Cloud: the paid model">
    <div className="taui-control" data-tai-paid-provider>
      <div className="taui-control-head"><span>Provider</span></div>
      <Segmented label="Provider" fill columns={2} value={provider} tabs={[{ id: 'gemini', label: 'Gemini' }, { id: 'anthropic', label: 'Claude' }]}
        onChange={p => apply(draftFor(p as PaidProvider, current))} />
    </div>
    <div className="taui-control" data-tai-paid-models>
      <div className="taui-control-head"><span>Model</span><strong>{m.label}</strong></div>
      <div className="locai-pill-group" role="radiogroup" aria-label="Model">{models.filter(x => x.provider === provider).map(x =>
        <button key={x.id} type="button" role="radio" aria-checked={x.id === m.id} className={`locai-pill${x.id === m.id ? ' on' : ''}`} data-tai-paid-model={x.id} onClick={() => pickModel(x.id)}>{pillName(x.label)}</button>)}</div>
    </div>
    <div className="taui-control" data-tai-paid-level>
      <div className="taui-control-head"><span>{m.levelName}</span><strong>{levelWord(current.level)}{current.level === spokenLevel(m) ? ' (for a spoken answer)' : current.level === m.defaultLevel ? ' (its default)' : ''}</strong></div>
      <div className="locai-pill-group" role="radiogroup" aria-label={m.levelName}>{m.levels.map(l =>
        <button key={l} type="button" role="radio" aria-checked={l === current.level} className={`locai-pill${l === current.level ? ' on' : ''}`} onClick={() => apply({ ...current, level: l })}>{levelWord(l)}</button>)}</div>
      {/* v6.8.8.7 s5 (U5): why it starts low. */}
      <p className="tai-fine taui-control-note" data-tai-paid-level-note>Starts at {levelWord(spokenLevel(m)).toLowerCase()}, the lowest {m.levelName.toLowerCase()} level its record allows: quickest for a spoken answer. {levelWord(m.defaultLevel)} is its own default; your choice holds for this run.</p>
    </div>
    <div className="taui-control" data-tai-paid-output>
      <div className="taui-control-head"><span>Output</span><strong>{current.maxOutput.toLocaleString('en-US')} tokens</strong></div>
      <div className="locai-pill-group" role="radiogroup" aria-label="Output">{outputSteps(m.maxOutput).map(n =>
        <button key={n} type="button" role="radio" aria-checked={n === current.maxOutput} className={`locai-pill${n === current.maxOutput ? ' on' : ''}`} onClick={() => apply({ ...current, maxOutput: n })}>{n >= 1024 ? `${n / 1024}K` : n}</button>)}</div>
      <p className="tai-fine taui-control-note">Up to {m.maxOutput.toLocaleString('en-US')} by its record; a spoken answer needs far less.</p>
    </div>
    {/* P7 (L3.1): the model's own tools, from its record, all off. Each one's cost shows on the turn's receipt. */}
    {offers.length > 0 && <div className="taui-control" data-tai-paid-tools>
      <div className="taui-control-head"><span>{m.label}'s own tools</span></div>
      {offers.map(t => <Toggle key={t.id} label={t.label} showLabel checked={on.has(t.id)} data-tai-paid-tool={t.id}
        onChange={v => apply({ ...current, tools: v ? [...on, t.id] : [...on].filter(x => x !== t.id) })} />)}
      <p className="tai-fine taui-control-note">Off until you turn one on. {name} runs them in its own cloud and may charge for them; each turn's receipt says what they cost.</p>
    </div>}
    <p className="tai-fine taui-control-note" role="status" data-tai-paid-key={ready.ready ? 'ready' : ready.why}>{keyLine} <button type="button" className="locai-pill" onClick={() => requestPaidSightCard()}>What it may see</button></p>
    <p className="tai-fine taui-control-note" role="status" data-tai-paid-spend>Spent: {paidSpendWords(paidSpend())}. For this run of LocAI only: after a restart the card you had before is selected.</p>
    {error && <p className="tn-error" role="alert">{error}</p>}
    {/* v6.8.8.10 s4 (B1): computer use inside LocAI Browser, his standing switch under Controls (off by default) */}
    <p className="tai-fine" data-tai-paid-browser-use={browserUseChosen() ? 'on' : 'off'}>Browser computer use: {browserUseChosen() ? 'on. She can work a task on a site in LocAI Browser; every sign-in, payment and final button stops for you.' : 'off. Turn on Browser computer use (Paid brain) under Abilities › Controls › Spending money to let her work a task on a site in LocAI Browser.'}</p>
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
