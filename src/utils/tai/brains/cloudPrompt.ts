// ── brains/cloudPrompt.ts (v6.8.6 Gate B) — the one text block a Shortcuts cloud lane receives ──
//
// Owner data policy (decision D-00, 2026-10-26), per lane:
//   Apple Cloud (Apple Private Cloud Compute): TAI's persona/behaviour, memory recall (the same recall the local brains
//     get; compact when the full form does not fit), the current-epoch conversation INCLUDING sensory-derived text
//     (TAI's own descriptions of what he saw), and the owner's turn.
//   MacGPT (OpenAI via Apple's ChatGPT integration, a third party): persona, conversation and turn. Memory and every turn
//     carrying look/vision/screen evidence are left out unless the owner turned on "Share memory and what TAI has seen
//     with MacGPT" (off by default).
// Raw pixels never leave the Mac: the transport is text-only, and data: URIs or capture file paths are scrubbed from
// anything that is included. Order: persona, memory, conversation, the owner's turn. Over budget: oldest conversation
// turns are dropped first, then memory switches to its compact form, then memory is left out. Every drop is recorded.
import type { TaiTurnV1 } from '../sessionProtocol';
import type { TurnMemory } from '../memory/withMemory';
import type { CloudLane } from './cloudIntents';
import { PERSONA_RECORD } from '../personaRecord';
import { shortNowLine } from '../now';
import { modelHistory } from '../hostText';

/** The lanes' prompt budget: the Shortcuts runner's input bound. The PCC context size on macOS 26.5 is unknown. */
export const CLOUD_PROMPT_BUDGET_CHARS = 24000;
/** The host prefix used when the owner hands TAI text read from an image (TaiAppHost readImageText → controller.say). */
export const IMAGE_TEXT_PREFIX = 'Here is text read from an image I gave you';
/** TAI's spoken bridge lines (Gate C). They are delivery, not content, and are not sent back to a model. */
export const BRIDGE_LINES: Readonly<Record<CloudLane | 'shortcut', readonly string[]>> = Object.freeze({
  'apple-cloud': ['Let me think on that one.', 'Give me a sec, thinking deeper.', 'Let me think that through.', 'Hang on, let me dig into that.', 'Let me think that one through properly.'],   // v6.8.8 Gate T (item 6): two more
  macgpt: ['Checking with MacGPT.', 'Let me ask MacGPT.', 'One moment, asking MacGPT.'],
  shortcut: ['Running that shortcut.'],
});
const ALL_BRIDGES = Object.values(BRIDGE_LINES).flat();

export interface CloudPromptInput {
  lane: CloudLane; persona: string; turn: string; history?: readonly TaiTurnV1[]; memory?: TurnMemory | null;
  /** MacGPT's "Share memory and what TAI has seen" setting (ignored for Apple Cloud, which always may receive both). */
  share?: boolean; budgetChars?: number;
  /** v6.8.8.2 Gate C (C1): today's date line (default: now.ts shortNowLine). */
  dateLine?: string;
}
export interface CloudPrompt {
  text: string; promptChars: number; droppedTurns: number; memoryForm: 'full' | 'compact' | 'none';
  memoryIncluded: boolean; sensoryIncluded: boolean; excludedSensoryTurns: number; includedTurns: number;
  /** v6.8.6.5 Gate 4b: which turns were sent, which were dropped for budget and which were withheld by policy. */
  includedTurnIds?: string[]; droppedTurnIds?: string[]; excludedTurnIds?: string[];
}
export class CloudPromptTooLong extends Error { constructor(public chars: number, public budget: number) { super(`The request is ${chars} characters even without earlier conversation or memory; the cloud lane accepts ${budget}.`); this.name = 'CloudPromptTooLong'; } }

/** Turns that carry what TAI saw: a look answer (its receipt has an image), the request that produced it, and text the
 *  host read from an image the owner gave TAI. */
