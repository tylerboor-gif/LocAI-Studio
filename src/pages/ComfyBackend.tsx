import { LaunchBackendButton } from '../components/LaunchBackendButton';
import { useState } from 'react';
import { GptTips } from '../components/GptTips';
import { unloadComfyModels, type ComfyCatalog, type ComfyUIState } from '../utils/comfy';

// ── unComfy Backend page (v3.2) ──────────────────────────────────────────────
// What is running, what it can see, and the two buttons that matter: reconnect,
// and give the memory back.

interface Props {
  connected: boolean;
  checking: boolean;
  catalog: ComfyCatalog;
  state: ComfyUIState;
  onCheck: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  forgeConnected: boolean;
  onUnloadForge?: () => void;
}

function Row({ label, value, ok }: { label: string; value: string; ok?: boolean }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, fontSize: 12, padding: '4px 0', borderBottom: '1px solid var(--border)' }}>
      <span style={{ color: 'var(--text-dim)', minWidth: 150 }}>{label}</span>
      <span style={{
        fontFamily: 'var(--font-mono)', fontSize: 11, userSelect: 'text',
        color: ok === undefined ? 'var(--text)' : ok ? 'var(--accent-text)' : 'var(--red, #dc2626)',
      }}>{value}</span>
    </div>
  );
}

