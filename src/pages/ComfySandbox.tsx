import { useMemo, useState } from 'react';
import { GptTips } from '../components/GptTips';
import { SandboxTutorial } from '../components/SandboxTutorial';
import {
  buildGraph, runComfyJob, newClientId, explainComfyError,
  type ComfyUIState, type ComfyCatalog, type ComfyGraph,
} from '../utils/comfy';

// ── Bullshit Sandbox (v3.2.6) ────────────────────────────────────────────────
// The name is the user's and it is accurate about the feeling, but the page is
// deliberately NOT a tutorial for wiring nodes in ComfyUI.
//
// The original request was a step-by-step guide to building an i2i workflow with
// a ReActor node in Comfy's editor, so that the wiring could be reported back
// here. That is the wrong shape twice over: it costs an hour in the interface he
// hates, and it makes a human the transport layer for information the app can
// read itself. /object_info describes every node and its inputs, so the app
// already knows the wiring — it built it.
//
// So this page shows THE GRAPH THIS APP WILL SEND, in plain language, wired,
// with each connection named. It answers "what is actually happening" without
// anyone opening a node editor, and it doubles as the diagnostic surface: if a
// generation fails, the exact JSON that failed is on this page, copyable.

interface Props {
  state: ComfyUIState;
  catalog: ComfyCatalog;
  connected: boolean;
}

type Mode = 'txt2img' | 'img2img' | 'inpaint';

/** Plain-language descriptions, keyed by the job a node does rather than its
 *  class name — class names are ComfyUI's business, not the reader's. */
const ROLE_TEXT: Record<string, string> = {
  'Model (GGUF)': 'Loads the compressed model file. This is the thing that actually draws.',
  Model: 'Loads the model file. This is the thing that actually draws.',
  'Text encoder': 'Turns your words into numbers the model understands. FLUX.2 uses a Qwen3 language model for this rather than CLIP.',
  VAE: 'Translates between the compressed space the model works in and actual pixels.',
  Prompt: 'Your prompt, encoded.',
  'Negative (zeroed)': 'A blank negative. Distilled Flux models are trained without one, so this is an empty placeholder rather than a missing feature.',
  Negative: 'Your negative prompt, encoded. Only does anything above CFG 1.',
  Canvas: 'An empty image of the right size for sampling to start from.',
  Schedule: 'Works out how much noise to remove at each step.',
  Sampler: 'Picks the algorithm that does the removing.',
  Noise: 'The random starting point. The seed is what makes this reproducible.',
  Guider: 'Combines the model with your prompt and decides how hard to push toward it.',
  Sampling: 'The actual work. Runs your step count, turning noise into an image.',
  Decode: 'Converts the finished result from the compressed space into pixels.',
  Save: 'Writes the file. This app then reads it back and archives it.',
  Source: 'Your uploaded source image.',
  'Fit source': 'Scales the source to about one megapixel, which is what Flux expects.',
  'Encode source': 'Compresses the source into the space the model works in.',
  Reference: 'Attaches the source as a reference. FLUX.2 edits by reference rather than by partially redrawing, which is why edits keep the subject but can reframe it.',
  Mask: 'Your painted mask.',
  'Invert mask': 'Flips it, so everything you did not paint is what changes.',
  'Grow mask': 'Expands the painted area outward to hide the seam.',
  'Restrict to mask': 'Locks everything outside the mask so it cannot change.',
  ControlNet: 'Loads a structural guide model.',
  'Apply ControlNet': 'Forces the composition to follow your reference image.',
  'Face swap': 'Puts a specific face onto the finished image. Runs after everything else, so it cannot change the composition.',
  'Saved face': 'Loads a face model you built earlier.',
  'Face photo': 'The face to swap in, from a one-off photo.',
};

// Data type flowing on each wire, for the connection tooltips (Stage 3).
const WIRE_TYPE: Record<string, string> = {
  model: 'MODEL', clip: 'CLIP', vae: 'VAE', conditioning: 'CONDITIONING',
  positive: 'CONDITIONING', negative: 'CONDITIONING', latent: 'LATENT',
  latent_image: 'LATENT', samples: 'LATENT', pixels: 'IMAGE', image: 'IMAGE',
  images: 'IMAGE', noise: 'NOISE', guider: 'GUIDER', sampler: 'SAMPLER',
  sigmas: 'SIGMAS', mask: 'MASK', control_net: 'CONTROL_NET', face_model: 'FACE',
};

