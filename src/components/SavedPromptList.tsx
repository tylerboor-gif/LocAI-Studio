import type { SavedSystemPrompt } from '../types';
export function SavedPromptList({ prompts, onLoad, onDelete }: { prompts: SavedSystemPrompt[]; onLoad: (content: string) => void; onDelete?: (id: string) => void }) {
  if (!prompts.length) return null;
  return <details className="saved-prompt-list"><summary>Saved prompts ({prompts.length})</summary>{prompts.map(p => <div key={p.id} className="saved-prompt-row"><div><strong title={p.name}>{p.name}</strong><small>{p.content.slice(0, 60)}{p.content.length > 60 ? '…' : ''}</small></div><button type="button" className="btn btn-ghost btn-sm" aria-label={`Load ${p.name}`} onClick={() => onLoad(p.content)}>↺</button>{onDelete && <button type="button" className="btn btn-ghost btn-sm" aria-label={`Delete ${p.name}`} onClick={() => onDelete(p.id)}>×</button>}</div>)}</details>;
}
