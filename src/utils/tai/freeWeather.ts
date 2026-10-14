/** Dated upstream Open-Meteo terms + OpenAPI, Gate C evidence. Fixed read-only endpoint, no credential or LLM call. */
export const WEATHER_TOOL_ID = 'tai_weather_current';
export const WEATHER_SOURCE = 'https://open-meteo.com/';
export const WEATHER_TERMS = 'https://open-meteo.com/en/terms';
export const WEATHER_DISCLOSURE = 'Open-Meteo free API is eligible only for non-commercial use. Coordinates and your IP go to Open-Meteo; no microphone, conversation, API key or model request is sent. Weather is modelled current conditions, not a station observation. Confirm eligibility and the exact coordinates for this request. No paid fallback.';
const calls: number[] = [];
export async function currentWeather(args: Record<string, unknown>, signal: AbortSignal, fetchImpl: typeof fetch = fetch, now = Date.now()) {
  if (Object.keys(args).some(k => !['latitude','longitude','nonCommercial'].includes(k)) || args.nonCommercial !== true
      || typeof args.latitude !== 'number' || !Number.isFinite(args.latitude) || Math.abs(args.latitude) > 90
      || typeof args.longitude !== 'number' || !Number.isFinite(args.longitude) || Math.abs(args.longitude) > 180)
    throw new Error('Weather requires approved non-commercial eligibility and valid latitude/longitude only.');
  while (calls.length && calls[0] < now - 86400000) calls.shift();
  if (calls.length >= 50 || calls.filter(t => t > now - 60000).length >= 2) throw new Error('Local weather read allowance reached (2/minute, 50/day in this app runtime).');
  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
  calls.push(now);
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({ latitude: String(args.latitude), longitude: String(args.longitude), current: 'temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m', timezone: 'GMT', forecast_days: '1' }).toString();
  const res = await fetchImpl(url, { method: 'GET', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]) });
  if (!res.ok) throw new Error(`Open-Meteo unavailable (HTTP ${res.status}); no paid fallback.`);
  const reader = res.body?.getReader(); if (!reader) throw new Error('Weather response has no body');
  let bytes = 0, text = ''; const decoder = new TextDecoder();
  try { for (;;) { const r = await reader.read(); if (r.done) break; bytes += r.value.byteLength; if (bytes > 16000) throw new Error('Weather response exceeded its 16 KB bound'); text += decoder.decode(r.value, { stream: true }); } text += decoder.decode(); }
  finally { await reader.cancel().catch(() => undefined); }
  const raw = JSON.parse(text), c = raw.current, units = raw.current_units;
  const fields = ['temperature_2m','relative_humidity_2m','weather_code','wind_speed_10m'];
  const timestamp = typeof c?.time === 'string' ? Date.parse(`${c.time}Z`) : NaN;
  if (!Number.isFinite(timestamp) || Math.abs(now - timestamp) > 2 * 3600000 || fields.some(k => typeof c?.[k] !== 'number' || !Number.isFinite(c[k]) || typeof units?.[k] !== 'string'))
    throw new Error('Weather current data is incomplete/stale; no current-weather claim can be made.');
  return { toolId: WEATHER_TOOL_ID, source: WEATHER_SOURCE, terms: WEATHER_TERMS, attribution: 'Weather data by Open-Meteo.com · CC BY 4.0 · selected current fields',
    cost: 'free-noncommercial' as const, modelChargeUsd: 0, providerChargeUsd: 0, retrievedAt: now, conditionsAsOf: timestamp,
    scope: { latitude: args.latitude, longitude: args.longitude, egress: 'api.open-meteo.com', credentials: 'none' }, current: c, units };
}