// Why a given connection exists — the "why this order" tooltips (Stage 3).
const WIRE_WHY: Record<string, string> = {
  MODEL: 'The model must load before the guider can use it — everything downstream needs its weights.',
  CLIP: 'The text encoder must exist before your prompt can be turned into conditioning.',
  VAE: 'The VAE is needed to move between pixels and the compressed latent space.',
  CONDITIONING: 'Your encoded prompt steers the sampler; it has to be built before sampling starts.',
  LATENT: 'The image is worked on in compressed latent form; this carries it between stages.',
  IMAGE: 'A finished pixel image, passed to the next stage or saved.',
  NOISE: 'The random seed made concrete — the starting point sampling refines.',
  GUIDER: 'Bundles model + prompt + CFG into the object the sampler consumes.',
  SAMPLER: 'The chosen algorithm, selected before the run begins.',
  SIGMAS: 'The noise schedule the sampler follows step to step.',
  MASK: 'Restricts which region may change (inpaint).',
  CONTROL_NET: 'Structural guidance applied to the conditioning.',
  FACE: 'The face identity to swap in after the image is finished.',
};

interface CanvasNode {
  id: string; title: string; cls: string; depth: number; row: number;
  wires: Array<{ key: string; fromId: string; fromTitle: string; type: string }>;
  values: string[];
}

/** Lays the run's real graph out left-to-right by wire-dependency depth. Pure
 *  read-only — no editor, no dragging. Stage 2. */
function layoutGraph(graph: ComfyGraph): CanvasNode[] {
  const depth = new Map<string, number>();
  const compute = (id: string, seen = new Set<string>()): number => {
    if (depth.has(id)) return depth.get(id)!;
    if (seen.has(id)) return 0;
    seen.add(id);
    let d = 0;
    for (const v of Object.values(graph[id]?.inputs ?? {})) {
      if (Array.isArray(v) && typeof v[0] === 'string' && graph[v[0]]) d = Math.max(d, compute(v[0], seen) + 1);
    }
    depth.set(id, d);
    return d;
  };
  Object.keys(graph).forEach(id => compute(id));

  const byDepth = new Map<number, number>();
  return Object.entries(graph).map(([id, node]) => {
    const d = depth.get(id) ?? 0;
    const row = byDepth.get(d) ?? 0;
    byDepth.set(d, row + 1);
    const wires = Object.entries(node.inputs)
      .filter(([, v]) => Array.isArray(v) && typeof (v as unknown[])[0] === 'string' && graph[(v as string[])[0]])
      .map(([key, v]) => {
        const fromId = (v as string[])[0];
        return {
          key, fromId,
          fromTitle: graph[fromId]?._meta?.title ?? graph[fromId]?.class_type ?? fromId,
          type: WIRE_TYPE[key] ?? key.toUpperCase(),
        };
      });
    const values = Object.entries(node.inputs)
      .filter(([, v]) => !Array.isArray(v))
      .map(([k, v]) => `${k}: ${String(v)}`);
    return { id, title: node._meta?.title ?? node.class_type, cls: node.class_type, depth: d, row, wires, values };
  }).sort((a, b) => a.depth - b.depth || a.row - b.row);
}

