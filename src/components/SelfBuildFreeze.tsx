/* ── SelfBuildFreeze (v6.6.6.9 reissue H3) — one explicit, owner-driven action ─
   Freezes the agreed outcome into BUILD_CONTRACT_*.md + *.manifest.json in this
   surface's files (then stage into Hub / Test Bench). Nothing runs. */
import { useState } from 'react';
import { freezeSelfBuildContract, type SelfBuildFreezeInput } from '../utils/selfBuildFreeze';
import { sha256Hex } from '../utils/sourceCapture';
import { APP_VERSION } from '../types';

export function SelfBuildFreeze({ origin, sourceRefs, relatedTicketIds = [], attachments = [], onFrozen }: {
  origin: SelfBuildFreezeInput['origin']; sourceRefs: SelfBuildFreezeInput['sourceRefs']; relatedTicketIds?: string[]; attachments?: string[];
  onFrozen: (files: Array<{ name: string; text: string }>) => void;
}) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: '', version: APP_VERSION, outcome: '', decisions: '', checks: '', unresolved: '' });
  const lines = (s: string) => s.split('\n').map(x => x.trim()).filter(Boolean);
  if (!open) return <button type="button" className="btn btn-ghost btn-sm" data-selfbuild-freeze-open onClick={() => setOpen(true)} title="Freeze this agreed outcome as a Self-Build contract (Markdown + structured manifest). Nothing runs.">Freeze as Self-Build contract</button>;
  return (
    <div className="selfbuild-freeze" data-selfbuild-freeze>
      <label className="hub-field"><span>Title</span><input value={f.title} onChange={e => { const v = e.target.value; setF(prev => ({ ...prev, title: v })); }} /></label>
      <label className="hub-field"><span>Target version</span><input value={f.version} onChange={e => { const v = e.target.value; setF(prev => ({ ...prev, version: v })); }} /></label>
      <label className="hub-field"><span>Agreed outcome</span><textarea rows={3} value={f.outcome} onChange={e => { const v = e.target.value; setF(prev => ({ ...prev, outcome: v })); }} /></label>
      <label className="hub-field"><span>Accepted decisions (one per line)</span><textarea rows={3} value={f.decisions} onChange={e => { const v = e.target.value; setF(prev => ({ ...prev, decisions: v })); }} /></label>
      <label className="hub-field"><span>Required checks (one per line)</span><textarea rows={2} value={f.checks} onChange={e => { const v = e.target.value; setF(prev => ({ ...prev, checks: v })); }} /></label>
      <label className="hub-field"><span>Unresolved questions (one per line)</span><textarea rows={2} value={f.unresolved} onChange={e => { const v = e.target.value; setF(prev => ({ ...prev, unresolved: v })); }} /></label>
      <div className="hub-fine">{sourceRefs.length ? `${sourceRefs.length} source ref(s) from the latest answers are included.` : 'No LocAI source refs yet.'}</div>
      <div className="wq-actions">
        <button type="button" className="btn btn-primary btn-sm" data-selfbuild-freeze disabled={!f.title.trim() || !f.outcome.trim()} onClick={async () => {
          const out = await freezeSelfBuildContract({ title: f.title.trim(), targetVersion: f.version.trim(), outcome: f.outcome, decisions: lines(f.decisions), requiredChecks: lines(f.checks), unresolvedQuestions: lines(f.unresolved), relatedTicketIds, attachments, sourceRefs, origin }, sha256Hex);
          onFrozen([{ name: out.contractName, text: out.markdown }, { name: out.manifestName, text: JSON.stringify(out.companion, null, 2) }]);
          setOpen(false);
        }}>Freeze contract</button>
        <button type="button" className="hub-linkbtn" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </div>
  );
}
