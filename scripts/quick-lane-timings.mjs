// v6.8.8.5 session 2 (Gate 0): order the quick lane's queue by recorded duration. The sandbox Mac's quick-lane step
// prints every file's time (`quick lane time <file>:<ms>`, and the twenty slowest as `quick lane slowN <file>:<ms>`). This
// reads those lines from a run's log and writes them into scripts/quick-lane-data.json's timingsMs, which laneQueue orders by.
//
//   node scripts/quick-lane-timings.mjs --run <run id>     read the run's sandbox-ci job log over the REST API (gh)
//   node scripts/quick-lane-timings.mjs --log <file>       read a saved log
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LINE = /quick lane (?:time|slow\d+) ((?:tests|scripts)\/[A-Za-z0-9._/-]+):(\d+)\s*$/;

/** { file: ms } from a log's text; a file named twice keeps its last time. */
export function parseTimings(text) {
  const out = {};
  for (const l of String(text).split('\n')) { const m = LINE.exec(l.trim()); if (m) out[m[1]] = Number(m[2]); }
  return out;
}

/** The data with the recorded times written in (other files keep theirs) and a note naming the source. Pure. */
export function mergeTimings(data, timings, label) {
  const timingsMs = { ...data.timingsMs };
  for (const [f, ms] of Object.entries(timings)) if (Number.isFinite(ms) && ms > 0) timingsMs[f] = ms;
  const sorted = Object.fromEntries(Object.entries(timingsMs).sort(([a], [b]) => a.localeCompare(b)));
  const note = ` Recorded on the sandbox Mac (lane processes at once), ${Object.keys(timings).length} file(s): ${label}.`;
  return { ...data, about: `${String(data.about).replace(/ Recorded on the sandbox Mac[^.]*: [^.]*\./g, '')}${note}`, timingsMs: sorted };
}

function main(argv = process.argv.slice(2)) {
  const flag = n => { const i = argv.indexOf(`--${n}`); return i === -1 ? undefined : argv[i + 1]; };
  let text, label;
  if (flag('log')) { text = readFileSync(flag('log'), 'utf8'); label = `log ${flag('log').split('/').pop()}`; }
  else if (/^\d+$/.test(flag('run') ?? '')) {
    const jobs = spawnSync('gh', ['api', `repos/tylerboor-gif/LocAI-Studio/actions/runs/${flag('run')}/jobs`, '--jq', '.jobs[] | select(.name == "sandbox-ci") | .id'], { encoding: 'utf8' });
    const job = jobs.stdout.trim().split('\n')[0];
    if (!job) { console.error(`No sandbox-ci job in run ${flag('run')}: ${jobs.stderr.trim()}`); return 1; }
    const log = spawnSync('gh', ['api', `repos/tylerboor-gif/LocAI-Studio/actions/jobs/${job}/logs`], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
    if (log.status !== 0) { console.error(`Could not read the log of job ${job}: ${log.stderr.trim()}`); return 1; }
    text = log.stdout; label = `run ${flag('run')}`;
  } else { console.error('Usage: node scripts/quick-lane-timings.mjs --run <run id> | --log <file>'); return 2; }
  const timings = parseTimings(text);
  if (!Object.keys(timings).length) { console.error('No "quick lane time" or "quick lane slowN" lines in that log.'); return 1; }
  const path = join(ROOT, 'scripts/quick-lane-data.json');
  writeFileSync(path, `${JSON.stringify(mergeTimings(JSON.parse(readFileSync(path, 'utf8')), timings, label), null, 2)}\n`);
  console.log(`quick-lane-data.json: ${Object.keys(timings).length} recorded time(s) from ${label}.`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = main();
