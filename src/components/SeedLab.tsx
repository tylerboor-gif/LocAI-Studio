import { Fragment, useMemo, useRef, useState } from 'react';
import {
  planGrid, stateForCell, describeCell, estimateMinutes, numericSweep,
  MAX_CELLS, type Axis, type GridPlan,
} from '../utils/seedLab';
import { GptTips } from './GptTips';

// ── Seed lab chassis (v3.9) ──────────────────────────────────────────────────
// One component, two backends. Forge and unComfy each hand over their own axis
// list, their own tips, and a runCell adapter; nothing in here knows which
// backend it is driving. Same contract as CloudImageStudio and ProjectWorkspace.
//
// The runner is STRICTLY SEQUENTIAL. A local GPU renders one image at a time,
// and firing a grid concurrently would either queue invisibly or thrash VRAM.
// One cell fails does not stop the run — a ten-minute grid should not be lost
// to one bad checkpoint.

export interface RunCellArgs {
  /** Backend UI state with this cell's axis values already applied */
  state: Record<string, unknown>;
  seed: number;
  prompt: string;
  negative: string;
  gridId: string;
  coordinate: string;
  signal: AbortSignal;
}

export interface RunCellResult {
  imageUri: string;
  entryId?: string;
}

interface Props {
  accent: string;
  /** Backend UI state to sweep from */
  baseState: Record<string, unknown>;
  axes: Axis[];
  prompt: string;
  onPromptChange: (v: string) => void;
  negative: string;
  onNegativeChange?: (v: string) => void;
  /** Hidden for Flux, which has no negative conditioning worth exposing */
  showNegative?: boolean;
  seed: number;
  seedLocked: boolean;
  onSeedChange: (seed: number, locked: boolean) => void;
  lastSeed?: number | null;
  /** Rough seconds per image, for the pre-flight estimate */
  secondsPerCell: number;
  runCell: (args: RunCellArgs) => Promise<RunCellResult>;
  onInterrupt?: () => void;
  connected: boolean;
  notConnectedNote: string;
  tips: React.ReactNode;
  /** Backend-specific starting points, applied to prompt + axes */
  presets: Array<{ name: string; note: string; xAxisId: string; yAxisId?: string }>;
}

const pill: React.CSSProperties = {
  fontSize: 12, padding: '6px 10px', borderRadius: 999,
  background: 'var(--bg3)', color: 'var(--text-dim)', border: 'none', maxWidth: 240,
};

function ValueChips({ values, onRemove, accent }: {
  values: Array<string | number>; onRemove: (i: number) => void; accent: string;
}) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 8 }}>
      {values.map((v, i) => (
        <button key={`${v}-${i}`} onClick={() => onRemove(i)}
          title="Remove this value from the sweep"
          style={{
            fontSize: 11, fontFamily: 'var(--font-mono)', padding: '3px 8px',
            borderRadius: 999, border: 'none', cursor: 'pointer',
            background: `color-mix(in srgb, ${accent} 14%, transparent)`,
            color: accent,
          }}>{String(v)} ✕</button>
      ))}
      {values.length === 0 && (
        <span style={{ fontSize: 11, color: 'var(--text-dimmer)' }}>No values — this axis is off</span>
      )}
    </div>
  );
}

