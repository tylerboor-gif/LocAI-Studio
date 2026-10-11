import { useState } from 'react';
import type { ProviderKey } from '../types';
import {
  type SchemaDraft, type SchemaField, type FieldType,
  SCHEMA_TEMPLATES, STRUCTURED_SUPPORT, emptyDraft, checkDraft,
  schemaPreview, promptFor, safeKey,
} from '../utils/structuredOutput';

// ── Schema builder (v4.5) ────────────────────────────────────────────────────
// Ty's brief: the tutorial lives in Tips, but the OPTIONS live in the siderail
// as selectable parameters that send their result to the composer.
//
// So this is a picker, not an editor. You never type JSON. Every control here
// maps to a rule that would otherwise be a 400 from the server, and the
// generator in utils/structuredOutput.ts cannot emit an invalid schema no
// matter what is selected — see that file's header for the full rule list.

const TYPE_LABELS: Array<{ id: FieldType; label: string; hint: string }> = [
  { id: 'string',   label: 'Text',    hint: 'Any words' },
  { id: 'number',   label: 'Number',  hint: 'Decimals allowed' },
  { id: 'integer',  label: 'Whole',   hint: 'No decimals' },
  { id: 'boolean',  label: 'Yes/no',  hint: 'True or false' },
  { id: 'enum',     label: 'Choice',  hint: 'One from a list you set' },
  { id: 'string[]', label: 'List',    hint: 'Several short answers' },
];

