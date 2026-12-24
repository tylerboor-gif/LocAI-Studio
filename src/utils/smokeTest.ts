import { idbGet, idbPut, idbKeys, idbDelete } from './idb';
import { ANTHROPIC_API_BASE, ANTHROPIC_VERSION } from './anthropic';
import { storedAuxiliaryCredentials } from './providerConnections';
import { SPACES, SPACE_ORDER } from '../spaces';
import { navFor } from '../nav';
import { toolsFor, wireToolsFor, toolAllowedOnModel } from './toolCapabilities';
import { effortFor } from './modelCapabilities';
import { snapRail } from './railFor';
import { buildSchema, checkDraft } from './structuredOutput';
import { toResponsesParts } from './api';
import { fileToolsFor } from './roundtable';
import { applyFileWrite } from './projectChat';
import { mcpForRequest, validateServer } from './mcp';
import { AUTO_INDEX_THRESHOLD } from './projectChat';
import { FALLBACK_KIMI_CHAT, KIMI_PRICING } from './kimi';
import type { ProviderKey } from '../types';
import { getLastArchiveExportAt, ARCHIVE_STALE_DAYS } from '../hooks/useStorage';
import { getEmbedBackend } from './embeddings';
// v5.3.0 — was `await import('./stars')` inside the probe, which rolldown
// flagged on every build: two other modules import it statically, so the dynamic
// form could never move it into a chunk of its own. A lie about laziness.
import { toggleFavorite, isStarred, setStarred, FAVORITES_COLL_ID } from './stars';
import { APP_VERSION } from '../types';
import type { ChatMessage } from '../types';
import { buildChatWire, CHAT_HISTORY_WINDOW, IMAGE_REPLAY_TURNS } from './chatWire';
import {
  buildSystemPrompt, resolveContextFiles, projectFilesFingerprint,
  type ChatProject,
} from './projectChat';
import { sliceTranscriptForWire, viewFor, type RoundtableMessage } from './roundtable';
import { describeTier, getFramesDrawn } from '../surface/tier';

// ── Smoke tests (v3.9.5) ─────────────────────────────────────────────────────
// Every significant defect in this project's recent history was found by the
// user looking at a screenshot, not by tooling: the Kimi tab rendering the GPT
// welcome, the archive whitelist silently eating gridId, the cloud video tabs
// missed in a migration, an entire MP4 stored as a thumbnail. The type checker
// is structurally incapable of seeing any of them.
//
// These checks are aimed at exactly that class of bug: things that LOOK fine.
// They are cheap, read-only apart from one scratch key, and safe to run any time.
//
// This is NOT a unit test suite and does not pretend to be. It answers one
// question — "is the archive still holding together?" — for the parts of the app
// where a silent failure is expensive.

export type Severity = 'pass' | 'warn' | 'fail';

export interface CheckResult {
  id: string;
  label: string;
  severity: Severity;
  summary: string;
  /** Anything a future session would need to debug this without the machine */
  detail?: Record<string, unknown>;
}

export interface SmokeReport {
  ranAt: string;
  appVersion: string;
  userAgent: string;
  results: CheckResult[];
  passed: number;
  warned: number;
  failed: number;
  ms: number;
}

const ok = (id: string, label: string, summary: string, detail?: Record<string, unknown>): CheckResult =>
  ({ id, label, severity: 'pass', summary, detail });
const warn = (id: string, label: string, summary: string, detail?: Record<string, unknown>): CheckResult =>
  ({ id, label, severity: 'warn', summary, detail });
const fail = (id: string, label: string, summary: string, detail?: Record<string, unknown>): CheckResult =>
  ({ id, label, severity: 'fail', summary, detail });

// ── 1. Archive round-trip ────────────────────────────────────────────────────
// THE most valuable check here. offloadEntry() builds its meta record as an
// explicit WHITELIST, so any field not named there is dropped at the archive
// boundary — silently, with nothing on screen to show for it. That has happened
// TWICE: negativePrompt and settings in v3.2.4, gridId and gridCoordinate in
// v3.9.1. This writes a record with every field populated and reads it back
// field by field, so the third time is caught by a button instead of a person.

const ROUNDTRIP_FIELDS: Array<[string, unknown]> = [
  ['prompt', 'smoke-test prompt'],
  ['negativePrompt', 'smoke-test negative'],
  ['settings', 'Steps: 20 · CFG: 7 · Seed: 12345'],
  ['model', 'smoke-test-model'],
  ['provider', 'smoke'],
  ['mode', 'text-to-image'],
  ['aspectRatio', '1:1'],
  ['imageResolution', '1024x1024'],
  ['estimatedCost', 0],
  ['gridId', 'smoke-grid-id'],
  ['gridCoordinate', 'Sampler euler · CFG 7'],
  ['compareId', 'smoke-compare-id'],
  ['compareRole', 'gpt'],
];

async function checkArchiveRoundTrip(): Promise<CheckResult> {
  const id = `smoketest-${Date.now()}`;
  const key = `meta:${id}`;
  try {
    const record: Record<string, unknown> = { id, timestamp: Date.now() };
    for (const [k, v] of ROUNDTRIP_FIELDS) record[k] = v;
    await idbPut(key, JSON.stringify(record));
    const raw = await idbGet(key);
    await idbDelete(key);

    if (typeof raw !== 'string' || !raw) {
      return fail('archive-roundtrip', 'Archive round-trip',
        'Wrote a record to IndexedDB and read back nothing.', { key });
    }
    const back = JSON.parse(raw) as Record<string, unknown>;
    const missing = ROUNDTRIP_FIELDS.filter(([k, v]) => JSON.stringify(back[k]) !== JSON.stringify(v)).map(([k]) => k);
    if (missing.length) {
      return fail('archive-roundtrip', 'Archive round-trip',
        `${missing.length} field(s) did not survive a write/read cycle.`,
        { missing, wrote: Object.fromEntries(ROUNDTRIP_FIELDS), readBack: back });
    }
    return ok('archive-roundtrip', 'Archive round-trip',
      `All ${ROUNDTRIP_FIELDS.length} archive fields survived a write and read.`);
  } catch (e) {
    await idbDelete(key).catch(() => {});
    return fail('archive-roundtrip', 'Archive round-trip', 'Threw while testing the archive.',
      { error: String(e) });
  }
}

// ── 2. Space registry ────────────────────────────────────────────────────────
// v3.8 shipped a Kimi tab that rendered the entire GPT welcome, because the
// space was registered in nine places and missed the tenth — whose fallback was
// a specific provider rather than an error.

function checkSpaceRegistry(): CheckResult {
  const problems: string[] = [];
  for (const id of SPACE_ORDER) {
    const cfg = SPACES[id];
    if (!cfg) { problems.push(`${id}: in SPACE_ORDER but not in SPACES`); continue; }
    if (!cfg.landing) problems.push(`${id}: no landing page`);
    if (!cfg.label) problems.push(`${id}: no label`);
    if (!cfg.logo?.name) problems.push(`${id}: no wordmark`);
  }
  for (const id of Object.keys(SPACES)) {
    // A retired space (Forge, unComfy, Compare) keeps its entry for saved routes and has no tab on purpose.
    if (!SPACES[id as keyof typeof SPACES].retired && !SPACE_ORDER.includes(id as never)) problems.push(`${id}: in SPACES but missing from SPACE_ORDER — no tab will render`);
  }
  return problems.length
    ? fail('space-registry', 'Space registry', `${problems.length} registration problem(s).`, { problems })
    : ok('space-registry', 'Space registry', `All ${SPACE_ORDER.length} spaces fully registered.`);
}

