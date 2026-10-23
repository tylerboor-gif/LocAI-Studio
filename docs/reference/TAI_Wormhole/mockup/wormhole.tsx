/* TAI wormhole mockup — destination moves carried by TAI.
 * Real components: TaiScene (handoff dive, compact orb), Living Surface + AppBackdrop, V4 horizon + dock ring.
 * New: components/tai/wormhole (overlay + director). Simulated: page content, intent parsing, load times. */
import { StrictMode, useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiScene } from '../src/components/tai/taiScene';
import { TAI_CLUSTERS, TAI_BASE_COLOR, type TaiClusterId } from '../src/components/tai/taiModel';
import { AppBackdrop } from '../src/components/AppBackdrop';
import { SurfaceField } from '../src/surface/SurfaceField';
import { initTier } from '../src/surface/tier';
import { attachPointerBus } from '../src/surface/pointerBus';
import { emitImpulse, IMPULSE_NAV } from '../src/surface/impulses';
import { horizon, HORIZON_DEFAULTS, setHorizonBoost, horizonDebug } from '../src/components/tai/horizon/horizonBus';
(window as unknown as Record<string, unknown>).__hz = horizonDebug;
import { mountHorizonCanvas } from '../src/components/tai/horizon/horizonCanvas';
import { DockRing } from '../src/components/tai/horizon/dockRing';
import { runWormhole, wormholeBusy, type RGB, type Tempo, type WormholeStyle } from '../src/components/tai/wormhole/wormhole';
import '../src/styles/00-tokens.css'; import '../src/styles/09-backdrop.css'; import '../src/styles/10-surface.css';
import '../src/styles/11-glass.css'; import '../src/styles/60-v6835-horizon.css'; import './wormhole.css';

initTier(); attachPointerBus();

type PageId = 'testlab' | 'generate' | 'interact' | 'projects' | 'compare' | 'roundtable' | 'hub';
interface Dest { id: PageId; label: string; cluster: TaiClusterId | null; color: RGB; providers?: string[]; blurb: string; panes: string[] }
const C = (id: TaiClusterId) => TAI_CLUSTERS.find(c => c.id === id)!.color as RGB;
const DESTS: Dest[] = [
  { id: 'generate', label: 'Generate', cluster: 'generate', color: C('generate'), providers: ['xAI', 'OpenAI', 'Gemini', 'Seedance'], blurb: 'Images, video and edits.', panes: ['Prompt', 'Recent renders', 'Settings'] },
  { id: 'interact', label: 'Interact', cluster: 'interact', color: C('interact'), providers: ['Claude', 'GPT', 'Grok', 'Gemini'], blurb: 'Chat with tools and search.', panes: ['Conversation', 'Sources'] },
  { id: 'projects', label: 'Projects', cluster: 'projects', color: C('projects'), blurb: 'Sources, memory and files.', panes: ['Projects', 'Files', 'Memory'] },
  { id: 'compare', label: 'Compare', cluster: 'collaborate', color: C('collaborate'), blurb: 'Same prompt, side by side.', panes: ['Model A', 'Model B', 'Judge'] },
  { id: 'roundtable', label: 'Roundtable', cluster: 'collaborate', color: C('collaborate'), blurb: 'Panelists, judge and reconciler.', panes: ['Panel', 'Transcript'] },
  { id: 'hub', label: 'Hub', cluster: 'hub', color: C('hub'), providers: ['Mission Control', 'Work Queue', 'Test Lab'], blurb: 'Lead, implementer and reviewer.', panes: ['Mission Control', 'Work Queue', 'Ledger'] },
];
const TESTLAB: Dest = { id: 'testlab', label: 'Test Lab', cluster: 'projects', color: TAI_BASE_COLOR as RGB, blurb: '', panes: [] };
const destOf = (id: PageId) => (id === 'testlab' ? TESTLAB : DESTS.find(d => d.id === id)!);

