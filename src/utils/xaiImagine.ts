// ── xAI Imagine request shapes (v6.3) ───────────────────────────────────────
//
// PURE builders only. No fetch, no FileReader, no provider calls. This file is
// the quarantine wall around the expensive Imagine API: Diagnostics/tests can
// inspect exactly what LocAI WOULD send without buying an image or video.
//
// Existing proven senders in api.ts remain intact. New capabilities use these
// builders beside them until paid smoke tests prove the shapes in the real API.

import { XAI_VIDEO_LITE } from '../data/xaiVideoContracts';
export type ImagineQuality = 'auto' | 'low' | 'medium';

export interface ImagineImageGenerationShape {
  model: string;
  prompt: string;
  quality?: ImagineQuality;
  resolution?: '1k' | '2k';
  aspect_ratio?: string;
  n?: number;
  response_format?: 'b64_json';
}

export function buildImagineTextToImageBody(args: {
  model: string;
  prompt: string;
  quality?: ImagineQuality;
  resolution?: '1k' | '2k';
  aspectRatio?: string;
  count?: number;
}): ImagineImageGenerationShape {
  const is20 = args.model === 'grok-imagine-image-2.0';
  const body: ImagineImageGenerationShape = { model: args.model, prompt: args.prompt.trim() };
  // Historical runtime evidence in LocAI says response_format:b64_json severed
  // the 2.0 proxy connection. Current xAI docs say base64 is supported, but a
  // docs/runtime conflict does NOT justify touching the known-good production
  // sender. The dry-run shape deliberately preserves the proven policy.
  if (!is20) body.response_format = 'b64_json';
  if (is20 && args.quality) body.quality = args.quality;
  if (args.resolution) body.resolution = args.resolution;
  if (args.aspectRatio && args.aspectRatio !== 'auto') body.aspect_ratio = args.aspectRatio;
  if ((args.count ?? 1) > 1) body.n = Math.min(10, Math.max(1, args.count ?? 1));
  return body;
}

export function buildImagineEditBody(args: {
  model: string;
  prompt: string;
  imageDataUris: string[];
  quality?: ImagineQuality;
  resolution?: '1k' | '2k';
  aspectRatio?: string;
  count?: number;
}): Record<string, unknown> {
  const is20 = args.model === 'grok-imagine-image-2.0';
  const max = is20 ? 5 : 3;
  if (args.imageDataUris.length < 1 || args.imageDataUris.length > max) {
    throw new Error(`${args.model} accepts 1–${max} source images in this LocAI path.`);
  }
  const body: Record<string, unknown> = {
    model: args.model,
    prompt: args.prompt.trim(),
    ...(args.imageDataUris.length === 1
      ? { image: { type: 'image_url', url: args.imageDataUris[0] } }
      : { images: args.imageDataUris.map(url => ({ type: 'image_url', url })) }),
  };
  if (!is20) body.response_format = 'b64_json';
  if (is20 && args.quality) body.quality = args.quality;
  if (args.resolution) body.resolution = args.resolution;
  if (args.aspectRatio && args.aspectRatio !== 'auto') body.aspect_ratio = args.aspectRatio;
  if ((args.count ?? 1) > 1) body.n = args.count;
  return body;
}

export interface XaiVideoReferenceInput { url?: string; file_id?: string }
export interface XaiVoiceInput { voice_id: string }

export function buildImagineVideoExtensionBody(args: {
  prompt?: string;
  video: { url: string } | { file_id: string };
  duration?: number;
}): Record<string, unknown> {
  const prompt = (args.prompt ?? '').trim() || 'continue the motion naturally';
  const duration = Math.min(10, Math.max(2, Math.round(args.duration ?? 6)));
  if (!('url' in args.video ? args.video.url : args.video.file_id)) {
    throw new Error('Continue requires a video URL, data URI, or Files API id.');
  }
  return { model: 'grok-imagine-video', prompt, video: args.video, duration };
}

function modelLabel(model: string): string {
  return model === 'grok-imagine-video-1.5' || model === 'grok-imagine-video-1.5-preview' ? 'Imagine Video 1.5' : 'Classic Imagine Video';
}

/** Current Video 1.5 composition body. Classic video intentionally remains more
 * restricted: no last frame, and no mixing a pinned first frame with references. */
