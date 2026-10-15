#!/usr/bin/env node
// LocAI v6.8.3 — FIXTURE speech helper. Same newline-JSON protocol as TaiSpeechHelper.swift, with no audio,
// no microphone and no model. Used only when LOCAI_TAI_SPEECH_FIXTURE=1 (tests). Every event says fixture:true.
import { createInterface } from 'node:readline';
const out = (type, f = {}) => process.stdout.write(JSON.stringify({ type, at: Date.now(), fixture: true, ...f }) + '\n');
let capturing = false, speaking = null, turn = 0;
const wordMs = Number(process.env.LOCAI_TAI_FIXTURE_WORD_MS || 40);
function stopSpeaking(cause) {
  if (!speaking) return false;
  const s = speaking; speaking = null; clearTimeout(s.timer);
  out('ttsEnded', { utteranceId: s.id, completed: false, heardText: s.words.slice(0, s.i).join(' '), heardMs: Date.now() - s.started, basis: 'synthesizer-range', stopLatencyMs: 1, cause });
  return true;
}
function step() {
  const s = speaking; if (!s) return;
  s.i++;
  out('ttsProgress', { utteranceId: s.id, heardText: s.words.slice(0, s.i).join(' '), heardMs: Date.now() - s.started, basis: 'synthesizer-range' });
  if (s.i >= s.words.length) { speaking = null; out('ttsEnded', { utteranceId: s.id, completed: true, heardText: s.words.join(' '), heardMs: Date.now() - s.started, basis: 'synthesizer-range' }); }
  else s.timer = setTimeout(step, wordMs);
}
createInterface({ input: process.stdin }).on('line', (line) => {
  let c; try { c = JSON.parse(line); } catch { return out('error', { code: 'bad-json', message: 'one JSON object per line' }); }
  switch (c.cmd) {
    case 'hello': return out('ready', { protocol: 'locai-tai-speech/1', transcriberAvailable: true, installedLocales: ['en-US'], os: 'fixture', microphone: 'granted' });
    case 'voices': return out('voices', { voices: [{ id: 'fixture.voice.ava', label: 'Ava (fixture)', locale: 'en-US', quality: 'enhanced' }] });
    case 'start': capturing = true; out('permission', { microphone: 'granted' }); return out('micStarted', { sampleRate: 44100, channels: 1, analyzerSampleRate: 16000, locale: c.locale || 'en-US' });
    case 'stop': if (capturing) { capturing = false; out('micStopped', { reason: 'stop' }); } return;
    case 'speak': stopSpeaking('superseded'); speaking = { id: c.utteranceId, words: String(c.text).split(/\s+/), i: 0, started: Date.now(), timer: null }; out('ttsStarted', { utteranceId: c.utteranceId }); speaking.timer = setTimeout(step, wordMs); return;
    case 'interruptionDiagnostics': return out('interruptionDiagnostics', { enabled: c.enabled === true, maxEvents: 128 });
    case 'interrupt': return out('interruptAck', { wasSpeaking: stopSpeaking(c.cause || 'interrupt') });
    case 'simulate': {
      if (!capturing) return out('error', { code: 'not-capturing', message: 'start capture first' });
      const id = `apple-u${++turn}`, words = String(c.text).split(/\s+/).filter(Boolean);
      out('speechStarted', { turnId: id });
      if (speaking && words.length >= 2) { const u = speaking.id; stopSpeaking('speech'); out('bargeIn', { cause: 'speech', detectedAt: Date.now(), utteranceId: u }); }
      for (let i = 1; i <= words.length; i++) out('partial', { turnId: id, text: words.slice(0, i).join(' '), cumulative: true });
      return out('final', { turnId: id, text: words.join(' ') });
    }
    case 'shutdown': stopSpeaking('shutdown'); if (capturing) out('micStopped', { reason: 'shutdown' }); return setTimeout(() => process.exit(0), 10);
    default: return out('error', { code: 'unknown-command', message: 'Unsupported verb' });
  }
}).on('close', () => process.exit(0));
