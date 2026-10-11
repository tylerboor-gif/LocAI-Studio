import type {CSSProperties, HTMLAttributes, ReactNode} from 'react';

/** One Account pane chassis; content and WidgetBoard arrangement stay local. */
export function AccountSurface({as:Tag='section',className='',children,...props}:HTMLAttributes<HTMLElement>&{as?:'section'|'article'|'div';children:ReactNode;style?:CSSProperties}) {
  return <Tag {...props} className={`pane-glass account-pane account-surface ${className}`} data-account-surface>{children}</Tag>;
}
