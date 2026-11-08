// ── Memory manager (v5.2.4.1) ────────────────────────────────────────────────
//
// Ty asked for this in the Account tabs, as a widget, and he was right: memory
// is administration, not configuration. The rail is where you see whether it is
// ON while you work; this is where you read what it knows, correct it, and
// throw it away. It is about to matter more, not less — the moment sub-agents
// share a store, "what does it believe about me" becomes a question you need a
// real answer to rather than a two-line indicator.
//
// Edit is allowed. The risk of a text file you can see and change is far lower
// than the risk of five models accumulating claims you cannot correct.

import { useCallback, useEffect, useState } from 'react';
import {
  listMemory, readMemoryWithProvenance, clearMemory, clearMemoryFile, writeMemoryManually, deleteMemoryFile, promoteEntryManually,
  planReconcile, applyReconcile, isArchived, type ReconcilePlan,
  renameMemoryFile,
  MEMORY_ROOT, MAX_FILE_CHARS, type MemoryProvenance,
} from '../utils/memoryTool';
import { subscribeWorkLog } from '../utils/workLog';
import { ensureProjectsLoaded, getProjects } from '../utils/projectStore';
import { requestHubJob } from '../utils/hubSeed';

/** v5.2.8 — split what the viewer shows into the generated header and the
 *  document. See the note at the editor for why they must not be one field. */
const HEADER_END = '-->';
function headerOf(text: string): string {
  if (!text.startsWith('<!-- locai:provenance')) return '';
  const end = text.indexOf(HEADER_END);
  return end < 0 ? '' : text.slice(0, end + HEADER_END.length) + '\n\n';
}
function documentOf(text: string): string {
  const h = headerOf(text);
  return h ? text.slice(h.length) : text;
}

