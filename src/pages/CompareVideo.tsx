import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ComposerReadout, ProviderCard, RailIntro, railSelectStyle, type ReadoutGroup } from '../components/RailSettings';
import { useRailTouched } from '../components/RailSettings';
import { SourcePanel } from '../components/SourcePanel';
import { ReferencePicker } from '../components/ReferencePicker';
import { GptTips } from '../components/GptTips';
import { captureVideoFrame } from '../utils/videoFrame';
import { ensureCollectionNamed, COMPARE_VIDEO_COLLECTION } from '../utils/chatArchive';
import {
  videoProvidersFor, estimateRun,
  type VideoCapability, type VideoProviderId,
} from '../utils/videoCapabilities';
import type { HistoryEntry } from '../types';

// ── Compare video (v3.11) ────────────────────────────────────────────────────
// One prompt, three video engines, three independent renders.
//
// This is NOT image compare with a longer wait. Three differences drove the
// design:
//   • Renders take one to four minutes and finish minutes apart, so each pane
//     owns its own progress, timer, error and cancel and must be useful while
//     the others are still working.
//   • Pressing Generate spends real money three times over. There is no "free
//     but slow" escape as there is in the seed lab, so the projected cost is
//     shown BEFORE the button.
//   • The parameters do not line up. Sora takes 4/8/12s, Veo renders a fixed 8s
//     with audio, xAI has its own vocabulary. Prompt, source and aspect are
//     shared; duration is per-provider and inapplicable controls are GREYED
//     rather than hidden, so the mismatch is visible instead of pretended away.

export interface VideoRunArgs {
  provider: VideoProviderId;
  prompt: string;
  sourceUri?: string;
  seconds: number;
  aspect: string;
  onProgress: (note: string) => void;
  signal: AbortSignal;
}

export interface VideoRunResult {
  videoUrl: string;
  costUsd?: number;
  model?: string;
}

interface PaneState {
  status: 'idle' | 'running' | 'done' | 'failed';
  note: string;
  startedAt: number;
  videoUrl?: string;
  error?: string;
  costUsd?: number;
}

interface Props {
  mode: 't2v' | 'i2v';
  hasKey: Record<VideoProviderId, boolean>;
  runVideo: (args: VideoRunArgs) => Promise<VideoRunResult>;
  onGenerated: (entry: HistoryEntry) => void;
  onSavePrompt?: (text: string) => void;
  onSpend?: (usd: number, provider: VideoProviderId) => void;
  /** v4.8.4 — settings portal target in StudioRail, same host Compare uses. */
  settingsRailEl?: HTMLElement | null;
  /** v4.8.4 — only the visible tab may portal into the shared host. */
  active?: boolean;
}

const blank = (): PaneState => ({ status: 'idle', note: '', startedAt: 0 });

/* v6.8.8.5 session 4 (Gate G): the elapsed time ticks in its own small component. Cause: a one-second timer rewrote the whole
   `panes` object while a job ran, so every pane, and the finished panes' videos, re-rendered each second. Now only this
   clock re-renders; it shows the same whole seconds since the pane started. */
