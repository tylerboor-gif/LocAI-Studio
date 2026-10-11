import { useState, useEffect } from 'react';
import {
  readPersistence, requestPersistence, previewOrphans, reclaimOrphans, formatBytes,
  type PersistenceState, type OrphanPreview,
} from '../utils/archiveMaintenance';
import { runSmokeTests, buildIssueReport, type SmokeReport, type CheckResult } from '../utils/smokeTest';
import { memorySelfTest, type MemorySelfTestStep } from '../utils/memoryTool';
import {
  getEmbedBackend, setEmbedBackend, embeddingStats, clearEmbeddings, probeEmbedder,
  LOCAL_MODEL_ID, type EmbedBackend,
} from '../utils/embeddings';
import { describeTier, subscribeTier, setUserTier, getTierState, type Tier } from '../surface/tier';
import { RequestTracePanel } from './RequestTracePanel';
import { OllamaDiagnostics } from './OllamaDiagnostics';

// ── Diagnostics (v3.9.5) ─────────────────────────────────────────────────────
// Rendered in every Account tab, identically. The archive is provider-neutral,
// so a health check on it belongs wherever the user happens to be looking rather
// than in one space that happens to own it.

const TONE: Record<CheckResult['severity'], { dot: string; text: string; bg: string }> = {
  pass: { dot: '#16a34a', text: 'var(--text-dim)', bg: 'transparent' },
  warn: { dot: '#f59e0b', text: '#b45309', bg: 'color-mix(in srgb, #f59e0b 9%, transparent)' },
  fail: { dot: '#dc2626', text: '#dc2626', bg: 'color-mix(in srgb, #dc2626 9%, transparent)' },
};

function Row({ r }: { r: CheckResult }) {
  const [open, setOpen] = useState(false);
  const tone = TONE[r.severity];
  const hasDetail = !!r.detail && Object.keys(r.detail).length > 0;
  return (
    <div style={{ background: tone.bg, borderRadius: 9, padding: '7px 10px', marginBottom: 4 }}>
      <div
        onClick={() => hasDetail && setOpen(o => !o)}
        style={{ display: 'flex', alignItems: 'flex-start', gap: 9, cursor: hasDetail ? 'pointer' : 'default' }}
      >
        <span style={{
          width: 7, height: 7, borderRadius: 999, background: tone.dot,
          marginTop: 5, flexShrink: 0,
        }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 12, fontWeight: 600 }}>{r.label}</div>
          <div style={{ fontSize: 11.5, color: tone.text, lineHeight: 1.45 }}>{r.summary}</div>
        </div>
        {hasDetail && (
          <span style={{ fontSize: 10, color: 'var(--text-dimmer)', flexShrink: 0 }}>{open ? '▾' : '▸'}</span>
        )}
      </div>
      {open && hasDetail && (
        <pre style={{
          fontSize: 10, fontFamily: 'var(--font-mono)', background: 'var(--bg3)',
          borderRadius: 7, padding: 9, marginTop: 7, marginBottom: 0,
          overflowX: 'auto', userSelect: 'text', maxHeight: 220,
        }}>{JSON.stringify(r.detail, null, 2)}</pre>
      )}
    </div>
  );
}


/**
 * v4.3.9 — the two warnings the diagnostics could only ever report at you.
 *
 * Both are deliberately conservative. Persistence is a permission request and
 * cannot remove data. Reclaim is two-step: nothing is deleted until you have
 * seen the count and the measured size and clicked a second, differently
 * labelled button — and the archive index is re-read at that moment, so a
 * preview left sitting open cannot delete media that has since become live.
 */
