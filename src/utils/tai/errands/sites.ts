// ── errands/sites.ts (v6.9 session 6) — the sites she can book on, by the names he calls them ──
// LocAI's own two names, not a reading of what he means. Pure; types only.
import type { BookingSite } from '../standing/client';

/** The site a text names, or null. */
export const siteNamed = (text: string): BookingSite | null => (/\bpark[\s-]?r[\s.]?d[\s.]?u\b/i.test(text) ? 'parkrdu' : /\bpractice (?:site|page|booking|parking)\b/i.test(text) ? 'practice' : null);
