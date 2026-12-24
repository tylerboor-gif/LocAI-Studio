// v6.8.8.12 session 1, Gate B — the page tests/mounted-ui/v68812-b-layout.tsx opens in headless Chrome (./run.mjs): the real new-job
// page and its strip with the app's own stylesheet, in a box of the width the app gives the form, and a copy of the stage's readout
// pill inside its own ancestors. The draft, project, files, clip and plan are made up; the launcher answers nothing but an empty list.
import '../../../src/index.css';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { Composer, DraftStrip } from '../../../src/components/HubNewJob';
import { StageStrip } from '../../../src/components/HubWorkspace';
import { ensureJobsLoaded, ensurePresetsLoaded, newJob, setJobs, usePresets, type HubJob } from '../../../src/utils/hub';
import { newProject } from '../../../src/utils/projectChat';

globalThis.fetch = (async (url: RequestInfo | URL) => new Response(JSON.stringify(String(url).includes('/launcher/') ? { ok: true, roots: [] } : {}), { headers: { 'Content-Type': 'application/json' } })) as typeof fetch;
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const until = async (ok: () => unknown, what: string) => { const end = Date.now() + 10_000; while (!ok()) { if (Date.now() > end) throw new Error(`${what} did not show`); await wait(20); } };
const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as T | null;

/** Five seconds of a made-up tone, as a WAV. */
function wav(): string {
  const rate = 8000, n = rate * 5, b = new DataView(new ArrayBuffer(44 + n * 2));
  const tag = (at: number, s: string) => [...s].forEach((c, i) => b.setUint8(at + i, c.charCodeAt(0)));
  tag(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); tag(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); tag(36, 'data'); b.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, Math.round(Math.sin(i / 7) * 12000 * (0.3 + 0.7 * Math.abs(Math.sin(i / 3000)))), true);
  let s = ''; for (const x of new Uint8Array(b.buffer)) s += String.fromCharCode(x);
  return btoa(s);
}
const LONG = 'a-rather-long-file-name-from-somebody-s-desktop-final-version-2';
const project = newProject('Corner bakery, autumn menu and the shop window signs');
project.files = [1, 2, 3, 4, 5, 6].map(i => ({ id: `f${i}`, name: `${LONG}-${i}.md`, text: 'x', bytes: 1 }) as never);
const connections = ['anthropic', 'openai', 'google', 'moonshot'].map(id => ({ id, credentialPresent: true, configComplete: true, configValues: {} })) as never;
const catalogs = { anthropic: [{ id: 'claude-sonnet-5-5' }], gpt: [{ id: 'gpt-6.1-sol' }], gemini: [{ id: 'gemini-3.5-flash' }], kimi: [{ id: 'kimi-k3' }] } as never;

function draft(kind: 'project' | 'audio' | 'team'): HubJob {
  const clip = { name: `${LONG}.wav`, mimeType: 'audio/wav', format: 'wav', durationSeconds: 5, originalBytes: 80044, originalBase64: wav(), payloadBase64: '', startSeconds: 0, endSeconds: 5, materialized: true, path: '', sourceAssetId: 'a' };
  const j = newJob(`A job with a long name for the ${kind} layout`, kind === 'project' ? project.id : '', 'Make the autumn menu page: prices, allergens, and the two new breads. '.repeat(4), {
    output: 'project', jobCeilingUsd: 12.5, execution: { environmentId: 'auto' },
    ...(kind === 'audio' ? { audioSource: clip } : {}),
    ...(kind === 'project' ? { buildPlan: { label: `${LONG}.md`, release: '6.8.8.12', sha256: 'a'.repeat(64), claimManifestSha256: 'b'.repeat(64), claims: [{ id: 'x', required: true }] } } : {}),
  } as never);
  j.attachments = [`${LONG}.pdf`, 'logo.png'].map(name => ({ name, bytes: 2_000_000, type: 'PDF', sha256: '', addedAt: 1, from: 'box', state: 'held' }) as never);
  if (kind === 'team') j.roles = [1, 2, 3, 4, 5].map(i => ({ id: `r${i}`, name: `Engineer / Architect number ${i}`, kind: i === 1 ? 'lead' : 'worker', provider: 'anthropic', model: 'claude-sonnet-5-5', canWrite: true, ceilingUsd: 1, tools: {}, brief: '' }) as never);
  return j;
}

function Page({ job, form }: { job: HubJob; form: number }) {
  const [presets] = [usePresets()];
  return <div data-form style={{ width: form, margin: '0 auto' }}>
    <div className="mc-compose" data-draft-compose><DraftStrip fallbackName="Untitled job" discardScope="saved-draft" onDiscard={() => {}} stages={<StageStrip compact stage="draft" composing={false} reversible onSelect={() => {}} />} /></div>
    <Composer projects={[project]} presets={presets.jobs} rolePresets={presets.roles} catalogs={catalogs} connections={connections} jobs={[job]} seed={null as never} draft={job} onCreate={() => {}} />
  </div>;
}

