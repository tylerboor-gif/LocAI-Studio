// ── FastModeControl.tsx (v6.8.8.12 session 2A, Gate A2) — fast mode for one exact model: a switch with its price, or why there is none ──
// The same control on a Hub seat, in Interact's rail and under TIA's paid brain. It can be switched on only where fastMode.ts says
// this model has it; elsewhere it says why in a line, and nothing is sent. Providers with no such thing at all show nothing.
import { Toggle } from './ui';
import { fastModeOf } from '../utils/fastMode';

const HAS_ONE: ReadonlySet<string> = new Set(['anthropic', 'claude', 'openai', 'gpt', 'gemini', 'xai']);
export function FastModeControl({ provider, model, on, onChange, disabled, row = false }: { provider: string; model: string; on: boolean; onChange: (on: boolean) => void; disabled?: boolean; /** a Hub seat's row: its label in the first column */ row?: boolean }) {
  if (!HAS_ONE.has(provider) || !model) return null;
  const a = fastModeOf(provider, model), name = a.offered ? a.offer.name : provider === 'gemini' || provider === 'xai' ? 'Priority' : 'Fast mode';
  const note = a.offered ? a.line : a.reason;
  if (row) return (
    <div className="hub-ctl-row" data-fast-mode={a.offered ? (on ? 'on' : 'off') : 'none'}>
      <span className="hub-ctl-label">{name}</span>
      {a.offered ? <span className="fast-mode-line"><Toggle label={name} checked={on} disabled={disabled} onChange={onChange} /><span className="hub-fine">{note}</span></span>
        : <span className="hub-ctl-state is-off" title={note} data-control-state="off">Not on this model</span>}
    </div>
  );
  return (
    <div className="fast-mode" data-fast-mode={a.offered ? (on ? 'on' : 'off') : 'none'}>
      <Toggle label={name} showLabel checked={a.offered && on} disabled={disabled || !a.offered} onChange={onChange} />
      <p className="ui-note" data-fast-mode-note>{note}</p>
    </div>
  );
}
