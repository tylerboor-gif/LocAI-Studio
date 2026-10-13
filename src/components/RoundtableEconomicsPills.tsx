import { placeOwnerPopover, workspaceViewport, observeWorkspaceLayout } from '../utils/popoverPlacement';
import { useId, useState, useRef, useLayoutEffect } from 'react';
import type { RoundtableEconomics } from '../utils/roundtableAdmission';

/* ── v6.8.2 Lane I — ROUNDTABLE COMPOSER ECONOMICS AS PILLS ───────────────────
   v6.8.1 put a full accounting sentence in the composer chrome on every turn.
   Now: one compact known-estimate pill (detail on hover/focus) and — only when a
   configured seat has genuinely Unknown BASE text pricing — one
   "Allow Unknown Price Seats" pill whose hover/focus lists exactly those seats.
   Unknown is never shown as $0. Hosted-tool permission is a SEPARATE control in
   the detail popover; the Unknown-seat pill never authorizes tools. */
export function RoundtableEconomicsPills({ econ, ceilingUsd, allowUnknown, allowTools, onAllowUnknown, onAllowTools, detail, seatLines }: {
  econ: RoundtableEconomics; ceilingUsd: number; allowUnknown: boolean; allowTools: boolean;
  onAllowUnknown: (v: boolean) => void; onAllowTools: (v: boolean) => void; detail: string; seatLines: string[];
}) {
  const [open, setOpen] = useState<'estimate' | 'unknown' | null>(null);
  const estimateId = useId(), unknownId = useId();
  const root=useRef<HTMLSpanElement>(null);
  const [placement,setPlacement]=useState<React.CSSProperties>({});
  useLayoutEffect(()=>{
    if(!open)return;
    const place=()=>{const trigger=root.current?.querySelector(open==='estimate'?'[data-roundtable-estimate]':'[data-allow-unknown-seats]');const panel=root.current?.querySelector('.locai-popover:not([hidden])');if(!trigger||!panel)return;setPlacement({...placeOwnerPopover(trigger.getBoundingClientRect(),panel.scrollHeight||panel.getBoundingClientRect().height,workspaceViewport(root.current),'standard'),position:'fixed',bottom:'auto'});};
    const outside=(e:Event)=>{if(!root.current?.contains(e.target as Node))setOpen(null);};
    const stopLayout = observeWorkspaceLayout(root.current,place);place();window.addEventListener('resize',place);window.addEventListener('scroll',place,true);document.addEventListener('pointerdown',outside);
    return()=>{stopLayout();window.removeEventListener('resize',place);window.removeEventListener('scroll',place,true);document.removeEventListener('pointerdown',outside);};
  },[open]);
  const strict = ceilingUsd > 0;
  const toggle = (which: 'estimate' | 'unknown') => setOpen(o => (o === which ? null : which));
  const closeOnEscape = (e: React.KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(null); } };
  return (
    <span ref={root} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setOpen(null);}} className="rt-econ-pills" data-roundtable-economics onKeyDown={closeOnEscape}>
      <span className="rt-econ-anchor" onMouseEnter={() => setOpen('estimate')} onMouseLeave={() => setOpen(o => (o === 'estimate' ? null : o))}>
        <button type="button" className="locai-pill" data-roundtable-estimate aria-describedby={open === 'estimate' ? estimateId : undefined}
          aria-expanded={open === 'estimate'} onClick={() => toggle('estimate')} onFocus={() => setOpen('estimate')}>
          ≈ ${econ.likelyUsd.toFixed(2)} · ≤ ${econ.knownUsd.toFixed(2)} known{econ.unknownSeats.length ? ' + Unknown' : ''}
        </button>
        {open === 'estimate' && (
          <span role="dialog" aria-label="Roundtable spend estimate" id={estimateId} className="locai-popover" style={placement} data-popover-size="standard">
            <span>{detail}</span>
            {strict && econ.hostedToolSeats > 0 && (
              <label className="rt-econ-tool-policy">
                <input type="checkbox" data-allow-unresolved-tools checked={allowTools} onChange={e => onAllowTools(e.target.checked)} />
                Send hosted tools with unresolved prices (separate from Unknown-price seats; invoked exposure is recorded as unresolved)
              </label>
            )}
          </span>
        )}
      </span>
      {econ.unknownSeats.length > 0 && (
        <span className="rt-econ-anchor" onMouseEnter={() => setOpen('unknown')} onMouseLeave={() => setOpen(o => (o === 'unknown' ? null : o))}>
          <button type="button" className={`locai-pill${allowUnknown ? ' on' : ''}`} data-allow-unknown-seats aria-pressed={allowUnknown}
            aria-describedby={unknownId} onFocus={() => setOpen('unknown')} onBlur={() => setOpen(o => (o === 'unknown' ? null : o))}
            onClick={() => onAllowUnknown(!allowUnknown)}>
            Allow Unknown Price Seats
          </button>
          <span role="tooltip" id={unknownId} className="locai-popover" style={placement} data-popover-size="standard" hidden={open !== 'unknown'} data-unknown-seat-list>
            <strong>Unknown-price seats</strong>
            <ul>{seatLines.map(l => <li key={l}>{l}</li>)}</ul>
            <small>{allowUnknown ? 'These seats run; their spend is recorded as unresolved.' : 'These seats are skipped; known-price seats still run.'} Hosted tools are not authorized by this pill.</small>
          </span>
        </span>
      )}
    </span>
  );
}