export function ArchiveMaintenance() {
  const [state, setState] = useState<PersistenceState | null>(null);
  const [busy, setBusy] = useState('');
  const [preview, setPreview] = useState<OrphanPreview | null>(null);
  const [outcome, setOutcome] = useState('');

  useEffect(() => { void readPersistence().then(setState); }, []);

  async function askPersist() {
    setBusy('persist');
    try { setState(await requestPersistence()); } finally { setBusy(''); }
  }

  async function scan() {
    setBusy('scan'); setOutcome('');
    try { setPreview(await previewOrphans()); } finally { setBusy(''); }
  }

  async function reclaim() {
    if (!preview) return;
    setBusy('reclaim');
    try {
      const r = await reclaimOrphans(preview);
      setOutcome(
        `Removed ${r.removed} file${r.removed === 1 ? '' : 's'}.`
        + (r.skipped ? ` ${r.skipped} were left alone — an archive record had appeared for them since the scan.` : '')
      );
      setPreview(null);
      setState(await readPersistence());
    } finally { setBusy(''); }
  }

  const pct = state?.usageBytes != null && state?.quotaBytes
    ? (state.usageBytes / state.quotaBytes) * 100 : null;

  return (
    <div className="card" style={{ marginTop: 16 }}>
      <div className="card-title">Archive maintenance</div>
      <div className="card-subtitle">
        The two things Diagnostics could previously only warn you about. Neither action
        here can clear your archive.
      </div>

      {/* ── Persistence ───────────────────────────────────────────────────── */}
      <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
        <div style={{ fontSize: 12.5, fontWeight: 650, marginBottom: 4 }}>
          Eviction protection{' '}
          <span style={{
            fontSize: 10, fontFamily: 'var(--font-mono)', padding: '2px 7px', borderRadius: 999,
            background: state?.persisted ? 'var(--accent-bg)' : 'rgba(220,140,40,.16)',
            color: state?.persisted ? 'var(--accent-text)' : '#c98a2e',
          }}>
            {state === null ? 'checking' : state.persisted ? 'granted' : 'not granted'}
          </span>
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--text-dim)', lineHeight: 1.6 }}>
          Without this, the browser may discard the archive when the disk fills up.
          Asking for it is a permission request — it cannot delete, move or reset anything,
          and a refusal changes nothing.
          {pct !== null && ` Currently using ${pct.toFixed(0)}% of the quota this browser offers.`}
        </div>
        {state?.note && (
          <div style={{ fontSize: 11.5, color: 'var(--text-dimmer)', marginTop: 6, lineHeight: 1.6 }}>
            {state.note}
          </div>
        )}
        {state && !state.persisted && state.supported && (
          <button className="btn btn-ghost" style={{ fontSize: 12, marginTop: 9 }}
            disabled={busy === 'persist'} onClick={() => void askPersist()}>
            {busy === 'persist' ? 'Asking…' : 'Ask the browser to keep this archive'}
          </button>
        )}
      </div>

      {/* ── Orphan reclaim ────────────────────────────────────────────────── */}
      <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
        <div style={{ fontSize: 12.5, fontWeight: 650, marginBottom: 4 }}>Unreachable media</div>
        <div style={{ fontSize: 11.5, color: 'var(--text-dim)', lineHeight: 1.6 }}>
          Image and video files whose archive record no longer exists. They cannot appear in
          the Gallery and cannot be restored — they only take up space. Scanning reads; it
          does not remove.
        </div>

        <div style={{ display: 'flex', gap: 8, marginTop: 9, flexWrap: 'wrap' }}>
          <button className="btn btn-ghost" style={{ fontSize: 12 }}
            disabled={!!busy} onClick={() => void scan()}>
            {busy === 'scan' ? 'Scanning…' : 'Scan for unreachable media'}
          </button>
          {preview && preview.keys.length > 0 && (
            <button className="btn" style={{ fontSize: 12, color: '#c0392b', borderColor: 'rgba(192,57,43,.4)' }}
              disabled={!!busy} onClick={() => void reclaim()}>
              {busy === 'reclaim' ? 'Removing…' : `Remove these ${preview.keys.length} files`}
            </button>
          )}
        </div>

        {preview && (
          <div style={{ fontSize: 11.5, color: 'var(--text-dim)', marginTop: 9, lineHeight: 1.6 }}>
            {preview.keys.length === 0 ? (
              <>Nothing unreachable. All media is accounted for across {preview.archiveRecords} archive records.</>
            ) : (
              <>
                {preview.keys.length} file{preview.keys.length === 1 ? '' : 's'} across{' '}
                {preview.ids.length} lost record{preview.ids.length === 1 ? '' : 's'},{' '}
                {preview.truncated ? 'at least ' : ''}<strong>{formatBytes(preview.bytes)}</strong>.
                {' '}Your {preview.archiveRecords} archive records are untouched by this — the index is
                never a deletion target.
              </>
            )}
          </div>
        )}
        {outcome && (
          <div style={{ fontSize: 11.5, color: 'var(--accent-text)', marginTop: 9 }}>{outcome}</div>
        )}
      </div>
    </div>
  );
}

