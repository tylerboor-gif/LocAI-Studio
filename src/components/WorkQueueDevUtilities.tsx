/* ── WorkQueueDevUtilities (v6.6.6.6 Gate K4) — DEVELOPER FIXTURES, OFF THE QUEUE ─
   The disposable sample-todo seeding, the offline self-heal demo and the
   health-finding promoter used to sit at the bottom of the production Work
   Queue. They are developer utilities, so they live on the Test Bench now. */
import { useState } from 'react';
import { upsertTicket } from '../utils/tickets';
import { usePresets, setJobs } from '../utils/hub';
import { buildWorkplanFromTickets } from '../utils/workplan';
import { sampleRepoTickets } from '../utils/sampleRepo';
import { runSampleSelfHeal } from '../utils/selfHealLoop';
import { promoteFinding, recordDiagnostic } from '../utils/diagnostics';

export function WorkQueueDevUtilities({ catalogs = {} }: { catalogs?: Record<string, Array<{ id: string }>> }) {
  const presets = usePresets();
  const [notice, setNotice] = useState('');
  return (
    <details className="bench-dev-utils" data-dev-utilities>
      <summary>Developer utilities · Work Queue fixtures (disposable — never used for real tickets)</summary>
      <div className="wq-actions">
        <button className="btn btn-ghost btn-sm" data-dev-seed onClick={() => { const seeded = sampleRepoTickets(); for (const t of seeded) upsertTicket(t); setNotice('Seeded the disposable sample-todo tickets.'); }}>Seed sample-todo tickets</button>
        <button className="btn btn-ghost btn-sm" data-dev-demo onClick={() => {
          const seeded = sampleRepoTickets(); for (const t of seeded) upsertTicket(t);
          const plan = buildWorkplanFromTickets(seeded, { catalogs, roles: presets.roles });
          setJobs(prev => [...prev, plan.job]);
          const result = runSampleSelfHeal(plan.job.id, seeded);
          setNotice(`Demo fixture (canned patch, text checks): first pass failed ${result.firstPass.failed}, second pass failed ${result.secondPass.failed}, candidate ${result.artifact.state}. Tickets move to review only.`);
        }}>Run offline demo fixture</button>
        <button className="btn btn-ghost btn-sm" data-dev-promote onClick={() => {
          const event = recordDiagnostic({ severity: 'warning', category: 'lifecycle', authority: 'model-lifecycle', surface: 'hub', evidence: [{ kind: 'parity', detail: 'retired model still offered for new selection', at: Date.now() }], confidence: 'high', source: 'health', message: 'Lifecycle parity: a retired model is still newly selectable' });
          const ticket = promoteFinding(event);
          setNotice(`Maintenance ticket ${ticket.id} ${event.ticketId === ticket.id ? 'created' : 'updated'} (deduped by fingerprint).`);
        }}>Promote a health finding</button>
      </div>
      {notice && <div className="hub-fine" role="status">{notice}</div>}
    </details>
  );
}
