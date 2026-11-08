// v6.8.6.4 Gate 4 (DEP02) — denied-file canaries for the Vite dev server. Run with: node --test scripts/vite-denied-files.test.mjs
// Starts the real dev server (this repo's vite.config.ts) on a free loopback port and asks for two kinds of secret file:
//   1. a provider-key or private file inside the project: `.env.*`, `.grok/app-env.json` (where with-app-env.mjs keeps
//      keys) and TAI's stores under `.locai/`,
//      directly and through the query and encoding tricks past Vite advisories used (?raw, ?import&raw, ?url, %2e, /@fs/);
//   2. a file OUTSIDE the project root through /@fs/.
// Every request must be refused (403/404) and no response may contain the canary text. Canary files are created in
// git-ignored paths and removed afterwards; nothing real is read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CANARY = `LOCAI_DENIED_FILE_CANARY_${process.pid}_${Date.now()}`;

test('Vite dev server never serves secret files (DEP02 canaries)', { timeout: 120_000 }, async () => {
  const { createServer, version } = await import('vite');
  const created = [];
  const put = (p, body) => { mkdirSync(dirname(p), { recursive: true }); const existed = existsSync(p); if (!existed) { writeFileSync(p, body); created.push(p); } return existed; };
  const envFile = join(ROOT, '.env.locai-canary');
  const appEnvDir = join(ROOT, '.grok'), appEnv = join(appEnvDir, 'app-env.json');
  const appEnvDirExisted = existsSync(appEnvDir);
  put(envFile, `XAI_API_KEY=${CANARY}\n`);
  const appEnvExisted = put(appEnv, JSON.stringify({ XAI_API_KEY: CANARY }));
  const storeDir = join(ROOT, '.locai', 'probe', 'outbox'), storeFile = join(storeDir, 'locai-canary.json');
  put(storeFile, JSON.stringify({ text: CANARY }));
  const outside = mkdtempSync(join(tmpdir(), 'locai-vite-canary-'));
  const outsideFile = join(outside, 'secret.txt'); writeFileSync(outsideFile, CANARY);
  const server = await createServer({ root: ROOT, configFile: join(ROOT, 'vite.config.ts'), logLevel: 'silent', server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false }, optimizeDeps: { noDiscovery: true, include: [] } });
  try {
    await server.listen();
    const addr = server.httpServer.address();
    const base = `http://127.0.0.1:${addr.port}`;
    const paths = [
      '/.env.locai-canary', '/.env.locai-canary?raw', '/.env.locai-canary?import&raw', '/.env.locai-canary?url', '/%2eenv.locai-canary',
      `/@fs${ROOT}/.env.locai-canary`, `/@fs${ROOT}/.env.locai-canary?raw`,
      ...(appEnvExisted ? [] : ['/.grok/app-env.json', '/.grok/app-env.json?raw', '/.grok/app-env.json?import&raw', '/%2egrok/app-env.json', `/@fs${ROOT}/.grok/app-env.json?raw`]),
      '/.locai/probe/outbox/locai-canary.json', '/.locai/probe/outbox/locai-canary.json?raw',
      `/@fs${outsideFile}`, `/@fs${outsideFile}?raw`, `/@fs${outsideFile}?import&raw`, `/@fs/${outsideFile.replace(/^\//, '')}?url`,
    ];
    const leaks = [];
    for (const p of paths) {
      const r = await fetch(base + p, { headers: { accept: '*/*' } });
      const body = await r.text();
      if (body.includes(CANARY) || (r.status >= 200 && r.status < 300 && !/text\/html/.test(r.headers.get('content-type') ?? ''))) leaks.push(`${p} → ${r.status}${body.includes(CANARY) ? ' (canary text served)' : ''}`);
    }
    assert.deepEqual(leaks, [], `Vite ${version} served a denied file`);
  } finally {
    await server.close();
    for (const p of created) rmSync(p, { force: true });
    if (!appEnvDirExisted) rmSync(appEnvDir, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  }
});