export function buildImagineVideoCompositionBody(args: {
  model: string;
  prompt?: string;
  duration: number;
  resolution: '480p' | '720p' | '1080p';
  aspectRatio?: string;
  firstFrame?: string;
  lastFrame?: string;
  referenceImages?: XaiVideoReferenceInput[];
  voiceIds?: string[];
  generateAudio?: boolean;
}): Record<string, unknown> {
  if (args.model === XAI_VIDEO_LITE.model) throw new Error('Imagine Video 1.5 Lite is not qualified for Video Composer; use basic Text-to-Video or Image-to-Video.');
  const is15 = args.model === 'grok-imagine-video-1.5' || args.model === 'grok-imagine-video-1.5-preview';
  const refs = args.referenceImages ?? [];
  const voices = args.voiceIds ?? [];
  const prompt = (args.prompt ?? '').trim();
  if (!prompt && !args.firstFrame && !args.lastFrame && !refs.length && !voices.length) {
    throw new Error('Text-only video generation still requires a prompt.');
  }
  if (refs.length > (is15 ? 7 : 3)) {
    throw new Error(`${modelLabel(args.model)} accepts at most ${is15 ? 7 : 3} reference images.`);
  }
  if (voices.length > (is15 ? 3 : 0)) {
    throw new Error(is15 ? 'Imagine Video 1.5 accepts at most 3 preset voices.' : 'Classic Imagine Video does not support preset voices.');
  }
  if (!is15 && args.lastFrame) throw new Error('Last-frame pinning requires Imagine Video 1.5.');
  if (!is15 && args.firstFrame && (refs.length || voices.length)) {
    throw new Error('Classic Imagine Video cannot combine a pinned first frame with references.');
  }
  // xAI documents any request carrying reference_images/reference_audios as
  // reference-to-video, which is capped at 720p even on 1.5.
  if ((refs.length || voices.length) && args.resolution === '1080p') {
    throw new Error('Reference-guided video is capped at 720p.');
  }
  const body: Record<string, unknown> = {
    model: args.model,
    duration: args.duration,
    resolution: args.resolution,
  };
  if (prompt) body.prompt = prompt;
  if (args.firstFrame) body.image = { url: args.firstFrame };
  if (args.lastFrame) body.last_frame = { url: args.lastFrame };
  if (refs.length) body.reference_images = refs;
  if (voices.length) body.reference_audios = voices.map(voice_id => ({ voice_id }));
  if (args.aspectRatio && args.aspectRatio !== 'auto') body.aspect_ratio = args.aspectRatio;
  if (is15 && args.generateAudio === false) body.generate_audio = false;
  return body;
}

export function videoCompositionKind(args: {
  firstFrame?: string; lastFrame?: string; referenceCount?: number;
}): 'text' | 'start' | 'end' | 'bridge' | 'reference' | 'mixed' {
  const start = !!args.firstFrame, end = !!args.lastFrame, refs = (args.referenceCount ?? 0) > 0;
  if (start && end && !refs) return 'bridge';
  if (start && !end && !refs) return 'start';
  if (!start && end && !refs) return 'end';
  if (!start && !end && refs) return 'reference';
  if (start || end || refs) return 'mixed';
  return 'text';
}

export interface ImagineWireCheck {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
}

/**
 * Seven deterministic request-shape checks. This deliberately calls only the
 * pure builders above: no key, fetch, FileReader, proxy, or provider endpoint
 * is reachable from the lab.
 */
