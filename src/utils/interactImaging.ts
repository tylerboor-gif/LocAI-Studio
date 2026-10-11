// ── interactImaging.ts (v6.6.5 §28, CP3 Tier 1) — IMAGES INSIDE A CONVERSATION
//
// GPT's Responses API carries a native `image_generation` tool, so making a
// picture is a TURN IN THE CONVERSATION, not a trip to a different space. That
// is the whole point of §28: dedicated Generate stays exactly where it is, and
// what lands here is only the behaviour that is conversational — "make me one",
// "now make it night", "change just the sky".
//
// Verified against first-party docs, accessed 2026-09-18
// (developers.openai.com/api/docs/guides/image-generation):
//   - action: 'auto' | 'generate' | 'edit'
//   - multi-turn editing via previous_response_id or a prior image call id
//   - input_image_mask for inpainting
//   - partial_images: 0–3 streamed intermediates
//   - multiple input_image references in one request
//   - current dedicated model: gpt-image-2
//
// WHAT THIS FILE WILL NOT DO. It does not call anything. It builds the tool
// configuration and records lineage; the existing transport sends it. That
// keeps the "no transport rewrite" property Checkpoint Two was built on, and
// means an imaging bug is a bug in one small file rather than in the sender.
//
// LINEAGE IS LOCAL AND CANONICAL. `previous_response_id` is an accelerator (the
// v6.6.5 owner decision); the conversation's own image records are what make an
// edit chain reconstructible when that id is absent, expired or switched off.

import { conversationById, patchConversation } from './conversationStore';

export type ImageAction = 'auto' | 'generate' | 'edit';

export interface ImageGenerationToolConfig extends Record<string, unknown> {
  type: 'image_generation';
  model?: string;
  action?: ImageAction;
  partial_images?: number;
  input_image_mask?: { file_id?: string; image_url?: string };
  size?: string;
  quality?: string;
}

/** One image this conversation produced or was given, in order. */
export interface ConversationImage {
  id: string;
  /** Data URI or hosted URL, whichever the turn produced. */
  url: string;
  at: number;
  /** What the owner asked for. */
  prompt?: string;
  /** 'generate' made it new; 'edit' derived it from `parentId`. */
  action: Exclude<ImageAction, 'auto'>;
  /** The image this was edited from, making the chain reconstructible locally. */
  parentId?: string;
  /** Present when this edit was masked; the mask itself is not retained. */
  masked?: boolean;
  /** The provider call this came from, for continuation. An accelerator only. */
  responseId?: string;
  model?: string;
}

/** Current dedicated image model, per the 2026-09-18 catalog. */
export const DEFAULT_IMAGE_MODEL = 'gpt-image-2';

/** Docs allow 0–3; anything else is refused by the API rather than clamped there. */
export function clampPartialImages(n: number | undefined): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(3, Math.floor(n)));
}

/**
 * Build the `image_generation` tool for this turn.
 *
 * `action` is left to the model (`'auto'`) unless the owner has been explicit,
 * because the docs give the model the generate-vs-edit decision and second
 * guessing it here would override the person who can actually see the picture.
 * A mask forces `'edit'`: masking anything else is meaningless.
 */
export function buildImageTool(opts: {
  action?: ImageAction;
  partialImages?: number;
  maskUrl?: string;
  model?: string;
  size?: string;
  quality?: string;
} = {}): ImageGenerationToolConfig {
  const tool: ImageGenerationToolConfig = {
    type: 'image_generation',
    model: opts.model ?? DEFAULT_IMAGE_MODEL,
    action: opts.maskUrl ? 'edit' : (opts.action ?? 'auto'),
    partial_images: clampPartialImages(opts.partialImages),
  };
  if (opts.maskUrl) tool.input_image_mask = { image_url: opts.maskUrl };
  if (opts.size) tool.size = opts.size;
  if (opts.quality) tool.quality = opts.quality;
  return tool;
}

/**
 * The reference images to send with an edit turn.
 *
 * Docs support several `input_image` blocks in one request. The conversation's
 * most recent image is the default reference, because "make it night" means the
 * picture in front of you — but an explicit selection always wins.
 */
export function referenceImages(conversationId: string, explicit?: string[]): string[] {
  if (explicit?.length) return explicit;
  const latest = latestImage(conversationId);
  return latest ? [latest.url] : [];
}

