import { LaunchBackendButton } from '../components/LaunchBackendButton';
import { useState } from 'react';
import { ApiConsole } from '../components/ApiConsole';
import { buildLaunchArgs, runDiagnostic, type ForgeCatalog, type ForgeDiagnostic } from '../utils/forge';

// ── Backend (v3.0) ───────────────────────────────────────────────────────────
// The honest "what does this thing actually see?" page. Nothing here probes your
// filesystem — you tell us where your folders are, and we assemble the launch
// line for you to copy. Which is also why this works for someone whose models
// live nowhere near yours.

interface Props {
  connected: boolean;
  checking: boolean;
  catalog: ForgeCatalog;
  onCheck: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  checkpoint: string;
  modules: string[];
}

function Stat({ label, value, dim }: { label: string; value: string | number; dim?: boolean }) {
  return (
    <div style={{ background: 'var(--bg3)', borderRadius: 10, padding: '9px 11px' }}>
      <div style={{ fontSize: 10, color: 'var(--text-dimmer)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 3 }}>{label}</div>
      <div style={{ fontSize: 15, fontWeight: 650, fontFamily: 'var(--font-mono)', color: dim ? 'var(--text-dimmer)' : 'var(--text)' }}>{value}</div>
    </div>
  );
}

export function ForgeBackendPage({ connected, checking, catalog, onCheck, onRefresh, refreshing, checkpoint, modules }: Props) {
  const [dirs, setDirs] = useState({ ckpt: '', lora: '', vae: '', embeddings: '', controlnet: '' });
  const [copied, setCopied] = useState('');
  const [diag, setDiag] = useState<ForgeDiagnostic | null>(null);
  const [diagStep, setDiagStep] = useState('');
  const [diagRunning, setDiagRunning] = useState(false);

  async function diagnose() {
    setDiagRunning(true); setDiag(null); setDiagStep('');
    try { setDiag(await runDiagnostic(checkpoint, modules, setDiagStep)); }
    finally { setDiagRunning(false); setDiagStep(''); }
  }

  const launchArgs = buildLaunchArgs(dirs);
  const userLine = `export COMMANDLINE_ARGS="${launchArgs}"`;

  const copy = (text: string, tag: string) => {
    void navigator.clipboard.writeText(text);
    setCopied(tag);
    setTimeout(() => setCopied(''), 1600);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 780 }}>
      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{
            fontSize: 11.5, fontWeight: 700, borderRadius: 999, padding: '4px 12px',
            background: connected ? 'var(--accent-bg)' : 'var(--bg3)',
            color: connected ? 'var(--accent-text)' : 'var(--text-dimmer)',
          }}>{connected ? '● Connected' : '○ Not connected'}</span>
          <span style={{ fontSize: 12, fontFamily: 'var(--font-mono)', color: 'var(--text-dim)' }}>127.0.0.1:7860</span>
          <span style={{ flex: 1 }} />
          <LaunchBackendButton which="forge" connected={connected} onStarted={onCheck} />
          <button className="btn btn-ghost" style={{ fontSize: 12 }} disabled={checking} onClick={onCheck}>
            {checking ? 'Checking…' : '↻ Test connection'}
          </button>
          {connected && (
            <button className="btn btn-ghost" style={{ fontSize: 12 }} disabled={refreshing} onClick={onRefresh}>
              {refreshing ? 'Rescanning…' : '⟳ Rescan folders'}
            </button>
          )}
        </div>

        {connected && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(112px, 1fr))', gap: 9, marginTop: 14 }}>
              <Stat label="Checkpoints" value={catalog.models.length} dim={!catalog.models.length} />
              <Stat label="LoRAs" value={catalog.loras.length} dim={!catalog.loras.length} />
              <Stat label="Embeddings" value={catalog.embeddings.length} dim={!catalog.embeddings.length} />
              <Stat label="Samplers" value={catalog.samplers.length} dim={!catalog.samplers.length} />
              <Stat label="VAEs" value={catalog.vaes.length} dim={!catalog.vaes.length} />
            </div>
            {catalog.currentModel && (
              <div style={{ fontSize: 11.5, color: 'var(--text-dim)', marginTop: 10 }}>
                Loaded: <strong>{catalog.currentModel}</strong>
              </div>
            )}
            {catalog.unavailable.length > 0 && (
              <div style={{ fontSize: 11, color: 'var(--text-dimmer)', marginTop: 8, lineHeight: 1.55 }}>
                Endpoints this build didn't answer: <span style={{ fontFamily: 'var(--font-mono)' }}>{catalog.unavailable.join(', ')}</span>.
                Those pickers stay empty; everything else works. Forge has moved routes
                between versions, so this is informational rather than an error.
              </div>
            )}
            {catalog.models.length === 0 && (
              <div style={{ fontSize: 11.5, color: 'var(--text-dim)', marginTop: 10, lineHeight: 1.6 }}>
                Connected, but no checkpoints found. Put a <span style={{ fontFamily: 'var(--font-mono)' }}>.safetensors</span> file
                in Forge's <span style={{ fontFamily: 'var(--font-mono)' }}>models/Stable-diffusion</span> folder
                (or point at an existing folder below) and hit Rescan.
              </div>
            )}
          </>
        )}
      </div>

      {!connected && (
        <div className="card">
          <div className="card-title">Getting Forge running</div>
          <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7, marginTop: 8 }}>
            <div style={{ marginBottom: 7 }}><strong>1 ·</strong> Run <span style={{ fontFamily: 'var(--font-mono)' }}>setup-forge.command</span> from this app's folder (double-click it). It clones Forge and prepares its Python environment — a few GB, mostly PyTorch, and it only has to happen once.</div>
            <div style={{ marginBottom: 7 }}><strong>2 ·</strong> Point it at your model folders below and copy the launch line into Forge's <span style={{ fontFamily: 'var(--font-mono)' }}>webui-user.sh</span>. If you already run A1111, reuse those exact folders — nothing needs converting or re-downloading.</div>
            <div style={{ marginBottom: 7 }}><strong>3 ·</strong> Start Forge with <span style={{ fontFamily: 'var(--font-mono)' }}>./webui.sh</span>. First launch takes a while; later ones don't.</div>
            <div><strong>4 ·</strong> Come back and press Test connection.</div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-title">Launch configuration</div>
        <div className="card-subtitle" style={{ marginBottom: 12 }}>
          Model folders are launch flags rather than runtime settings, so they can't be
          changed while Forge runs. Paste your paths and we'll assemble the line —
          we never read your disk.
        </div>
        {([
          ['ckpt', 'Checkpoints', '…/stable-diffusion-webui/models/Stable-diffusion'],
          ['lora', 'LoRAs', '…/stable-diffusion-webui/models/Lora'],
          ['vae', 'VAEs', '…/stable-diffusion-webui/models/VAE'],
          ['embeddings', 'Embeddings', '…/stable-diffusion-webui/embeddings'],
          ['controlnet', 'ControlNet', '…/extensions/sd-webui-controlnet/models'],
        ] as Array<[keyof typeof dirs, string, string]>).map(([key, label, ph]) => (
          <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 7 }}>
            <span style={{ fontSize: 11, color: 'var(--text-dimmer)', width: 92, flexShrink: 0 }}>{label}</span>
            <input value={dirs[key]} onChange={e => setDirs(d => ({ ...d, [key]: e.target.value }))}
              placeholder={ph} spellCheck={false}
              style={{ flex: 1, minWidth: 0, fontSize: 11, fontFamily: 'var(--font-mono)', padding: '6px 9px' }} />
          </div>
        ))}

        <div style={{ background: 'var(--bg3)', borderRadius: 10, padding: '10px 12px', marginTop: 10, fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-dim)', wordBreak: 'break-all', userSelect: 'text' }}>
          {userLine}
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 9, flexWrap: 'wrap' }}>
          <button className="btn btn-primary" style={{ fontSize: 11.5 }} onClick={() => copy(userLine, 'line')}>
            {copied === 'line' ? '✓ Copied' : '⎘ Copy for webui-user.sh'}
          </button>
          <button className="btn btn-ghost" style={{ fontSize: 11.5 }} onClick={() => copy(`./webui.sh ${launchArgs}`, 'cmd')}>
            {copied === 'cmd' ? '✓ Copied' : '⎘ Copy as one-off command'}
          </button>
        </div>
        <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 9, lineHeight: 1.6 }}>
          <strong>--api</strong> is the only flag that's strictly required — it's what lets this
          app talk to Forge at all. Leave a folder blank to use Forge's own. On Apple
          Silicon, webui.sh already sets the Metal-specific flags for you, and Forge
          manages memory on its own, so no --medvram or --lowvram.
        </div>
      </div>

      <div className="card">
        <div className="card-title">Diagnostic</div>
        <div className="card-subtitle" style={{ marginBottom: 12 }}>
          Runs a one-step, 256px test render using the checkpoint and modules the
          Forge tab is currently set to. It proves the whole chain — model,
          encoders, VAE — in seconds instead of minutes, and everything it does
          is logged to the browser console under <span style={{ fontFamily: 'var(--font-mono)' }}>[forge]</span>.
        </div>
        <button className="btn btn-primary" style={{ fontSize: 12 }} disabled={!connected || diagRunning} onClick={() => void diagnose()}>
          {diagRunning ? (diagStep || 'Running…') : '▶ Run diagnostic'}
        </button>

        {diag && (
          <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 7 }}>
            {[
              ['Backend reachable', diag.connected ? 'yes' : 'no', diag.connected],
              ['Checkpoints visible', String(diag.checkpointCount), diag.checkpointCount > 0],
              ['Loaded checkpoint', diag.currentCheckpoint || '—', !!diag.currentCheckpoint],
              ['Modules Forge has attached', diag.serverModules.length ? String(diag.serverModules.length) : 'none', true],
              ['Modules this tab will send', modules.length ? String(modules.length) : 'none', true],
              ['Test render', diag.testPassed ? 'passed' : 'failed', diag.testPassed],
            ].map(([label, value, good]) => (
              <div key={String(label)} style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 12 }}>
                <span style={{ color: good ? 'var(--accent-text)' : 'var(--red, #dc2626)', width: 14 }}>{good ? '✓' : '✕'}</span>
                <span style={{ color: 'var(--text-dim)', flex: 1 }}>{label}</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>{String(value)}</span>
              </div>
            ))}
            {diag.serverModules.length > 0 && (
              <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', fontFamily: 'var(--font-mono)', lineHeight: 1.5, wordBreak: 'break-all' }}>
                {diag.serverModules.map(m => <div key={m}>· {m}</div>)}
              </div>
            )}
            {diag.testError && (
              <div style={{ fontSize: 11.5, color: 'var(--red, #dc2626)', background: 'var(--bg3)', borderRadius: 10, padding: '9px 12px', lineHeight: 1.6, userSelect: 'text' }}>
                {diag.testError}
              </div>
            )}
            <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)' }}>took {(diag.elapsedMs / 1000).toFixed(1)}s</div>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-title">Running Flux — the exact steps</div>
        <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.75, marginTop: 8 }}>
          <div style={{ marginBottom: 8 }}>
            A Flux checkpoint is <strong>only the transformer</strong>. It carries no
            VAE and no text encoders, so three extra files must be supplied with
            every render. That is the single reason Flux fails when SDXL works.
          </div>
          <div style={{ marginBottom: 6 }}><strong>1 ·</strong> Download all four pieces with <span style={{ fontFamily: 'var(--font-mono)' }}>download-flux.command</span> — model, <span style={{ fontFamily: 'var(--font-mono)' }}>clip_l</span>, <span style={{ fontFamily: 'var(--font-mono)' }}>t5xxl_fp16</span>, <span style={{ fontFamily: 'var(--font-mono)' }}>ae.safetensors</span>.</div>
          <div style={{ marginBottom: 6 }}><strong>2 ·</strong> Confirm each is real, not a saved error page. In Terminal: <span style={{ fontFamily: 'var(--font-mono)' }}>ls -lh ~/forge/models/VAE ~/forge/models/text_encoder</span> — expect ~320 MB, ~250 MB and ~9.8 GB.</div>
          <div style={{ marginBottom: 6 }}><strong>3 ·</strong> Select the Flux checkpoint in the settings rail. Size, steps and CFG adjust themselves.</div>
          <div style={{ marginBottom: 6 }}><strong>4 ·</strong> In <strong>VAE / text encoders</strong>, type your Forge folder and press <strong>⚡ Attach Flux set</strong>. Three chips should appear.</div>
          <div style={{ marginBottom: 6 }}><strong>5 ·</strong> Press <strong>Run diagnostic</strong> above. It renders a 256px square — pass means Flux will work.</div>
          <div style={{ marginBottom: 8 }}><strong>6 ·</strong> Generate. The first Flux render loads ~17 GB into memory; several minutes with no visible progress is normal, not a hang.</div>
          <div style={{ fontSize: 11, color: 'var(--text-dimmer)', borderTop: '1px solid var(--border)', paddingTop: 8 }}>
            Modules are sent with each render rather than saved to the server, so
            switching back to SDXL clears them automatically. If an older build
            left Forge in a bad state, one ordinary SDXL render now resets it.
          </div>
        </div>
      </div>

      <ApiConsole apiKey="" proxyPrefix="/forge" hostLabel="127.0.0.1:7860 (Forge)" />
    </div>
  );
}