/* Simulated intent: a keyword match, clearly not production intelligence. */
function parseDest(text: string): Dest | null {
  const t = text.toLowerCase();
  if (/test ?lab|stage|big tai|back to tai|expand/.test(t)) return TESTLAB;
  return DESTS.find(d => t.includes(d.id) || t.includes(d.label.toLowerCase()) || (d.id === 'generate' && /image|video|render/.test(t))) ?? null;
}

/* ── TAI placement: one host, three homes (stage, centre, dock), TaiCompanion's FLIP pattern ── */
type Place = 'stage' | 'center' | 'dock';
const host = document.createElement('div'); host.className = 'wh-tai';
const tai = { scene: null as TaiScene | null, place: 'stage' as Place, containers: {} as Partial<Record<Place, HTMLElement | null>>, reduced: false };
function moveTai(to: Place): Promise<void> {
  const c = tai.containers[to];
  if (!c) return Promise.resolve();
  const first = host.isConnected ? host.getBoundingClientRect() : null;
  if (host.parentElement !== c) c.prepend(host);
  tai.place = to;
  host.dataset.place = to;
  tai.scene?.setCompact(to === 'dock'); tai.scene?.resize();
  const last = host.getBoundingClientRect();
  publishHorizon();
  if (!first || !last.width || tai.reduced || (first.left === last.left && first.width === last.width)) return Promise.resolve();
  const a = host.animate([
    { transform: `translate(${first.left - last.left}px, ${first.top - last.top}px) scale(${first.width / last.width}, ${first.height / last.height})`, transformOrigin: 'top left' },
    { transform: 'none', transformOrigin: 'top left' },
  ], { duration: 560, easing: 'cubic-bezier(.2,.8,.2,1)' });
  horizon.trackTransition(a);
  return a.finished.then(() => undefined, () => undefined);
}
let moving = false;
function publishHorizon() {
  // During a move the horizon stays ON around TAI wherever he is — the wormhole grows out of it.
  horizon.publish({ mode: moving || tai.place === 'stage' || tai.place === 'center' ? 'full' : 'minimized' });
}
const shellFraction = () => (tai.place === 'dock' ? 0.42 : 0.38);

