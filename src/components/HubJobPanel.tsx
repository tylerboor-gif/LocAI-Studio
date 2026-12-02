// ── HubJobPanel.tsx (v6.8.7.5 Gate 3b) — THE RIGHT RAIL'S JOB PANEL ─────────
//
// When a job is selected in Mission Control the right rail shows this panel: plain rows, each a clear button, in a fixed
// order — Next step · Crew · Checks · Money · How it runs / Spending / Crew and recovery · Files. It decides nothing:
// the rows come from hubNextStep.jobPanel, the Next step button is the header's own primary action (it calls
// hubCommands), and every other row only opens a sheet or a view through its callback.

import type { ReactNode } from 'react';
import type { JobPanelRows } from '../utils/hubNextStep';

export type SettingsSection = 'runs' | 'spending' | 'limits' | 'crew';

export function HubJobPanel({ rows, sentence, primary, blockers, money, onMember, memberTitle, onChecks, onMoney, onSettings, onApprovedSetup, fileControl }: {
  rows: JobPanelRows;
  sentence: string;
  /** The header's primary action, rendered again here (same command, same availability). */
  primary: ReactNode;
  /** Approval blockers with their resolvers, when Go is blocked. */
  blockers?: ReactNode;
  /** The job's spend status (settled against its limit), as the old readiness row showed it. */
  money?: ReactNode;
  onMember: (roleId: string) => void;
  /** What a crew row's tooltip says when it does not open the member's conversation. */
  memberTitle?: (name: string) => string;
  onChecks: () => void;
  onMoney: () => void;
  onSettings: (section: SettingsSection) => void;
  /** A job that has run: the read-only setup you approved (the stage strip's Draft step, which a small job does not show). */
  onApprovedSetup?: () => void;
  /** The Open artifact control for one output (knows whether its bytes can be shown). */
  fileControl: (artifactId: string) => ReactNode;
}) {
  return (
    <section className="hub-job-panel" aria-label="Job" data-hub-job-panel>
      <div className="hub-jp-group" data-jp="next">
        <div className="hub-jp-h">Next step</div>
        <p className="hub-jp-sentence">{sentence}</p>
        {primary && <div className="hub-jp-primary" data-jp-primary>{primary}</div>}
        {blockers}
      </div>

      <div className="hub-jp-group" data-jp="crew">
        <div className="hub-jp-h">Crew</div>
        {rows.crew.length > 0 && <p className="hub-fine" data-jp-crew-line>{rows.crewLine}</p>}
        {rows.crew.map(m => (
          <button key={m.roleId} type="button" className={`hub-jp-row${m.live ? ' is-live' : ''}${m.waiting ? ' is-waiting' : ''}`} data-jp-member={m.roleId}
            title={memberTitle ? memberTitle(m.name) : `Open ${m.name}’s conversation`} onClick={() => onMember(m.roleId)}>
            <span className="hub-jp-k">{m.icon ? `${m.icon} ` : ''}{m.name}</span><span className="hub-jp-v">{m.doing}</span>
          </button>
        ))}
        {!rows.crew.length && <p className="hub-fine">No crew yet.</p>}
      </div>

      <div className="hub-jp-group">
        <button type="button" className="hub-jp-row" data-jp-checks title="Open Verification" onClick={onChecks}>
          <span className="hub-jp-k">Checks</span><span className="hub-jp-v">{rows.checks.label}</span>
        </button>
        <button type="button" className="hub-jp-row" data-jp-money title="Open Spend details" onClick={onMoney}>
          <span className="hub-jp-k">Money</span><span className="hub-jp-v">{money ?? rows.money.label}</span>
        </button>
      </div>

      <div className="hub-jp-group" data-jp="settings">
        <div className="hub-jp-h">Settings</div>
        {([['runs', 'How it runs', rows.settings.runs], ['spending', 'Spending', rows.settings.spending], ['limits', 'Limits', rows.settings.limits], ['crew', 'Crew and recovery', rows.settings.crew]] as const).map(([id, label, value]) => (
          <button key={id} type="button" className="hub-jp-row" data-open-job-settings={id} title={`Job settings · ${label}. Opens a sheet.`} onClick={() => onSettings(id)}>
            <span className="hub-jp-k">{label}</span><span className="hub-jp-v">{value}</span>
          </button>
        ))}
        {onApprovedSetup && (
          <button type="button" className="hub-jp-row" data-open-retained-setup title="The setup and authority you approved. Read-only; run history and spend stay intact." onClick={onApprovedSetup}>
            <span className="hub-jp-k">Approved setup</span><span className="hub-jp-v">Read-only</span>
          </button>
        )}
      </div>

      <div className="hub-jp-group" data-jp="files">
        <div className="hub-jp-h">Files</div>
        {rows.files.map(f => (
          <div key={f.id} className="hub-jp-file" data-jp-file={f.id}>
            <span className="hub-jp-k">{f.title} · r{f.revision}</span>
            {fileControl(f.id)}
          </div>
        ))}
        {!rows.files.length && <p className="hub-fine">No outputs yet.</p>}
      </div>
    </section>
  );
}
