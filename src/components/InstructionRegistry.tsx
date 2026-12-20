// ── components/InstructionRegistry.tsx (v6.8.5 M2) — every model-facing instruction, in the Core System Prompts card ──
// Editable entries can be changed and reset here; locked ones say why they are locked. Nothing here sends anything.
import { useEffect, useState } from 'react';
import { instructionEntries, personaPreviews, resetInstruction, setInstruction, type InstructionArea, type InstructionEntry } from '../utils/instructions/registry';
import { subscribeInstructionOverrides } from '../utils/instructions/store';
import { subscribeLab } from '../utils/governor/store';

const AREAS: Array<{ area: InstructionArea; title: string; note: string }> = [
  { area: 'tai', title: 'TIA — one persona for every brain', note: 'The models on this Mac, Apple Intelligence, Grok and Gemini all receive this same persona, rendered full, compact or for realtime voice: a fixed layer (identity, rules, what LocAI can do, boundaries), then a slow layer (your preferences). Per-turn text (time, readiness, memories, senses) is added with each turn.' },
  { area: 'governor', title: 'Governor', note: 'Instructions every Governor candidate receives in Decision Lab. Editing a question starts a new question revision.' },
  { area: 'router', title: 'Router', note: 'How TIA decides who answers a turn.' },
  { area: 'inventory', title: 'Every other place that sends instructions (read-only)', note: 'Listed so nothing reaches a model without being visible here.' },
];

export function InstructionRegistry() {
  const [, bump] = useState(0);
  useEffect(() => { const a = subscribeInstructionOverrides(() => bump(n => n + 1)); const b = subscribeLab(() => bump(n => n + 1)); return () => { a(); b(); }; }, []);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [message, setMessage] = useState('');
  const entries = instructionEntries();
  const save = async (e: InstructionEntry, reset = false) => {
    const r = reset ? await resetInstruction(e.id) : await setInstruction(e.id, draft);
    if (r.ok) { setEditing(null); setMessage(''); bump(n => n + 1); } else setMessage(r.reason);
  };
  return (
    <div className="instr-registry" data-instruction-registry>
      <div className="card-title" style={{ marginTop: 18 }}>Model instructions</div>
      <div className="card-subtitle">Every instruction LocAI gives a model. Locked ones are load-bearing and say why. Changes apply from the next session or audition.</div>
      {AREAS.map(({ area, title, note }) => {
        const list = entries.filter(e => e.area === area);
        if (!list.length) return null;
        return (
          <details key={area} open={area !== 'inventory'} data-instruction-area={area}>
            <summary>{title} · {list.length}</summary>
            <p className="wlog-note">{note}</p>
            {area === 'tai' && <details data-persona-previews><summary>Preview what each brain receives</summary>{personaPreviews().map(p => <div key={p.brain}><strong>{p.brain}</strong> <span className="mem-prov">{p.rendering} · {p.chars} characters · {p.hash}</span><pre className="mem-pre"><code>{p.text}</code></pre></div>)}</details>}
            {list.map(e => (
              <div key={e.id} className="instr-row" data-instruction-id={e.id}>
                <div className="instr-head">
                  <span className="instr-name">{e.title}</span>
                  <span className="mem-prov">{e.consumers} · {e.source}{e.layer ? ` · ${e.layer} layer` : ''}</span>
                  {e.editable ? (e.effective !== e.template && <span className="wlog-count">edited</span>) : <span className="wlog-count" title={e.lockedReason}>locked</span>}
                </div>
                <div className="mem-body">
                  {editing === e.id ? (
                    <>
                      <textarea className="mem-edit" aria-label={`Edit ${e.title}`} value={draft} onChange={ev => setDraft(ev.target.value)} spellCheck={false} />
                      <div className="mem-actions">
                        <span className="mem-prov">{draft.length.toLocaleString()}{e.maxChars ? ` of ${e.maxChars.toLocaleString()}` : ''} characters</span>
                        <button className="btn btn-ghost" onClick={() => void save(e)}>Save</button>
                        <button className="btn btn-ghost" onClick={() => { setEditing(null); setMessage(''); }}>Cancel</button>
                      </div>
                      {message && <p role="alert" className="wlog-note">{message}</p>}
                    </>
                  ) : (
                    <>
                      <pre className="mem-pre"><code>{e.effective}</code></pre>
                      <div className="mem-actions">
                        {e.editable ? <>
                          <button className="btn btn-ghost" onClick={() => { setEditing(e.id); setDraft(e.effective); setMessage(''); }}>Edit</button>
                          {e.effective !== e.template && <button className="btn btn-ghost" onClick={() => void save(e, true)}>Reset to default</button>}
                        </> : <span className="mem-prov">Locked: {e.lockedReason}</span>}
                      </div>
                    </>
                  )}
                </div>
              </div>
            ))}
          </details>
        );
      })}
    </div>
  );
}
