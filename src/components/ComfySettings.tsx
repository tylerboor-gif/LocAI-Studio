import React, { useState } from 'react';
import {
  COMFY_ARCH_DEFAULTS, inferComfyArch, snap16,
  type ComfyUIState, type ComfyCatalog,
} from '../utils/comfy';

// ── unComfy settings rail (v3.2) ─────────────────────────────────────────────
// This is the part that replaces the node graph. Every wire ComfyUI makes you
// drag is a control here, grouped by what it does rather than by which box it
// lives in, and each group says in one sentence why it matters.
//
// Nothing in this file knows the name of a single one of the user's files.
// Every option comes from catalog, which came from ComfyUI's /object_info.

interface Props {
  state: ComfyUIState;
  onChange: (patch: Partial<ComfyUIState>) => void;
  catalog: ComfyCatalog;
  connected: boolean;
  mode: 'txt2img' | 'img2img' | 'inpaint';
  onRefresh: () => void;
  refreshing: boolean;
  onDiagnose: () => void;
  /** Builds a reusable face model from a photo. Resolves to a status line. */
  onSaveFaceModel?: (dataUri: string, name: string) => Promise<string>;

  /** Natural pixel size of the loaded source (inpaint/i2i). */
  sourceNatural?: { w: number; h: number } | null;
}

function Section({ title, hint, children, defaultOpen = true }: {
  title: string; hint?: string; children: React.ReactNode; defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div style={{ borderBottom: '1px solid var(--border)', paddingBottom: open ? 12 : 0, marginBottom: 12 }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          width: '100%', display: 'flex', alignItems: 'center', gap: 6, background: 'none',
          border: 'none', cursor: 'pointer', padding: '2px 0 8px', textAlign: 'left',
          fontSize: 11, fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase',
          color: 'var(--text-dim)',
        }}>
        <span style={{ fontSize: 9, transform: open ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s' }}>▶</span>
        {title}
      </button>
      {open && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {hint && <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', lineHeight: 1.55 }}>{hint}</div>}
          {children}
        </div>
      )}
    </div>
  );
}

function Field({ label, note, children }: { label: string; note?: string; children: React.ReactNode }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>{label}</span>
      {children}
      {note && <span style={{ fontSize: 10, color: 'var(--text-dimmer)', lineHeight: 1.5 }}>{note}</span>}
    </label>
  );
}

const selectStyle: React.CSSProperties = {
  width: '100%', fontSize: 12, padding: '5px 7px', borderRadius: 8,
  border: '1px solid var(--border)', background: 'var(--bg2)', color: 'var(--text)',
};

function Slider({ label, value, min, max, step, onChange, suffix, note, band }: {
  label: string; value: number; min: number; max: number; step: number;
  onChange: (v: number) => void; suffix?: string; note?: string;
  /** Shaded "typical" range drawn on the track, so the full range stays usable. */
  band?: [number, number];
}) {
  const pct = (n: number) => ((n - min) / (max - min)) * 100;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span style={{ fontSize: 11, color: 'var(--text-dim)', flex: 1 }}>{label}</span>
        <input
          type="number" value={value} min={min} max={max} step={step}
          onChange={e => onChange(Number(e.target.value))}
          style={{ width: 62, fontSize: 11, fontFamily: 'var(--font-mono)', padding: '2px 5px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg2)', color: 'var(--text)' }} />
        {suffix && <span style={{ fontSize: 10, color: 'var(--text-dimmer)' }}>{suffix}</span>}
      </div>
      <div style={{ position: 'relative' }}>
        {band && (
          <div aria-hidden style={{
            position: 'absolute', top: 'calc(50% - 3px)', height: 6, borderRadius: 3,
            // v4.7 — clamped. `band` is computed from an architecture's defaults
            // (e.g. steps ± 4), so a model with a default near a boundary pushed
            // the shaded band negative and it overflowed the track. Clamping
            // here rather than at every call site: the component owns its own
            // geometry. Found by Kimi.
            left: `${Math.max(0, Math.min(100, pct(band[0])))}%`,
            width: `${Math.max(0, Math.min(100, pct(band[1]))) - Math.max(0, Math.min(100, pct(band[0])))}%`,
            background: 'var(--accent-bg)', pointerEvents: 'none',
          }} />
        )}
        <input
          type="range" min={min} max={max} step={step} value={value}
          onChange={e => onChange(Number(e.target.value))}
          onDoubleClick={() => onChange(Number(((min + max) / 2).toFixed(2)))}
          style={{ width: '100%', accentColor: 'var(--accent)', position: 'relative' }} />
      </div>
      {note && <span style={{ fontSize: 10, color: 'var(--text-dimmer)', lineHeight: 1.5 }}>{note}</span>}
    </div>
  );
}

