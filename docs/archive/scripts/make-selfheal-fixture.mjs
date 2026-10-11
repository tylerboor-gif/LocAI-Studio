/**
 * v6.6.6 §5 — build the disposable self-heal fixture ZIP.
 *
 * Generated rather than committed as a binary so the bytes are auditable: a
 * fixture that qualifies the repair loop must itself be readable in the diff.
 * `math.js` is intentionally wrong; the whole point is a deterministic failure
 * with exactly one correct minimal repair.
 */
import AdmZip from 'adm-zip';
import { writeFileSync } from 'node:fs';

const files = {
  'math.js': 'export function add(a, b) {\n  return a - b;\n}\n',
  'test.js': "import { add } from './math.js';\nif (add(2, 3) !== 5) {\n  console.error('FAIL: add(2,3) should be 5, got ' + add(2, 3));\n  process.exit(1);\n}\nconsole.log('ok');\n",
  'package.json': JSON.stringify({ name: 'locai-selfheal-smoke', version: '1.0.0', type: 'module', scripts: { test: 'node test.js' } }, null, 2) + '\n',
  /* v6.6.6.1 §19.1 — the fixture repository carries its OWN frozen build plan
     with a machine-readable claim appendix, so the self-build chain runs the
     production parser, coverage and grader end to end. Its test emits an
     evidence packet through the same channel every LocAI suite uses. */
  'BUILD_PLAN.md': [
    '# Self-Heal Smoke v1.0.1 — Build Plan', '',
    '## 1. Defect', '',
    '`add(a, b)` returns `a - b`. It must return `a + b`, proven by `npm test`.', '',
    '## 2. Claims', '',
    '```yaml',
    'release: "1.0.1"',
    'schema: "locai-build-claims-v1"',
    '',
    'claims:',
    '  - id: math.add_correct',
    '    required: true',
    '    evidence: [production-behavior]',
    '',
    '  - id: docs.changelog',
    '    required: true',
    '    evidence: [artifact]',
    '```', '',
  ].join('\n'),
  'evidence.js': [
    "import { appendFileSync } from 'node:fs';",
    "export function proves(claimId, id, evidenceKind, passed, detail) {",
    "  const f = process.env.LOCAI_EVIDENCE_FILE;",
    "  if (f) appendFileSync(f, JSON.stringify({ claimId, id, passed, evidenceKind: passed ? evidenceKind : undefined, sourceRef: 'math.js:add', detail }) + '\\n');",
    "}",
    '',
  ].join('\n'),
  'CHANGELOG.md': '# Changelog\n\n## 1.0.0\n\n- initial\n',
};
/* The fixture's own test speaks the evidence contract: it names the plan
   claim it proves and emits `production-behavior` only when it actually passes. */
files['test.js'] = [
  "import { add } from './math.js';",
  "import { proves } from './evidence.js';",
  "import { existsSync } from 'node:fs';",
  "const ok = add(2, 3) === 5;",
  "proves('math.add_correct', 'math.add.returns_sum', 'production-behavior', ok, ok ? undefined : 'add(2,3) should be 5, got ' + add(2, 3));",
  "proves('docs.changelog', 'docs.changelog.present', 'artifact', existsSync('CHANGELOG.md'));",
  "if (!ok) { console.error('FAIL: add(2,3) should be 5, got ' + add(2, 3)); process.exit(1); }",
  "console.log('ok');",
  '',
].join('\n');

export const FIXTURE_FILES = Object.freeze(Object.keys(files).sort());
export const FIXTURE_BUG = { file: 'math.js', broken: 'return a - b;', fixed: 'return a + b;' };

const zip = new AdmZip();
const fixedTime = new Date('2026-01-01T00:00:00.000Z');
for (const [name, body] of Object.entries(files)) {
  zip.addFile(name, Buffer.from(body, 'utf8'));
  const entry = zip.getEntry(name);
  if (entry) entry.header.time = fixedTime;
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const out = process.argv[2] ?? 'tests/fixtures/LocAI-SelfHeal-Smoke.zip';
  const bytes = zip.toBuffer();
  writeFileSync(out, bytes);
  console.log(`${out} · ${Object.keys(files).length} files · ${bytes.length} B`);
}
