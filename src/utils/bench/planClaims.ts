import {parseOwnerAcceptanceChecklist,ownerAcceptanceRows} from './ownerChecklist';
// ── bench/planClaims.ts (v6.6.6.1 §3.2 / §A6) — THE PLAN IS THE AUTHORITY ───
//
// ⚠️ THE MISTAKE THIS FILE EXISTS TO PREVENT.
// Until v6.6.6.1 the release claim list was a hand-written TypeScript array
// (`REQUIRED_PLAN_CLAIMS` in planCoverage.ts). A required plan item could
// vanish from qualification because an engineer forgot to type it out, and the
// gate would still say PASS — it was grading the list somebody remembered to
// write, not the release that was promised.
//
// So the BUILD PLAN ITSELF is now parsed. The Markdown file is hashed, its
// machine-readable appendix is parsed from that exact frozen text, and the
// resulting claims are the only claim authority for the release.
//
// WHY A HAND-WRITTEN PARSER AND NOT A YAML LIBRARY (§A6).
// A general YAML parser accepts an enormous language: anchors, aliases, merge
// keys, multiple documents, implicit typing, block scalars, flow mappings. Most
// of that would parse *something* out of a malformed appendix rather than
// refusing it — and a grader that quietly accepts a plan it half-understood is
// the same failure in a new costume. This parser accepts the exact subset §30
// uses and REJECTS everything else loudly, by line number. It is deliberately
// boring. It adds no dependency and it runs in the browser.
//
// THE SUBSET, EXHAUSTIVELY:
//
//   release: "6.6.6.1"            top-level scalar, quoted or bare
//   schema: "locai-build-claims-v1"
//   claims:                       top-level sequence of mappings
//     - id: some.claim_id         required, first key of each item
//       required: true|false      required
//       resolution: OWNER_SMOKE   optional, OWNER_SMOKE | LIVE_CANARY
//       evidence: [a, b]          optional flow sequence
//       deferred_by: "reason"     optional, plan-authorized deferment
//
// Comments (`#` at start of a line or after whitespace outside quotes) and
// blank lines are ignored. Tabs are rejected: YAML forbids them for indentation
// and silently mis-indenting a claim is exactly the kind of near-miss that must
// fail loudly.
// Explicit additional_required_claims authoring lists admit only id/evidence.
// They normalize to this same claims schema with required:true; original bytes
// and source lines remain the authority, and two primary appendices still fail.

export const PLAN_CLAIM_PARSER_VERSION = 'locai-plan-claim-parser-2';
export const PLAN_CLAIM_SCHEMA = 'locai-build-claims-v1';

/**
 * §30's evidence vocabulary, exhaustively. A plan naming an evidence kind
 * outside this list is REJECTED rather than accepted-and-never-satisfiable: an
 * unknown kind can never be emitted by an assertion, so it would silently make
 * a required claim permanently unprovable.
 */
export const PLAN_EVIDENCE_KINDS = [
  'production-mount',
  'production-callsite',
  'production-behavior',
  'wire-request',
  'artifact',
  /* v6.6.6.4 §15.1 — the two WEAK kinds. A check that pattern-matches source
     text establishes `source-static`; a direct call into a helper establishes
     `helper-unit`. Both are honest, both are useful, and NEITHER satisfies a
     claim that demands one of the five behavioural kinds above. */
  'source-static',
  'helper-unit',
] as const;
export type PlanEvidenceKind = (typeof PLAN_EVIDENCE_KINDS)[number];

/** Resolutions a claim may declare when a machine cannot settle it. */
export const PLAN_RESOLUTIONS = ['OWNER_SMOKE', 'LIVE_CANARY'] as const;
export type PlanResolution = (typeof PLAN_RESOLUTIONS)[number];

export interface PlanClaim {
  id: string;
  required: boolean;
  /** Present when only a person or a live provider call can settle this. */
  resolution?: PlanResolution;
  /** Evidence kinds this claim demands. Empty is legal for a pure resolution. */
  evidence: PlanEvidenceKind[];
  /** The plan's own words permitting deferment. A deferment nobody wrote is not one. */
  deferredBy?: string;
  /** 1-based line of `- id:` inside the source Markdown, for error messages. */
  line: number;
  ownerText?:string;
  ownerSection?:string;
}