function when(at: number): string {
  const mins = Math.round((Date.now() - at) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

function Prov({ p }: { p?: MemoryProvenance }) {
  if (!p) return <span className="mem-prov">no record of who wrote this — predates v5.2.4.1</span>;
  return (
    <span className="mem-prov">
      last by <b>{p.by}</b> {when(p.at)} · started by {p.createdBy} · {p.writes} write{p.writes === 1 ? '' : 's'}
    </span>
  );
}

export function MemoryManager() {
  const [files, setFiles] = useState<Array<{ path: string; chars: number; prov?: MemoryProvenance }>>([]);
  const [open, setOpen] = useState<string | null>(null);
  /* v6.1 — Reconcile. The v6.0 project merge left memory tiers under project
     ids that no longer exist (the surviving project recorded them in
     mergedFrom), and testing left the same digest under three ids. The plan
     is shown first; applying re-homes orphans and ARCHIVES duplicates and
     strays (never deletes). Archived entries stay in this pane, greyed, and
     cost nothing on any turn. */
  const [plan, setPlan] = useState<ReconcilePlan | null>(null);
  const [planning, setPlanning] = useState(false);
  const [applied, setApplied] = useState<string[] | null>(null);
  const [staleTicked, setStaleTicked] = useState<string[]>([]);
  const buildPlan = async () => {
    setPlanning(true); setApplied(null);
    try {
      await ensureProjectsLoaded();
      const homes: Record<string, string> = {};
      for (const pr of getProjects()) for (const m of pr.mergedFrom ?? []) { const old = m.split(':').slice(1).join(':'); if (old) homes[old] = pr.id; }
      setStaleTicked([]);
      setPlan(await planReconcile(homes));
    } finally { setPlanning(false); }
  };
  const [body, setBody] = useState('');
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  /* v5.2.7 — renaming from the UI. The tool has always had the command; what it
     did not have was a caller, and it did not carry the file's history across —
     fixed in memoryTool before this control was offered, because a rename that
     silently orphans provenance is worse than no rename at all. */
  const [renaming, setRenaming] = useState<string | null>(null);
  /** v5.4.0 — confirm-once for Clear entries; it is destructive and easy to hit. */
  const [clearing, setClearing] = useState<string | null>(null);
  const [newName, setNewName] = useState('');

  /* v5.3.2.2 — back to a plain read. The v5.3.2.1 "fall back to the file's own
     header" reconciliation could never have worked: `forStorage` STRIPS the
     header before storing and it is regenerated on read from the same record it
     was supposed to cross-check, so the fallback read the thing it was checking
     and always found nothing. The record itself is correct now — see the note on
     per-file provenance in memoryTool.ts. */
  const refresh = useCallback(() => {
    void listMemory(true).then(list => {
      /* v5.4.0 — Core first, then scopes, then run scratch. The path carries the
         tier, so this needs no extra lookup. */
      const rank = (p: string) => (p.startsWith('/memories/run/') ? 2 : p.startsWith('/memories/scope/') ? 1 : 0);
      setFiles([...list].sort((a, b) => rank(a.path) - rank(b.path) || a.path.localeCompare(b.path)));
    });
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  // Same bus the rail uses: a model writing while this is open updates it.
  useEffect(() => subscribeWorkLog(refresh), [refresh]);

  const total = files.reduce((n, f) => n + f.chars, 0);

  async function openFile(path: string) {
    if (open === path) { setOpen(null); setEditing(false); return; }
    setOpen(path);
    setEditing(false);
    setError('');
    setBody(await readMemoryWithProvenance(path));
  }

  async function save() {
    if (!open) return;
    const problem = await writeMemoryManually(open, body, 'You');
    if (problem) { setError(problem); return; }
    setEditing(false);
    setError('');
    refresh();
  }

  return (
    <div className="card" style={{ marginTop: 14 }}>
      <div className="card-title">Memory</div>
      <div className="card-subtitle">
        What the models have written down about you and your work, shared across every space.
        Stored in this browser only. Reading it costs tokens on the turns that open it —
        roughly <b>{Math.round(total / 4).toLocaleString()} tokens</b> for the whole store.
      </div>

      {!files.length && (
        <p style={{ fontSize: 12, color: 'var(--text-dimmer)', fontStyle: 'italic', margin: '10px 0 0' }}>
          Nothing stored yet. Switch Memory on in any space&rsquo;s settings rail and it fills as you work.
        </p>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10 }}>
        {/* ⚠️ v5.4.0 — GROUPED BY TIER, because they are not the same kind of
            thing. Core is what is true everywhere; a scope belongs to one
            project or table and is where the day-to-day work is recorded; run
            entries are scratch. Showing them in one flat list made a project's
            working notes look like permanent facts about you. */}
        {files.map(f => (
          <div key={f.path} className={`mem-row${isArchived(f.path) ? " mem-row--archived" : ""}`} title={isArchived(f.path) ? "Archived: kept with its history, read by no model." : undefined}>
            <button type="button" className="mem-head" onClick={() => void openFile(f.path)}>
              <span className="mem-name">{f.path.replace(`${MEMORY_ROOT}/`, '')}</span>
              <Prov p={f.prov} />
              <span className="mem-size">{f.chars.toLocaleString()} ch</span>
            </button>

            {open === f.path && (
              <div className="mem-body">
                {editing ? (
                  <>
                    {/* ⚠️ v5.2.8 — THE HEADER IS GENERATED, SO IT IS NOT IN THE
                        EDITOR ANY MORE.
                        Ty kept editing the provenance block to add a time
                        requirement and kept finding his edits gone. They were:
                        the header is rebuilt from the sidecar on every read and
                        stripped on every write, so anything typed INTO it is
                        discarded by design — while looking, in a textarea, exactly
                        as editable as the rest.
                        The document is what you edit; the header is shown above
                        it, read-only, labelled as generated. Nothing silently
                        vanishes now, and the instruction line he was trying to
                        change is a real setting below. */}
                    <div className="mem-genhead">
                      <span>Generated — this block is rebuilt from the file's history and cannot be edited here.</span>
                      <pre className="mem-pre"><code>{headerOf(body)}</code></pre>
                    </div>
                    <textarea
                      value={documentOf(body)}
                      onChange={e => setBody(headerOf(body) + e.target.value)}
                      spellCheck={false}
                      className="mem-edit"
                    />
                    <div className="mem-actions">
                      <span className="mem-prov">
                        {body.length.toLocaleString()} / {MAX_FILE_CHARS.toLocaleString()} characters
                      </span>
                      <button className="btn btn-ghost" onClick={() => void save()}>Save</button>
                      <button className="btn btn-ghost" onClick={() => { setEditing(false); void openFile(f.path).then(() => setOpen(f.path)); }}>
                        Cancel
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <pre className="mem-pre"><code>{body}</code></pre>
                    <div className="mem-actions">
                      <button className="btn btn-ghost" onClick={() => setEditing(true)}>Edit</button>
                      <button
                        className="btn btn-ghost"
                        onClick={() => {
                          setRenaming(f.path);
                          setNewName(f.path.replace(`${MEMORY_ROOT}/`, ''));
                        }}
                      >Rename</button>
                      {/* ⚠️ v5.4.0 — CLEAR IS NOT DELETE, AND BOTH ARE STAMPED.
                          Clear empties the entries and keeps the file and its
                          history; Delete removes both. Clearing goes through the
                          normal write path so the provenance records who emptied
                          it and when — a memory that can be blanked without a
                          trace is worse than one that cannot be blanked. */}
                      {/* ⚠️ v5.5.0.2 — SAVE AND LOAD ONE MEMORY FILE.
                          Ty asked for this in v5.5.0.1 and I moved it to a later
                          build without saying so. A scope digest costs real money
                          to regenerate and the only way to keep one was a full
                          archive export, which is the wrong granularity for a
                          single file you want to carry between browsers. */}
                      <button
                        className="btn btn-ghost"
                        onClick={() => {
                          const blob = new Blob([body], { type: 'text/markdown' });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = f.path.split('/').pop() || 'memory.md';
                          a.click();
                          URL.revokeObjectURL(url);
                        }}
                      >Save file</button>
                      <button
                        className="btn btn-ghost"
                        onClick={() => {
                          const input = document.createElement('input');
                          input.type = 'file';
                          input.accept = '.md,.txt';
                          input.onchange = () => {
                            const file = input.files?.[0];
                            if (!file) return;
                            const r = new FileReader();
                            r.onload = () => {
                              // Written through the normal path, so the load is
                              // stamped like any other write and the history says
                              // you did it.
                              void writeMemoryManually(f.path, String(r.result), 'You')
                                .then(() => { setOpen(null); refresh(); });
                            };
                            r.readAsText(file);
                          };
                          input.click();
                        }}
                      >Load file</button>
                      <button
                        className="btn btn-ghost"
                        onClick={() => {
                          if (clearing !== f.path) { setClearing(f.path); return; }
                          void clearMemoryFile(f.path, 'You')
                            .then(() => { setClearing(null); setOpen(null); setBody(''); refresh(); });
                        }}
                      >{clearing === f.path ? 'Clear — are you sure?' : 'Clear entries'}</button>
                      {f.path.includes('/scope/') && (
                        /* v6.0 — promote by hand (Ty, feedback 5). Appends to the
                           writer's core file, VERIFIES the text landed by reading
                           it back, then removes the original. */
                        <button
                          className="btn btn-ghost"
                          title="Append this entry to its writer's core file, verify it landed, then remove it from this scope."
                          onClick={() => {
                            void promoteEntryManually(f.path).then(r => {
                              window.alert(r.text);
                              if (r.ok) { setOpen(null); setBody(''); }
                              refresh();
                            });
                          }}
                        >Promote to core</button>
                      )}
                      <button
                        className="btn btn-ghost mem-danger"
                        onClick={() => { void deleteMemoryFile(f.path).then(() => { setOpen(null); refresh(); }); }}
                      >Delete this file</button>
                    </div>
                  </>
                )}
                {renaming === f.path && (
                  <div className="mem-actions" style={{ marginTop: 8 }}>
                    <input
                      value={newName}
                      onChange={e => setNewName(e.target.value)}
                      style={{ flex: 1, fontSize: 11.5, padding: '4px 7px' }}
                      placeholder="Core_Memories.md"
                    />
                    <button
                      className="btn btn-ghost"
                      onClick={() => {
                        const target = `${MEMORY_ROOT}/${newName.trim().replace(/^\/+/, '')}`;
                        void renameMemoryFile(f.path, target).then(problem => {
                          if (problem) { setError(problem); return; }
                          setError(''); setRenaming(null); setOpen(null); refresh();
                        });
                      }}
                    >Save name</button>
                    <button className="btn btn-ghost" onClick={() => setRenaming(null)}>Cancel</button>
                  </div>
                )}
                {error && <div className="mem-error">{error}</div>}
              </div>
            )}
          </div>
        ))}
      </div>

      {plan && (
          <div className="card" style={{ marginBottom: 10, fontSize: 12 }}>
            <div className="card-title">Reconcile plan</div>
            <div className="card-subtitle">Re-home {plan.rehome.length} orphaned · archive {plan.dedupe.length} duplicate{plan.dedupe.length === 1 ? '' : 's'} · archive {plan.strays.length} stray root file{plan.strays.length === 1 ? '' : 's'}. Nothing is deleted; archived entries are kept below and read by no model.</div>
            {plan.staleDigests.length > 0 && (
              <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--border)' }}>
                <div style={{ fontWeight: 600 }}>
                  {plan.staleDigests.length} digest{plan.staleDigests.length === 1 ? '' : 's'} written before whole-file reads worked
                </div>
                <div className="card-subtitle">
                  Until v6.1.1 the file tool returned only the first 40,000 characters, so these
                  summarise part of their source and are read on later turns instead of it. Tick any
                  you want archived — they stay in this pane, greyed, and cost nothing. Untouched by default.
                </div>
                {/* v6.1.2 — Ty: "I wanted valid portions of those findings to be
                    coalesced into the new project memory file." Archiving is the
                    blunt option and it was the only one; this hands the ticked
                    files to a cheap crew that re-reads the SOURCE (now that it
                    can read all of it) and writes one merged digest, keeping
                    what still holds and marking what it could not verify. The
                    originals are untouched either way. */}
                {plan.staleDigests.map(d => (
                  <label key={d.path} style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 11 }}>
                    <input type="checkbox" checked={staleTicked.includes(d.path)}
                      onChange={e => setStaleTicked(prev => e.target.checked ? [...prev, d.path] : prev.filter(x => x !== d.path))} />
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5 }}>
                      {d.path.split('/').pop()} · {d.by} · {new Date(d.at).toLocaleDateString()} · {d.chars.toLocaleString()} ch
                    </span>
                  </label>
                ))}
              </div>
            )}
            {plan.rehome.map(r => <div key={r.from} style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5 }}>↪ {r.from} → {r.to}</div>)}
            {plan.dedupe.map(d => <div key={d.archive} style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5 }}>≡ {d.archive} duplicates {d.keep} ({d.chars.toLocaleString()} ch)</div>)}
            {plan.strays.map(st => <div key={st.path} style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5 }}>▫ {st.path} → {st.suggest}</div>)}
            {!plan.rehome.length && !plan.dedupe.length && !plan.strays.length && !plan.staleDigests.length && <div style={{ color: 'var(--text-dimmer)' }}>Nothing to reconcile.</div>}
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <button className="btn btn-ghost" onClick={() => setPlan(null)}>Close</button>
              {staleTicked.length > 0 && (
                <button className="btn btn-ghost" title="Open the Hub with a Consolidate-memory job filled in for the ticked files. Nothing is created or charged until you press Create there."
                  onClick={() => {
                    // The project tier a digest lives in decides where the merge
                    // lands; a Core-tier file falls back to the first project.
                    const proj = staleTicked
                      .map(x => x.match(/^\/memories\/scope\/proj:([^/]+)\//)?.[1])
                      .find(Boolean) ?? getProjects()[0]?.id;
                    if (!proj) { window.alert('Create a project first — a merged digest needs somewhere to live.'); return; }
                    requestHubJob({
                      name: 'Consolidate memory',
                      projectId: proj,
                      presetId: 'memory-merge',
                      goal: 'These digests were written before the file tool could read a whole file, so parts of them summarise partial reads:\n'
                        + staleTicked.map(x => `- ${x}`).join('\n')
                        + '\n\nRead each source file in full with read_file (page through it with `from`), read those digests with the memory tool, '
                        + 'and write ONE merged digest per source into this project\'s memory. Keep every claim the source still supports, correct the ones drawn '
                        + 'from a partial read, and mark anything you cannot verify as unverified rather than dropping it silently. Say which lines you read and which digests you merged. '
                        + 'Do not delete anything — the originals stay where they are.',
                    });
                  }}>
                  ⬢ Hand {staleTicked.length} to a crew
                </button>
              )}
              {(plan.rehome.length + plan.dedupe.length + plan.strays.length + staleTicked.length) > 0 && (
                <button className="btn btn-primary" onClick={() => { void applyReconcile(plan, staleTicked).then(lines => { setApplied(lines); setPlan(null); refresh(); }, (e: unknown) => { setApplied([`Not applied: ${e instanceof Error ? e.message : String(e)}`]); refresh(); }); }}>Apply</button>
              )}
            </div>
          </div>
        )}
        {applied && (
          <div className="card" style={{ marginBottom: 10, fontSize: 11 }}>
            <div className="card-title">Reconciled</div>
            {applied.map((l, i) => <div key={i} style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5 }}>{l}</div>)}
            <button className="btn btn-ghost" style={{ marginTop: 6 }} onClick={() => setApplied(null)}>Close</button>
          </div>
        )}
      {!!files.length && (
        <div className="mem-foot">
          <span className="mem-prov">{files.length} file{files.length === 1 ? '' : 's'} · {total.toLocaleString()} characters</span>
          {confirming ? (
            <span style={{ display: 'flex', gap: 6 }}>
              <button className="btn btn-ghost mem-danger" onClick={() => { void clearMemory().then(() => { setConfirming(false); setOpen(null); refresh(); }); }}>
                Erase everything
              </button>
              <button className="btn btn-ghost" onClick={() => setConfirming(false)}>Keep</button>
            </span>
          ) : (
            <span style={{ display: 'flex', gap: 6 }}>
              <button className="btn btn-ghost" disabled={planning} onClick={() => void buildPlan()}
                title="Find memory tiers orphaned by the project merge, duplicate bodies, and stray root files. Shows the plan first; nothing moves until you apply.">
                {planning ? 'Checking…' : 'Reconcile…'}
              </button>
              <button className="btn btn-ghost" onClick={() => setConfirming(true)}>Clear all memory</button>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
