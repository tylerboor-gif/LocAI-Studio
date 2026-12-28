// v6.9 session 4 (Gates A and C). Protects: First Light plays once a day on a fresh open and never by itself with Reduce Motion or Calm
// motion on; Flutter is the default and Organ is kept; the film's clock uncovers her stage, lands, lets the picture go and ends; her
// welcome is said live only in her own voice, else the recording of it plays with its own words; nothing else of hers speaks over it.
// LocAI opens on TIA's stage with the side list and the rail put away and the bar quiet; any other place has its whole chrome; Cmd+K
// goes anywhere. Real: utils/firstLight*, frontDoor, firstLight/player, CommandPalette, and (in headless Chromium, with the real
// stylesheet) the whole App. Stand-ins: the film's picture and Web Audio for the player; no launcher. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import * as fl from '../../src/utils/firstLight';
import { LAST_LINE_KEY, nextWelcomeLine, noteWelcomeLine, RECORDED_LINE, WARM_LINE, WELCOME_LINES } from '../../src/utils/firstLightLines';
import { Score, T_END, T_SWEEP, T_VOICE, type Soundtrack } from '../../src/utils/firstLightScore';
import { createFirstLightPlayer, DISSOLVE_S, type FirstLightPlayer } from '../../src/components/firstLight/player';
import { filterPalette, isPaletteKey, PALETTE_ITEMS } from '../../src/components/CommandPalette';
import { FirstLightSettings } from '../../src/components/FirstLightSettings';
import { proves, provesAsync, provesStatic, notRun, finishEvidenceSuite } from '../support/evidence';

const src = (p: string) => readFileSync(p, 'utf8');
const P = (id: string, sourceRef: string, evidence: 'production-behavior' | 'production-mount' = 'production-behavior') => ({ claim: undefined as never, evidence, id: `v69.s4.desktop.${id}`, sourceRef });
/* Fixed days: nothing here depends on today's date. */
const DAY1 = new Date(2030, 0, 5, 9), DAY1_LATE = new Date(2030, 0, 5, 23, 59), DAY2 = new Date(2030, 0, 6, 0, 1);
const clean = () => { localStorage.clear(); sessionStorage.clear(); fl.resetFirstLightForTests(); };
let reduce = false;
(globalThis as Record<string, unknown>).matchMedia = (q: string) => ({ matches: reduce && q.includes('prefers-reduced-motion'), addEventListener() {}, removeEventListener() {} });

