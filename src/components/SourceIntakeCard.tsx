/**
 * SourceIntakeCard (v6.6.6 §3/§4) — WHAT CODE ARE WE WORKING FROM?
 *
 * Mission Control's Repository tab used to show an **Output** selector: the same
 * word, `Repository`, naming the opposite thing. Output already lives in Run
 * Setup, where it belongs, so the tab was a duplicate control answering a
 * question nobody asked there — and the question it should have answered had no
 * control at all. That is what blocked the first live self-heal smoke.
 *
 * This card answers exactly one question and offers exactly three ways in:
 *
 *     Attach ZIP · Choose folder · Prepared repository
 *
 * It is presentation over `utils/sourceIntake.ts`, which is itself orchestration
 * over the hardened validator in `scripts/heal/intake.mjs`. No archive logic,
 * no path checks, no hashing lives here.
 *
 * ZIP IS THE COMPLETE PATH. Folder selection uses the directory picker where the
 * browser has one and is deliberately secondary: it must never be the reason the
 * ZIP path is unavailable, because ZIP is what unblocks the owner smoke.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Select } from './ui';
import { BranchSelect, useRepositoryBranches } from './BranchSelect';
import {
  intakeZip, intakePrepared, listPreparedRepositories,
  describeSnapshot, CONTAINMENT_NOTE, PREVIEW_LIMIT,
  type SourceSnapshot, type PreparedRepository,
} from '../utils/sourceIntake';

export function SourceIntakeCard({ workspaceId, snapshot, onSnapshot, onClear, disabled, preferredRootId, clearLabel = 'Clear' }: {
  /** The contained workspace this source is staged into. */
  workspaceId: string;
  snapshot: SourceSnapshot | null;
  onSnapshot: (s: SourceSnapshot | null) => void;
  onClear?: () => Promise<{ ok: boolean; error?: string }>;
  disabled?: boolean;
  /** Portable preset intent. The root must still exist; there is no ZIP fallback. */
  preferredRootId?: string;
  clearLabel?: string;
}) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [prepared, setPrepared] = useState<PreparedRepository[]>([]);
  const [selection, setSelection] = useState('');
  const zipInput = useRef<HTMLInputElement>(null);
  const autoStaged = useRef('');
  /* v6.8.8.12 session 2A (0.4): the branch the copy is made from. The checked-out one is the folder as it stands, as before;
     any other is that branch's own commit, copied out with nothing switched in Ty's folder. */
  const rootId = snapshot?.kind === 'prepared' ? snapshot.rootId ?? null : null;
  const branches = useRepositoryBranches(rootId);

  useEffect(() => { void listPreparedRepositories().then(setPrepared).catch(() => setPrepared([])); }, []);

  const take = useCallback(async (label: string, run: () => Promise<{ ok: boolean; snapshot?: SourceSnapshot; error?: string }>) => {
    setBusy(label); setError('');
    const r = await run();
    setBusy('');
    if (!r.ok || !r.snapshot) { setError(r.error ?? 'That source could not be used.'); return; }
    onSnapshot(r.snapshot);
  }, [onSnapshot]);

  useEffect(() => {
    if (!preferredRootId || snapshot || busy || autoStaged.current === `${workspaceId}:${preferredRootId}`) return;
    const root = prepared.find(p => p.id === preferredRootId);
    if (!root) return;
    autoStaged.current = `${workspaceId}:${preferredRootId}`;
    void take('prepared', () => intakePrepared(workspaceId, root));
  }, [preferredRootId, snapshot, busy, prepared, workspaceId, take]);

  return (
    <div className="src-intake" data-source-intake>
      <p className="hub-fine src-intake-question">What code are we working from?</p>

      <div className="src-intake-actions">
        <button type="button" className="btn btn-sm" disabled={disabled || !!busy}
          title="Attach a repository or project ZIP. It is validated before anything is written, nothing in it is run, and a contained copy is made."
          onClick={() => zipInput.current?.click()}>
          {busy === 'zip' ? 'Reading…' : '⬓ Attach ZIP'}
        </button>
        <input ref={zipInput} type="file" accept=".zip,application/zip" hidden
          onChange={e => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void take('zip', () => intakeZip(workspaceId, { name: file.name, blob: file }));
          }} />

        {/* ── FOLDER INTAKE IS DEFERRED, AND SAYS SO ──────────────────────────
            The browser's directory picker hands us a flat FileList, so turning
            it into the validated archive the intake expects means composing an
            archive in the client. There is no bundled archive writer, and the
            two ways to get one are both wrong here: adding a dependency to a
            release whose whole point is contained execution, or hand-rolling
            archive composition in this file — which is exactly the second
            implementation of traversal/limit logic that `sourceIntake.ts`
            exists to prevent.

            ZIP is the complete path and the one that unblocks the owner smoke,
            so folder intake waits rather than delaying it. The control stays
            visible and explains itself; it does not silently disappear, and it
            does not fail on click. */}
        <button type="button" className="btn btn-sm" disabled
          data-deferred="folder-intake"
          title="Not in this release. A folder has to be packaged before it can be validated, and LocAI will not hand-roll that. Attach a ZIP of the folder — it produces an identical contained copy.">
          ▤ Choose folder
        </button>

        <div className="hub-field src-intake-prepared" title="Reuse a repository LocAI has already prepared and indexed.">
          <span className="hub-fine">Prepared repository</span>
          <Select label="Prepared repository" portal disabled={disabled || !!busy || !prepared.length} value={snapshot?.kind === 'prepared' ? (snapshot.rootId ?? '') : selection}
            data-prepared-repository
            onChange={id => {
              const root = prepared.find(p => p.id === id);
              setSelection(root?.id ?? '');
              if (root) void take('prepared', () => intakePrepared(workspaceId, root));
            }}
            options={[{ value: '', label: prepared.length ? 'Choose…' : 'None prepared' }, ...prepared.map(p => ({ value: p.id, label: `${p.label}${p.writable === false ? ' · read-only' : ''}${p.stale ? ' · stale' : ''}` }))]} />
        </div>
      </div>

      {busy && (
        <div className="hub-fine src-intake-busy" role="status" data-source-busy={busy}>
          {busy === 'prepared' ? 'Staging prepared repository…' : 'Validating and staging ZIP…'}
        </div>
      )}
      {error && <div className="src-intake-error" role="alert">{error}</div>}

      {rootId && snapshot && <BranchSelect list={branches.list} loading={branches.loading} chosen={snapshot.branch ?? null} draft={false} disabled={disabled || !!busy}
        onChange={b => {
          if (b.name === (snapshot.branch ?? branches.list.current)) return;
          const root = prepared.find(p => p.id === rootId) ?? { id: rootId, label: snapshot.label };
          void take('prepared', () => intakePrepared(workspaceId, root, b.name === branches.list.current ? {} : { branch: b.name }));
        }} />}

      {snapshot && (
        /* §4 — enough inspection truth to decide, without a repository browser. */
        <div className="src-card" data-source-card data-source-kind={snapshot.kind}>
          <div className="src-card-head">
            <span className="src-card-name" title={snapshot.originPath ?? snapshot.label}>{snapshot.label}</span>
            <button type="button" className="hub-linkbtn" onClick={() => setExpanded(v => !v)}
              disabled={!snapshot.preview.length}>
              {expanded ? 'Hide files' : `${snapshot.preview.length ? 'Show files' : 'No preview'}`}
            </button>
            <button type="button" className="hub-linkbtn" disabled={disabled || !!busy}
              title="Forget this source. The contained copy is discarded; nothing else is touched."
              onClick={() => {
                if (!onClear) { onSnapshot(null); setExpanded(false); return; }
                setBusy('remove'); setError('');
                void onClear().then(result => {
                  setBusy('');
                  if (!result.ok) { setError(result.error ?? 'The repository could not be removed.'); return; }
                  onSnapshot(null); setExpanded(false);
                }).catch(reason => { setBusy(''); setError(reason instanceof Error ? reason.message : String(reason)); });
              }}>{busy === 'remove' ? 'Removing…' : clearLabel}</button>
          </div>
          <div className="src-card-facts">{describeSnapshot(snapshot)}</div>
          <div className="src-card-note">{CONTAINMENT_NOTE}</div>
          {snapshot.originPath && (
            <div className="hub-fine" title="Kept so you can see where this came from. It is never written and never executed from.">
              From {snapshot.originPath} — provenance only.
            </div>
          )}
          {snapshot.verificationCandidate
            ? <div className="src-card-verify">Verification candidate: <code>{snapshot.verificationCandidate}</code></div>
            : <div className="hub-fine">No test script detected in this source.</div>}
          {expanded && (
            <ul className="src-card-files">
              {snapshot.preview.map(f => <li key={f.rel}><code>{f.rel}</code><span className="hub-fine">{f.bytes} B</span></li>)}
              {snapshot.fileCount > snapshot.preview.length && (
                <li className="hub-fine">and {snapshot.fileCount - snapshot.preview.length} more (showing the first {PREVIEW_LIMIT}).</li>
              )}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
