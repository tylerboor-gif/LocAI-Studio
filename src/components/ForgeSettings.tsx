import React, { useState } from 'react';
import type { ForgeCatalog, ForgeUIState, LoraRef, PresetName } from '../utils/forge';
import { getPreset, savePreset, inferArch, ARCH_DEFAULTS } from '../utils/forge';
import type { ForgeNamed } from '../utils/forge';

// ── Forge settings rail (v3.0) ───────────────────────────────────────────────
// Everything here is populated from what the BACKEND reports — no model name,
// path or count is hardcoded, so an install with four hundred LoRAs and one with
// none both work unchanged.

interface Props {
  state: ForgeUIState;
  onChange: (patch: Partial<ForgeUIState>) => void;
  catalog: ForgeCatalog;
  connected: boolean;
  mode: 'txt2img' | 'img2img' | 'inpaint';
  onInsertEmbedding?: (token: string) => void;
  onRefresh?: () => void;
  refreshing?: boolean;
  modules?: ForgeNamed[];
  onDiagnose?: () => void;
  sourceNatural?: { w: number; h: number } | null;
}

const SIZE_PRESETS: Array<[string, number, number]> = [
  ['1024²', 1024, 1024],
  ['832×1216', 832, 1216],
  ['1216×832', 1216, 832],
  ['768²', 768, 768],
];

