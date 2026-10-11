import { openPreview } from '../utils/preview';
import { createZip } from '../utils/zip';

/* v6.1 — outputs must leave the app (Ty): every file row downloads, and the
   whole project zips. A project file a model wrote and the user cannot
   retrieve is a file that does not exist. */
function downloadBlob(name: string, blob: Blob) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function downloadText(name: string, text: string) { downloadBlob(name, new Blob([text], { type: 'text/plain' })); }
import { useEffect, useMemo, useState } from 'react';
import {
  formatBytesShort, type ChatProject, type ProjectFile,
} from '../utils/projectChat';
import { sourceAccessOf, type SourceAccess } from '../utils/projectModel';
import { buildDeepWorkIndex, loadProjectSource, loadValidPreparedIndex, type DeepWorkProfile } from '../utils/documentSources';

async function downloadProjectFile(file: ProjectFile): Promise<void> {
  const original = file.rawKey ? await loadProjectSource(file.id) : null;
  downloadBlob(file.name, original ?? new Blob([file.text], { type: file.mime || 'text/plain;charset=utf-8' }));
}

async function downloadProjectZip(project: ChatProject): Promise<void> {
  const entries = await Promise.all(project.files.map(async file => {
    const original = file.rawKey ? await loadProjectSource(file.id) : null;
    return { name: file.name, data: original ? new Uint8Array(await original.arrayBuffer()) : new TextEncoder().encode(file.text) };
  }));
  downloadBlob(`${project.name.replace(/[^A-Za-z0-9_-]+/g, '_') || 'project'}.zip`, createZip(entries));
}

// ── File context picker (v4.3.5.1) ────────────────────────────────────────────
// Shared by Projects and Roundtable. Bulk actions + search so a 200-file project
// is manageable without clicking every row. Selection is stored on the project
// as contextFileIds (undefined = all, for legacy projects).

interface Props {
  project: ChatProject;
  accent: string;
  onChangeIds: (ids: string[] | undefined) => void;
  onRemoveFile: (id: string) => void;
  onClearAll: () => void;
  fileInputRef?: React.RefObject<HTMLInputElement | null>;
  onAddClick?: () => void;
  acceptAttr?: string;
  onFilesPicked?: (list: FileList | null) => void;
  /** v6.4 (E1) — Projects pass this and get Pin / On demand / Off per source.
   *  The Roundtable does not, and keeps its tick selection unchanged. */
  authority?: { onSetAccess: (ids: string[], access: SourceAccess) => void };
}

function selectedSet(project: ChatProject): Set<string> {
  if (project.contextFileIds === undefined) return new Set(project.files.map(f => f.id));
  return new Set(project.contextFileIds);
}

