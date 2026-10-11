
import type { GenerationMode } from '../types';

interface TipContent {
  what: string;
  dos: string[];
  donts: string[];
  examples: string[];
  auroraNote: string;
}

const TIPS: Partial<Record<GenerationMode | 'video-to-frame' | 'video-composer', TipContent>> = {
  'video-composer': {
    what: 'Compose a shot from pinned Start/End frames, reusable Reference Sets, and preset voices.',
    dos: ['Pin Start and End for a Bridge; references guide content without pinning frames', 'Combine Sets in selection order: at most seven distinct images and three distinct voices', 'Use <AUDIO_0>, <AUDIO_1>, or <AUDIO_2> to bind dialogue to the displayed voice mapping', 'Choose 1–15 seconds; reference and voice guidance is capped at 720p'],
    donts: ['Do not confuse Bridge with whole-clip Continue', 'Do not assume classic Video accepts 1.5-only composition inputs'],
    examples: ['A slow pan from the start frame to the end frame', '<AUDIO_0> says “Welcome home” as the subject enters'],
    auroraNote: 'Sets are local ingredients. Helper guidance is archived separately from your visible prompt. Mixed combinations depend on provider runtime support.',
  },
  'text-to-image': {
    what: 'Generate a new image from a text description — no source image needed.',
    dos: [
      'Be specific about lighting, style, and perspective',
      'Reference film stocks, art movements, or photographers ("shot on Kodak Portra 400", "Ansel Adams style")',
      'Include mood descriptors: "cinematic", "editorial", "photorealistic", "illustration"',
      'Use Image 2.0 Auto for the supported default; keep Quality when you prefer its look until xAI retires it',
    ],
    donts: [
      'Vague prompts like "nice picture" or "good photo"',
      'Prompt for specific named real people\'s exact likenesses',
      'Expect legible text — Aurora struggles with in-image typography',
    ],
    examples: [
      'Dense fog over Manhattan at 5am, Kodak Portra 400, muted earth tones, long exposure',
      'Brutalist concrete staircase, harsh directional shadows, editorial architecture photography',
      'Glowing jellyfish in pitch-black ocean, macro photography, cyan and violet, cinematic',
      'Golden retriever on a foggy Scottish moor, painterly, soft diffused light',
    ],
    auroraNote: 'Image 2.0 is the supported default. Quality and Speed remain selectable while xAI still serves them — newer is not always the same as your preferred aesthetic.',
  },
  'image-to-image': {
    what: 'Edit an existing photo using a text prompt — Aurora re-generates it with your changes applied.',
    dos: [
      'Describe the desired RESULT ("make it golden hour with long shadows"), not the operation',
      'Include what to KEEP as well as what to change',
      'Generate 2–4 variants to explore interpretations of the same prompt',
      'Use strong, specific style descriptors',
    ],
    donts: [
      'Expect surgical edits to tiny areas — Aurora re-generates the whole image',
      'Use identical prompts across very different source images and expect consistent results',
      'Rely on it for exact color matching to a reference',
    ],
    examples: [
      'Convert to black and white, high contrast, 1950s reportage film grain',
      'Change background to a misty Japanese forest at dawn, preserve the subject exactly',
      'Add dramatic storm clouds, make it cinematic and ominous, desaturate slightly',
      'Make this a watercolor illustration, loose brushwork, soft edges, warm palette',
    ],
    auroraNote: 'The model interprets your image + prompt together — a strong source image with a clear prompt gives the best results.',
  },
  'multi-image-edit': {
    what: 'Combine source images into one new composition — Image 2.0 accepts up to 5; the older Imagine engines remain capped at 3.',
    dos: [
      'Reference images by number: "the person from image 1 in the setting of image 2"',
      'Use Image 1 as your primary subject — its aspect ratio drives the output',
      'Use clear, well-lit source images for better subject fidelity',
      'Use a built Reference Set when the same subject, wardrobe, object, setting or style will be reused',
    ],
    donts: [
      'Expect exact face-copying or pixel-perfect compositing — Aurora re-interprets',
      'Use heavily compressed or very low-resolution source images',
      'Load more sources than the selected model supports — LocAI blocks rather than silently dropping extras',
    ],
    examples: [
      'The person from image 1 wearing the outfit from image 2, in the style of image 3',
      'Combine the foreground of image 1 with the background of image 2 seamlessly',
      'Render image 1 as a painting in the artistic style of image 2',
      'The cat from image 1 sitting in the garden from image 2, golden afternoon light',
    ],
    auroraNote: 'Image 2.0 supports up to five edit inputs. Built Reference Set roles can add plain-language guidance without uploading the assets anywhere first.',
  },
  'text-to-video': {
    what: 'Generate a short video clip from a text prompt alone — no source image needed. Aurora composes the whole scene and motion.',
    dos: [
      'Prompt like a director: subject + action + setting + camera + lighting + mood',
      'Use concrete motion verbs: "slow dolly forward", "smooth pan right", "handheld sway"',
      'Use 480p for test renders, bump to 720p/1080p only for finals',
      'Pick v1.5 for native audio and current generation features; Continue uses the classic model behind its dedicated endpoint',
    ],
    donts: [
      'Expect clean on-screen text, rapid cuts, or multi-shot continuity',
      'Overload one prompt — 1–2 crisp directives beat a dense paragraph',
      'Rely on precise object counts or exact spatial layouts',
    ],
    examples: [
      'A glowing crystal rocket launching from red Martian dunes, slow crane up, cinematic, dramatic score',
      'Timelapse of a flower blooming in a sunlit garden, macro, soft focus pull',
      'Neon-lit Tokyo alley in the rain, camera drifts forward, reflections shimmering, synthwave mood',
      'A fox trotting through snowy pines, handheld follow, morning light, nature documentary',
    ],
    auroraNote: 'Text-to-video uses the generation endpoint without a source frame. v1.5 includes native audio. Continue is a separate workflow that appends motion through the dedicated extension endpoint and preserves source lineage.',
  },
  'image-to-video': {
    what: 'Animate a still image with guided motion — Aurora turns your photo into a short video clip.',
    dos: [
      'Describe camera movement AND subject motion separately',
      'Use specific cinematic language: "slow dolly", "handheld", "crane shot up", "rack focus"',
      'Use 480p for test renders, 720p/1080p only for finals (costs more, takes longer)',
      'Leave the prompt empty to let Aurora interpret natural motion automatically',
    ],
    donts: [
      'Expect clean text rendering, rapid cuts, or complex multi-character choreography',
      'Use very long prompts — 1–2 crisp motion directives work better than a paragraph',
      'Prompt for actions that require continuity across cuts',
    ],
    examples: [
      'Slow push in, golden leaves falling, soft bokeh, cinematic',
      'Camera drifts right, ocean waves crashing, sunrise light, documentary',
      'Subject turns slowly to camera, studio lighting, fashion editorial',
      'Timelapse clouds rolling, shadows shift across the landscape',
    ],
    auroraNote: 'Imagine Video 1.5 is the default for current generation features. Continue is separate from Image → Video: it sends the whole clip to the dedicated extension endpoint and preserves source lineage.',
  },
  'video-edit': {
    what: 'Modify an existing video with a text prompt while preserving the rest of the scene.',
    dos: [
      'Describe a specific edit — object swap, color change, added element, restyle',
      'Keep source videos short (max 8.7s input)',
      'Use fresh video URLs — xAI CDN URLs expire in ~30 min',
    ],
    donts: [
      'Try to edit videos longer than 8.7s — API will reject',
      'Expect resolution above 720p — output is capped',
      'Use grok-imagine-video-1.5 — editing requires v1.0',
    ],
    examples: [
      'Give the woman a silver necklace',
      'Colorize the video with warm sunset tones',
      'Change the background to a snowy mountain range',
      'Add falling snowflakes throughout the scene',
    ],
    auroraNote: 'Video Edit preserves timing and camera motion while transforming visual content. Great for restyle, object swap, and environment shift.',
  },
  'reference-to-video': {
    what: 'Generate video guided by local reference images or preset voices. References influence identity, wardrobe, objects, setting or style without becoming the first frame.',
    dos: [
      'Use clear, high-quality reference images that define the look you want',
      'Reference images can show a person, style, environment, or any visual concept',
      'Write a prompt describing the MOTION and SCENE, not what the reference images show',
      'Imagine Video 1.5 accepts up to 7 reference images and 3 preset voices',
    ],
    donts: [
      'Expect the reference images to appear literally as video content — they only guide style/mood',
      'Assume a reference is a literal first frame — use Image → Video or Video Composer when a frame must be pinned',
      'Confuse this with Image→Video (which uses one image as the literal first frame)',
    ],
    examples: [
      'A waterfall in the style of the reference paintings, slow pan, cinematic',
      'Urban street scene at night, neon lights, in the visual style of the reference photos',
      'Subject walks toward camera, dramatic lighting, guided by the reference aesthetic',
    ],
    auroraNote: 'Reference Sets are local Gallery recipes. Video Composer can also pin exact start/end frames on Imagine Video 1.5; this older tab remains for the proven reference-only path.',
  },
  'video-extend': {
    what: 'Append new motion to a complete 2–15 second source clip through xAI’s dedicated video-extension endpoint. This is Continue; it is not frame animation.',
    dos: [
      'Choose Continue from any Gallery video to reuse its locally archived bytes',
      'Describe only what should happen next, or leave the prompt empty for a natural continuation',
      'Add 2–10 seconds per continuation',
    ],
    donts: [
      'Use Bridge when you mean Continue — Bridge connects exact start and end still frames in Video Composer',
      'Extract the last frame unless you specifically want a new Image → Video interpretation',
      'Assume the extension endpoint accepts generation-only resolution or aspect controls',
    ],
    examples: [
      'The camera continues forward as the doors open into a bright atrium',
      'She turns toward the window while the rain grows heavier',
      'Leave the prompt empty to continue the existing movement naturally',
    ],
    auroraNote: 'Continue uses the classic grok-imagine-video extension endpoint, inherits the source format, and archives both source and result locally with lineage metadata.',
  },
  'video-to-frame': {
    what: 'Drop a video to extract an exact still frame, then animate, edit, composite, or use it as a pinned Composer frame.',
    dos: [
      'Use this when you need a specific still frame rather than whole-clip continuation',
      'Drag directly from your Downloads folder',
      'Use "⏭ Jump to last frame" for fastest extraction',
      'Use "📷 Capture current frame" to grab any moment mid-video',
    ],
    donts: [
      'Wait for the full auto-playback if you just want the last frame — hit ⏭ instead',
      'Drop videos still on the xAI CDN — download them first (they auto-download on generation)',
    ],
    examples: [
      'Capture the last frame, edit it, then animate it as a deliberately new shot',
      'Extract a mid-video frame → ✦ Edit → change the style or environment',
      'Grab a frame from any personal video → ▶ Animate → add cinematic motion',
    ],
    auroraNote: 'Capture Frame is a still-extraction tool. Use Continue for whole-video extension and Bridge in Video Composer for exact start/end stills.',
  },
};