function App() {
  const [page, setPage] = useState<PageId>('testlab');
  const [provider, setProvider] = useState<Record<string, string>>({});
  const [topTempo, setTopTempo] = useState<Tempo>('quick');
  const [loadMs, setLoadMs] = useState(400);
  const [simReduced, setSimReduced] = useState(false);
  const [darkness, setDarkness] = useState(HORIZON_DEFAULTS.darkness);
  const [style, setStyle] = useState<WormholeStyle>('eclipse');
  const styleRef = useRef(style); styleRef.current = style;
  const darkRef = useRef(darkness); darkRef.current = darkness;
  const [phase, setPhase] = useState('idle');
  const [composerOpen, setComposerOpen] = useState(false);
  const [miniText, setMiniText] = useState('');
  const [stageText, setStageText] = useState('');
  const [note, setNote] = useState('');
  const contentRef = useRef<HTMLDivElement>(null);
  const centerRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const loadRef = useRef(loadMs); loadRef.current = loadMs;
  const reducedRef = useRef(false);
  const mqReduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  reducedRef.current = simReduced || mqReduced; tai.reduced = reducedRef.current;
  const pageRef = useRef(page); pageRef.current = page;

  // TaiScene once, horizon once.
  useEffect(() => {
    tai.containers.center = centerRef.current; tai.containers.dock = dockRef.current;
    const scene = new TaiScene(host, { quality: 'balanced', reducedMotion: reducedRef.current, volatility: 0.55, compact: false, adaptive: true });
    tai.scene = scene; scene.setActive(true);
    const det = horizon.attach({
      anchor: () => { if (!host.isConnected) return null; const r = host.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, radius: shellFraction() * Math.min(r.width, r.height) }; },
      stage: () => { const el = stageRef.current; if (moving || !el?.isConnected || tai.place !== 'stage') return null; const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; },
    });
    horizon.publish({ dark: matchMedia('(prefers-color-scheme: dark)').matches, settings: { ...HORIZON_DEFAULTS } });
    const hz = mountHorizonCanvas();
    const ring = dockRef.current ? new DockRing(dockRef.current) : null;
    const inv = () => { horizon.invalidate(); scene.resize(); };
    addEventListener('resize', inv);
    return () => { removeEventListener('resize', inv); ring?.dispose(); hz?.dispose(); det(); scene.dispose(); tai.scene = null; };
  }, []);
  useEffect(() => { tai.scene?.setReducedMotion(reducedRef.current); horizon.publish({ reduced: reducedRef.current }); }, [simReduced]);
  useEffect(() => { horizon.publish({ settings: { darkness } }); }, [darkness]);

  // Stage slot mounts with the Test Lab page; TAI sits there whenever Test Lab is open and nothing is moving.
  const stageSlot = useCallback((el: HTMLDivElement | null) => {
    stageRef.current = el; tai.containers.stage = el;
    if (el && !moving && tai.place !== 'center') void moveTai('stage');
  }, []);
  useEffect(() => { if (page !== 'testlab' && !moving && tai.place === 'stage') void moveTai('dock'); }, [page]);

  const go = useCallback(async (dest: Dest, opts: { tempo: Tempo; lift: boolean; via: string }) => {
    if (wormholeBusy() || !contentRef.current) return;
    if (dest.id === pageRef.current) { setNote(`Already in ${dest.label}.`); return; }
    const src = destOf(pageRef.current);
    moving = true; publishHorizon(); setComposerOpen(false); setNote('');
    let readyAt = 0;
    await runWormhole({
      content: contentRef.current, src: src.color, dst: dest.color, horizon: { boost: setHorizonBoost },
      tempo: opts.tempo, reduced: reducedRef.current, lift: opts.lift, darkness: darkRef.current, style: styleRef.current,
      dark: matchMedia('(prefers-color-scheme: dark)').matches,
      tai: {
        geometry: () => { const r = host.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, rh: shellFraction() * Math.min(r.width, r.height) * 1.22 }; },
        liftToStage: () => moveTai('center'),
        land: () => { moving = false; return moveTai(dest.id === 'testlab' ? 'stage' : 'dock'); },
        handoff: () => { if (dest.cluster) tai.scene?.react({ kind: 'handoff', cluster: dest.cluster }); },
        pulse: () => tai.scene?.react({ kind: 'pulse', cluster: dest.cluster, strength: 0.7 }),
        raise: on => { document.body.classList.toggle('wh-active', on); },
      },
      swap: () => { readyAt = performance.now() + loadRef.current; setPage(dest.id); },
      ready: () => new Promise(res => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(() => res())), Math.max(0, readyAt - performance.now()))),
      landed: (x, y) => emitImpulse(x, y, opts.tempo === 'quick' ? 0.6 : 1, IMPULSE_NAV),
      onPhase: p => setPhase(p === 'done' ? 'idle' : p),
    });
    moving = false; publishHorizon();
  }, []);

  const hop = useCallback(async (dest: Dest, prov: string) => {
    if (wormholeBusy() || provider[dest.id] === prov) return;
    // Provider spots inside a space: a short hop, no dive. The tunnel opens from wherever TAI is.
    if (!contentRef.current) return;
    moving = true; publishHorizon();
    await runWormhole({
      content: contentRef.current, src: dest.color, dst: dest.color, horizon: { boost: setHorizonBoost }, tempo: 'quick', reduced: reducedRef.current, lift: false, darkness: darkRef.current, style: styleRef.current,
      dark: matchMedia('(prefers-color-scheme: dark)').matches,
      tai: {
        geometry: () => { const r = host.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, rh: shellFraction() * Math.min(r.width, r.height) * 1.22 }; },
        liftToStage: async () => {}, land: async () => { moving = false; },
        handoff: () => {}, pulse: () => tai.scene?.react({ kind: 'pulse', cluster: dest.cluster, strength: 0.7 }),
        raise: on => { document.body.classList.toggle('wh-active', on); },
      },
      swap: () => setProvider(p => ({ ...p, [dest.id]: prov })),
      ready: () => new Promise(res => setTimeout(res, Math.min(loadRef.current, 250))),
      landed: (x, y) => emitImpulse(x, y, 0.6, IMPULSE_NAV),
      onPhase: p => setPhase(p === 'done' ? 'idle' : p),
    });
    moving = false; publishHorizon();
  }, [provider]);

  const submitMini = () => {
    const d = parseDest(miniText);
    if (!d) { setNote('Mini TAI: try a destination name, like “take me to the Hub”.'); return; }
    setMiniText('');
    void go(d, { tempo: 'cinematic', lift: true, via: 'mini composer' });
  };
  const submitStage = (d: Dest | null) => {
    if (!d) { setNote('TAI: name a destination, like “open Generate”.'); return; }
    setStageText('');
    void go(d, { tempo: 'cinematic', lift: true, via: 'stage composer' });
  };

  const cur = destOf(page);
  return (
    <div className="app-shell" data-space="hub">
      <div className="wh-content" ref={contentRef}>
        <header className="wh-top">
          <span className="wh-brand"><b>LocAI</b> Studio</span>
          <nav aria-label="Spaces">
            {[...DESTS, TESTLAB].map(d => (
              <button key={d.id} type="button" className={page === d.id ? 'on' : ''} aria-current={page === d.id ? 'page' : undefined}
                onClick={() => void go(d, { tempo: topTempo, lift: topTempo === 'cinematic', via: 'topbar' })}>
                <i style={{ background: `rgb(${d.color.map(v => Math.round(v * 255)).join(',')})` }} />{d.label}
              </button>
            ))}
          </nav>
        </header>
        {page === 'testlab' ? (
          <main className="wh-testlab">
            <div className="wh-stage" ref={stageSlot} />
            <form className="wh-stage-composer" onSubmit={e => { e.preventDefault(); submitStage(parseDest(stageText)); }}>
              <input value={stageText} onChange={e => setStageText(e.target.value)} placeholder="Ask TAI — “take me to Generate”" aria-label="Ask TAI" />
              <div className="wh-chips">
                {DESTS.map(d => <button key={d.id} type="button" onClick={() => submitStage(d)}>{d.label}</button>)}
              </div>
            </form>
          </main>
        ) : (
          <main className="wh-page" style={{ ['--tint' as string]: `rgb(${cur.color.map(v => Math.round(v * 255)).join(',')})` }}>
            <h1>{cur.label}</h1>
            <p>{cur.blurb}</p>
            {cur.providers && (
              <div className="wh-providers" role="tablist" aria-label={`${cur.label} providers`}>
                {cur.providers.map((p, i) => {
                  const on = (provider[cur.id] ?? cur.providers![0]) === p;
                  return <button key={p} role="tab" aria-selected={on} className={on ? 'on' : ''} onClick={() => void hop(cur, p)} data-i={i}>{p}</button>;
                })}
              </div>
            )}
            <div className="wh-panes">
              {cur.panes.map((t, i) => (
                <section key={t} className="wh-pane">
                  <h2>{t}{cur.providers && i === 0 ? ` · ${provider[cur.id] ?? cur.providers[0]}` : ''}</h2>
                  {[0.9, 0.72, 0.84, 0.6, 0.78].slice(0, 3 + (i % 3)).map((w, k) => <span key={k} className="wh-line" style={{ width: `${w * 100}%` }} />)}
                </section>
              ))}
            </div>
          </main>
        )}
      </div>

      {/* TAI's centre stage for moves (above the wormhole while one runs). */}
      <div className="wh-center" ref={centerRef} aria-hidden="true" />

      {/* Mini TAI + his composer slideout. */}
      <div className={`wh-dock${page === 'testlab' ? ' empty' : ''}`}>
        <div className={`wh-mini-composer${composerOpen ? ' open' : ''}`} aria-hidden={!composerOpen}>
          <form onSubmit={e => { e.preventDefault(); submitMini(); }}>
            <input value={miniText} onChange={e => setMiniText(e.target.value)} placeholder="Ask TAI…" aria-label="Ask mini TAI" tabIndex={composerOpen ? 0 : -1} />
          </form>
          <div className="wh-chips">
            <button type="button" tabIndex={composerOpen ? 0 : -1} onClick={() => { setMiniText(''); void go(TESTLAB, { tempo: 'cinematic', lift: true, via: 'mini composer' }); }}>Back to the big stage</button>
            {DESTS.filter(d => d.id !== page).slice(0, 3).map(d => (
              <button key={d.id} type="button" tabIndex={composerOpen ? 0 : -1} onClick={() => { setMiniText(''); void go(d, { tempo: 'cinematic', lift: true, via: 'mini composer' }); }}>Take me to {d.label}</button>
            ))}
          </div>
        </div>
        <div className="wh-dock-orb" ref={dockRef} onDoubleClick={() => void go(TESTLAB, { tempo: 'cinematic', lift: true, via: 'dock' })} title="Double-click to bring TAI back to his stage" />
        <div className="wh-dock-actions">
          <button type="button" className="wh-dock-btn" aria-expanded={composerOpen} onClick={() => setComposerOpen(o => !o)}>{composerOpen ? 'Close' : 'Ask TAI'}</button>
          <button type="button" className="wh-dock-btn" onClick={() => void go(TESTLAB, { tempo: 'cinematic', lift: true, via: 'dock' })}>Back to stage</button>
        </div>
      </div>

      <aside className="wh-tools" aria-label="Prototype tools">
        <p className="wh-tools-title">Prototype tools <span>not LocAI UI</span></p>
        <label>Style
          <span className="wh-seg">{(['eclipse', 'tunnel'] as WormholeStyle[]).map(t => <button key={t} type="button" className={style === t ? 'on' : ''} onClick={() => setStyle(t)}>{t === 'eclipse' ? 'Eclipse' : 'Tunnel'}</button>)}</span>
        </label>
        <label>Topbar moves
          <span className="wh-seg">{(['quick', 'cinematic'] as Tempo[]).map(t => <button key={t} type="button" className={topTempo === t ? 'on' : ''} onClick={() => setTopTempo(t)}>{t === 'quick' ? 'Quick' : 'Cinematic'}</button>)}</span>
        </label>
        <label>Destination load time <output>{loadMs} ms</output>
          <input type="range" min={0} max={3000} step={50} value={loadMs} onChange={e => setLoadMs(+e.target.value)} />
        </label>
        <label>Horizon darkness <output>{Math.round(darkness * 100)}%</output>
          <input type="range" min={0} max={100} step={1} value={Math.round(darkness * 100)} onChange={e => setDarkness(+e.target.value / 100)} aria-valuetext={`${Math.round(darkness * 100)} percent`} />
        </label>
        <label className="wh-check"><input type="checkbox" checked={simReduced} onChange={e => setSimReduced(e.target.checked)} /> Simulate reduced motion</label>
        <p className="wh-phase" role="status">{phase === 'idle' ? (note || 'Topbar and provider tabs hop. Asking TAI — either composer, or Back to stage — uses the cinematic move.') : phase === 'waiting' ? 'Arriving… (destination still loading)' : `Move: ${phase}`}</p>
      </aside>

      <AppBackdrop />
      <SurfaceField />
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