export interface PlanClaimManifest {
  release: string;
  schema: string;
  claims: PlanClaim[];
  parserVersion: string;
}

export class PlanClaimParseError extends Error {
  readonly line: number;
  constructor(message: string, line: number) {
    super(line > 0 ? `build plan line ${line}: ${message}` : message);
    this.name = 'PlanClaimParseError';
    this.line = line;
  }
}

// ── locating the appendix ──────────────────────────────────────────────────

/**
 * §3.2 — the appendix is a single fenced block in the plan Markdown. More than
 * one is an error rather than a guess: "which fence did the grader read?" is
 * not a question a release should be able to ask.
 *
 * Returns the fence body plus the 1-based line the body starts on, so every
 * later error can point at the real line of the real plan file.
 */
function yamlClaimFences(markdown:string):Array<{body:string;startLine:number}>{
  const lines = markdown.split(/\r?\n/);
  const fences: Array<{ start: number; end: number }> = [];
  let open = -1;
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (open === -1) {
      if (/^```ya?ml\s*$/i.test(t)) open = i;
      continue;
    }
    if (t === '```') { fences.push({ start: open, end: i }); open = -1; }
  }
  if (open !== -1) {
    throw new PlanClaimParseError('a yaml fence was opened and never closed.', open + 1);
  }
  return fences.map(({start,end})=>({body:lines.slice(start+1,end).join('\n'),startLine:start+2}));
}
export function locateClaimAppendix(markdown: string): { body: string; startLine: number } {
  const fences=yamlClaimFences(markdown);
  if (!fences.length) {
    throw new PlanClaimParseError(
      'the build plan contains no yaml-fenced claim appendix. A release cannot be graded against a plan that declares no claims.',
      0,
    );
  }
  if (fences.length > 1) {
    throw new PlanClaimParseError(
      `the build plan contains ${fences.length} yaml-fenced blocks. Exactly one machine-readable claim appendix is permitted, so there is no question which one the grader read.`,
      fences[1].startLine-1,
    );
  }
  return fences[0];
}

// ── scalar handling ────────────────────────────────────────────────────────

/** Strip an unquoted trailing comment. Quotes are respected. */
function stripComment(value: string): string {
  let inQuote = '';
  for (let i = 0; i < value.length; i++) {
    const c = value[i];
    if (inQuote) { if (c === inQuote) inQuote = ''; continue; }
    if (c === '"' || c === "'") { inQuote = c; continue; }
    if (c === '#' && (i === 0 || /\s/.test(value[i - 1]))) return value.slice(0, i);
  }
  return value;
}

function unquote(raw: string, line: number): string {
  const v = raw.trim();
  if (!v) return '';
  const q = v[0];
  if (q === '"' || q === "'") {
    if (v.length < 2 || v[v.length - 1] !== q) {
      throw new PlanClaimParseError(`unterminated ${q === '"' ? 'double' : 'single'} quote.`, line);
    }
    const inner = v.slice(1, -1);
    if (inner.includes(q)) {
      throw new PlanClaimParseError('escaped quotes are not part of the supported subset. Use a plain unquoted value.', line);
    }
    return inner;
  }
  if (/[:#]/.test(v)) {
    throw new PlanClaimParseError(`\`${v}\` contains ':' or '#' and must be quoted.`, line);
  }
  return v;
}

function parseBool(raw: string, key: string, line: number): boolean {
  const v = stripComment(raw).trim();
  if (v === 'true') return true;
  if (v === 'false') return false;
  throw new PlanClaimParseError(`\`${key}\` must be exactly true or false, not \`${v}\`.`, line);
}

/** `[a, b, c]` only. Block sequences for evidence are not in the subset. */
function parseFlowSequence(raw: string, key: string, line: number): string[] {
  const v = stripComment(raw).trim();
  if (!v.startsWith('[')) {
    throw new PlanClaimParseError(`\`${key}\` must be a flow sequence like [production-mount, artifact].`, line);
  }
  if (!v.endsWith(']')) {
    throw new PlanClaimParseError(`\`${key}\` flow sequence is not closed with ']'.`, line);
  }
  const inner = v.slice(1, -1).trim();
  if (!inner) return [];
  return inner.split(',').map(part => {
    const item = unquote(part, line);
    if (!item) throw new PlanClaimParseError(`\`${key}\` contains an empty entry.`, line);
    return item;
  });
}

// ── the parser ─────────────────────────────────────────────────────────────

const CLAIM_KEYS = new Set(['id', 'required', 'resolution', 'evidence', 'deferred_by']);
const TOP_KEYS = new Set(['release', 'schema', 'claims']);
const CLAIM_ID = /^[a-z][a-z0-9]*(?:[._][a-z0-9]+)*$/;

/**
 * §3.2 — parse the appendix body. `startLine` is the plan-file line the body
 * begins on, so every error names a line in the real document.
 */
export function parseClaimAppendix(body: string, startLine = 1,sourceLines?:number[]): PlanClaimManifest {
  const rows = body.split(/\r?\n/).map((text, i) => ({ text, line: sourceLines?.[i]??startLine + i }));

  let release = '';
  let schema = '';
  const claims: PlanClaim[] = [];
  let inClaims = false;
  let current: PlanClaim | null = null;
  let currentKeys=new Set<string>();
  const seenTop = new Set<string>();
  const seenIds = new Set<string>();
  let claimIndent = -1;

  const finish = () => {
    if (!current) return;
    if (!current.required && !current.resolution && !current.evidence.length && !current.deferredBy) {
      throw new PlanClaimParseError(
        `claim \`${current.id}\` declares no evidence, no resolution and no deferment. It could never be settled either way.`,
        current.line,
      );
    }
    if (current.required && !current.evidence.length && !current.resolution && !current.deferredBy) {
      throw new PlanClaimParseError(
        `required claim \`${current.id}\` names no evidence kind, no resolution and no deferment, so nothing could ever prove it.`,
        current.line,
      );
    }
    claims.push(current);
    current = null;
  };

  for (const row of rows) {
    if (row.text.includes('\t')) {
      throw new PlanClaimParseError('tabs are not permitted; YAML indentation must use spaces.', row.line);
    }
    const bare = stripComment(row.text);
    if (!bare.trim()) continue;

    const indent = bare.length - bare.trimStart().length;
    const trimmed = bare.trim();

    // ── top-level key ────────────────────────────────────────────────────
    if (indent === 0) {
      finish();
      inClaims = false;
      const m = /^([A-Za-z_][A-Za-z0-9_]*)\s*:(.*)$/.exec(trimmed);
      if (!m) throw new PlanClaimParseError(`expected a top-level \`key: value\`, found \`${trimmed}\`.`, row.line);
      const [, key, rest] = m;
      if (!TOP_KEYS.has(key)) {
        throw new PlanClaimParseError(`unsupported top-level key \`${key}\`. Only ${[...TOP_KEYS].join(', ')} are permitted.`, row.line);
      }
      if (seenTop.has(key)) throw new PlanClaimParseError(`duplicate top-level key \`${key}\`.`, row.line);
      seenTop.add(key);
      if (key === 'claims') {
        if (rest.trim()) throw new PlanClaimParseError('`claims:` must be followed by a block sequence, not an inline value.', row.line);
        inClaims = true;
        continue;
      }
      const value = unquote(rest, row.line);
      if (!value) throw new PlanClaimParseError(`\`${key}\` has no value.`, row.line);
      if (key === 'release') release = value; else schema = value;
      continue;
    }

    if (!inClaims) {
      throw new PlanClaimParseError(`indented content outside \`claims:\` is not part of the supported subset.`, row.line);
    }

    // ── a new claim ──────────────────────────────────────────────────────
    if (trimmed.startsWith('- ')) {
      if (claimIndent === -1) claimIndent = indent;
      else if (indent !== claimIndent) {
        throw new PlanClaimParseError(`claim entries must all start at the same indentation (expected ${claimIndent} spaces, found ${indent}).`, row.line);
      }
      finish();
      const m = /^-\s+id\s*:(.*)$/.exec(trimmed);
      if (!m) throw new PlanClaimParseError('each claim must begin with `- id: <claim.id>`.', row.line);
      const id = unquote(m[1], row.line);
      if (!CLAIM_ID.test(id)) {
        throw new PlanClaimParseError(`\`${id}\` is not a valid claim id (lowercase words joined by '.' or '_').`, row.line);
      }
      if (seenIds.has(id)) throw new PlanClaimParseError(`duplicate claim id \`${id}\`.`, row.line);
      seenIds.add(id);
      current = { id, required: false, evidence: [], line: row.line };
      currentKeys=new Set(['id']);
      continue;
    }

    // ── a key of the current claim ───────────────────────────────────────
    if (!current) throw new PlanClaimParseError('a claim key appeared before any `- id:` entry.', row.line);
    if (indent <= claimIndent) {
      throw new PlanClaimParseError(`claim keys must be indented further than their \`- id:\` line.`, row.line);
    }
    const m = /^([A-Za-z_][A-Za-z0-9_]*)\s*:(.*)$/.exec(trimmed);
    if (!m) throw new PlanClaimParseError(`expected a \`key: value\` inside claim \`${current.id}\`, found \`${trimmed}\`.`, row.line);
    const [, key, rest] = m;
    if (!CLAIM_KEYS.has(key)) {
      throw new PlanClaimParseError(`unsupported claim key \`${key}\` in \`${current.id}\`. Only ${[...CLAIM_KEYS].join(', ')} are permitted.`, row.line);
    }
    if (key === 'id') throw new PlanClaimParseError(`claim \`${current.id}\` declares \`id\` twice.`, row.line);
    if(currentKeys.has(key))throw new PlanClaimParseError(`duplicate claim key \`${key}\` in \`${current.id}\`.`,row.line);
    currentKeys.add(key);

    if (key === 'required') { current.required = parseBool(rest, 'required', row.line); continue; }
    if (key === 'deferred_by') {
      const reason = unquote(rest, row.line);
      if (!reason) throw new PlanClaimParseError('`deferred_by` must quote the plan\'s own reason for deferring.', row.line);
      current.deferredBy = reason;
      continue;
    }
    if (key === 'resolution') {
      const value = unquote(rest, row.line);
      if (!(PLAN_RESOLUTIONS as readonly string[]).includes(value)) {
        throw new PlanClaimParseError(`\`resolution: ${value}\` is not one of ${PLAN_RESOLUTIONS.join(', ')}.`, row.line);
      }
      current.resolution = value as PlanResolution;
      continue;
    }
    // evidence
    const kinds = parseFlowSequence(rest, 'evidence', row.line);
    for (const kind of kinds) {
      if (!(PLAN_EVIDENCE_KINDS as readonly string[]).includes(kind)) {
        throw new PlanClaimParseError(
          `\`${kind}\` is not a known evidence kind. An unknown kind can never be emitted by an assertion, so the claim could never be proven. Known kinds: ${PLAN_EVIDENCE_KINDS.join(', ')}.`,
          row.line,
        );
      }
    }
    if (new Set(kinds).size !== kinds.length) {
      throw new PlanClaimParseError(`claim \`${current.id}\` repeats an evidence kind.`, row.line);
    }
    current.evidence = kinds as PlanEvidenceKind[];
  }
  finish();

  if (!release) throw new PlanClaimParseError('the appendix declares no `release`.', 0);
  if (!schema) throw new PlanClaimParseError('the appendix declares no `schema`.', 0);
  if (schema !== PLAN_CLAIM_SCHEMA) {
    throw new PlanClaimParseError(`unsupported appendix schema \`${schema}\`; this parser understands \`${PLAN_CLAIM_SCHEMA}\`.`, 0);
  }
  if (!claims.length) throw new PlanClaimParseError('the appendix declares no claims.', 0);

  return { release, schema, claims, parserVersion: PLAN_CLAIM_PARSER_VERSION };
}

/** Parse a whole build-plan Markdown document. */
export function parseBuildPlanClaims(markdown: string): PlanClaimManifest {
  const owner=parseOwnerAcceptanceChecklist(markdown);if(owner)return owner;
  const fences=yamlClaimFences(markdown);
  const isAuthoring=(body:string)=>body.split(/\r?\n/).map(stripComment).find(l=>l.trim())?.trim()==='additional_required_claims:';
  const primary=fences.filter(f=>!isAuthoring(f.body));
  if(primary.length!==1){
    if(!fences.length)return parseClaimAppendix(locateClaimAppendix(markdown).body);
    throw new PlanClaimParseError('Exactly one machine-readable claim appendix is permitted; additional fences must be explicit additional_required_claims authoring lists.',primary[1]?.startLine??fences[0].startLine);
  }
  const manifest=parseClaimAppendix(primary[0].body,primary[0].startLine);
  const claims:PlanClaim[]=[],seen=new Set<string>();
  for(const fence of fences){
    let parsed=manifest;
    if(fence!==primary[0]){
      // Authoring lists are normalized into the EXISTING strict schema. This
      // admits only id/evidence, injects required:true and keeps real lines.
      const normalized=[`release: "${manifest.release}"`,`schema: "${manifest.schema}"`],lines=[fence.startLine,fence.startLine];
      for(const [i,text] of fence.body.split(/\r?\n/).entries()){
        const line=fence.startLine+i,trimmed=stripComment(text).trim();
        if(text.includes('\t'))throw new PlanClaimParseError('tabs are not permitted; YAML indentation must use spaces.',line);
        if(trimmed==='additional_required_claims:'){if(/^\s/.test(text))throw new PlanClaimParseError('additional_required_claims must be a top-level authoring list.',line);normalized.push('claims:');lines.push(line);continue;}
        if(trimmed&&!/^(-\s+id\s*:|evidence\s*:)/.test(trimmed))throw new PlanClaimParseError('additional_required_claims permits only id and evidence; every authored claim is required.',line);
        normalized.push(text);lines.push(line);
        const id=/^(\s*)-\s+id\s*:/.exec(text);
        if(id){normalized.push(`${id[1]}  required: true`);lines.push(line);}
      }
      parsed=parseClaimAppendix(normalized.join('\n'),fence.startLine,lines);
    }
    for(const claim of parsed.claims){if(seen.has(claim.id))throw new PlanClaimParseError(`duplicate claim id \`${claim.id}\` across authoring lists.`,claim.line);seen.add(claim.id);claims.push(claim);}
  }
  return {...manifest,claims};
}

// ── §4.3 — did the parser actually read the whole appendix? ────────────────

/**
 * ⚠️ A PARSER THAT SKIPS A CLAIM IS WORSE THAN NO PARSER.
 *
 * The whole point of §3.2 is that a required claim cannot silently disappear.
 * If the parser itself dropped a row — a bug, a subset it did not recognise and
 * wrongly ignored — the release would once again be graded against a list that
 * is shorter than the plan, only now with machine authority behind it.
 *
 * So the appendix is counted INDEPENDENTLY of the parser, by the crudest
 * possible means: how many `- id:` lines are in the fence? That count must
 * equal the number of parsed claims. Two different methods, one answer, or the
 * release stops.
 */
export function verifyParserCompleteness(markdown: string, manifest: PlanClaimManifest): string[] {
  const problems: string[] = [];
  if(/^# \d+\. (?:RELEASE ACCEPTANCE CHECKLIST|ACCEPTANCE CHECKLIST — CLOUD-SOL MUST REPORT EACH ITEM|RELEASE CLAIMS THAT MUST BE MACHINE-ACCOUNTED)\s*$/m.test(markdown)) {
    const section=markdown.split(/^# \d+\. (?:RELEASE ACCEPTANCE CHECKLIST|ACCEPTANCE CHECKLIST — CLOUD-SOL MUST REPORT EACH ITEM|RELEASE CLAIMS THAT MUST BE MACHINE-ACCOUNTED)\s*$/m)[1]?.split(/^# /m)[0]??'';
    const independentCount=[...section.matchAll(markdown.includes('RELEASE CLAIMS THAT MUST BE MACHINE-ACCOUNTED')?/^\d+\. .+$/gm:/^\s*-\s+\[[ xX]\]\s+.+$/gm)].length;
    const rows=ownerAcceptanceRows(markdown);
    if(independentCount!==manifest.claims.length)problems.push('Independent checkbox recount found an unparsed owner requirement.');
    if(rows.length!==manifest.claims.length)problems.push('Frozen owner acceptance requirements were omitted.');
    for(const r of rows){const c=manifest.claims.find(c=>c.id===r.id);if(!c||!c.required||c.line!==r.line||c.ownerText!==r.text||c.ownerSection!==r.group)problems.push(`Owner requirement ${r.id} changed or is missing at line ${r.line}.`);}
    return problems;
  }
  let fences:Array<{body:string;startLine:number}>;
  try { fences = yamlClaimFences(markdown); } catch (error) {
    return [error instanceof Error ? error.message : String(error)];
  }
  if(!fences.length)return ['The frozen plan has no machine-readable claim declaration.'];
  const authored=(body:string)=>body.split(/\r?\n/).map(stripComment).find(l=>l.trim())?.trim()==='additional_required_claims:';
  if(fences.filter(f=>!authored(f.body)).length!==1)return ['Exactly one machine-readable claim appendix is permitted; other YAML fences must be explicit required-claim authoring lists.'];
  // Validate grammar as well as raw recounting. Callers carrying a previously
  // parsed manifest must not attach a newly malformed/changed declaration.
  let declared:PlanClaimManifest;
  try{declared=parseBuildPlanClaims(markdown);}catch(error){return [error instanceof Error?error.message:String(error)];}
  // Recount ORIGINAL fences, never the normalized parser input. A broken
  // normalizer cannot hide a dropped authoring row from this independent check.
  const raw=fences.flatMap(f=>f.body.split(/\r?\n/).map((l,i)=>({text:stripComment(l).trim(),line:f.startLine+i,authored:authored(f.body)}))).filter(r=>/^-\s+id\s*:/.test(r.text));
  const rawIds=raw.map(r=>unquote(/^-\s+id\s*:(.*)$/.exec(r.text)![1],r.line));

  if (rawIds.length !== manifest.claims.length) {
    problems.push(
      `the appendix contains ${rawIds.length} \`- id:\` lines but the parser produced ${manifest.claims.length} claims. `
      + 'Plan content was omitted; qualification cannot proceed against a partial claim list.',
    );
  }
  const parsed = new Set(manifest.claims.map(c => c.id));
  for (const id of rawIds) {
    if (!parsed.has(id)) problems.push(`claim \`${id}\` appears in the plan but was not parsed.`);
  }
  raw.forEach((row,i)=>{const claim=manifest.claims.find(c=>c.id===rawIds[i]);if(claim&&claim.line!==row.line)problems.push(`claim \`${claim.id}\` has lost its original source line.`);if(claim&&row.authored&&!claim.required)problems.push(`authored claim \`${claim.id}\` must remain required.`);});
  for(const original of declared.claims){const claim=manifest.claims.find(c=>c.id===original.id);if(claim&&(claim.required!==original.required||claim.resolution!==original.resolution||claim.deferredBy!==original.deferredBy||JSON.stringify(claim.evidence)!==JSON.stringify(original.evidence)))problems.push(`claim \`${original.id}\` differs from its original required/evidence authority.`);}
  return problems;
}

/** Required claims, in plan order — the set a release must account for. */
export function requiredClaims(manifest: PlanClaimManifest): PlanClaim[] {
  return manifest.claims.filter(c => c.required && !c.deferredBy);
}

/** v6.6.6.4 §15.1 — kinds that prove something RAN through production code. */
export const BEHAVIORAL_EVIDENCE_KINDS: ReadonlySet<PlanEvidenceKind> = new Set<PlanEvidenceKind>([
  'production-mount', 'production-callsite', 'production-behavior', 'wire-request', 'artifact',
]);
/** v6.6.6.4 §15.1 — kinds a static or helper check may honestly emit. */
export const WEAK_EVIDENCE_KINDS: ReadonlySet<PlanEvidenceKind> = new Set<PlanEvidenceKind>(['source-static', 'helper-unit']);