function ElapsedClock({ startedAt }: { startedAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return <>{Math.max(0, Math.round((now - startedAt) / 1000))}</>;
}

export function CompareVideoPage({ mode, hasKey, runVideo, onGenerated, onSavePrompt, onSpend, settingsRailEl, active = true }: Props) {
  const providers = videoProvidersFor(mode, hasKey);
  const [prompt, setPrompt] = useState('');
  const [sourceUri, setSourceUri] = useState('');
  const [aspect, setAspect] = useState('16:9');
  const [seconds, setSeconds] = useState<Record<string, number>>({});
  const [panes, setPanes] = useState<Record<string, PaneState>>({});
  const [running, setRunning] = useState(false);
  const abortRef = useRef<Record<string, AbortController>>({});
  const composerRef = useRef<HTMLDivElement>(null);
  const [composerH, setComposerH] = useState(120);
  // v4.8.4 — same helper→chips contract as Compare's other tabs.
  const { touched: railTouched, touch: touchRail } = useRailTouched();

  useEffect(() => {
    const el = composerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setComposerH(el.offsetHeight));
    ro.observe(el);
    setComposerH(el.offsetHeight);
    return () => ro.disconnect();
  }, []);

  // Ticking elapsed timers — the only honest progress signal for a job whose
  // backend reports nothing until it is finished. Each running pane's ElapsedClock ticks on its own.

  const secondsFor = useCallback((p: VideoCapability) => seconds[p.id] ?? p.durations[0] ?? 8, [seconds]);
  const est = estimateRun(providers, Object.fromEntries(providers.map(p => [p.id, secondsFor(p)])));
  const needsSource = mode === 'i2v' && !sourceUri;

  async function runOne(p: VideoCapability, compareId: string, collId: string | null) {
    const ctrl = new AbortController();
    abortRef.current[p.id] = ctrl;
    setPanes(prev => ({ ...prev, [p.id]: { ...blank(), status: 'running', startedAt: Date.now(), note: 'Starting…' } }));
    try {
      const res = await runVideo({
        provider: p.id,
        prompt: prompt.trim(),
        sourceUri: mode === 'i2v' ? sourceUri : undefined,
        seconds: secondsFor(p),
        aspect,
        onProgress: (note) => setPanes(prev => ({ ...prev, [p.id]: { ...prev[p.id], note } })),
        signal: ctrl.signal,
      });
      setPanes(prev => ({ ...prev, [p.id]: { ...prev[p.id], status: 'done', videoUrl: res.videoUrl, costUsd: res.costUsd, note: '' } }));
      if (res.costUsd) onSpend?.(res.costUsd, p.id);

      onGenerated({
        id: crypto.randomUUID(),
        provider: p.id === 'gpt' ? 'openai' : p.id,
        mode: mode === 'i2v' ? 'image-to-video' : 'text-to-video',
        prompt: prompt.trim(),
        model: res.model ?? p.engineName,
        outputUrl: res.videoUrl,
        inputImageUrl: mode === 'i2v' ? sourceUri : '',
        // v3.9.4: capture a STILL. Storing the clip itself as its own thumbnail
        // is the bug that put megabytes of base64 video into an <img>.
        thumbnailUrl: await captureVideoFrame(res.videoUrl, 480, 0.8).catch(() => ''),
        timestamp: Date.now(),
        estimatedCost: res.costUsd,
        count: 1,
        settings: `Compare · ${p.engineName} · ${secondsFor(p)}s · ${aspect}`,
        compareId,
        compareRole: p.id,
        collections: collId ? [collId] : undefined,
      } as HistoryEntry);
    } catch (e) {
      if (ctrl.signal.aborted) {
        setPanes(prev => ({ ...prev, [p.id]: { ...prev[p.id], status: 'idle', note: '' } }));
        return;
      }
      setPanes(prev => ({ ...prev, [p.id]: { ...prev[p.id], status: 'failed', error: e instanceof Error ? e.message : String(e) } }));
    } finally {
      delete abortRef.current[p.id];
    }
  }

  async function runAll() {
    if (!prompt.trim() || needsSource || running || !providers.length) return;
    setRunning(true);
    // One id for the whole run, so the three clips can be reassembled from the
    // archive later — the same idea as a seed lab grid.
    const compareId = crypto.randomUUID();
    const collId = await ensureCollectionNamed(COMPARE_VIDEO_COLLECTION);
    // Concurrent on purpose: these are three different remote services, and
    // serialising would triple an already long wait.
    await Promise.allSettled(providers.map(p => runOne(p, compareId, collId)));
    setRunning(false);
  }

  function cancel(id?: string) {
    if (id) abortRef.current[id]?.abort();
    else Object.values(abortRef.current).forEach(c => c.abort());
  }

  // v4.8.4 — the composer's own pill selects moved to the rail, so the local
  // pillStyle went with them; rails use railSelectStyle from RailSettings.

  // ── Settings rail (v4.8.4) ────────────────────────────────────────────────
  // The parameters still do not line up between engines, so each provider gets
  // its own card and its own duration menu. A fixed-duration engine keeps a
  // readable, disabled select with its reason attached rather than vanishing —
  // the mismatch between engines is information, not clutter.
  const videoSettings = (
    <div style={{ fontSize: 12, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <RailIntro />
      <div className="field-label">Clip length</div>
      {providers.map(p => (
        <ProviderCard key={p.id} tint={p.tint} label={`${p.glyph} ${p.label}`}>
          <select
            value={secondsFor(p)}
            disabled={p.durations.length <= 1}
            title={p.durations.length <= 1 ? p.fixedDurationNote ?? 'Fixed duration' : 'Clip length'}
            onChange={e => { touchRail(); setSeconds(sec => ({ ...sec, [p.id]: Number(e.target.value) })); }}
            style={{ ...railSelectStyle(p.tint), width: '100%' }}>
            {p.durations.map(d => <option key={d} value={d}>{d}s</option>)}
          </select>
          {p.durations.length <= 1 && p.fixedDurationNote && (
            <div style={{ fontSize: 10, color: 'var(--text-dimmer)', marginTop: 5, lineHeight: 1.45 }}>
              {p.fixedDurationNote}
            </div>
          )}
        </ProviderCard>
      ))}
      {!providers.length && (
        <div style={{ fontSize: 11.5, color: 'var(--text-dim)', lineHeight: 1.55 }}>
          No video engine is available for this mode yet — add a key in the provider's
          Account tab and the controls appear here.
        </div>
      )}

      <div>
        <div className="field-label" style={{ marginBottom: 6 }}>Aspect (every engine)</div>
        <select
          value={aspect}
          onChange={e => { touchRail(); setAspect(e.target.value); }}
          style={{ ...railSelectStyle('var(--accent)'), width: '100%' }}
          title="Shared by every engine">
          {['16:9', '9:16', '1:1'].map(a => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>

      <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', lineHeight: 1.45 }}>
        No tools or MCP here — those are conversation features and belong to the Chat tab.
      </div>
    </div>
  );

  const videoReadout: ReadoutGroup[] = [
    ...providers.map(p => ({
      key: p.id,
      tint: p.tint,
      chips: [
        { text: `${p.glyph} ${p.engineName}`, strong: true },
        { text: `${secondsFor(p)}s` },
      ],
    })),
    ...(providers.length ? [{ key: 'aspect', tint: 'var(--accent)', chips: [{ text: aspect }] }] : []),
  ];

  return (
    <div style={{ position: 'relative', height: '100%', minHeight: 460, display: 'flex', flexDirection: 'column' }}>

      <div style={{ flexShrink: 0, marginBottom: 10 }}>
        <GptTips
          title={mode === 'i2v' ? 'How Compare · Image → Video works' : 'How Compare · Text → Video works'}
          items={[
            <>One prompt{mode === 'i2v' ? ' and one source image' : ''} goes to every video engine you have a key for. Each renders independently and lands in its own pane.</>,
            <>The engines <strong>do not agree on parameters</strong>. Sora takes 4, 8 or 12 seconds; Veo renders a fixed 8 seconds with native audio; xAI has its own. Controls that do not apply to an engine are greyed rather than hidden.</>,
            <>So this compares <strong>interpretation of the prompt</strong>, not a like-for-like race. Clips differ in length and some have sound.</>,
            <>Renders take minutes and finish at different times. Each pane can be cancelled on its own, and every clip files into the Gallery under the Compare Video collection.</>,
          ]}
        />
      </div>

      {/* Panes — the only part that scrolls */}
      <div style={{
        flex: 1, minHeight: 0, overflowY: 'auto',
        paddingBottom: composerH + 24,
        display: 'grid', gridTemplateColumns: `repeat(${Math.max(1, providers.length)}, minmax(0, 1fr))`, gap: 12,
        alignContent: 'start',
      }}>
        {providers.length === 0 && (
          <div style={{ fontSize: 12.5, color: 'var(--text-dimmer)', padding: 20 }}>
            No video providers configured. Add a key in any Account tab.
          </div>
        )}
        {providers.map(p => {
          const st = panes[p.id] ?? blank();
          return (
            <div key={p.id} style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 6 }}>
                <span style={{
                  width: 18, height: 18, borderRadius: 5, background: p.tint, color: '#fff',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700,
                }}>{p.glyph}</span>
                <span style={{ fontSize: 11, fontWeight: 650, letterSpacing: '0.03em', textTransform: 'uppercase' }}>{p.engineName}</span>
                <span style={{ fontSize: 10.5, color: 'var(--text-dimmer)' }}>
                  {secondsFor(p)}s{p.fixedDurationNote ? ` · ${p.fixedDurationNote}` : ''}
                </span>
                <span style={{ flex: 1 }} />
                {st.status === 'running' && (
                  <button className="btn btn-ghost" style={{ fontSize: 10.5, color: 'var(--red, #dc2626)' }}
                    onClick={() => cancel(p.id)}>✕</button>
                )}
              </div>

              <div style={{
                background: 'var(--bg2)', borderRadius: 12, minHeight: 220,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                padding: 12, position: 'relative', overflow: 'hidden',
              }}>
                {st.videoUrl ? (
                  <video src={st.videoUrl} controls style={{ width: '100%', borderRadius: 9, display: 'block' }} />
                ) : st.status === 'running' ? (
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 12, color: p.tint, fontWeight: 650 }}>{st.note || 'Rendering…'}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-dimmer)', marginTop: 4 }}>
                      <ElapsedClock startedAt={st.startedAt} />s elapsed · usually about {p.typicalWaitSeconds}s
                    </div>
                  </div>
                ) : st.status === 'failed' ? (
                  <div style={{ fontSize: 11.5, color: 'var(--red, #dc2626)', textAlign: 'center', userSelect: 'text' }}>{st.error}</div>
                ) : (
                  <div style={{ fontSize: 11.5, color: 'var(--text-dimmer)' }}>Awaiting a prompt</div>
                )}
              </div>

              {(st.costUsd != null || p.sunset) && (
                <div style={{
                  fontSize: 10.5, color: p.sunset ? '#b45309' : 'var(--text-dimmer)',
                  marginTop: 6, lineHeight: 1.45, textAlign: 'center',
                }}>
                  {st.costUsd != null && <div>≈ ${st.costUsd.toFixed(2)}</div>}
                  {p.sunset && <div>{p.sunset.note}</div>}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Floating glass composer, as on every other generation surface */}
      <div ref={composerRef} style={{
        position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 5,
        background: 'color-mix(in srgb, var(--bg) 82%, transparent)',
        backdropFilter: 'blur(16px) saturate(1.2)',
        WebkitBackdropFilter: 'blur(16px) saturate(1.2)',
        border: '0.5px solid var(--border)', borderRadius: 16,
        padding: '10px 12px', boxShadow: '0 10px 32px rgba(0,0,0,0.14)',
      }}>
        {mode === 'i2v' && (
          <div style={{ display: 'flex', gap: 12, alignItems: 'stretch', marginBottom: 10 }}>
            <div style={{ width: 190, flexShrink: 0 }}>
              <SourcePanel
                label="First frame"
                meta={sourceUri ? 'Shared by every engine' : 'Required'}
                previewUrl={sourceUri || undefined}
                height={118}
                autoHeight
                placeholder="Drop an image"
                onFile={(file) => { const r = new FileReader(); r.onload = () => setSourceUri(String(r.result)); r.readAsDataURL(file); }}
                onDataUri={setSourceUri}
                onClear={() => setSourceUri('')}
              />
            </div>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 8 }}>
              <ReferencePicker label="Pick a first frame from a collection" onPick={setSourceUri} />
              <div style={{ fontSize: 11, color: 'var(--text-dimmer)', lineHeight: 1.55 }}>
                Every engine animates this same first frame — the closest these three come to a
                like-for-like comparison.
              </div>
            </div>
          </div>
        )}

        <textarea
          value={prompt}
          onChange={e => setPrompt(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void runAll(); }}
          rows={2}
          placeholder={`Describe the shot — every engine gets exactly this…  (⌘/Ctrl + Enter)`}
          style={{ width: '100%', fontSize: 13, lineHeight: 1.5, resize: 'vertical', marginBottom: 8 }}
        />

        {/* v4.8.4 — clip length and aspect now live in the settings rail, and the
            composer carries the readout instead (helper until the rail is
            touched, then per-provider chips). */}
        <ComposerReadout
          touched={railTouched}
          helper="Clip length and aspect — set in the settings rail →"
          groups={videoReadout}
          style={{ marginBottom: 9 }}
        />

        {/* Action row: shared aspect, save, estimate, button. */}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          {onSavePrompt && (
            <button className="btn btn-ghost" style={{ fontSize: 11.5 }} disabled={!prompt.trim()}
              onClick={() => onSavePrompt(prompt.trim())}>💾 Save</button>
          )}
          <span style={{ flex: 1 }} />
          <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>
            ≈ <strong>${est.usd.toFixed(2)}</strong> this run
            {est.unpriced > 0 && <span style={{ color: 'var(--text-dimmer)' }}> · {est.unpriced} unpriced, recorded as $0</span>}
          </span>
          {running ? (
            <button className="btn btn-ghost" style={{ fontSize: 12, color: 'var(--red, #dc2626)' }} onClick={() => cancel()}>
              ✕ Stop all
            </button>
          ) : (
            /* v4.8.4 B9 — the video tabs never got the multi-coloured button the
               rest of Compare has. Same gradient recipe, built from the live
               provider list so a missing key changes the stripe count. */
            <button
              disabled={!prompt.trim() || needsSource || !providers.length}
              onClick={() => void runAll()}
              title={`Send this prompt to all ${providers.length} video engines at once`}
              style={{
                border: 'none', borderRadius: 999, padding: '10px 22px', fontSize: 13,
                fontWeight: 700, color: '#fff', flexShrink: 0,
                cursor: !prompt.trim() || needsSource || !providers.length ? 'not-allowed' : 'pointer',
                background: providers.length
                  ? `linear-gradient(90deg, ${providers.map((p, i) => {
                      const from = (i / providers.length) * 100;
                      const to = ((i + 1) / providers.length) * 100;
                      return `${p.tint} ${from}%, ${p.tint} ${to}%`;
                    }).join(', ')})`
                  : 'var(--bg3)',
                opacity: !prompt.trim() || needsSource || !providers.length ? 0.45 : 1,
                transition: 'opacity 0.15s',
              }}>
              ▶ Render on {providers.length === 1 ? 'it' : `all ${providers.length}`}
            </button>
          )}
        </div>
      </div>
      {active && settingsRailEl && createPortal(videoSettings, settingsRailEl)}
    </div>
  );
}