export function SchemaBuilder({ provider, onSend }: {
  provider: ProviderKey;
  /** Sends the composed instruction to the composer. */
  onSend: (text: string) => void;
}) {
  const [draft, setDraft] = useState<SchemaDraft>(emptyDraft());
  const [showJson, setShowJson] = useState(false);
  const enforced = STRUCTURED_SUPPORT[provider];
  const problems = checkDraft(draft);
  const errors = problems.filter(p => p.level === 'error');

  const patch = (i: number, p: Partial<SchemaField>) =>
    setDraft(d => ({ ...d, fields: d.fields.map((f, j) => j === i ? { ...f, ...p } : f) }));
  const addField = () =>
    setDraft(d => ({ ...d, fields: [...d.fields, { name: '', type: 'string', required: true, description: '' }] }));
  const removeField = (i: number) =>
    setDraft(d => ({ ...d, fields: d.fields.filter((_, j) => j !== i) }));

  return (
    <div style={{ marginBottom: 14 }}>
      <div className="field-label" style={{ marginBottom: 6 }}>Answer shape</div>
      <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', lineHeight: 1.5, marginBottom: 9 }}>
        Ask for a filled-in form instead of a paragraph. Useful when you want to compare
        answers, or feed them into something else.
      </div>

      {/* Honesty about what the word "guaranteed" means per provider. */}
      <div style={{
        fontSize: 10.5, lineHeight: 1.5, marginBottom: 10,
        padding: '7px 9px', borderRadius: 'var(--radius)',
        background: enforced ? 'var(--accent-bg)' : 'color-mix(in srgb, #d97706 12%, transparent)',
        color: enforced ? 'var(--accent-text)' : 'var(--text-dim)',
        border: `1px solid ${enforced ? 'transparent' : 'color-mix(in srgb, #d97706 30%, transparent)'}`,
      }}>
        {enforced
          ? 'This provider enforces the shape — the reply is guaranteed to match.'
          : 'This provider cannot enforce a shape. The instruction still asks for it and usually works, but it is a request, not a guarantee.'}
      </div>

      {/* Templates — starting from something that works beats starting blank. */}
      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 11 }}>
        {SCHEMA_TEMPLATES.map(t => (
          <button
            key={t.id}
            title={t.hint}
            onClick={() => setDraft(JSON.parse(JSON.stringify(t.draft)))}
            style={{
              fontSize: 10.5, padding: '4px 9px', borderRadius: 999, cursor: 'pointer',
              background: 'var(--bg3)', border: '1px solid var(--border)', color: 'var(--text-dim)',
            }}
          >{t.label}</button>
        ))}
      </div>

      {draft.fields.map((f, i) => (
        <div key={i} style={{
          padding: '9px 10px', borderRadius: 'var(--radius)', marginBottom: 6,
          background: 'var(--bg3)', border: '1px solid var(--border)',
        }}>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 6 }}>
            <input
              value={f.name}
              onChange={e => patch(i, { name: e.target.value })}
              placeholder="field name"
              aria-label={`Field ${i + 1} name`}
              style={{
                flex: 1, minWidth: 0, fontSize: 11.5, padding: '4px 7px',
                borderRadius: 6, border: '1px solid var(--border)',
                background: 'var(--bg)', color: 'var(--text)', fontFamily: 'var(--font-mono)',
              }}
            />
            <button
              onClick={() => removeField(i)}
              aria-label={`Remove field ${i + 1}`}
              disabled={draft.fields.length === 1}
              style={{
                fontSize: 12, padding: '2px 6px', borderRadius: 5, border: 'none',
                background: 'none', color: 'var(--text-dimmer)',
                cursor: draft.fields.length === 1 ? 'not-allowed' : 'pointer',
              }}
            >×</button>
          </div>

          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 6 }}>
            {TYPE_LABELS.map(t => (
              <button
                key={t.id}
                title={t.hint}
                onClick={() => patch(i, { type: t.id })}
                style={{
                  fontSize: 10, padding: '3px 7px', borderRadius: 5, cursor: 'pointer',
                  border: `1px solid ${f.type === t.id ? 'var(--accent)' : 'var(--border)'}`,
                  background: f.type === t.id ? 'var(--accent-bg)' : 'var(--bg)',
                  color: f.type === t.id ? 'var(--accent-text)' : 'var(--text-dim)',
                }}
              >{t.label}</button>
            ))}
          </div>

          {f.type === 'enum' && (
            <input
              value={(f.options ?? []).join(', ')}
              onChange={e => patch(i, { options: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })}
              placeholder="options, comma separated"
              aria-label={`Choices for field ${i + 1}`}
              style={{
                width: '100%', fontSize: 11, padding: '4px 7px', marginBottom: 6,
                borderRadius: 6, border: '1px solid var(--border)',
                background: 'var(--bg)', color: 'var(--text)',
              }}
            />
          )}

          <input
            value={f.description ?? ''}
            onChange={e => patch(i, { description: e.target.value })}
            placeholder="what goes in here (the model reads this)"
            aria-label={`Description for field ${i + 1}`}
            style={{
              width: '100%', fontSize: 11, padding: '4px 7px', marginBottom: 6,
              borderRadius: 6, border: '1px solid var(--border)',
              background: 'var(--bg)', color: 'var(--text)',
            }}
          />

          <div style={{ display: 'flex', gap: 10, fontSize: 10.5, color: 'var(--text-dim)' }}>
            <label style={{ display: 'flex', gap: 4, alignItems: 'center', cursor: 'pointer' }}>
              <input type="checkbox" checked={f.required} onChange={e => patch(i, { required: e.target.checked })} />
              Always present
            </label>
            <label style={{ display: 'flex', gap: 4, alignItems: 'center', cursor: 'pointer' }}
              title="Lets the model answer null when there genuinely is no value, instead of inventing one.">
              <input type="checkbox" checked={!!f.nullable} onChange={e => patch(i, { nullable: e.target.checked })} />
              Can be empty
            </label>
          </div>
        </div>
      ))}

      <button
        onClick={addField}
        style={{
          fontSize: 11, padding: '5px 10px', borderRadius: 6, cursor: 'pointer',
          background: 'var(--bg3)', border: '1px dashed var(--border)', color: 'var(--text-dim)',
          width: '100%', marginBottom: 9,
        }}
      >+ Add a field</button>

      {problems.length > 0 && (
        <div style={{ marginBottom: 9 }}>
          {problems.map((p, i) => (
            <div key={i} style={{
              fontSize: 10.5, lineHeight: 1.5, marginBottom: 4,
              padding: '5px 8px', borderRadius: 6,
              background: p.level === 'error'
                ? 'color-mix(in srgb, #c0392b 12%, transparent)'
                : 'color-mix(in srgb, #d97706 10%, transparent)',
              color: 'var(--text-dim)',
            }}>
              {p.level === 'error' ? '✕ ' : '! '}{p.text}
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', gap: 6 }}>
        <button
          disabled={errors.length > 0}
          onClick={() => onSend(promptFor(draft))}
          style={{
            flex: 1, fontSize: 11.5, padding: '7px 10px', borderRadius: 7, border: 'none',
            background: errors.length ? 'var(--bg3)' : 'var(--accent)',
            color: errors.length ? 'var(--text-dimmer)' : 'var(--accent-contrast)',
            cursor: errors.length ? 'not-allowed' : 'pointer', fontWeight: 600,
          }}
        >Add to prompt</button>
        <button
          onClick={() => setShowJson(v => !v)}
          title="The exact schema this sends. You never need to read it — it is here so you can check."
          style={{
            fontSize: 11, padding: '7px 10px', borderRadius: 7, cursor: 'pointer',
            background: 'var(--bg3)', border: '1px solid var(--border)', color: 'var(--text-dim)',
          }}
        >{showJson ? 'Hide' : 'JSON'}</button>
      </div>

      {showJson && (
        <pre style={{
          marginTop: 8, padding: '8px 10px', borderRadius: 7, maxHeight: 220, overflow: 'auto',
          background: 'var(--bg)', border: '1px solid var(--border)',
          fontSize: 10, lineHeight: 1.45, fontFamily: 'var(--font-mono)',
          color: 'var(--text-dim)', whiteSpace: 'pre-wrap', wordBreak: 'break-word',
        }}>{schemaPreview(draft)}</pre>
      )}

      <div style={{ fontSize: 10, color: 'var(--text-dimmer)', marginTop: 7, lineHeight: 1.5 }}>
        Keys are tidied automatically — {draft.fields[0] ? `"${draft.fields[0].name || 'field'}" becomes "${safeKey(draft.fields[0].name || 'field')}"` : 'spaces become underscores'}.
        Full walkthrough in Tips.
      </div>
    </div>
  );
}
