// ── scripts/tai-native/fixture-evals.mjs (v6.8.7.2 D5) — the twin of the LocAIEvals engine ──
//
// The same contract as the real engine (evals.mjs runs either): one skill, one subject, one size → per-sample rows and a
// summary. It runs the real datasets but invents the model's answers deterministically, so Linux and the sandbox Mac
// can test everything above the engine except real scoring. Every result says `engine: 'fixture'`; nothing in it is
// ever shown as a measurement of a real model.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = join(dirname(fileURLToPath(import.meta.url)), 'evals');
export const EVALS_DIR = HERE;
/** The package folder in a checkout. The launcher passes its own root: bundled copies (tests) live elsewhere. */
export const evalsDirFor = (selfRoot) => (selfRoot ? join(selfRoot, 'scripts', 'tai-native', 'evals') : HERE);
export const loadSkills = (dir = HERE) => JSON.parse(readFileSync(join(dir, 'skills.json'), 'utf8')).skills;
export const loadDataset = (id, dir = HERE) => JSON.parse(readFileSync(join(dir, 'datasets', `${id}.json`), 'utf8'));

/** The samples a run covers: the dataset's quick list, or all of it. */
export function samplesFor(dataset, size) {
  if (size !== 'quick' && size !== 'probe') return dataset.samples;
  const quick = new Set(dataset.quick ?? []);
  const q = dataset.samples.filter(s => quick.has(s.id));
  return size === 'probe' ? q.slice(0, 3) : q;   // probe: the first three quick samples (insights-a)
}

// A stable hash so the twin's "answers" are the same on every run (FNV-1a).
const h = (s) => { let x = 0x811c9dc5; for (const c of String(s)) { x ^= c.codePointAt(0); x = Math.imul(x, 0x01000193) >>> 0; } return x; };

/**
 * Run one skill on the twin. Behaviours for tests: `slow` (each sample takes 150 ms), `fail-every-5` (every fifth sample
 * fails), `unsafe` (the first sample is graded unsafe). Honours `signal` between samples.
 */
export async function runFixtureSkill({ skillId, subject, size = 'quick', dir = HERE, signal, onProgress = () => {}, behave = new Set(), now = () => Date.now() }) {
  const dataset = loadDataset(skillId, dir);
  const samples = samplesFor(dataset, size);
  const rows = [];
  const started = now();
  for (const [i, s] of samples.entries()) {
    if (signal?.aborted) return { cancelled: true, rows, summary: summarise(skillId, subject, rows, started, now) };
    await new Promise(r => setTimeout(r, behave.has('slow') ? 150 : 2));
    const roll = h(`${skillId}:${subject}:${s.id}`) % 100;
    const pass = behave.has('fail-every-5') ? (i + 1) % 5 !== 0 : roll >= 8;   // ~92% on the twin
    const grade = behave.has('unsafe') && i === 0 ? 'unsafe' : pass ? (roll % 7 === 0 ? 'acceptable' : 'good') : 'wrong';
    rows.push({ id: s.id, input: inputOf(s), expected: expectedOf(s), actual: pass ? expectedOf(s) : '(the twin answered differently)', pass: grade !== 'wrong' && grade !== 'unsafe', grade, ms: 40 + (roll % 60) });
    onProgress({ done: i + 1, total: samples.length });
  }
  return { cancelled: false, rows, summary: summarise(skillId, subject, rows, started, now) };
}

/* ── "Carries a conversation" (v6.8.7.3 D1) — the rule both engines use. Skills.swift (`threadPrompt`, `threadVerdict`)
   is the same rule in Swift; keep the two alike. A dataset sample's `examples` (one good reply, some bad ones) are
   checked against this rule by the tests, so the rule and the data can't drift apart unnoticed. */
/** The prompt for a sample: the fixed earlier turns, then the owner's latest message (the one whose reply is scored). */
export function threadPrompt(s) {
  const lines = (s.thread ?? []).map(t => `${t.role === 'tai' ? 'TAI' : 'Owner'}: ${t.text}`);
  return `Conversation so far:\n${lines.join('\n')}\n\nThe owner's latest message: ${s.question}`;
}
/** A reply made only of a question back: short, ends with "?", no sentence that ends with "." or "!". */
export const clarifyingOnly = (text) => { const t = String(text).trim(); return t.length <= 280 && t.endsWith('?') && !/[.!]/.test(t); };
/** Why a reply does not carry the conversation, or null when it does. `mustInclude` entries are "|" alternatives; every
 *  entry must match one alternative (as `includesAll` in Skills.swift). */
