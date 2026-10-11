import type { ButtonHTMLAttributes } from 'react';
/** Shared contextual glass action; does not own routing or provider semantics. */
export function ResultAction({ style, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...props} className={`pane-glass result-action ${props.className ?? ''}`} style={{ border: '1px solid var(--border)', borderRadius: 999, padding: '7px 13px', color: 'var(--text)', cursor: props.disabled ? 'not-allowed' : 'pointer', font: 'inherit', fontSize: 12, ...style }} />;
}