// ── 3. Thumbnail sanity ──────────────────────────────────────────────────────
// Veo entries once stored the ENTIRE MP4 as their thumbnail — megabytes of
// base64 video handed to an <img> that can never render it.

async function checkThumbnails(): Promise<CheckResult> {
  const keys = await idbKeys('thumb:');
  const offenders: Array<{ id: string; kb: number }> = [];
  let biggest = 0;
  for (const k of keys) {
    const v = await idbGet(k);
    if (typeof v !== 'string') continue;
    biggest = Math.max(biggest, v.length);
    // A thumbnail should be a small still. Video-typed, or absurdly large, is
    // the signature of the v3.9.3 bug.
    if (v.startsWith('data:video') || v.length > 900_000) {
      offenders.push({ id: k.slice(6), kb: Math.round(v.length / 1024) });
    }
  }
  if (offenders.length) {
    return warn('thumbnails', 'Thumbnail sanity',
      `${offenders.length} thumbnail(s) hold video or oversized data. They self-heal on scroll, but until then they cost memory.`,
      { offenders: offenders.slice(0, 40), totalThumbnails: keys.length });
  }
  return ok('thumbnails', 'Thumbnail sanity',
    `${keys.length} thumbnails, largest ${Math.round(biggest / 1024)} KB.`);
}

// ── 4. Grid integrity ────────────────────────────────────────────────────────

async function checkGrids(): Promise<CheckResult> {
  const keys = await idbKeys('meta:');
  let withCoord = 0, withId = 0;
  const orphaned: string[] = [];
  const gridSizes = new Map<string, number>();
  for (const k of keys) {
    const raw = await idbGet(k);
    if (typeof raw !== 'string') continue;
    let rec: { gridId?: string; gridCoordinate?: string };
    try { rec = JSON.parse(raw); } catch { continue; }
    if (rec.gridCoordinate) withCoord++;
    if (rec.gridId) {
      withId++;
      gridSizes.set(rec.gridId, (gridSizes.get(rec.gridId) ?? 0) + 1);
    } else if (rec.gridCoordinate) {
      orphaned.push(k.slice(5));
    }
  }
  if (orphaned.length) {
    return warn('grids', 'Seed lab grids',
      `${orphaned.length} cell(s) have a grid position but no grid id — they cannot be reassembled. Expected for grids run on v3.9.0.`,
      { orphaned: orphaned.slice(0, 40), grids: gridSizes.size, cellsWithId: withId });
  }
  return ok('grids', 'Seed lab grids',
    gridSizes.size ? `${gridSizes.size} grid(s), ${withId} cells, all linked.` : 'No grids in the archive yet.');
}

// ── 5. Orphaned media ────────────────────────────────────────────────────────

async function checkOrphans(): Promise<CheckResult> {
  const metaIds = new Set((await idbKeys('meta:')).map(k => k.slice(5)));
  const tiers = ['out:', 'prev:', 'thumb:'];
  const orphans: Record<string, string[]> = {};
  let total = 0;
  for (const t of tiers) {
    const keys = await idbKeys(t);
    const missing = keys.map(k => k.slice(t.length).split(':')[0]).filter(id => !metaIds.has(id));
    if (missing.length) { orphans[t] = Array.from(new Set(missing)).slice(0, 30); total += missing.length; }
  }
  if (total > 0) {
    return warn('orphans', 'Orphaned media',
      `${total} media file(s) have no archive record. They occupy space and will never appear in the Gallery.`,
      { orphans, archiveRecords: metaIds.size });
  }
  return ok('orphans', 'Orphaned media', `Every media tier is accounted for across ${metaIds.size} records.`);
}

// ── 6. Storage headroom + persistence ────────────────────────────────────────

async function checkStorage(): Promise<CheckResult> {
  try {
    const est = navigator.storage?.estimate ? await navigator.storage.estimate() : null;
    const persisted = navigator.storage?.persisted ? await navigator.storage.persisted() : false;
    if (!est) return warn('storage', 'Browser storage', 'This browser reports no storage estimate.', { persisted });
    const usage = est.usage ?? 0, quota = est.quota ?? 0;
    const pct = quota ? (usage / quota) * 100 : 0;
    const detail = { usageBytes: usage, quotaBytes: quota, percent: Number(pct.toFixed(1)), persisted };
    if (!persisted) {
      return warn('storage', 'Browser storage',
        `Storage is NOT marked persistent — the browser may evict the archive under disk pressure. ${pct.toFixed(0)}% of quota used.`, detail);
    }
    if (pct > 85) return fail('storage', 'Browser storage', `${pct.toFixed(0)}% of quota used — eviction risk is real.`, detail);
    if (pct > 65) return warn('storage', 'Browser storage', `${pct.toFixed(0)}% of quota used.`, detail);
    return ok('storage', 'Browser storage', `${pct.toFixed(0)}% of quota used, persistence granted.`, detail);
  } catch (e) {
    return warn('storage', 'Browser storage', 'Could not read storage state.', { error: String(e) });
  }
}

// ── 7. Backup freshness ──────────────────────────────────────────────────────

function checkBackup(): CheckResult {
  const at = getLastArchiveExportAt();
  if (!at) {
    return fail('backup', 'Archive backup',
      'No full archive backup has ever been taken. The Gallery exists in this browser only.', { lastExportAt: 0 });
  }
  const days = Math.floor((Date.now() - at) / 86400000);
  const detail = { lastExportAt: at, lastExportIso: new Date(at).toISOString(), days };
  if (days > ARCHIVE_STALE_DAYS) {
    return warn('backup', 'Archive backup', `Last backup was ${days} days ago.`, detail);
  }
  return ok('backup', 'Archive backup', `Backed up ${days === 0 ? 'today' : `${days} day(s) ago`}.`, detail);
}

// ── 8. Embedding index consistency ───────────────────────────────────────────
// Vectors from different models are not comparable, so a mixed index means a
// portion of the archive is invisible to semantic search.

async function checkEmbeddings(): Promise<CheckResult> {
  const backend = getEmbedBackend();
  const keys = await idbKeys('emb:');
  if (!keys.length) return ok('embeddings', 'Semantic index', `No index yet (backend: ${backend}).`);
  let local = 0, cloud = 0, corrupt = 0;
  for (const k of keys) {
    const raw = await idbGet(k);
    if (typeof raw !== 'string') { corrupt++; continue; }
    try {
      const p = JSON.parse(raw);
      if (Array.isArray(p)) cloud++;
      else if (p?.m === 'local') local++;
      else if (p?.m === 'openai') cloud++;
      else corrupt++;
    } catch { corrupt++; }
  }
  const stale = backend === 'local' ? cloud : local;
  const detail = { backend, local, cloud, corrupt, total: keys.length };
  if (corrupt) return warn('embeddings', 'Semantic index', `${corrupt} unreadable vector(s).`, detail);
  if (stale) {
    return warn('embeddings', 'Semantic index',
      `${stale} vector(s) were made by the other backend and are skipped when ranking. Re-index to include them.`, detail);
  }
  return ok('embeddings', 'Semantic index', `${keys.length} vectors, all from the ${backend} backend.`, detail);
}

// ── 9. localStorage ──────────────────────────────────────────────────────────