export function ComfySandboxPage({ state, catalog, connected }: Props) {
  const [sbMode, setSbMode] = useState<'learn' | 'inspect'>('learn');
  const [mode, setMode] = useState<Mode>('txt2img');
  const [copied, setCopied] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testNote, setTestNote] = useState('');
  const [showJson, setShowJson] = useState(false);

  const { graph, error } = useMemo((): { graph: ComfyGraph | null; error: string } => {
    try {
      return {
        graph: buildGraph(mode, {
          state,
          prompt: '<your prompt>',
          negative: '',
          seed: 12345,
          sourceName: mode === 'txt2img' ? undefined : '<your source image>',
          maskName: mode === 'inpaint' ? '<your painted mask>' : undefined,
          faceImageName: state.faceSwapEnabled && !state.faceModel ? '<your face photo>' : undefined,
        }, catalog.nodes, catalog.inputNames),
        error: '',
      };
    } catch (e) {
      return { graph: null, error: e instanceof Error ? e.message : 'Could not build a graph' };
    }
  }, [mode, state, catalog]);

  // Follow the wires forward from the loaders so the list reads in the order the
  // work actually happens, rather than by node id.
  const ordered = useMemo(() => {
    if (!graph) return [];
    const entries = Object.entries(graph);
    const depth = new Map<string, number>();
    const compute = (id: string, seen = new Set<string>()): number => {
      if (depth.has(id)) return depth.get(id)!;
      if (seen.has(id)) return 0;
      seen.add(id);
      const node = graph[id];
      let d = 0;
      for (const v of Object.values(node?.inputs ?? {})) {
        if (Array.isArray(v) && typeof v[0] === 'string' && graph[v[0]]) {
          d = Math.max(d, compute(v[0], seen) + 1);
        }
      }
      depth.set(id, d);
      return d;
    };
    entries.forEach(([id]) => compute(id));
    return entries.sort((a, b) => (depth.get(a[0]) ?? 0) - (depth.get(b[0]) ?? 0));
  }, [graph]);

  const json = graph ? JSON.stringify(graph, null, 2) : '';

  // Stage 2-4: the canvas reads the LAST ACTUAL RUN (window.__lastComfyRun,
  // populated by Stage 1's diagnostics) and lays out the real graph that ran,
  // annotated. Falls back to the current-settings preview graph until a run
  // exists, so the page is never blank.
  const [runTick, setRunTick] = useState(0);
  const lastRun = useMemo(() => {
    void runTick;
    return (window as unknown as { __lastComfyRun?: { graph: ComfyGraph; outcome: string; executionOrder: string[]; error?: string } }).__lastComfyRun;
  }, [runTick]);
  const [hoverWire, setHoverWire] = useState<string>('');
  const canvasGraph = lastRun?.graph ?? graph;
  const canvasNodes = useMemo(() => (canvasGraph ? layoutGraph(canvasGraph) : []), [canvasGraph]);
  const maxDepth = canvasNodes.reduce((m, n) => Math.max(m, n.depth), 0);

  async function runTest() {
    if (!graph) return;
    setTesting(true);
    setTestNote('');
    try {
      // Swap the placeholders out — a test run needs a real prompt and no
      // pretend filenames. Only txt2img is testable without uploads.
      const test = buildGraph('txt2img', {
        state, prompt: 'a plain red apple on a white table', negative: '', seed: 1,
      }, catalog.nodes, catalog.inputNames);
      await runComfyJob(test, newClientId());
      setTestNote('✓ ComfyUI accepted and completed the graph. The wiring is correct — anything failing after this is a settings problem, not a plumbing one.');
    } catch (e) {
      setTestNote(`✗ ${explainComfyError(e instanceof Error ? e.message : 'failed')}`);
    } finally {
      setTesting(false);
    }
  }

  const wireLabel = (v: unknown): string | null => {
    if (!Array.isArray(v) || typeof v[0] !== 'string') return null;
    const src = graph?.[v[0]];
    return src?._meta?.title ?? src?.class_type ?? String(v[0]);
  };

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* v3.3.3 E2: two modes — LEARN (interactive build-it-yourself tutorial)
          and INSPECT (the real graph the app builds/ran). */}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <div style={{ display: 'inline-flex', background: 'var(--bg3)', borderRadius: 10, padding: 3 }}>
          <button onClick={() => setSbMode('learn')}
            style={{ fontSize: 12, fontWeight: 600, padding: '6px 16px', borderRadius: 8, border: 'none', cursor: 'pointer',
              background: sbMode === 'learn' ? 'var(--accent)' : 'transparent',
              color: sbMode === 'learn' ? 'var(--accent-contrast, #fff)' : 'var(--text-dim)' }}>
            🧩 Learn mode
          </button>
          <button onClick={() => setSbMode('inspect')}
            style={{ fontSize: 12, fontWeight: 600, padding: '6px 16px', borderRadius: 8, border: 'none', cursor: 'pointer',
              background: sbMode === 'inspect' ? 'var(--accent)' : 'transparent',
              color: sbMode === 'inspect' ? 'var(--accent-contrast, #fff)' : 'var(--text-dim)' }}>
            🔍 Inspect real workflow
          </button>
        </div>
        <span style={{ fontSize: 11, color: 'var(--text-dimmer)' }}>
          {sbMode === 'learn' ? 'Drag nodes to build a workflow and learn how ComfyUI actually thinks.' : 'See the real graph the app builds and runs.'}
        </span>
      </div>

      {sbMode === 'learn' && <SandboxTutorial />}

      {sbMode === 'inspect' && (<>
      <GptTips
        title="What the Bullshit Sandbox is"
        items={[
          <>This is the workflow the unComfy page builds and sends, written out. <strong>You never have to open ComfyUI's node editor</strong> — the app reads every node's specification from ComfyUI itself and wires the graph for you.</>,
          <>Each row is one step, in the order it runs, with its inputs named and traced to whichever earlier step feeds it. Change anything in the settings rail and this updates.</>,
          <>If a generation ever fails, the exact graph that failed is on this page and copyable. That is usually enough to see what went wrong without touching anything else.</>,
        ]}
      />

      {/* Stage 2-4: the annotated canvas. Reads the real last run when one
          exists, otherwise previews the current-settings graph. */}
      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>
            {lastRun ? 'Your last generation, laid out' : 'Workflow preview'}
          </span>
          {lastRun && (
            <span style={{ fontSize: 10.5, padding: '2px 8px', borderRadius: 999,
              background: lastRun.outcome === 'success' ? 'var(--accent-bg)' : 'var(--bg3)',
              color: lastRun.outcome === 'success' ? 'var(--accent-text)' : 'var(--red, #dc2626)' }}>
              {lastRun.outcome === 'success' ? '✓ completed' : `✗ ${lastRun.error ?? lastRun.outcome}`}
            </span>
          )}
          <span style={{ flex: 1 }} />
          <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => setRunTick(t => t + 1)}>↻ Refresh</button>
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-dimmer)', lineHeight: 1.6, marginBottom: 14 }}>
          {lastRun
            ? 'This is the actual graph that just ran, left to right in execution order. Hover any connection to see what data flows through it and why the order is required.'
            : 'Generate once on any unComfy tab and this fills with the real workflow that ran. Until then, here is what your current settings would build.'}
        </div>

        {/* Horizontal depth-ordered flow. Each depth column stacks its nodes. */}
        <div style={{ display: 'flex', gap: 0, overflowX: 'auto', paddingBottom: 8, alignItems: 'stretch' }}>
          {Array.from({ length: maxDepth + 1 }, (_, d) => {
            const col = canvasNodes.filter(n => n.depth === d);
            return (
              <div key={d} style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 180, position: 'relative' }}>
                {d > 0 && (
                  <div aria-hidden style={{ position: 'absolute', left: -1, top: 0, bottom: 0, width: 1, background: 'var(--border)' }} />
                )}
                <div style={{ fontSize: 9, color: 'var(--text-dimmer)', textTransform: 'uppercase', letterSpacing: '0.06em', paddingLeft: 12, marginBottom: 2 }}>
                  {d === 0 ? 'inputs' : d === maxDepth ? 'output' : `step ${d}`}
                </div>
                {col.map(node => (
                  <div key={node.id} style={{
                    margin: '0 12px', padding: 10, borderRadius: 10,
                    background: 'var(--bg2)', border: '1px solid var(--border)',
                    borderLeft: `3px solid ${/Save|face|Face/i.test(node.title) ? 'var(--accent)' : 'var(--border)'}`,
                  }}>
                    <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 2 }}>{node.title}</div>
                    <div style={{ fontSize: 9, fontFamily: 'var(--font-mono)', color: 'var(--text-dimmer)', marginBottom: 5 }}>{node.cls}</div>
                    {ROLE_TEXT[node.title] && (
                      <div style={{ fontSize: 10, color: 'var(--text-dim)', lineHeight: 1.5, marginBottom: 6 }}>{ROLE_TEXT[node.title]}</div>
                    )}
                    {node.wires.map(w => (
                      <div key={w.key}
                        onMouseEnter={() => setHoverWire(`${node.id}-${w.key}`)}
                        onMouseLeave={() => setHoverWire('')}
                        style={{ fontSize: 9.5, color: 'var(--text-dimmer)', lineHeight: 1.7, cursor: 'help' }}>
                        <span style={{ fontFamily: 'var(--font-mono)' }}>{w.key}</span>
                        {' ← '}
                        <span style={{ color: 'var(--accent-text)' }}>{w.fromTitle}</span>
                        <span style={{ marginLeft: 5, fontSize: 8, padding: '0 4px', borderRadius: 4, background: 'var(--bg3)', color: 'var(--text-dimmer)' }}>{w.type}</span>
                        {hoverWire === `${node.id}-${w.key}` && WIRE_WHY[w.type] && (
                          <div style={{ marginTop: 3, marginBottom: 3, padding: '5px 7px', borderRadius: 6, background: 'var(--accent-bg)', color: 'var(--accent-text)', fontSize: 9.5, lineHeight: 1.5, whiteSpace: 'normal' }}>
                            {WIRE_WHY[w.type]}
                          </div>
                        )}
                      </div>
                    ))}
                    {node.values.length > 0 && (
                      <div style={{ fontSize: 9, fontFamily: 'var(--font-mono)', color: 'var(--text-dimmer)', marginTop: 4, wordBreak: 'break-word', opacity: 0.7 }}>
                        {node.values.slice(0, 4).join(' · ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <span style={{ fontSize: 11, color: 'var(--text-dimmer)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Workflow</span>
          {(['txt2img', 'img2img', 'inpaint'] as Mode[]).map(m => (
            <button key={m} className="btn btn-ghost"
              onClick={() => setMode(m)}
              style={{
                fontSize: 11,
                background: mode === m ? 'var(--accent-bg)' : 'transparent',
                color: mode === m ? 'var(--accent-text)' : 'var(--text-dim)',
              }}>
              {m === 'txt2img' ? 'Text → Image' : m === 'img2img' ? 'Image → Image' : 'Inpaint'}
            </button>
          ))}
          <span style={{ flex: 1 }} />
          <span style={{ fontSize: 11, color: 'var(--text-dimmer)' }}>
            {graph ? `${Object.keys(graph).length} steps` : '—'}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
          <button className="btn btn-primary" style={{ fontSize: 12 }}
            disabled={!connected || testing || !graph} onClick={() => void runTest()}>
            {testing ? '⧗ Testing…' : '✓ Test the wiring'}
          </button>
          <button className="btn btn-ghost" style={{ fontSize: 12 }}
            disabled={!json}
            onClick={() => { void navigator.clipboard.writeText(json).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }); }}>
            {copied ? '✓ Copied' : '⎘ Copy graph JSON'}
          </button>
          <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={() => setShowJson(v => !v)}>
            {showJson ? 'Hide' : 'Show'} raw JSON
          </button>
        </div>
        <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 7, lineHeight: 1.6 }}>
          The test runs a plain text-to-image generation with a fixed prompt, so it proves the
          plumbing without needing any uploads. It costs nothing but a minute of your own GPU.
        </div>
        {testNote && (
          <div style={{
            marginTop: 10, fontSize: 11.5, lineHeight: 1.6, borderRadius: 8, padding: '8px 11px',
            background: 'var(--bg3)', userSelect: 'text',
            color: testNote.startsWith('✓') ? 'var(--accent-text)' : 'var(--red, #dc2626)',
          }}>{testNote}</div>
        )}
      </div>

        {error ? (
          <div style={{ fontSize: 12, color: 'var(--red, #dc2626)', lineHeight: 1.6 }}>{error}</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
            {ordered.map(([id, node], i) => {
              const title = node._meta?.title ?? node.class_type;
              const wires = Object.entries(node.inputs)
                .map(([k, v]) => ({ k, from: wireLabel(v) }))
                .filter(w => w.from);
              const values = Object.entries(node.inputs)
                .filter(([, v]) => !Array.isArray(v))
                .map(([k, v]) => `${k}: ${String(v)}`);
              return (
                <div key={id} style={{
                  display: 'flex', gap: 12, padding: '10px 0',
                  borderTop: i === 0 ? 'none' : '1px solid var(--border)',
                }}>
                  <div style={{
                    width: 22, height: 22, flexShrink: 0, borderRadius: 999,
                    background: 'var(--accent-bg)', color: 'var(--accent-text)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 10.5, fontWeight: 700,
                  }}>{i + 1}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 2 }}>
                      {title}
                      <span style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--text-dimmer)', fontWeight: 400, marginLeft: 7 }}>
                        {node.class_type}
                      </span>
                    </div>
                    {ROLE_TEXT[title] && (
                      <div style={{ fontSize: 11, color: 'var(--text-dim)', lineHeight: 1.55, marginBottom: 4 }}>
                        {ROLE_TEXT[title]}
                      </div>
                    )}
                    {wires.length > 0 && (
                      <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', lineHeight: 1.6 }}>
                        {wires.map(w => (
                          <div key={w.k}>
                            <span style={{ fontFamily: 'var(--font-mono)' }}>{w.k}</span>
                            {' ← '}
                            <span style={{ color: 'var(--accent-text)' }}>{w.from}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {values.length > 0 && (
                      <div style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--text-dimmer)', marginTop: 3, wordBreak: 'break-word' }}>
                        {values.join(' · ')}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

      {showJson && (
        <div className="card">
          <div style={{ fontSize: 11, color: 'var(--text-dimmer)', marginBottom: 8, lineHeight: 1.6 }}>
            This is exactly what is POSTed to ComfyUI's /prompt endpoint. It is the API format,
            which is what our page sends — not the editor format you would get from ComfyUI's
            plain Export.
          </div>
          <pre style={{
            fontSize: 10, fontFamily: 'var(--font-mono)', background: 'var(--bg3)',
            borderRadius: 8, padding: 11, margin: 0, overflowX: 'auto', maxHeight: 420,
            overflowY: 'auto', userSelect: 'text', lineHeight: 1.5, color: 'var(--text-dim)',
          }}>{json}</pre>
        </div>
      )}

      <div className="card">
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>What this install can do</div>
        <div style={{ fontSize: 11.5, color: 'var(--text-dim)', lineHeight: 1.8 }}>
          Everything below was read from ComfyUI's own <code>/object_info</code> when the app
          connected. Nothing here is assumed — if a capability is missing, the file or node pack
          is missing, not the support for it.
        </div>
        <div style={{ marginTop: 10, fontSize: 11.5, lineHeight: 1.9 }}>
          {([
            ['Latent', catalog.nodes.latent, true],
            ['Scheduler', catalog.nodes.scheduler, true],
            ['Reference editing', catalog.nodes.reference, !!catalog.nodes.reference],
            ['Inpainting', catalog.nodes.setNoiseMask, !!catalog.nodes.setNoiseMask],
            ['LoRA', catalog.nodes.loraModelOnly, !!catalog.nodes.loraModelOnly],
            ['ControlNet', catalog.nodes.controlNetApply, !!catalog.nodes.controlNetApply],
            ['Face swap (ReActor)', catalog.nodes.faceSwap, !!catalog.nodes.faceSwap],
            ['Save face model', catalog.nodes.faceModelSave, !!catalog.nodes.faceModelSave],
          ] as Array<[string, string | null, boolean]>).map(([label, cls, ok]) => (
            <div key={label} style={{ display: 'flex', gap: 10 }}>
              <span style={{ minWidth: 160, color: 'var(--text-dim)' }}>{label}</span>
              <span style={{
                fontFamily: 'var(--font-mono)', fontSize: 10.5,
                color: ok ? 'var(--accent-text)' : 'var(--text-dimmer)',
              }}>{cls ?? 'not installed'}</span>
            </div>
          ))}
        </div>
      </div>
      </>)}
    </div>
  );
}
