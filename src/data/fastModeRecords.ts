// ── data/fastModeRecords.ts (v6.8.8.12 session 2A, Gate A2) — fast mode for models LocAI has no full record of ──
// A model with a record says it there (exactModelContracts.ts `pricing.fastMode`). Claude Opus 5 predates the records and
// Claude Mythos 5.2 has none; what Anthropic documents of their fast mode is here and nowhere else. Data only.
// Source, read 2026-12-23: https://platform.claude.com/docs/en/build-with-claude/fast-mode and .../about-claude/pricing.
import type { FastModeRequest } from './exactModelContracts';

export interface FastOnlyRecord { provider: 'anthropic'; model: string; /** per 1M tokens */ input: number; output: number; multiplier: number; access: 'general' | 'research-preview'; request: FastModeRequest; source: string; verifiedOn: string }
const SOURCE = 'https://platform.claude.com/docs/en/build-with-claude/fast-mode';
export const FAST_ONLY_RECORDS: readonly FastOnlyRecord[] = [
  /* The page asks for the beta header on Opus 5 only (its fast mode is still a research preview, through an account manager). */
  { provider: 'anthropic', model: 'claude-opus-5', input: 10, output: 50, multiplier: 2, access: 'research-preview', request: { body: { speed: 'fast' }, betaHeader: 'fast-mode-2026-02-01' }, source: SOURCE, verifiedOn: '2026-12-23' },
  { provider: 'anthropic', model: 'claude-mythos-5-2', input: 16, output: 80, multiplier: 2, access: 'general', request: { body: { speed: 'fast' } }, source: SOURCE, verifiedOn: '2026-12-23' },
];
export const fastOnlyRecordFor = (provider: string, model: string): FastOnlyRecord | undefined => FAST_ONLY_RECORDS.find(r => r.provider === provider && r.model === model);