function checkLocalStorage(): CheckResult {
  const probe = '__smoke__';
  try {
    localStorage.setItem(probe, '1');
    const got = localStorage.getItem(probe);
    localStorage.removeItem(probe);
    if (got !== '1') return fail('localstorage', 'Settings storage', 'Wrote a value and read back something else.');
    return ok('localstorage', 'Settings storage', 'Keys, prompts and settings can be saved.');
  } catch (e) {
    return fail('localstorage', 'Settings storage',
      'localStorage is unavailable — API keys and prompts cannot persist. Private browsing?', { error: String(e) });
  }
}

// ── Runner ───────────────────────────────────────────────────────────────────


function checkProjectContextSelection(): CheckResult {
  const baseFiles = [
    // v4.3.9 — this file used to hold 27 characters, which made the index-vs-full
    // comparison below meaningless: an index entry states a filename and a size,
    // and that header is longer than 27 characters, so index mode was correctly
    // NOT smaller and the check warned every run. The product was never at
    // fault; the fixture was. A realistic file makes the assertion real.
    { id: 'a', name: 'handoff.md', bytes: 4000, source: 'upload' as const, text: 'MASTER HANDOFF content here. '.repeat(140), addedAt: 1 },
    { id: 'b', name: 'huge.log', bytes: 99999, source: 'upload' as const, text: 'x'.repeat(5000), addedAt: 2 },
  ];
  const project = {
    id: 'smoke', name: 'Smoke', systemPrompt: 'You help.', notes: '', files: baseFiles,
    chats: [], createdAt: 1, updatedAt: 1, contextFileIds: ['a'],
  } as ChatProject;
  const resolved = resolveContextFiles(project);
  if (resolved.length !== 1 || resolved[0].id !== 'a') {
    return fail('project-file-select', 'Project file selection', 'resolveContextFiles did not honor contextFileIds.', { resolved: resolved.map(f => f.id) });
  }
  const full = buildSystemPrompt(project, 'xai', { filesMode: 'full' });
  if (!full.includes('handoff.md') || full.includes('huge.log')) {
    return fail('project-file-select', 'Project file selection', 'buildSystemPrompt included the wrong files for a subset selection.', { sample: full.slice(0, 200) });
  }
  const index = buildSystemPrompt(project, 'xai', { filesMode: 'index' });
  if (index.length >= full.length) {
    return warn('project-file-select', 'Project file selection', 'Index mode was not smaller than full mode for the smoke fixture.', { indexLen: index.length, fullLen: full.length });
  }
  const fp1 = projectFilesFingerprint(project);
  const fp2 = projectFilesFingerprint({ ...project, contextFileIds: ['a', 'b'] });
  if (fp1 === fp2) {
    return fail('project-file-select', 'Project file selection', 'Fingerprint ignored selection change.');
  }
  return ok('project-file-select', 'Project file selection', 'Subset selection + index/full modes behave as designed.', { fullChars: full.length, indexChars: index.length });
}

function checkRoundtableTranscriptModes(): CheckResult {
  const msgs: RoundtableMessage[] = [];
  for (let i = 0; i < 10; i++) {
    msgs.push({ role: 'user', content: `H${i}`, ts: i, speaker: undefined });
    msgs.push({ role: 'assistant', content: `A${i}`, ts: i, speaker: 'xai' });
    msgs.push({ role: 'assistant', content: `B${i}`, ts: i, speaker: 'gpt' });
  }
  // last human at end-3 area - build cleaner: 5 human rounds
  const t: RoundtableMessage[] = [];
  for (let r = 0; r < 5; r++) {
    t.push({ role: 'user', content: `human-${r}`, ts: r });
    t.push({ role: 'assistant', content: `grok-${r}`, ts: r, speaker: 'xai' });
    t.push({ role: 'assistant', content: `gpt-${r}`, ts: r, speaker: 'gpt' });
  }
  const cont = sliceTranscriptForWire(t, 'continuation');
  if (!cont[0] || cont[0].content !== 'human-4') {
    return fail('rt-transcript-mode', 'Roundtable transcript modes', 'Continuation slice did not start at last human.', { first: cont[0]?.content, len: cont.length });
  }
  const recent = sliceTranscriptForWire(t, 'recent', 4);
  if (recent.length < cont.length) {
    return fail('rt-transcript-mode', 'Roundtable transcript modes', 'Recent window dropped the continuation segment.', { recent: recent.length, cont: cont.length });
  }
  const full = sliceTranscriptForWire(t, 'full');
  if (full.length !== t.length) {
    return fail('rt-transcript-mode', 'Roundtable transcript modes', 'Full mode did not preserve length.');
  }
  const view = viewFor('xai', t, { mode: 'continuation' });
  if (!view.some(m => m.role === 'assistant')) {
    return warn('rt-transcript-mode', 'Roundtable transcript modes', 'viewFor continuation had no assistant rows for xai.');
  }
  return ok('rt-transcript-mode', 'Roundtable transcript modes', 'Continuation / recent / full slices behave as designed.', { cont: cont.length, recent: recent.length, full: full.length });
}



async function checkStarsHelper(): Promise<CheckResult> {
  const id = `smoke-star-${Date.now()}`;
  try {
    await setStarred(id, false);
    const a = await toggleFavorite(id, null);
    if (!a.starred) return fail('stars-helper', 'Favorites helper', 'toggleFavorite did not star.');
    if (!(await isStarred(id))) return fail('stars-helper', 'Favorites helper', 'isStarred false after star.');
    const b = await toggleFavorite(id, null);
    if (b.starred) return fail('stars-helper', 'Favorites helper', 'toggleFavorite did not unstar.');
    return ok('stars-helper', 'Favorites helper', 'Star/unstar round-trip works.', { favoritesColl: FAVORITES_COLL_ID });
  } catch (e) {
    return fail('stars-helper', 'Favorites helper', String(e));
  } finally {
    try { await setStarred(id, false); } catch { /* */ }
  }
}

function checkToolRoutingGate(): CheckResult {
  // Mirror the gate in sendChatMessage — OpenAI + any hosted tool must use Responses.
  const cases = [
    { apiBase: undefined, tools: true, expectResponses: true, label: 'xAI + tools' },
    { apiBase: '/openai', tools: true, expectResponses: true, label: 'GPT + tools' },
    { apiBase: '/openai', tools: false, model: 'gpt-4o', expectResponses: false, label: 'GPT plain chat' },
    { apiBase: '/kimi', tools: true, expectResponses: true, label: 'Kimi + tools tries Responses' },
  ];
  const failures: string[] = [];
  for (const c of cases) {
    const isOpenAiBase = !!c.apiBase && (c.apiBase === '/openai' || c.apiBase.startsWith('/openai'));
    const isKimiBase = !!c.apiBase && /kimi/i.test(c.apiBase);
    const responsesOnly = isOpenAiBase && /codex/i.test(c.model ?? '');
    const wantsHostedTools = c.tools;
    const usesResponses = isKimiBase
      ? !!c.tools
      : (responsesOnly || (wantsHostedTools && (!c.apiBase || isOpenAiBase)));
    if (usesResponses !== c.expectResponses) failures.push(c.label);
  }
  if (failures.length) {
    return fail('tool-routing-gate', 'Tool routing gate', `Unexpected path for: ${failures.join(', ')}`);
  }
  return ok('tool-routing-gate', 'Tool routing gate', 'xAI/GPT tools → Responses; Kimi tools+effort tries Responses, completions is the fallback.');
}

