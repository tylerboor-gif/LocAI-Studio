/* ── LocaiSourceControl (v6.6.6.9 WS-B4/C) — quiet, reversible, visible ────────
   Off · Auto (LocAI + source intent) · Armed (this conversation). The receipt
   chip says when source evidence was actually used and from which snapshot. */
import type { LocaiSourceMode } from '../utils/repoIntel';

const LABEL: Record<LocaiSourceMode, string> = { off: 'Off', auto: 'Auto', armed: 'Armed' };
const TIP: Record<LocaiSourceMode, string> = {
  off: 'LocAI Source is off: the repository is never read.',
  auto: 'Reads LocAI source only when your message says "LocAI" and asks about implementation, a bug, behaviour, UI, pricing code…',
  armed: 'Armed for this conversation: read-only source tools are always available without repeating "LocAI".',
};

export function LocaiSourceControl({ mode, onChange, surface }: { mode: LocaiSourceMode; onChange: (m: LocaiSourceMode) => void; surface: string }) {
  return (
    <div className="locai-src" role="radiogroup" aria-label="LocAI Source" data-locai-source={surface} data-mode={mode} title={TIP[mode]}>
      <span className="locai-src-label">LocAI Source</span>
      {(['off', 'auto', 'armed'] as const).map(m => (
        <button key={m} type="button" role="radio" aria-checked={mode === m} className={mode === m ? 'on' : ''} data-locai-mode={m} onClick={() => onChange(m)} title={TIP[m]}>{LABEL[m]}</button>
      ))}
      <span className="locai-src-ro" aria-hidden>read only</span>
    </div>
  );
}

/** v6.6.6.9 reissue C4 — the receipt of the evidence THIS answer used: snapshot + refs (path:lines · symbol) + time. */
export function SourceReceiptChip({ receipt, refs }: { receipt?: string; refs?: import('../utils/memorySourceRefs').MemorySourceRef[] }) {
  if (!receipt) return null;
  const detail = (refs ?? []).slice(0, 12).map(r => `${r.path ?? r.sourceName ?? r.kind}${r.lineStart ? `:${r.lineStart}-${r.lineEnd}` : ''}${r.symbol ? ` · ${r.symbol}` : ''}${r.seat ? ` · requested by ${r.seat}` : ''}`).join('\n');
  const at = refs?.find(r => r.retrievedAt)?.retrievedAt;
  return <span className="locai-receipt" data-source-receipt data-source-refs={(refs ?? []).length} title={`This answer used read-only LocAI source evidence.${at ? ` Retrieved ${new Date(at).toLocaleString()}.` : ''}${detail ? `\n${detail}` : ''}`}>{receipt}</span>;
}
