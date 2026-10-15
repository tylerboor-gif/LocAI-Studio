export const GEMINI_LIVE_MODEL: 'gemini-3.8-live';
export const GEMINI_LIVE_VOICES: readonly {id:string;label:string}[];
export function geminiLiveSetup(opts?: { behavior?: string; resumeHandle?: string; voiceName?:string }): Record<string, unknown>;