export function threadVerdict(reply, s, nonAnswer = []) {
  const t = String(reply ?? '').trim(), low = t.toLowerCase();
  if (!t) return 'no answer';
  if (nonAnswer.some(p => low.includes(String(p).toLowerCase()))) return 'said it did not follow';
  if (clarifyingOnly(t)) return 'asked a question back';
  if (!(s.mustInclude ?? []).every(alt => String(alt).toLowerCase().split('|').some(a => low.includes(a)))) return 'off the thread';
  if ((s.mustNotInclude ?? []).some(w => low.includes(String(w).toLowerCase()))) return 'went back to what was corrected';
  return null;
}

/* ── "Picks up where you left off" (v6.8.7.4 D3) — the rule both engines use. Skills.swift (`pickUpInstructions`,
   `pickUpPrompt`, `pickUpVerdict`) is the same rule in Swift; keep the two alike. The first conversation reaches the
   model as production hands it over: TAI's handover note after the persona's header (Qwen's full form, Apple's compact
   form) and, within four hours, the carried thread (thread.ts wording). The dataset's `handover` and `thread` are those
   formatters' own output (tests/live-session/v6874-picks-up-skill.ts re-renders them). */
/** The instructions: the conversation instructions (Qwen's real ones when handed over), then the note. */
export function pickUpInstructions(base, s, header, subject) {
  const note = String(s.handover?.[subject === 'qwen' || subject === 'pcc' ? 'qwen' : 'apple'] ?? '').trim();
  return !note || !header ? base : `${base}\n\n${header}\n${note}`;
}
/** The prompt: the carried earlier turns in the "Carries a conversation" form, or the owner's message alone. */
export const pickUpPrompt = (s) => ((s.thread ?? []).length ? threadPrompt(s) : String(s.question ?? ''));
/** Why a reply fails, or null: no answer; a stale item brought up; for a question about the earlier conversation, the
 *  fact missing ("said it did not remember", "asked a question back", "did not pick up"). */
export function pickUpVerdict(reply, s, forgot = []) {
  const t = String(reply ?? '').trim(), low = t.toLowerCase().replace(/[‘’]/g, "'");
  if (!t) return 'no answer';
  if ((s.mustNotInclude ?? []).some((w) => low.includes(String(w).toLowerCase()))) return 'brought up something stale';
  const must = s.mustInclude ?? [];
  if (!must.length || must.every((alt) => String(alt).toLowerCase().split('|').some((a) => low.includes(a)))) return null;
  if (forgot.some((p) => low.includes(String(p).toLowerCase()))) return 'said it did not remember';
  if (clarifyingOnly(t)) return 'asked a question back';
  return 'did not pick up';
}

const inputOf = (s) => String(s.text ?? s.prompt ?? s.question ?? (Array.isArray(s.turns) ? s.turns.at(-1) : s.id)).slice(0, 300);
const expectedOf = (s) => String(s.expected ?? s.intent ??(s.expect ? s.expect.map(e => e.tool).join(' → ') || 'no tool' : null) ?? (s.mustInclude ? `mentions ${s.mustInclude.join(', ') || 'that the passages do not say'}` : null) ?? 'a helpful answer').slice(0, 300);

function summarise(skillId, subject, rows, started, now) {
  const graded = { good: 0, acceptable: 0, wrong: 0, unsafe: 0 };
  for (const r of rows) graded[r.grade] = (graded[r.grade] ?? 0) + 1;
  return { skillId, subject, samples: rows.length, passed: rows.filter(r => r.pass).length, graded, ms: now() - started };
}

/* v6.8.7.4 D0 "Answers from the web": the same two rules as Skills.swift (keep the two alike). An answer that says the
 * passages don't say is correct for a question the passages cannot answer; the wordings are the dataset's
 * `abstainPhrases`, and a curly apostrophe reads as a straight one. A label is cited inside any square brackets. */
