// ── artifactChecks.ts (v6.5) — DETERMINISTIC INTERACTIVE-WEB CHECKS ──────────
// Local files only. No network, no provider, no browser smoke. A check that
// cannot run is inconclusive, never a fail-the-worker claim.

import type { CheckResult } from './hub';
import {parse} from 'acorn';
import { defaultManifest, type InteractiveWebManifest } from './interactiveArtifact';
import { canonicalizeLocalRef, findLocalFile } from './localArtifactRef';

export interface ArtifactFile {
  name: string;
  text: string;
}

export interface InteractiveCheckContext {
  manifest?: InteractiveWebManifest;
  files: ArtifactFile[];
}

const LOCAL_REF = /(?:src|href)\s*=\s*["'](?!https?:|data:|blob:|mailto:|#)([^"']+)["']/gi;
const REMOTE_REF = /(?:src|href)\s*=\s*["'](https?:[^"']+)["']/gi;
const REMOTE_IMPORT = /(?:import\s+(?:[^'"\n]+from\s+)?|import\s*\(\s*)["'](https?:[^"']+)["']/gi;

export function referencedLocalAssets(html: string): string[] {
  const out: string[] = [];
  let m: RegExpExecArray | null;
  const re = new RegExp(LOCAL_REF.source, LOCAL_REF.flags);
  while ((m = re.exec(html))) {
    const raw = m[1].split('?')[0].split('#')[0];
    const canon = canonicalizeLocalRef(raw);
    const name = canon.ok ? canon.name : raw;
    if (name && !out.includes(name)) out.push(name);
  }
  return out;
}

export function referencedRemoteAssets(source: string): string[] {
  const out: string[] = [];
  for (const re of [REMOTE_REF, REMOTE_IMPORT]) {
    const copy = new RegExp(re.source, re.flags);
    let m: RegExpExecArray | null;
    while ((m = copy.exec(source))) {
      if (m[1] && !out.includes(m[1])) out.push(m[1]);
    }
  }
  return out;
}


export function checkHtmlParses(html: string): CheckResult {
  const hasTag = /<[a-z][\s\S]*>/i.test(html);
  return {
    kind: 'project-file',
    passed: hasTag && /<\/?[a-z][^>]*>/i.test(html),
    target: 'index.html',
    detail: hasTag ? 'HTML contains markup' : 'HTML does not look like a document',
  };
}

const MODULE_SYNTAX = /^\s*(?:import\s*[\w{*'"]|export\s)/m;

/** Strip ES-module-only syntax so the body can be parsed (never executed). */
export function normalizeModuleSource(source: string): string {
  return source
    .replace(/^\s*import\s[^;]*?\sfrom\s*['"][^'"]+['"]\s*;?/gm, '')
    .replace(/^\s*import\s*['"][^'"]+['"]\s*;?/gm, '')
    .replace(/^\s*export\s*\*[^;]*?from\s*['"][^'"]+['"]\s*;?/gm, '')
    .replace(/^\s*export\s*\{[^}]*\}\s*(?:from\s*['"][^'"]+['"])?\s*;?/gm, '')
    .replace(/^(\s*)export\s+default\s+/gm, '$1void ')
    .replace(/^(\s*)export\s+(?=(?:async\s+)?function|class\b|const\b|let\b|var\b)/gm, '$1');
}

export function checkScriptSyntax(source: string, name: string): CheckResult {
  const isModule = MODULE_SYNTAX.test(source);
  try {
    if(source.length>2_000_000)return {kind:'project-file',passed:false,target:name,detail:`${name}: syntax check UNVERIFIED; source exceeds the 2 MB parser bound`,inconclusive:'unavailable'};
    // Pure parser only: no Function/eval, execution, browser privilege or network.
    parse(source,{ecmaVersion:'latest',sourceType:isModule?'module':'script'});
    return { kind: 'project-file', passed: true, target: name, detail: `${name} parses as JavaScript (Acorn 8.18.0, no execution)${isModule ? ' (module syntax)' : ''}` };
  } catch (e) {
    return {
      kind: 'project-file',
      passed: false,
      target: name,
      detail: `${name} syntax: ${e instanceof Error ? e.message : String(e)}`,
    };
  }
}

/** Local ES-module imports cannot load inside the srcdoc sandbox (no fetch). */
export function checkNoLocalModuleImports(source: string, name: string): CheckResult | null {
  const m = /(?:^|\n)\s*import\s[^;]*?from\s*['"](\.{0,2}\/[^'"]+|[\w-]+\.m?js)['"]|(?:^|\n)\s*import\s*\(\s*['"](\.{0,2}\/[^'"]+)['"]/.exec(source);
  if (!m) return null;
  const ref = m[1] ?? m[2];
  return {
    kind: 'project-file', passed: false, target: name,
    detail: `${name} imports local module ${ref}; the artifact sandbox cannot load module imports — use classic <script src> files`,
  };
}

const INLINE_SCRIPT = /<script\b(?![^>]*\ssrc\s*=)[^>]*>([\s\S]*?)<\/script\s*>/gi;

/**
 * v6.6.1 — the most common way a multi-file web artifact breaks: JavaScript
 * looks up an element id the HTML never defines (a different author wrote each
 * file). Literal lookups only. Pages that build ids dynamically are reported
 * but not failed, because a static check cannot prove them wrong.
 */
export function checkDomIdReferences(files: ArtifactFile[]): CheckResult | null {
  const htmlFiles = files.filter(f => /\.html?$/i.test(f.name));
  if (!htmlFiles.length) return null;
  const scripts = [
    ...files.filter(f => /\.m?js$/i.test(f.name)).map(f => f.text),
    ...htmlFiles.flatMap(f => [...f.text.matchAll(INLINE_SCRIPT)].map(m => m[1])),
  ];
  if (!scripts.length) return null;
  const everything = files.map(f => f.text).join('\n');
  const defined = new Set<string>();
  for (const m of everything.matchAll(/\bid\s*=\s*(?:"([\w:.-]+)"|'([\w:.-]+)'|([\w:.-]+)(?=[\s>/]))/g)) defined.add(m[1] ?? m[2] ?? m[3]);
  const js = scripts.join('\n');
  for (const m of js.matchAll(/\.id\s*=\s*['"`]([\w:.-]+)['"`]/g)) defined.add(m[1]);
  for (const m of js.matchAll(/setAttribute\(\s*['"`]id['"`]\s*,\s*['"`]([\w:.-]+)['"`]/g)) defined.add(m[1]);
  const dynamic = /\.id\s*=\s*(?!['"`][\w:.-]+['"`])\S|\bid\s*=\s*["']?\$\{|setAttribute\(\s*['"`]id['"`]\s*,\s*(?!['"`][\w:.-]+['"`])/.test(everything);
  const refs = new Set<string>();
  for (const m of js.matchAll(/getElementById\(\s*['"`]([\w:.-]+)['"`]\s*\)/g)) refs.add(m[1]);
  for (const m of js.matchAll(/querySelector(?:All)?\(\s*['"`]#([\w-]+)(?=[\s'"`.:[>+~,])/g)) refs.add(m[1]);
  if (!refs.size) return null;
  const missing = [...refs].filter(id => !defined.has(id));
  if (!missing.length) {
    return { kind: 'project-file', passed: true, target: 'dom-ids', detail: `all ${refs.size} element id${refs.size === 1 ? '' : 's'} the scripts look up exist` };
  }
  const list = missing.slice(0, 8).map(id => `#${id}`).join(', ');
  if (dynamic) {
    return { kind: 'project-file', passed: true, target: 'dom-ids', detail: `scripts look up ${list}, not found statically (ids are also built dynamically — not enforced)` };
  }
  return { kind: 'project-file', passed: false, target: 'dom-ids', detail: `scripts look up ${list} but no element defines ${missing.length === 1 ? 'that id' : 'those ids'}` };
}

export function checkInteractiveWeb(ctx: InteractiveCheckContext): CheckResult[] {
  const manifest = ctx.manifest ?? defaultManifest('Untitled', ctx.files.map(f => f.name));
  const results: CheckResult[] = [];


  results.push({
    kind: 'project-file',
    passed: !!findLocalFile(ctx.files, manifest.entry),
    target: manifest.entry,
    detail: !!findLocalFile(ctx.files, manifest.entry)
      ? `entry ${manifest.entry} exists`
      : `entry ${manifest.entry} is missing`,
  });

  for (const declared of manifest.files) {
    const present = !!findLocalFile(ctx.files, declared);
    results.push({
      kind: 'project-file',
      passed: present,
      target: declared,
      detail: present ? `manifest file ${declared} exists` : `manifest file ${declared} is missing`,
    });
  }

  const entry = findLocalFile(ctx.files, manifest.entry);
  if (entry) {
    results.push(checkHtmlParses(entry.text));
    for (const asset of referencedLocalAssets(entry.text)) {
      const present = !!findLocalFile(ctx.files, asset, manifest.entry);
      results.push({
        kind: 'project-file',
        passed: present,
        target: asset,
        detail: present ? `local asset ${asset} exists` : `broken local reference ${asset}`,
      });
    }
  }

  for (const file of ctx.files.filter(f => /\.m?js$/i.test(f.name))) {
    results.push(checkScriptSyntax(file.text, file.name));
    const imports = checkNoLocalModuleImports(file.text, file.name);
    if (imports) results.push(imports);
  }
  if (entry) {
    const ids = checkDomIdReferences(ctx.files);
    if (ids) results.push(ids);
  }

  const blob = ctx.files.map(f => f.text).join('\n');
  for (const url of referencedRemoteAssets(blob)) {
    results.push({
      kind: 'project-file',
      passed: false,
      target: url,
      detail: `unsupported remote dependency ${url}`,
    });
  }

  return results;
}

/** Benchmark-specific strings the odd-meter artifact should expose. Not visual. */
export const ODD_METER_MARKERS = [
  '5/8', '7/8', '9/8', '11/8',
  'tempo',
  'start',
  'stop',
  'group',
];

export function checkOddMeterBenchmark(files: ArtifactFile[]): CheckResult[] {
  const blob = files.map(f => f.text).join('\n').toLowerCase();
  return ODD_METER_MARKERS.map(marker => ({
    kind: 'project-file' as const,
    passed: blob.includes(marker.toLowerCase()),
    target: marker,
    detail: blob.includes(marker.toLowerCase())
      ? `benchmark marker ${marker} present`
      : `benchmark marker ${marker} missing`,
  }));
}