/**
 * The Surface tier, and why it is what it is (C14).
 *
 * This exists because silent degradation is the single most repeated failure
 * mode in this project's history: a default that cannot be told apart from a
 * real value turns an error into a lie. A field that quietly halves itself on a
 * slow machine is that bug wearing a nicer coat — the user sees something worse
 * than what was designed and has no way to learn that, or why. So the tier is
 * stated in plain language, next to its reason, next to the measurement that
 * caused it.
 */
function SurfaceTierRow() {
  const [, force] = useState(0);
  useEffect(() => subscribeTier(() => force(n => n + 1)), []);
  const d = describeTier();
  const st = getTierState();
  const demoted = st.tier !== st.ceiling;
  return (
    <div style={{
      marginTop: 12, padding: '9px 11px', borderRadius: 9,
      background: demoted
        ? 'color-mix(in srgb, #f59e0b 9%, transparent)'
        : 'color-mix(in srgb, var(--accent) 7%, transparent)',
    }}>
      <div style={{ fontSize: 12, fontWeight: 600 }}>Surface — {d.label}</div>
      <div style={{ fontSize: 11.5, color: 'var(--text-dim)', lineHeight: 1.45 }}>
        {d.detail} · frame cost p95 {d.p95}
        {demoted && ` · best this machine can do: ${st.ceiling}`}
      </div>
      <div style={{ display: 'flex', gap: 6, marginTop: 7, flexWrap: 'wrap' }}>
        {(['living', 'lit', 'calm'] as Tier[]).map(t => (
          <button key={t} className="btn btn-ghost" style={{ fontSize: 11, padding: '3px 9px' }}
            onClick={() => setUserTier(t)}>{t}</button>
        ))}
        <button className="btn btn-ghost" style={{ fontSize: 11, padding: '3px 9px' }}
          onClick={() => setUserTier(null)}>auto</button>
      </div>
    </div>
  );
}

/* v5.2.4.1 — `apiKey` is still ACCEPTED and no longer used: the only thing that
   ever needed it was the billed image probe. Kept in the signature so every
   caller keeps compiling, and so the day a diagnostic legitimately needs a key
   it does not become a prop-threading exercise. */