/** Everything the page draws stays inside it, and every control inside its card with its words whole. */
function measure() {
  const form = $('[data-form]')!, edge = form.getBoundingClientRect(), outside: string[] = [], clipped: string[] = [];
  const name = (e: Element) => `${e.tagName.toLowerCase()}.${String((e as HTMLElement).className).split(' ')[0]} "${(e.textContent || (e as HTMLInputElement).value || e.getAttribute('aria-label') || '').trim().slice(0, 30)}"`;
  const scrolls = (e: Element) => { for (let p = e.parentElement; p && p !== form; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') return true; return false; };
  for (const e of form.querySelectorAll('*')) {
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height || e.closest('svg') !== null && e.tagName !== 'svg' || scrolls(e)) continue;
    if (r.right > edge.right + 1 || r.left < edge.left - 1) outside.push(`${name(e)} ${Math.round(r.left - edge.left)}..${Math.round(r.right - edge.left)} of ${Math.round(edge.width)}`);
  }
  for (const e of form.querySelectorAll<HTMLElement>('button, input:not([type=hidden]), textarea, .ui-badge, .ui-stat-value, .hnj-seat, .src-chip')) {
    const r = e.getBoundingClientRect(); if (!r.width) continue;
    const card = e.parentElement!.closest('.ui-surface');
    if (card) { const c = card.getBoundingClientRect(); if (r.left < c.left - 1 || r.right > c.right + 1) clipped.push(`${name(e)} leaves its card by ${Math.round(Math.max(c.left - r.left, r.right - c.right))}`); }
    /* A field scrolls its own text; a title or chip with an ellipsis says so. */
    if (!['INPUT', 'TEXTAREA'].includes(e.tagName) && !e.matches('.src-chip') && e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0) clipped.push(`${name(e)} cuts its own words (${e.scrollWidth} in ${e.clientWidth})`);
  }
  const lefts = new Set([...form.querySelectorAll('[data-draft-column]')].map(c => Math.round(c.getBoundingClientRect().left)));
  const page = $('.hnj')!;
  return { columns: lefts.size, page: Math.round(page.getBoundingClientRect().width), overflow: page.scrollWidth - page.clientWidth, formOverflow: form.scrollWidth - form.clientWidth, outside: outside.slice(0, 12), clipped: [...new Set(clipped)].slice(0, 12) };
}

/** The readout pill's width for every focus, energy and frame rate. */
function hud() {
  const box = document.createElement('div');
  box.innerHTML = `<div class="tai-panel" data-taui="stage" style="position:relative;width:900px;height:300px"><div class="taui-stage" style="position:relative;width:900px;height:300px"><div class="taui-hud-slot"><div class="taui-readout-dock" data-taui-readout-dock="closed"><dl class="tai-hud">
    <div data-hud="quality"><dt>Quality</dt><dd>high · auto</dd></div><div data-hud="fps"><dt>Frame rate</dt><dd></dd></div><div data-hud="energy"><dt>Energy</dt><dd></dd></div><div data-hud="focus"><dt>Focus</dt><dd></dd></div><div data-hud="bloom"><dt>Bloom</dt><dd>on</dd></div></dl></div></div></div></div>`;
  document.body.append(box);
  const pill = box.querySelector<HTMLElement>('.tai-hud')!, set = (k: string, v: string) => { pill.querySelector(`[data-hud="${k}"] dd`)!.textContent = v; };
  const widths: Array<{ at: string; width: number; height: number }> = [];
  for (const focus of ['Rest', 'hub', 'collaborate']) for (const energy of ['0.07', '1.00']) for (const fps of ['9', '60', '120']) {
    set('focus', focus); set('energy', energy); set('fps', `${fps} fps`);
    const r = pill.getBoundingClientRect(); widths.push({ at: `${focus} ${energy} ${fps}`, width: Math.round(r.width * 10) / 10, height: Math.round(r.height) });
  }
  box.remove();
  return widths;
}

let root: ReturnType<typeof createRoot> | null = null;
async function run(form: number) {
  await ensureJobsLoaded(); await ensurePresetsLoaded();
  const out: Record<string, unknown> = {};
  for (const kind of ['project', 'audio', 'team'] as const) {
    root?.unmount(); root = createRoot($('#root')!);
    const job = draft(kind); setJobs([job]);
    flushSync(() => root!.render(<Page key={kind} job={job} form={form} />));
    await until(() => $('[data-draft-ready]') && $('[data-new-job]'), `${kind}: the page and its strip`);
    if (kind === 'project') { await until(() => $('[data-full-send]') && $('[data-crew-seats] [data-seat]'), 'the crew'); flushSync(() => $<HTMLButtonElement>('[data-full-send]')!.click()); await until(() => $('[data-full-send-arm]'), 'the Full Send confirm'); }
    if (kind === 'audio') await until(() => document.querySelector('.audio-wave-bar'), 'the waveform');
    if (kind === 'team') await until(() => $('[data-team-kept]'), 'the kept team');
    await wait(60);
    out[kind] = measure();
    if (kind !== 'project') continue;
    (window as unknown as { njShot?: boolean }).njShot = true;
  }
  return { ...out, hud: hud(), scheme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light', ink: getComputedStyle($('.hnj')!).color };
}
(window as unknown as { njLayout: unknown }).njLayout = { run };
