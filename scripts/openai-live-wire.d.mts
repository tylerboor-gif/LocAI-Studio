import type { RealtimeToolDeclaration } from './tai-native/realtime-tools.d.mts';
export const OPENAI_LIVE_MODEL: 'gpt-live-1.2';
export const OPENAI_LIVE_HELPER_MODEL: 'gpt-6-luna';
export const OPENAI_LIVE_URL: 'https://api.openai.com/v1/live/sessions';
export const OPENAI_LIVE_CHANNEL: 'oai-events';
export type OpenaiLiveEagerness = 'low' | 'medium' | 'high';
export const OPENAI_LIVE_EAGERNESS: readonly OpenaiLiveEagerness[];
export const OPENAI_LIVE_VOICE_DEFAULT: 'marin';
export const OPENAI_LIVE_VOICES: ReadonlyArray<{ readonly id: string; readonly label: string }>;
export const OPENAI_LIVE_APPEND_BYTES: number;
export function openaiLivePieces(text: string): string[];
export const OPENAI_LIVE_PERSONA_MAX: number;
export const OPENAI_LIVE_FIRST_SECONDS: number;
export const OPENAI_LIVE_HELPER_LINES: string;
export function openaiLiveActionLine(tools: boolean): string;
export function openaiLiveSession(o: { persona: string; voice?: string; eagerness?: string; tools?: ReadonlyArray<RealtimeToolDeclaration> }): Record<string, unknown>;
export interface OpenaiLiveUsage { seconds?: number; active_seconds?: number; paused_seconds?: number }
export function openaiLiveSeconds(o: { elapsedMs?: number; pausedMs?: number; reported?: OpenaiLiveUsage | null }): { seconds: number; standby: number };
export function openaiLiveTimeUsd(o: { seconds: number; standby?: number; video?: number }, rates: { audio: number; video: number; standby: number }): number;