/* ── cadence, motion, soundtrack, entering ── */
proves(P('plays_once_a_day_on_a_fresh_open_only', 'utils/firstLight firstLightDue/enterFirstLight/endFirstLight'), () => {
  clean();
  assert.equal(fl.firstLightDue({ fresh: true, now: DAY1 }), true);
  assert.equal(fl.firstLightDue({ fresh: false, now: DAY1 }), false, 'not a fresh open');
  fl.openFirstLight(false); assert.equal(fl.firstLight().phase, 'gate'); fl.enterFirstLight(DAY1);
  assert.equal(fl.firstLight().phase, 'film');
  assert.equal(fl.firstLightDue({ fresh: true, now: DAY1_LATE }), false, 'not twice in a day');
  assert.equal(fl.firstLightDue({ fresh: true, now: DAY2 }), true, 'the next local day');
  clean(); fl.openFirstLight(false); fl.endFirstLight(DAY1);
  assert.equal(fl.firstLightDue({ fresh: true, now: DAY1_LATE }), false, 'leaving at the black page counts as today’s');
  clean(); fl.openFirstLight(true); fl.endFirstLight(DAY1);
  assert.equal(fl.firstLightDue({ fresh: true, now: DAY1 }), true, 'a replay does not use up the day’s own');
});
proves(P('reduce_motion_and_calm_skip_the_automatic_play_and_never_a_replay', 'utils/firstLight firstLightDue/noteCalmMotion/openFirstLight'), () => {
  clean(); reduce = true;
  try { assert.equal(fl.firstLightDue({ fresh: true, now: DAY1 }), false); fl.openFirstLight(true); assert.equal(fl.firstLight().phase, 'film'); } finally { reduce = false; }
  clean(); fl.noteCalmMotion(true);
  assert.equal(fl.firstLightDue({ fresh: true, now: DAY1 }), false);
  fl.openFirstLight(true); fl.noteCalmMotion(true); assert.equal(fl.firstLight().phase, 'film', 'a replay stays');
  fl.endFirstLight(); fl.noteCalmMotion(false); assert.equal(fl.firstLightDue({ fresh: true, now: DAY1 }), true);
  fl.openFirstLight(false); assert.equal(fl.firstLight().phase, 'gate');
  fl.noteCalmMotion(true); assert.equal(fl.firstLight().phase, 'off', 'a calm look that arrives at the black page closes it');
});
proves(P('flutter_is_the_default_and_organ_is_kept', 'utils/firstLight loadSoundtrack/saveSoundtrack'), () => {
  clean(); assert.equal(fl.loadSoundtrack(), 'flutter');
  fl.saveSoundtrack('organ'); assert.equal(fl.loadSoundtrack(), 'organ'); assert.ok([...Array(localStorage.length).keys()].some(i => localStorage.getItem(localStorage.key(i)!) === 'organ'));
  fl.saveSoundtrack('flutter'); assert.equal(fl.loadSoundtrack(), 'flutter');
});
proves(P('the_warm_walk_starts_as_he_enters_not_at_the_black_page', 'utils/firstLight onFirstLightEntered ← TaiAppHost runWarmWalk'), () => {
  clean(); let n = 0; fl.onFirstLightEntered(() => n++);
  fl.openFirstLight(false); assert.equal(n, 0);
  fl.enterFirstLight(DAY1); assert.equal(n, 1);
  fl.onFirstLightEntered(() => n++); assert.equal(n, 2, 'one that asks later is told at once');
});
provesStatic({ claim: undefined as never, id: 'v69.s4.desktop.her_host_starts_the_one_walk_on_entry_and_never_lets_another_voice_count_as_hers', sourceRef: 'components/TaiAppHost welcomeVoice, the warm walk effect' }, () => {
  const host = src('src/components/TaiAppHost.tsx');
  // one turn after he enters, never inside the effect, so StrictMode's first mount cannot take the only walk down with it
  assert.match(host, /onFirstLightEntered\(\(\) => \{ if \(begun\) return; clearTimeout\(t\); t = setTimeout\(begin, 0\); \}\)/);
  assert.equal(host.match(/runWarmWalk\(/g)!.length, 1, 'one warm walk');
  const voice = host.slice(host.indexOf('const welcomeVoice'), host.indexOf('const AMBIENT_MODES'));
  assert.match(voice, /isPocketVoice\(id\) && \(await checkVoiceReadiness\(id\)\)\.state === 'ready'/);
  assert.match(voice, /warmFirst: false/);
  // heard means spoken, unconfirmed or stopped, and never by a fallback voice: held and unavailable are false
  assert.match(voice, /return !r\.fallback && \(r\.outcome === 'spoken' \|\| r\.outcome === 'unconfirmed' \|\| r\.outcome === 'stopped'\)/);
  assert.doesNotMatch(voice, /'held'|'unavailable'|speechSynthesis|apple/i);
});
await provesAsync(P('what_would_speak_by_itself_waits_until_it_is_over', 'utils/firstLight afterFirstLight ← standing/live, standing/timers'), async () => {
  clean(); const seen: string[] = [];
  const after = async (tag: string) => { void fl.afterFirstLight().then(() => seen.push(tag)); await new Promise(r => setImmediate(r)); };
  await after('none'); assert.deepEqual(seen, ['none']);
  fl.openFirstLight(false); fl.enterFirstLight(DAY1); await after('film'); fl.landFirstLight(); await after('landed');
  assert.deepEqual(seen, ['none'], 'held while it plays and while she says her line');
  fl.endFirstLight(); await new Promise(r => setImmediate(r));
  assert.deepEqual(seen, ['none', 'film', 'landed']);
});
await provesAsync(P('a_paused_film_holds_nobody_and_only_the_brief_waits_at_the_black_page', 'utils/firstLight afterFirstLight({gate}), pauseFirstLight'), async () => {
  clean(); const seen: string[] = [];
  const turn = () => new Promise(r => setImmediate(r));
  const wait = async (tag: string, o?: { gate?: boolean }) => { void fl.afterFirstLight(o).then(() => seen.push(tag)); await turn(); };
  fl.openFirstLight(false);
  await wait('plain at the black page'); await wait('brief at the black page', { gate: true });
  assert.deepEqual(seen, ['plain at the black page']);
  fl.enterFirstLight(DAY1); await wait('film'); assert.equal(seen.length, 1, 'held while it plays');
  fl.pauseFirstLight(true); await turn();
  assert.deepEqual(seen.slice(1), ['brief at the black page', 'film'], 'released when it stands still');
  await wait('while paused'); assert.equal(seen.at(-1), 'while paused');
  fl.pauseFirstLight(false); await wait('playing again'); assert.equal(seen.at(-1), 'while paused');
  fl.endFirstLight(); await turn(); assert.equal(seen.at(-1), 'playing again');
  clean(); fl.openFirstLight(false); await wait('brief, then he goes past', { gate: true }); assert.notEqual(seen.at(-1), 'brief, then he goes past');
  fl.endFirstLight(DAY1); await turn(); assert.equal(seen.at(-1), 'brief, then he goes past');
});
provesStatic({ claim: undefined as never, id: 'v69.s4.desktop.her_start_brief_waits_for_him_to_be_in_and_a_timer_chimes_on_time', sourceRef: 'utils/tai/standing/live runStartBrief, timers ring; components/FirstLightOverlay' }, () => {
  const live = src('src/utils/tai/standing/live.ts');
  assert.match(live, /replayOver\(\)\.then\(\(\) => afterFirstLight\(\)\)/, 'what she says by herself waits for the film');
  const brief = live.slice(live.indexOf('export async function runStartBrief'));
  const warm = brief.indexOf('warmWalkDone)()'), gate = brief.indexOf('await afterFirstLight({ gate: true })'), said = brief.indexOf('host.say(');
  assert.ok(warm > 0 && gate > warm && said > gate, `after the warm walk, before it is said: ${warm} ${gate} ${said}`);
  assert.doesNotMatch(src('src/utils/tai/standing/timers.ts'), /afterFirstLight/, 'his timer does not wait for a film');
  assert.match(src('src/components/FirstLightOverlay.tsx'), /paused: p => \{ setPaused\(p\); pauseFirstLight\(p\); \}/);
});

/* ── her lines ── */
proves(P('seven_lines_none_twice_in_a_row_and_warm_only_when_it_is', 'utils/firstLightLines nextWelcomeLine/noteWelcomeLine'), () => {
  clean();
  assert.equal(WELCOME_LINES.length, 7); assert.equal(new Set(WELCOME_LINES).size, 7);
  assert.equal(WELCOME_LINES[RECORDED_LINE], 'Welcome back, boss. What are we working on today?');
  assert.equal(WELCOME_LINES[WARM_LINE], 'Good to see you, boss. Everything’s warmed up and ready.');
  let prev = -1; const said = new Set<number>(), coldSaid = new Set<number>();
  for (let n = 0; n < 60; n++) {
    const warm = n % 3 !== 0, i = nextWelcomeLine({ allWarm: warm });   // the index lives in localStorage alone, as over a reload
    assert.notEqual(i, prev, `round ${n}`); if (!warm) assert.notEqual(i, WARM_LINE, `round ${n}: not everything is warm`);
    (warm ? said : coldSaid).add(i); noteWelcomeLine(i); assert.equal(localStorage.getItem(LAST_LINE_KEY), String(i)); prev = i;
  }
  assert.ok(said.has(WARM_LINE)); assert.equal(new Set([...said, ...coldSaid]).size, 7);
  localStorage.setItem(LAST_LINE_KEY, '0'); assert.equal(nextWelcomeLine(), 2, 'asked with nothing: not said to be warm');
});

/* ── the player: an injected clock, a film that records, stand-in Web Audio ── */
type Log = { at: number; what: string };
const RECORDING = { duration: 3, recording: true };
let audio!: FakeAudio;
class Node_ { buffer: unknown = null; onended: (() => void) | null = null; started = false; gain = { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} }; connect() {} disconnect() {} stop() {} start() { this.started = true; if (this.buffer === RECORDING) audio.recordings.push(this); } }
class FakeAudio {
  currentTime = 0; state = 'running'; outputLatency = 0; destination = {}; recordings: Node_[] = []; calls: string[] = [];
  constructor() { audio = this; }
  createGain() { return new Node_(); } createBufferSource() { return new Node_(); }
  async resume() { this.state = 'running'; this.calls.push('resume'); } async suspend() { this.state = 'suspended'; this.calls.push('suspend'); } async close() {}
  async decodeAudioData() { return RECORDING; }
}
(globalThis as Record<string, unknown>).AudioContext = FakeAudio;
const fetched: string[] = [];
globalThis.fetch = (async (u: RequestInfo | URL) => { fetched.push(String(u)); return new Response(new ArrayBuffer(8)); }) as typeof fetch;
Score.render = (async (name: Soundtrack) => ({ name, buffer: { duration: 90 } as AudioBuffer, gain: 1, events: [], piano: 'recorded' as const })) as typeof Score.render;

