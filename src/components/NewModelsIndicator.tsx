/* ── NewModelsIndicator (v6.8.7.2 Gate 6, D12) — the top-bar pill ─────────────────────────────────────────────────────────
   Counts only models that are genuinely new since Ty last looked. Its popover is short: the newest five and one button
   that opens Hub › Squad › New models, where the whole path (facts, wiring, proof) lives. Nothing here changes support.
   v6.8.7.5 Gate 10 item 2 — the pill stays in the top bar. With nothing new it is quiet: no dot, no count, and it says when
   the model lists were last read (modelCheck.ts). Its popover then says nothing is new and still opens New models. */
import { useEffect, useRef, useState } from 'react';
import { OPEN_NEW_MODELS_EVENT, freshDiscoveries, subscribeDiscoveries, acknowledgeDiscoveries, type DiscoveredModel } from '../utils/modelDiscovery';
import { providerName } from '../utils/providerNames';
import { lastModelCheckAt, failedModelChecks, unlistedModelChecks, subscribeModelCheck } from '../utils/modelCheck';
import { Button } from './ui';

const SHOWN = 5;
const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };

export function NewModelsIndicator({ onOpen }: { onOpen: () => void }) {
  const [items, setItems] = useState<DiscoveredModel[]>(() => freshDiscoveries());
  const [open, setOpen] = useState(false);
  const [, setTick] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const count = useRef(0); count.current = items.length;
  const closePop = () => { if (count.current) acknowledgeDiscoveries(); setOpen(false); };
  useEffect(() => subscribeDiscoveries(() => setItems(freshDiscoveries())), []);
  useEffect(() => subscribeModelCheck(() => setTick(t => t + 1)), []);
  useEffect(() => { const id = setInterval(() => setTick(t => t + 1), 60_000); return () => clearInterval(id); }, []);   // "12 min ago" keeps moving
  useEffect(() => { const show = () => { setItems(freshDiscoveries()); setOpen(true); }; window.addEventListener(OPEN_NEW_MODELS_EVENT, show); return () => window.removeEventListener(OPEN_NEW_MODELS_EVENT, show); }, []);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) closePop(); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [open]);
  const newest = items.slice(0, SHOWN);
  const more = items.length - newest.length;
  const quiet = items.length === 0;
  const checkedAt = lastModelCheckAt();
  const checked = checkedAt ? `checked ${ago(checkedAt)}` : 'not checked yet';
  const failed = failedModelChecks();
  const failedLine = failed.length ? `Could not read: ${failed.map(f => providerName(f.provider)).join(', ')}` : '';
  // v6.8.8.5 session 4 (Gate D): a provider that answered with no model list is said plainly, not counted as a failure.
  const unlisted = unlistedModelChecks();
  return (
    <div className="nm-wrap" ref={ref} data-new-models data-nm-quiet={quiet || undefined}>
      <button type="button" className={`ticket-pill nm-pill${quiet ? ' nm-pill--quiet' : ''}`} aria-expanded={open} aria-haspopup="dialog" onClick={() => (open ? closePop() : setOpen(true))}
        title={quiet ? `No new models since you last looked · model lists ${checked}${failedLine ? ` · ${failedLine}` : ''}` : `${items.length} new model${items.length === 1 ? '' : 's'} since you last looked · model lists ${checked}`}>
        {quiet
          ? <><span className="ticket-pill-label">Models</span><span className="nm-checked" data-nm-checked>{checked}</span></>
          : <><span className="nm-dot" aria-hidden /><span className="ticket-pill-label">New models</span><span className="nm-count">{items.length}</span></>}
      </button>
      {open && (
        <div className="nm-pop" role="dialog" aria-label="New models">
          <div className="nm-head" data-nm-head><b>{quiet ? 'Nothing new since you last looked' : 'New since you last looked'}</b>
            <span className="hub-fine" data-nm-last-check>Model lists {checked}{failedLine ? ` · ${failedLine}` : ''}</span>
            {unlisted.map(u => <span key={u.provider} className="hub-fine" data-nm-unlisted={u.provider}>{u.reason}.</span>)}</div>
          {!quiet && <ul className="nm-list" data-nm-newest>
            {newest.map(d => (
              <li key={`${d.provider}:${d.model}`} className="nm-popover-row" data-discovery={`${d.provider}:${d.model}`}>
                <b title={d.model}>{d.model}</b>
                <span className="hub-fine">{providerName(d.provider)} · {ago(d.firstSeenAt)}</span>
              </li>
            ))}
          </ul>}
          {more > 0 && <p className="hub-fine" data-nm-more>and {more} more in New models</p>}
          <Button variant="primary" data-open-new-models onClick={() => { closePop(); onOpen(); }}>Open New models</Button>
        </div>
      )}
    </div>
  );
}