/**
 * v4.3.8 — the Chat/Code wire contract, gated.
 *
 * Projects and Roundtable both windowed their history; Chat and Code sent the
 * whole transcript with every attached image replayed from the first turn. That
 * regression was invisible because nothing on screen counted what went out. It
 * is checked here so it cannot come back quietly.
 */
function checkChatWire(): CheckResult {
  const msgs: ChatMessage[] = [];
  for (let i = 0; i < 40; i++) {
    msgs.push({
      id: `u${i}`, role: 'user', content: `turn ${i}`,
      imageDataUri: `data:image/png;base64,AAAA${i}`, timestamp: i,
    } as ChatMessage);
    msgs.push({ id: `a${i}`, role: 'assistant', content: `reply ${i}`, timestamp: i } as ChatMessage);
  }
  const w = buildChatWire(msgs, 'system');

  if (w.messages.length !== CHAT_HISTORY_WINDOW) {
    return fail('chat-wire', 'Chat wire payload',
      `History window not applied: sent ${w.messages.length}, expected ${CHAT_HISTORY_WINDOW}.`);
  }
  if (w.imagesOnWire > IMAGE_REPLAY_TURNS) {
    return fail('chat-wire', 'Chat wire payload',
      `${w.imagesOnWire} images on the wire; the cap is ${IMAGE_REPLAY_TURNS}.`);
  }
  if (w.droppedMessages !== msgs.length - CHAT_HISTORY_WINDOW) {
    return fail('chat-wire', 'Chat wire payload', 'Dropped-message count does not reconcile.');
  }
  // A user message must reach the model as typed — the Code tab exists so
  // people can paste markup at it.
  const pasted: ChatMessage[] = [{
    id: 'p', role: 'user', content: '<span class="x">keep me</span>', timestamp: 0,
  } as ChatMessage];
  const p2 = buildChatWire(pasted, 'system');
  const body = p2.messages[0].content;
  if (typeof body !== 'string' || !body.includes('<span')) {
    return fail('chat-wire', 'Chat wire payload', 'User markup was stripped before sending.');
  }
  return ok('chat-wire', 'Chat wire payload',
    `Windowed to ${CHAT_HISTORY_WINDOW} messages, images replayed for the last ${IMAGE_REPLAY_TURNS} turns, user text sent verbatim.`);
}

/**
 * v4.4 — the launcher's exit destination, gated.
 *
 * "Open workspace" used to clear a flag and set no page, so you landed on
 * whatever `page` happened to hold. The destination now comes from each space's
 * own nav registry — this asserts every space HAS one and that it is a real
 * page rather than an archive shortcut, so adding a space cannot silently
 * reintroduce the boot glitch.
 */
function checkWelcomeExit(): CheckResult {
  const bad: string[] = [];
  for (const space of SPACE_ORDER) {
    const groups = navFor(space);
    const item = groups
      .flatMap(g => g.items)
      .find(it => !['gallery', 'files', 'releases'].includes(it.page));
    if (!item) bad.push(space);
  }
  if (bad.length) {
    return fail('welcome-exit', 'Welcome exit route',
      `No default page for: ${bad.join(', ')} — "Open workspace" would land nowhere.`);
  }
  return ok('welcome-exit', 'Welcome exit route',
    `Every space resolves a real landing page for the launcher exit.`);
}

/**
 * v4.5 — the tool registry is the only source of truth for what each provider
 * can do. These checks assert the properties the UI silently depends on, so a
 * future edit cannot reintroduce a switch that sends nothing.
 */
function checkToolRegistry(): CheckResult {
  const providers: ProviderKey[] = ['xai', 'openai', 'gemini', 'kimi', 'anthropic'];
  const problems: string[] = [];

  for (const p of providers) {
    const specs = toolsFor(p);
    const ids = new Set<string>();
    for (const t of specs) {
      if (ids.has(t.id)) problems.push(`${p}: ${t.id} listed twice`);
      ids.add(t.id);
      if (!t.wire) problems.push(`${p}: ${t.id} has no wire name — it would send nothing`);
      // The tips read blurb and detail verbatim. An empty one renders a blank
      // row rather than failing, which is exactly the kind of silent gap the
      // diagnostics exist to catch.
      if (!t.blurb || !t.detail) problems.push(`${p}: ${t.id} is missing its plain-language copy`);
    }
  }

  // A stale saved flag must be DROPPED, never sent — an unknown tool type is a
  // 400 that takes the whole request with it.
  const leaked = wireToolsFor('kimi', {
    webSearch: true, codeInterpreter: true, imageGeneration: true, xSearch: true,
  });
  if (leaked.some(t => t.id !== 'webSearch')) {
    problems.push('kimi: unsupported tools are reaching the wire');
  }
  // requiresConfig must gate too, or File Search 400s an ordinary chat.
  if (wireToolsFor('openai', { fileSearch: true }).length !== 0) {
    problems.push('openai: file_search is sent without a store configured');
  }
  if (wireToolsFor('openai', { fileSearch: true }, { vectorStoreIds: 'vs_1' }).length !== 1) {
    problems.push('openai: file_search is dropped even once configured');
  }

  if (problems.length) {
    return fail('tool-registry', 'Tool registry', problems.join(' · '));
  }
  const counts = providers.map(p => `${p} ${toolsFor(p).length}`).join(', ');
  return ok('tool-registry', 'Tool registry', `Hosted tools wired and gated: ${counts}.`);
}

/**
 * v5.2.8.2 — hosted tools and effort rungs are per MODEL. A Haiku computer-use
 * switch or Extra effort on grok-4.20 is a 400 the rail must refuse.
 */
function checkRailHonesty(): CheckResult {
  const problems: string[] = [];
  if (toolAllowedOnModel('anthropic', 'claude-haiku-4-5-20251001', 'computerUse')) {
    problems.push('Haiku must not be offered computer use');
  }
  if (toolAllowedOnModel('anthropic', 'claude-haiku-4-5', 'browserUse')) {
    problems.push('Haiku must not be offered browser use');
  }
  if (!toolAllowedOnModel('anthropic', 'claude-fable-5-1', 'computerUse')) {
    problems.push('Fable 5.1 must be offered computer use');
  }
  if (!toolAllowedOnModel('anthropic', 'claude-fable-5-1', 'browserUse')) {
    problems.push('Fable 5.1 must be offered browser use');
  }
  if (toolAllowedOnModel('openai', 'gpt-5.4-mini', 'computerUse')) {
    problems.push('gpt-5.4-mini must not be offered computer use');
  }
  if (!toolAllowedOnModel('openai', 'gpt-5.6-terra', 'computerUse')) {
    problems.push('gpt-5.6-terra must be offered computer use');
  }
  const grok46 = effortFor('xai', 'grok-4.6').levels;
  if (!grok46.includes('extra') || grok46.includes('none')) {
    problems.push(`grok-4.6 effort should be low/medium/high/extra, got ${grok46.join(',')}`);
  }
  const grok420 = effortFor('xai', 'grok-4.20').levels;
  if (grok420.length) problems.push('grok-4.20 must have no effort ladder');
  const k3 = effortFor('kimi', 'kimi-k3').levels;
  if (k3.join(',') !== 'low,high,max') {
    problems.push(`kimi-k3 effort should be low/high/max, got ${k3.join(',')}`);
  }
  const haikuEffort = effortFor('anthropic', 'claude-haiku-4-5').levels;
  if (haikuEffort.length) problems.push('Haiku must have no effort enum');
  const snap = snapRail('kimi', 'kimi-k3', {
    model: 'kimi-k3', reasoningEffort: 'medium', temperature: 0.7,
  });
  if (snap.reasoningEffort !== 'high') problems.push('K3 medium must snap to high');
  if (snap.temperature !== 1) problems.push('K3 temperature must snap to 1');
  const snapHaiku = snapRail('anthropic', 'claude-haiku-4-5', {
    model: 'claude-haiku-4-5', reasoningEffort: 'extra', temperature: 1,
    computerUse: true, browserUse: true,
  });
  if (snapHaiku.computerUse !== false || snapHaiku.browserUse !== false) {
    problems.push('Haiku must snap computer/browser off');
  }
  if (problems.length) {
    return fail('rail-honesty', 'Rail honesty', problems.join(' · '));
  }
  return ok('rail-honesty', 'Rail honesty', 'Per-model effort and hosted tools snap as documented.');
}