function Row({ label, value, children }: { label: string; value?: string; children?: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 11 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
        <span style={{ fontSize: 10.5, color: 'var(--text-dimmer)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</span>
        {value && <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent-text)', fontFamily: 'var(--font-mono)' }}>{value}</span>}
      </div>
      {children}
    </div>
  );
}

const selectStyle: React.CSSProperties = {
  width: '100%', fontSize: 11.5, padding: '6px 8px', borderRadius: 8,
  background: 'var(--bg3)', color: 'var(--text-dim)', border: '1px solid var(--border)',
};

/** LoRA weights legitimately run −5…5 (slider LoRAs invert; detail LoRAs push
 *  past 1). Rather than clamp the range, the track shades the 0–1.5 zone where
 *  most style LoRAs behave, so the full span stays available but the sane part
 *  is visible. Double-click the slider to snap back to 1.0. */
function LoraRow({ lora, onChange, onRemove, triggers }: {
  lora: LoraRef;
  onChange: (weight: number) => void;
  onRemove: () => void;
  triggers?: string[];
}) {
  return (
    <div style={{ background: 'var(--bg3)', borderRadius: 9, padding: '7px 8px', marginBottom: 5 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
        <span style={{ fontSize: 11, fontWeight: 600, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{lora.name}</span>
        <input
          type="number" min={-5} max={5} step={0.05} value={lora.weight}
          onChange={e => onChange(Number(e.target.value))}
          style={{ width: 52, fontSize: 10.5, padding: '2px 5px', fontFamily: 'var(--font-mono)' }} />
        <button onClick={onRemove} title="Remove"
          style={{ background: 'none', border: 'none', color: 'var(--text-dimmer)', cursor: 'pointer', fontSize: 11, padding: 2, lineHeight: 1 }}>✕</button>
      </div>
      <div style={{ position: 'relative', height: 14 }}>
        {/* typical band: 0 → 1.5 across a −5…5 track */}
        <div aria-hidden style={{
          position: 'absolute', left: '50%', width: '15%', top: 5, height: 4,
          background: 'var(--accent-bg)', borderRadius: 2, pointerEvents: 'none',
        }} />
        <input
          type="range" min={-5} max={5} step={0.05} value={lora.weight}
          onChange={e => onChange(Number(e.target.value))}
          onDoubleClick={() => onChange(1)}
          title="Double-click to reset to 1.0 · shaded band is the typical range"
          style={{ width: '100%', accentColor: 'var(--accent)', cursor: 'pointer', position: 'relative', margin: 0 }} />
      </div>
      {triggers && triggers.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, marginTop: 5 }}>
          {triggers.slice(0, 4).map(t => (
            <span key={t} style={{ fontSize: 9.5, padding: '1px 6px', borderRadius: 999, background: 'var(--bg2)', color: 'var(--text-dimmer)' }}>{t}</span>
          ))}
        </div>
      )}
    </div>
  );
}

export function ForgeSettings({ state, onChange, catalog, connected, mode, onInsertEmbedding, onRefresh, refreshing, modules = [], onDiagnose, sourceNatural}: Props) {
  const [loraPick, setLoraPick] = useState('');
  const [embedPick, setEmbedPick] = useState('');
  const [savedFlash, setSavedFlash] = useState<PresetName | null>(null);

  function applyPreset(name: PresetName) {
    const { fields } = getPreset(state.checkpoint, name);
    onChange(fields);
  }

  if (!connected) {
    return (
      <div style={{ padding: 14, fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.65 }}>
        <div style={{ fontWeight: 600, marginBottom: 6 }}>No backend</div>
        Start Forge with the API enabled, then open the Backend tab — it has the
        launch command and a connection test.
      </div>
    );
  }

  return (
    <div style={{ padding: '12px 12px 28px' }}>
      <div style={{ display: 'flex', gap: 4, marginBottom: 12, flexWrap: 'wrap' }}>
        {(['draft', 'balanced', 'quality'] as PresetName[]).map(p => {
          const { saved } = getPreset(state.checkpoint, p);
          return (
            <button key={p} onClick={() => applyPreset(p)}
              title={saved ? `Your saved ${p} for this checkpoint` : `Starting point — save your own once you find it`}
              style={{
                flex: 1, fontSize: 10.5, padding: '5px 4px', borderRadius: 999, border: 'none', cursor: 'pointer',
                background: 'var(--bg3)', color: saved ? 'var(--accent-text)' : 'var(--text-dimmer)',
                fontWeight: saved ? 700 : 400, textTransform: 'capitalize',
              }}>{p}{saved ? '' : ' ·'}</button>
          );
        })}
      </div>

      <Row label="Checkpoint">
        <select
          value={state.checkpoint}
          onChange={e => {
            const title = e.target.value;
            const arch = inferArch(catalog.models.find(m => m.title === title)?.name || title);
            const saved = getPreset(title, 'balanced');
            // A saved preset for this checkpoint wins; otherwise adopt the
            // architecture's native size and step count rather than carrying
            // over numbers that suited a different model family.
            onChange(saved.saved
              ? { checkpoint: title, modules: [], ...saved.fields }
              : {
                checkpoint: title,
                // Always drop the previous attachment: modules are a persistent
                // server-side setting, and carrying one model's across to
                // another is what broke every checkpoint in v3.1.
                modules: [],
                width: ARCH_DEFAULTS[arch].width,
                height: ARCH_DEFAULTS[arch].height,
                steps: ARCH_DEFAULTS[arch].steps,
                cfgScale: ARCH_DEFAULTS[arch].cfgScale,
              });
          }}
          style={selectStyle}>
          <option value="">{catalog.currentModel || 'Backend default'}</option>
          {catalog.models.map(m => <option key={m.title} value={m.title}>{m.name}</option>)}
        </select>
        {(() => {
          const arch = inferArch(catalog.models.find(m => m.title === state.checkpoint)?.name || state.checkpoint);
          const note = ARCH_DEFAULTS[arch].note;
          return note ? (
            <div style={{ fontSize: 10, color: 'var(--text-dimmer)', marginTop: 5, lineHeight: 1.5 }}>{note}</div>
          ) : null;
        })()}
        {catalog.models.length === 0 && (
          <div style={{ fontSize: 10, color: 'var(--text-dimmer)', marginTop: 4 }}>
            No checkpoints found — drop .safetensors files in Forge's models folder and hit refresh.
          </div>
        )}
      </Row>

      {catalog.vaes.length > 0 && (
        <Row label="VAE">
          <select value={state.vae} onChange={e => onChange({ vae: e.target.value })} style={selectStyle}>
            <option value="">Automatic</option>
            {catalog.vaes.map(v => <option key={v.name} value={v.name}>{v.name}</option>)}
          </select>
        </Row>
      )}

      <Row label="Sampler">
        <select value={state.sampler} onChange={e => onChange({ sampler: e.target.value })} style={selectStyle}>
          {catalog.samplers.length === 0 && <option value={state.sampler}>{state.sampler}</option>}
          {catalog.samplers.map(s => <option key={s.name} value={s.name}>{s.name}</option>)}
        </select>
      </Row>

      {catalog.schedulers.length > 0 && (
        <Row label="Scheduler">
          <select value={state.scheduler} onChange={e => onChange({ scheduler: e.target.value })} style={selectStyle}>
            {catalog.schedulers.map(s => <option key={s.name} value={s.name}>{s.label ?? s.name}</option>)}
          </select>
        </Row>
      )}

      <Row label="Steps" value={String(state.steps)}>
        <input type="range" min={1} max={80} step={1} value={state.steps}
          onChange={e => onChange({ steps: Number(e.target.value) })}
          style={{ width: '100%', accentColor: 'var(--accent)' }} />
      </Row>

      <Row label="CFG scale" value={state.cfgScale.toFixed(1)}>
        <input type="range" min={1} max={20} step={0.5} value={state.cfgScale}
          onChange={e => onChange({ cfgScale: Number(e.target.value) })}
          style={{ width: '100%', accentColor: 'var(--accent)' }} />
      </Row>

      {(mode === 'img2img' || mode === 'inpaint') && (
        <Row label="Denoising" value={state.denoisingStrength.toFixed(2)}>
          <input type="range" min={0} max={1} step={0.01} value={state.denoisingStrength}
            onChange={e => onChange({ denoisingStrength: Number(e.target.value) })}
            style={{ width: '100%', accentColor: 'var(--accent)' }} />
          <div style={{ fontSize: 10, color: 'var(--text-dimmer)', marginTop: 2 }}>
            Low keeps the original, high reinvents it.
          </div>
        </Row>
      )}

      <Row label="Size" value={`${state.width}×${state.height}`}>
        <button
          type="button"
          disabled={!sourceNatural}
          title={sourceNatural ? `Set size to source ${sourceNatural.w}×${sourceNatural.h}` : 'Load a source image first'}
          onClick={() => {
            if (!sourceNatural) return;
            const w = Math.max(8, Math.floor(sourceNatural.w / 8) * 8);
            const h = Math.max(8, Math.floor(sourceNatural.h / 8) * 8);
            onChange({ width: w, height: h });
            window.dispatchEvent(new CustomEvent('locai-size-preview', { detail: { w, h } }));
          }}
          style={{
            width: '100%', marginBottom: 8, fontSize: 11.5, padding: '6px 8px', borderRadius: 8,
            border: '1px solid var(--border)', cursor: sourceNatural ? 'pointer' : 'not-allowed',
            background: sourceNatural ? 'var(--accent-bg)' : 'var(--bg3)',
            color: sourceNatural ? 'var(--accent-text)' : 'var(--text-dimmer)',
            opacity: sourceNatural ? 1 : 0.5,
          }}
        >⤢ Match source{sourceNatural ? ` (${sourceNatural.w}×${sourceNatural.h})` : ''}</button>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, marginBottom: 8 }}>
          {SIZE_PRESETS.map(([label, w, h]) => {
            const on = state.width === w && state.height === h;
            return (
              <button key={label} onClick={() => { onChange({ width: w, height: h }); window.dispatchEvent(new CustomEvent('locai-size-preview', { detail: { w, h } })); }}
                style={{
                  fontSize: 10.5, padding: '4px 0', borderRadius: 7, border: 'none', cursor: 'pointer',
                  background: on ? 'var(--accent-bg)' : 'var(--bg3)',
                  color: on ? 'var(--accent-text)' : 'var(--text-dimmer)', fontWeight: on ? 700 : 400,
                }}>{label}</button>
            );
          })}
        </div>
        <div style={{ marginBottom: 8, width: '100%' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-dimmer)', marginBottom: 2 }}>
            <span>Width</span><span style={{ fontFamily: 'var(--font-mono)' }}>{state.width}</span>
          </div>
          <input type="range" min={64} max={2048} step={8} value={state.width}
            onChange={e => {
              const w = Number(e.target.value);
              onChange({ width: w });
              window.dispatchEvent(new CustomEvent('locai-size-preview', { detail: { w, h: state.height } }));
            }}
            style={{ width: '100%', display: 'block', accentColor: 'var(--accent)', margin: 0 }} />
        </div>
        <div style={{ marginBottom: 6, width: '100%' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-dimmer)', marginBottom: 2 }}>
            <span>Height</span><span style={{ fontFamily: 'var(--font-mono)' }}>{state.height}</span>
          </div>
          <input type="range" min={64} max={2048} step={8} value={state.height}
            onChange={e => {
              const h = Number(e.target.value);
              onChange({ height: h });
              window.dispatchEvent(new CustomEvent('locai-size-preview', { detail: { w: state.width, h } }));
            }}
            style={{ width: '100%', display: 'block', accentColor: 'var(--accent)', margin: 0 }} />
        </div>
        <div style={{ fontSize: 10, color: 'var(--text-dimmer)', lineHeight: 1.45 }}>
          Match source or drag the full-width sliders. Accent overlay flashes on the canvas.
        </div>
      </Row>

      <Row label="Seed">
        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <input type="number" value={state.seed}
            onChange={e => onChange({ seed: Number(e.target.value) })}
            style={{ flex: 1, minWidth: 0, fontSize: 10.5, padding: '5px 7px', fontFamily: 'var(--font-mono)' }} />
          <button onClick={() => onChange({ seedLocked: !state.seedLocked })}
            title={state.seedLocked ? 'Locked — reused every run' : 'Unlocked — new seed each run'}
            style={{
              fontSize: 11, padding: '4px 8px', borderRadius: 7, border: 'none', cursor: 'pointer',
              background: state.seedLocked ? 'var(--accent-bg)' : 'var(--bg3)',
              color: state.seedLocked ? 'var(--accent-text)' : 'var(--text-dimmer)',
            }}>{state.seedLocked ? '🔒' : '🔓'}</button>
          <button onClick={() => onChange({ seed: -1, seedLocked: false })} title="Randomize"
            style={{ fontSize: 11, padding: '4px 8px', borderRadius: 7, border: 'none', cursor: 'pointer', background: 'var(--bg3)', color: 'var(--text-dimmer)' }}>⚄</button>
        </div>
      </Row>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 8px', borderRadius: 8, background: 'var(--bg3)', marginBottom: 5 }}>
        <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>Hires fix</span>
        <input type="checkbox" checked={state.hiresFix} onChange={e => onChange({ hiresFix: e.target.checked })}
          style={{ accentColor: 'var(--accent)' }} />
      </div>
      {state.hiresFix && (
        <div style={{ paddingLeft: 8, marginBottom: 6 }}>
          <Row label="Upscale by" value={`${state.hrScale}×`}>
            <input type="range" min={1} max={3} step={0.25} value={state.hrScale}
              onChange={e => onChange({ hrScale: Number(e.target.value) })}
              style={{ width: '100%', accentColor: 'var(--accent)' }} />
          </Row>
          {catalog.upscalers.length > 0 && (
            <select value={state.hrUpscaler} onChange={e => onChange({ hrUpscaler: e.target.value })} style={selectStyle}>
              {catalog.upscalers.map(u => <option key={u.name} value={u.name}>{u.name}</option>)}
            </select>
          )}
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 8px', borderRadius: 8, background: 'var(--bg3)', marginBottom: 12 }}>
        <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>Restore faces</span>
        <input type="checkbox" checked={state.restoreFaces} onChange={e => onChange({ restoreFaces: e.target.checked })}
          style={{ accentColor: 'var(--accent)' }} />
      </div>

      {mode === 'inpaint' && (
        <>
          <Row label="Mask blur" value={String(state.maskBlur)}>
            <input type="range" min={0} max={64} step={1} value={state.maskBlur}
              onChange={e => onChange({ maskBlur: Number(e.target.value) })}
              style={{ width: '100%', accentColor: 'var(--accent)' }} />
          </Row>
          <Row label="Masked content">
            <select value={state.inpaintingFill} onChange={e => onChange({ inpaintingFill: Number(e.target.value) })} style={selectStyle}>
              <option value={0}>fill</option>
              <option value={1}>original</option>
              <option value={2}>latent noise</option>
              <option value={3}>latent nothing</option>
            </select>
          </Row>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 8px', borderRadius: 8, background: 'var(--bg3)', marginBottom: 5 }}>
            <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>Only masked</span>
            <input type="checkbox" checked={state.inpaintFullRes} onChange={e => onChange({ inpaintFullRes: e.target.checked })}
              style={{ accentColor: 'var(--accent)' }} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 8px', borderRadius: 8, background: 'var(--bg3)', marginBottom: 12 }}>
            <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>Invert mask</span>
            <input type="checkbox" checked={state.maskInvert} onChange={e => onChange({ maskInvert: e.target.checked })}
              style={{ accentColor: 'var(--accent)' }} />
          </div>
        </>
      )}

      {(() => {
        const arch = inferArch(catalog.models.find(m => m.title === state.checkpoint)?.name || state.checkpoint);
        const isFluxLike = arch === 'flux' || arch === 'sd3';
        // v3.2.5: the Flux module UI is GONE from this page.
        //
        // forge_additional_modules is a PERSISTENT SERVER-SIDE setting, not a
        // per-request one. Attaching Flux's T5 and VAE meant Forge then tried to
        // bolt them onto every checkpoint including SDXL, which broke working
        // models twice and needed a curl to recover. Flux never generated on
        // Apple Silicon through Forge at any quantisation anyway — its bundled
        // 4-bit unpacker has no Metal kernel — so this page keeps SDXL and SD,
        // and Flux lives on the unComfy page where it actually works.
        //
        // What remains is the plain VAE override, which is what SD/SDXL users
        // were asking for underneath all that machinery.
        return (
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 11, marginBottom: 11 }}>
            <Row label="VAE override">
              <div style={{ fontSize: 10, color: 'var(--text-dimmer)', lineHeight: 1.5, marginBottom: 6 }}>
                Optional. Most SD and SDXL checkpoints bake a VAE in; attach one only to
                override it — usually to fix washed-out or over-saturated colour. Left
                empty, any previous attachment is cleared automatically.
              </div>
              <select
                value={state.modules[0] ?? ''}
                onChange={e => onChange({ modules: e.target.value ? [e.target.value] : [] })}
                style={selectStyle}>
                <option value="">Use the checkpoint's built-in VAE</option>
                {modules.map(m => (
                  <option key={m.label ?? m.name} value={m.label ?? m.name}>{m.name}</option>
                ))}
              </select>
              {/* Your build 404s on /sdapi/v1/sd-vae, so the dropdown can be empty
                  even when the files exist. An absolute path always works. */}
              <input
                defaultValue={modules.length ? '' : (state.modules[0] ?? '')}
                placeholder={modules.length
                  ? '…or paste an absolute path'
                  : 'Forge listed no VAEs — paste an absolute path'}
                spellCheck={false}
                onKeyDown={e => {
                  if (e.key !== 'Enter') return;
                  const v = (e.target as HTMLInputElement).value.trim();
                  onChange({ modules: v ? [v] : [] });
                }}
                style={{ width: '100%', fontSize: 10, fontFamily: 'var(--font-mono)', padding: '5px 7px', marginTop: 5 }} />
              {modules.length === 0 && (
                <div style={{ fontSize: 10, color: 'var(--text-dimmer)', marginTop: 5, lineHeight: 1.5 }}>
                  Not an error — some builds have no /sdapi/v1/sd-vae endpoint at all, and a
                  --vae-dir launch flag REPLACES Forge's search folder rather than adding to
                  it, hiding files copied into models/VAE. Press Enter on an absolute path above.
                </div>
              )}
              {isFluxLike && (
                <div style={{ fontSize: 10, color: 'var(--accent-text)', background: 'var(--accent-bg)', borderRadius: 8, padding: '7px 9px', marginTop: 6, lineHeight: 1.55 }}>
                  This looks like a Flux or SD3 checkpoint. Forge cannot run Flux on Apple
                  Silicon at any quantisation — use the <strong>unComfy</strong> space instead,
                  which does.
                </div>
              )}
            </Row>
          </div>
        );
      })()}

      <div style={{ borderTop: '1px solid var(--border)', paddingTop: 11, marginBottom: 11 }}>
        <Row label={`LoRA${state.loras.length ? ` · ${state.loras.length}` : ''}`}>
          {state.loras.map((l, i) => (
            <LoraRow key={`${l.name}-${i}`} lora={l}
              triggers={catalog.loras.find(c => c.name === l.name)?.triggers}
              onChange={w => onChange({ loras: state.loras.map((x, j) => j === i ? { ...x, weight: w } : x) })}
              onRemove={() => onChange({ loras: state.loras.filter((_, j) => j !== i) })} />
          ))}
          <select value={loraPick}
            onChange={e => {
              const name = e.target.value;
              if (name && !state.loras.some(l => l.name === name)) {
                onChange({ loras: [...state.loras, { name, weight: 1 }] });
              }
              setLoraPick('');
            }}
            style={selectStyle}>
            <option value="">{catalog.loras.length ? 'Add a LoRA…' : 'No LoRAs found'}</option>
            {catalog.loras.filter(l => !state.loras.some(s => s.name === l.name)).map(l => (
              <option key={l.name} value={l.name}>{l.alias || l.name}</option>
            ))}
          </select>
        </Row>
      </div>

      {catalog.embeddings.length > 0 && onInsertEmbedding && (
        <Row label="Embeddings">
          <select value={embedPick}
            onChange={e => { if (e.target.value) onInsertEmbedding(e.target.value); setEmbedPick(''); }}
            style={selectStyle}>
            <option value="">Insert into negative…</option>
            {catalog.embeddings.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </Row>
      )}

      <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', gap: 4 }}>
          {(['draft', 'balanced', 'quality'] as PresetName[]).map(p => (
            <button key={p}
              onClick={() => { savePreset(state.checkpoint, p, state); setSavedFlash(p); setTimeout(() => setSavedFlash(null), 1400); }}
              title={`Save the current settings as ${p} for this checkpoint`}
              style={{ flex: 1, fontSize: 9.5, padding: '4px 0', borderRadius: 7, border: 'none', cursor: 'pointer', background: 'var(--bg3)', color: 'var(--text-dimmer)', textTransform: 'capitalize' }}>
              {savedFlash === p ? '✓' : `save ${p}`}
            </button>
          ))}
        </div>
        <div style={{ fontSize: 10, color: 'var(--text-dimmer)', lineHeight: 1.5 }}>
          Presets belong to <strong>{catalog.models.find(m => m.title === state.checkpoint)?.name || 'this checkpoint'}</strong> —
          a Lightning model needs different numbers than an SDXL one.
        </div>
        {onRefresh && (
          <button className="btn btn-ghost" style={{ fontSize: 11 }} disabled={refreshing} onClick={onRefresh}>
            {refreshing ? 'Rescanning…' : '↻ Rescan model folders'}
          </button>
        )}
        {onDiagnose && (
          <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={onDiagnose}
            title="Runs a 1-step test render with these exact settings and reports what happened">
            ✔ Test this setup
          </button>
        )}
      </div>
    </div>
  );
}

