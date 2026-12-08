// ── memory/askWhich.ts (v6.8.8.6 session 4B, Gate C4) — she asks which memory a correction means ───────────────────────
// When his correction comes right after a reply of hers that used two or more memories, and his words do not single one
// out (usage.ts correctedMemory), her reply to it is a short question asking which one he means, written by Apple on
// device from the memories' own words (not a canned line). Nothing changes now: the question is kept open (usage.ts
// openWhich) and his answer lands the correction (observer.ts). A question not written within ASK_WHICH_WRITE_MS, or one
// that is not a question, or that speaks of him in the third person, is not said: the turn is answered as before and the
// observer records "Not sure which", as session 4 did.
import type { TaiResponderContext } from '../responder';
import type { TaiTurnRoute } from '../sessionProtocol';
import { nativeInvoke } from '../nativeClient';
import { PERSONA_RECORD } from '../personaRecord';
import { refersToHimInThirdPerson } from '../floor/holdLine';
import { correctionOf, correctedMemory, usedBefore, openWhich } from './usage';

export const ASK_WHICH_WRITE_MS = 1500;
const clip = (s: string, n: number) => s.replace(/\s+/g, ' ').trim().slice(0, n);
export const ASK_WHICH_INSTRUCTIONS = `You are ${PERSONA_RECORD.spokenName}, talking out loud with the person who spoke to you. You speak to them directly, as you. They just corrected something you remembered, and it could mean either of two things you remember. You ask them which one they mean, in a few words, and nothing else.`;
export const askWhichPrompt = (said: string, items: ReadonlyArray<{ text: string }>) =>
  `They just said to you: "${clip(said, 200)}". It could be about any of these things you remember:\n${items.map((m, i) => `${i + 1}. ${clip(m.text, 140)}`).join('\n')}\nIn one short question of at most fourteen words, ask them which one they mean, naming each in a few words. Say only the question you would speak to them: no quotes, no list numbers.`;
/** One question, no quotes or markup, at most 140 characters, ending in a question mark, never speaking of him in the third
 *  person; null otherwise. Pure. */
export function whichQuestion(raw: string): string | null {
  const t = clip(raw, 300).replace(/^["“'‘]+|["”'’]+$/g, '').replace(/[*_#`[\]]/g, '');
  const q = /^[^?]{4,}\?/.exec(t)?.[0]?.trim() ?? null;
  return q && q.length <= 140 && !refersToHimInThirdPerson(q) ? q : null;
}

/** Apple on device writes the question (one session, closed after). */
export async function appleWhichWriter(said: string, items: ReadonlyArray<{ text: string }>, signal: AbortSignal): Promise<string | null> {
  const sessionId = `which-${Date.now().toString(36)}`;
  await nativeInvoke('senses', 'appleModel', 'open', { sessionId, instructions: ASK_WHICH_INSTRUCTIONS }, { signal, deadlineMs: ASK_WHICH_WRITE_MS, trace: false });
  try {
    const { result } = await nativeInvoke<{ text?: string }>('senses', 'appleModel', 'respond', { sessionId, prompt: askWhichPrompt(said, items), stream: false, maxTokens: 40 }, { signal, deadlineMs: ASK_WHICH_WRITE_MS, trace: false });
    return whichQuestion(String(result?.text ?? ''));
  } finally { void nativeInvoke('senses', 'appleModel', 'close', { sessionId }, { deadlineMs: 3000, trace: false }).catch(() => undefined); }
}

/** When this turn is a correction that does not single out one of the memories her last reply used, asks which (said
 *  through `context.onText`) and returns the question; otherwise null and the turn goes on as before. */
export async function askWhichIfUnclear(text: string, context: TaiResponderContext, deps: { write?: typeof appleWhichWriter; writeMs?: number; now?: () => number } = {}): Promise<string | null> {
  const before = usedBefore(context.sessionId);
  if (!before || before.items.length < 2 || !context.sessionId || !context.currentTurnId) return null;
  const c = correctionOf(text);
  if (!c || correctedMemory(c.kind === 'replace' ? `${c.replacement} ${text}` : text, before.items)) return null;
  const items = before.items.slice(0, 3);
  const ac = new AbortController();
  const stop = () => { if (!ac.signal.aborted) ac.abort(); };
  context.signal?.addEventListener('abort', stop, { once: true });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const bound = new Promise<null>(resolve => { timer = setTimeout(() => { stop(); resolve(null); }, deps.writeMs ?? ASK_WHICH_WRITE_MS); });
    const q = await Promise.race([(deps.write ?? appleWhichWriter)(text, items, ac.signal).then(r => (r ? whichQuestion(r) : null), () => null), bound]);
    if (!q || context.signal?.aborted) return null;
    openWhich(context.sessionId, { items: before.items, replacement: c.kind === 'replace' ? c.replacement : null, usedOn: before.turnId, askedOn: context.currentTurnId, at: (deps.now ?? Date.now)() });
    context.onRoute?.({ answeredBy: 'none', tier: 'rules', memory: { askedWhich: items.length }, reason: `His correction could mean any of ${items.length} memories her last reply used; she asked which (nothing changed yet).` } as TaiTurnRoute);
    context.onText?.(q);
    return q;
  } finally { if (timer) clearTimeout(timer); context.signal?.removeEventListener('abort', stop); }
}