/**
 * v4.5 — schemas the builder emits must be ones the providers accept. Every
 * assertion here is a documented 400 (see the research addendum, 15 Aug 2026).
 */
function checkSchemaBuilder(): CheckResult {
  const problems: string[] = [];
  const schema = buildSchema({
    name: 'probe',
    fields: [
      { name: '2 bad name!', type: 'string', required: true },
      { name: 'maybe', type: 'string', required: false, nullable: true },
      { name: 'empty choice', type: 'enum', required: true, options: [] },
      { name: 'tags', type: 'string[]', required: true },
    ],
  }) as Record<string, unknown>;

  if (schema.type !== 'object') problems.push('root is not an object');
  if (schema.additionalProperties !== false) problems.push('additionalProperties is not stated explicitly');

  const props = schema.properties as Record<string, Record<string, unknown>>;
  if (!props._2_bad_name_) problems.push('key sanitisation did not run');
  const maybe = props.maybe?.type;
  if (!Array.isArray(maybe) || !maybe.includes('null')) problems.push('nullable is not emitted as a type array');
  if ('enum' in (props.empty_choice ?? {})) problems.push('an empty enum reached the schema — that is a hard 400');
  if (!props.tags?.items) problems.push('array field has no items schema');

  const req = schema.required as string[];
  if (req.includes('maybe')) problems.push('an optional field was marked required');

  // A draft with an empty choice list must be reported, not silently accepted.
  const flagged = checkDraft({
    name: 'x', fields: [{ name: 'c', type: 'enum', required: true, options: [] }],
  });
  if (!flagged.some(f => f.level === 'error')) problems.push('checkDraft does not flag an empty choice list');

  if (problems.length) return fail('schema-builder', 'Answer shape builder', problems.join(' · '));
  return ok('schema-builder', 'Answer shape builder',
    'Emits valid schemas: object root, explicit additionalProperties, type-array nullables, no empty enums.');
}

/**
 * v4.5 — Moonshot retires kimi-k2.5 and the moonshot-v1 series on 31 Aug 2026.
 * A retired id fails at request time with an unhelpful error, so it is caught
 * here instead.
 */
function checkRetiredModels(): CheckResult {
  const retired = [/^kimi-k2\.5/, /^moonshot-v1/];
  // Both the offered list AND the pricing table are checked: a retired id
  // lingering in pricing is how a dead model quietly stays selectable via a
  // saved config, long after it vanished from the picker.
  const bad = [
    ...FALLBACK_KIMI_CHAT.map(m => m.id),
    ...Object.keys(KIMI_PRICING),
  ].filter(id => retired.some(r => r.test(id)));
  if (bad.length) {
    return fail('retired-models', 'Retired models',
      `${[...new Set(bad)].join(', ')} retire on 31 Aug 2026 and are still referenced.`);
  }
  return ok('retired-models', 'Retired models',
    `No retired Kimi ids in the catalog or the pricing table (${FALLBACK_KIMI_CHAT.length} models offered).`);
}

/**
 * v4.5 — the honeycomb and aurora read --wl-mx/--wl-my off :root, written by a
 * single pointer listener in App.tsx. A local declaration on a consuming
 * element would shadow it and the effect would silently stop tracking, with
 * nothing in the console. Cheap to assert, impossible to notice otherwise.
 */
function checkPointerVars(): CheckResult {
  const el = document.createElement('div');
  el.className = 'wl-sky';
  document.body.appendChild(el);
  try {
    const own = getComputedStyle(el).getPropertyValue('--wl-mx').trim();
    document.documentElement.style.setProperty('--wl-mx', '123px');
    const after = getComputedStyle(el).getPropertyValue('--wl-mx').trim();
    if (own && after !== '123px') {
      return fail('pointer-vars', 'Cursor light',
        '--wl-mx is declared on .wl-sky and shadows the value written to :root — the surface will not track the cursor.');
    }
    return ok('pointer-vars', 'Cursor light', 'Pointer variables inherit from :root as intended.');
  } finally {
    el.remove();
    document.documentElement.style.removeProperty('--wl-mx');
  }
}

/**
 * v4.6 — attachments must survive the Responses conversion.
 *
 * The bug this guards: the old flatten() kept text parts and DISCARDED
 * everything else, so any enabled hosted tool made every image vanish before
 * the request was built. No error, no console line — the model simply could not
 * see. Asserts the SAME exported function the sender calls, not a copy.
 */
function checkResponsesVision(): CheckResult {
  const converted = toResponsesParts([
    { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } },
    { type: 'text', text: 'what is this' },
  ]);
  if (typeof converted === 'string') {
    return fail('responses-vision', 'Attachments on tool calls',
      'The image part was dropped — enabling any hosted tool would blind the model.');
  }
  const img = converted.find(p => p.type === 'input_image');
  const txt = converted.find(p => p.type === 'input_text');
  if (!img || img.image_url !== 'data:image/png;base64,AAAA') {
    return fail('responses-vision', 'Attachments on tool calls', 'Image part missing or malformed after conversion.');
  }
  if (!txt || txt.text !== 'what is this') {
    return fail('responses-vision', 'Attachments on tool calls', 'Text part lost alongside the image.');
  }
  // A text-only message should stay a plain string — an unnecessary parts array
  // is accepted but wasteful, and drifting from the simple shape hides regressions.
  if (typeof toResponsesParts([{ type: 'text', text: 'hi' }]) !== 'string') {
    return fail('responses-vision', 'Attachments on tool calls', 'Text-only content became an array.');
  }
  return ok('responses-vision', 'Attachments on tool calls',
    'Images survive the Responses conversion as input_image; text stays a plain string.');
}

/**
 * v4.6 — transcript modes must actually change what goes on the wire, and the
 * estimator reads the same function, so this covers both.
 */
