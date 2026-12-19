// ── scripts/probe/verify.mjs (v6.8.6.4 Gate 1b) — check a posted receipt without the owner ──
//
//   npm run probe:verify -- --sha <40-char sha> --stage <name> [--issue N] [--comment-file F] [--json]
//
// Reads the issue's comments through the GitHub API (token from GITHUB_TOKEN or GH_TOKEN; or `gh auth token`),
// finds the one comment for that commit and stage, and checks: receipt schema, commit, tree, payload hash, and the
// probe-list hash against the list at that commit. With --comment-file it checks a saved comment body instead.
// Exit 0 only for VERIFIED. A receipt that is honest about being INVALID verifies as LABELED_INVALID (exit 1).
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { REPOSITORY, extractReceipt, fullStageKeyPattern, isSha, isStage, payloadHash, receiptShapeProblems, sha256 } from './receipt.mjs';
import { upsertMarker } from '../github/mutations.mjs';
import { PROBE_LIST_PATH } from './kit.mjs';

export const VERDICTS = Object.freeze(['VERIFIED', 'LABELED_INVALID', 'REJECTED', 'DUPLICATE', 'NOT_FOUND']);

/**
 * @param comments  [{ id, body, author?, url? }]
 * @param facts     { treeOf: async sha => tree|null, probeListAt: async sha => Buffer|string|null }
 */
export async function verifyReceipt({ sha, stage, comments, facts }) {
  const checks = [];
  const check = (name, ok, detail = null) => { checks.push({ name, ok: !!ok, ...(detail ? { detail } : {}) }); return !!ok; };
  if (!isSha(sha) || !isStage(stage)) return { verdict: 'REJECTED', checks: [{ name: 'arguments', ok: false, detail: 'need a full 40-character --sha and a --stage' }] };
  /* v6.8.8.9 s9 (0.1): each run of a commit and stage posts its own comment (its key ends with the run's stamp); the
     newest run is the one checked. Two comments with the very same key are still a duplicate. */
  const pattern = fullStageKeyPattern(sha, stage);
  const found = comments.map(c => { const m = typeof c.body === 'string' ? pattern.exec(c.body) : null; return m ? { c, stamp: m[1] ?? '' } : null; }).filter(Boolean);
  if (!found.length) return { verdict: 'NOT_FOUND', checks: [{ name: 'comment', ok: false, detail: `no comment carries the receipt key for ${sha.slice(0, 12)} / ${stage}` }] };
  const newest = found.reduce((a, b) => (b.stamp > a.stamp ? b : a)).stamp;
  const matches = found.filter(x => x.stamp === newest).map(x => x.c);
  if (matches.length > 1) return { verdict: 'DUPLICATE', checks: [{ name: 'comment', ok: false, detail: `${matches.length} comments carry the same key: ${matches.map(c => c.id).join(', ')}` }] };
  const comment = matches[0];
  check('comment', true, `comment ${comment.id}${comment.author ? ` by ${comment.author}` : ''}`);

  const { receipt, error } = extractReceipt(comment.body);
  if (!check('receipt-block', !error, error)) return { verdict: 'REJECTED', checks, comment: comment.id };
  const shape = receiptShapeProblems(receipt);
  check('schema', !shape.length, shape.join(', ') || null);
  check('repo', receipt.repo === REPOSITORY);
  check('commit', receipt.commit === sha, receipt.commit === sha ? null : `receipt says ${receipt.commit}`);
  check('stage', receipt.stage === stage, receipt.stage === stage ? null : `receipt says ${receipt.stage}`);
  check('payload-hash', receipt.payloadSha256 === payloadHash(receipt), 'sha256 of the canonical receipt without its own hash');
  const tree = await facts.treeOf(sha);
  check('tree', tree && tree === receipt.tree, tree ? (tree === receipt.tree ? null : `commit's tree is ${tree}`) : 'could not read the commit');
  const list = await facts.probeListAt(sha);
  check('probe-list-hash', list !== null && sha256(list) === receipt.probeListSha256, list === null ? `no ${PROBE_LIST_PATH} at that commit` : null);
  const summary = { validity: receipt.validity, invalidReasons: receipt.invalidReasons, counts: receipt.counts, mac: receipt.mac, failed: (receipt.results ?? []).filter(r => r.status === 'fail').map(r => `${r.id}:${r.code}`) };
  if (checks.some(c => !c.ok)) return { verdict: 'REJECTED', checks, comment: comment.id, summary };
  return { verdict: receipt.validity === 'VALID' ? 'VERIFIED' : 'LABELED_INVALID', checks, comment: comment.id, summary };
}

