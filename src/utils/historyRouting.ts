import type { HistoryEntry } from '../types';

const EXACT_SURFACES = new Set([
  'text-to-image', 'image-to-image', 'multi-image-edit', 'text-to-video', 'image-to-video',
  'video-continue', 'video-to-frame', 'reference-to-video', 'video-composer', 'video-edit',
  'gpt-image', 'gpt-edit', 'gpt-video', 'gemini-image', 'gemini-edit', 'gemini-video',
  'gemini-omni', 'zai-image', 'zai-video', 'alibaba-image', 'alibaba-image-edit', 'alibaba-video',
  'forge-txt2img', 'forge-img2img', 'forge-inpaint', 'comfy-txt2img', 'comfy-img2img', 'comfy-inpaint',
]);

const legacyMode = (mode: string): string => mode === 'video-extend' ? 'video-continue'
  : mode === 'video-capture' ? 'video-to-frame' : mode;

/** One authority for Gallery open, Use Prompt, Redo and recent-history actions. */
export function historyTarget(entry: Pick<HistoryEntry, 'originSurface' | 'provider' | 'mode'>): string {
  if (entry.originSurface && EXACT_SURFACES.has(entry.originSurface)) return entry.originSurface;
  const provider = entry.provider ?? 'xai';
  const imageEdit = entry.mode === 'image-to-image' || entry.mode === 'multi-image-edit';
  const video = ['text-to-video', 'image-to-video', 'reference-to-video', 'video-edit', 'video-extend'].includes(entry.mode);
  if (provider === 'openai') return video ? 'gpt-video' : imageEdit ? 'gpt-edit' : 'gpt-image';
  if (provider === 'gemini') return video ? 'gemini-video' : imageEdit ? 'gemini-edit' : 'gemini-image';
  if (provider === 'zai') return video ? 'zai-video' : 'zai-image';
  if (provider === 'alibaba') return video ? 'alibaba-video' : imageEdit ? 'alibaba-image-edit' : 'alibaba-image';
  if (provider === 'forge') return imageEdit ? 'forge-img2img' : 'forge-txt2img';
  if (provider === 'comfy') return imageEdit ? 'comfy-img2img' : 'comfy-txt2img';
  return legacyMode(entry.mode);
}

export function historyTargetSpace(target: string): string {
  if (target.startsWith('gpt-')) return 'gpt';
  if (target.startsWith('gemini-')) return 'gemini';
  if (target.startsWith('zai-')) return 'zai';
  if (target.startsWith('alibaba-')) return 'alibaba';
  if (target.startsWith('forge-')) return 'forge';
  if (target.startsWith('comfy-')) return 'comfy';
  return 'xai';
}
