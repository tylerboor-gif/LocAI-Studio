/* ── NewModelsIndicator (v6.8.7.2 Gate 6, D12) — the top-bar pill ─────────────────────────────────────────────────────────
   Counts only models that are genuinely new since Ty last looked. Its popover is short: the newest five and one button
   that opens Hub › Squad › New models, where the whole path (facts, wiring, proof) lives. Nothing here changes support. */
import { useEffect, useRef, useState } from 'react';
import { OPEN_NEW_MODELS_EVENT, freshDiscoveries, subscribeDiscoveries, acknowledgeDiscoveries, type DiscoveredModel } from '../utils/modelDiscovery';
import { providerName } from '../utils/providerNames';
import { Button } from './ui';

const SHOWN = 5;
const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };

export function NewModelsIndicator({ onOpen }: { onOpen: () => void }) {
  const [items, setItems] = useState<DiscoveredModel[]>(() => freshDiscoveries());
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const count = useRef(0); count.current = items.length;
  const closePop = () => { if (count.current) acknowledgeDiscoveries(); setOpen(false); };
  useEffect(() => subscribeDiscoveries(() => setItems(freshDiscoveries())), []);
  useEffect(() => { const show = () => { setItems(freshDiscoveries()); setOpen(true); }; window.addEventListener(OPEN_NEW_MODELS_EVENT, show); return () => window.removeEventListener(OPEN_NEW_MODELS_EVENT, show); }, []);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) closePop(); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [open]);
  if (!items.length && !open) return null;
  const newest = items.slice(0, SHOWN);
  const more = items.length - newest.length;
  return (
    <div className="nm-wrap" ref={ref} data-new-models>
      <button type="button" className="ticket-pill nm-pill" aria-expanded={open} aria-haspopup="dialog" onClick={() => (open ? closePop() : setOpen(true))}
        title={`${items.length} new model${items.length === 1 ? '' : 's'} since you last looked`}>
        <span className="nm-dot" aria-hidden /><span className="ticket-pill-label">New models</span><span className="nm-count">{items.length}</span>
      </button>
      {open && (
        <div className="nm-pop" role="dialog" aria-label="New models">
          <div className="nm-head" data-nm-head><b>New since you last looked</b></div>
          <ul className="nm-list" data-nm-newest>
            {newest.map(d => (
              <li key={`${d.provider}:${d.model}`} className="nm-popover-row" data-discovery={`${d.provider}:${d.model}`}>
                <b title={d.model}>{d.model}</b>
                <span className="hub-fine">{providerName(d.provider)} · {ago(d.firstSeenAt)}</span>
              </li>
            ))}
          </ul>
          {more > 0 && <p className="hub-fine" data-nm-more>and {more} more in New models</p>}
          <Button variant="primary" data-open-new-models onClick={() => { closePop(); onOpen(); }}>Open New models</Button>
        </div>
      )}
    </div>
  );
}