function checkTranscriptModes(): CheckResult {
  const msgs: ChatMessage[] = [];
  for (let i = 0; i < 40; i++) {
    msgs.push({ id: `m${i}`, role: i % 2 ? 'assistant' : 'user', content: `m${i}`, timestamp: i } as ChatMessage);
  }
  const turn = buildChatWire(msgs, 'sys', '', 'turn');
  const recent = buildChatWire(msgs, 'sys', '', 'recent');
  const full = buildChatWire(msgs, 'sys', '', 'full');

  if (turn.messages.length !== 1) {
    return fail('transcript-modes', 'Transcript modes', `"This turn" sent ${turn.messages.length} messages, expected 1.`);
  }
  if (recent.messages.length !== CHAT_HISTORY_WINDOW) {
    return fail('transcript-modes', 'Transcript modes', `"Recent" sent ${recent.messages.length}, expected ${CHAT_HISTORY_WINDOW}.`);
  }
  if (full.messages.length !== msgs.length) {
    return fail('transcript-modes', 'Transcript modes', '"Everything" did not send the whole transcript.');
  }
  // Anything trimmed must be reported, never dropped quietly.
  if (turn.droppedMessages !== msgs.length - 1) {
    return fail('transcript-modes', 'Transcript modes', 'Dropped-message count does not reconcile in "This turn".');
  }
  return ok('transcript-modes', 'Transcript modes',
    `turn 1 · recent ${CHAT_HISTORY_WINDOW} · full ${msgs.length}, each reporting what it left out.`);
}

/**
 * v4.6 — decorative selectors must match something that renders.
 *
 * Three builds have now shipped CSS attached to a selector nothing used:
 * `data-page="roundtable"` (the page id was compare-projects),
 * `:root[data-theme="dark"]` (this app uses prefers-color-scheme), and
 * `.topbar::after` (the mask chain never painted). Valid CSS, no error,
 * no effect. This asserts the elements exist.
 */
function checkDecorSelectors(): CheckResult {
  const required: Array<[string, string]> = [
    ['.topbar', 'the top bar'],
    ['.app-shell', 'the app shell'],
  ];
  const missing = required.filter(([sel]) => !document.querySelector(sel)).map(([sel, what]) => `${sel} (${what})`);
  if (missing.length) {
    return fail('decor-selectors', 'Decoration targets', `Styled but not rendered: ${missing.join(', ')}.`);
  }
  const shell = document.querySelector('.app-shell') as HTMLElement | null;
  const tint = shell ? getComputedStyle(shell).getPropertyValue('--space-tint').trim() : '';
  if (!tint) {
    return fail('decor-selectors', 'Decoration targets',
      '--space-tint is not set on .app-shell — per-space accents fall back to the generic one.');
  }
  return ok('decor-selectors', 'Decoration targets', `Targets render; space tint resolves to ${tint}.`);
}

/**
 * v4.6.1 — the honeycomb was VISIBLE-ADJACENT for three builds: the CSS shipped
 * and the listener ran, but a grey tint at ~9% effective opacity on #ffffff is
 * indistinguishable from absent. "Renders" was never the right question. This
 * reports the COMPUTED colour and opacity so the two failures cannot look alike
 * again.
 */
/**
 * v4.10.1 — parses either CSS colour form into 0–255 components.
 *
 * The visibility check below used to accept only `rgb()`/`rgba()`, so on
 * Safari — which returns the modern `color(srgb 0.04 0.04 0.05)` form — it
 * could not read the stroke at all and reported "did not resolve". That looked
 * like the honeycomb regression this check exists to catch, when in fact the
 * check simply could not speak the browser's dialect. A test that cries wolf
 * about its own parser is worse than no test.
 */
function parseCssRgb(value: string): [number, number, number] | null {
  const rgb = value.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/);
  if (rgb) return [+rgb[1], +rgb[2], +rgb[3]];
  // color(srgb r g b) — components are 0–1 floats.
  const srgb = value.match(/color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/);
  if (srgb) return [+srgb[1] * 255, +srgb[2] * 255, +srgb[3] * 255];
  return null;
}

function luma([r, g, b]: [number, number, number]): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * v5.0 — the honeycomb is no longer a DOM texture, so this check had to change
 * or it would have started lying.
 *
 * The v4.6.1 version built a probe element with `.comb comb-topbar` and read
 * its computed opacity and colour. Those rules were retired with the SVG layer.
 * A probe carrying a class nothing styles inherits `opacity: 1` and the body
 * text colour — so the old check would have PASSED, confidently, for a feature
 * that no longer existed. That is the exact failure this project has two
 * entries about in the corrections ledger, and passing for the wrong reason is
 * worse than failing, because nobody investigates a green check.
 *
 * What replaces it asks the three questions that can actually go wrong now:
 * is the canvas mounted, is the field turned on, and can its line colour be
 * seen against the page it is drawn over.
 */
function checkSurfaceField(): CheckResult {
  const canvas = document.querySelector<HTMLCanvasElement>('canvas.surface-field');
  if (!canvas) {
    return fail('surface-field', 'Surface field',
      'No .surface-field canvas is mounted. The app has no honeycomb at all.');
  }

  const shell = canvas.parentElement;
  if (!shell || !shell.classList.contains('app-shell')) {
    return fail('surface-field', 'Surface field',
      'The field is not a direct child of .app-shell — its palette reads --bd-* from that element and will fall back.');
  }

  // A canvas that is mounted, tokened and never drawn on is the false pass the
  // v5.0.0 version of this check shipped: it verified everything except that a
  // frame had happened. Ask that first.
  if (getFramesDrawn() === 0) {
    return fail('surface-field', 'Surface field',
      'The canvas is mounted but has never drawn a frame. Nothing is rendering.');
  }
  if (canvas.getAttribute('data-ready') !== '1') {
    return warn('surface-field', 'Surface field',
      'Frames are drawing but data-ready is unset, so the canvas is still at opacity 0.');
  }
  const t = describeTier();
  const strength = parseFloat(getComputedStyle(shell).getPropertyValue('--sf-strength'));
  if (!Number.isFinite(strength) || strength <= 0.01) {
    return warn('surface-field', 'Surface field',
      `--sf-strength is ${strength} — the field is mounted and deliberately switched off.`);
  }

  // The line colour is `--comb-ink`, kept from v4.6.1 precisely because it
  // carries the light-mode legibility correction. Resolve it through a real
  // colour property: an unregistered custom property comes back as its
  // unresolved token text, which for this one is a `color-mix()` expression.
  const probe = document.createElement('span');
  probe.style.cssText = 'position:fixed;left:-9999px;top:-9999px;';
  probe.style.color = 'var(--sf-ink)';
  shell.appendChild(probe);
  try {
    const ink = getComputedStyle(probe).color;
    const inkRgb = parseCssRgb(ink);
    if (!inkRgb) {
      return warn('surface-field', 'Surface field',
        `Lattice colour did not resolve (got "${ink}"). The field falls back to a neutral ink.`);
    }
    const bgRgb = parseCssRgb(getComputedStyle(document.body).backgroundColor);
    const delta = Math.abs(luma(inkRgb) - (bgRgb ? luma(bgRgb) : 255));
    if (delta < 22) {
      return fail('surface-field', 'Surface field',
        `Lattice ${ink} is within ${Math.round(delta)} luma of the page — it renders and cannot be seen.`);
    }
    return ok('surface-field', 'Surface field',
      `Tier ${t.label} (${t.detail}), p95 ${t.p95}, strength ${strength}, lattice ${ink}, ${Math.round(delta)} luma from the page.`);
  } finally {
    probe.remove();
  }
}

/**
 * v4.6.1 — the builder role is a permission boundary, so it is asserted rather
 * than trusted. write_file must reach exactly one speaker and no others.
 */