interface Props {
  mode: GenerationMode | 'video-to-frame' | 'video-composer';
}

export function TipsPanel({ mode }: Props) {
  const tips = TIPS[mode];
  if (!tips) return null;
  return (
        <div style={{
          background: 'var(--bg2)',
          border: 'none',
          borderRadius: 14,
          boxShadow: '0 1px 3px rgba(0,0,0,0.04), 0 4px 20px rgba(0,0,0,0.06)',
          padding: '14px 16px',
          fontSize: 12,
          lineHeight: 1.6,
        }}>
          <div style={{ color: 'var(--text-dim)', marginBottom: 10 }}>{tips.what}</div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
            <div>
              <div style={{ fontWeight: 600, color: 'var(--text)', marginBottom: 5, fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em' }}>✓ Do</div>
              {tips.dos.map((d, i) => (
                <div key={i} style={{ color: 'var(--text-dim)', marginBottom: 3 }}>· {d}</div>
              ))}
            </div>
            <div>
              <div style={{ fontWeight: 600, color: 'var(--text)', marginBottom: 5, fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em' }}>✕ Avoid</div>
              {tips.donts.map((d, i) => (
                <div key={i} style={{ color: 'var(--text-dim)', marginBottom: 3 }}>· {d}</div>
              ))}
            </div>
          </div>

          <div style={{ marginBottom: 12 }}>
            <div style={{ fontWeight: 600, color: 'var(--text)', marginBottom: 6, fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Example Prompts</div>
            {tips.examples.map((ex, i) => (
              <div key={i} style={{
                fontFamily: 'var(--font-mono)', fontSize: 11,
                color: 'var(--text-dim)', background: 'var(--bg)',
                border: '1px solid var(--border)', borderRadius: 5,
                padding: '5px 9px', marginBottom: 4,
                cursor: 'text', userSelect: 'all',
              }}>"{ex}"</div>
            ))}
          </div>

          <div style={{
            color: 'var(--accent-text)', fontSize: 11,
            borderTop: '1px solid var(--border)', paddingTop: 10,
          }}>
            ⚡ {tips.auroraNote}
          </div>
        </div>
  );
}
