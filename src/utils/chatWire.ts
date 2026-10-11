// ── Chat wire payload (v4.3.8) ───────────────────────────────────────────────
// Projects (utils/projectChat.ts) and Roundtable (utils/roundtable.ts) both
// window and clean their history before sending. The Chat and Code tabs never
// did: `[...messages, userMsg]` went out whole, every turn, including
// code-interpreter dumps that the UI itself had injected into the text and
// every attached image's base64 replayed from the beginning of time.
//
// This module is the one place that decides what actually goes on the wire, and
// the composer's token estimate reads the SAME function. If the two ever
// disagree, the number on screen is a lie — so they are not allowed to be two
// pieces of code.

import { windowMessages, stripToolMarkupForWire } from './projectChat';
import type { ChatMessage } from '../types';

/**
 * v4.6 — how much transcript goes out, chosen by the user.
 *
 * The Roundtable has had this since 4.3.5.1 and Chat/Code shipped with a fixed
 * 24-message window instead, twice, because I described the feature and built
 * the simpler thing. The vocabulary is deliberately identical to the
 * Roundtable's — same three words, same meanings — so one mental model covers
 * both surfaces.
 *
 *   'turn'   — this message only. Cheapest. The model has no memory of the
 *              conversation, which is right for one-off asks.
 *   'recent' — the last CHAT_HISTORY_WINDOW messages. The default.
 *   'full'   — everything. Most faithful, and the cost climbs every turn.
 */
export type ChatTranscriptMode = 'turn' | 'recent' | 'full';

/** Turns of history replayed per request. Matches the Projects window. */
export const CHAT_HISTORY_WINDOW = 24;

/**
 * How many of the most recent image-bearing user turns keep their base64 on the
 * wire. Set to 5 by Ty. Older attachments stay in the UI transcript and stay in
 * IndexedDB — they simply stop being re-billed on every later turn. The
 * trade-off is real and deliberate: a follow-up question about an image from
 * more than five attachments ago will not have the pixels to look at.
 */
export const IMAGE_REPLAY_TURNS = 5;

export type WireMessage = {
  role: string;
  content: string | Array<{ type: string; text?: string; image_url?: { url: string } }>;
};

export interface WireBuild {
  messages: WireMessage[];
  /** v6.7 — the local ChatMessage id of each message on the wire, aligned 1:1 with `messages`. Lets a transport tie
   *  provider-side continuation state to the exact local turn without changing the message objects. */
  ids: Array<string | undefined>;
  /** Messages dropped by the window — reported, never dropped silently. */
  droppedMessages: number;
  /** Image attachments present in the window but not replayed. */
  droppedImages: number;
  /** Images actually on the wire this turn. Counted, not token-estimated: an
   *  image's token cost is a provider-side function of its dimensions, and
   *  guessing one would be exactly the invented number the project forbids. */
  imagesOnWire: number;
  /** Every character of text on the wire, for the tokenizer. */
  text: string;
}

/**
 * Build the exact request payload. `extraForLast` is the attached-file block,
 * which is prepended to the final user message by the caller's existing rule.
 */
export function buildChatWire(
  history: ChatMessage[],
  systemPrompt: string,
  extraForLast = '',
  mode: ChatTranscriptMode = 'recent',
): WireBuild {
  // 'turn' keeps only the message being sent. Anything earlier is dropped and
  // REPORTED — the composer states the number, so a cheap mode never quietly
  // becomes an amnesiac one.
  const windowed = mode === 'full'
    ? history
    : mode === 'turn'
      ? history.slice(-1)
      : windowMessages(history, CHAT_HISTORY_WINDOW);
  const droppedMessages = history.length - windowed.length;

  // Indices (within the window) of user turns carrying an image, newest last.
  const imageTurns = windowed
    .map((m, i) => (m.role === 'user' && m.imageDataUri ? i : -1))
    .filter(i => i >= 0);
  const keep = new Set(imageTurns.slice(-IMAGE_REPLAY_TURNS));
  const droppedImages = imageTurns.length - keep.size;

  const lastIndex = windowed.length - 1;
  let imagesOnWire = 0;
  const messages: WireMessage[] = windowed.map((m, i) => {
    const raw = i === lastIndex && extraForLast ? extraForLast + m.content : m.content;
    // Only ASSISTANT text carries tool chrome. stripToolMarkupForWire also
    // removes <span> tags, and the Code tab exists precisely so people can
    // paste markup — running it over user text would silently mangle the thing
    // they asked about. Inline base64 in user prose is still handled downstream
    // by api.ts's stripInlineMedia, which is the defensive layer for that.
    const body = m.role === 'assistant' ? stripToolMarkupForWire(raw) : raw;
    if (m.role !== 'user' || !m.imageDataUri || !keep.has(i)) {
      return { role: m.role, content: body };
    }
    imagesOnWire += 1;
    return {
      role: m.role,
      content: [
        { type: 'image_url', image_url: { url: m.imageDataUri } },
        { type: 'text', text: body || 'Describe this image.' },
      ],
    };
  });

  const text =
    systemPrompt +
    '\n' +
    messages
      .map(m => (typeof m.content === 'string'
        ? m.content
        : m.content.map(p => p.text ?? '').join(' ')))
      .join('\n');

  return { messages, ids: windowed.map(m => m.id), droppedMessages, droppedImages, imagesOnWire, text };
}
