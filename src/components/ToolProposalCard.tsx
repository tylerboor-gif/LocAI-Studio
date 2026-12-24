import { useState } from 'react';
import { appTool, isHitlComputer, type ToolProposal } from '../utils/appTools';

interface Props {
  proposal: ToolProposal;
  /** Provider label shown on the card, so it is never ambiguous who is billed. */
  providerLabel: string;
  /** Pre-flight estimate, or null when the action costs nothing. */
  costHint?: string | null;
  onRun: (args: Record<string, unknown>) => void;
  onCancel: () => void;
}

/** The actions a model asked for on a screen, in order, in words: "left click · x 412, y 96". */
export function askedOnScreen(args: Record<string, unknown>): string[] {
  const { screenshot: _picture, warnings: _warnings, actions, ...one } = args;
  const list = (Array.isArray(actions) ? actions : [one]) as Array<Record<string, unknown>>;
  return list.map(({ action, type, ...rest }) => {
    const facts = Object.entries(rest).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${k.replace(/_/g, ' ')} ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`);
    return [String(action ?? type ?? 'screenshot').replace(/_/g, ' '), facts.join(', ')].filter(Boolean).join(' · ');
  });
}

export function ToolProposalCard({ proposal, providerLabel, costHint, onRun, onCancel }: Props) {
  const tool = appTool(proposal.name);
  const [args, setArgs] = useState<Record<string, unknown>>(proposal.args);
  const [editing, setEditing] = useState(false);
  const hitl = isHitlComputer(proposal.name);

  // A call for a tool this build does not know about must not be silently
  // dropped — that would look like the model being ignored. Say so instead.
  if (!tool) {
    return (
      <div className="toolcard toolcard-unknown">
        <div className="toolcard-head">
          <span className="toolcard-icon">?</span>
          <b>Unknown action: {proposal.name}</b>
        </div>
        <p className="toolcard-note">
          This model asked for something this version of Studio cannot do. Nothing has run.
        </p>
        <div className="toolcard-actions">
          <button className="toolcard-btn" onClick={onCancel}>Dismiss</button>
        </div>
      </div>
    );
  }

  const running = proposal.status === 'running';
  const done = proposal.status === 'done';
  const failed = proposal.status === 'failed';
  const settled = done || failed || proposal.status === 'cancelled';
  const shot = typeof args.screenshot === 'string' ? args.screenshot : '';

  return (
    <div className={`toolcard ${proposal.status}`}>
      <div className="toolcard-head">
        <span className="toolcard-icon">{tool.icon}</span>
        <b>{tool.title}</b>
        <span className="toolcard-provider">{providerLabel}</span>
        {costHint && !settled && <span className="toolcard-cost">{costHint}</span>}
      </div>

      {hitl && (
        <>
          <p className="toolcard-note">
            LocAI does not take over your desktop. Do the action yourself if you want,
            then attach a screenshot of the current screen — or skip and the model continues without one.
          </p>
          {/* v6.8.8.13 s2: what it asked for. The card named only the tool, so there was nothing to do or to refuse. */}
          <ol className="toolcard-note" data-hitl-asks>{askedOnScreen(args).map((line, i) => <li key={i}>{line}</li>)}</ol>
          {Array.isArray(args.warnings) && args.warnings.map((w, i) => <p key={i} className="toolcard-note" role="alert" data-hitl-warning><b>Check this first:</b> {String(w)}</p>)}
        </>
      )}

      <div className="toolcard-args">
        {Object.entries(tool.args).filter(([key]) => !(hitl && key === 'screenshot')).map(([key, spec]) => {
          const val = args[key];
          const required = tool.required.includes(key);
          return (
            <div className="toolcard-arg" key={key}>
              <label htmlFor={`tc-${proposal.callId}-${key}`}>{key}</label>
              {editing && !settled ? (
                spec.enum ? (
                  <select
                    id={`tc-${proposal.callId}-${key}`}
                    value={String(val ?? spec.enum[0])}
                    onChange={e => setArgs(a => ({ ...a, [key]: e.target.value }))}
                  >
                    {spec.enum.map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                ) : (
                  <input
                    id={`tc-${proposal.callId}-${key}`}
                    type={spec.type === 'string' ? 'text' : 'number'}
                    value={String(val ?? '')}
                    min={spec.minimum}
                    max={spec.maximum}
                    onChange={e => setArgs(a => ({
                      ...a,
                      [key]: spec.type === 'string' ? e.target.value : Number(e.target.value),
                    }))}
                  />
                )
              ) : (key === 'diff' || key === 'content') && typeof val === 'string' && val ? (
                /* v5.5.1 — a patch or a whole file is the thing being approved;
                   it renders as lines, with +/- tinted, not as one wrapped string. */
                <pre className="preview-code" style={{ maxHeight: 260, overflow: 'auto', margin: 0, fontSize: 11 }}>
                  {val.split('\n').map((l, i) => (
                    <span key={i} className={key === 'diff'
                      ? (l.startsWith('+') ? 'ln add' : l.startsWith('-') ? 'ln del' : l.startsWith('@@') ? 'ln hunk' : 'ln')
                      : 'ln'}>{l === '' ? ' ' : l}</span>
                  ))}
                </pre>
              ) : (
                <span className={`toolcard-val ${val === undefined && required ? 'missing' : ''}`}>
                  {val === undefined || val === '' ? (required ? 'not set' : '—') : String(val)}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {hitl && !settled && (
        <div className="toolcard-arg" style={{ marginTop: 8 }}>
          <label htmlFor={`tc-${proposal.callId}-shot`}>Screenshot</label>
          <input
            id={`tc-${proposal.callId}-shot`}
            type="file"
            accept="image/*"
            disabled={running}
            onChange={e => {
              const f = e.target.files?.[0];
              if (!f) return;
              const reader = new FileReader();
              reader.onload = () => setArgs(a => ({ ...a, screenshot: String(reader.result) }));
              reader.readAsDataURL(f);
            }}
          />
          {shot.startsWith('data:image') && (
            <img src={shot} alt="attached screen" style={{ maxWidth: 220, marginTop: 6, borderRadius: 6 }} />
          )}
        </div>
      )}

      {failed && proposal.error && <p className="toolcard-error">{proposal.error}</p>}
      {done && <p className="toolcard-note">Done{proposal.result && !String(proposal.result).startsWith('data:') ? ` — ${proposal.result}` : ''}.</p>}

      {!settled && (
        <div className="toolcard-actions">
          {!hitl && (
            <button
              className="toolcard-btn"
              onClick={() => setEditing(e => !e)}
              disabled={running}
            >{editing ? 'Done editing' : 'Edit'}</button>
          )}
          <span className="toolcard-spacer" />
          <button className="toolcard-btn" onClick={onCancel} disabled={running}>{hitl ? 'Skip' : 'Cancel'}</button>
          <button
            className="toolcard-btn primary"
            onClick={() => onRun(args)}
            disabled={running || (!hitl && tool.required.some(k => args[k] === undefined || args[k] === ''))}
          >{running ? 'Running…' : hitl ? (shot ? 'Send screenshot' : 'Continue without') : 'Run'}</button>
        </div>
      )}
    </div>
  );
}