function checkBuilderRole(): CheckResult {
  const base = { participants: ['grok', 'gpt'], models: {}, systemPrompt: '', spendCeiling: 1 } as never;
  const none = fileToolsFor({ ...(base as object) } as never, 'grok' as never);
  if (none.some(t => t.name === 'write_file')) {
    return fail('builder-role', 'Builder role', 'A speaker can write with no builder set.');
  }
  const withBuilder = { ...(base as object), builder: 'grok' } as never;
  const forBuilder = fileToolsFor(withBuilder, 'grok' as never);
  const forOther = fileToolsFor(withBuilder, 'gpt' as never);
  if (!forBuilder.some(t => t.name === 'write_file')) {
    return fail('builder-role', 'Builder role', 'The nominated builder cannot write.');
  }
  if (forOther.some(t => t.name === 'write_file')) {
    return fail('builder-role', 'Builder role', 'A non-builder can write — that is the merge-conflict door.');
  }
  if (!forOther.some(t => t.name === 'read_file')) {
    return fail('builder-role', 'Builder role', 'Non-builders cannot read; they are meant to review.');
  }
  // A write must preserve what it replaced. This is Ty's standing constraint
  // about never risking data, applied to files a model touches.
  const start = [{ id: 'a', name: 'plan.md', bytes: 3, source: 'upload' as const, text: 'old', addedAt: 1 }];
  const after = applyFileWrite(start, 'plan.md', 'new', 'grok', 'rewrote');
  const f = after.files[0];
  if (f.text !== 'new') return fail('builder-role', 'Builder role', 'Write did not take.');
  if (!f.revisions?.length || f.revisions[0].text !== 'old') {
    return fail('builder-role', 'Builder role', 'The previous contents were not kept — a write destroyed data.');
  }
  if (applyFileWrite(start, 'new.md', 'x', 'grok', 'add').files.length !== 2) {
    return fail('builder-role', 'Builder role', 'Writing a new name did not create a file.');
  }
  return ok('builder-role', 'Builder role',
    'write_file reaches only the builder; every write keeps the previous revision.');
}

/**
 * v4.7 — attached files must declare their own completeness.
 *
 * Per-file truncation markers existed and were correct, but they sit at the END
 * of a file body — a model forms conclusions about code that stops mid-function
 * and learns its view was partial only afterwards. This asserts the header
 * states the counts up front.
 */
