import { useState, useEffect } from 'react';
import type { SavedPrompt } from '../types';
import { idbGet } from '../utils/idb';

// ── Projects (v2.6 first pass) ───────────────────────────────────────────────
// A project is a workspace with intent: a goal, pinned prompts, pinned
// generations, and a freeform notepad. Everything REFERENCES the existing
// library/archive — nothing is duplicated, deleting a project never deletes
// prompts or generations. Provider-neutral by construction (ids only).

export interface Project {
  id: string;
  name: string;
  goal: string;
  notes: string;
  pinnedPrompts: string[];     // SavedPrompt ids (any version row)
  pinnedGenerations: string[]; // archive record ids
  createdAt: number;
  updatedAt: number;
}

interface Props {
  projects: Project[];
  createProject: (name: string) => void;
  updateProject: (id: string, patch: Partial<Project>) => void;
  deleteProject: (id: string) => void;
  prompts: SavedPrompt[];
  onUsePrompt?: (text: string, mode: string) => void;
  activeProjectId: string | null;
  setActiveProjectId: (id: string | null) => void;
}

function PinnedThumb({ recId, onUnpin }: { recId: string; onUnpin: () => void }) {
  const [src, setSrc] = useState('');
  const [view, setView] = useState(false);
  const [full, setFull] = useState('');
  useEffect(() => {
    let cancelled = false;
    void idbGet(`thumb:${recId}`).then(v => { if (!cancelled && typeof v === 'string') setSrc(v); });
    return () => { cancelled = true; };
  }, [recId]);
  return (
    <>
      <div style={{ position: 'relative', borderRadius: 10, overflow: 'hidden', background: 'var(--bg3)', aspectRatio: '1' }}>
        {src ? (
          <img src={src} alt="" loading="lazy"
            onClick={async () => {
              const p = await idbGet(`prev:${recId}`);
              setFull(typeof p === 'string' && p ? p : src);
              setView(true);
            }}
            style={{ width: '100%', height: '100%', objectFit: 'cover', cursor: 'zoom-in', display: 'block' }} />
        ) : (
          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-dimmer)', fontSize: 16 }}>✦</div>
        )}
        <button onClick={onUnpin} title="Unpin from this project (stays in the Gallery)"
          style={{ position: 'absolute', top: 3, right: 3, width: 16, height: 16, borderRadius: 5, background: 'rgba(0,0,0,0.65)', color: '#fff', border: 'none', fontSize: 9, cursor: 'pointer', lineHeight: 1, padding: 0 }}>✕</button>
      </div>
      {view && (
        <div onClick={() => setView(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 400, background: 'rgba(0,0,0,0.82)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'zoom-out', padding: 30 }}>
          <img src={full} alt="" style={{ maxWidth: '92%', maxHeight: '92%', objectFit: 'contain', borderRadius: 12 }} />
        </div>
      )}
    </>
  );
}

export function ProjectsPage({
  projects, createProject, updateProject, deleteProject,
  prompts, onUsePrompt, activeProjectId, setActiveProjectId,
}: Props) {
  const [newName, setNewName] = useState('');
  const [delConfirm, setDelConfirm] = useState<string | null>(null);
  const [pinPickerId, setPinPickerId] = useState('');

  const open = projects.find(p => p.id === activeProjectId) ?? null;
  const rootOf = (p: SavedPrompt) => p.rootId ?? p.id;

  // ── Workspace ──────────────────────────────────────────────────────────────
  if (open) {
    const pinnedPromptRows = open.pinnedPrompts
      .map(id => prompts.find(p => p.id === id))
      .filter((p): p is SavedPrompt => !!p);
    // Latest version of each saved family, excluding already-pinned rows
    const pinnable = (() => {
      const latest = new Map<string, SavedPrompt>();
      for (const p of prompts) {
        const r = rootOf(p);
        const cur = latest.get(r);
        if (!cur || (p.version ?? 1) > (cur.version ?? 1)) latest.set(r, p);
      }
      return Array.from(latest.values()).filter(p => !open.pinnedPrompts.includes(p.id));
    })();

    return (
      <div style={{ maxWidth: 1100 }}>
        <button className="btn btn-ghost" style={{ fontSize: 12, marginBottom: 12 }}
          onClick={() => setActiveProjectId(null)}>← All projects</button>

        <input
          value={open.name}
          onChange={e => updateProject(open.id, { name: e.target.value })}
          placeholder="Project name"
          style={{ display: 'block', width: '100%', fontSize: 22, fontWeight: 700, background: 'transparent', border: 'none', color: 'var(--text)', padding: '2px 0', marginBottom: 4, outline: 'none' }} />
        <input
          value={open.goal}
          onChange={e => updateProject(open.id, { goal: e.target.value })}
          placeholder="What are you trying to make? (the goal keeps the work honest)"
          style={{ display: 'block', width: '100%', fontSize: 12.5, background: 'transparent', border: 'none', color: 'var(--text-dim)', padding: '2px 0', marginBottom: 18, outline: 'none' }} />

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(300px, 1fr) 340px', gap: 18, alignItems: 'start' }}>
          {/* Notes */}
          <div className="card">
            <div className="card-title">Notes</div>
            <div className="card-subtitle" style={{ marginBottom: 10 }}>
              Working memory — what you tried, what's next, which entry is current best.
            </div>
            <textarea
              value={open.notes}
              onChange={e => updateProject(open.id, { notes: e.target.value })}
              placeholder={"e.g.\n· current best: the third portrait from Tuesday\n· lighting still too warm — try 'overcast rim light' next\n· client wants 2:3 for print"}
              rows={16}
              style={{ width: '100%', fontSize: 12.5, lineHeight: 1.6, resize: 'vertical', fontFamily: 'var(--font-sans)' }} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Pinned prompts */}
            <div className="card">
              <div className="card-title">Pinned prompts</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, margin: '10px 0' }}>
                {pinnedPromptRows.length === 0 && (
                  <div style={{ fontSize: 11, color: 'var(--text-dimmer)' }}>Nothing pinned yet — pick from your library below.</div>
                )}
                {pinnedPromptRows.map(p => (
                  <div key={p.id} style={{ background: 'var(--bg3)', borderRadius: 9, padding: '7px 9px' }}>
                    <div style={{ fontSize: 10.5, color: 'var(--text)', lineHeight: 1.45, marginBottom: 5, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical' as never, overflow: 'hidden' }}>
                      {p.title ? <strong>{p.title}</strong> : p.text}
                      {(p.version ?? 1) > 1 && <span style={{ marginLeft: 5, fontSize: 8.5, fontWeight: 700, color: 'var(--accent-text)' }}>v{p.version}</span>}
                    </div>
                    <div style={{ display: 'flex', gap: 5 }}>
                      {onUsePrompt && (
                        <button className="btn btn-primary" style={{ fontSize: 9.5, padding: '3px 10px' }}
                          onClick={() => onUsePrompt(p.text, p.mode)}>↑ Use</button>
                      )}
                      <button className="btn btn-ghost" style={{ fontSize: 9.5, padding: '3px 9px' }}
                        onClick={() => { void navigator.clipboard.writeText(p.text); }}>⎘</button>
                      <button className="btn btn-ghost" style={{ fontSize: 9.5, padding: '3px 9px', marginLeft: 'auto' }}
                        title="Unpin (stays in your prompt library)"
                        onClick={() => updateProject(open.id, { pinnedPrompts: open.pinnedPrompts.filter(id => id !== p.id) })}>✕</button>
                    </div>
                  </div>
                ))}
              </div>
              {pinnable.length > 0 && (
                <div style={{ display: 'flex', gap: 6 }}>
                  <select value={pinPickerId} onChange={e => setPinPickerId(e.target.value)}
                    style={{ flex: 1, minWidth: 0, fontSize: 11, padding: '6px 9px', borderRadius: 999, background: 'var(--bg3)', color: 'var(--text-dim)', border: 'none' }}>
                    <option value="">Pin a saved prompt…</option>
                    {pinnable.map(p => (
                      <option key={p.id} value={p.id}>
                        {(p.title || p.text).slice(0, 48)}{(p.version ?? 1) > 1 ? ` (v${p.version})` : ''}
                      </option>
                    ))}
                  </select>
                  <button className="btn btn-primary" style={{ fontSize: 11 }} disabled={!pinPickerId}
                    onClick={() => { if (pinPickerId) { updateProject(open.id, { pinnedPrompts: [...open.pinnedPrompts, pinPickerId] }); setPinPickerId(''); } }}>＋</button>
                </div>
              )}
            </div>

            {/* Pinned generations */}
            <div className="card">
              <div className="card-title">Pinned generations</div>
              <div className="card-subtitle" style={{ marginBottom: 10 }}>
                Pin from any Gallery card's detail view (the ▣ Projects chips).
              </div>
              {open.pinnedGenerations.length === 0 ? (
                <div style={{ fontSize: 11, color: 'var(--text-dimmer)' }}>Nothing pinned yet.</div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(72px, 1fr))', gap: 7 }}>
                  {open.pinnedGenerations.map(recId => (
                    <PinnedThumb key={recId} recId={recId}
                      onUnpin={() => updateProject(open.id, { pinnedGenerations: open.pinnedGenerations.filter(id => id !== recId) })} />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Project list ───────────────────────────────────────────────────────────
  return (
    <div style={{ maxWidth: 1000 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
        <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>Projects</h1>
        <span style={{ fontSize: 11.5, color: 'var(--text-dimmer)' }}>workspaces with intent</span>
      </div>
      <div style={{ fontSize: 12, color: 'var(--text-dim)', marginBottom: 18, maxWidth: 620 }}>
        A project gathers everything about one piece of work — the goal, the prompts
        you're iterating, the generations worth keeping, and your notes — without
        duplicating anything from your library or Gallery.
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 20, maxWidth: 420 }}>
        <input value={newName} onChange={e => setNewName(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && newName.trim()) { createProject(newName.trim()); setNewName(''); } }}
          placeholder="New project name…"
          style={{ flex: 1, fontSize: 12.5, padding: '8px 12px' }} />
        <button className="btn btn-primary" style={{ fontSize: 12 }} disabled={!newName.trim()}
          onClick={() => { createProject(newName.trim()); setNewName(''); }}>＋ Create</button>
      </div>

      {projects.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 14, marginBottom: 22 }}>
          {projects.map(pr => (
            <div key={pr.id} onClick={() => setActiveProjectId(pr.id)}
              style={{ background: 'var(--bg2)', borderRadius: 16, padding: '14px 16px', cursor: 'pointer', position: 'relative', boxShadow: '0 1px 3px rgba(0,0,0,0.05), 0 4px 16px rgba(0,0,0,0.05)' }}>
              <div style={{ fontSize: 14, fontWeight: 650, marginBottom: 3, paddingRight: 22 }}>{pr.name || 'Untitled'}</div>
              <div style={{ fontSize: 11, color: 'var(--text-dim)', lineHeight: 1.45, minHeight: 30, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' as never, overflow: 'hidden', marginBottom: 8 }}>
                {pr.goal || <span style={{ color: 'var(--text-dimmer)' }}>No goal yet</span>}
              </div>
              <div style={{ fontSize: 10, color: 'var(--text-dimmer)', display: 'flex', gap: 10 }}>
                <span>⌘ {pr.pinnedPrompts.length} prompt{pr.pinnedPrompts.length === 1 ? '' : 's'}</span>
                <span>▦ {pr.pinnedGenerations.length} pinned</span>
                <span style={{ marginLeft: 'auto' }}>{new Date(pr.updatedAt).toLocaleDateString()}</span>
              </div>
              {delConfirm === pr.id ? (
                <button onClick={e => { e.stopPropagation(); deleteProject(pr.id); setDelConfirm(null); }}
                  style={{ position: 'absolute', top: 8, right: 8, background: 'var(--red, #dc2626)', color: '#fff', border: 'none', borderRadius: 6, fontSize: 9, padding: '2px 6px', cursor: 'pointer' }}>sure?</button>
              ) : (
                <button onClick={e => { e.stopPropagation(); setDelConfirm(pr.id); setTimeout(() => setDelConfirm(x => x === pr.id ? null : x), 2600); }}
                  title="Delete project (prompts & generations are never deleted)"
                  style={{ position: 'absolute', top: 7, right: 9, background: 'none', border: 'none', color: 'var(--text-dimmer)', fontSize: 11, cursor: 'pointer', padding: 2 }}>✕</button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Tips */}
      <div className="card" style={{ maxWidth: 620 }}>
        <div className="card-title">Tips — getting started</div>
        <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7, marginTop: 8 }}>
          <div>1 · Create a project and give it a one-line goal — "album cover for the EP", "20 product shots for the store".</div>
          <div>2 · Pin the prompt you're iterating. When a tweak works, save it as a new version (⤴ Ver in the prompt sidebar) — the whole history stays attached.</div>
          <div>3 · In the Gallery, open any card and use its ▣ Projects chips to pin keepers here.</div>
          <div>4 · Keep notes as you go: what you tried, what's next, which pinned entry is the current best. Future-you will be grateful.</div>
          <div style={{ marginTop: 6, color: 'var(--text-dimmer)', fontSize: 11 }}>Nothing is duplicated — projects only reference your library and archive, so deleting a project never deletes work.</div>
        </div>
      </div>
    </div>
  );
}

