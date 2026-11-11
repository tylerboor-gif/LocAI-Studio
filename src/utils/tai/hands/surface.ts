import type { ParkingTerms, PilotPage, PilotScenario } from './pilot';

export interface SurfaceProof { source: string; fingerprint: string; target: string; label: string }
export interface ParkingSurface {
  reset(page: PilotPage, terms: ParkingTerms, scenario: PilotScenario): void;
  observe(page: PilotPage, terms: ParkingTerms): SurfaceProof;
  validate(proof: SurfaceProof): void;
  advance(proof: SurfaceProof): void;
  clear(): void;
  confirm(id: string): void;
}
const LABELS: Record<PilotPage, string> = { search: 'Find parking', results: 'Choose this lot', options: 'Review booking', login: 'Owner sign-in handoff', captcha: 'Owner CAPTCHA handoff', payment: 'Submit dummy booking', confirmation: 'Dummy confirmation' };
export const PARKING_DOCUMENT = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>
html{font:16px system-ui;color-scheme:light dark}body{margin:20px;line-height:1.5}header{font-weight:700;border-bottom:2px solid;padding-bottom:12px}button{font:inherit;padding:12px;border-radius:8px;cursor:pointer}button[data-target]{outline:4px solid #b17f00;outline-offset:4px}dl{display:grid;grid-template-columns:minmax(80px,1fr) 3fr;gap:8px}dd{margin:0;overflow-wrap:anywhere}small{display:block}h1{font-size:1.4rem}button{max-width:100%}@media(max-width:400px){body{margin:12px}h1{font-size:1.15rem}dl{display:block}dt{font-size:.8rem;font-weight:700}dd{margin-bottom:10px}}
</style></head><body><header>SIMULATION · LocAI local parking</header><main aria-live="polite"></main></body></html>`;

const detailRows = (terms: ParkingTerms) => [['Lot', terms.lot], ['Arrival', terms.arrival], ['Departure', terms.departure], ['Timezone', terms.timezone], ['Vehicle', terms.vehicle], ['Options', terms.options.join(', ') || 'None'], ['Total', `${(terms.amountMinor / 100).toFixed(2)} ${terms.currency} (includes ${(terms.feesMinor / 100).toFixed(2)} fees)`], ['Terms', terms.materialTerms]];

/** Script-free local webpage. Automation reads and clicks its real DOM. No network or native transport. */
export function createDOMParkingSurface(doc: Document, onInvalidate?: () => void): ParkingSurface {
  const main = doc.querySelector('main')!;
  let current: SurfaceProof | null = null;
  let scenario: PilotScenario = 'standard';
  const clear = () => { current = null; main.querySelectorAll('[data-target]').forEach(e => e.removeAttribute('data-target')); };
  const fingerprint = () => { const clone = main.cloneNode(true) as HTMLElement; clone.querySelectorAll('[data-target]').forEach(e => e.removeAttribute('data-target')); return clone.outerHTML; };
  const page = () => main.getAttribute('data-page') as PilotPage;
  function render(next: PilotPage, terms: ParkingTerms) {
    clear(); main.replaceChildren(); main.dataset.page = next; main.dataset.terms = JSON.stringify(terms);
    const h = doc.createElement('h1'); h.textContent = LABELS[next]; main.append(h);
    const dl = doc.createElement('dl');
    for (const [label, value] of detailRows(terms)) {
      const dt = doc.createElement('dt'), dd = doc.createElement('dd'); dt.textContent = label; dd.textContent = value; dl.append(dt, dd);
    }
    main.append(dl);
    const note = doc.createElement('small'); note.textContent = 'Dummy data only. No account, credentials, reservation or payment.'; main.append(note);
    if (next === 'confirmation') return;
    const button = doc.createElement('button'); button.type = 'button'; button.id = 'parking-next'; button.textContent = LABELS[next];
    button.addEventListener('click', () => {
      const transitions: Partial<Record<PilotPage, PilotPage>> = { search: 'results', results: 'options', options: scenario === 'owner-handoff' ? 'login' : 'payment', login: 'captcha', captcha: 'payment', payment: 'confirmation' };
      render(transitions[next]!, terms);
    });
    main.append(button);
  }
  const geometry = () => { const r = main.querySelector('#parking-next')?.getBoundingClientRect?.(); return r ? [r.x, r.y, r.width, r.height].join(',') : ''; };
  const stamp = () => fingerprint() + '\n' + geometry();
  const Observer = doc.defaultView?.MutationObserver;
  if (Observer) new Observer(() => { if (current && stamp() !== current.fingerprint) clear(); }).observe(main, { subtree: true, childList: true, attributes: true, characterData: true });
  doc.addEventListener('scroll', () => { if (current && stamp() !== current.fingerprint) { clear(); onInvalidate?.(); } }, true);
  const validate = (proof: SurfaceProof) => {
    const button = main.querySelector<HTMLButtonElement>('#parking-next');
    if (proof.source !== 'about:srcdoc#locai-parking-simulation' || stamp() !== proof.fingerprint || button?.textContent !== proof.label || button.disabled || !button.isConnected) { clear(); throw new Error('Visible target changed. Observe again before dispatch.'); }
  };
  return {
    confirm(id) { if (page() !== 'confirmation') throw new Error('No visible confirmation page.'); const p = doc.createElement('p'); p.id = 'parking-confirmation'; p.textContent = `Simulated confirmation: ${id}`; main.querySelector('#parking-confirmation')?.remove(); main.append(p); },
    reset(next, terms, selected) { scenario = selected; render(next, terms); }, clear, validate,
    observe(expected, terms) {
      clear();
      if (page() !== expected || main.dataset.terms !== JSON.stringify(terms) || JSON.stringify([...main.querySelectorAll('dd')].map(e => e.textContent)) !== JSON.stringify(detailRows(terms).map(row => row[1]))) throw new Error('Visible local page differs from the task. Resume from a fresh view.');
      const button = main.querySelector<HTMLButtonElement>('#parking-next');
      const frame = doc.defaultView?.frameElement;
      if (frame && !frame.getClientRects().length) throw new Error('Visible simulation surface is hidden. Resume explicitly.');
      if (button) { button.scrollIntoView?.({ block: 'nearest' }); button.dataset.target = 'current'; }
      current = { source: 'about:srcdoc#locai-parking-simulation', fingerprint: stamp(), target: button?.id ?? '', label: button?.textContent ?? LABELS.confirmation };
      return current;
    },
    advance(proof) { validate(proof); current = null; main.querySelector<HTMLButtonElement>('#parking-next')!.click(); },
  };
}