// ── Facts from git (local clone) with a GitHub API fallback ──────────────────────────────────────────────────
export function gitFacts(root = process.cwd(), { api = null } = {}) {
  const git = args => spawnSync('git', args, { cwd: root, encoding: 'buffer', maxBuffer: 8 * 1024 * 1024 });
  const has = sha => git(['cat-file', '-e', `${sha}^{commit}`]).status === 0;
  return {
    async treeOf(sha) {
      if (has(sha)) { const r = git(['rev-parse', `${sha}^{tree}`]); if (r.status === 0) return String(r.stdout).trim(); }
      if (!api) return null;
      try { return (await api.json(`/repos/${REPOSITORY}/git/commits/${sha}`))?.tree?.sha ?? null; } catch { return null; }
    },
    async probeListAt(sha) {
      if (has(sha)) { const r = git(['show', `${sha}:${PROBE_LIST_PATH}`]); return r.status === 0 ? r.stdout : null; }
      if (!api) return null;
      try { return await api.raw(`/repos/${REPOSITORY}/contents/${PROBE_LIST_PATH}?ref=${sha}`); } catch { return null; }
    },
  };
}

export function githubApi(token, fetchImpl = fetch) {
  const headers = accept => ({ Accept: accept, 'X-GitHub-Api-Version': '2022-11-28', ...(token ? { Authorization: `Bearer ${token}` } : {}), 'User-Agent': 'locai-probe-verify' });
  const get = async (path, accept) => {
    const res = await fetchImpl(`https://api.github.com${path}`, { headers: headers(accept), redirect: 'follow' });
    if (!res.ok) throw new Error(`GitHub API ${res.status} for ${path.split('?')[0]}`);
    return res;
  };
  return {
    json: async path => (await get(path, 'application/vnd.github+json')).json(),
    raw: async path => Buffer.from(await (await get(path, 'application/vnd.github.raw+json')).arrayBuffer()),
    async comments(issue) {
      const all = [];
      for (let page = 1; page <= 30; page++) {
        const batch = await this.json(`/repos/${REPOSITORY}/issues/${issue}/comments?per_page=100&page=${page}`);
        all.push(...batch.map(c => ({ id: c.id, body: c.body, author: c.user?.login ?? null, url: c.html_url })));
        if (batch.length < 100) break;
      }
      return all;
    },
  };
}

function tokenFromEnvironment() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN;
  const r = spawnSync('gh', ['auth', 'token'], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
}

function issueFromList(buf) { try { return JSON.parse(String(buf)).trackingIssue ?? null; } catch { return null; } }

export async function main(argv = process.argv.slice(2), { log = console.log, fetchImpl } = {}) {
  const flag = n => { const i = argv.indexOf(`--${n}`); return i === -1 ? undefined : argv[i + 1]; };
  const sha = flag('sha'), stage = flag('stage'), file = flag('comment-file');
  if (!isSha(sha) || !isStage(stage)) { log('Usage: npm run probe:verify -- --sha <40-char sha> --stage <name> [--issue N] [--comment-file F] [--json]'); return 2; }
  const api = file ? null : githubApi(tokenFromEnvironment(), fetchImpl);
  const facts = gitFacts(process.cwd(), { api });
  let comments;
  if (file) comments = [{ id: 'file', body: readFileSync(file, 'utf8') }];
  else {
    const issue = Number(flag('issue') ?? issueFromList(await facts.probeListAt(sha)) ?? issueFromList(readFileSync(PROBE_LIST_PATH)));
    if (!Number.isSafeInteger(issue) || issue < 1) { log('No tracking issue: pass --issue N.'); return 2; }
    try { comments = await api.comments(issue); }
    catch (e) { log(`Could not read issue comments: ${e.message}`); return 2; }
  }
  const out = await verifyReceipt({ sha, stage, comments, facts });
  if (argv.includes('--json')) log(JSON.stringify(out, null, 2));
  else {
    log(`Probe receipt ${sha.slice(0, 12)} / ${stage}: ${out.verdict}`);
    for (const c of out.checks) log(`  ${c.ok ? 'ok  ' : 'FAIL'} ${c.name}${c.detail ? ` — ${c.detail}` : ''}`);
    if (out.summary) log(`  receipt: ${out.summary.validity} · ${out.summary.counts?.pass} pass · ${out.summary.counts?.fail} fail · ${out.summary.counts?.notRun} not run${out.summary.failed.length ? ` · failed: ${out.summary.failed.join(', ')}` : ''}`);
  }
  return out.verdict === 'VERIFIED' ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(await main());
