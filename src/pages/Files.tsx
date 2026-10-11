import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  listFiles, deleteFile, createPublicUrl, revokePublicUrl, fetchFileObjectUrl,
  fileBytes, fileType, isPublicEligible,
  DEFAULT_PUBLIC_URL_EXPIRY_SECONDS,
  type XaiFile,
} from '../utils/files';
import { loadCollections, type CollectionDef } from '../utils/collections';

interface Props { apiKey: string; }

const EXPIRY_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 3600, label: '1 hour' },
  { value: 21600, label: '6 hours' },
  { value: 86400, label: '24 hours' },
  { value: 604800, label: '7 days' },
  { value: 2592000, label: '30 days' },
];

function fmtBytes(n: number): string {
  if (!n) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
function fmtDate(unix?: number | null): string {
  if (!unix) return '—';
  return new Date(unix * 1000).toLocaleString();
}
function fmtExpiry(unix?: number | null): string {
  if (!unix) return 'never';
  const ms = unix * 1000 - Date.now();
  if (ms <= 0) return 'expired';
  const mins = Math.round(ms / 60000);
  if (mins < 60) return `in ${mins}m`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return `in ${hrs}h`;
  return `in ${Math.round(hrs / 24)}d`;
}

export function FilesPage({ apiKey }: Props) {
  const [files, setFiles] = useState<XaiFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'created_at' | 'filename' | 'size'>('created_at');
  const [busyId, setBusyId] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string>('');
  const [confirmRevokeId, setConfirmRevokeId] = useState<string>('');
  const [expiryChoice, setExpiryChoice] = useState<Record<string, number>>({});
  const [notice, setNotice] = useState('');
  // v4.10 Phase 9 — this page is now the viewer for what the Reference
  // Builder chose to upload (build plan D13). Before v4.10, uploadFile() had
  // no callers anywhere in this app but this page's own account browser, so
  // this list was empty for nearly every user; a Reference's "keep uploaded
  // copies" toggle (off by default) is now the only in-app source of uploads.
  const [collections, setCollections] = useState<CollectionDef[]>([]);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [list, defs] = await Promise.all([
        listFiles(apiKey, { sortBy, order: 'desc', limit: 100 }),
        loadCollections(),
      ]);
      setFiles(list);
      setCollections(defs);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load files');
    } finally {
      setLoading(false);
    }
  }, [apiKey, sortBy]);

  useEffect(() => { load(); }, [load]);

  /** fileId -> names of every built reference using it. Almost always 0 or 1
   *  entries (each upload is fresh per reference — see referenceSpec.ts
   *  uploadMember), but a Map<string, string[]> costs nothing extra to
   *  support the rare case without a second code path for it. */
  const referencedBy = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const c of collections) {
      for (const member of c.reference?.members ?? []) {
        if (!member.fileId) continue;
        const names = m.get(member.fileId) ?? [];
        names.push(c.name);
        m.set(member.fileId, names);
      }
    }
    return m;
  }, [collections]);

  const now = Date.now() / 1000;
  const orphanCount = files.filter(f => !referencedBy.has(f.id) && (now - (f.created_at ?? now)) > 86400).length;
  const totalBytes = files.reduce((sum, f) => sum + fileBytes(f), 0);

  function flashNotice(msg: string) {
    setNotice(msg);
    setTimeout(() => setNotice(''), 2500);
  }

  async function handleCreateLink(f: XaiFile) {
    setBusyId(f.id); setError('');
    try {
      const secs = expiryChoice[f.id] ?? DEFAULT_PUBLIC_URL_EXPIRY_SECONDS;
      const resp = await createPublicUrl(apiKey, f.id, secs);
      try { await navigator.clipboard.writeText(resp.public_url); flashNotice('Public link created and copied to clipboard'); }
      catch { flashNotice('Public link created'); }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create public link');
    } finally {
      setBusyId('');
    }
  }

  async function handleRevoke(f: XaiFile) {
    setBusyId(f.id); setError(''); setConfirmRevokeId('');
    try {
      await revokePublicUrl(apiKey, f.id);
      flashNotice('Public link revoked');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to revoke public link');
    } finally {
      setBusyId('');
    }
  }

  async function handleDelete(f: XaiFile) {
    setBusyId(f.id); setError(''); setConfirmDeleteId('');
    try {
      await deleteFile(apiKey, f.id);
      flashNotice('File deleted');
      setFiles(prev => prev.filter(x => x.id !== f.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete file');
    } finally {
      setBusyId('');
    }
  }

  async function handleDownload(f: XaiFile) {
    setBusyId(f.id); setError('');
    try {
      const url = await fetchFileObjectUrl(apiKey, f.id);
      const a = document.createElement('a');
      a.href = url; a.download = f.filename || f.id;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to download file');
    } finally {
      setBusyId('');
    }
  }

  async function copyLink(url: string) {
    try { await navigator.clipboard.writeText(url); flashNotice('Link copied'); }
    catch { flashNotice('Copy failed — select and copy manually'); }
  }

  const filtered = files.filter(f =>
    !search || (f.filename ?? f.id).toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="card" style={{ maxWidth: 860 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 6, flexWrap: 'wrap' }}>
        <div className="card-title" style={{ fontSize: 20 }}>Files</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search files…"
            style={{ width: 180, fontSize: 12, padding: '6px 12px' }}
          />
          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value as typeof sortBy)}
            style={{ fontSize: 12, padding: '6px 10px', borderRadius: 999, background: 'var(--bg3)', color: 'var(--text-dim)', border: 'none' }}
          >
            <option value="created_at">Newest</option>
            <option value="filename">Name</option>
            <option value="size">Size</option>
          </select>
          <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={load} disabled={loading}>↺ Refresh</button>
        </div>
      </div>

      <div className="card-subtitle" style={{ marginBottom: 10 }}>
        Nothing is uploaded here unless you turn on "Keep uploaded copies on xAI" for a reference in the Reference Builder.
        When you do, its images are sent once and reused instead of being re-sent with every generation.
        This is xAI's storage — deleting here frees remote space, and the reference will offer to re-upload.
      </div>

      {!loading && files.length > 0 && (
        <div style={{
          display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 11, color: 'var(--text-dim)',
          padding: '8px 12px', borderRadius: 10, background: 'var(--bg3)', marginBottom: 14,
        }}>
          <span><b>{files.length}</b> file{files.length === 1 ? '' : 's'}</span>
          <span><b>{fmtBytes(totalBytes)}</b> total</span>
          <span><b>{files.filter(f => referencedBy.has(f.id)).length}</b> attributed to a reference</span>
          {orphanCount > 0 && (
            <span style={{ color: 'var(--text-dimmer)' }} title="Not used by any built reference, and over a day old">
              <b>{orphanCount}</b> unreferenced
            </span>
          )}
        </div>
      )}

      {notice && (
        <div style={{ fontSize: 12, color: 'var(--accent-text)', background: 'var(--accent-bg)', borderRadius: 10, padding: '8px 12px', marginBottom: 12 }}>
          {notice}
        </div>
      )}
      {error && (
        <div className="error-banner" style={{ marginBottom: 12 }}>⚠ {error}</div>
      )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--text-dimmer)', fontSize: 13 }}>Loading files…</div>
      ) : filtered.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '56px 0' }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-dim)', marginBottom: 6 }}>
            {search ? 'No files match your search.' : 'Nothing uploaded'}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-dimmer)' }}>
            {search
              ? 'Try a different search term.'
              : 'Your references are stored on this machine and sent fresh with each generation. Turn on "Keep uploaded copies on xAI" for a reference in the Reference Builder to see it here.'}
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {filtered.map(f => {
            const hasPublic = !!f.public_url;
            const eligible = isPublicEligible(f);
            const busy = busyId === f.id;
            return (
              <div key={f.id} style={{
                background: 'var(--bg2)', borderRadius: 14, padding: '12px 14px',
                boxShadow: '0 1px 3px rgba(0,0,0,0.04)', opacity: busy ? 0.6 : 1,
              }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {f.filename || f.id}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-dimmer)', marginTop: 2 }}>
                      {fmtBytes(fileBytes(f))} · {fileType(f) || 'unknown type'} · {fmtDate(f.created_at)}
                    </div>
                    {referencedBy.has(f.id) ? (
                      <div style={{ fontSize: 10.5, color: 'var(--accent-text)', marginTop: 3 }}>
                        ◈ {referencedBy.get(f.id)!.join(', ')}
                      </div>
                    ) : (
                      <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 3 }}>
                        Not referenced
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                    <button className="btn btn-ghost btn-icon" title="Download" onClick={() => handleDownload(f)} disabled={busy}>↓</button>
                    {confirmDeleteId === f.id ? (
                      <>
                        <button className="btn btn-icon" style={{ background: 'var(--red, #dc2626)', color: '#fff', fontSize: 11 }} onClick={() => handleDelete(f)} disabled={busy}>Confirm delete</button>
                        <button className="btn btn-ghost btn-icon" onClick={() => setConfirmDeleteId('')}>Cancel</button>
                      </>
                    ) : (
                      <button className="btn btn-ghost btn-icon" title="Delete file" style={{ color: 'var(--red, #dc2626)' }} onClick={() => { setConfirmDeleteId(f.id); setConfirmRevokeId(''); }} disabled={busy}>🗑</button>
                    )}
                  </div>
                </div>

                {/* Public URL row */}
                <div style={{ marginTop: 10, paddingTop: 10, borderTop: '0.5px solid var(--border)' }}>
                  {hasPublic ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 11, color: 'var(--accent-text)', fontWeight: 500 }}>🔗 Public</span>
                      <span style={{ fontSize: 11, color: 'var(--text-dimmer)' }}>expires {fmtExpiry(f.public_url_expires_at)}</span>
                      <code style={{ fontSize: 10, color: 'var(--text-dim)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 260, flex: 1 }}>{f.public_url}</code>
                      <button className="btn btn-ghost" style={{ fontSize: 10, padding: '3px 8px' }} onClick={() => copyLink(f.public_url!)}>Copy</button>
                      {/* Modify expiry: re-create with a new expires_after (updates in place) */}
                      <select
                        value={expiryChoice[f.id] ?? DEFAULT_PUBLIC_URL_EXPIRY_SECONDS}
                        onChange={e => setExpiryChoice(prev => ({ ...prev, [f.id]: Number(e.target.value) }))}
                        style={{ fontSize: 10, padding: '3px 6px', borderRadius: 999, background: 'var(--bg3)', color: 'var(--text-dim)', border: 'none' }}
                      >
                        {EXPIRY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                      <button className="btn btn-ghost" style={{ fontSize: 10, padding: '3px 8px' }} onClick={() => handleCreateLink(f)} disabled={busy} title="Update this link's expiry">Update expiry</button>
                      {confirmRevokeId === f.id ? (
                        <>
                          <button className="btn btn-icon" style={{ background: 'var(--red, #dc2626)', color: '#fff', fontSize: 10, padding: '3px 8px' }} onClick={() => handleRevoke(f)} disabled={busy}>Confirm revoke</button>
                          <button className="btn btn-ghost" style={{ fontSize: 10, padding: '3px 8px' }} onClick={() => setConfirmRevokeId('')}>Cancel</button>
                        </>
                      ) : (
                        <button className="btn btn-ghost" style={{ fontSize: 10, padding: '3px 8px', color: 'var(--red, #dc2626)' }} onClick={() => { setConfirmRevokeId(f.id); setConfirmDeleteId(''); }} disabled={busy}>Revoke</button>
                      )}
                    </div>
                  ) : eligible ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 11, color: 'var(--text-dimmer)' }}>Private</span>
                      <select
                        value={expiryChoice[f.id] ?? DEFAULT_PUBLIC_URL_EXPIRY_SECONDS}
                        onChange={e => setExpiryChoice(prev => ({ ...prev, [f.id]: Number(e.target.value) }))}
                        style={{ fontSize: 10, padding: '3px 6px', borderRadius: 999, background: 'var(--bg3)', color: 'var(--text-dim)', border: 'none' }}
                      >
                        {EXPIRY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                      <button className="btn btn-ghost" style={{ fontSize: 10, padding: '3px 10px' }} onClick={() => handleCreateLink(f)} disabled={busy}>🔗 Create public link</button>
                    </div>
                  ) : (
                    <span style={{ fontSize: 11, color: 'var(--text-dimmer)' }}>
                      Private · not eligible for a public link (type or size limit)
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 16, lineHeight: 1.6 }}>
        Public links live on xAI's CDN and require no key to open. Deleting a file also revokes its link. Max 1,000 active links; only png/jpg/mp4/pdf under 50 MiB are eligible.
      </div>
    </div>
  );
}

