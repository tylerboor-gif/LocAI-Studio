import {AccountSection} from './AccountSection';
/* ── Spend ledger chips ──────────────────────────────────────────────────────
 * Shared by every Account tab so the chips cannot drift in shape. What GOES IN
 * the chips is the caller's decision: xAI and the Roundtable show every provider;
 * GPT / Gemini / Kimi / Claude show only themselves.
 *
 * v5.2.0 — session and all-time are TWO ROWS, not one wrapping grid. A single
 * auto-fit list mixed the groups the moment the window was wide enough for
 * seven chips and not ten. The kicker names the row; the chips no longer have
 * to.
 */
import { formatCost } from '../utils/costs';
import type { ReactNode } from 'react';

export interface SpendChip {
  label: string;
  value: number;
  tint?: string;
  hint?: string;
  /** v5.5.0.3 — when present the chip can be SET by hand. The all-time tally
   *  is an estimate this browser keeps; after a migration or a lost profile the
   *  honest number is the one the user reads off the vendor's console. The
   *  callback must write storage AND state together — see App.tsx
   *  setLifetimeSpend — or the next paid turn overwrites the edit. */
  onSet?: (value: number) => void;
}

function Chip({ c }: { c: SpendChip }) {
  return (
    <div className="acct-stat" style={c.tint ? { borderLeft: `3px solid ${c.tint}` } : undefined}>
      <div className="acct-stat-label" style={c.tint ? { color: c.tint } : undefined}>{c.label}</div>
      <div className="acct-stat-value">{formatCost(c.value)}</div>
      {c.hint && <div className="acct-stat-hint">{c.hint}</div>}

    </div>
  );
}

function ChipRow({ kicker, chips }: { kicker: string; chips: SpendChip[] }) {
  if (chips.length === 0) return null;
  return (
    <div className="acct-ledger-block">
      <div className="acct-ledger-kicker">{kicker}</div>
      <div
        className="acct-stat-row"
        data-n={chips.length}
        style={{ ['--acct-n' as string]: chips.length }}
      >
        {chips.map(c => <Chip key={c.label} c={c} />)}
      </div>
    </div>
  );
}

export function SpendLedger({
  title = 'Spend ledger',
  subtitle,
  session,
  allTime,
  onReset,
  resetLabel = 'Reset ledger',
  footnote,
  children,
}: {
  title?: string;
  subtitle?: string;
  session: SpendChip[];
  allTime: SpendChip[];
  onReset?: () => void;
  resetLabel?: string;
  footnote?: string;
  children?: ReactNode;
}) {
  return (
    <AccountSection className="acct-span" title={title} summary={subtitle}>
      <ChipRow kicker="This session" chips={session} />
      <ChipRow kicker="Historical running tally" chips={allTime} />
      {children}
      {(footnote || onReset) && (
        <div className="acct-ledger-foot">
          {footnote && <span>{footnote}</span>}
          {onReset && (
            <button className="btn btn-ghost" style={{ fontSize: 10.5, padding: '2px 8px', flexShrink: 0 }} onClick={onReset}>
              {resetLabel}
            </button>
          )}
        </div>
      )}
    </AccountSection>
  );
}

export function AcctStat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="acct-stat">
      <div className="acct-stat-label">{label}</div>
      <div className="acct-stat-value">{value}</div>
      {hint && <div className="acct-stat-hint">{hint}</div>}
    </div>
  );
}