export function DiagnosticsPanel({ apiKey: _apiKey, includeOperatorWidgets=true }: { apiKey?: string;includeOperatorWidgets?:boolean }) {
  const [report, setReport] = useState<SmokeReport | null>(null);
  const [running, setRunning] = useState('');
  const [copied, setCopied] = useState(false);

  async function run() {
    setRunning('Starting…');
    setReport(null);
    try {
      setReport(await runSmokeTests(setRunning));
    } finally {
      setRunning('');
    }
  }

  function exportIssues() {
    if (!report) return;
    const blob = new Blob([buildIssueReport(report)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `locai-diagnostics_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  async function copyIssues() {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(buildIssueReport(report));
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch { /* clipboard blocked — the download button still works */ }
  }


  const issues = report ? report.warned + report.failed : 0;

  return (
    <div className="acct-span" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
    <div className="card acct-card">
      <div className="card-title">Diagnostics</div>
      <div className="card-subtitle">
        Checks the parts of the app where a failure is silent — whether the archive still
        writes and reads every field, whether anything has been orphaned, whether a backup
        exists. Read-only apart from one scratch record it cleans up after itself.
      </div>

      <SurfaceTierRow />

      <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap', alignItems: 'center' }}>
        <button className="btn btn-primary" style={{ fontSize: 12 }} disabled={!!running} onClick={() => void run()}>
          {running ? 'Running…' : '⛭ Run checks'}
        </button>
        {report && issues > 0 && (
          <>
            <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={exportIssues}
              title="Download a JSON report of the problems only — ids, counts and sizes, no prompts or keys">
              ↓ Export findings
            </button>
            <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={() => void copyIssues()}>
              {copied ? '✓ Copied' : '⎘ Copy findings'}
            </button>
          </>
        )}
        {running && <span style={{ fontSize: 11.5, color: 'var(--text-dimmer)' }}>{running}…</span>}
      </div>

      {report && (
        <>
          <div style={{
            display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap',
            margin: '14px 0 10px', fontSize: 12,
          }}>
            <span style={{ fontWeight: 650 }}>
              {report.failed > 0
                ? `${report.failed} problem${report.failed === 1 ? '' : 's'}`
                : report.warned > 0
                  ? `${report.warned} thing${report.warned === 1 ? '' : 's'} worth a look`
                  : 'All clear'}
            </span>
            <span style={{ color: 'var(--text-dimmer)' }}>
              {report.passed} passed · {report.warned} warnings · {report.failed} failed · {report.ms}ms
            </span>
          </div>

          <div>{report.results.map(r => <Row key={r.id} r={r} />)}</div>

          {issues > 0 && (
            <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 10, lineHeight: 1.5 }}>
              Export or copy hands over the findings with enough context to debug them — ids,
              counts and sizes only. No prompts, images or keys are included, so it is safe to
              paste anywhere.
            </div>
          )}
        </>
      )}
    </div>
    {/* v5.2.4.1 — THE IMAGINE 2.0 PROBE IS GONE, NOT DISABLED.
        It ran a real generation against grok-imagine-image-2.0, on Ty's
        account, every time the diagnostics panel was smoked — to re-prove a
        proxy behaviour that has been settled since v4.3.3.5. A check that
        bills you to tell you what you already know is not a diagnostic, it is
        a recurring charge with a green tick on it.
        STANDING RULE, new here and written into CONTRACTS: a diagnostic may
        not spend money. Anything that must call a billed endpoint to prove
        itself belongs behind an explicit button the user presses knowing the
        cost, not inside a panel whose whole promise is "tell me if things are
        working". */}
    <RequestTracePanel />
    {includeOperatorWidgets&&<><OllamaDiagnostics /><ArchiveMaintenance /></>}
    </div>
  );
}

// ── Memory self-test (v5.2.6) ────────────────────────────────────────────────
//
// Free, instant, and needs no model. See `memorySelfTest` for why that matters:
// three builds argued about whether memory worked using a model's behaviour as
// the instrument, and a model is the worst available instrument — it chooses
// whether to call the tool, paraphrases the result, and bills you per attempt.

export function MemorySelfTest() {
  const [steps, setSteps] = useState<MemorySelfTestStep[] | null>(null);
  const [running, setRunning] = useState(false);

  async function run() {
    setRunning(true);
    try { setSteps(await memorySelfTest()); } finally { setRunning(false); }
  }

  const failed = steps?.filter(s => !s.ok).length ?? 0;

  return (
    <div className="card" style={{ marginTop: 14 }}>
      <div className="card-title">Memory self-test</div>
      <div className="card-subtitle">
        Exercises the store directly — create, read, edit, insert, provenance, refusal
        outside the root, delete — against a scratch file it removes afterwards. No model
        involved, no tokens spent. If this passes and a model still cannot write, the fault
        is in whether the tool was offered or whether you approved it, not in the store.
      </div>

      <button className="btn btn-primary" onClick={() => void run()} disabled={running}>
        {running ? 'Running…' : 'Run self-test'}
      </button>

      {steps && (
        <>
          <div style={{
            marginTop: 12, fontSize: 12, fontWeight: 600,
            color: failed ? '#dc2626' : 'var(--text)',
          }}>
            {failed ? `${failed} of ${steps.length} steps failed` : `All ${steps.length} steps passed`}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8 }}>
            {steps.map(s => (
              <div key={s.step} style={{
                display: 'flex', alignItems: 'baseline', gap: 8,
                padding: '5px 8px', borderRadius: 8,
                background: 'var(--bg3)', border: '1px solid var(--border)',
              }}>
                <span style={{ color: s.ok ? 'var(--accent)' : '#dc2626', fontSize: 11 }}>
                  {s.ok ? '✓' : '✕'}
                </span>
                <span style={{ fontSize: 11.5, fontWeight: 500, flex: 'none' }}>{s.step}</span>
                <span style={{
                  fontSize: 10.5, color: 'var(--text-dimmer)', minWidth: 0,
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}>{s.detail}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ── Semantic search backend ──────────────────────────────────────────────────

export function EmbeddingSettings({ hasOpenAiKey, openaiKey }: { hasOpenAiKey?: boolean; openaiKey?: string }) {
  const [backend, setBackend] = useState<EmbedBackend>(() => getEmbedBackend());
  const [stats, setStats] = useState<{ local: number; openai: number; total: number } | null>(null);
  const [busy, setBusy] = useState(false);
  /* v5.2.4.1 — this `probe` is the SEMANTIC SEARCH status line and has nothing
     to do with the billed image probe removed above. Named the same, in the
     same file, which is how the cleanup nearly took it with it. */
  const [probe, setProbe] = useState('');
  const canCloud = !!(hasOpenAiKey || openaiKey);

  async function refresh() {
    setBusy(true);
    try { setStats(await embeddingStats()); } finally { setBusy(false); }
  }

  function choose(b: EmbedBackend) {
    setEmbedBackend(b);
    setBackend(b);
    setProbe('');
    void refresh();
  }

  async function testBackend() {
    setBusy(true);
    setProbe(backend === 'local' ? 'Loading the local model…' : 'Calling OpenAI embeddings…');
    const result = await probeEmbedder(
      backend,
      openaiKey ?? '',
      (m) => setProbe(m),
    );
    setBusy(false);
    if (result.ok) {
      setProbe(`Working — ${result.dims}-dim vector in ${result.ms} ms` +
        (backend === 'local' ? ' (computed here)' : ' (OpenAI)'));
    } else {
      setProbe(result.error);
    }
  }

  const stale = stats ? (backend === 'local' ? stats.openai : stats.local) : 0;

  return (
    <div className="card acct-card acct-span">
      <div className="card-title">Semantic search</div>
      <div className="card-subtitle">
        Which model turns your prompts into the vectors the Gallery searches by meaning.
      </div>

      <div className="acct-choice-row">
        {(['local', 'openai'] as const).map(b => (
          <button key={b} onClick={() => choose(b)}
            disabled={b === 'openai' && !canCloud}
            title={b === 'openai' && !canCloud ? 'Needs an OpenAI key — paste one in the GPT Account tab' : undefined}
            className={'acct-choice' + (backend === b ? ' on' : '')}
            style={{ opacity: b === 'openai' && !canCloud ? 0.5 : 1 }}>
            <div className="acct-choice-title">
              {backend === b ? '● ' : '○ '}{b === 'local' ? 'On this machine' : 'OpenAI'}
            </div>
            <div className="acct-choice-body">
              {b === 'local'
                ? 'No key, no per-search cost, and no prompt text leaves this computer.'
                : 'text-embedding-3-small. About half a cent to index a full archive.'}
            </div>
          </button>
        ))}
      </div>

      {backend === 'local' && (
        <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 10, lineHeight: 1.55 }}>
          First use downloads the model (~23 MB) from the Hugging Face CDN and caches it in
          this browser. After that it runs entirely offline — "local" means every embedding
          after the first load is computed here, not that the initial download is.
          <br />
          <span style={{ fontFamily: 'var(--font-mono)' }}>{LOCAL_MODEL_ID}</span>
        </div>
      )}
      {backend === 'openai' && !canCloud && (
        <div style={{ fontSize: 10.5, color: '#b45309', marginTop: 10, lineHeight: 1.5 }}>
          Cloud embeddings need an OpenAI key. Paste one in GPT → Account; the key is stored
          only in this browser.
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <button className="btn btn-ghost" style={{ fontSize: 12 }} disabled={busy}
          onClick={() => void testBackend()}>
          {busy && probe.startsWith('Load') ? 'Testing…' : 'Test this backend'}
        </button>
        <button className="btn btn-ghost" style={{ fontSize: 12 }} disabled={busy} onClick={() => void refresh()}>
          {busy && !probe ? 'Counting…' : 'Check index'}
        </button>
        {stats && stats.total > 0 && (
          <span style={{ fontSize: 11.5, color: 'var(--text-dimmer)' }}>
            {stats.local} local · {stats.openai} cloud
          </span>
        )}
        {stats && stale > 0 && (
          <button className="btn btn-ghost" style={{ fontSize: 12 }}
            title="Vectors from the other model are skipped when ranking. Clearing them frees space; the archive re-indexes on your next search."
            onClick={async () => {
              await clearEmbeddings(backend === 'local' ? 'openai' : 'local');
              void refresh();
            }}>
            Clear {stale} unused vector{stale === 1 ? '' : 's'}
          </button>
        )}
      </div>

      {probe && (
        <div style={{
          fontSize: 11.5, marginTop: 10, lineHeight: 1.5,
          color: probe.startsWith('Working') ? 'var(--text-dim)' : probe.includes('…') ? 'var(--text-dimmer)' : '#b45309',
        }}>
          {probe}
        </div>
      )}

      {stats && stale > 0 && (
        <div style={{ fontSize: 10.5, color: '#b45309', marginTop: 8, lineHeight: 1.5 }}>
          {stale} vector{stale === 1 ? ' was' : 's were'} made by the other model. Vectors from
          different models are not comparable, so those records are skipped when ranking until
          they are re-indexed — which happens automatically on your next semantic search.
        </div>
      )}
    </div>
  );
}
