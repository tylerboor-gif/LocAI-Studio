// ── shortcutIntents.ts (v6.8.6 Gate D) — deterministic recognition of the owner's shortcut requests ──
// "run my Morning Brief shortcut", "run Morning Brief", "use Summarize Clipboard on this: …", "check for new shortcuts",
// "help me make a shortcut that …". Model output never runs a shortcut; only these owner phrases, matched against the
// owner's APPROVED shortcuts (the run path checks approval again at execution).
import { personaWrittenNamePattern } from './personaRecord';

export type ShortcutRequest =
  | { kind: 'run'; query: string; input: string | null; explicit: boolean }
  | { kind: 'refresh' }
  | { kind: 'recipe'; goal: string };

// v6.8.8 Gate T (item 8): her name comes from the persona record (TIA as well as TAI).
const LEAD = new RegExp(`^\\s*(?:(?:hey|ok(?:ay)?)\\s+)?(?:(?:${personaWrittenNamePattern()})[\\s,.:!-]+)?(?:please\\s+)?(?:(?:can|could|would|will)\\s+you\\s+)?(?:please\\s+)?`, 'i');
const tidy = (s: string) => s.replace(/[“”"‘’']/g, '').replace(/\s+/g, ' ').trim().replace(/[.?!,]+$/, '').trim();

export function shortcutRequest(text: string): ShortcutRequest | null {
  const t = text.replace(LEAD, '');
  if (/\b(?:check|look)\s+for\s+(?:any\s+)?new\s+shortcuts\b|\b(?:refresh|reload|rescan)\s+(?:my\s+|the\s+)?shortcuts\b|\bany\s+new\s+shortcuts\b/i.test(t)) return { kind: 'refresh' };
  const recipe = /\b(?:help\s+me\s+)?(?:make|create|build|write|draft|design)\s+(?:me\s+)?(?:a|an|one)\s+(?:new\s+)?shortcut\s+(?:that|to|which|for|so)\b\s*(.+)$/i.exec(t);
  if (recipe && tidy(recipe[1]).length >= 3) return { kind: 'recipe', goal: tidy(recipe[1]).slice(0, 400) };
  // use X on this: …  /  run X on this: …  /  run X with: …
  const use = /^(?:use|run)\s+(?:my\s+|the\s+)?(.+?)(?:\s+shortcut)?\s+(?:on|with)\s+(?:this|that|the following)\s*[:,-]\s*([\s\S]+)$/i.exec(t);
  if (use && tidy(use[1])) return { kind: 'run', query: tidy(use[1]), input: use[2].trim().slice(0, 20000), explicit: true };
  const run = /^run\s+(?:my\s+|the\s+)?(.+?)(\s+shortcut)?\s*[.?!]*\s*$/i.exec(t);
  if (run && tidy(run[1])) return { kind: 'run', query: tidy(run[1]), input: null, explicit: !!run[2] };
  return null;
}

const GENERIC = new Set(['my', 'the', 'a', 'shortcut', 'shortcuts', 'please', 'now', 'it', 'for', 'me']);
const words = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ').split(/\s+/).filter(w => w && !GENERIC.has(w));

/** Which approved shortcut the owner named: an exact name, else the names whose distinctive words the request carries
 *  (or that start with the request). Several candidates are ambiguous: TAI asks which. */
export function matchShortcut(query: string, names: readonly string[]): { match: string } | { ambiguous: string[] } | null {
  const q = query.toLowerCase().trim();
  const exact = names.filter(n => n.toLowerCase() === q);
  if (exact.length === 1) return { match: exact[0] };
  const qw = words(query);
  if (!qw.length) return null;
  const hits = names.filter(n => {
    const nw = words(n);
    return nw.length > 0 && (nw.every(w => qw.includes(w)) || qw.every(w => nw.includes(w)) || n.toLowerCase().startsWith(q));
  });
  if (hits.length === 1) return { match: hits[0] };
  if (hits.length > 1) {
    const full = hits.filter(n => words(n).every(w => qw.includes(w)) && qw.every(w => words(n).includes(w)));
    return full.length === 1 ? { match: full[0] } : { ambiguous: hits.slice(0, 5) };
  }
  return null;
}

/** The owner's answer to TAI's "Run X?" question. */
export const confirmsRun = (text: string) => /^\s*(?:yes|yeah|yep|yup|sure|ok(?:ay)?|go(?: ahead)?|do it|run it|please do|confirm(?:ed)?)\b/i.test(text) || /^\s*yes,?\s+run\b/i.test(text);
export const declinesRun = (text: string) => /^\s*(?:no|nope|nah|don'?t|do not|cancel|never ?mind|not now|stop)\b/i.test(text);
