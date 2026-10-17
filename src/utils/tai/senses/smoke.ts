// ── senses/smoke.ts (v6.8.5 M6) — one smoke per native sense, runnable alone, non-destructive by default ──
// Shared by Decision Lab → Native capabilities and Test Lab → Acceptance (loop C). Each returns scalar metrics only;
// anything personal (calendar titles, screen text) is returned separately as `view` for the screen and never enters a
// report. The camera smoke is not here: it lives only in acceptance.ts, the single place TAI's camera policy allows.
import { nativeSmokeFile } from '../nativeClient';
import { recognizeFixtureImage, captureScreenText, screenTargets } from './vision';
import { cosine, embedSentences, identifyLanguage, tagEntities } from './language';
import { previewEvent, upcomingEvents, type CalendarEvent, type CalendarPreview } from './calendar';
import { spotlightSearch } from './spotlight';

export interface SmokeOutcome {
  status: 'pass' | 'fail' | 'needs-owner' | 'not-applicable';
  detail: string;
  metrics: Record<string, number | string | boolean | null>;
  /** Shown on screen only; never written to a report. */
  view?: { events?: CalendarEvent[]; preview?: CalendarPreview; text?: string };
}

export const VISION_FIXTURE_TEXT = 'LOCAI VISION SMOKE';
export async function smokeVision(): Promise<SmokeOutcome> {
  const r = await recognizeFixtureImage();
  const found = r.text.toUpperCase().replace(/\s+/g, ' ').includes(VISION_FIXTURE_TEXT);
  return { status: found ? 'pass' : 'fail', detail: found ? `Found "${VISION_FIXTURE_TEXT}" in the bundled image in ${r.receiptMs} ms.` : `Expected "${VISION_FIXTURE_TEXT}"; read ${r.lines.length} other line(s).`,
    metrics: { found, lines: r.lines.length, ms: r.receiptMs, recognizeMs: r.recognizeMs } };
}

export const LANGUAGE_FIXTURE = Object.freeze({
  sentences: ['The singer recorded the vocal in the studio.', 'A vocalist tracked her singing in the recording studio.', 'Quarterly tax filings are due in April.'],
  french: 'Bonjour, merci beaucoup pour votre aide avec le mixage.',
  names: 'Yesterday Sam Rivera flew to Nashville with Blue Room Records.',
});
export async function smokeLanguage(): Promise<SmokeOutcome> {
  const e = await embedSentences([...LANGUAGE_FIXTURE.sentences]);
  const near = cosine(e.vectors[0], e.vectors[1]), far = cosine(e.vectors[0], e.vectors[2]);
  const lang = await identifyLanguage(LANGUAGE_FIXTURE.french);
  const names = await tagEntities(LANGUAGE_FIXTURE.names);
  const order = near > far, french = lang.language === 'fr';
  return { status: order && french ? 'pass' : 'fail',
    detail: `Similar sentences ${order ? 'scored closer' : 'did NOT score closer'} (${near.toFixed(2)} vs ${far.toFixed(2)}); language ${lang.language}${french ? '' : ' (expected fr)'}; ${names.length} name(s) found.`,
    metrics: { similarityOrderCorrect: order, near: Number(near.toFixed(3)), far: Number(far.toFixed(3)), language: lang.language, entities: names.length, dimension: e.dimension, embedMs: e.ms, model: e.model } };
}

export async function smokeCalendarRead(): Promise<SmokeOutcome> {
  const { events, ms } = await upcomingEvents({ days: 14, limit: 3 });
  return { status: 'needs-owner', detail: `Read ${events.length} upcoming event(s) in ${ms} ms; they are shown on screen only.`, metrics: { count: events.length, ms }, view: { events } };
}

/** Builds the preview only. Writing needs the owner's tick and confirm on the preview card. */
export function smokeCalendarPreview(now = Date.now()): SmokeOutcome {
  const start = new Date(Math.ceil(now / 3600000) * 3600000 + 3600000), end = new Date(start.getTime() + 30 * 60000);
  const preview = previewEvent({ title: 'LocAI smoke test', start, end, notes: 'Created by the LocAI calendar smoke. Safe to delete.' });
  const ok = preview.title === 'LocAI smoke test' && Date.parse(preview.end) - Date.parse(preview.start) === 30 * 60000;
  return { status: ok ? 'needs-owner' : 'fail', detail: `Preview: ${preview.summary}. Nothing is written unless you tick "create a real test event" and confirm.`, metrics: { previewOk: ok, written: false }, view: { preview } };
}

export async function smokeSpotlight(): Promise<SmokeOutcome> {
  const file = await nativeSmokeFile();
  const r = await spotlightSearch(file.name, { scopes: [file.dir], limit: 5 });
  const hit = r.results.find(x => x.name === file.name);
  const meta = !!hit && typeof hit.size === 'number' && !!hit.modified;
  return { status: hit && meta ? 'pass' : 'fail', detail: hit ? `Found the smoke file with ${meta ? 'its size and date' : 'missing details'} in ${r.ms} ms.` : `The smoke file was not found in ${r.ms} ms${r.complete ? '' : ' (search did not finish)'}. Spotlight may still be indexing; try again in a minute.`,
    metrics: { found: !!hit, metadata: meta, ms: r.ms, complete: r.complete } };
}

/** One capture of the display or window the owner picked; asked each time, nothing kept. */
export async function smokeScreen(target?: string): Promise<SmokeOutcome> {
  const { targets, permission } = await screenTargets();
  const chosen = target ?? targets.find(t => t.kind === 'display')?.id;
  if (!chosen) return { status: 'fail', detail: 'No display or window is available to capture.', metrics: { targets: targets.length, permission } };
  const r = await captureScreenText(chosen);
  return { status: 'needs-owner', detail: `Captured one ${chosen.startsWith('window') ? 'window' : 'display'} and read ${r.lines.length} line(s) in ${r.captureMs + r.recognizeMs} ms; nothing was kept.`,
    metrics: { lines: r.lines.length, captureMs: r.captureMs, recognizeMs: r.recognizeMs, kept: r.kept, permission }, view: { text: r.text.slice(0, 2000) } };
}
