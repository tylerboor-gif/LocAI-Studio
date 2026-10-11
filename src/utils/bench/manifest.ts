import type { QualificationManifest } from './types';

export function validateQualificationManifest(m: QualificationManifest): string[] {
  const errors: string[] = [];
  if (!m.version || !m.candidate) errors.push('missing version/package identity');
  if (m.claims.some(c => c.verdict === 'CONTRADICTED')) errors.push('CONTRADICTED required claim');
  if (m.productionBuild === 'blocked') errors.push('BLOCKED production build');
  if (m.typecheck && m.typecheck !== 'pass') {
    errors.push(`typecheck ${m.typecheck} fails the qualification gate`);
  }
  if ((m.typecheck === 'blocked' || m.typecheck === 'fail') && m.package === 'current') {
    errors.push('typecheck fail/blocked cannot coexist with package: current');
  }
  if (m.productionBuild === 'blocked' && m.package === 'current') {
    errors.push('blocked production build cannot coexist with package: current');
  }
  return errors;
}

/* v6.6.6.1 §22 — `qualificationCounts` was a fourth counter and is retired.
   `qualificationSummaryFrom` in report.ts is the one authority. */
