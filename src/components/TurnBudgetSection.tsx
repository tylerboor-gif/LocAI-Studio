// ── components/TurnBudgetSection.tsx (v5.5.0.2) ──────────────────────────────
//
// ⚠️ ONE TURN-BUDGET CONTROL, SHARED BY EVERY SURFACE THAT SPENDS MONEY.
//
// Chat has had this shape since v5.3.0. Projects got a pair of sliders invented
// in v5.5.0.1 — capped at 12, in the wrong place, and not the same thing at all.
// Two components doing one job drift, and this one governs money, so it is a
// component rather than a pattern to copy.
//
// ROUNDS AND DOLLARS ARE BOTH KEPT, ON PURPOSE. They stop different failures: a
// loop and an expense. A cheap infinite loop is still a bug and an expensive
// single call is still expensive, so neither subsumes the other. Whichever comes
// first ends the turn, and the copy says so rather than leaving it to be
// inferred.
//
// There is deliberately NO max-token control here. It cuts an answer mid
// sentence, which reads as the model failing, and the request still sends a max
// computed from the model's own maximum — Anthropic requires one. The bound that
// protects you is the money, not the length.

import { useState } from 'react';
import { memoryReadBudget, setMemoryReadBudget } from '../utils/memoryTool';

export function TurnBudgetSection({
  toolRounds, turnCeiling, defaultRounds, accent, onChange,
}: {
  toolRounds?: number;
  turnCeiling?: number;
  defaultRounds: number;
  accent?: string;
  onChange: (patch: { toolRounds?: number; turnCeiling?: number }) => void;
}) {
  const rounds = toolRounds ?? defaultRounds;
  const ceiling = turnCeiling ?? 0;
  /* v5.5.1 — the memory read budget. One setting for every surface (it is a
     property of the store, not of a chat), so it lives in storage rather than
     in this rail's state. Bodies draw on it; the manifest is exempt from this
     local character budget, not from model tokenization/API billing. */
  const [readBudget, setReadBudgetState] = useState<number>(memoryReadBudget);
  return (
    <div style={{
      padding: '9px 11px', borderRadius: 'var(--radius)', marginBottom: 8,
      background: 'var(--bg3)', border: '1px solid var(--border)',
    }}>
      <div style={{ fontWeight: 600, fontSize: 10.5, marginBottom: 6 }}>Budget for one turn</div>

      <label className="turn-budget-row">
        <span style={{ fontSize: 10, color: 'var(--text-dim)' }}>Tool rounds</span>
        <input
          type="range" min={1} max={40} step={1}
          value={rounds}
          onChange={e => onChange({ toolRounds: Number(e.target.value) })}
          style={{ accentColor: accent ?? 'var(--accent)' }}
        />
        <span style={{ fontSize: 10, fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>
          {rounds}
        </span>
      </label>

      <label className="turn-budget-row">
        <span style={{ fontSize: 10, color: 'var(--text-dim)' }}>Stop at</span>
        <input
          type="number" min={0} step={0.05}
          value={ceiling}
          onChange={e => onChange({ turnCeiling: Math.max(0, Number(e.target.value) || 0) })}
          style={{ fontSize: 10.5, padding: '3px 6px' }}
        />
        <span style={{ fontSize: 9.5, color: 'var(--text-dimmer)' }}>
          {ceiling ? 'dollars, then the turn stops' : '0 = no ceiling'}
        </span>
      </label>

      <label className="turn-budget-row">
        <span style={{ fontSize: 10, color: 'var(--text-dim)' }}>Memory read cap</span>
        <input
          type="range" min={2000} max={120000} step={2000}
          value={readBudget}
          onChange={e => { const v = Number(e.target.value); setReadBudgetState(v); setMemoryReadBudget(v); }}
          style={{ accentColor: accent ?? 'var(--accent)' }}
          title="Characters one memory read may return before it is clipped and told to use view_range or search. Applies everywhere."
        />
        <span style={{ fontSize: 10, fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>
          {Math.round(readBudget / 1000)}k chars
        </span>
      </label>
      <div style={{ fontSize: 9.5, color: 'var(--text-dimmer)', marginTop: 3, lineHeight: 1.4 }}>
        Memory read cap applies only to a single memory entry read. Project sources and conversations are read 60,000 characters per call.
      </div>

      <div style={{ fontSize: 9.5, color: 'var(--text-dimmer)', marginTop: 5, lineHeight: 1.45 }}>
        Whichever comes first ends the turn. The ceiling stops the NEXT round, not
        the one in flight &mdash; tokens already spent are spent.
      </div>
    </div>
  );
}
