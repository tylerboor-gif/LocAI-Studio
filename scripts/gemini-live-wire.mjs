/** Shared safe setup builder. Raw Google Live / AuthToken contract reviewed 2026-10-14; gemini-live-1 2026-12-16. */
import { realtimeToolsProblem } from './tai-native/realtime-tools.mjs';
/** The default Live model (a session that names none). */
export const GEMINI_LIVE_MODEL = 'gemini-3.8-live';
/* v6.8.8.10 s3 (Gate A3): the Live models a session may name, in one place (the broker locks the setup into the single-use
   token; the page builds the same setup and checks the broker's copy). Any other id is refused. */
export const GEMINI_LIVE_MODELS = Object.freeze(['gemini-3.8-live', 'gemini-live-1']);
export const GEMINI_LIVE_LABELS = Object.freeze({ 'gemini-3.8-live': '3.8 Live', 'gemini-live-1': 'Live 1' });
/* The thinking levels each model takes (Google AI Studio, verified 2026-12-16: gemini-live-1 minimal (the default, omitted on
   the wire), low, medium, high; thinking_budget and xhigh are refused). 3.8 Live takes none. modelCapabilities.ts reads this. */
export const GEMINI_LIVE_THINKING = Object.freeze({ 'gemini-live-1': Object.freeze(['minimal', 'low', 'medium', 'high']) });
/* Gate B: the models that may be offered functions (Gate C's camera look rides on the same list). */
export const GEMINI_LIVE_TOOL_MODELS = Object.freeze(['gemini-live-1']);
/** Whether a thinking level makes Google refuse blocking tools (low, medium, high). Pure. */
export const geminiLiveDeepThinking = (level) => ['low', 'medium', 'high'].includes(level);
/** The line the launcher appends to the persona: tools stay off unless LocAI declared them for this session. */
export const geminiLiveActionLine = (tools) => (tools ? 'Use only the tools LocAI declared for this session; any other action stays disabled.' : 'Tools and unauthorized actions remain disabled.');
export const GEMINI_LIVE_VOICES = Object.freeze([
  {
    "id": "Zephyr",
    "label": "Zephyr \u00b7 Bright"
  },
  {
    "id": "Puck",
    "label": "Puck \u00b7 Upbeat"
  },
  {
    "id": "Charon",
    "label": "Charon \u00b7 Informative"
  },
  {
    "id": "Kore",
    "label": "Kore \u00b7 Firm"
  },
  {
    "id": "Fenrir",
    "label": "Fenrir \u00b7 Excitable"
  },
  {
    "id": "Leda",
    "label": "Leda \u00b7 Youthful"
  },
  {
    "id": "Orus",
    "label": "Orus \u00b7 Firm"
  },
  {
    "id": "Aoede",
    "label": "Aoede \u00b7 Breezy"
  },
  {
    "id": "Callirrhoe",
    "label": "Callirrhoe \u00b7 Easy-going"
  },
  {
    "id": "Autonoe",
    "label": "Autonoe \u00b7 Bright"
  },
  {
    "id": "Enceladus",
    "label": "Enceladus \u00b7 Breathy"
  },
  {
    "id": "Iapetus",
    "label": "Iapetus \u00b7 Clear"
  },
  {
    "id": "Umbriel",
    "label": "Umbriel \u00b7 Easy-going"
  },
  {
    "id": "Algieba",
    "label": "Algieba \u00b7 Smooth"
  },
  {
    "id": "Despina",
    "label": "Despina \u00b7 Smooth"
  },
  {
    "id": "Erinome",
    "label": "Erinome \u00b7 Clear"
  },
  {
    "id": "Algenib",
    "label": "Algenib \u00b7 Gravelly"
  },
  {
    "id": "Rasalgethi",
    "label": "Rasalgethi \u00b7 Informative"
  },
  {
    "id": "Laomedeia",
    "label": "Laomedeia \u00b7 Upbeat"
  },
  {
    "id": "Achernar",
    "label": "Achernar \u00b7 Soft"
  },
  {
    "id": "Alnilam",
    "label": "Alnilam \u00b7 Firm"
  },
  {
    "id": "Schedar",
    "label": "Schedar \u00b7 Even"
  },
  {
    "id": "Gacrux",
    "label": "Gacrux \u00b7 Mature"
  },
  {
    "id": "Pulcherrima",
    "label": "Pulcherrima \u00b7 Forward"
  },
  {
    "id": "Achird",
    "label": "Achird \u00b7 Friendly"
  },
  {
    "id": "Zubenelgenubi",
    "label": "Zubenelgenubi \u00b7 Casual"
  },
  {
    "id": "Vindemiatrix",
    "label": "Vindemiatrix \u00b7 Gentle"
  },
  {
    "id": "Sadachbia",
    "label": "Sadachbia \u00b7 Lively"
  },
  {
    "id": "Sadaltager",
    "label": "Sadaltager \u00b7 Knowledgeable"
  },
  {
    "id": "Sulafat",
    "label": "Sulafat \u00b7 Warm"
  }
]);
/* v6.8.5 M2 — `persona` is TAI's single persona rendered by the browser (src/utils/tai/persona.ts, realtime-voice).
   The launcher still appends its own non-negotiable line below, whatever text arrives. */
