// ── ProjectPanels.tsx (v6.4) — Project Home, spend chip, context inspector ───
//
// The Project is the object; conversations are its children. Home sits ABOVE
// the chat workspace rather than replacing it, and reads the same durable state
// the rest of the surface writes: sources, knowledge, artifacts, runs, spend.

import { derivedUsd, DERIVED_TITLE } from '../utils/costBasis';
import { useEffect, useMemo, useState } from 'react';
import { loadProjects, type ChatProject } from '../utils/projectChat';
import {
  PROVIDER_LABEL, chatProviders, recentActivity, removeArtifactRef, sourceAccessOf, liveSourceHashes,
  type SpendBreakdown, type ContextPart,
} from '../utils/projectModel';
import {
  listProjectKnowledge, setMemoryAuthority, promoteEntryManually,
  type MemoryAuthority, type MemoryProvenance,
} from '../utils/memoryTool';
import { useJobs, ensureJobsLoaded } from '../utils/hub';
import { ProjectMinutesNote } from './ProjectMinutesNote';

const money = (n: number) => `$${(Number.isFinite(n) ? n : 0).toFixed(4)}`;
const when = (t: number) => {
  const d = Date.now() - t;
  if (d < 60_000) return 'just now';
  if (d < 3_600_000) return `${Math.round(d / 60_000)} min ago`;
  if (d < 86_400_000) return `${Math.round(d / 3_600_000)} h ago`;
  return new Date(t).toLocaleDateString();
};

// ── Spend chip ────────────────────────────────────────────────────────────────

export function ProjectSpendChip({ breakdown, open, onToggle, accentFor }: {
  breakdown: SpendBreakdown; open: boolean; onToggle: () => void; accentFor: (p?: string) => string;
}) {
  const bucketSum = breakdown.byProvider.reduce((n, b) => n + b.usd, 0);
  const reconciles = Math.abs(bucketSum - breakdown.total) < 1e-6;
  return (
    <span className="pw-spend">
      <button type="button" className="pw-spend-chip" aria-expanded={open} onClick={onToggle}
        title="Lifetime spend of this Project across every model. Changing who answers does not reset it.">
        Project <span title={DERIVED_TITLE}>{derivedUsd(money(breakdown.total))}</span>
      </button>
      {open && (
        <div className="pw-pop pw-spend-pop" role="dialog" aria-label="Project spend">
          <div className="pw-pop-title">Project spend</div>
          <div className="pw-spend-row pw-spend-total"><span>Total</span><strong>{money(breakdown.total)}</strong></div>
          <div className="pw-pop-sub">By provider</div>
          {breakdown.byProvider.length ? breakdown.byProvider.map(b => (
            <div key={b.provider} className="pw-spend-row">
              <span><i className="pw-dot" style={{ background: accentFor(b.provider) }} />{b.label}</span>
              <strong>{money(b.usd)}</strong>
            </div>
          )) : <div className="pw-pop-empty">Nothing spent in this Project yet.</div>}
          {breakdown.byModel.length > 0 && (
            <>
              <div className="pw-pop-sub">By model</div>
              {breakdown.byModel.map(m => (
                <div key={`${m.provider}:${m.model}`} className="pw-spend-row">
                  <span><i className="pw-dot" style={{ background: accentFor(m.provider) }} />{m.model}</span>
                  <strong>{money(m.usd)}</strong>
                </div>
              ))}
              {breakdown.unattributedModelUsd > 0 && (
                <div className="pw-spend-row pw-dim"><span>Before per-model tracking</span><strong>{money(breakdown.unattributedModelUsd)}</strong></div>
              )}
            </>
          )}
          <div className="pw-pop-note">
            {reconciles ? 'Provider totals add up to the Project total.' : 'Provider totals do not add up to the Project total — please report this.'}
            {' '}Per-turn receipts on messages total {money(breakdown.receiptsTotal)}; each is that turn's own record.
          </div>
        </div>
      )}
    </span>
  );
}

// ── Context inspector ─────────────────────────────────────────────────────────

const STATE_LABEL: Record<ContextPart['state'], string> = { sent: 'Sent', index: 'Index', tool: 'On demand', off: 'Not sent' };