function AxisPicker({ label, axes, axisId, onAxisChange, values, onValuesChange, accent }: {
  label: string;
  axes: Axis[];
  axisId: string;
  onAxisChange: (id: string) => void;
  values: Array<string | number>;
  onValuesChange: (v: Array<string | number>) => void;
  accent: string;
}) {
  const axis = axes.find(a => a.id === axisId) ?? null;
  const [draft, setDraft] = useState('');

  return (
    <div className="card" style={{ margin: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-dimmer)' }}>
          {label}
        </span>
        <span style={{ flex: 1 }} />
        <span style={{ fontSize: 10.5, color: 'var(--text-dimmer)' }}>
          {values.length} value{values.length === 1 ? '' : 's'}
        </span>
      </div>

      <select value={axisId} onChange={e => {
        const next = axes.find(a => a.id === e.target.value);
        onAxisChange(e.target.value);
        onValuesChange(next ? [...next.preset] : []);
      }} style={{ ...pill, width: '100%', maxWidth: 'none', marginTop: 8 }}>
        <option value="">— none —</option>
        {axes.map(a => <option key={a.id} value={a.id}>{a.label}</option>)}
      </select>

      {axis && (
        <>
          <div style={{ fontSize: 11, color: 'var(--text-dim)', lineHeight: 1.5, marginTop: 8 }}>
            {axis.hint}
          </div>
          <ValueChips values={values} accent={accent}
            onRemove={i => onValuesChange(values.filter((_, j) => j !== i))} />

          <div style={{ display: 'flex', gap: 6, marginTop: 9, flexWrap: 'wrap' }}>
            {axis.kind === 'enum' ? (
              <select value="" onChange={e => {
                if (e.target.value && !values.includes(e.target.value)) onValuesChange([...values, e.target.value]);
              }} style={{ ...pill, flex: 1 }}>
                <option value="">＋ add a value…</option>
                {(axis.options ?? []).filter(o => !values.includes(o)).map(o => (
                  <option key={String(o)} value={String(o)}>{String(o)}</option>
                ))}
              </select>
            ) : (
              <>
                <input value={draft} onChange={e => setDraft(e.target.value)}
                  onKeyDown={e => {
                    if (e.key !== 'Enter') return;
                    const n = Number(draft);
                    if (!Number.isNaN(n) && draft.trim() !== '' && !values.includes(n)) {
                      onValuesChange([...values, n]);
                      setDraft('');
                    }
                  }}
                  placeholder={`${axis.min} – ${axis.max}`}
                  style={{ width: 92, fontSize: 12, fontFamily: 'var(--font-mono)', padding: '5px 9px' }} />
                <button className="btn btn-ghost" style={{ fontSize: 11 }}
                  title="Spread five evenly spaced values across this axis's range"
                  onClick={() => onValuesChange(numericSweep(
                    axis.min ?? 0, axis.max ?? 10, 5,
                    (axis.step ?? 1) < 1 ? 1 : 0))}>
                  Even spread
                </button>
                <button className="btn btn-ghost" style={{ fontSize: 11 }}
                  title="Restore this axis's suggested starting values"
                  onClick={() => onValuesChange([...axis.preset])}>
                  Reset
                </button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export function SeedLab({
  accent, baseState, axes,
  prompt, onPromptChange, negative, onNegativeChange, showNegative = true,
  seed, seedLocked, onSeedChange, lastSeed,
  secondsPerCell, runCell, onInterrupt,
  connected, notConnectedNote, tips, presets,
}: Props) {
  const [xAxisId, setXAxisId] = useState(axes[0]?.id ?? '');
  const [xValues, setXValues] = useState<Array<string | number>>(axes[0] ? [...axes[0].preset] : []);
  const [yAxisId, setYAxisId] = useState('');
  const [yValues, setYValues] = useState<Array<string | number>>([]);
  const [plan, setPlan] = useState<GridPlan | null>(null);
  const [running, setRunning] = useState(false);
  const [starred, setStarred] = useState<Set<number>>(new Set());
  const [error, setError] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  const xAxis = axes.find(a => a.id === xAxisId) ?? null;
  const yAxis = axes.find(a => a.id === yAxisId) ?? null;

  const cellCount = useMemo(() => {
    const xs = xAxis && xValues.length ? xValues.length : 1;
    const ys = yAxis && yValues.length ? yValues.length : 1;
    return xs * ys;
  }, [xAxis, xValues, yAxis, yValues]);

  const tooMany = cellCount > MAX_CELLS;
  const noAxes = !xAxis && !yAxis;

  async function run() {
    if (!prompt.trim() || tooMany || noAxes || running) return;
    setError('');
    // A grid is only a controlled experiment if the seed holds. If nothing is
    // locked we pick one NOW and lock it, rather than letting each cell randomise
    // and quietly making the comparison meaningless.
    const useSeed = seedLocked && seed >= 0 ? seed : Math.floor(Math.random() * 2 ** 31);
    if (!seedLocked || seed < 0) onSeedChange(useSeed, true);

    const p = planGrid(xAxis, xValues, yAxis, yValues, useSeed);
    setPlan(p);
    setStarred(new Set());
    setRunning(true);

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    for (const cell of p.cells) {
      if (ctrl.signal.aborted) break;
      setPlan(prev => prev && { ...prev, cells: prev.cells.map(c => c.index === cell.index ? { ...c, status: 'running' } : c) });
      const started = Date.now();
      try {
        const res = await runCell({
          state: stateForCell(baseState, p, cell),
          seed: useSeed,
          prompt,
          negative,
          gridId: p.gridId,
          coordinate: describeCell(p, cell),
          signal: ctrl.signal,
        });
        setPlan(prev => prev && {
          ...prev,
          cells: prev.cells.map(c => c.index === cell.index
            ? { ...c, status: 'done', imageUri: res.imageUri, entryId: res.entryId, ms: Date.now() - started }
            : c),
        });
      } catch (e) {
        if (ctrl.signal.aborted) break;
        // One failed cell does not end the run — see the header note.
        setPlan(prev => prev && {
          ...prev,
          cells: prev.cells.map(c => c.index === cell.index
            ? { ...c, status: 'failed', error: e instanceof Error ? e.message : String(e) }
            : c),
        });
      }
    }

    setRunning(false);
    abortRef.current = null;
  }

  function stop() {
    abortRef.current?.abort();
    onInterrupt?.();
    setRunning(false);
  }

  const done = plan?.cells.filter(c => c.status === 'done').length ?? 0;
  const failed = plan?.cells.filter(c => c.status === 'failed').length ?? 0;

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 16 }}>
      {tips}

      {!connected && (
        <div className="error-banner" style={{ userSelect: 'text' }}>{notConnectedNote}</div>
      )}

      <div className="card">
        <textarea value={prompt} onChange={e => onPromptChange(e.target.value)} rows={3}
          placeholder="The prompt every cell in the grid will share…"
          style={{ width: '100%', fontSize: 13, lineHeight: 1.55, resize: 'vertical' }} />
        {showNegative && onNegativeChange && (
          <textarea value={negative} onChange={e => onNegativeChange(e.target.value)} rows={2}
            placeholder="Negative prompt — also shared by every cell…"
            style={{ width: '100%', fontSize: 12.5, lineHeight: 1.5, resize: 'vertical', marginTop: 8 }} />
        )}

        <div style={{
          display: 'flex', alignItems: 'center', gap: 9, marginTop: 10,
          padding: '9px 12px', borderRadius: 10,
          background: `color-mix(in srgb, ${accent} 11%, transparent)`,
        }}>
          <span style={{ fontSize: 13, color: accent }}>{seedLocked && seed >= 0 ? '🔒' : '🎲'}</span>
          <span style={{ fontSize: 12, color: accent }}>
            {seedLocked && seed >= 0 ? 'Seed locked' : 'Seed will be chosen and locked on run'}
          </span>
          <input
            value={seed >= 0 ? String(seed) : ''}
            onChange={e => {
              const n = parseInt(e.target.value, 10);
              onSeedChange(Number.isNaN(n) ? -1 : n, !Number.isNaN(n));
            }}
            placeholder="random"
            title="The one thing every cell holds constant. Without a fixed seed you are comparing two changes at once, and the grid tells you nothing."
            style={{ width: 130, fontSize: 12, fontFamily: 'var(--font-mono)', padding: '4px 9px' }} />
          {lastSeed != null && lastSeed >= 0 && lastSeed !== seed && (
            <button className="btn btn-ghost" style={{ fontSize: 11 }}
              title="Reuse the seed from your last single generation on this backend"
              onClick={() => onSeedChange(lastSeed, true)}>Use last seed</button>
          )}
          <span style={{ flex: 1 }} />
          <button className="btn btn-ghost" style={{ fontSize: 11 }}
            title="Pick a fresh random seed and lock it"
            onClick={() => onSeedChange(Math.floor(Math.random() * 2 ** 31), true)}>🎲 New seed</button>
        </div>

        {presets.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-dimmer)', marginBottom: 6 }}>
              Start from
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {presets.map(p => (
                <button key={p.name} className="btn btn-ghost" style={{ fontSize: 11 }}
                  title={p.note}
                  onClick={() => {
                    const ax = axes.find(a => a.id === p.xAxisId);
                    const ay = p.yAxisId ? axes.find(a => a.id === p.yAxisId) : undefined;
                    setXAxisId(ax?.id ?? ''); setXValues(ax ? [...ax.preset] : []);
                    setYAxisId(ay?.id ?? ''); setYValues(ay ? [...ay.preset] : []);
                  }}>{p.name}</button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
        <AxisPicker label="X axis — across" axes={axes} axisId={xAxisId} accent={accent}
          onAxisChange={setXAxisId} values={xValues} onValuesChange={setXValues} />
        <AxisPicker label="Y axis — down (optional)" axes={axes.filter(a => a.id !== xAxisId)} axisId={yAxisId} accent={accent}
          onAxisChange={setYAxisId} values={yValues} onValuesChange={setYValues} />
      </div>

      <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, fontWeight: 650 }}>{cellCount} image{cellCount === 1 ? '' : 's'}</span>
        <span style={{ fontSize: 12, color: tooMany ? 'var(--red, #dc2626)' : 'var(--text-dim)' }}>
          {tooMany
            ? `Over the ${MAX_CELLS}-cell limit — trim an axis`
            : noAxes
              ? 'Pick at least one axis to sweep'
              : `${estimateMinutes(cellCount, secondsPerCell)} on your own GPU · costs nothing`}
        </span>
        <span style={{ flex: 1 }} />
        {running ? (
          <button className="btn btn-ghost" style={{ fontSize: 12, color: 'var(--red, #dc2626)' }} onClick={stop}>
            ✕ Stop
          </button>
        ) : (
          <button className="btn btn-primary" style={{ background: accent, borderRadius: 999, padding: '8px 16px' }}
            disabled={!prompt.trim() || tooMany || noAxes || !connected}
            onClick={() => void run()}>
            ▶ Run grid
          </button>
        )}
      </div>

      {error && <div className="error-banner" style={{ userSelect: 'text' }}>{error}</div>}

      {plan && (
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, color: 'var(--text-dim)' }}>
              {running ? `Running ${done + failed + 1} of ${plan.cells.length}` : `${done} of ${plan.cells.length} done`}
              {failed > 0 && ` · ${failed} failed`}
            </span>
            <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-dimmer)' }}>
              seed {plan.seed}
            </span>
            <span style={{ flex: 1 }} />
            <span style={{ fontSize: 10.5, color: 'var(--text-dimmer)' }}>
              Every cell files into the Gallery with its own settings
            </span>
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: `${plan.yAxis ? '52px ' : ''}repeat(${plan.xValues.length}, minmax(0, 1fr))`,
            gap: 6, alignItems: 'center',
          }}>
            {plan.xAxis && (
              <Fragment key="header">
                {plan.yAxis && <div />}
                {plan.xValues.map((v, i) => (
                  <div key={`xh-${i}`} style={{ fontSize: 10.5, fontFamily: 'var(--font-mono)', color: 'var(--text-dimmer)', textAlign: 'center' }}>
                    {String(v)}
                  </div>
                ))}
              </Fragment>
            )}
            {/* Fragments in a list need keys like any other child — without them
                React re-mounts every row on each cell update, which throws away
                the <img> elements already decoded. */}
            {plan.yValues.map((yv, yi) => (
              <Fragment key={`row-${yi}`}>
                {plan.yAxis && (
                  <div key={`yh-${yi}`} style={{ fontSize: 10.5, fontFamily: 'var(--font-mono)', color: 'var(--text-dimmer)' }}>
                    {String(yv)}
                  </div>
                )}
                {plan.xValues.map((_, xi) => {
                  const cell = plan.cells.find(c => c.x === xi && c.y === yi);
                  if (!cell) return <div key={`c-${yi}-${xi}`} />;
                  const isStar = starred.has(cell.index);
                  return (
                    <div key={`c-${yi}-${xi}`} style={{ position: 'relative' }}>
                      <div
                        title={`${describeCell(plan, cell)}${cell.error ? ` — ${cell.error}` : ''}`}
                        style={{
                          aspectRatio: '1', borderRadius: 10, overflow: 'hidden',
                          background: cell.status === 'failed'
                            ? 'color-mix(in srgb, #dc2626 12%, var(--bg3))'
                            : 'var(--bg3)',
                          outline: isStar ? `2px solid ${accent}` : 'none',
                          outlineOffset: -2,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                        }}>
                        {cell.imageUri
                          ? <img src={cell.imageUri} alt={describeCell(plan, cell)}
                              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                          : <span style={{ fontSize: 14, color: 'var(--text-dimmer)' }}>
                              {cell.status === 'running' ? '◐' : cell.status === 'failed' ? '✕' : '·'}
                            </span>}
                      </div>
                      {cell.imageUri && (
                        <button
                          onClick={() => setStarred(prev => {
                            const next = new Set(prev);
                            if (next.has(cell.index)) next.delete(cell.index); else next.add(cell.index);
                            return next;
                          })}
                          title={isStar ? 'Unmark this cell' : 'Mark this as the winner'}
                          style={{
                            position: 'absolute', top: 4, right: 4, width: 20, height: 20,
                            borderRadius: 999, border: 'none', cursor: 'pointer', padding: 0,
                            fontSize: 10, lineHeight: 1,
                            background: isStar ? accent : 'rgba(0,0,0,0.45)',
                            color: '#fff',
                          }}>{isStar ? '★' : '☆'}</button>
                      )}
                    </div>
                  );
                })}
              </Fragment>
            ))}
          </div>

          {starred.size > 0 && plan.xAxis && (
            <div style={{ marginTop: 12, fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.6 }}>
              Marked: {Array.from(starred).map(i => {
                const c = plan.cells.find(x => x.index === i);
                return c ? describeCell(plan, c) : '';
              }).filter(Boolean).join(' · ')}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export { GptTips };