export function FileContextPanel({
  project, accent, onChangeIds, onRemoveFile, onClearAll,
  fileInputRef, onAddClick, acceptAttr, onFilesPicked, authority,
}: Props) {
  const [q, setQ] = useState('');
  const [deepProfile, setDeepProfile] = useState<DeepWorkProfile>('general');
  const [deepState, setDeepState] = useState<Record<string, string>>({});
  useEffect(() => {
    let live = true;
    void Promise.all(project.files.map(async file => {
      const result = await loadValidPreparedIndex(file);
      const state = result.index
        ? `Prepared · ${result.index.manifest.profile === 'long-form' ? 'Long-form' : result.index.manifest.profile.replace(/^./, c => c.toUpperCase())} · ${result.index.chunks.length} chunks`
        : result.reason === 'no-index' ? 'Not prepared' : result.reason === 'stale-index' ? 'Stale · source changed; prepare again' : 'Preparation unreadable · prepare again';
      return [file.id, state] as const;
    })).then(rows => { if (live) setDeepState(Object.fromEntries(rows)); });
    return () => { live = false; };
  }, [project.id, project.files]);
  /* ⚠️ v5.3.2.1 — DROP FILES ONTO THE PANE.
     Everywhere else in the app that takes a file takes a dropped one; this was
     the last picker that made you go through a dialog. The listener is on the
     PANE, not the window: every project surface is keep-alive and mounted at
     once, so a window-level listener would land the same file on five providers'
     projects. Same reasoning as `hostRef` in the generate pages' drop hook. */
  const [dragging, setDragging] = useState(false);
  const sel = selectedSet(project);
  const query = q.trim().toLowerCase();
  const visible = useMemo(() => {
    if (!query) return project.files;
    return project.files.filter(f => f.name.toLowerCase().includes(query));
  }, [project.files, query]);

  const selectedCount = project.files.reduce((n, f) => n + (sel.has(f.id) ? 1 : 0), 0);
  const selectedBytes = project.files.reduce((n, f) => n + (sel.has(f.id) ? f.bytes : 0), 0);
  const counts = { pinned: 0, available: 0, excluded: 0 };
  if (authority) for (const f of project.files) counts[sourceAccessOf(project, f.id)] += 1;

  function commit(next: Set<string>) {
    // If everything is selected, store undefined (legacy "all") so new uploads
    // join context until the user starts pruning again.
    if (next.size === project.files.length) onChangeIds(undefined);
    else onChangeIds([...next]);
  }

  function toggle(id: string) {
    const next = new Set(sel);
    if (next.has(id)) next.delete(id); else next.add(id);
    commit(next);
  }

  function selectAll() { commit(new Set(project.files.map(f => f.id))); }
  function selectNone() { onChangeIds([]); }
  function selectVisible() {
    const next = new Set(sel);
    for (const f of visible) next.add(f.id);
    commit(next);
  }
  function clearVisible() {
    const next = new Set(sel);
    for (const f of visible) next.delete(f.id);
    commit(next);
  }

  return (
    <div
      onDragOver={onFilesPicked ? (e) => { e.preventDefault(); setDragging(true); } : undefined}
      onDragLeave={onFilesPicked ? (e) => {
        // Only when the pointer actually leaves the pane, not a child of it.
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
        setDragging(false);
      } : undefined}
      onDrop={onFilesPicked ? (e) => {
        e.preventDefault();
        setDragging(false);
        if (e.dataTransfer?.files?.length) onFilesPicked(e.dataTransfer.files);
      } : undefined}
      style={{
        flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, gap: 8,
        outline: dragging ? `2px dashed ${accent}` : 'none',
        outlineOffset: 4, borderRadius: 10,
        transition: 'outline-color .12s',
      }}
    >
      {dragging && (
        <div style={{ fontSize: 11, color: accent, fontWeight: 600 }}>
          Drop to add to this project
        </div>
      )}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        {onAddClick && (
          <button type="button" className="btn btn-ghost" style={{ fontSize: 11 }} onClick={onAddClick}>
            ＋ Add files
          </button>
        )}
        {project.files.length > 0 && (
          <button type="button" className="btn btn-ghost" style={{ fontSize: 11 }}
            title="Download every file in this project as one zip"
            onClick={() => void downloadProjectZip(project)}>
            ⤓ All (zip)
          </button>
        )}
        {project.files.length > 0 && <label className="src-deep-profile" title="Deep Work is deterministic local preprocessing: normalize, structure, chunk, hash and build a lexical index. No provider call.">Deep Work
          <select value={deepProfile} onChange={e => setDeepProfile(e.target.value as DeepWorkProfile)}><option value="general">General</option><option value="long-form">Long-form prose</option><option value="research">Research</option><option value="code">Code</option><option value="custom">Custom</option></select>
        </label>}
        {project.files.length > 0 && (
          <button type="button" className="btn btn-ghost" style={{ fontSize: 11, color: 'var(--red, #dc2626)' }}
            onClick={() => {
              if (confirm(`Remove all ${project.files.length} files from "${project.name}"?`)) onClearAll();
            }}>
            Remove all {project.files.length}
          </button>
        )}
      </div>

      {onFilesPicked && (
        <input ref={fileInputRef as React.RefObject<HTMLInputElement>} type="file" multiple
          accept={acceptAttr} style={{ display: 'none' }}
          onChange={e => { onFilesPicked(e.target.files); e.currentTarget.value = ''; }} />
      )}

      {project.files.length === 0 ? (
        <div style={{ fontSize: 11.5, color: 'var(--text-dimmer)', lineHeight: 1.5, padding: '8px 2px' }}>
          No files yet. Add text sources the models should know about — then choose which ones
          ride on each turn so a large library does not tax every message.
        </div>
      ) : (
        <>
          <div style={{
            fontSize: 11, color: 'var(--text-dimmer)', lineHeight: 1.45,
            background: 'var(--bg3)', borderRadius: 10, padding: '8px 10px',
          }}>
            {authority ? (
              <>
                <strong style={{ color: 'var(--text-dim)' }}>{counts.pinned}</strong> pinned ·{' '}
                <strong style={{ color: 'var(--text-dim)' }}>{counts.available}</strong> on demand ·{' '}
                <strong style={{ color: 'var(--text-dim)' }}>{counts.excluded}</strong> off
                <div style={{ marginTop: 3 }}>Pinned bodies ride on every turn. On demand: listed, read with read_file. Off: invisible to the model.</div>
              </>
            ) : (
              <>
                <strong style={{ color: 'var(--text-dim)' }}>{selectedCount}</strong> of {project.files.length} in context
                {selectedCount > 0 ? ` · ${formatBytesShort(selectedBytes)}` : ' · none selected'}
                {project.contextFileIds === undefined ? ' · all (default)' : ''}
              </>
            )}
          </div>

          <input
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Filter files…"
            style={{ fontSize: 12, padding: '7px 10px', borderRadius: 8, width: '100%' }}
          />

          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {authority ? (
              <>
                <BulkBtn label={query ? 'Visible on demand' : 'All on demand'} onClick={() => authority.onSetAccess(visible.map(f => f.id), 'available')} accent={accent} />
                <BulkBtn label={query ? 'Unpin visible' : 'Unpin all'} onClick={() => authority.onSetAccess(visible.filter(f => sourceAccessOf(project, f.id) === 'pinned').map(f => f.id), 'available')} accent={accent} />
                <BulkBtn label={query ? 'Visible off' : 'All off'} onClick={() => authority.onSetAccess(visible.map(f => f.id), 'excluded')} accent={accent} />
              </>
            ) : (<>
            <BulkBtn label="All" onClick={selectAll} accent={accent} />
            <BulkBtn label="None" onClick={selectNone} accent={accent} />
            </>)}
            {!authority && query && (
              <>
                <BulkBtn label="Select visible" onClick={selectVisible} accent={accent} />
                <BulkBtn label="Clear visible" onClick={clearVisible} accent={accent} />
              </>
            )}
          </div>

          <div style={{ flex: 1, overflowY: 'auto', minHeight: 120 }}>
            {visible.map(f => (
              <FileRow key={f.id} file={f} on={sel.has(f.id)} accent={accent}
                access={authority ? sourceAccessOf(project, f.id) : undefined}
                onAccess={authority ? (a) => authority.onSetAccess([f.id], a) : undefined}
                onToggle={() => toggle(f.id)} onRemove={() => onRemoveFile(f.id)} deepState={deepState[f.id]}
                onDeepWork={() => {
                  setDeepState(s => ({ ...s, [f.id]: 'Preparing…' }));
                  void buildDeepWorkIndex(f, deepProfile).then(index => setDeepState(s => ({ ...s, [f.id]: `Prepared · ${index.manifest.profile} · ${index.chunks.length} chunks` }))).catch(e => setDeepState(s => ({ ...s, [f.id]: `Failed: ${e instanceof Error ? e.message : String(e)}` })));
                }} />
            ))}
            {visible.length === 0 && (
              <div style={{ fontSize: 11, color: 'var(--text-dimmer)', padding: 8 }}>No names match.</div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function BulkBtn({ label, onClick, accent }: { label: string; onClick: () => void; accent: string }) {
  return (
    <button type="button" onClick={onClick}
      style={{
        fontSize: 10.5, padding: '4px 9px', borderRadius: 999, border: 'none', cursor: 'pointer',
        background: 'var(--bg3)', color: 'var(--text-dim)',
      }}
      onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.color = accent; }}
      onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-dim)'; }}
    >{label}</button>
  );
}

const ACCESS_LABEL: Record<SourceAccess, string> = { excluded: 'Off', available: 'On demand', pinned: 'Pin' };
const ACCESS_TIP: Record<SourceAccess, string> = {
  excluded: 'Off — not listed, not injected, and read_file refuses it.',
  available: 'On demand — listed with its size and hash; the model reads it with read_file. Its body is not sent automatically.',
  pinned: 'Pinned — the full body rides on every turn (20k characters per source, 120k total; truncation is stated).',
};

function FileRow({ file, on, accent, onToggle, onRemove, access, onAccess, onDeepWork, deepState }: {
  file: ProjectFile; on: boolean; accent: string; onToggle: () => void; onRemove: () => void;
  access?: SourceAccess; onAccess?: (a: SourceAccess) => void;
  onDeepWork?: () => void; deepState?: string;
}) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 8, padding: '6px 4px',
      borderBottom: '1px solid color-mix(in srgb, var(--border) 55%, transparent)',
    }}>
      {!access && <button type="button" onClick={onToggle} title={on ? 'In context' : 'Not sent'}
        style={{
          width: 18, height: 18, borderRadius: 5, border: `1.5px solid ${on ? accent : 'var(--border)'}`,
          background: on ? accent : 'transparent', cursor: 'pointer', flexShrink: 0, padding: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: on ? 'var(--accent-contrast, #fff)' : 'transparent', fontSize: 11, fontWeight: 700,
        }}
      >{on ? '✓' : ''}</button>}
      <div style={{ flex: 1, minWidth: 0 }}>
        {/* v5.5.1 — the name opens the preview pane. Selection (the tick) and
            reading are two different intents and get two different controls. */}
        <div role="button" tabIndex={0} title="Open in the preview pane"
          onClick={() => openPreview({ kind: 'file', title: file.name, name: file.name, text: file.text, revisions: file.revisions, source: file.source, fileId: file.id, mime: file.mime, processingWarning: file.processingWarning })}
          onKeyDown={e => { if (e.key === 'Enter') openPreview({ kind: 'file', title: file.name, name: file.name, text: file.text, revisions: file.revisions, source: file.source, fileId: file.id, mime: file.mime, processingWarning: file.processingWarning }); }}
          style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: 'pointer' }}>{file.name}</div>
        <div style={{ fontSize: 10, color: 'var(--text-dimmer)' }}>{formatBytesShort(file.bytes)}{file.processingState ? ` · ${file.processingState.replace('-', ' ')}` : ''}{file.rawKey ? ' · original kept' : ' · legacy text only'}</div>
        {deepState && <div className="src-deep-state" title={deepState}>{deepState}</div>}
        {file.processingWarning && <div className="src-warning">{file.processingWarning}</div>}
        {access && onAccess && (
          <div className="src-access" role="radiogroup" aria-label={`Access for ${file.name}`}>
            {(['excluded', 'available', 'pinned'] as const).map(a => (
              <button key={a} type="button" role="radio" aria-checked={access === a}
                className={`src-access-opt is-${a} ${access === a ? 'on' : ''}`} title={ACCESS_TIP[a]}
                onClick={() => onAccess(a)}>{ACCESS_LABEL[a]}</button>
            ))}
          </div>
        )}
      </div>
      <button type="button" className="btn btn-ghost" style={{ fontSize: 10, padding: '2px 6px' }}
        title="Build/rebuild the local deterministic source index. No provider call." onClick={onDeepWork}>Deep Work</button>

      <button type="button" className="btn btn-ghost" style={{ fontSize: 11, padding: '2px 6px' }}
        title={file.rawKey ? 'Download the preserved original file' : 'Download this file'} onClick={() => void downloadProjectFile(file)}>⤓</button>
      <button type="button" className="btn btn-ghost" style={{ fontSize: 11, padding: '2px 6px' }}
        title="Remove from project" onClick={onRemove}>✕</button>
    </div>
  );
}