type VoiceOpts = { ready?: boolean; say?: boolean | 'throws'; live?: boolean };
function rig(o: VoiceOpts = {}) {
  const log: Log[] = [], captions: Array<string | null> = [], saidLines: string[] = [];
  let player!: FirstLightPlayer, now = 0, next: ((n: number) => void) | null = null, T = 0;
  const note = (what: string) => log.push({ at: player?.time() ?? 0, what });
  const film = { time: () => T, step: (d: number) => { T += d; }, seek: (s: number) => { T = s; note('seek'); }, draw: () => note('draw'), resize() {}, setMusic: () => note('music'), setLanding: () => note('setLanding'), setDark() {}, destroy: () => note('destroy') };
  const voice = { ready: async () => o.ready ?? true, allWarm: () => true, say: async (l: string) => { saidLines.push(l); note('say'); if (o.say === 'throws') throw new Error('no voice'); return o.say ?? true; }, stop() {}, live: () => o.live ?? false };
  player = createFirstLightPlayer(film, { tuning() {}, sound: on => note(`sound:${on}`), paused: p => note(`paused:${p}`), caption: l => { captions.push(l); }, uncover: () => note('uncover'), land: () => note('land'), end: () => note('end'), landing: () => null, voice: () => voice },
    { frame: f => { next = f; return 1; }, cancel: () => { next = null; }, now: () => now });
  const frames = async (max: number, until: () => boolean = () => false) => {
    for (let n = 0; n < max && !until(); n++) {
      const f = next; if (!f) return; now += 50; if (audio && audio.state === 'running') audio.currentTime += 0.05;
      f(now); await new Promise(r => setImmediate(r));
      for (const r of audio?.recordings ?? []) { const end = r.onended; r.onended = null; end?.(); }
    }
  };
  const at = (what: string) => log.find(e => e.what === what)?.at;
  return { player, film, log, captions, saidLines, frames, at, count: (w: string) => log.filter(e => e.what === w).length, toEnd: () => frames(1500, () => log.some(e => e.what === 'end')) };
}
const play = async (o: VoiceOpts, sound = true) => { clean(); (audio as unknown) = undefined; const r = rig(o); await r.player.begin(sound); await r.toEnd(); return r; };

