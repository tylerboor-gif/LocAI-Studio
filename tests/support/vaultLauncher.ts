// v6.8.8.13 s3: a real launcher child with LocAI Vault's stand-in, for tests of the page's side.
// REAL: scripts/dev-local.mjs (guard, Zero-egress, the vault routes, the vault client, the rules). STAND-IN: LocAI Vault.app is
// scripts/tai-native/fixture-vault.mjs and every provider is one server on this machine that the test writes. Everything on 127.0.0.1.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer, type IncomingHttpHeaders, type ServerResponse } from 'node:http';
import { createServer as createNet, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export type Upstream = { path: string; method: string; host: string; headers: IncomingHttpHeaders; key: string; body: string };
export type Reply = (u: Upstream, res: ServerResponse) => void;

export async function providers(reply: Reply) {
  const got: Upstream[] = [];
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => {
      const u: Upstream = { path: req.url ?? '', method: req.method ?? '', host: String(req.headers['x-vault-host'] ?? ''), headers: req.headers,
        key: String(req.headers.authorization ?? req.headers['x-api-key'] ?? req.headers['x-goog-api-key'] ?? '').replace(/^Bearer /, ''), body: Buffer.concat(chunks).toString('utf8') };
      got.push(u); reply(u, res);
    });
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  return { got, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, close: async () => { server.closeAllConnections(); await new Promise(r => server.close(r)); } };
}

const freePort = () => new Promise<number>(resolve => { const s = createNet(); s.listen(0, '127.0.0.1', () => { const { port } = s.address() as AddressInfo; s.close(() => resolve(port)); }); });

export async function launcher(upstream: string, behave = '') {
  const port = await freePort(), dir = mkdtempSync(join(tmpdir(), 'locai-vault-launcher-'));
  mkdirSync(join(dir, 'store'), { recursive: true });
  const env = { ...process.env, LOCAI_LAUNCHER_TEST_PORT: String(port), LOCAI_LAUNCHER_ONLY: '1', LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_STORE_DIR: join(dir, 'store'), LOCAI_TAI_HOME_DIR: join(dir, 'home'),
    LOCAI_VAULT_FIXTURE: '1', LOCAI_VAULT_UPSTREAM: upstream, LOCAI_VAULT_BEHAVE: behave };
  const child = spawn(process.execPath, ['scripts/dev-local.mjs'], { cwd: process.cwd(), env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  await new Promise<void>((resolve, reject) => {
    const read = (c: Buffer) => { log += c; if (/listening on/.test(log)) resolve(); };
    child.stdout!.on('data', read); child.stderr!.on('data', read);
    child.once('exit', code => reject(new Error(`the launcher stopped (${code}): ${log.slice(-600)}`)));
  });
  const base = `http://127.0.0.1:${port}`;
  return {
    base, log: () => log,
    close: async () => { if (child.exitCode === null) { const gone = new Promise(r => child.once('exit', r)); child.kill('SIGTERM'); await gone; } rmSync(dir, { recursive: true, force: true }); },
  };
}
