import React from 'react';

/** The one-line preamble every rail that feeds a composer readout should carry. */
export function RailIntro({ children }: { children?: React.ReactNode }) {
  return (
    <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', lineHeight: 1.45 }}>
      {children ?? 'Changes here show as chips on the composer.'}
    </div>
  );
}
