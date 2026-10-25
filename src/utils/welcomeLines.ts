/** Shared Welcome phrases. Each surface owns its own visible rotation cadence. */
export const EYEBROW_LINES = Object.freeze([
  'Everything runs where you tell it to',
  'Your engines, one workspace',
  'Local first — nothing leaves unless you send it',
  'Your archive stays on this machine',
]);

export function greetingFor(d: Date): string {
  const h = d.getHours();
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

/** Calendar date in the owner's local time zone, rather than a UTC date sliced from an ISO timestamp. */
export function localDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
