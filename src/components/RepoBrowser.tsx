/* ── RepoBrowser (v6.1.1) — the repository, in your hands ────────────────────
   Hub crews can propose repository writes; this is the user's side of that
   arrangement, on every account tab. Browse the tree, open a file, edit, save,
   download, delete (moved to .hub-backups, never destroyed) and restore any
   backup.

   v6.1.1 — ROOTS. Root zero is the app's own source, and it is the only tree
   Vite is watching, so it is the only one where a write reloads the app. Add
   another folder (a clone, a different project) by pasting its path and it is
   inert: nothing watches it, nothing recompiles, a crew cannot take the UI
   down through it. New roots arrive READ-ONLY and stay that way until you flip
   the switch. Everything talks to the dev launcher on loopback through Vite's
   /launcher proxy, so this works in Chrome and Safari alike and needs
   `npm run dev` running. */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { openPreview } from '../utils/preview';
import { unifiedDiff, fmtStat } from '../utils/diffText';
import type { WidgetDef } from './WidgetBoard';

interface Root { id: string; label: string; path: string; writable: boolean; self: boolean; verify?: boolean }

async function call(path: string, init?: RequestInit): Promise<{ ok: boolean; body: Record<string, unknown> }> {
  try {
    const r = await fetch(`/launcher/repo/${path}`, init);
    return { ok: r.ok, body: await r.json().catch(() => ({})) as Record<string, unknown> };
  } catch {
    return { ok: false, body: { error: 'The dev launcher is not running — start the app with npm run dev.' } };
  }
}
const post = (path: string, body: unknown) => call(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export function RepoBrowser() {
  const [roots, setRoots] = useState<Root[] | null>(null);
  const [rootId, setRootId] = useState('self');
  const [files, setFiles] = useState<Array<{ rel: string; size: number }>>([]);
  const [filter, setFilter] = useState('');
  const [open, setOpen] = useState<{ rel: string; text: string; original: string; dirty: boolean } | null>(null);
  const [backups, setBackups] = useState<Array<{ name: string; rel: string; at: number; size: number; rootLabel?: string }>>([]);
  const [showBackups, setShowBackups] = useState(false);
  const [adding, setAdding] = useState('');
  const [msg, setMsg] = useState('');
  const root = roots?.find(r => r.id === rootId) ?? null;

  const loadRoots = useCallback(async () => {
    const s = await call('status');
    if (!s.ok) { setRoots([]); setMsg(String(s.body.error ?? 'launcher unavailable')); return null; }
    const list = (s.body.roots as Root[]) ?? [];
    setRoots(list);
    return list;
  }, []);
  const loadFiles = useCallback(async (id: string) => {
    const l = await call(`list?json=1&root=${encodeURIComponent(id)}`);
    setFiles(l.ok && Array.isArray(l.body.files) ? (l.body.files as Array<{ rel: string; size: number }>) : []);
    const b = await call('backups');
    setBackups(b.ok && Array.isArray(b.body.backups) ? (b.body.backups as typeof backups) : []);
  }, []);
  useEffect(() => { void loadRoots(); }, [loadRoots]);
  useEffect(() => { if (roots?.length) void loadFiles(rootId); }, [roots, rootId, loadFiles]);

  const openFile = async (rel: string) => {
    const r = await call(`read?path=${encodeURIComponent(rel)}&raw=1&root=${encodeURIComponent(rootId)}`);
    if (!r.ok) { setMsg(String(r.body.error ?? 'read failed')); return; }
    const text = String(r.body.text ?? '');
    setOpen({ rel, text, original: text, dirty: false });
  };
  const save = async () => {
    if (!open) return;
    const r = await post('write', { path: open.rel, content: open.text, root: rootId });
    setMsg(r.ok ? `Saved ${open.rel}. The previous version is in .hub-backups.${root?.self ? ' This is the app\u2019s own source, so it just hot-reloaded.' : ''}` : String(r.body.error ?? 'write refused'));
    if (r.ok) { setOpen({ ...open, original: open.text, dirty: false }); void loadFiles(rootId); }
  };
  const del = async (rel: string) => {
    if (!window.confirm(`Delete ${rel} from "${root?.label}"? It is moved to .hub-backups, not destroyed.`)) return;
    const r = await post('delete', { path: rel, root: rootId });
    setMsg(r.ok ? `Moved ${rel} to .hub-backups.` : String(r.body.error ?? 'delete refused'));
    if (open?.rel === rel) setOpen(null);
    void loadFiles(rootId);
  };
  const restore = async (name: string) => {
    const r = await post('restore', { name });
    setMsg(r.ok ? `Restored ${String(r.body.path ?? '')} (the current version was backed up first).` : String(r.body.error ?? 'restore refused'));
    void loadFiles(rootId);
  };
  const addRoot = async () => {
    const path = adding.trim(); if (!path) return;
    const r = await post('roots', { action: 'add', path });
    if (!r.ok) { setMsg(String(r.body.error ?? 'could not add that folder')); return; }
    setAdding(''); setMsg('Added, read-only. Turn writing on when you have looked at it.');
    await loadRoots();
  };
  const toggleWritable = async () => {
    if (!root || root.self) return;
    if (!root.writable && !window.confirm(`Let crews and this panel write to "${root.label}"?\n\n${root.path}\n\nEvery write is backed up first, and nothing here is watched by Vite, so the app will not reload.`)) return;
    const r = await post('roots', { action: 'writable', id: root.id, writable: !root.writable });
    if (!r.ok) setMsg(String(r.body.error ?? 'could not change that'));
    await loadRoots();
  };
  const removeRoot = async () => {
    if (!root || root.self) return;
    if (!window.confirm(`Stop showing "${root.label}"? The folder itself is untouched.`)) return;
    await post('roots', { action: 'remove', id: root.id });
    setRootId('self'); await loadRoots();
  };

  const shown = files.filter(f => !filter || f.rel.toLowerCase().includes(filter.toLowerCase())).slice(0, 400);
  const down = (rel: string) => void call(`read?path=${encodeURIComponent(rel)}&raw=1&root=${encodeURIComponent(rootId)}`).then(r => {
    if (!r.ok) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([String(r.body.text ?? '')], { type: 'text/plain' }));
    a.download = rel.split('/').pop() ?? 'file.txt'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  return (
    <div className="card acct-card repo-browser">
      <div className="repo-head">
        <div style={{ minWidth: 0 }}>
          <div className="card-title">Repository</div>
          <div className="card-subtitle">
            {roots === null ? 'Checking the dev launcher…'
              : !roots.length ? 'Not available — start the app with npm run dev.'
                : root ? <span title={root.path}>{root.path}</span> : ''}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
          <button className="btn btn-ghost" onClick={() => { void loadRoots(); void loadFiles(rootId); }} title="Re-read the tree and the backups">↻</button>
          <button className={`btn btn-ghost ${showBackups ? 'active' : ''}`} onClick={() => setShowBackups(v => !v)} title="Every version the launcher set aside before a write or a delete, newest first. Restore any of them.">Backups {backups.length ? `(${backups.length})` : ''}</button>
        </div>
      </div>

      {roots !== null && roots.length > 0 && (
        <div className="repo-roots">
          <label title="Which folder you are looking at. The first is this app's own source.">
            <span className="repo-fine">Root</span>
            <select value={rootId} onChange={e => { setRootId(e.target.value); setOpen(null); setFilter(''); }}>
              {roots.map(r => <option key={r.id} value={r.id}>{r.label}{r.self ? ' · live' : r.writable ? '' : ' · read-only'}</option>)}
            </select>
          </label>
          {root?.self
            ? <span className="repo-warn" title="Vite is watching this folder, so saving a file here hot-reloads the app you are using. Work is not lost — the archive, projects and jobs are stored — but the page will reload.">⚡ live — writes reload the app</span>
            : root && (
              <>
                <button className="btn btn-ghost" onClick={() => void toggleWritable()} title={root.writable ? 'Make this root read-only again' : 'Allow writes here. Nothing watches this folder, so the app will not reload.'}>
                  {root.writable ? '✓ writable' : '🔒 read-only'}
                </button>
                <button className="btn btn-ghost" onClick={() => void removeRoot()} title="Stop showing this folder (the folder is untouched)">remove</button>
                {root.verify === false && <span className="repo-fine" title="No tsconfig.json here, so a write cannot be typechecked. Apply will say so rather than pretend it passed.">no verify here</span>}
              </>
            )}
          <span style={{ flex: 1 }} />
          <input className="repo-filter" style={{ maxWidth: 260 }} value={adding} onChange={e => setAdding(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') void addRoot(); }}
            placeholder="Add a folder: paste its full path" title="Paste the full path to a folder on this machine — a clone of this repo, or another project. It is added read-only. Nothing is ever probed or guessed for you." />
          <button className="btn btn-ghost" disabled={!adding.trim()} onClick={() => void addRoot()}>＋ Add</button>
        </div>
      )}

      {(roots === null || !roots.length) && (
        <div className="repo-fine">
          The repository is the folder <code>npm run dev</code> runs in, plus any folder you add here.
          In this app&rsquo;s own source, reads and writes stay inside src/, docs/, scripts/ and the root configs,
          and the guards, bridges, launcher and server/ can be read but never written — by you or by a crew.
        </div>
      )}

      {roots !== null && roots.length > 0 && (
        <>
          <input className="repo-filter" value={filter} onChange={e => setFilter(e.target.value)} placeholder={`Filter ${files.length} files…`} />
          {showBackups ? (
            <div className="repo-list">
              {backups.length ? backups.map(b => (
                <div key={b.name} className="repo-row">
                  <span className="repo-name" title={b.name}>{b.rel}</span>
                  <span className="repo-fine">{b.rootLabel ? `${b.rootLabel} · ` : ''}{new Date(b.at).toLocaleString()}</span>
                  <button className="btn btn-ghost" onClick={() => void call(`backup?name=${encodeURIComponent(b.name)}`).then(r => { if (r.ok) openPreview({ kind: 'file', title: `${b.rel} @ ${new Date(b.at).toLocaleString()}`, name: b.rel.split('/').pop() ?? b.rel, text: String(r.body.text ?? ''), source: 'backup' }); })} title="View this version">view</button>
                  <button className="btn btn-ghost" onClick={() => void restore(b.name)} title="Put this version back (the current one is backed up first)">restore</button>
                  <span />
                </div>
              )) : <div className="repo-fine">No backups yet.</div>}
            </div>
          ) : (
            <div className="repo-list">
              {shown.map(f => (
                <div key={f.rel} className={`repo-row ${open?.rel === f.rel ? 'active' : ''}`}>
                  <span className="repo-name" role="button" tabIndex={0} onClick={() => void openFile(f.rel)} onKeyDown={e => { if (e.key === 'Enter') void openFile(f.rel); }} title="Open for editing">{f.rel}</span>
                  <span className="repo-fine">{(f.size / 1024).toFixed(1)} KB</span>
                  <button className="btn btn-ghost" onClick={() => void call(`read?path=${encodeURIComponent(f.rel)}&raw=1&root=${encodeURIComponent(rootId)}`).then(r => { if (r.ok) openPreview({ kind: 'file', title: f.rel, name: f.rel.split('/').pop() ?? f.rel, text: String(r.body.text ?? ''), source: root?.label ?? 'repository' }); })} title="Open in the preview pane">view</button>
                  <button className="btn btn-ghost" onClick={() => down(f.rel)} title="Download">⤓</button>
                  <button className="btn btn-ghost" onClick={() => void del(f.rel)} title="Delete (moved to .hub-backups)">✕</button>
                </div>
              ))}
              {!shown.length && <div className="repo-fine">Nothing matches.</div>}
            </div>
          )}
          {open && (
            <div className="repo-editor">
              <div className="repo-head">
                <strong className="repo-name">{open.rel}{open.dirty ? ' •' : ''}</strong>
                <div style={{ display: 'flex', gap: 6 }}>
                  {open.dirty && (
                    <button className="btn btn-ghost" onClick={() => { const d = unifiedDiff(open.original, open.text, open.rel); openPreview({ kind: 'diff', title: `${open.rel} · ${fmtStat(d.stat)}`, diff: d.text, source: 'your unsaved edit' }); }} title="See your changes against the file on disk">◧ diff</button>
                  )}
                  <button className="btn btn-primary" disabled={!open.dirty} onClick={() => void save()} title={root?.self ? 'Write it to the app\u2019s own source. The previous version is kept, and the app will hot-reload.' : 'Write it to this root. The previous version is kept in .hub-backups.'}>Save</button>
                  <button className="btn btn-ghost" onClick={() => setOpen(null)}>Close</button>
                </div>
              </div>
              <textarea value={open.text} spellCheck={false} onChange={e => setOpen({ ...open, text: e.target.value, dirty: e.target.value !== open.original })} />
            </div>
          )}
        </>
      )}
      {msg && <div className="repo-fine repo-msg" onClick={() => setMsg('')} title="Click to dismiss">{msg}</div>}
    </div>
  );
}

/** The widget every account board adds. One definition; seven boards. */
export function repoWidget(node: ReactNode = <RepoBrowser />): WidgetDef {
  return { id: 'repo', title: 'Repository', defaultSpan: 12, node };
}
