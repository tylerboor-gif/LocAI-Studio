import type { ComponentProps } from 'react';
/** The same studio row owns parent, route and conversation geometry. */
export function NavRow({ className = '', ...props }: ComponentProps<'button'>) {
  return <button type="button" {...props} className={`nav-item nav-row ${className}`} />;
}
