export const GEMINI_LIVE_MODEL: 'gemini-3.8-live';
export const GEMINI_LIVE_VOICES: readonly {id:string;label:string}[];
export function geminiLiveSetup(opts?: { persona?: string; resumeHandle?: string; voiceName?:string; activity?: Record<string, string | number> }): Record<string, unknown>;
export function geminiActivityProblem(activity: unknown): string | null;
