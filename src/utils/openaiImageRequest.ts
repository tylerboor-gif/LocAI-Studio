export const OPENAI_IMAGE_25 = ['gpt-image-2.5-flare', 'gpt-image-2.5-sunburst'];
export function imageQualities(model: string) { return ['auto', 'low', 'medium', 'high', ...(OPENAI_IMAGE_25.includes(model) ? ['xhigh', 'max'] : [])]; }
export interface ImageRequest { model: string; prompt: string; size: string; quality: string; n: number; background: string; output_format: string }
export function openaiImageRequest(o: ImageRequest) {
  if (!imageQualities(o.model).includes(o.quality)) throw new Error('Unsupported quality for this model.');
  if (!Number.isInteger(o.n) || o.n < 1 || o.n > 10) throw new Error('Choose 1–10 outputs.');
  if (!['png','jpeg','webp'].includes(o.output_format)) throw new Error('Unsupported image format.');
  if (o.background === 'transparent' && o.output_format === 'jpeg') throw new Error('Transparency requires PNG or WebP.');
  if (!['auto','opaque','transparent'].includes(o.background)) throw new Error('Unsupported background.');
  if (!/^gpt-image-2/.test(o.model) && !['auto','1024x1024','1536x1024','1024x1536'].includes(o.size)) throw new Error('This model requires a standard image size.');
  return { ...o };
}