/* v6.8.5.2 — the owner's validated automatic activity detection settings (TAI model card), part of the setup the broker
   locks into the single-use token, so a change needs a new approved session. Empty = provider defaults (unchanged). */
const ACTIVITY = { startOfSpeechSensitivity: ['START_SENSITIVITY_HIGH', 'START_SENSITIVITY_LOW'], endOfSpeechSensitivity: ['END_SENSITIVITY_HIGH', 'END_SENSITIVITY_LOW'], prefixPaddingMs: [0, 1000], silenceDurationMs: [100, 2000] };
export function geminiActivityProblem(activity) {
  if (!activity || typeof activity !== 'object' || Array.isArray(activity)) return 'activity must be an object';
  for (const [k, v] of Object.entries(activity)) {
    const rule = ACTIVITY[k];
    if (!rule) return `${k} is not a supported activity-detection setting`;
    if (typeof rule[0] === 'string' ? !rule.includes(v) : !(Number.isInteger(v) && v >= rule[0] && v <= rule[1])) return `${k} is out of range`;
  }
  return null;
}
export function geminiLiveSetup({ persona = '', resumeHandle = '', voiceName = '', activity = {}, model = GEMINI_LIVE_MODEL, thinkingLevel = '', tools = [] } = {}) {
  if (typeof persona !== 'string' || persona.length > 12000 || typeof resumeHandle !== 'string' || resumeHandle.length > 4096) throw new Error('Invalid bounded Live configuration');
  if(typeof voiceName!=='string'||voiceName&&!GEMINI_LIVE_VOICES.some(v=>v.id===voiceName))throw new Error('Unsupported Gemini Live prebuilt voice');
  if (geminiActivityProblem(activity)) throw new Error(`Unsupported Gemini Live activity detection: ${geminiActivityProblem(activity)}`);
  if (!GEMINI_LIVE_MODELS.includes(model)) throw new Error('Unsupported Gemini Live model');
  const levels = GEMINI_LIVE_THINKING[model] ?? [];
  if (thinkingLevel !== '' && !levels.includes(thinkingLevel)) throw new Error('Unsupported Gemini Live thinking level for this model');
  if (!Array.isArray(tools) || (tools.length && !GEMINI_LIVE_TOOL_MODELS.includes(model))) throw new Error('This Gemini Live model is offered no tools');
  const toolProblem = tools.length ? realtimeToolsProblem(tools) : null;
  if (toolProblem) throw new Error(`Unsupported Gemini Live tools: ${toolProblem}`);
  /* Gate B (Google's BidiGenerateContent contract): with a thinking level above minimal Google refuses blocking functions,
     so every declaration is NON_BLOCKING; LocAI never sends `scheduling` on a function response. */
  const deep = geminiLiveDeepThinking(thinkingLevel);
  return {
    model: `models/${model}`,
    generationConfig: { responseModalities: ['AUDIO'], ...(voiceName ? {speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName}}}} : {}), ...(thinkingLevel && thinkingLevel !== 'minimal' ? { thinkingConfig: { thinkingLevel: thinkingLevel.toUpperCase() } } : {}) },
    systemInstruction: { parts: [{ text: `${persona}\n${geminiLiveActionLine(tools.length > 0)}` }] },
    ...(tools.length ? { tools: [{ functionDeclarations: tools.map(t => ({ name: t.name, description: t.description, parameters: t.parameters, ...(deep ? { behavior: 'NON_BLOCKING' } : {}) })) }] } : {}),
    inputAudioTranscription: {}, outputAudioTranscription: {},
    realtimeInputConfig: { automaticActivityDetection: { ...activity } },
    contextWindowCompression: { slidingWindow: {} },
    sessionResumption: resumeHandle ? { handle: resumeHandle } : {},
    // No search/grounding, code execution or alternative model; functions only as declared above, thinking only as above.
  };
}
