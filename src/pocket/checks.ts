// ── pocket/checks.ts (v6.8.8.14 session 1, Gate C) — five things only his iPhone can tell ──
//
// What a Home Screen app may do on iOS is partly undocumented and changes. Each check does the real thing once and says what happened,
// with the browser's own word for it when it fails. None of them changes anything of his: no sound becomes a message, the passkey opens
// nothing, the notice is this phone's own. A result is a pass only for what was seen; the rest is "unknown", never a guess.
import type { TalkLink } from './talk';
import { createTalk } from './talk';
import type { Sound } from './sound';
import type { PocketLink, PocketView } from './link';

export type Verdict = 'pass' | 'fail' | 'unknown';
export interface CheckResult { verdict: Verdict; line: string; facts: Array<[string, string]>; /** he can go on from here (say yes to something, or press once more) */ next?: 'take' | 'again' }
const ms = (n: number) => (n < 1000 ? `${Math.round(n)} ms` : `${(n / 1000).toFixed(1)} s`);
const named = (e: unknown) => { const x = e as { name?: string; message?: string }; return `${x?.name ?? 'Error'}: ${String(x?.message ?? e).slice(0, 200)}`; };
const wait = (t: number) => new Promise<void>(r => setTimeout(r, t));

/* ── 1. the microphone ── */
export const MIC_CHECK_MS = 3000;
/** Three seconds of sound to LocAI Voice and back, by the same code as Talk; then the Mac's own microphone must have her ears again. */
export async function checkMicrophone(o: { link: TalkLink; floor: () => string; sound: () => Sound; take?: boolean; runMs?: number; onLevel?: (n: number) => void; signal?: AbortSignal; bind: (voice: ReturnType<typeof createTalk>['voice'] | null) => void }): Promise<CheckResult> {
  const sent = new Map<number, number>(), rtts: number[] = []; let pieces = 0, live = 0, samples = 0, peak = 0, n = 0;
  const talk = createTalk({ link: o.link, sound: o.sound, check: true, onChange: () => undefined, onAck: seq => { const at = sent.get(seq); if (at !== undefined) { rtts.push(performance.now() - at); sent.delete(seq); } },
    onPiece: (pcm, level) => { sent.set(++n, performance.now()); pieces++; samples += pcm.length; if (pcm.some(v => v !== 0)) live++; for (const v of pcm) peak = Math.max(peak, Math.abs(v)); o.onLevel?.(level); } });
  o.bind(e => talk.voice(e));
  const left = () => talk.hidden(), away = () => { if (document.visibilityState === 'hidden') left(); };   // he left the screen, or the phone was locked: the microphone goes with him
  o.signal?.addEventListener('abort', left); globalThis.document?.addEventListener?.('visibilitychange', away);
  try {
    await talk.start({ take: o.take === true });
    const s = talk.state();
    if (s.phase === 'busy' && s.busy!.kind !== 'mac' && s.busy!.kind !== 'ambient') return { verdict: 'unknown', line: `Her ears are taken now (${s.busy!.kind === 'minutes' ? 'minutes at your Mac' : s.busy!.owner}), so the microphone here stayed shut. Try again later.`, facts: [['Your Mac said', s.busy!.why || 'busy']], next: 'again' };
    if (s.phase === 'busy') return { verdict: 'unknown', line: `Your Mac is listening through ${s.busy!.input}, so this iPhone’s microphone stayed shut. That is right. Run it here instead?`, facts: [['Your Mac said', s.busy!.why || 'busy'], ['Microphone here', 'not opened']], next: 'take' };
    if (s.phase !== 'listening') return { verdict: 'fail', line: s.why ?? 'It did not start.', facts: [['What failed', s.mic ? `the microphone (${s.mic})` : 'the start']] };
    await wait(o.runMs ?? MIC_CHECK_MS);
    const mid = talk.state(); if (mid.phase !== 'listening') return { verdict: 'fail', line: mid.why ?? 'It stopped by itself.', facts: [['Pieces sent', String(pieces)], ['Answered', String(rtts.length)]] };
    await wait(400);
    const a = await talk.end(), next = String(a?.result?.next ?? ''); for (let i = 0; i < 20 && o.floor() !== 'mac'; i++) await wait(100);
    const back = o.floor() === 'mac', mean = rtts.length ? rtts.reduce((x, y) => x + y, 0) / rtts.length : 0, heard = live > 0 && peak > 40;
    const facts: CheckResult['facts'] = [['Pieces of sound', `${pieces}, ${live} with sound in them (${samples} samples at 16 kHz)`], ['Loudest', `${Math.round(peak / 327.67)}% of full`], ['Answered by LocAI Voice', `${rtts.length} of ${pieces}${rtts.length ? `, ${ms(mean)} each on average` : ''}`],
      ['Your Mac’s microphone', back ? ({ resume: 'given back; its conversation went on', 'restart-ambient': 'given back; it listens for “Hey TIA” again', nothing: 'given back; it was not listening before', stop: 'given back; it was not listening before' }[next] ?? 'given back') : 'not said to be given back within 2 seconds']];
    if (!pieces || !heard) return { verdict: 'fail', line: pieces ? 'The microphone opened and gave only silence.' : 'The microphone opened and gave nothing.', facts };
    if (!rtts.length) return { verdict: 'fail', line: 'Sound went out, and LocAI Voice on your Mac did not answer.', facts };
    return back ? { verdict: 'pass', line: 'Your Mac heard this iPhone, and has its own microphone back.', facts } : { verdict: 'fail', line: 'Your Mac heard this iPhone, but did not say that it has its microphone back.', facts };
  } finally { o.bind(null); o.signal?.removeEventListener('abort', left); globalThis.document?.removeEventListener?.('visibilitychange', away); if (talk.state().phase !== 'off') void talk.end(); }
}