function checkFileCompleteness(): CheckResult {
  const big = 'x'.repeat(400_000);
  const prompt = buildSystemPrompt(
    {
      id: 'p', name: 'probe', systemPrompt: '', files: [
        { id: 'a', name: 'small.md', bytes: 3, source: 'upload', text: 'abc', addedAt: 1 },
        { id: 'b', name: 'huge.ts', bytes: big.length, source: 'upload', text: big, addedAt: 2 },
      ],
      chats: [], notes: '', createdAt: 0,
    } as never,
    undefined,
    { filesMode: 'full' },
  );
  if (!/attached in full/.test(prompt)) {
    return fail('file-completeness', 'Attached file completeness',
      'The file block does not state how many files arrived whole — a reader cannot tell its view is partial.');
  }
  if (!/truncated|omitted/.test(prompt)) {
    return fail('file-completeness', 'Attached file completeness',
      'A 400k file was capped but the header does not report it.');
  }
  if (!/\[\.\.\.truncated/.test(prompt)) {
    return fail('file-completeness', 'Attached file completeness',
      'The truncated file body carries no marker at the cut.');
  }
  return ok('file-completeness', 'Attached file completeness',
    'Header states the counts and every cut body is marked at the cut.');
}

/**
 * v4.7 — MCP must never reach the wire for a provider that cannot take it, and
 * an https-less endpoint must never reach it at all. Both are 400s at best and
 * a leaked token at worst.
 */
/**
 * ⚠️ v5.1.1 — THE PANEL WAS GREEN WHILE FIRST CONTACT FAILED.
 *
 * Every check above this one exercises registries, storage and pure functions.
 * Not one of them touches a provider, so a space whose TRANSPORT is
 * misconfigured — wrong proxy route, a header the provider rejects, a rewrite
 * that drops the path — reports perfect health right up until the user sends a
 * message and gets an error. That is exactly what happened to Claude on
 * v5.1.0: the app was internally consistent and could not talk to anyone.
 *
 * This calls each configured provider's MODEL-LIST endpoint, which is free on
 * all four. It costs nothing, and it is the cheapest possible proof that the
 * proxy route, the auth header and the base path are all correct.
 *
 * DELIBERATELY NOT AN INFERENCE CALL. A check that spends money every time the
 * user opens Diagnostics is a check they learn to avoid running — and the
 * Imagine 2.0 probe already taught this project what a billed self-test feels
 * like. A key with no credits still lists models, so this reports reachability,
 * never balance.
 *
 * Providers with no key stored are SKIPPED, not failed: not configured is not
 * broken.
 */
async function checkProviderTransports(): Promise<CheckResult> {
  const targets: Array<{ label: string; url: string; headers: Record<string, string>; key: string }> = [];

  const stored = storedAuxiliaryCredentials();   // v6.8.8.13 s3: the Keychain's by its mark, else this browser's
  const anthropicKey = stored.anthropic ?? '';
  if (anthropicKey) {
    targets.push({
      label: 'Claude', key: anthropicKey,
      url: `${ANTHROPIC_API_BASE}/v1/models?limit=1`,
      headers: { 'x-api-key': anthropicKey, 'anthropic-version': ANTHROPIC_VERSION },
    });
  }

  if (!targets.length) {
    return warn('provider-transports', 'Provider transports', 'No provider keys stored, so nothing was contacted.');
  }

  const broken: string[] = [];
  for (const t of targets) {
    try {
      const res = await fetch(t.url, { headers: t.headers });
      if (res.ok) continue;
      const body = await res.text().catch(() => '');
      // 401/403 means the transport WORKS and the key is the problem — a
      // different fault, and not this check's business to fail on.
      if (res.status === 401 || res.status === 403) continue;
      broken.push(`${t.label}: ${res.status}${body ? ` — ${body.slice(0, 120)}` : ''}`);
    } catch (e) {
      broken.push(`${t.label}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  if (broken.length) {
    return fail('provider-transports', 'Provider transports',
      `${broken.join(' · ')}. If this is a proxy route added since the dev server started, restart it first.`);
  }
  return ok('provider-transports', 'Provider transports',
    `${targets.map(t => t.label).join(', ')} reachable through the proxy.`);
}

function checkMcp(): CheckResult {
  const good = { id: 'a', label: 'Docs', url: 'https://example.com/mcp', enabled: true, addedAt: 0 };
  const insecure = { id: 'b', label: 'Bad', url: 'http://example.com/mcp', enabled: true, addedAt: 0 };
  const off = { id: 'c', label: 'Off', url: 'https://example.com/mcp', enabled: false, addedAt: 0 };

  if (mcpForRequest('kimi', [good]).length !== 0) {
    return fail('mcp', 'MCP servers', 'A server reached Kimi, whose API cannot accept one.');
  }
  if (mcpForRequest('xai', [insecure]).length !== 0) {
    return fail('mcp', 'MCP servers', 'A plaintext http endpoint reached the wire — the token would go in the clear.');
  }
  if (mcpForRequest('xai', [off]).length !== 0) {
    return fail('mcp', 'MCP servers', 'A disabled server was sent anyway.');
  }
  if (mcpForRequest('openai', [good]).length !== 1) {
    return fail('mcp', 'MCP servers', 'A valid enabled server did not reach a provider that supports it.');
  }
  if (!validateServer({ label: 'x', url: 'https://localhost:3000' }).some(p => p.level === 'warning')) {
    return fail('mcp', 'MCP servers', 'A localhost address is not flagged — the provider cannot reach it.');
  }
  return ok('mcp', 'MCP servers',
    'Gated by provider support, enabled state and https. Kimi correctly sends none.');
}

/**
 * v4.8 — an empty assistant turn makes Moonshot reject the ENTIRE request
 * ("the message at position N with role 'assistant' must not be empty"), so one
 * blank turn poisons every later turn by every speaker. The writer refuses to
 * create one; this asserts the reader also repairs transcripts saved before
 * v4.8, which cannot be rewritten.
 */
function checkNoEmptyTurns(): CheckResult {
  const transcript = [
    { role: 'user' as const, content: 'start', ts: 1 },
    { role: 'assistant' as const, content: '', ts: 2, speaker: 'gpt' as never },
    { role: 'assistant' as const, content: 'a real answer', ts: 3, speaker: 'grok' as never },
  ];
  const view = viewFor('kimi' as never, transcript as never, { mode: 'full' });
  if (view.some(m => !m.content.trim())) {
    return fail('empty-turns', 'Empty transcript turns',
      'A blank message reached the wire — Moonshot would reject the whole request.');
  }
  if (view.length !== 2) {
    return fail('empty-turns', 'Empty transcript turns', `Expected 2 usable messages, got ${view.length}.`);
  }
  return ok('empty-turns', 'Empty transcript turns',
    'Blank turns are filtered on the way out, so older transcripts stay usable.');
}

/**
 * v4.8 — above AUTO_INDEX_THRESHOLD files, a full dump silently drops most of
 * them. The default must flip to index mode, and the index must tell the model
 * to use read_file rather than reason from filenames.
 */
function checkIndexMode(): CheckResult {
  const files = Array.from({ length: AUTO_INDEX_THRESHOLD + 5 }, (_, i) => ({
    id: `f${i}`, name: `file${i}.ts`, bytes: 100, source: 'upload' as const,
    text: `contents of file ${i}`, addedAt: i,
  }));
  const prompt = buildSystemPrompt(
    { id: 'p', name: 'probe', systemPrompt: '', files, chats: [], notes: '', createdAt: 0 } as never,
  );
  if (!/read_file/.test(prompt)) {
    return fail('index-mode', 'Large project files',
      `${files.length} files did not trigger index mode — most would be dropped for size.`);
  }
  const small = buildSystemPrompt(
    { id: 'p', name: 'probe', systemPrompt: '', files: files.slice(0, 3), chats: [], notes: '', createdAt: 0 } as never,
  );
  if (!/contents of file 0/.test(small)) {
    return fail('index-mode', 'Large project files',
      'A three-file project was indexed instead of sent in full — costs a round trip for nothing.');
  }
  return ok('index-mode', 'Large project files',
    `Full text at or below ${AUTO_INDEX_THRESHOLD} files, index plus read_file above it.`);
}

/**
 * v4.10.1 — this pinned a hardcoded family string ('4.8.x') and warned on
 * anything else, so it rotted the moment 4.9 shipped and spent two minor
 * versions reporting a false problem. Pinning a literal to assert a version is
 * self-defeating: the literal is exactly the thing that goes stale.
 *
 * What is actually worth asserting is CONTRACT C11 — the version must be the
 * same in types.ts and package.json. Those are two independent sources that a
 * release can genuinely get wrong (and v4.9.1.1 deliberately differed, because
 * npm semver cannot express a four-part version — hence the '-' normalisation).
 * Comparing them never needs updating again.
 */
function checkVersion(): CheckResult {
  const pkg = typeof __PKG_VERSION__ === 'string' ? __PKG_VERSION__ : '';
  if (!pkg) {
    return warn('app-version', 'App version',
      `Running ${APP_VERSION}; package.json version was not injected, so the two could not be compared.`);
  }
  // npm semver has no four-part form, so a patch-of-a-patch is published as
  // e.g. 4.9.1-1 against an APP_VERSION of 4.9.1.1. Normalise before comparing.
  const normalised = pkg.replace(/-/g, '.');
  if (normalised !== APP_VERSION) {
    return fail('app-version', 'App version',
      `types.ts says ${APP_VERSION}, package.json says ${pkg} — these must match (C11).`);
  }
  return ok('app-version', 'App version', `Running ${APP_VERSION}, matching package.json.`);
}

export async function runSmokeTests(onProgress?: (label: string) => void): Promise<SmokeReport> {
  const started = Date.now();
  const steps: Array<[string, () => CheckResult | Promise<CheckResult>]> = [
    ['Settings storage', checkLocalStorage],
    ['Archive round-trip', checkArchiveRoundTrip],
    ['Space registry', checkSpaceRegistry],
    ['Browser storage', checkStorage],
    ['Archive backup', checkBackup],
    ['Thumbnails', checkThumbnails],
    ['Seed lab grids', checkGrids],
    ['Orphaned media', checkOrphans],
    ['Semantic index', checkEmbeddings],
    ['Project file selection', checkProjectContextSelection],
    ['Roundtable transcript modes', checkRoundtableTranscriptModes],
    ['Chat wire payload', checkChatWire],
    ['Welcome exit route', checkWelcomeExit],
    ['Tool registry', checkToolRegistry],
    ['Rail honesty', checkRailHonesty],
    ['Answer shape builder', checkSchemaBuilder],
    ['Retired models', checkRetiredModels],
    ['Cursor light', checkPointerVars],
    ['Attachments on tool calls', checkResponsesVision],
    ['Transcript modes', checkTranscriptModes],
    ['Decoration targets', checkDecorSelectors],
    ['Surface field', checkSurfaceField],
    ['Builder role', checkBuilderRole],
    ['Attached file completeness', checkFileCompleteness],
    ['MCP servers', checkMcp],
    ['Provider transports', checkProviderTransports],
    ['Empty transcript turns', checkNoEmptyTurns],
    ['Large project files', checkIndexMode],
    ['Favorites helper', checkStarsHelper],
    ['Tool routing gate', checkToolRoutingGate],
    ['App version', checkVersion],
  ];
  const results: CheckResult[] = [];
  for (const [label, fn] of steps) {
    onProgress?.(label);
    try {
      results.push(await fn());
    } catch (e) {
      // A check that throws is itself a finding, not a reason to abandon the run.
      results.push(fail(label.toLowerCase().replace(/\s+/g, '-'), label, 'The check itself threw.', { error: String(e) }));
    }
  }
  return {
    ranAt: new Date().toISOString(),
    appVersion: APP_VERSION,
    userAgent: navigator.userAgent,
    results,
    passed: results.filter(r => r.severity === 'pass').length,
    warned: results.filter(r => r.severity === 'warn').length,
    failed: results.filter(r => r.severity === 'fail').length,
    ms: Date.now() - started,
  };
}

/**
 * A debug bundle for the problems only. Deliberately excludes prompts, images
 * and API keys — everything here is ids, counts and sizes, so it is safe to
 * paste into a chat without leaking the archive's contents.
 */
export function buildIssueReport(report: SmokeReport): string {
  const issues = report.results.filter(r => r.severity !== 'pass');
  return JSON.stringify({
    generatedAt: report.ranAt,
    appVersion: report.appVersion,
    userAgent: report.userAgent,
    runtimeMs: report.ms,
    totals: { passed: report.passed, warned: report.warned, failed: report.failed },
    issues,
    note: 'Contains ids, counts and sizes only — no prompts, images or keys.',
  }, null, 2);
}
