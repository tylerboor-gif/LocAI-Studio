import { useState } from 'react';
import type { SavedPrompt } from '../types';

interface Props {
  prompts: SavedPrompt[];
  /** Sends the prompt into the current tab's generation/chat input */
  onSelect?: (text: string, prompt?: SavedPrompt) => void;
  onDelete: (id: string) => void;
  onUpdate?: (id: string, patch: { text?: string; title?: string; starred?: boolean }) => void;
  onReorder?: (dragId: string, targetId: string) => void;
  onSaveVersion?: (rootId: string, text: string) => void;
  /** Called alongside onSelect so a saved generator setup can be restored too */
  onRestore?: (prompt: SavedPrompt) => void;
  /** v3.3.2 E1: send this prompt's text to another generating tab. */
  onSendToTab?: (text: string, destination: string) => void;
  /** Tabs the prompt can be sent to: [{ id, label }]. */
  sendTargets?: Array<{ id: string; label: string }>;
  activeMode: string;
  /** v4.1: Studio widens the shelf beyond the exact tab. When supplied this
   *  replaces the `mode === activeMode` test; Ty Mode passes nothing and keeps
   *  the 4.0.3 behaviour exactly. */
  scopeFilter?: (promptMode: string) => boolean;
  /** Scope switcher rendered above the list — supplied by App in Studio. */
  scopeControls?: React.ReactNode;
  /** Home-tab label for a prompt, shown when the shelf is wider than one tab. */
  scopeLabelFor?: (promptMode: string) => string;
  onExport?: () => void;
  onImport?: () => void;
}