export function runImagineWireSelfTest(): ImagineWireCheck[] {
  const checks: ImagineWireCheck[] = [];
  const check = (id: string, label: string, run: () => void) => {
    try {
      run();
      checks.push({ id, label, ok: true, detail: 'Serialized locally; no request sent.' });
    } catch (error) {
      checks.push({ id, label, ok: false, detail: error instanceof Error ? error.message : String(error) });
    }
  };
  const assert = (condition: unknown, message: string) => {
    if (!condition) throw new Error(message);
  };

  check('image-20-generate', 'Image 2.0 generation', () => {
    const body = buildImagineTextToImageBody({
      model: 'grok-imagine-image-2.0', prompt: '  subject  ', quality: 'auto',
      resolution: '2k', aspectRatio: '16:9', count: 5,
    });
    assert(body.prompt === 'subject' && body.quality === 'auto' && body.resolution === '2k', '2.0 controls were not preserved.');
    assert(body.aspect_ratio === '16:9' && body.n === 5, '2.0 ratio/output count were not preserved.');
    assert(!('response_format' in body), '2.0 must keep the proven URL-response policy.');
  });

  check('image-classic-generate', 'Classic image generation', () => {
    const body = buildImagineTextToImageBody({
      model: 'grok-imagine-image-quality', prompt: 'subject', quality: 'medium', aspectRatio: 'auto',
    });
    assert(body.response_format === 'b64_json', 'Classic generation must request base64 output.');
    assert(!('quality' in body) && !('aspect_ratio' in body), '2.0-only/Auto controls leaked into the classic request.');
  });

  check('image-20-single-edit', 'Image 2.0 single-image edit', () => {
    const body = buildImagineEditBody({
      model: 'grok-imagine-image-2.0', prompt: 'edit', imageDataUris: ['data:image/png;base64,ONE'],
      quality: 'auto', resolution: '1k', aspectRatio: '4:3',
    });
    const image = body.image as { type?: string; url?: string } | undefined;
    assert(image?.type === 'image_url' && image.url === 'data:image/png;base64,ONE', 'Single edit did not serialize the singular image object.');
    assert(body.quality === 'auto' && !('images' in body), 'Single-edit controls or singular/plural contract drifted.');
  });

  check('image-20-five-source-edit', 'Image 2.0 five-image edit', () => {
    const sources = Array.from({ length: 5 }, (_, i) => `data:image/png;base64,${i}`);
    const body = buildImagineEditBody({ model: 'grok-imagine-image-2.0', prompt: 'combine', imageDataUris: sources });
    const images = body.images as Array<{ type?: string; url?: string }> | undefined;
    assert(images?.length === 5 && images.every(x => x.type === 'image_url'), 'Five sources were not serialized as five image_url entries.');
    assert(!('image' in body) && !('response_format' in body), 'Multi-edit leaked a singular image or 2.0-incompatible response format.');
  });

  check('image-20-source-limit', 'Image 2.0 source limit', () => {
    let rejected = false;
    try {
      buildImagineEditBody({
        model: 'grok-imagine-image-2.0', prompt: 'too many',
        imageDataUris: Array.from({ length: 6 }, (_, i) => `data:image/png;base64,${i}`),
      });
    } catch { rejected = true; }
    assert(rejected, 'A sixth source was silently serialized.');
  });

  check('video-15-bridge', 'Video 1.5 Bridge', () => {
    const body = buildImagineVideoCompositionBody({
      model: 'grok-imagine-video-1.5', duration: 8, resolution: '1080p',
      firstFrame: 'data:image/png;base64,START', lastFrame: 'data:image/png;base64,END',
      generateAudio: false,
    });
    assert(!('prompt' in body), 'Promptless Bridge gained an invented prompt.');
    assert((body.image as { url?: string }).url?.endsWith('START'), 'Bridge start frame is not pinned.');
    assert((body.last_frame as { url?: string }).url?.endsWith('END'), 'Bridge end frame is not pinned.');
    assert(body.generate_audio === false, 'Silent Bridge did not serialize generate_audio=false.');
  });

  check('video-15-mixed-composition', 'Video 1.5 mixed composition', () => {
    const body = buildImagineVideoCompositionBody({
      model: 'grok-imagine-video-1.5', duration: 6, resolution: '720p', aspectRatio: '9:16',
      firstFrame: 'data:image/png;base64,START', lastFrame: 'data:image/png;base64,END',
      referenceImages: [{ url: 'data:image/png;base64,REF' }, { file_id: 'file_optional_cache' }],
      voiceIds: ['ara', 'rex'], generateAudio: true,
    });
    assert((body.reference_images as unknown[])?.length === 2, 'Mixed composition lost local/file-id references.');
    assert((body.reference_audios as unknown[])?.length === 2, 'Mixed composition lost preset voices.');
    assert(body.aspect_ratio === '9:16' && !('prompt' in body), 'Mixed composition ratio/prompt-optional contract drifted.');
  });

  return checks;
}