export function ProjectContextInspector({ parts, onClose }: { parts: ContextPart[]; onClose: () => void }) {
  return (
    <div className="pw-pop pw-context-pop" role="dialog" aria-label="What the next responder receives">
      <div className="pw-pop-title">
        What the next responder receives
        <button type="button" className="pw-pop-close" onClick={onClose} aria-label="Close">✕</button>
      </div>
      {parts.map(p => (
        <div key={p.key} className={`pw-ctx-row pw-ctx-${p.state}`}>
          <span className="pw-ctx-state">{STATE_LABEL[p.state]}</span>
          <div>
            <div className="pw-ctx-label">{p.label}</div>
            <div className="pw-ctx-detail">{p.detail}</div>
          </div>
        </div>
      ))}
      <div className="pw-pop-note">This is the plan for the next turn. After it runs, Request Trace is the record of what was actually sent.</div>
    </div>
  );
}

// ── Project Home ──────────────────────────────────────────────────────────────

type Entry = { path: string; chars: number; prov?: MemoryProvenance };
const USER_TRUTH = new Set(['decision', 'accepted']);

export function ProjectHome({ project, accentFor, spend, canAddChat, onOpenChat, onNewChat, onPatch, onOpenSources }: {
  project: ChatProject;
  accentFor: (p?: string) => string;
  spend: SpendBreakdown;
  canAddChat: boolean;
  onOpenChat: (id: string) => void;
  onNewChat: () => void;
  onPatch: (patch: Partial<ChatProject>) => void;
  onOpenSources: () => void;
}) {
  const [knowledge, setKnowledge] = useState<Entry[]>([]);
  const [tick, setTick] = useState(0);
  const [note, setNote] = useState('');
  const [roundtables, setRoundtables] = useState<ChatProject[]>([]);
  const [jobs] = useJobs();

  useEffect(() => {
    let cancelled = false;
    void listProjectKnowledge(project.id).then(k => { if (!cancelled) setKnowledge(k); }).catch(() => { /* memory unavailable */ });
    return () => { cancelled = true; };
  }, [project.id, tick]);
  useEffect(() => {
    void ensureJobsLoaded();
    let cancelled = false;
    void loadProjects('compare').then(list => { if (!cancelled) setRoundtables(list.filter(r => r.sourceProjectId === project.id)); });
    return () => { cancelled = true; };
  }, [project.id]);

  const live = useMemo(() => liveSourceHashes(project), [project]);
  const access = useMemo(() => {
    const out = { pinned: 0, available: 0, excluded: 0 };
    for (const f of project.files) out[sourceAccessOf(project, f.id)] += 1;
    return out;
  }, [project]);
  const chats = useMemo(() => [...project.chats].sort((a, b) => b.updatedAt - a.updatedAt), [project.chats]);
  const myJobs = jobs.filter(j => j.projectId === project.id);
  const truths = knowledge.filter(k => USER_TRUTH.has(k.prov?.authority ?? ''));
  const activity = recentActivity(project, 8);

  const setAuthority = async (path: string, authority: MemoryAuthority) => {
    await setMemoryAuthority(path, authority);
    setNote(`${path.split('/').pop()} marked ${authority}.`);
    setTick(t => t + 1);
  };
  const promote = async (path: string) => {
    if (!window.confirm(`Promote ${path.split('/').pop()} to Core memory? Every model in every space will be able to read it.`)) return;
    const r = await promoteEntryManually(path);
    setNote(r.text);
    setTick(t => t + 1);
  };

  return (
    <div className="ph pane-glass">
      <section className="ph-brief">
        <div className="ph-brief-head">
          <h2>{project.name}</h2>
          <span>{project.chats.length} conversation{project.chats.length === 1 ? '' : 's'} · {project.files.length} source{project.files.length === 1 ? '' : 's'} · {money(spend.total)}</span>
        </div>
        <label className="ph-label" htmlFor={`ph-objective-${project.id}`}>Objective</label>
        <textarea id={`ph-objective-${project.id}`} className="ph-objective" value={project.objective ?? ''}
          onChange={e => onPatch({ objective: e.target.value })}
          placeholder="What is this Project for, and what does done look like? For you — not sent to models." />
      </section>

      <div className="ph-grid">
        <section className="ph-card">
          <header><h3>Conversations</h3>
            <button type="button" className="ph-link" disabled={!canAddChat} onClick={onNewChat}>＋ New</button></header>
          {/* v6.6.6 §22 — the same conversation grammar Interact uses:
              parent → current → +New Chat → others. Presentation only; the
              store, the fifty-chat ceiling and cross-chat awareness are
              unchanged. Project-specific context stays project-specific. */}
          {chats.filter(c => !c.archived).slice(0, 6).map(c => (
            <button key={c.id} type="button" className="ph-row" onClick={() => onOpenChat(c.id)} title={c.title}>
              <span className="ph-row-main">{c.title || 'Untitled chat'}</span>
              <span className="ph-row-meta">
                {chatProviders(c, project).map(p => <i key={p} className="pw-dot" style={{ background: accentFor(p) }} title={PROVIDER_LABEL[p] ?? p} />)}
                {c.messages.length} msg · {when(c.updatedAt)}
              </span>
            </button>
          ))}
          {!chats.filter(c => !c.archived).length && <p className="ph-empty">No conversations yet.</p>}
          {chats.some(c => c.archived) && (
            <p className="ph-empty">{chats.filter(c => c.archived).length} archived — kept, out of the way.</p>
          )}
        </section>

        <section className="ph-card">
          <header><h3>Sources</h3><button type="button" className="ph-link" onClick={onOpenSources}>Manage</button></header>
          <div className="ph-stats">
            <div><strong>{access.pinned}</strong><span>pinned</span></div>
            <div><strong>{access.available}</strong><span>on demand</span></div>
            <div><strong>{access.excluded}</strong><span>excluded</span></div>
          </div>
          <p className="ph-hint">Pinned bodies ride on every turn. On-demand sources are listed for the model and read with read_file. Excluded sources are invisible to it.</p>
          {/* v6.8.6.1 Gate B — read-only: a project holding TIA's minutes says how long their raw transcripts are kept (a TAI setting, not a project rule). */}
          <ProjectMinutesNote files={project.files} />
        </section>

        <section className="ph-card ph-wide">
          <header><h3>Project knowledge</h3><button type="button" className="ph-link" onClick={() => setTick(t => t + 1)}>Refresh</button></header>
          {note && <p className="ph-note">{note}</p>}
          {knowledge.length === 0 && <p className="ph-empty">Nothing written to this Project's memory yet.</p>}
          {knowledge.map(k => {
            const prov = k.prov;
            const leaf = k.path.split('/').pop() ?? k.path;
            const stale = !!(prov?.sourceHash && prov.sourceName && live[prov.sourceName] && live[prov.sourceName] !== prov.sourceHash);
            const auth = prov?.authority ?? 'observation';
            return (
              <div key={k.path} className="ph-know">
                <div className="ph-know-head">
                  <span className="ph-know-name" title={k.path}>{leaf}</span>
                  <span className={`ph-auth ph-auth-${auth}`}>{auth}{prov?.authorityBy === 'user' ? ' · you' : ''}</span>
                  {stale && <span className="ph-auth ph-auth-stale">stale — {prov?.sourceName} changed</span>}
                  {prov?.promotionRequested && <span className="ph-auth ph-auth-ask">Core promotion requested by {prov.promotionRequested.by}</span>}
                </div>
                <div className="ph-know-meta">{prov?.createdBy ?? 'unknown'}{prov?.by && prov.by !== prov.createdBy ? ` · last ${prov.by}` : ''}{prov?.at ? ` · ${when(prov.at)}` : ''} · {k.chars.toLocaleString()} chars{prov?.summary ? ` — ${prov.summary}` : ''}</div>
                <div className="ph-know-actions">
                  {auth !== 'accepted' && <button type="button" onClick={() => void setAuthority(k.path, 'accepted')}>Accept as fact</button>}
                  {auth !== 'decision' && <button type="button" onClick={() => void setAuthority(k.path, 'decision')}>Record decision</button>}
                  {auth !== 'contested' && <button type="button" onClick={() => void setAuthority(k.path, 'contested')}>Mark contested</button>}
                  {auth !== 'superseded' && <button type="button" onClick={() => void setAuthority(k.path, 'superseded')}>Superseded</button>}
                  <button type="button" onClick={() => void promote(k.path)}>Promote to Core…</button>
                </div>
              </div>
            );
          })}
        </section>

        <section className="ph-card">
          <header><h3>Decisions &amp; accepted facts</h3></header>
          {truths.length ? truths.map(t => (
            <div key={t.path} className="ph-row ph-static">
              <span className="ph-row-main">{t.path.split('/').pop()}</span>
              <span className="ph-row-meta">{t.prov?.authority}{t.prov?.authorityAt ? ` · ${when(t.prov.authorityAt)}` : ''}</span>
            </div>
          )) : <p className="ph-empty">Nothing approved yet. Models propose; you decide.</p>}
        </section>

        <section className="ph-card">
          <header><h3>Artifacts</h3></header>
          {(project.artifacts ?? []).length ? [...(project.artifacts ?? [])].sort((a, b) => b.createdAt - a.createdAt).map(a => (
            <div key={a.id} className="ph-row ph-static">
              <span className="ph-row-main" title={a.ref}>{a.title}</span>
              <span className="ph-row-meta">
                {a.kind}{a.provider ? ` · ${PROVIDER_LABEL[a.provider] ?? a.provider}` : ''}{a.model ? ` (${a.model})` : ''} · {when(a.createdAt)}
                <button type="button" className="ph-x" title="Remove this reference. The file or Gallery item itself is not deleted."
                  onClick={() => onPatch({ artifacts: removeArtifactRef(project, a.id) })}>✕</button>
              </span>
            </div>
          )) : <p className="ph-empty">Files models write and chats you save to the Gallery are listed here.</p>}
        </section>

        <section className="ph-card">
          <header><h3>Roundtable &amp; Hub runs</h3></header>
          {roundtables.map(r => (
            <div key={r.id} className="ph-row ph-static">
              <span className="ph-row-main">{r.name}</span>
              <span className="ph-row-meta">Roundtable · {r.chats.length} session{r.chats.length === 1 ? '' : 's'} · {when(r.updatedAt)}</span>
            </div>
          ))}
          {myJobs.map(j => (
            <div key={j.id} className="ph-row ph-static">
              <span className="ph-row-main">{j.name}</span>
              <span className="ph-row-meta">Hub · {j.status} · {when(j.updatedAt)}</span>
            </div>
          ))}
          {!roundtables.length && !myJobs.length && <p className="ph-empty">No Roundtable or Hub runs started from this Project.</p>}
        </section>

        <section className="ph-card">
          <header><h3>Spend</h3></header>
          <div className="ph-spend-total">{money(spend.total)}</div>
          {spend.byProvider.map(b => (
            <div key={b.provider} className="ph-bar">
              <span><i className="pw-dot" style={{ background: accentFor(b.provider) }} />{b.label}</span>
              <span className="ph-bar-track"><span style={{ width: `${spend.total ? (b.usd / spend.total) * 100 : 0}%`, background: accentFor(b.provider) }} /></span>
              <strong>{money(b.usd)}</strong>
            </div>
          ))}
          {!spend.byProvider.length && <p className="ph-empty">Nothing spent yet.</p>}
        </section>

        <section className="ph-card">
          <header><h3>Recent activity</h3></header>
          {activity.length ? activity.map((a, i) => (
            <button key={`${a.at}-${i}`} type="button" className="ph-row" disabled={!a.chatId} onClick={() => a.chatId && onOpenChat(a.chatId)}>
              <span className="ph-row-main">{a.provider && <i className="pw-dot" style={{ background: accentFor(a.provider) }} />}{a.title}</span>
              <span className="ph-row-meta">{when(a.at)}</span>
            </button>
          )) : <p className="ph-empty">No activity yet.</p>}
        </section>
      </div>
    </div>
  );
}
