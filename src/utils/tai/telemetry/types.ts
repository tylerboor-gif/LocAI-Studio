// ── telemetry/types.ts (v6.8.5 M4) — one measured record per TAI turn, every mode ──
import type { TaiSessionMode, TaiTurnRoute } from '../sessionProtocol';

export interface EnvironmentFingerprint {
  schema: 'locai-env-fingerprint/1';
  macOS: { version: string; build: string };
  appleIntelligence: { state: string; modelReadiness: string };
  hardware: { model: string; memoryBytes: number | null };
  locai: { version: string; commit: string };
  broker: { voiceBuild: string; sensesBuild: string; swift: string; sdk: string };
  qwen: { modelId: string; quantization: string };
  runtime: { thermalState: string; lowPowerMode: boolean | null };
}

export interface TaiTurnRecord {
  schema: 'locai-tai-turn/1';
  turnId: string;            // the assistant response id
  sessionId: string;
  mode: TaiSessionMode;
  at: number;
  fingerprintId: string | null;
  /** Epoch-ms stage timestamps; any missing stage is absent (never filled in). */
  stages: { speechEnd?: number; transcriptFinal?: number; routeStart?: number; routeEnd?: number; brainFirstToken?: number; firstAudioOut?: number; turnEnd?: number; turnStart?: number };
  route: (Omit<TaiTurnRoute, 'apple' | 'answeredBy'>) | null;
  answeredBy: TaiTurnRoute['answeredBy'];
  assists: Array<{ kind: 'compaction' | 'entities' | 'recall'; ms: number; charsSaved: number; estQwenTokensSaved: number; estimate: true }>;
  apple: (NonNullable<TaiTurnRoute['apple']> & { estimateBasis: string }) | null;
  qwen: { ttftMs: number | null; tokensPerSecond: number | null; promptTokens: number | null; outputTokens: number | null; contextTokens: number | null } | null;
  outcome: { reaskedWithin30s: boolean; ownerCorrection: boolean; ownerCorrectionBasis?: 'phrase-heuristic'; ownerRating: number | null; cancelledByBargeIn: boolean; delivery: string; endedBy: string | null };
  resources: { app: 'voice' | 'senses'; residentBytes: number; memoryPressure: string; thermalState: string } | null;
  /** Full prompt and response text, kept locally only (owner decision D22). */
  text: { prompt: string; response: string };
}
