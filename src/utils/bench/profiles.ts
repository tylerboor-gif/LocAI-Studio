import type { BenchProfile } from './types';
export const BENCH_PROFILES: BenchProfile[] = [
  { id: 'full-release', label: 'Full Release (current release manifest)', lanes: ['core', 'hub', 'interact', 'wire', 'plan', 'ui', 'artifact'], cases: [] },
  { id: 'core-qualification', label: 'Core Qualification', lanes: ['core'], cases: [] },
  { id: 'hub-factory', label: 'Hub Factory', lanes: ['hub'], cases: [] },
  { id: 'interact-durability', label: 'Interact Durability', lanes: ['interact'], cases: [] },
  { id: 'provider-wire', label: 'Provider Wire', lanes: ['wire'], cases: [] },
  { id: 'button-honesty', label: 'Button Honesty', lanes: ['ui'], cases: [] },
  { id: 'provider-parity', label: 'Provider Parity Audit', lanes: ['interact', 'wire'], cases: [] },
  { id: 'ui-contract', label: 'UI Contract', lanes: ['ui'], cases: [] },
  { id: 'artifact', label: 'Artifact', lanes: ['artifact'], cases: [] },
  { id: 'storage-integrity', label: 'Path Check (storage integrity)', lanes: ['core'], cases: [] },
];
export function benchProfile(id: string): BenchProfile | undefined {
  return BENCH_PROFILES.find(p => p.id === id);
}
