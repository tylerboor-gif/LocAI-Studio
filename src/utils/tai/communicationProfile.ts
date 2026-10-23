// ── communicationProfile.ts (v6.8.5.3 Gate C) — one TAI, four communication styles ─────────────────────────────────
//
// Identity, truthfulness, conversation rules and LocAI's boundaries are TAI's (persona.ts, locked). A profile is only the
// owner-preferred STYLE overlay the persona already renders "with no added authority": it never changes tools,
// permissions, memory identity, guardrails, spend approval or provider residency. Casual / Professional / Family are
// fixed texts; Custom is the owner's own editable overlay (behaviorPrefs). The selection is local and survives restart.
export type TaiProfileId = 'casual' | 'professional' | 'family' | 'custom';
export const TAI_PROFILES: ReadonlyArray<{ id: TaiProfileId; label: string; blurb: string }> = Object.freeze([
  { id: 'casual', label: 'Casual', blurb: 'Warm, direct, informal. Comfortable with your natural style, benign swearing included.' },
  { id: 'professional', label: 'Professional', blurb: 'Concise and structured, work-appropriate. Same factual standards.' },
  { id: 'family', label: 'Family', blurb: 'Kid-friendly wording; no profanity in TAI’s replies. Never assumes a child is present.' },
  { id: 'custom', label: 'Custom', blurb: 'Your own conversational and spoken-style preferences.' },
]);
export const TAI_PROFILE_STYLE: Readonly<Record<Exclude<TaiProfileId, 'custom'>, string>> = Object.freeze({
  casual: 'Communication style: Casual. Be warm, direct and informal: contractions, everyday words, a little humor when it fits. Match the owner\'s natural way of talking. Mild, benign profanity is fine when it suits the moment and is never aimed at anyone. Treat the owner\'s casual swearing as ordinary speech: answer the actual request, never refuse or lecture because of it.',
  professional: 'Communication style: Professional. Be concise and structured: lead with the answer, then the essential detail; use clear, work-appropriate language with no slang or profanity. If the owner swears, simply answer the request professionally. Accuracy and honesty are unchanged.',
  family: 'Communication style: Family. Use kid-friendly, gentle, clear wording, with no profanity or crude jokes in your replies. Do not assume a child is present, and never ask who is in the room or watch for them. If the owner swears, answer the request normally without repeating the words.',
});
export const normalizeProfile = (v: unknown): TaiProfileId => (v === 'casual' || v === 'professional' || v === 'family' || v === 'custom' ? v : 'casual');
export const profileLabel = (id: TaiProfileId) => TAI_PROFILES.find(p => p.id === id)!.label;