export function sensoryTurnIds(history: readonly TaiTurnV1[]): Set<string> {
  const ids = new Set<string>();
  history.forEach((t, i) => {
    if (t.role === 'assistant' && t.generationReceipt?.image) {
      ids.add(t.id);
      for (let j = i - 1; j >= 0; j--) if (history[j].role === 'user') { ids.add(history[j].id); break; }
    }
    if (t.role === 'user' && (t.text.startsWith(IMAGE_TEXT_PREFIX) || t.id.startsWith('sense-') || t.id === 'assist-summary')) ids.add(t.id);
  });
  return ids;
}

/** No image bytes or capture paths, ever. */
export function scrubForCloud(text: string): string {
  return text
    .replace(/data:[a-z]+\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi, '[image omitted]')
    .replace(/(?:~|\/)[^\s"'<>]*\/(?:x|exchange|look|looks|media)\/[^\s"'<>]+\.(?:jpe?g|png|heic|webp|tiff?)\b/gi, '[capture omitted]')
    .replace(/\blook-[a-f0-9]{8,}\.jpe?g\b/gi, '[capture omitted]');
}
const stripBridge = (text: string) => { let t = text.trimStart(); for (const b of ALL_BRIDGES) if (t.startsWith(b)) t = t.slice(b.length).trimStart(); return t; };
// v6.8.8.1 B2 (F14 for the cloud lanes): as Apple's catch-up (appleBrain.ts), "Ty said: …" and "You replied: …". A script of
// "Ty:" / "TIA:" lines invited the reply to start "TIA:" and to carry on the script.
const line = (t: TaiTurnV1) => t.role === 'user' ? `${PERSONA_RECORD.boss.name} said: ${scrubForCloud(t.text)}` : `You replied: ${scrubForCloud(stripBridge(t.generatedText))}`;

export function buildCloudPrompt(input: CloudPromptInput): CloudPrompt {
  const budget = input.budgetChars ?? CLOUD_PROMPT_BUDGET_CHARS;
  const mayShare = input.lane === 'apple-cloud' || input.share === true;
  const history = modelHistory(input.history).filter(   // v6.8.8.2 Gate C (C2): never LocAI's own host text
   t => t.role === 'assistant' ? !!t.generatedText.trim() : t.status === 'final' && !!t.text.trim());
  const sensory = sensoryTurnIds(history);
  const eligible = mayShare ? history : history.filter(t => !sensory.has(t.id));
  const excludedSensoryTurns = history.length - eligible.length;
  let memoryForm: CloudPrompt['memoryForm'] = mayShare && input.memory?.full.text.trim() ? 'full' : 'none';
  let dropped = 0;
  const compose = () => {
    const memory = memoryForm === 'none' ? '' : (memoryForm === 'full' ? input.memory!.full.text : input.memory!.compact.text).trim();
    const convo = eligible.slice(dropped).map(line).join('\n');
    return [
      scrubForCloud(input.persona.trim()),
      memory ? `What TIA remembers about Ty (recalled for this turn; use only if relevant):\n${scrubForCloud(memory)}` : '',
      convo ? `The conversation so far:\n${convo}` : '',
      // v6.8.8.2 Gate C (C1): every answering path gets today's date (the cloud lane had none, so a date was guessed).
      input.dateLine ?? shortNowLine(),
      `Ty says now:\n${scrubForCloud(input.turn.trim())}`,
      'Reply as TIA, in plain sentences that will be spoken aloud. No lists, headings or markup.',
    ].filter(Boolean).join('\n\n');
  };
  let text = compose();
  while (text.length > budget && dropped < eligible.length) { dropped++; text = compose(); }
  if (text.length > budget && memoryForm === 'full' && input.memory?.compact.text.trim()) { memoryForm = 'compact'; text = compose(); }
  if (text.length > budget && memoryForm !== 'none') { memoryForm = 'none'; text = compose(); }
  if (text.length > budget) throw new CloudPromptTooLong(text.length, budget);
  const included = eligible.slice(dropped);
  return { includedTurnIds: included.map(t => t.id), droppedTurnIds: eligible.slice(0, dropped).map(t => t.id), excludedTurnIds: history.filter(t => !eligible.includes(t)).map(t => t.id),
    text, promptChars: text.length, droppedTurns: dropped, memoryForm, memoryIncluded: memoryForm !== 'none', sensoryIncluded: included.some(t => sensory.has(t.id)),
    excludedSensoryTurns, includedTurns: included.length };
}
