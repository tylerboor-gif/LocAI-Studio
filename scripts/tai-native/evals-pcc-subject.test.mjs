// v6.8.8.8 session 5, Gate Z (Z1), rule 15 (probe first): Ty's check-up, 12-11: the three private-cloud subjects ended "swift test
// exited 1 with no result", and nothing named the failing step. This runs the real check program for one private-cloud skill
// against a local stand-in for the launcher's `/tai/pcc/chat` stream (the NDJSON lines QwenSubject.send in Core.swift reads),
// where `swift` exists (the CI Mac), and fails with the last 40 lines of its own output so the CI log names the cause. Where there
// is no swift (the Linux container) it is NOT RUN, never a pass. Local, no network beyond 127.0.0.1, no model, made-up data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { swiftEnv } from './toolchain.mjs';

const PACKAGE = fileURLToPath(new URL('./evals', import.meta.url));
const haveSwift = () => { try { return spawnSync('swift', ['--version'], { stdio: 'ignore' }).status === 0; } catch { return false; } };

test('the private-cloud subject runs fast-lane-quality against a local stand-in and writes a result', async (t) => {
  if (!haveSwift()) { t.skip('NOT RUN: needs swift (macOS)'); return; }
  const server = createServer((req, res) => {
    req.resume();
    req.on('end', () => { res.writeHead(200, { 'content-type': 'application/x-ndjson' }); res.write('{"type":"text","text":"Paris."}\n'); res.end('{"type":"completed"}\n'); });
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const out = mkdtempSync(join(tmpdir(), 'locai-evals-pcc-subject-')), file = join(out, 'result.json');
  const lines = [];
  const keep = (d) => { lines.push(...String(d).split('\n')); if (lines.length > 400) lines.splice(0, lines.length - 400); };
  try {
    const code = await new Promise((resolve) => {
      const child = spawn('swift', ['test', '--package-path', PACKAGE, '--filter', 'LocAIEvalsTests.fastLaneQuality'], {
        cwd: PACKAGE, stdio: ['ignore', 'pipe', 'pipe'],
        env: swiftEnv({ LOCAI_EVALS_SKILL: 'fast-lane-quality', LOCAI_EVALS_SUBJECT: 'pcc', LOCAI_EVALS_SIZE: 'quick', LOCAI_EVALS_OUT: file,
          LOCAI_EVALS_PCC_URL: `http://127.0.0.1:${server.address().port}/tai/pcc/chat`, LOCAI_EVALS_DATASETS: join(PACKAGE, 'datasets') }),
      });
      child.stdout.on('data', keep); child.stderr.on('data', keep);
      child.on('error', (e) => { keep(`spawn error: ${e?.message ?? e}`); resolve(-1); });
      child.on('exit', resolve);
    });
    const tail = () => `\n--- last 40 lines of swift test (stdout+stderr) ---\n${lines.filter(l => l !== '').slice(-40).join('\n')}`;
    assert.equal(code, 0, `swift test exited ${code} for the private-cloud subject${tail()}`);
    assert.ok(existsSync(file), `swift test exited 0 but wrote no result file${tail()}`);
    let r; try { r = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { assert.fail(`the result file does not parse (${e?.message})${tail()}`); }
    assert.ok(Array.isArray(r.samples), `the result has no samples array (keys: ${Object.keys(r ?? {}).join(', ')})${tail()}`);
  } finally { server.close(); }
});
