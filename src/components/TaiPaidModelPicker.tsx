// ── TaiPaidModelPicker.tsx (v6.8.8.11 session 5, Gate B; Ty 12-22, Option 1 locked) — which paid model answers ──
// Quick pills for the provider's pinned models (and the chosen one, when it is not pinned), and "All models", a floating sheet
// with a filter and every model of this provider LocAI holds a record for. One provider at a time, never mixed. It only hands the
// picked id on: the caller applies the model's own record (TaiPaidCloudSettings).
import { useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { Field, Popover, onShell } from './ui';
import { providerName, subscribePaidChoice, paidChoiceRevision, type PaidModel, type PaidProvider } from '../utils/tai/brains/paidChoice';
import { modelsOf, pinnedModels, togglePaidPin, paidPinsRevision, subscribePaidPins } from '../utils/tai/brains/paidPins';
import { rateOrNull } from '../utils/pricing';

/** A pill's short name: "Hydrogen", "Sonnet 5.6". Pure. */
export const pillName = (label: string) => label.replace(/^(Gemini 4|Claude) /, '');
const usd = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
const kilo = (n: number) => (n >= 1000 ? `${Math.round(n / 1000)}K` : String(n));
/** "$2 in · $10 out per 1M · up to 128K out": from the price registry and the record; no price is said to be unknown. */
export function modelHint(m: PaidModel): string {
  const r = rateOrNull(m.provider, m.id);
  return `${r ? `${usd(r[0])} in · ${usd(r[1])} out per 1M` : 'Price unknown'} · up to ${kilo(m.maxOutput)} out`;
}

export function TaiPaidModelPicker({ provider, current, onPick }: { provider: PaidProvider; current: PaidModel; onPick: (id: string) => void }) {
  useSyncExternalStore(subscribePaidPins, paidPinsRevision); useSyncExternalStore(subscribePaidChoice, paidChoiceRevision);
  const opener = useRef<HTMLButtonElement | null>(null);
  const [sheet, setSheet] = useState<{ top: number; right: number } | null>(null), [query, setQuery] = useState(''), [said, setSaid] = useState('');
  const name = providerName(provider), all = modelsOf(provider), pinned = pinnedModels(provider), isPinned = (id: string) => pinned.some(m => m.id === id);
  const pills = isPinned(current.id) ? pinned : [...pinned, current];
  const open = () => { const r = opener.current?.getBoundingClientRect(); setQuery(''); setSaid(''); setSheet({ top: Math.round(r?.top ?? 120), right: Math.round(window.innerWidth - (r?.left ?? window.innerWidth) + 28) }); };
  const close = () => { setSheet(null); opener.current?.focus(); };
  const words = query.trim().toLowerCase(), hit = (m: PaidModel) => !words || `${m.label} ${m.id}`.toLowerCase().includes(words);
  const row = (m: PaidModel) => <li key={m.id} className="tai-pick-row" data-tai-paid-row={m.id} data-current={m.id === current.id || undefined}>
    <button type="button" className="tai-pick-model" aria-current={m.id === current.id ? 'true' : undefined} onClick={() => { onPick(m.id); close(); }}><strong>{m.label}</strong><span className="ui-note">{modelHint(m)}</span></button>
    <button type="button" className="tai-pick-pin" aria-pressed={isPinned(m.id)} aria-label={isPinned(m.id) ? `Unpin ${m.label}` : `Pin ${m.label}`} data-tai-paid-pin={m.id} onClick={() => setSaid(togglePaidPin(provider, m.id).why ?? '')}>{isPinned(m.id) ? '★' : '☆'}</button>
  </li>;
  const groups = [{ id: 'pinned', title: 'Pinned', rows: pinned.filter(hit) }, { id: 'all', title: `All ${name} models`, rows: all.filter(m => hit(m) && !isPinned(m.id)) }].filter(g => g.rows.length);
  return <div className="taui-control" data-tai-paid-models>
    <div className="taui-control-head"><span>Model</span><strong>{current.label}</strong></div>
    <div className="tai-pick-line">
      <div className="locai-pill-group" role="radiogroup" aria-label={`${name} model`}>{pills.map(x =>
        <button key={x.id} type="button" role="radio" aria-checked={x.id === current.id} className={`locai-pill${x.id === current.id ? ' on' : ''}`} data-tai-paid-model={x.id} onClick={() => onPick(x.id)}>{pillName(x.label)}</button>)}</div>
      <button ref={opener} type="button" className="locai-pill" aria-haspopup="dialog" aria-expanded={!!sheet} data-tai-paid-all onClick={open}>All models ▸</button>
    </div>
    {sheet && onShell(<Popover title={`${name} models`} meta={`${all.length}`} label={`All ${name} models`} onClose={close} className="tai-pick-sheet" data-tai-paid-sheet={provider} style={{ '--tai-pick-top': `${sheet.top}px`, '--tai-pick-right': `${sheet.right}px` } as CSSProperties}>
      <Field width="full" type="search" aria-label={`Filter ${name} models`} placeholder={`Filter ${name} models…`} value={query} onChange={e => setQuery(e.target.value)} data-tai-paid-filter />
      {groups.map(g => <section key={g.id} className="tai-pick-group" aria-label={g.title} data-tai-paid-group={g.id}><h3>{g.title}</h3><ul>{g.rows.map(row)}</ul></section>)}
      {!groups.length && <p className="ui-note" data-tai-paid-none>No {name} model matches.</p>}
      <p className="ui-note" role="status">{said || 'Up to three stay pinned under the card. A model you add in the Hub shows up here by itself.'}</p>
    </Popover>)}
  </div>;
}
