import type {HTMLAttributes,ReactNode} from 'react';

/** Shared internal Account composition, based on the accepted provider panes.
 * WidgetBoard owns placement; these slots own heading/content/metadata order. */
export function AccountSection({title,summary,actions,footer,children,className='',...props}:Omit<HTMLAttributes<HTMLElement>,'title'>&{title:ReactNode;summary?:ReactNode;actions?:ReactNode;footer?:ReactNode;children?:ReactNode}) {
 return <section {...props} className={`ph-card account-section ${className}`} data-account-section>
  <header className="account-section-header"><h3>{title}</h3>{actions&&<div className="account-section-actions">{actions}</div>}</header>
  {summary&&<p className="account-section-summary">{summary}</p>}
  <div className="account-section-body">{children}</div>
  {footer&&<footer className="account-section-footer">{footer}</footer>}
 </section>;
}
export function AccountModelRow({name,detail,metadata}:{name:ReactNode;detail:ReactNode;metadata:ReactNode}) {
 return <div className="ph-row ph-static account-model-row"><span className="ph-row-main"><strong>{name}</strong><small>{detail}</small></span><span className="ph-row-meta">{metadata}</span></div>;
}
export function AccountDiagnostics({summary,children}:{summary:ReactNode;children:ReactNode}) {
 return <details className="account-diagnostics"><summary>{summary}</summary><div>{children}</div></details>;
}
