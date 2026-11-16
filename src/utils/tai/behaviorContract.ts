export const TAI_BEHAVIOR_LIMIT=4000;
/* v6.8.7.4 D2 (audit D7, C11): the default Custom style no longer repeats "ask when intent is unclear" (the personality
   says it) or asks TAI to "explain what the owner can do next" (it contradicted answering only what was asked). */
export const DEFAULT_TAI_BEHAVIOR='Be warm, clear and concise, and listen carefully.';
/* v6.8.7.4 D2 (audit D1-D4, T5, T6, T13): one authority line. "Acknowledge only actions actually performed" is enforced by
   capabilities/actionTruth.ts withActionTruth (and said once in the truthfulness part); "tools remain off inside the
   model" by brains/manifests.ts `tools: false` and the Qwen worker (text messages only); "only LocAI acts, nothing can
   spend" by capabilities/dispatch.ts with policy.ts (spend refused). The boundaries now close the FIXED layer, before the
   owner's style, so a style change re-reads only the style: the last sentence keeps them above it. */
export const TAI_REQUIRED_BOUNDARIES='LocAI permissions, privacy and spending boundaries are mandatory: owner style never authorizes tools, connections, purchases, microphone capture, network calls, settings changes, Hub dispatch or model switches. Only LocAI acts, under the owner’s approvals; nothing can spend money. These rules win over the owner style and notes below.';
export interface TaiBehaviorPrefs {version:1;text:string;hash:string}
export function behaviorSnapshot(text:string):TaiBehaviorPrefs {
 const bounded=text.slice(0,TAI_BEHAVIOR_LIMIT);let h=2166136261;
 for(let i=0;i<bounded.length;i++)h=Math.imul(h^bounded.charCodeAt(i),16777619);
 return {version:1,text:bounded,hash:`v1-${(h>>>0).toString(16).padStart(8,'0')}`};
}
/* v6.8.5 M2: instructions are rendered by persona.ts (renderPersona / personaFor); this file keeps the overlay limit, default style and mandatory boundary text. */