await provesAsync(P('the_film_uncovers_her_stage_lands_lets_go_and_ends_on_its_clock', 'components/firstLight/player createFirstLightPlayer frame'), async () => {
  const r = await play({});
  const uncover = r.at('uncover')!, land = r.at('land')!, gone = r.at('destroy')!, end = r.at('end')!;
  assert.ok(uncover < T_SWEEP - 1 && uncover < land, `uncovered at ${uncover}`);
  assert.ok(land >= T_SWEEP && land < T_SWEEP + 0.2, `landed at ${land}, sweep ${T_SWEEP}`);
  assert.ok(gone >= land + DISSOLVE_S && gone < land + DISSOLVE_S + 0.2, `let go at ${gone}`);
  assert.ok(end >= T_END && end < T_END + 0.3, `ended at ${end}`);
  assert.equal(r.count('destroy'), 1); assert.equal(r.count('end'), 1);
});
await provesAsync(P('space_holds_the_film_and_skip_ends_it_without_her_line', 'components/firstLight/player pause/skip'), async () => {
  clean(); const r = rig(); await r.player.begin(true); await r.frames(40);
  const held = r.player.time(); assert.ok(held > 1);
  r.player.pause(true); await r.frames(40); assert.equal(r.player.time(), held); assert.equal(r.player.paused(), true); assert.equal(audio.calls.at(-1), 'suspend');
  r.player.pause(false); await r.frames(10); assert.ok(r.player.time() > held);
  r.player.skip(); assert.equal(r.count('uncover'), 1); assert.equal(r.count('land'), 1);
  await new Promise(res => setTimeout(res, 760));
  assert.equal(r.count('end'), 1); assert.equal(r.count('destroy'), 1); assert.deepEqual(r.saidLines, []); assert.deepEqual(r.captions, []); assert.equal(audio.recordings.length, 0);
});
await provesAsync(P('paused_while_the_piece_is_prepared_it_starts_standing_still', 'components/firstLight/player pause before begin has finished'), async () => {
  clean(); (audio as unknown) = undefined;
  const real = Score.render; let ready!: () => void; const prepared = new Promise<void>(r => { ready = r; });
  Score.render = (async (name: Soundtrack, p?: (n: number) => void) => { await prepared; return real(name, p!); }) as typeof Score.render;
  try {
    const r = rig(), begun = r.player.begin(true);
    r.player.pause(true); assert.equal(r.player.paused(), true); assert.equal(r.count('paused:true'), 1);
    ready(); await begun; await r.frames(40);
    assert.equal(r.player.time(), 0, 'not a frame of it went by'); assert.equal(audio.state, 'suspended'); assert.equal(audio.calls.at(-1), 'suspend');
    r.player.pause(false); await r.frames(10); assert.ok(r.player.time() > 0.3, `and it goes on: ${r.player.time()}`); assert.equal(audio.state, 'running');
    r.player.destroy();
  } finally { Score.render = real; }
});
await provesAsync(P('ready_she_says_the_next_line_live_with_its_own_words_and_no_recording', 'components/firstLight/player welcome'), async () => {
  const r = await play({});
  assert.equal(r.saidLines.length, 1); assert.ok(WELCOME_LINES.includes(r.saidLines[0]!));
  assert.ok(r.at('say')! >= T_VOICE - 0.3 && r.at('say')! < T_VOICE);
  assert.equal(r.captions[0], r.saidLines[0]); assert.equal(audio.recordings.length, 0);
  assert.equal(localStorage.getItem(LAST_LINE_KEY), String(WELCOME_LINES.indexOf(r.saidLines[0]!)));
  assert.equal(r.count('end'), 1);
});
await provesAsync(P('not_ready_held_or_failed_plays_the_recording_with_exactly_its_words', 'components/firstLight/player welcome ← public/audio/first-light/voice.mp3'), async () => {
  for (const [name, o, asked] of [['not ready', { ready: false }, 0], ['held or failed', { say: false }, 1], ['threw', { say: 'throws' }, 1]] as const) {
    fetched.length = 0; const r = await play(o);
    assert.equal(r.saidLines.length, asked, name);
    assert.equal(audio.recordings.length, 1, `${name}: the recording plays`);
    assert.equal(r.captions.filter(Boolean).at(-1), WELCOME_LINES[RECORDED_LINE], name);
    assert.ok(fetched.includes('/audio/first-light/voice.mp3'), name); assert.equal(r.count('end'), 1, name);
  }
});
await provesAsync(P('a_live_conversation_or_a_silent_play_asks_her_to_say_nothing', 'components/firstLight/player welcome/begin(false)'), async () => {
  const live = await play({ live: true }); assert.deepEqual(live.saidLines, []);
  const silent = await play({}, false);
  assert.deepEqual(silent.saidLines, []); assert.deepEqual(silent.captions, []); assert.equal(audio?.recordings.length ?? 0, 0);
  assert.equal(silent.count('end'), 1); assert.ok(silent.at('end')! >= T_END);
});

