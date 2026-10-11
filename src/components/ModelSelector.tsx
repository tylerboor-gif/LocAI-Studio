import type { ModelInfo } from '../types';

interface ModelSelectorProps {
  models: ModelInfo[];
  selected: string;
  onChange: (id: string) => void;
}

export function ModelSelector({ models, selected, onChange }: ModelSelectorProps) {
  return (
    <div className="field">
      <div className="field-label">Model</div>
      <div style={{ display: 'flex', gap: 8 }}>
        {models.map(m => {
          const isSelected = selected === m.id;
          return (
            <button
              key={m.id}
              onClick={() => onChange(m.id)}
              className={`btn ${isSelected ? 'btn-primary' : 'btn-ghost'}`}
              style={{ flex: 1, flexDirection: 'column', padding: '10px 12px', height: 'auto', gap: 3 }}
              title={m.description}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: isSelected ? 'var(--accent-contrast)' : 'var(--text)',
                }}>
                  {m.label}
                </span>
                {m.badge && (
                  <span style={{
                    fontSize: 9,
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                    padding: '2px 6px',
                    borderRadius: 3,
                    background: isSelected
                      ? 'var(--accent-contrast)'
                      : 'var(--accent-bg)',
                    color: isSelected
                      ? 'var(--accent)'
                      : 'var(--accent-text)',
                  }}>
                    {m.badge}
                  </span>
                )}
              </div>
              <span style={{
                fontSize: 10.5,
                fontWeight: 400,
                color: isSelected
                  ? 'var(--accent-contrast)'
                  : 'var(--text-dim)',
                opacity: isSelected ? 0.85 : 1,
              }}>
                {m.description}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