export function ComfyBackendPage({
  connected, checking, catalog, state, onCheck, onRefresh, refreshing,
  forgeConnected, onUnloadForge,
}: Props) {
  const [unloading, setUnloading] = useState(false);
  const [unloadNote, setUnloadNote] = useState('');

  async function unload() {
    setUnloading(true);
    setUnloadNote('');
    const ok = await unloadComfyModels();
    setUnloadNote(ok
      ? 'Models unloaded — memory released. The next generation will reload them, so the first one after this is slow again.'
      : 'ComfyUI did not answer. If it is not running there is nothing loaded to free.');
    setUnloading(false);
    onCheck();
  }

  const modelCount = catalog.ggufUnets.length + catalog.safeUnets.length;

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <GptTips
        title="What this page is for"
        items={[
          <>ComfyUI is an <strong>engine</strong> here, not an interface. Start it, leave the window alone, and work in the unComfy tabs.</>,
          <>Everything the pickers offer comes from ComfyUI itself, so if a file is missing from a dropdown the fix is on disk, not in this app.</>,
          <>A browser cannot kill a process — but <strong>Unload models</strong> drops the loaded weights, which is what actually frees your memory.</>,
        ]}
      />

      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
          <span style={{ width: 8, height: 8, borderRadius: 999, background: connected ? 'var(--accent)' : 'var(--text-dimmer)' }} />
          <span style={{ fontSize: 13, fontWeight: 600 }}>
            {connected ? 'ComfyUI is answering on port 8188' : 'No ComfyUI detected on port 8188'}
          </span>
          <span style={{ flex: 1 }} />
          <LaunchBackendButton which="comfy" connected={connected} onStarted={onCheck} />
          <button className="btn btn-ghost" style={{ fontSize: 12 }} disabled={checking} onClick={onCheck}>
            {checking ? 'Checking…' : '↻ Reconnect'}
          </button>
          <button className="btn btn-ghost" style={{ fontSize: 12 }} disabled={refreshing || !connected} onClick={onRefresh}>
            {refreshing ? '…' : 'Rescan models'}
          </button>
          <button className="btn btn-ghost" style={{ fontSize: 12, color: 'var(--red, #dc2626)' }}
            disabled={unloading || !connected} onClick={() => void unload()}>
            {unloading ? 'Unloading…' : '⏏ Unload models'}
          </button>
          <button className="btn btn-ghost" style={{ fontSize: 12 }}
            title="Copies a short digest of the last generation — outcome, the nodes, the execution order. Small enough to paste in a message."
            onClick={() => {
              const w = window as unknown as { __comfyReport?: () => string };
              const text = w.__comfyReport ? w.__comfyReport() : '';
              if (!text || text === 'No run captured yet.') { setUnloadNote('No run captured yet — generate once, then copy the report.'); return; }
              void navigator.clipboard.writeText(text)
                .then(() => setUnloadNote('✓ Short run report copied:\n\n' + text))
                .catch(() => setUnloadNote('Report:\n\n' + text));
            }}>
            ⎘ Copy last run report
          </button>
        </div>

        {unloadNote && (
          <div style={{ fontSize: 11.5, color: 'var(--text-dim)', background: 'var(--bg3)', borderRadius: 8, padding: '8px 11px', marginBottom: 12, lineHeight: 1.6, whiteSpace: 'pre-wrap', fontFamily: unloadNote.includes('outcome:') ? 'var(--font-mono)' : undefined }}>
            {unloadNote}
          </div>
        )}

        {connected ? (
          <div>
            <Row label="Device" value={catalog.deviceName || 'unreported'} />
            {catalog.totalMemoryMb > 0 && (
              <Row label="Shared memory" value={`${(catalog.totalMemoryMb / 1024).toFixed(1)} GB total · ${(catalog.freeMemoryMb / 1024).toFixed(1)} GB free`} />
            )}
            <Row label="GGUF loader" value={catalog.hasGguf ? 'installed' : 'MISSING — install ComfyUI-GGUF'} ok={catalog.hasGguf} />
            <Row label="Node classes" value={`${catalog.nodeClasses.length} available`} ok={catalog.nodeClasses.length > 0} />
            <Row label="Latent node" value={catalog.nodes.latent} ok />
            <Row label="Scheduler node" value={catalog.nodes.scheduler} ok />
            <Row label="Reference edit" value={catalog.nodes.reference ?? 'unavailable — i2i falls back to denoise'} ok={!!catalog.nodes.reference} />
            <Row label="Inpaint nodes" value={catalog.nodes.setNoiseMask && catalog.nodes.loadImageMask ? 'available' : 'unavailable'} ok={!!(catalog.nodes.setNoiseMask && catalog.nodes.loadImageMask)} />
            <Row label="Models" value={`${modelCount} (${catalog.ggufUnets.length} GGUF, ${catalog.safeUnets.length} safetensors)`} ok={modelCount > 0} />
            <Row label="Text encoders" value={String(catalog.clips.length)} ok={catalog.clips.length > 0} />
            <Row label="VAEs" value={String(catalog.vaes.length)} ok={catalog.vaes.length > 0} />
            <Row label="LoRAs" value={String(catalog.loras.length)} />
            <Row label="Samplers" value={String(catalog.samplers.length)} ok={catalog.samplers.length > 0} />
            <Row label="Selected model" value={state.unet || 'none'} ok={!!state.unet} />
            <Row label="Selected encoder" value={state.clip || 'none'} ok={!!state.clip} />
            <Row label="Selected VAE" value={state.vae || 'none'} ok={!!state.vae} />
            {catalog.missingNodes.length > 0 && (
              <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 10, lineHeight: 1.55 }}>
                Node classes this install does not have: <span style={{ fontFamily: 'var(--font-mono)' }}>{catalog.missingNodes.join(', ')}</span>.
                Each one costs you a single picker, not the page — some are genuinely absent on older builds and that is not an error.
              </div>
            )}
          </div>
        ) : (
          <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7 }}>
            <p style={{ marginTop: 0 }}>
              Start ComfyUI, wait for it to finish loading, then press Reconnect. If you are running
              ComfyUI Desktop, just opening the app is enough — it serves on port 8188 by default.
            </p>
            <p>
              If ComfyUI is definitely running and this still says offline, restart the dev server:
              the <code>/comfy</code> proxy route is new in v3.2 and Vite only reads its config at
              startup. Ctrl-C in the Terminal running the app, then <code>npm run dev</code> again.
            </p>
          </div>
        )}
      </div>

      {forgeConnected && connected && (
        <div className="card" style={{ borderLeft: '3px solid var(--red, #dc2626)' }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Both backends are running</div>
          <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.6, marginBottom: 10 }}>
            Forge and ComfyUI will each try to hold a full model in the same pool of unified memory.
            On 16 GB that reliably ends with one of them being killed part-way through a render.
            Unload whichever you are not using.
          </div>
          {onUnloadForge && (
            <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={onUnloadForge}>
              Unload Forge&apos;s model
            </button>
          )}
        </div>
      )}

      <div className="card">
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Where your files belong</div>
        <div style={{ fontSize: 11.5, color: 'var(--text-dim)', lineHeight: 1.7 }}>
          ComfyUI reads models from its own folders and this app never touches your disk — it only
          shows you what ComfyUI reports. If a file is missing from a dropdown, it is in the wrong
          folder or ComfyUI has not rescanned.
        </div>
        <pre style={{
          fontSize: 10.5, fontFamily: 'var(--font-mono)', background: 'var(--bg3)',
          borderRadius: 8, padding: 11, marginTop: 10, marginBottom: 0, overflowX: 'auto',
          userSelect: 'text', lineHeight: 1.6, color: 'var(--text-dim)',
        }}>{`models/
├── diffusion_models/   the model itself (.gguf or .safetensors)
├── text_encoders/      qwen_3_4b.safetensors  (FLUX.2)
│                       clip_l + t5xxl         (FLUX.1)
├── vae/                flux2-vae.safetensors  (FLUX.2)
│                       ae.safetensors         (FLUX.1)
└── loras/`}</pre>
        <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 9, lineHeight: 1.6 }}>
          On Apple Silicon: <strong>.gguf works</strong>, <strong>fp8 does not</strong> (Metal has no
          Float8 dtype), and <strong>NF4 does not</strong> (CUDA only). That is a hardware limit,
          not a setting.
        </div>
      </div>
    </div>
  );
}
