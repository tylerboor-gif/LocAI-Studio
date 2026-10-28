// Screenshot-only loopback launcher. Dedicated ephemeral native/TTS fixtures; never owner voice storage.
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createLocalServices } from '../../../../scripts/locai-local-services.mjs';
const selfRoot = fileURLToPath(new URL('../../../../', import.meta.url));
const env = { LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_NATIVE_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'broker', LOCAI_TTS_FIXTURE: '1', LOCAI_TTS_FIXTURE_BEHAVE: 'all-downloaded', LOCAI_QWEN_FIXTURE: '1' };
const services = createLocalServices({ selfRoot, envValue: key => env[key] });
const server = createServer(async (req, res) => {
  const json = (code, body) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); };
  try { if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {}); }
  catch { if (!res.headersSent) json(500, { error: 'Screenshot fixture failed.' }); else res.end(); }
});
server.listen(8890, '127.0.0.1', () => process.stdout.write('Dedicated fixture visual launcher on 127.0.0.1:8890\n'));
const stop = async () => { await services.tai?.native.shutdown(); services.shutdown(); server.closeAllConnections(); server.close(() => process.exit()); };
process.on('SIGTERM', stop); process.on('SIGINT', stop);
