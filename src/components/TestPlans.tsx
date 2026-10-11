import { useEffect, useRef, useState } from 'react';
import { EXPERIMENTS, loadTestPlans, saveTestPlan, type TestPlan } from '../utils/testLab/experiments';

/* ── v6.8.2 Lane F §9.3–9.5 — TEST PLANS AS A BOUNDED SHEET ───────────────────
   v6.8.1 rendered Test Plans as a <details> block at the top of every experiment,
   so the owner workflow was hidden behind a caret. Now the visible lifecycle action
   "Bundle experiments" opens this sheet. Bundling groups experiments into a LOCAL
   owner-evaluation plan; it never promotes or installs anything (Promote is the
   separate per-experiment "create a production proposal" action). */
const STATUS_LABEL: Record<TestPlan['status'], string> = { draft: 'Draft', testing: 'Testing', complete: 'Complete', archived: 'Archived' };

export function TestPlans({ open, onClose, currentExperimentId, onCount }: { open: boolean; onClose: () => void; currentExperimentId?: string; onCount?: (n: number) => void }) {
  const [plans, setPlans] = useState<TestPlan[]>([]), [draft, setDraft] = useState<TestPlan | null>(null), [error, setError] = useState(''), [ready, setReady] = useState(false), [busy, setBusy] = useState(false);
  const sheet = useRef<HTMLElement>(null);
  useEffect(() => { let cancelled = false; void loadTestPlans().then(p => { if (!cancelled) { setPlans(p); setReady(true); onCount?.(p.length); } }).catch(e => { if (!cancelled) setError(String(e)); }); return () => { cancelled = true; }; // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (!open) return; sheet.current?.focus?.(); const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey); }, [open, onClose]);
  const save = async () => { if (!draft) return; setBusy(true); setError(''); try { const next = await saveTestPlan(draft); const all = await loadTestPlans(); setPlans(all); onCount?.(all.length); setDraft(next); } catch (e) { setError(String(e)); } finally { setBusy(false); } };
  const fresh = (): TestPlan => ({ id: crypto.randomUUID(), title: '', purpose: '', experimentIds: [currentExperimentId && EXPERIMENTS.some(e => e.id === currentExperimentId) ? currentExperimentId as TestPlan['experimentIds'][number] : EXPERIMENTS[0].id], notes: '', status: 'draft', createdAt: Date.now(), updatedAt: Date.now() });
  if (!open) return null;
  return (
    <section ref={sheet} tabIndex={-1} className="pane-glass tl-plan-sheet" role="dialog" aria-modal="false" aria-label="Bundle experiments into a Test Plan" data-test-plan-sheet>
      <header className="tl-plan-sheet-head">
        <div><h3>Test Plans</h3><p>Group experiments for one owner evaluation. Bundling never promotes or installs anything.</p></div>
        <button type="button" className="locai-pill" onClick={onClose}>Close</button>
      </header>
      {error && <p role="alert">{error}</p>}
      <div className="tl-plan-list" aria-label="Saved Test Plans">
        {plans.map(p => <button type="button" className={`locai-pill${draft?.id === p.id ? ' on' : ''}`} key={p.id} onClick={() => setDraft(structuredClone(p))}>{p.title || 'Untitled plan'} · {p.status} · {p.experimentIds.length} experiment{p.experimentIds.length === 1 ? '' : 's'}</button>)}
        <button type="button" className="locai-pill" disabled={!ready || busy} onClick={() => setDraft(fresh())}>New Test Plan</button>
      </div>
      {draft && (
        <fieldset disabled={busy} className="tl-plan-form">
          <label>Title<input aria-label="Test Plan title" value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })} placeholder="e.g. Image flow evaluation" /></label>
          <label>Purpose<input aria-label="Test Plan purpose" value={draft.purpose} onChange={e => setDraft({ ...draft, purpose: e.target.value })} placeholder="What should this evaluation answer?" /></label>
          <div className="tl-plan-experiments" role="group" aria-label="Experiments in this plan">
            {EXPERIMENTS.map(e => { const on = draft.experimentIds.includes(e.id); return (
              <label key={e.id} className={`locai-pill${on ? ' on' : ''}`}><input aria-label={`Include ${e.name}`} type="checkbox" checked={on} onChange={ev => setDraft({ ...draft, experimentIds: ev.target.checked ? [...draft.experimentIds, e.id] : draft.experimentIds.filter(id => id !== e.id) })} />{e.name}</label>
            ); })}
          </div>
          <label>Status<select aria-label="Test Plan status" value={draft.status} onChange={e => setDraft({ ...draft, status: e.target.value as TestPlan['status'] })}>{(['draft', 'testing', 'complete', 'archived'] as const).map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select></label>
          <label>Evaluation notes<textarea aria-label="Test Plan notes" value={draft.notes} onChange={e => setDraft({ ...draft, notes: e.target.value })} /></label>
          <div className="tl-actions"><button type="button" className="btn btn-primary" onClick={() => void save()}>Save Test Plan</button>
            {draft.updatedAt > 0 && <span className="hub-fine">Created {new Date(draft.createdAt).toLocaleString()} · last saved {new Date(draft.updatedAt).toLocaleString()}</span>}</div>
        </fieldset>
      )}
    </section>
  );
}
