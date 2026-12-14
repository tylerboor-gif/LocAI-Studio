// ── scripts/probe/resume-commands.mjs (v6.8.8.9 session 1, Gate 0.4) — the probe commands Ty is given are real ──────────
// Cause (v6.8.8.8): RESUME.md named a probe stage that scripts/probe/probe-list.json did not hold, and Ty found it on his
// Mac. Every `npm run probe` line in RESUME.md is read here; each `--stage` must be a stage of the probe list and each
// `--only` a step of that stage. scripts/preflight.mjs runs this before every push and in CI, so a wrong command fails
// the push, whatever else the push changed.
import { readFileSync } from 'node:fs';

/** The `npm run probe` commands in a text: one per occurrence, with its stage and its --only steps (comma lists split). */
export function probeCommandsIn(text) {
  const out = [];
  for (const m of String(text ?? '').matchAll(/npm run probe(?![:\w-])([^`\n]*)/g)) {
    const args = m[1].trim().split(/\s+/).filter(Boolean);
    const value = i => args[i + 1] ?? '';
    const stage = args.includes('--stage') ? value(args.indexOf('--stage')) : null;
    const only = args.flatMap((a, i) => (a === '--only' ? value(i).split(',') : [])).map(x => x.trim()).filter(Boolean);
    out.push({ command: `npm run probe${m[1]}`.trim(), stage, only });
  }
  return out;
}

/** Problems with the probe commands of a text against a probe list ({ stages: { name: [step ids] } }): a command with
 *  no stage, a stage the list does not hold, an --only step that is not a step of its stage. Empty when all are real. */
export function probeCommandProblems(text, probeList) {
  const stages = probeList?.stages ?? {}, problems = [];
  for (const c of probeCommandsIn(text)) {
    if (!c.stage) { problems.push(`no --stage: ${c.command}`); continue; }
    if (!Object.hasOwn(stages, c.stage)) { problems.push(`stage "${c.stage}" is not in scripts/probe/probe-list.json: ${c.command}`); continue; }
    for (const step of c.only) if (!stages[c.stage].includes(step)) problems.push(`step "${step}" is not a step of stage "${c.stage}": ${c.command}`);
  }
  return problems;
}

/** The problems of RESUME.md, read from the checkout (`root` is the repository root). */
export function resumeProbeProblems(root = '.') {
  const list = JSON.parse(readFileSync(`${root}/scripts/probe/probe-list.json`, 'utf8'));
  return probeCommandProblems(readFileSync(`${root}/RESUME.md`, 'utf8'), list);
}
