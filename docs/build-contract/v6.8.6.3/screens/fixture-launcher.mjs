// Screenshot-only loopback launcher for v6.8.6.3 surfaces. Dedicated ephemeral native, shortcut, Qwen and TTS fixtures:
// never the owner's calendar, notes, shortcuts, memory or voices. Stop it after capturing.
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLocalServices } from '../../../../scripts/locai-local-services.mjs';
const selfRoot = fileURLToPath(new URL('../../../../', import.meta.url));
const env = { LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_NATIVE_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'broker', LOCAI_TTS_FIXTURE: '1', LOCAI_TTS_FIXTURE_BEHAVE: 'all-downloaded', LOCAI_QWEN_FIXTURE: '1',
  LOCAI_TAI_NATIVE_FIXTURE_BEHAVE: 'notes-shortcut,read-note-shortcut', LOCAI_TAI_MEMORY_DIR: mkdtempSync(join(tmpdir(), 'locai-shot-mem-')), LOCAI_TAI_ACTIVITY_DIR: mkdtempSync(join(tmpdir(), 'locai-shot-act-')) };
const services = createLocalServices({ selfRoot, envValue: key => env[key] });
const server = createServer(async (req, res) => {
  const json = (code, body) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); };
  try { if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {}); }
  catch { if (!res.headersSent) json(500, { error: 'Screenshot fixture failed.' }); else res.end(); }
});
server.listen(8890, '127.0.0.1', () => process.stdout.write('Dedicated v6.8.6.3 fixture visual launcher on 127.0.0.1:8890\n'));
const stop = async () => { await services.tai?.native.shutdown(); services.shutdown(); server.closeAllConnections(); server.close(() => process.exit()); };
process.on('SIGTERM', stop); process.on('SIGINT', stop);