/* ── the palette's rules ── */
proves(P('cmd_k_on_a_mac_ctrl_k_elsewhere_and_the_kickoffs_places_in_order', 'components/CommandPalette isPaletteKey/PALETTE_ITEMS/filterPalette'), () => {
  const k = (o: object) => ({ key: 'k', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...o });
  assert.equal(isPaletteKey(k({ metaKey: true }), true), true); assert.equal(isPaletteKey(k({ ctrlKey: true }), true), false);
  assert.equal(isPaletteKey(k({ ctrlKey: true }), false), true); assert.equal(isPaletteKey(k({ metaKey: true }), false), false);
  assert.equal(isPaletteKey(k({ ctrlKey: true, shiftKey: true }), false), false); assert.equal(isPaletteKey(k({ ctrlKey: true, altKey: true }), false), false);
  assert.deepEqual(PALETTE_ITEMS.map(i => i.label), [...['Companion', 'Today', 'Activity', 'Memory', 'Abilities', 'Voice', 'System & Remote', 'Desk Lab', 'Check-up'].map(l => `TIA ${l}`),
    'Generate', 'Interact', 'Projects', 'Roundtable', ...['Mission Control', 'Work Queue', 'Test Bench', 'Decision Lab', 'Global Ledger', 'Squad'].map(l => `Hub · ${l}`),
    'Gallery', 'Accounts', 'About LocAI', 'Replay First Light', 'Toggle Focus stage']);
  assert.deepEqual(filterPalette('  LEDGER ').map(i => i.label), ['Hub · Global Ledger']);
  assert.ok(filterPalette('ai').every(i => i.label.toLowerCase().includes('ai')));
  assert.deepEqual(filterPalette('zzqq'), []); assert.equal(filterPalette('').length, PALETTE_ITEMS.length);
});

/* ── its files ── */
provesStatic({ claim: undefined as never, id: 'v69.s4.desktop.its_piano_voice_and_credit_are_files_beside_it_and_none_is_inlined', sourceRef: 'public/audio/first-light; utils/firstLightScore PIANO_FILES; components/FirstLightSettings' }, () => {
  const score = src('src/utils/firstLightScore.ts');
  const files = /const PIANO_FILES[^=]*= '([^']+)'\.split\(' '\)/.exec(score)![1]!.split(' ');
  assert.ok(files.length > 60);
  for (const f of files) assert.ok(existsSync(`public/audio/first-light/${f}.mp3`), f);
  assert.ok(existsSync('public/audio/first-light/voice.mp3'));
  const credit = 'Salamander Grand Piano V3 (Yamaha C5) by Alexander Holm, licensed under CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/).';
  assert.ok(src('public/audio/first-light/CREDITS.txt').includes(credit));
  const shown = renderToStaticMarkup(<FirstLightSettings />);
  assert.ok(shown.replace(/<[^>]+>/g, '').includes('Salamander Grand Piano V3 (Yamaha C5) by Alexander Holm, licensed under CC BY 3.0.'), 'the credit shows');
  assert.ok(shown.includes('href="https://creativecommons.org/licenses/by/3.0/"'));
  const code = ['src/utils/firstLight.ts', 'src/utils/firstLightLines.ts', 'src/utils/firstLightScore.ts', 'src/components/FirstLightOverlay.tsx', ...readdirSync('src/components/firstLight').map(f => `src/components/firstLight/${f}`)];
  for (const f of code) assert.doesNotMatch(src(f), /data:audio|[A-Za-z0-9+/]{2000,}/, f);
});

/* ── the whole App in headless Chromium, with the real stylesheet ── */
const req = createRequire(join(process.cwd(), 'package.json'));
type Page = any;   // eslint-disable-line @typescript-eslint/no-explicit-any
const results = new Map<string, unknown>();
let skipped: string | null = null;
const errors: string[] = [];
const step = async (name: string, run: () => Promise<void>) => { try { await run(); results.set(name, null); } catch (e) { results.set(name, e); } };