export function PromptLibrary({ prompts, onSelect, onDelete, onUpdate, onReorder, onSaveVersion, onRestore, onSendToTab, sendTargets, activeMode, scopeFilter, scopeControls, scopeLabelFor, onExport, onImport }: Props) {
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  // Inline editing state for one card at a time
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState('');
  const [draftTitle, setDraftTitle] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  // Versioning UI state
  const [selVerId, setSelVerId] = useState<string | null>(null);
  const [versioningRoot, setVersioningRoot] = useState<string | null>(null);
  const [versionDraft, setVersionDraft] = useState('');

  const inScope = (m: string) => (scopeFilter ? scopeFilter(m) : m === activeMode);
  const modeCount = prompts.filter(p => inScope(p.mode as string)).length;

  // Small import/export controls shown in the header (per-tab prompt backups).
  const controls = (onExport || onImport) ? (
    <span style={{ display: 'inline-flex', gap: 2, marginLeft: 'auto' }}>
      {onImport && (
        <button onClick={onImport} title="Import saved prompts from a JSON file (merges)"
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-dimmer)', fontSize: 12, padding: '0 3px', lineHeight: 1 }}>⬆</button>
      )}
      {onExport && modeCount > 0 && (
        <button onClick={onExport} title="Export this tab's saved prompts to a JSON file"
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-dimmer)', fontSize: 12, padding: '0 3px', lineHeight: 1 }}>⬇</button>
      )}
    </span>
  ) : null;

  const filtered = prompts
    .filter(p => inScope(p.mode as string))
    .filter(p => !query
      || p.text.toLowerCase().includes(query.toLowerCase())
      || (p.title ?? '').toLowerCase().includes(query.toLowerCase()));

  // v2.6: group version families. Each card shows its NEWEST version; expanding
  // reveals the history (v3 · v2 · v1) with any version selectable.
  // v3.3.6: starred families float to the top so a long shelf stays usable.
  const rootOf = (p: { rootId?: string; id: string }) => p.rootId ?? p.id;
  const families = (() => {
    const map = new Map<string, typeof filtered>();
    for (const p of filtered) {
      const r = rootOf(p);
      const arr = map.get(r) ?? [];
      arr.push(p); map.set(r, arr);
    }
    return Array.from(map.entries()).map(([root, rows]) => ({
      root,
      rows: [...rows].sort((a, b) => (b.version ?? 1) - (a.version ?? 1) || b.savedAt - a.savedAt),
      starred: rows.some(r => r.starred),
    })).sort((a, b) => Number(b.starred) - Number(a.starred));
  })();

  if (modeCount === 0) {
    return (
      <div className="sidebar-section">
        <div className="sidebar-label" style={{ display: 'flex', alignItems: 'center' }}>Saved Prompts {controls}</div>
        <div style={{ fontSize: 11, color: 'var(--text-dimmer)', padding: '4px 8px', lineHeight: 1.5 }}>
          Save a prompt after generating to reuse it here.
        </div>
      </div>
    );
  }

  return (
    <div className="sidebar-section">
      <div className="sidebar-label" style={{ display: 'flex', alignItems: 'center' }}>Saved Prompts ({modeCount}) {controls}</div>

      {scopeControls}

      {/* Search filter */}
      <input
        value={query}
        onChange={e => setQuery(e.target.value)}
        placeholder="Filter prompts…"
        style={{
          width: '100%', boxSizing: 'border-box',
          fontSize: 11, padding: '5px 8px', marginBottom: 6,
          background: 'var(--bg)', border: '1px solid var(--border)',
          borderRadius: 6, color: 'var(--text)',
          fontFamily: 'var(--font-sans)',
        }}
      />

      {filtered.length === 0 ? (
        <div style={{ fontSize: 11, color: 'var(--text-dimmer)', padding: '4px 8px' }}>No matches</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {families.map(fam => {
            const p = fam.rows[0];
            const isOpen = expanded === fam.root;
            const shown = fam.rows.find(r => r.id === selVerId) ?? p;
            const previewText = p.text.length > 48 ? p.text.slice(0, 48) + '…' : p.text;
            const preview = p.title
              ? <strong style={{ fontWeight: 600 }}>{p.title}</strong>
              : previewText;
            return (
              <div key={p.id} className={p.target === 'negative' ? 'saved-prompt-negative' : undefined}
                draggable={!!onReorder && editingId !== p.id}
                onDragStart={e => { setDragId(p.id); e.dataTransfer.effectAllowed = 'move'; }}
                onDragOver={e => { if (dragId && dragId !== p.id) { e.preventDefault(); setDragOverId(p.id); } }}
                onDragLeave={() => { if (dragOverId === p.id) setDragOverId(null); }}
                onDrop={e => {
                  e.preventDefault();
                  if (dragId && dragId !== p.id) onReorder?.(dragId, p.id);
                  setDragId(null); setDragOverId(null);
                }}
                onDragEnd={() => { setDragId(null); setDragOverId(null); }}
                title={onReorder ? 'Drag to reorder' : undefined}
                style={{
                  background: 'var(--bg3)', borderRadius: 7,
                  border: dragOverId === p.id ? '1px solid var(--accent)' : '1px solid var(--border)',
                  overflow: 'hidden',
                  opacity: dragId === p.id ? 0.45 : 1,
                  cursor: onReorder && editingId !== p.id ? 'grab' : undefined,
                  transition: 'opacity 0.12s, border-color 0.12s',
                }}>
                {/* Row — clicking expands/collapses; it never sends. Only the
                    "Copy prompt" button (below, when expanded) copies to clipboard. */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '5px 6px' }}>
                  <button
                    onClick={() => { setExpanded(isOpen ? null : fam.root); setSelVerId(null); setVersioningRoot(null); }}
                    title={isOpen ? 'Collapse' : 'Expand to preview'}
                    style={{
                      flex: 1, background: 'none', border: 'none', cursor: 'pointer',
                      textAlign: 'left', fontSize: 10, color: 'var(--text-dim)',
                      lineHeight: 1.4, fontFamily: 'var(--font-sans)', padding: 0,
                      overflow: 'hidden',
                    }}
                  >
                    {fam.starred && (
                      <span style={{ marginRight: 4, color: 'var(--accent-text)', fontSize: 10 }} title="Starred">★</span>
                    )}
                    {preview}
                    {fam.rows.length > 1 && (
                      <span style={{ marginLeft: 5, fontSize: 8.5, fontWeight: 700, color: 'var(--accent-text)', background: 'var(--accent-bg)', borderRadius: 999, padding: '1px 6px', verticalAlign: 'middle' }}>v{p.version ?? 1}</span>
                    )}
                    {/* v4.1: when the shelf is wider than one tab, every row has
                        to say where it actually lives — otherwise "Use" is a
                        guess about which page it will land on. */}
                    {scopeLabelFor && (p.mode as string) !== activeMode && (
                      <span style={{ marginLeft: 5, fontSize: 8.5, color: 'var(--text-dimmer)', fontFamily: 'var(--font-mono)', verticalAlign: 'middle' }}>
                        {scopeLabelFor(p.mode as string)}
                      </span>
                    )}
                  </button>
                  {onUpdate && (
                    <button
                      // v4.7 — the row renders ★ when ANY version in the family is
                      // starred (fam.starred, line ~164) but the button flipped the
                      // NEWEST version's flag. Where an older version carried the
                      // star, the button showed "Unstar", clicking it set
                      // starred: true on a different row, and nothing appeared to
                      // happen. Both now act on the version being shown.
                      onClick={() => onUpdate(shown.id, { starred: !shown.starred })}
                      title={shown.starred ? 'Unstar' : 'Star — keeps this prompt at the top'}
                      style={{
                        background: 'none', border: 'none', cursor: 'pointer',
                        color: p.starred ? 'var(--accent-text)' : 'var(--text-dimmer)',
                        fontSize: 12, padding: '2px 4px', flexShrink: 0, lineHeight: 1,
                      }}
                    >{p.starred ? '★' : '☆'}</button>
                  )}
                  <button
                    onClick={() => { setExpanded(isOpen ? null : fam.root); setSelVerId(null); setVersioningRoot(null); }}
                    title={isOpen ? 'Collapse' : 'Expand to preview'}
                    style={{
                      background: 'none', border: 'none', cursor: 'pointer',
                      color: 'var(--text-dimmer)', fontSize: 13, padding: '2px 6px',
                      transition: 'transform 0.15s', transform: isOpen ? 'rotate(180deg)' : 'none',
                      flexShrink: 0, lineHeight: 1,
                    }}
                  >▾</button>
                </div>

                {/* Expanded full text */}
                {isOpen && (
                  <div style={{
                    padding: '6px 8px 8px',
                    borderTop: '1px solid var(--border)',
                    background: 'var(--bg)',
                  }}>
                    {fam.rows.length > 1 && (
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 6 }}>
                        {fam.rows.map(v => {
                          const act = v.id === shown.id;
                          return (
                            <button key={v.id}
                              onClick={() => { setSelVerId(v.id); setVersioningRoot(null); }}
                              title={`Saved ${new Date(v.savedAt).toLocaleString()}`}
                              style={{ fontSize: 9.5, padding: '2px 8px', borderRadius: 999, border: 'none', cursor: 'pointer', background: act ? 'var(--accent-bg)' : 'var(--bg3)', color: act ? 'var(--accent-text)' : 'var(--text-dimmer)', fontWeight: act ? 700 : 400 }}
                            >v{v.version ?? 1}</button>
                          );
                        })}
                      </div>
                    )}
                    {editingId === shown.id ? (
                      <>
                        {/* Edit mode: optional title + full prompt text */}
                        <input
                          value={draftTitle}
                          onChange={e => setDraftTitle(e.target.value)}
                          placeholder="Title (optional)"
                          style={{ width: '100%', fontSize: 10, padding: '5px 8px', marginBottom: 5 }}
                        />
                        <textarea
                          value={draftText}
                          onChange={e => setDraftText(e.target.value)}
                          rows={5}
                          style={{ width: '100%', fontSize: 10, lineHeight: 1.5, marginBottom: 6, resize: 'vertical' }}
                        />
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            className="btn btn-primary"
                            style={{ fontSize: 10, padding: '4px 12px', flex: 1 }}
                            disabled={!draftText.trim()}
                            onClick={() => {
                              // v4.7 — was `p.id`, which is fam.rows[0]: the NEWEST
                              // version. `shown` is the version actually on screen
                              // (line ~125, resolved from selVerId), and edit mode is
                              // gated on `shown.id`. So expanding a v3 family,
                              // selecting v1, editing and saving overwrote v3 with
                              // your edit of v1 — and left v1 untouched. No error, no
                              // warning; you would only notice when the newest version
                              // had become something you never wrote. Found by Kimi.
                              onUpdate?.(shown.id, { text: draftText.trim(), title: draftTitle.trim() });
                              setEditingId(null);
                            }}
                          >✓ Save</button>
                          <button
                            className="btn btn-ghost"
                            style={{ fontSize: 10, padding: '4px 9px' }}
                            onClick={() => setEditingId(null)}
                          >Cancel</button>
                        </div>
                      </>
                    ) : versioningRoot === fam.root ? (
                      <>
                        <div style={{ fontSize: 9.5, color: 'var(--text-dimmer)', marginBottom: 4 }}>
                          Saving as v{Math.max(...fam.rows.map(v => v.version ?? 1)) + 1} — every earlier version stays in the history
                        </div>
                        <textarea
                          value={versionDraft}
                          onChange={e => setVersionDraft(e.target.value)}
                          rows={5}
                          style={{ width: '100%', fontSize: 10, lineHeight: 1.5, resize: 'vertical', marginBottom: 6 }}
                        />
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="btn btn-primary" style={{ fontSize: 10, padding: '4px 12px', flex: 1 }}
                            disabled={!versionDraft.trim()}
                            onClick={() => { onSaveVersion?.(fam.root, versionDraft); setVersioningRoot(null); setSelVerId(null); }}>
                            ✓ Save as v{Math.max(...fam.rows.map(v => v.version ?? 1)) + 1}
                          </button>
                          <button className="btn btn-ghost" style={{ fontSize: 10 }} onClick={() => setVersioningRoot(null)}>Cancel</button>
                        </div>
                      </>
                    ) : (
                      <>
                        {p.title && (
                          <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--text)', marginBottom: 3 }}>{p.title}</div>
                        )}
                        <div style={{
                          fontSize: 10, color: 'var(--text)', lineHeight: 1.5,
                          maxHeight: 120, overflowY: 'auto', marginBottom: 6,
                          scrollbarWidth: 'thin',
                        }}>
                          {shown.text}
                          {shown.negativePrompt && (
                            <div style={{ marginTop: 6, paddingTop: 6, borderTop: '1px solid var(--border)', color: 'var(--text-dimmer)' }}>
                              <span style={{ fontSize: 9, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Negative</span>
                              <div>{shown.negativePrompt}</div>
                            </div>
                          )}
                          {shown.settings && (() => {
                            try {
                              const s = JSON.parse(shown.settings) as Record<string, unknown>;
                              // Forge writes cfgScale/checkpoint, unComfy writes
                              // cfg/unet. Read either, so one shared shelf shows
                              // a readable recipe whichever page saved it.
                              const cfg = s.cfg ?? s.cfgScale;
                              const model = (s.unet ?? s.checkpoint) as string | undefined;
                              const engine = s.unet !== undefined ? 'unComfy'
                                : s.checkpoint !== undefined ? 'Forge' : null;
                              const bits = [
                                s.steps && `${s.steps} steps`,
                                cfg !== undefined && cfg !== null ? `CFG ${cfg}` : null,
                                s.width && `${s.width}×${s.height}`,
                                s.sampler,
                                s.scheduler,
                                s.seedLocked && s.seed !== undefined ? `🔒 seed ${s.seed}` : null,
                                s.denoise !== undefined ? `denoise ${s.denoise}` : null,
                                Array.isArray(s.loras) && s.loras.length ? `${s.loras.length} LoRA` : null,
                              ].filter(Boolean);
                              return (
                                <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 3, alignItems: 'center' }}>
                                  {engine && (
                                    <span title={model ? `${engine} · ${model}` : engine}
                                      style={{ fontSize: 8.5, fontWeight: 600, padding: '1px 6px', borderRadius: 999, background: 'var(--accent-bg)', color: 'var(--accent-text)' }}>
                                      ⚙ {engine}
                                    </span>
                                  )}
                                  {model && (
                                    <span title={model} style={{ fontSize: 8.5, padding: '1px 6px', borderRadius: 999, background: 'var(--bg2)', color: 'var(--text-dimmer)', maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                      {model.replace(/\.(safetensors|gguf|ckpt)$/i, '')}
                                    </span>
                                  )}
                                  {bits.map((b, i) => (
                                    <span key={i} style={{ fontSize: 8.5, padding: '1px 6px', borderRadius: 999, background: 'var(--bg2)', color: 'var(--text-dimmer)' }}>{String(b)}</span>
                                  ))}
                                </div>
                              );
                            } catch { return null; }
                          })()}
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          {onSelect && (
                            <button
                              className="btn btn-primary"
                              style={{ fontSize: 10, padding: '4px 12px', flex: 1 }}
                              onClick={() => { onRestore?.(shown); onSelect(shown.text, shown); setExpanded(null); }}
                            >↑ Use {shown.target === 'negative' ? 'negative' : ''}</button>
                          )}
                          {onSendToTab && sendTargets && sendTargets.length > 0 && (
                            <select
                              value=""
                              title="Send this prompt to another generating tab"
                              onChange={e => { if (e.target.value) { onSendToTab(shown.text, e.target.value); e.target.value = ''; } }}
                              style={{ fontSize: 10, padding: '4px 6px', borderRadius: 7, border: '1px solid var(--border)', background: 'var(--bg2)', color: 'var(--text-dim)', cursor: 'pointer' }}
                            >
                              <option value="">➤ Send to…</option>
                              {sendTargets.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
                            </select>
                          )}
                          <button
                            className="btn btn-ghost"
                            style={{ fontSize: 10, padding: '4px 9px' }}
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(shown.text);
                                setCopiedId(shown.id);
                                setTimeout(() => setCopiedId(null), 1400);
                              } catch { /* clipboard unavailable */ }
                            }}
                          >{copiedId === shown.id ? '✓' : '⎘ Copy'}</button>
                          {onSaveVersion && (
                            <button
                              className="btn btn-ghost"
                              style={{ fontSize: 10, padding: '4px 8px' }}
                              onClick={() => { setVersioningRoot(fam.root); setVersionDraft(shown.text); }}
                              title="Save an edited copy as the next version — the original stays in history"
                            >⤴ Ver</button>
                          )}
                          {onUpdate && (
                            <button
                              className="btn btn-ghost"
                              style={{ fontSize: 10, padding: '4px 9px' }}
                              onClick={() => { setEditingId(shown.id); setDraftText(shown.text); setDraftTitle(shown.title ?? ''); }}
                              title="Edit this prompt's text or title"
                            >✎ Edit</button>
                          )}
                          <button
                            className="btn btn-ghost"
                            style={{ fontSize: 10, padding: '4px 10px', color: '#ef4444' }}
                            onClick={() => { onDelete(shown.id); setSelVerId(null); if (fam.rows.length <= 1) setExpanded(null); }}
                            title="Delete this saved prompt"
                          >🗑 Delete</button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