const RATIOS: Array<{ label: string; w: number; h: number }> = [
  { label: '1:1', w: 1024, h: 1024 },
  { label: '3:4', w: 896, h: 1152 },
  { label: '4:3', w: 1152, h: 896 },
  { label: '9:16', w: 768, h: 1344 },
  { label: '16:9', w: 1344, h: 768 },
];

export function ComfySettings({
  state, onChange, catalog, connected, mode, onRefresh, refreshing, onDiagnose, onSaveFaceModel, sourceNatural,
}: Props) {
  const [faceName, setFaceName] = useState('');
  const [faceSaving, setFaceSaving] = useState(false);
  const [faceNote, setFaceNote] = useState('');
  const arch = inferComfyArch(state.unet);
  const archDefaults = COMFY_ARCH_DEFAULTS[arch];
  const [workflowDraft, setWorkflowDraft] = useState(state.customWorkflow);

  // Model list combines both loaders, tagged, so the user picks a FILE and we
  // work out which loader it needs — rather than making them understand that
  // .gguf and .safetensors are loaded by different nodes. That distinction is
  // ComfyUI's problem, not theirs.
  const modelOptions = [
    ...catalog.ggufUnets.map(n => ({ name: n, gguf: true })),
    ...catalog.safeUnets.map(n => ({ name: n, gguf: false })),
  ];

  const memoryTight = catalog.totalMemoryMb > 0 && catalog.totalMemoryMb < 20000;

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <span style={{
          width: 7, height: 7, borderRadius: 999,
          background: connected ? 'var(--accent)' : 'var(--text-dimmer)',
        }} />
        <span style={{ fontSize: 11, color: connected ? 'var(--accent-text)' : 'var(--text-dimmer)' }}>
          {connected ? 'ComfyUI connected' : 'ComfyUI offline'}
        </span>
        <span style={{ flex: 1 }} />
        <button className="btn btn-ghost" style={{ fontSize: 10.5, padding: '2px 8px' }}
          disabled={refreshing} onClick={onRefresh}>
          {refreshing ? '…' : '↻ Rescan'}
        </button>
      </div>

      <Section
        title="Model"
        hint="Three files, always. The model does the drawing, the text encoder reads your prompt, and the VAE turns the result into pixels. Missing any one of them is the single most common failure.">
        <Field
          label="Model"
          note={state.unet
            ? (state.unetIsGguf
                ? 'GGUF — quantised, and the only Flux format that runs on Apple Silicon.'
                : 'safetensors — full precision. Check it is not an fp8 build.')
            : 'Nothing selected yet.'}>
          <select
            style={selectStyle}
            value={state.unet}
            onChange={e => {
              const chosen = modelOptions.find(m => m.name === e.target.value);
              const nextArch = inferComfyArch(e.target.value);
              const d = COMFY_ARCH_DEFAULTS[nextArch];
              // Architecture-aware defaults, same principle as the Forge page:
              // 4 steps at CFG 1 is right for klein distilled and flatly wrong
              // for SDXL. Adopt the model's numbers on switch.
              onChange({
                unet: e.target.value,
                unetIsGguf: !!chosen?.gguf,
                steps: d.steps, cfg: d.cfg, width: d.width, height: d.height,
              });
            }}>
            <option value="">— pick a model —</option>
            {modelOptions.map(m => (
              <option key={m.name} value={m.name}>{m.gguf ? '◆ ' : '○ '}{m.name}</option>
            ))}
          </select>
        </Field>
        {!modelOptions.length && connected && (
          <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', lineHeight: 1.55 }}>
            ComfyUI reports no models. They belong in <code>models/diffusion_models</code>.
            Put them there and press Rescan.
          </div>
        )}

        <Field label="Text encoder" note="FLUX.2 uses a Qwen3 encoder; FLUX.1 needs CLIP-L and T5 instead. Pairing the wrong one gives a shape-mismatch error.">
          <select style={selectStyle} value={state.clip} onChange={e => onChange({ clip: e.target.value, clipIsGguf: catalog.ggufClips.includes(e.target.value) })}>
            <option value="">— pick an encoder —</option>
            {catalog.clips.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </Field>

        {catalog.clipTypes.length > 0 && (
          <Field label="Encoder family" note="Tells ComfyUI how to interpret the encoder file. flux2 for FLUX.2, flux for FLUX.1.">
            <select style={selectStyle} value={state.clipType} onChange={e => onChange({ clipType: e.target.value })}>
              {catalog.clipTypes.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </Field>
        )}

        <Field label="VAE" note="Decodes the finished latent into an image. FLUX.2 uses flux2-vae; FLUX.1 uses ae.safetensors.">
          <select style={selectStyle} value={state.vae} onChange={e => onChange({ vae: e.target.value })}>
            <option value="">— pick a VAE —</option>
            {catalog.vaes.map(v => <option key={v} value={v}>{v}</option>)}
          </select>
        </Field>

        {archDefaults.note && (
          <div style={{ fontSize: 10.5, color: 'var(--accent-text)', background: 'var(--accent-bg)', borderRadius: 8, padding: '7px 9px', lineHeight: 1.55 }}>
            {archDefaults.note}
          </div>
        )}
        {memoryTight && (
          <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', lineHeight: 1.55 }}>
            ComfyUI reports {(catalog.totalMemoryMb / 1024).toFixed(0)} GB of shared memory.
            The model and the text encoder are loaded one after the other rather than together,
            which is what makes a 4B model workable here — but keep other apps closed.
          </div>
        )}
      </Section>

      {catalog.nodes.faceSwap && (
        <Section title="Face swap" defaultOpen={false}
          hint="Generate whatever you like, then put a specific face on it. This runs after the image is finished, so it never changes the composition you asked for.">
          <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 11, color: 'var(--text-dim)', cursor: 'pointer' }}>
            <input type="checkbox" checked={state.faceSwapEnabled}
              onChange={e => onChange({ faceSwapEnabled: e.target.checked })}
              style={{ accentColor: 'var(--accent)' }} />
            Swap a face into every generation
          </label>

          {state.faceSwapEnabled && (
            <>
              {catalog.faceModels.length > 0 && (
                <Field label="Saved face"
                  note="Build one once and every later prompt is just words — no file hunting.">
                  <select style={selectStyle} value={state.faceModel}
                    onChange={e => onChange({ faceModel: e.target.value })}>
                    <option value="">— use a photo instead —</option>
                    {catalog.faceModels.filter(m => m !== 'none').map(m => <option key={m} value={m}>{m}</option>)}
                  </select>
                </Field>
              )}

              {!state.faceModel && (
                <Field label="Face photo" note="One clear, front-facing photo. Used for this session only unless you save it below.">
                  <div
                    onDragOver={e => e.preventDefault()}
                    onDrop={e => {
                      e.preventDefault();
                      const f = e.dataTransfer.files?.[0];
                      if (!f) return;
                      const r = new FileReader();
                      r.onload = () => onChange({ faceSourceUri: String(r.result) });
                      r.readAsDataURL(f);
                    }}
                    style={{
                      border: '1.5px dashed var(--accent)', borderRadius: 10,
                      padding: state.faceSourceUri ? 10 : 20, minHeight: 120,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      textAlign: 'center', fontSize: 12, color: 'var(--text-dim)',
                      background: 'var(--accent-bg)', transition: 'border-color 0.15s',
                    }}>
                    {state.faceSourceUri ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%' }}>
                        <img src={state.faceSourceUri} alt="" style={{ width: 88, height: 88, objectFit: 'cover', borderRadius: 10 }} />
                        <span style={{ flex: 1, textAlign: 'left', fontSize: 12 }}>Face loaded</span>
                        <button className="btn btn-ghost" style={{ fontSize: 11 }}
                          onClick={() => onChange({ faceSourceUri: '' })}>✕ Remove</button>
                      </div>
                    ) : (
                      <label style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, width: '100%' }}>
                        <span style={{ fontSize: 26, lineHeight: 1 }}>⛆</span>
                        <span style={{ fontWeight: 600 }}>Drop a face photo here</span>
                        <span style={{ fontSize: 10.5, color: 'var(--text-dimmer)' }}>or click to browse — one clear, front-facing photo</span>
                        <input type="file" accept="image/*" style={{ display: 'none' }}
                          onChange={e => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            const r = new FileReader();
                            r.onload = () => onChange({ faceSourceUri: String(r.result) });
                            r.readAsDataURL(f);
                          }} />
                      </label>
                    )}
                  </div>
                </Field>
              )}

              {/* Build the reusable model. This is the whole point: do it once,
                  then "put me on a motorbike over the Grand Canyon" is one line. */}
              {onSaveFaceModel && catalog.nodes.faceModelSave && state.faceSourceUri && !state.faceModel && (
                <div style={{ display: 'flex', gap: 5 }}>
                  <input value={faceName} onChange={e => setFaceName(e.target.value)}
                    placeholder="Save this face as…" spellCheck={false}
                    style={{ flex: 1, minWidth: 0, fontSize: 11, padding: '5px 7px' }} />
                  <button className="btn btn-ghost" style={{ fontSize: 11, whiteSpace: 'nowrap' }}
                    disabled={!faceName.trim() || faceSaving}
                    onClick={async () => {
                      setFaceSaving(true);
                      setFaceNote(await onSaveFaceModel(state.faceSourceUri, faceName.trim()));
                      setFaceSaving(false);
                      setFaceName('');
                      onRefresh();
                    }}>{faceSaving ? '…' : '＋ Save face'}</button>
                </div>
              )}
              {faceNote && <div style={{ fontSize: 10, color: 'var(--text-dimmer)', lineHeight: 1.5 }}>{faceNote}</div>}

              {catalog.faceRestorers.length > 0 && (
                <Field label="Face restore" note="Cleans up the swapped face. GFPGAN and CodeFormer are the usual choices; 'none' is fastest.">
                  <select style={selectStyle} value={state.faceRestoreModel}
                    onChange={e => onChange({ faceRestoreModel: e.target.value })}>
                    {catalog.faceRestorers.map(m => <option key={m} value={m}>{m}</option>)}
                  </select>
                </Field>
              )}
              {state.faceRestoreModel !== 'none' && (
                <Slider label="Restore strength" value={state.faceRestoreVisibility} min={0} max={1} step={0.05}
                  onChange={v => onChange({ faceRestoreVisibility: v })}
                  note="How much of the restored face to blend back in. If restore looks plastic or over-smoothed, lower this to ~0.5 — you keep the swap but let the original texture show through." />
              )}
              {/* v3.3.4: CodeFormer fidelity weight — the real fix for bad
                  restores. Low = the restorer invents a smooth, generic face
                  (the "plastic" look); high = it stays faithful to the swapped
                  face's actual detail. Only applies to CodeFormer. */}
              {state.faceRestoreModel !== 'none' && /codeformer/i.test(state.faceRestoreModel) && (
                <Slider label="CodeFormer fidelity" value={state.codeformerWeight} min={0} max={1} step={0.05}
                  onChange={v => onChange({ codeformerWeight: v })}
                  note="Higher keeps the swapped face's real detail; lower lets CodeFormer smooth and reinvent it (often the cause of a waxy, generic look). Try 0.7–0.9 if restores look too plastic." />
              )}
              {/* v3.3.2: multi-face mapping within a single image. ReActor takes
                  comma-separated indices — faces are numbered left to right. */}
              <Field label="Faces to replace"
                note="Which face(s) in the generated image to swap, numbered left to right from 0. Comma-separated, e.g. 0,1 to replace the first two. Leave 0 for a single face.">
                <input
                  value={state.faceIndexInput}
                  onChange={e => onChange({ faceIndexInput: e.target.value.replace(/[^0-9,]/g, '') })}
                  placeholder="0"
                  style={{ width: '100%', fontSize: 12, padding: '5px 8px', fontFamily: 'var(--font-mono)' }} />
              </Field>
              <Field label="Faces to take from source"
                note="Which face(s) from your source photo or model to use, in the same order. e.g. 0,1 pairs source face 0 → image face 0, source 1 → image 1.">
                <input
                  value={state.faceIndexSource}
                  onChange={e => onChange({ faceIndexSource: e.target.value.replace(/[^0-9,]/g, '') })}
                  placeholder="0"
                  style={{ width: '100%', fontSize: 12, padding: '5px 8px', fontFamily: 'var(--font-mono)' }} />
              </Field>
              <div style={{ fontSize: 10, color: 'var(--text-dimmer)', lineHeight: 1.55 }}>
                First run downloads the swap and detection models — a few hundred MB, and it
                will look frozen while it does. Subsequent runs are quick.
              </div>
            </>
          )}
        </Section>
      )}

      <Section title="Sampling" hint="How many passes the model makes, and how hard it is pushed toward your prompt.">
        <Slider label="Steps" value={state.steps} min={1} max={60} step={1}
          band={[archDefaults.steps - 1, archDefaults.steps + 4]}
          onChange={v => onChange({ steps: Math.round(v) })}
          note={arch === 'flux2-klein-distilled'
            ? 'This model is distilled to 4. Going higher costs time and changes almost nothing.'
            : 'More steps refine detail, with diminishing returns past about 30.'} />
        <Slider label="CFG" value={state.cfg} min={0} max={15} step={0.1}
          band={[archDefaults.cfg - 0.5, archDefaults.cfg + 0.5]}
          onChange={v => onChange({ cfg: v })}
          note="How strictly to follow the prompt. Distilled Flux models are trained for 1 — raising it usually just burns the image, but it does switch the negative prompt on." />
        <Field label="Sampler">
          <select style={selectStyle} value={state.sampler} onChange={e => onChange({ sampler: e.target.value })}>
            {(catalog.samplers.length ? catalog.samplers : [state.sampler]).map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Schedule" note="Ignored for FLUX.2, which uses its own scheduler. It matters for inpainting and for non-Flux models.">
          <select style={selectStyle} value={state.scheduler} onChange={e => onChange({ scheduler: e.target.value })}>
            {(catalog.schedulers.length ? catalog.schedulers : [state.scheduler]).map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </Field>
      </Section>

      <Section title="Size" hint="Flux-class models are trained around one megapixel. Going much larger duplicates subjects rather than adding detail.">
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          {RATIOS.map(r => {
            const active = state.width === r.w && state.height === r.h;
            return (
              <button key={r.label} className="btn btn-ghost"
                onClick={() => onChange({ width: r.w, height: r.h })}
                style={{
                  fontSize: 10.5, padding: '3px 9px',
                  background: active ? 'var(--accent-bg)' : 'transparent',
                  color: active ? 'var(--accent-text)' : 'var(--text-dim)',
                }}>
                {r.label}
              </button>
            );
          })}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <div style={{ gridColumn: '1 / -1', width: '100%' }}>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={!sourceNatural}
              title={sourceNatural ? `Set size to source ${sourceNatural.w}×${sourceNatural.h}` : 'Load a source image first'}
              onClick={() => {
                if (!sourceNatural) return;
                const w = snap16(sourceNatural.w);
                const h = snap16(sourceNatural.h);
                onChange({ width: w, height: h });
                window.dispatchEvent(new CustomEvent('locai-size-preview', { detail: { w, h } }));
              }}
              style={{
                width: '100%', marginBottom: 10, fontSize: 11.5, justifyContent: 'center',
                opacity: sourceNatural ? 1 : 0.45,
              }}
            >⤢ Match source{sourceNatural ? ` (${sourceNatural.w}×${sourceNatural.h})` : ''}</button>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-dimmer)', marginBottom: 2 }}>
              <span>Width</span><span style={{ fontFamily: 'var(--font-mono)' }}>{state.width}</span>
            </div>
            <input type="range" min={256} max={2048} step={16} value={state.width}
              onChange={e => {
                const w = snap16(Number(e.target.value));
                onChange({ width: w });
                window.dispatchEvent(new CustomEvent('locai-size-preview', { detail: { w, h: state.height } }));
              }}
              style={{ width: '100%', display: 'block', accentColor: 'var(--accent)', margin: 0 }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-dimmer)', margin: '10px 0 2px' }}>
              <span>Height</span><span style={{ fontFamily: 'var(--font-mono)' }}>{state.height}</span>
            </div>
            <input type="range" min={256} max={2048} step={16} value={state.height}
              onChange={e => {
                const h = snap16(Number(e.target.value));
                onChange({ height: h });
                window.dispatchEvent(new CustomEvent('locai-size-preview', { detail: { w: state.width, h } }));
              }}
              style={{ width: '100%', display: 'block', accentColor: 'var(--accent)', margin: 0 }} />
          </div>
        </div>
        <div style={{ fontSize: 10, color: 'var(--text-dimmer)' }}>
          Snapped to multiples of 16 — an odd number surfaces later as an unreadable matrix-shape error.
        </div>
        <Slider label="Batch" value={state.batchSize} min={1} max={4} step={1}
          onChange={v => onChange({ batchSize: Math.round(v) })}
          note="Images per run. On shared memory, more than one or two is usually slower than running them in sequence." />
      </Section>

      <Section title="Seed" hint="The seed is what makes a result reproducible: the same seed with the same settings gives the same image, permanently.">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input type="number" value={state.seed}
            onChange={e => onChange({ seed: Number(e.target.value) })}
            style={{ ...selectStyle, fontFamily: 'var(--font-mono)', flex: 1 }} />
          <button className="btn btn-ghost" style={{ fontSize: 10.5, padding: '3px 9px' }}
            onClick={() => onChange({ seed: Math.floor(Math.random() * 2 ** 31) })}>🎲</button>
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 11, color: 'var(--text-dim)', cursor: 'pointer' }}>
          <input type="checkbox" checked={state.seedLocked}
            onChange={e => onChange({ seedLocked: e.target.checked })}
            style={{ accentColor: 'var(--accent)' }} />
          Lock this seed
        </label>
      </Section>

      {(mode === 'img2img' || mode === 'inpaint') && (
        <Section title={mode === 'inpaint' ? 'Inpainting' : 'Source influence'}>
          {mode === 'inpaint' && (
            <>
              <Slider label="Denoise" value={state.denoise} min={0.1} max={1} step={0.05}
                band={[0.5, 0.9]} onChange={v => onChange({ denoise: v })}
                note="How far the repaint may stray from what was there. 0.5 nudges, 0.9 replaces." />
              <Slider label="Grow mask" value={state.growMask} min={0} max={64} step={1}
                onChange={v => onChange({ growMask: Math.round(v) })}
                note="Expands your painted area outwards, which hides the seam. A few pixels is usually enough." />
              <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 11, color: 'var(--text-dim)', cursor: 'pointer' }}>
                <input type="checkbox" checked={state.maskInvert}
                  onChange={e => onChange({ maskInvert: e.target.checked })}
                  style={{ accentColor: 'var(--accent)' }} />
                Invert — change everything <em>except</em> what you painted
              </label>
            </>
          )}
          {mode === 'img2img' && (
            <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', lineHeight: 1.6 }}>
              FLUX.2 edits by attaching your image as a <strong>reference</strong> rather than by
              partially denoising it, so there is no strength dial here — the model decides how much
              to keep based on what you ask for. Describe the change, not the whole scene.
            </div>
          )}
        </Section>
      )}

      <Section title="LoRAs &amp; embeddings" defaultOpen={false}
          hint="Stacked as structured values and only written into the graph at send time, so saved prompts and Gallery redo restore your exact slider positions.">
        {!catalog.loras.length && (
          <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', lineHeight: 1.6 }}>
            ComfyUI reports no LoRAs. They belong in <code>models/loras/</code> — put them
            there and press Rescan above. The picker appears as soon as ComfyUI can see a file.
            {!catalog.nodes.loraModelOnly && (
              <> This install also has no LoRA loader node, which is unusual — check that
              ComfyUI is up to date.</>
            )}
          </div>
        )}
        {catalog.loras.length > 0 && (
          <>
          {state.loras.map((l, i) => (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 4, background: 'var(--bg3)', borderRadius: 8, padding: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <select style={{ ...selectStyle, flex: 1 }} value={l.name}
                  onChange={e => onChange({ loras: state.loras.map((x, j) => j === i ? { ...x, name: e.target.value } : x) })}>
                  <option value="">— pick a LoRA —</option>
                  {catalog.loras.map(n => <option key={n} value={n}>{n}</option>)}
                </select>
                <button className="btn btn-ghost" style={{ fontSize: 11, padding: '2px 7px' }}
                  onClick={() => onChange({ loras: state.loras.filter((_, j) => j !== i) })}>✕</button>
              </div>
              <Slider label="Weight" value={l.weight} min={-5} max={5} step={0.05} band={[0, 1.5]}
                onChange={v => onChange({ loras: state.loras.map((x, j) => j === i ? { ...x, weight: v } : x) })} />
            </div>
          ))}
          <button className="btn btn-ghost" style={{ fontSize: 11 }}
            onClick={() => onChange({ loras: [...state.loras, { name: '', weight: 1 }] })}>
            + Add LoRA
          </button>
          <div style={{ fontSize: 10, color: 'var(--text-dimmer)', lineHeight: 1.5, marginBottom: 6 }}>
            LoRA must match the loaded UNET family (e.g. Flux2 LoRA with a Flux2 checkpoint). A mismatched file fails at apply time with a shape error — that is not a Studio bug.
          </div>
          <div style={{ fontSize: 10, color: 'var(--text-dimmer)', lineHeight: 1.5 }}>
            Range is −5 to 5 because slider and LECO LoRAs are built around extremes. The shaded band
            is the typical 0–1.5; double-click a slider to reset it.
          </div>
          </>
        )}
        <div style={{ fontSize: 10, color: 'var(--text-dimmer)', lineHeight: 1.6, borderTop: '1px solid var(--border)', paddingTop: 8 }}>
          <strong>Textual embeddings</strong> are deliberately absent. They are trained against a
          CLIP text encoder, and FLUX.2 does not use one — it reads your prompt with a Qwen3
          language model, so an SD or SDXL embedding has nothing to attach to. There is no
          field because there is nothing that would work in it. Put the description in the
          prompt instead; Flux follows plain language far better than SDXL did.
        </div>
      </Section>

      {catalog.controlNets.length > 0 && (
        <Section title="ControlNet" defaultOpen={false}
          hint="Guides composition from a reference image — pose, depth, edges — instead of leaving it to chance. The reference is the source image on this page.">
          {mode === 'txt2img' ? (
            <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', lineHeight: 1.6 }}>
              ControlNet needs a reference image to read structure from, and this page has
              none. Switch to <strong>Image → Image</strong> or <strong>Inpaint</strong>,
              drop your reference there, and this section becomes active.
            </div>
          ) : (
            <>
              <Field label="Model" note="Must match your checkpoint's architecture — an SDXL ControlNet on a Flux model gives a shape error, not a bad picture.">
                <select style={selectStyle} value={state.controlNet}
                  onChange={e => onChange({ controlNet: e.target.value })}>
                  <option value="">Off</option>
                  {catalog.controlNets.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </Field>
              {state.controlNet && (
                <>
                  <Slider label="Weight" value={state.controlNetStrength} min={0} max={2} step={0.05}
                    band={[0.5, 1.1]} onChange={v => onChange({ controlNetStrength: v })}
                    note="How hard it holds you to the reference structure. Past about 1.2 it starts fighting the prompt." />
                  <Slider label="Start" value={state.controlNetStart} min={0} max={1} step={0.05}
                    onChange={v => onChange({ controlNetStart: v })}
                    note="Fraction of the run before guidance begins. 0 is from the first step." />
                  <Slider label="End" value={state.controlNetEnd} min={0} max={1} step={0.05}
                    onChange={v => onChange({ controlNetEnd: v })}
                    note="Releasing early (around 0.8) lets the model finish detail freely and usually looks better." />
                  <div style={{ fontSize: 10, color: 'var(--text-dimmer)', lineHeight: 1.55 }}>
                    The source image is passed straight through as the hint. If your ControlNet
                    expects a preprocessed map — a depth pass or an edge map rather than a photo —
                    run that step in ComfyUI and drop the result here as the source.
                  </div>
                </>
              )}
            </>
          )}
        </Section>
      )}

      <Section title="Advanced: your own workflow" defaultOpen={false}
        hint="If you build something in ComfyUI that this page cannot express, paste its exported API JSON here and we will run yours instead — substituting your prompt, seed, size and model into it. This page should never be a ceiling.">
        <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 11, color: 'var(--text-dim)', cursor: 'pointer' }}>
          <input type="checkbox" checked={state.useCustomWorkflow}
            disabled={!state.customWorkflow.trim()}
            onChange={e => onChange({ useCustomWorkflow: e.target.checked })}
            style={{ accentColor: 'var(--accent)' }} />
          Use my workflow instead of the built-in one
        </label>
        <textarea
          value={workflowDraft}
          onChange={e => setWorkflowDraft(e.target.value)}
          rows={5}
          placeholder='Paste the JSON from ComfyUI → Workflow → Export (API)'
          style={{ width: '100%', fontSize: 10.5, fontFamily: 'var(--font-mono)', lineHeight: 1.45, resize: 'vertical', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg2)', color: 'var(--text)', padding: 7 }} />
        <div style={{ display: 'flex', gap: 6 }}>
          <button className="btn btn-ghost" style={{ fontSize: 11 }}
            onClick={() => {
              try {
                JSON.parse(workflowDraft);
                onChange({ customWorkflow: workflowDraft, useCustomWorkflow: true });
              } catch {
                onChange({ customWorkflow: '', useCustomWorkflow: false });
              }
            }}>Save workflow</button>
          {state.customWorkflow && (
            <button className="btn btn-ghost" style={{ fontSize: 11 }}
              onClick={() => { setWorkflowDraft(''); onChange({ customWorkflow: '', useCustomWorkflow: false }); }}>Clear</button>
          )}
        </div>
        <div style={{ fontSize: 10, color: 'var(--text-dimmer)', lineHeight: 1.5 }}>
          It must be <strong>Export (API)</strong>, not plain Export — the plain one saves canvas
          positions rather than a runnable graph.
        </div>
      </Section>

      {catalog.controlNets.length === 0 && connected && (
        <div style={{ fontSize: 10, color: 'var(--text-dimmer)', lineHeight: 1.55, marginBottom: 12 }}>
          <strong>ControlNet</strong> — ComfyUI reports none installed. Drop model files in
          <code> models/controlnet/</code> and press Rescan; the controls appear on the
          Image → Image and Inpaint pages once one is found. Note that ControlNets are
          architecture-specific and FLUX.2 is new enough that few exist for it yet.
        </div>
      )}

      <button className="btn btn-ghost" style={{ fontSize: 11, alignSelf: 'flex-start' }} onClick={onDiagnose}>
        ▤ Backend &amp; diagnostics →
      </button>
    </div>
  );
}