async function inChromium() {
  let chromium: any, build: any;   // eslint-disable-line @typescript-eslint/no-explicit-any
  try { ({ chromium } = req('playwright')); ({ build } = req('esbuild')); } catch { skipped = 'Playwright or esbuild is not installed here'; return; }
  const dir = mkdtempSync(join(tmpdir(), 'locai-front-door-'));
  let browser: any = null, server: ReturnType<typeof createServer> | null = null;   // eslint-disable-line @typescript-eslint/no-explicit-any
  try {
    const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
    try { browser = await chromium.launch({ args }); } catch {
      const exe = [process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/usr/bin/google-chrome', '/usr/bin/chromium', '/opt/pw-browsers/chromium'].find(p => p && existsSync(p));
      try { browser = await chromium.launch({ args, executablePath: exe }); } catch { skipped = 'no Chromium starts here'; return; }
    }
    await build({ stdin: { contents: "import './src/index.css';\nimport { StrictMode } from 'react';\nimport { createRoot } from 'react-dom/client';\nimport App from './src/App';\ncreateRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);", resolveDir: process.cwd(), loader: 'tsx' },
      outdir: dir, bundle: true, splitting: true, platform: 'browser', format: 'esm', jsx: 'automatic', logLevel: 'silent', define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"' },
      loader: { '.woff': 'dataurl', '.woff2': 'dataurl', '.ttf': 'dataurl', '.svg': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'empty' }, external: ['@huggingface/transformers', 'onnxruntime-node'],
      plugins: [{ name: 'app-assets', setup(ctx: any) {   // eslint-disable-line @typescript-eslint/no-explicit-any
        ctx.onLoad({ filter: /\/src\/App\.tsx$/ }, (a: { path: string }) => ({ contents: readFileSync(a.path, 'utf8').replace("import.meta.glob('../docs/qualification/runs/*.json', { eager: true })", '{}'), loader: 'tsx' }));
        ctx.onResolve({ filter: /\?(url|worker|raw)$/ }, (a: { path: string }) => ({ path: a.path, namespace: 'asset' }));
        ctx.onLoad({ filter: /.*/, namespace: 'asset' }, () => ({ contents: 'export default "about:blank";', loader: 'js' }));
      } }] });
    writeFileSync(join(dir, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/stdin.css"></head><body><div id="root"></div><script type="module" src="/stdin.js"></script></body></html>');
    const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
    server = createServer((q, res) => {
      const path = new URL(q.url!, 'http://x').pathname, file = path === '/' ? 'index.html' : path.slice(1);
      if (types[extname(file)] && !file.includes('/') && existsSync(join(dir, file))) { res.writeHead(200, { 'Content-Type': types[extname(file)]! }); res.end(readFileSync(join(dir, file))); return; }
      res.writeHead(404, { 'Content-Type': 'application/json' }); res.end('{}');   // there is no launcher here
    });
    await new Promise<void>(r => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
    const context = async (o: object = {}, init = '') => {
      const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...o });
      c.setDefaultTimeout(8000);
      // no sound and no drawn pixels here: the piece is not rendered, and software WebGL would hold every page for seconds
      await c.addInitScript(`window.OfflineAudioContext = undefined; window.AudioContext = undefined; for (const n of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'clear']) for (const G of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) if (G && G.prototype[n]) G.prototype[n] = () => {}; if (!localStorage.getItem('locai-rail-pinned')) localStorage.setItem('locai-rail-pinned', '1'); ${init}`);
      return c;
    };
    const open = async (c: any, at = url) => { const p = await c.newPage(); p.on('pageerror', (e: Error) => errors.push(e.message.slice(0, 200))); await p.goto(at); await p.waitForSelector('.app-shell .studio-mark'); return p; };   // eslint-disable-line @typescript-eslint/no-explicit-any
    const shell = (p: Page) => p.evaluate(() => { const s = document.querySelector('.app-shell') as HTMLElement; const box = (q: string) => { const e = s.querySelector(q) as HTMLElement | null; return e ? { w: Math.round(e.getBoundingClientRect().width), v: getComputedStyle(e).visibility } : null; };
      const zone = s.querySelector(':scope > .srail-zone'), railSeen = zone ? [zone, ...zone.querySelectorAll('*')].filter(e => getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().width > 0).length : 0;
      return { page: s.dataset.page, door: s.dataset.frontDoor ?? null, side: box(':scope > .sidebar'), railSeen, mainWidth: Math.round(s.querySelector('main').getBoundingClientRect().width), bar: Number(getComputedStyle(s.querySelector(':scope > .topbar')!).opacity), nav: sessionStorage.getItem('locai-navigation-v1'), gate: document.querySelector('[data-first-light]')?.getAttribute('data-first-light') ?? null }; });
    const until = (p: Page, js: string) => p.waitForFunction(js);
    const atPage = (p: Page, page: string) => until(p, `document.querySelector('.app-shell').dataset.page === ${JSON.stringify(page)}`);
    const noFilm = (p: Page) => until(p, `!document.querySelector('.first-light')`);
    const palette = async (p: Page, label: string) => { await p.keyboard.press('Control+k'); await p.waitForSelector('[data-palette] input'); await p.keyboard.type(label); await p.keyboard.press('Enter'); await until(p, `!document.querySelector('[data-palette]')`); };
    // the glide is over when the shell's own transitions are, however slowly this machine draws them
    const settle = async (p: Page) => { await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); await until(p, `[document.querySelector('.app-shell'), ...document.querySelectorAll('.app-shell > *')].every(e => e.getAnimations().every(a => !(a instanceof CSSTransition) || a.playState === 'finished'))`); };

    const main = await context();
    let page: Page = null;
    await step('gate', async () => {
      page = await open(main);
      await page.waitForSelector('[data-first-light="gate"] [data-first-light-enter="sound"]');
      const s = await shell(page);
      assert.equal(s.page, 'tia-companion'); assert.equal(s.door, 'on'); assert.equal(JSON.parse(s.nav).space, 'hub'); assert.equal(s.gate, 'gate');
      assert.equal(await page.locator('[data-welcome], .welcome-launcher').count(), 0, 'no Welcome page');
      assert.deepEqual(await page.locator('.fl-gate button').allInnerTexts().then((t: string[]) => t.map(x => x.toLowerCase())), ['enter locai', 'enter without sound', 'flutter', 'organ']);
      assert.equal(await page.getAttribute('[data-first-light-score="flutter"]', 'aria-checked'), 'true');
      await page.click('[data-first-light-score="organ"]');
      assert.equal(await page.getAttribute('[data-first-light-score="organ"]', 'aria-checked'), 'true');
      assert.equal(await page.evaluate(() => localStorage.getItem('locai:first-light:score:v1')), 'organ');
      await page.keyboard.press('Control+k'); assert.equal(await page.locator('[data-palette]').count(), 0, 'Cmd+K does nothing under the black page');
      await page.keyboard.press('Escape'); await noFilm(page);
      assert.equal((await shell(page)).page, 'tia-companion');
      assert.equal(await page.evaluate(() => { const d = new Date(), two = (n: number) => String(n).padStart(2, '0'); return (localStorage.getItem('locai:first-light:day:v1') ?? '').replace(/\D/g, '') === `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}`; }), true, 'counted as today’s');
    });
    await step('return', async () => {
      const c = await context(), p = await open(c);
      await p.waitForSelector('[data-first-light="gate"] [data-first-light-enter="sound"]:focus');
      await p.keyboard.press('Enter');
      await p.waitForSelector('[data-first-light="film"]');
      assert.notEqual(await p.evaluate(() => localStorage.getItem('locai:first-light:day:v1')), null, 'entered');
      await p.keyboard.press('Escape'); await noFilm(p); await c.close();
    });
    await step('cadence', async () => {
      await page.reload(); await page.waitForSelector('.app-shell .studio-mark'); await page.waitForTimeout(150);
      assert.equal((await shell(page)).gate, null, 'a reload in the same tab');
      const tab = await open(main); await tab.waitForTimeout(150); assert.equal((await shell(tab)).gate, null, 'a new tab the same day'); await tab.close();
      const next = await context({}, `localStorage.setItem('locai:first-light:day:v1', '2000-01-01');`);
      const t = await open(next); await t.waitForSelector('[data-first-light="gate"]'); await next.close();
      // saved navigation in this tab: where he was, with no film, though the day's has not played
      const saved = await context({}, `sessionStorage.setItem('locai-navigation-v1', JSON.stringify({ page: 'tia-memory', space: 'hub' }));`);
      const r = await open(saved); await r.waitForTimeout(150); const s = await shell(r); assert.equal(s.page, 'tia-memory'); assert.equal(s.gate, null); assert.equal(s.door, null); await saved.close();
      const asked = await context();
      const q = await open(asked, `${url}?open=tia-today`); await q.waitForTimeout(150); const s2 = await shell(q); assert.equal(s2.page, 'tia-today'); assert.equal(s2.gate, null); await asked.close();
    });
    await step('motion', async () => {
      for (const [name, o, init] of [['reduce motion', { reducedMotion: 'reduce' }, ''], ['calm motion', {}, `localStorage.setItem('locai:first-light:calm:v1', '1');`]] as const) {
        const c = await context(o, init), p = await open(c);
        await p.waitForTimeout(150); assert.equal((await shell(p)).gate, null, name);
        await palette(p, 'Replay First'); await p.waitForSelector('[data-first-light="film"] [data-first-light-action="skip"]');
        await p.keyboard.press('Escape'); await noFilm(p); await c.close();
      }
    });
    await step('geometry', async () => {
      await page.mouse.move(700, 850); await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur()); await settle(page);
      let s = await shell(page);
      assert.equal(s.door, 'on'); assert.deepEqual(s.side, { w: 0, v: 'hidden' }); assert.equal(s.railSeen, 0, 'nothing of the rail shows'); assert.equal(s.mainWidth, 1440, 'and neither takes any width');
      assert.equal(s.bar, 0.45);
      await page.hover('.topbar .studio-mark'); await settle(page); assert.equal((await shell(page)).bar, 1, 'brightens under the pointer');
      await page.mouse.move(700, 850); await page.focus('.topbar .studio-mark'); await settle(page); assert.equal((await shell(page)).bar, 1, 'and with the keyboard in it');
      assert.ok((await page.locator('.studio-dests button').allInnerTexts()).some((t: string) => /gallery/i.test(t)), 'Gallery is in the top bar');
      await page.click('.focus-stage-pill:has-text("Show sidebars")'); await settle(page); await page.mouse.move(700, 850);
      s = await shell(page); assert.equal(s.door, null); assert.equal(s.side?.v, 'visible'); assert.ok(s.side!.w > 150, `side ${s.side!.w}`); assert.ok(s.railSeen > 0, 'the rail is back'); assert.ok(s.mainWidth <= 1440 - 224 - 250, `both take their columns: ${s.mainWidth}`);
      await page.click('.focus-stage-pill:has-text("Focus stage")'); await settle(page);
      s = await shell(page); assert.equal(s.door, 'on'); assert.equal(s.side!.w, 0); assert.equal(s.railSeen, 0); assert.equal(s.mainWidth, 1440);
    });
    await step('elsewhere', async () => {
      const whole = async (name: string) => { await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur()); await page.mouse.move(700, 850); await settle(page); const s = await shell(page); assert.equal(s.door, null, name); assert.equal(s.side?.v, 'visible', name); assert.equal(s.bar, 1, name); };
      const home = async () => { await page.click('.topbar .studio-mark'); await atPage(page, 'tia-companion'); await settle(page); assert.equal((await shell(page)).door, 'on', 'Home is the front door'); };
      for (const dest of ['Generate', 'Interact', 'Projects', 'Roundtable', 'Hub', 'Gallery', 'Accounts']) {
        await page.locator('.studio-dests button', { hasText: new RegExp(dest, 'i') }).first().click();
        await until(page, `document.querySelector('.app-shell').dataset.page !== 'tia-companion'`); await whole(dest); await home();
      }
      await page.click('.topbar [aria-label="About LocAI"]'); await atPage(page, 'about-locai'); await whole('About LocAI'); await home();
      for (const item of PALETTE_ITEMS.filter(i => i.target.kind === 'page' && i.id !== 'tia-companion' && i.id.startsWith('tia-'))) { await palette(page, item.label); await atPage(page, item.id); await whole(item.label); }
      await home();
    });
    await step('kept', async () => {
      await page.click('.focus-stage-pill:has-text("Show sidebars")'); await page.reload(); await page.waitForSelector('.focus-stage-pill');
      assert.equal((await shell(page)).door, null, 'his choice is kept over a reload');
      await page.click('.topbar [aria-label="About LocAI"]'); await atPage(page, 'about-locai');
      assert.match(await page.locator('[data-first-light-settings]').innerText(), /Salamander Grand Piano V3/);
      await page.click('[data-first-light-replay]'); await atPage(page, 'tia-companion');
      await page.waitForSelector('[data-first-light="film"] [data-first-light-action="skip"]'); await page.click('[data-first-light-action="skip"]'); await noFilm(page);
      assert.equal((await shell(page)).door, 'on', 'put away again after First Light');
    });
    await step('palette', async () => {
      await page.focus('.topbar .studio-mark'); await page.keyboard.press('Control+k'); await page.waitForSelector('[data-palette] input:focus');
      const ids = await page.$$eval('[data-palette-item]', (n: Element[]) => n.map(e => e.getAttribute('data-palette-item')));
      assert.deepEqual(ids, PALETTE_ITEMS.map(i => i.id));
      const chosen = () => page.getAttribute('[data-palette-item][aria-selected="true"]', 'data-palette-item');
      assert.equal(await chosen(), ids[0]); await page.keyboard.press('ArrowUp'); assert.equal(await chosen(), ids.at(-1), 'wraps up'); await page.keyboard.press('ArrowDown'); assert.equal(await chosen(), ids[0], 'wraps down');
      await page.keyboard.type('hub'); assert.equal(await page.locator('[data-palette-item]').count(), 6);
      await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await atPage(page, 'hub-queue');
      await page.focus('.topbar .studio-mark'); await page.keyboard.press('Control+k'); await page.keyboard.press('Escape'); await until(page, `!document.querySelector('[data-palette]')`);
      assert.equal(await page.evaluate(() => document.activeElement?.className), 'studio-mark', 'focus goes back');
      await page.keyboard.press('Control+k'); await page.waitForSelector('[data-palette]'); await page.mouse.click(30, 870); await until(page, `!document.querySelector('[data-palette]')`);
      assert.equal(await page.evaluate(() => document.activeElement?.className), 'studio-mark', 'focus goes back from a click outside');
      await palette(page, 'Toggle Focus'); await atPage(page, 'tia-companion'); await settle(page); assert.equal((await shell(page)).door, 'on');
      await palette(page, 'Toggle Focus'); await settle(page); assert.equal((await shell(page)).door, null);
      await palette(page, 'Toggle Focus'); await settle(page); assert.equal((await shell(page)).door, 'on');
    });
    await step('replay_from_palette', async () => {
      await page.focus('.topbar .studio-mark'); await palette(page, 'Replay First');
      await page.waitForSelector('[data-first-light="film"] [data-first-light-action="skip"]');
      await page.keyboard.press('Control+k'); assert.equal(await page.locator('[data-palette]').count(), 0, 'Cmd+K does nothing while the film covers LocAI');
      const focusInFilm = await page.evaluate(() => !!document.activeElement?.closest('.first-light'));
      await page.keyboard.press('Escape'); await noFilm(page);
      assert.equal(focusInFilm, true, 'the keyboard is in First Light, not on a control behind it');
    });
  } catch (e) {
    results.set('setup', e);
  } finally {
    await browser?.close().catch(() => {});
    server?.closeAllConnections(); server?.close();
    try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* the temp folder is the system's to clear */ }
  }
}
await inChromium();
for (const [name, id, ref] of [
  ['gate', 'a_fresh_open_lands_on_companion_under_the_black_page_and_escape_counts_as_today', 'App lastNavigation/openFirstLight → FirstLightOverlay gate'],
  ['return', 'enter_locai_has_the_keyboard_at_the_black_page_and_return_enters', 'FirstLightOverlay gate focus'],
  ['cadence', 'no_film_on_a_reload_a_same_day_tab_saved_navigation_or_open_link_and_one_the_next_day', 'App lastNavigation → firstLightDue'],
  ['motion', 'reduce_motion_and_calm_open_without_it_and_replay_still_plays', 'App → firstLightDue; CommandPalette → replayFirstLight'],
  ['geometry', 'the_front_door_puts_the_side_list_and_rail_away_and_quiets_the_bar', 'styles/102-v69-front-door.css; FocusStagePill; StudioTopBar'],
  ['elsewhere', 'every_other_place_has_the_whole_chrome', 'App data-front-door'],
  ['kept', 'the_choice_outlives_a_reload_and_first_light_puts_the_sidebars_away_again', 'utils/frontDoor; FirstLightSettings Replay → App goHome'],
  ['palette', 'cmd_k_filters_wraps_goes_closes_and_gives_focus_back', 'components/CommandPalette → App openFromPalette'],
  ['replay_from_palette', 'replay_from_cmd_k_takes_the_keyboard_into_the_film', 'CommandPalette → App replayFirstLight → FirstLightOverlay'],
] as const) {
  const claim = P(id, ref, 'production-mount');
  if (skipped) notRun(claim, `headless Chromium not available: ${skipped}`);
  else proves(claim, () => { const e = results.has('setup') ? results.get('setup') : results.has(name) ? results.get(name) : new Error('the drive did not reach it'); if (e) throw e; });
}
if (!skipped) proves(P('the_app_threw_nothing_in_the_drive', 'src/App.tsx in headless Chromium', 'production-mount'), () => assert.deepEqual(errors, []));
finishEvidenceSuite('v6.9 s4 · Desktop First Light, the front door and Cmd+K · $0');
