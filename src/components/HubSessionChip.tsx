// ── HubSessionChip.tsx (v6.8.8.12 session 3, 0.2; Ty 12-23) — the top bar's "Hub session: $0.0188" ──
// Everything paid for in the Hub since LocAI opened (utils/hubSessionSpend.ts). Hovering says its parts in one line; a click opens
// the same parts as a short list.
import { useRef, useState, useSyncExternalStore } from 'react';
import { hubSessionSpendParts, hubSpendRows, hubSpendWords, hubUsd, subscribeHubSessionSpend } from '../utils/hubSessionSpend';
import { onShell, Popover } from './ui';

export function HubSessionChip({ tint }: { tint?: string }) {
  const spend = useSyncExternalStore(subscribeHubSessionSpend, hubSessionSpendParts, hubSessionSpendParts);
  const [open, setOpen] = useState(false), chip = useRef<HTMLButtonElement | null>(null);
  const close = () => { setOpen(false); chip.current?.focus?.(); };
  return (
    <>
      <button ref={chip} type="button" className="hub-session-chip" data-hub-session-chip aria-haspopup="dialog" aria-expanded={open} title={`${hubSpendWords(spend)}. Since LocAI opened.`} onClick={() => setOpen(true)}>
        <span className="bar-word">Hub session: </span><strong style={{ color: tint }} data-session-spend="hub">{hubUsd(spend.total)}</strong>
      </button>
      {open && onShell(
        <Popover title="Hub session" label="What the Hub has spent this session" meta={hubUsd(spend.total)} onClose={close} className="hub-session-popover" data-hub-session-parts>
          <dl className="hub-session-list">{hubSpendRows(spend).map(r => <div key={r.id} data-hub-spend={r.id}><dt>{r.label}</dt><dd>{hubUsd(r.usd)}</dd></div>)}</dl>
          {spend.unpriced > 0 && <p className="ui-note" data-hub-spend-unpriced>{spend.unpriced === 1 ? 'One call' : `${spend.unpriced} calls`} came back without a price, so the total may be more.</p>}
          <p className="ui-note">Paid calls made in the Hub since LocAI opened. The full record is in the Global Ledger.</p>
        </Popover>)}
    </>
  );
}
