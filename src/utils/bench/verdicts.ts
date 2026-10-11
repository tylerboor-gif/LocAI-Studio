export const BENCH_VERDICTS = [
  'PROVEN', 'SUPPORTED', 'CONTRADICTED', 'UNPROVEN', 'OWNER_SMOKE', 'LIVE_CANARY', 'BLOCKED',
] as const;
export type BenchVerdict = typeof BENCH_VERDICTS[number];