export function conversationImages(conversationId: string): ConversationImage[] {
  return conversationById(conversationId)?.images ?? [];
}

export function latestImage(conversationId: string): ConversationImage | null {
  const images = conversationImages(conversationId);
  return images.length ? images[images.length - 1] : null;
}

const imageId = () => `img_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

/**
 * Record an image this conversation produced. Lineage is written HERE and kept
 * locally, so an edit chain survives a reload, a cleared continuation id and a
 * provider that has forgotten the response entirely.
 */
export function recordImage(conversationId: string, image: {
  url: string;
  prompt?: string;
  action?: Exclude<ImageAction, 'auto'>;
  parentId?: string;
  masked?: boolean;
  responseId?: string;
  model?: string;
}): ConversationImage {
  const conversation = conversationById(conversationId);
  const action = image.action ?? (image.parentId ? 'edit' : 'generate');
  /* An edit with no stated parent derives from whatever was most recent — that
     is what the model was looking at, and leaving the chain broken would make
     the lineage a decoration rather than a record. */
  const parentId = image.parentId
    ?? (action === 'edit' ? latestImage(conversationId)?.id : undefined);
  const record: ConversationImage = {
    id: imageId(), url: image.url, at: Date.now(), action,
    ...(image.prompt ? { prompt: image.prompt } : {}),
    ...(parentId ? { parentId } : {}),
    ...(image.masked ? { masked: true } : {}),
    ...(image.responseId ? { responseId: image.responseId } : {}),
    ...(image.model ? { model: image.model } : {}),
  };
  if (conversation) {
    patchConversation(conversationId, c => ({ images: [...(c.images ?? []), record] }));
  }
  return record;
}

/**
 * The chain that produced an image, oldest first. Reconstructed from local
 * records alone — no provider call, and correct with every continuation id gone.
 */
export function imageLineage(conversationId: string, imageIdToTrace: string): ConversationImage[] {
  const byId = new Map(conversationImages(conversationId).map(i => [i.id, i]));
  const chain: ConversationImage[] = [];
  const seen = new Set<string>();
  let cursor = byId.get(imageIdToTrace);
  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    chain.unshift(cursor);
    cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined;
  }
  return chain;
}

/** A one-line provenance sentence for the image card. Plain, not a schema dump. */
export function lineageSummary(conversationId: string, imageIdToTrace: string): string {
  const chain = imageLineage(conversationId, imageIdToTrace);
  if (!chain.length) return 'No record of how this image was made.';
  const last = chain[chain.length - 1];
  if (chain.length === 1) return `Generated in this conversation${last.model ? ` with ${last.model}` : ''}.`;
  const edits = chain.length - 1;
  return `Edit ${edits} of ${edits} in this conversation${last.masked ? ', masked' : ''}`
    + `, from an image generated here${last.model ? ` with ${last.model}` : ''}.`;
}

/**
 * §28 — the partial-image stream. 0–3 intermediates arrive as
 * `response.image_generation_call.partial_image` before the final image.
 *
 * A partial is a picture that is still wrong, so it must be LABELLED as one and
 * must never be recorded as the conversation's image: lineage built on a
 * half-rendered frame would describe something the owner never kept.
 */
export function isPartialImageEvent(event: { type?: string } | null | undefined): boolean {
  return event?.type === 'response.image_generation_call.partial_image';
}

export interface ImageTurnState {
  status: 'idle' | 'generating' | 'done' | 'failed';
  /** The most recent intermediate, for the resolving preview. Never recorded. */
  partialUrl?: string;
  partialIndex?: number;
  error?: string;
}

export function reduceImageEvent(state: ImageTurnState, event: {
  type?: string;
  partial_image_b64?: string;
  partial_image_index?: number;
  result?: string;
  error?: string;
}): ImageTurnState {
  if (isPartialImageEvent(event)) {
    return {
      status: 'generating',
      partialUrl: event.partial_image_b64 ? `data:image/png;base64,${event.partial_image_b64}` : state.partialUrl,
      partialIndex: event.partial_image_index ?? (state.partialIndex ?? 0) + 1,
    };
  }
  if (event.type === 'response.image_generation_call.completed') {
    return { status: 'done' };
  }
  if (event.type === 'response.image_generation_call.failed' || event.error) {
    return { status: 'failed', error: event.error ?? 'The image could not be generated.' };
  }
  return state;
}