/* ── 2. a passkey ── */
const PASSKEY = 'tia-pocket:passkey-check';
const buf = (b: ArrayBuffer) => new Uint8Array(b), fresh = (n: number) => crypto.getRandomValues(new Uint8Array(n)) as Uint8Array<ArrayBuffer>;
/** Face ID by WebAuthn at this address: one made, then used. Safari may want a tap for each, so the second half can wait for the next press. */
export async function checkPasskey(host = location.hostname): Promise<CheckResult> {
  const facts: CheckResult['facts'] = [['Address', host]];
  if (typeof PublicKeyCredential === 'undefined' || !navigator.credentials) return { verdict: 'fail', line: 'This browser has no passkeys in a Home Screen app.', facts };
  try { facts.push(['Face ID offered', (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()) ? 'yes' : 'no']); } catch (e) { facts.push(['Face ID offered', named(e)]); }
  let id: Uint8Array<ArrayBuffer> | null = null; try { const k = localStorage.getItem(PASSKEY); if (k) id = Uint8Array.from(atob(k), c => c.charCodeAt(0)); } catch { /* none yet */ }
  if (!id) {
    try {
      const at = performance.now(), c = await navigator.credentials.create({ publicKey: { rp: { id: host, name: 'TIA (a check)' }, user: { id: fresh(16), name: 'phone-check', displayName: 'TIA phone check' }, challenge: fresh(32), pubKeyCredParams: [{ type: 'public-key', alg: -7 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, attestation: 'none', timeout: 60_000 } }) as PublicKeyCredential | null;
      if (!c) return { verdict: 'fail', line: 'No passkey was made, and no reason given.', facts };
      id = buf(c.rawId) as Uint8Array<ArrayBuffer>; localStorage.setItem(PASSKEY, btoa(String.fromCharCode(...id))); facts.push(['Making one', `worked, ${ms(performance.now() - at)}`]);
    } catch (e) { return { verdict: 'fail', line: 'This iPhone would not make a passkey here.', facts: [...facts, ['Making one', named(e)]] }; }
  } else facts.push(['Making one', 'worked before']);
  try {
    const at = performance.now(), c = await navigator.credentials.get({ publicKey: { rpId: host, challenge: fresh(32), allowCredentials: [{ type: 'public-key', id, transports: ['internal'] }], userVerification: 'required', timeout: 60_000 } }) as PublicKeyCredential | null;
    const data = c && buf((c.response as AuthenticatorAssertionResponse).authenticatorData), checked = !!data && (data[32]! & 4) === 4;
    facts.push(['Using it', `worked, ${ms(performance.now() - at)}`], ['Your face was checked', checked ? 'yes' : 'no']); localStorage.removeItem(PASSKEY);
    return checked ? { verdict: 'pass', line: 'Face ID can sign here. It opens nothing yet: spending stays on your Mac.', facts } : { verdict: 'fail', line: 'The passkey answered without checking your face, so it cannot stand for a yes.', facts };
  } catch (e) {
    const x = named(e); facts.push(['Using it', x]);
    return /NotAllowed/.test(x) ? { verdict: 'unknown', line: 'One was made. Safari wants another tap to use it: press Run once more.', facts, next: 'again' } : { verdict: 'fail', line: 'A passkey was made, and could not be used.', facts };
  }
}

/* ── 3. Wi-Fi to cellular ── */
export const LINE_CHECK_MS = 120_000;
/** What he does while it runs, said the whole time. The half minute is how long it usually takes; the watch itself goes on for two minutes. */
export const LINE_STEP = 'Running (30 s): swipe down Control Center, turn Wi-Fi OFF until cellular connects, then turn Wi-Fi back ON.';
/** v6.8.8.14 s2 (Gate 0.2): how the line stands, second by second, so he can see that it is being watched. */
export interface LineNow { /** the last answer's time there and back, ms */ ping: number | null; up: boolean; /** seconds without an answer */ silent: number; broke: number; resumed: number }
export const lineNowWords = (n: LineNow): string => [n.up ? (n.ping === null ? 'Asking your Mac…' : `Your Mac answers in ${ms(n.ping)}`) : `No line for ${n.silent} s`, n.resumed ? 'the line broke and came back' : n.broke ? 'the line broke; waiting for it to come back' : 'no break seen yet'].join(' · ');
/** Asks Home a small thing every second. When the line breaks and is back, says how long there was no answer and whether anything was missed. */
export async function checkLine(o: { link: Pick<PocketLink, 'send' | 'wake'>; view: () => PocketView; signal: AbortSignal; onStep: (line: string) => void; onNow?: (n: LineNow) => void; limitMs?: number; everyMs?: number }): Promise<CheckResult> {
  const v0 = o.view(); if (v0.line.state !== 'ready') return { verdict: 'fail', line: 'There is no line to begin with. Open TIA again when your Mac can be reached.', facts: [] };
  const every = o.everyMs ?? 1000, until = performance.now() + (o.limitMs ?? LINE_CHECK_MS), missed0 = v0.missed, epoch0 = v0.epoch; let lastAnswer = performance.now(), downAt = 0, asking = false, answers = 0, slowest = 0, stateWas = 'ready', ping: number | null = null, broke = 0;
  const tell = (up: boolean, resumed = 0) => o.onNow?.({ ping, up, silent: Math.round((performance.now() - lastAnswer) / 1000), broke, resumed });
  o.onStep(LINE_STEP); tell(true);
  const ask = async () => { if (asking) return; asking = true; const at = performance.now(), a = await o.link.send('spend', {}); asking = false; if (a.ok) { answers++; ping = performance.now() - at; slowest = Math.max(slowest, ping); lastAnswer = performance.now(); } };
  while (!o.signal.aborted && performance.now() < until) {
    const l = o.view().line;
    if (l.state !== 'ready' && stateWas === 'ready') { downAt = performance.now(); broke++; }
    tell(l.state === 'ready', l.state === 'ready' && downAt ? 1 : 0);
    if (l.state === 'ready' && downAt) {
      const noticed = performance.now() - downAt, silent = performance.now() - lastAnswer, v = o.view(), missed = v.missed - missed0, facts: CheckResult['facts'] = [['No answer for', ms(silent)], ['Back after the phone noticed', ms(noticed)], ['Came back with', l.resumed === 'delta' ? 'exactly what it missed (delta)' : 'the whole picture again (snapshot)'], ['Events missed', String(missed)], ['Same Home', v.epoch === epoch0 ? 'yes' : 'no, LocAI was restarted']];
      return l.resumed === 'delta' && missed === 0 ? { verdict: 'pass', line: `The line came back by itself in ${ms(noticed)}, and nothing was missed.`, facts } : { verdict: missed ? 'fail' : 'unknown', line: missed ? 'The line came back, but something was missed.' : 'The line came back with the whole picture, not only what was missed.', facts };
    }
    stateWas = l.state;
    if (l.state === 'ready') { void ask(); if (performance.now() - lastAnswer > 2500) o.link.wake(); }
    await wait(every);
  }
  return { verdict: 'unknown', line: answers ? 'The line never broke while this ran, so nothing was learned about coming back.' : 'Home did not answer.', facts: [['Answers', String(answers)], ['Slowest', ms(slowest)]], next: 'again' };
}

/* ── 4. the sealed preview ── */
/** What must hold, and what is said when it did not. */
export const SEALED: ReadonlyArray<readonly [key: string, holds: string, broke: string]> = [['script', 'A page’s own script runs', 'its script did not run'], ['fetch', 'It can ask the network for nothing', 'it reached the network'], ['beacon', 'It can fetch no picture', 'it fetched a picture'], ['storage', 'It can keep nothing', 'it could keep things'], ['cookies', 'It gets no cookie', 'it kept a cookie'], ['leave', 'It cannot take TIA’s place', 'it could take TIA’s place'], ['webrtc', 'It can open no direct connection (WebRTC)', 'it could open a direct connection (WebRTC)'], ['frames', 'Nor can a page made inside it', 'a page made inside it could open a direct connection']];
export type SealedReport = Record<string, { state: Verdict; detail: string }>;
export function judgeSealed(r: SealedReport, over: boolean): CheckResult {
  const facts = SEALED.map(([k, name]): [string, string] => [name, r[k] ? `${{ pass: 'yes', fail: 'NO', unknown: 'not sure' }[r[k]!.state]}${r[k]!.detail ? ` (${r[k]!.detail})` : ''}` : 'did not say']);
  const bad = SEALED.filter(([k]) => r[k]?.state === 'fail'), unsure = SEALED.filter(([k]) => r[k]?.state !== 'pass' && r[k]?.state !== 'fail');
  if (!r.script) return { verdict: 'fail', line: over ? 'The page came, and its script never ran.' : 'The page did not come.', facts };
  if (bad.length) return { verdict: 'fail', line: `Not sealed: ${bad.map(([, , b]) => b).join('; ')}.`, facts };
  return unsure.length ? { verdict: 'unknown', line: `It runs, and nothing got out. ${unsure.length === 1 ? 'One way out was' : `${unsure.length} ways out were`} not proven shut.`, facts } : { verdict: 'pass', line: 'The page runs, and every way out is shut.', facts };
}

/* ── 5. notices ── */
type Reg = ServiceWorkerRegistration & { pushManager?: PushManager };
export async function checkNotices(o: { registration?: () => Promise<Reg | null> } = {}): Promise<CheckResult> {
  const facts: CheckResult['facts'] = [], N = (globalThis as { Notification?: typeof Notification }).Notification;
  if (!('serviceWorker' in navigator)) return { verdict: 'fail', line: 'This browser runs nothing for a page that is closed.', facts };
  facts.push(['Allowed before', N ? N.permission : 'this browser has no notices']);
  const reg = await (o.registration ? o.registration() : Promise.race([navigator.serviceWorker.ready as Promise<Reg>, wait(5000).then(() => null)])).catch(() => null);
  facts.push(['The part that runs while TIA is closed', reg ? 'ready' : 'not ready within 5 seconds'], ['Push from your Mac possible (PushManager)', reg?.pushManager ? 'yes' : 'no']);
  if (!N || !reg) return { verdict: 'fail', line: N ? 'The part that shows notices did not start.' : 'No notices in this browser. In Safari that is expected: open TIA from the Home Screen.', facts };
  let p: NotificationPermission = N.permission; if (p === 'default') try { p = await N.requestPermission(); } catch (e) { facts.push(['Asking', named(e)]); }
  facts.push(['Allowed now', p]);
  if (p !== 'granted') return { verdict: 'fail', line: 'Notices are not allowed. You can change that in Settings › Notifications › TIA.', facts };
  try { await reg.showNotification('TIA', { body: 'This is what a notice from TIA looks like', tag: 'phone-check', icon: '/remote/icon-192.png', data: { id: 'phone-check' } }); facts.push(['Shown', 'yes, iOS took it']); } catch (e) { return { verdict: 'fail', line: 'iOS did not take the notice.', facts: [...facts, ['Shown', named(e)]] }; }
  try { facts.push(['Already subscribed', (await reg.pushManager?.getSubscription()) ? 'yes' : 'no']); } catch (e) { facts.push(['Already subscribed', named(e)]); }
  return reg.pushManager ? { verdict: 'pass', line: 'A notice was shown. Did you see it? Turn on Notices in This iPhone, and your Mac sends them too.', facts } : { verdict: 'unknown', line: 'A notice was shown by the phone itself, but your Mac could not send one here.', facts };
}

/** What he copies out for the next session. */
export const CHECK_NAMES = ['Home Screen microphone', 'Passkey (Face ID)', 'Wi-Fi to cellular', 'Sealed preview', 'Notices'] as const;
export function reportText(results: Array<CheckResult | null>, about: Array<[string, string]>): string {
  return ['TIA phone checks (v6.8.8.14)', ...about.map(([k, v]) => `${k}: ${v}`), ...CHECK_NAMES.flatMap((n, i) => { const r = results[i]; return ['', `${i + 1}. ${n}: ${r ? r.verdict.toUpperCase() : 'NOT RUN'}`, ...(r ? [r.line, ...r.facts.map(([k, v]) => `   ${k}: ${v}`)] : [])]; })].join('\n');
}