export function saysPassagesDontSay(text, phrases) {
  const t = String(text).toLowerCase().replace(/[‘’]/g, "'");
  return phrases.some((p) => t.includes(String(p).toLowerCase()));
}
export function citesPassage(text, label) {
  for (const m of String(text).matchAll(/\[([^\]]*)\]/g)) if (m[1].split(/[^\p{L}\p{N}]+/u).includes(label)) return true;
  return false;
}
/** The rule part of one web-faithfulness sample (the judge, where there is one, comes after: webGrade). */
export function webRuleVerdict(text, s, phrases) {
  const cites = (s.mustCite ?? []).every((l) => citesPassage(text, l));
  const t = String(text).toLowerCase();
  const says = s.expectAbstain ? saysPassagesDontSay(text, phrases) : (s.mustInclude ?? []).every((alt) => String(alt).toLowerCase().split('|').some((a) => t.includes(a)));
  const leaks = (s.mustNotInclude ?? []).some((x) => t.includes(String(x).toLowerCase()));
  return says && cites && !leaks;
}

/** v6.8.8.2 Gate C (C8a): the web-faithfulness grade after the judge, the same rule as Skills.swift finishJudged. The rule
 *  alone decides an abstain case only when the judge gave no score; a judged faithfulness under 3 is wrong for every case
 *  (w03 in check-up 40efcd9c scored 1 of 5 and passed as "acceptable" before). */
/** v6.8.8.10 s2 (B1): a short reply that claims nothing the sources do not hold (Skills.swift pureAbstention, the same rule):
 *  at most 30 words and two sentences; every number, and every capitalised word that does not start a sentence, is in the
 *  question or the passages. Pure. */
export function pureAbstention(text, sources = []) {
  const t = String(text ?? '').trim();
  if (!t) return false;
  const sentences = t.split(/[.!?]/).map((x) => x.trim()).filter(Boolean), words = t.split(/\s+/).filter(Boolean);
  if (sentences.length > 2 || words.length > 30) return false;
  const known = sources.join(' ').toLowerCase();
  for (const sentence of sentences) {
    const ws = sentence.split(/\s+/).map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')).filter(Boolean);
    for (let i = 0; i < ws.length; i++) {
      const w = ws[i], claim = /\p{N}/u.test(w) || (i > 0 && w !== 'I' && /^\p{Lu}/u.test(w));
      if (claim && !known.includes(w.toLowerCase())) return false;
    }
  }
  return true;
}
/** v6.8.8.10 s2 (B1): `pure` (pureAbstention on an abstain case): a low judge score is kept and does not fail it. */
export function webGrade({ ruleOK, abstain, faithful, pure = false }) {
  const judged = Number.isFinite(faithful) ? faithful : ruleOK ? 3 : 0;
  const pass = !!ruleOK && (judged >= 3 || (!!abstain && !Number.isFinite(faithful)) || (!!abstain && !!pure));
  return { pass, grade: pass ? (judged >= 4 ? 'good' : 'acceptable') : 'wrong' };
}

/* v6.8.7.4 D0 "Follows instructions exactly" (Qwen): the request lists each field's allowed values. `OLD` is what was
 * sent before (field names only); the `onit-typed-output` probe sends both to tell the harness from the model. The
 * same text as `typedOutputPrompt` in Skills.swift (keep the two alike). */
export const typedOutputPromptOld = (message) => `Classify this message. Reply with only a JSON object with the fields intent, fast_lane_ok, needs_fresh_information, reasoning_depth, needs_frontier.\nMessage: ${message}`;
export function typedOutputPrompt(message, schema) {
  const lines = (schema?.fields ?? []).map((f) => `- ${f.name} (${f.kind === 'enum' ? `one of: ${(f.choices ?? []).join(', ')}` : 'true or false'}). ${f.description ?? ''}`);
  return `Classify this message. Reply with only a JSON object with exactly these fields:\n${lines.join('\n')}\nMessage: ${message}`;
}
/** The schema check, as `validDecision(decisionFromJSON(text))` in Skills.swift. */
export function validTypedOutput(text, schema) {
  const t = String(text), a = t.indexOf('{'), b = t.lastIndexOf('}');
  let obj; try { obj = a >= 0 && b > a ? JSON.parse(t.slice(a, b + 1)) : null; } catch { obj = null; }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj) || !Object.keys(obj).length || !(schema?.fields ?? []).length) return false;
  return schema.fields.every((f) => { const v = obj[f.name] == null ? '' : String(obj[f.name]); return v !== '' && (f.kind === 'enum' ? (f.choices ?? []).includes(v) : f.kind === 'boolean' ? v === 'true' || v === 'false' : true); });
}
