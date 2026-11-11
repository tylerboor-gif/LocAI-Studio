// ── scripts/tai-native/browser-policy.mjs (v6.8.7.1 D2) — which addresses LocAI Browser may open ──
//
// The same rules the Swift app enforces in its navigation delegate (BrowserPolicy.swift), checked first by the launcher
// so a refused address never reaches the app. HTTPS only (App Transport Security's default). An http:// page is
// refused with that reason. Loopback http is allowed only when the app was started for the fixture pages
// (browser-sim and the tests). No credentials in the address, no other schemes.

export const BROWSER_LIMITS = Object.freeze({ maxElements: 150, nameChars: 80, observationTtlMs: 10_000, loadDeadlineMs: 12_000, extractMaxChars: 60_000, liveWidth: 640 });
export const HTTP_REFUSAL = 'LocAI Browser opens only secure (https) pages. This address is http, so it was not opened.';
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);

/** Normalise what the owner said ("apple.com", "www.bbc.co.uk/news") into an https URL, or null. */
export function addressFromWords(words) {
  let t = String(words ?? '').trim().replace(/[.,;!?]+$/, '');
  if (!t || /\s/.test(t) || t.length > 2000) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(t)) return t;
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d{2,5})?(\/\S*)?$/i.test(t)) return null;
  return `https://${t}`;
}

/** { ok, url } or { ok:false, code, reason }. */
export function checkBrowserUrl(raw, { allowLoopback = false } = {}) {
  let u;
  try { u = new URL(String(raw ?? '')); } catch { return { ok: false, code: 'invalid-url', reason: 'That is not a web address.' }; }
  if (u.protocol === 'about:' && u.href === 'about:blank') return { ok: true, url: u.href };
  if (u.username || u.password) return { ok: false, code: 'credentials-in-url', reason: 'Addresses with a name or password in them are not opened.' };
  if (u.protocol === 'https:') return u.hostname ? { ok: true, url: u.href } : { ok: false, code: 'invalid-url', reason: 'That is not a web address.' };
  if (u.protocol === 'http:') {
    if (allowLoopback && LOOPBACK.has(u.hostname)) return { ok: true, url: u.href };
    return { ok: false, code: 'http-refused', reason: HTTP_REFUSAL };
  }
  return { ok: false, code: 'scheme-refused', reason: `LocAI Browser opens web pages only, not ${u.protocol.replace(':', '')} addresses.` };
}

export const originOf = (url) => { try { return new URL(url).origin; } catch { return null; } };
