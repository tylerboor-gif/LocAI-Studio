// ── scripts/probe/probe.mjs (v6.8.6.4 Gate 1b) — `npm run probe -- --stage <name>` ──
//
// The one command the owner runs from the LocAI folder on the Mac:
//
//   npm run probe -- --stage foundations-a --sha <sha>   run the stage, show the post, ask, then post
//   npm run probe -- --stage foundations-a --no-post     run and save to the outbox only
//   npm run probe -- --stage foundations-a --resend      post the newest saved run for HEAD again (no re-run; v6.8.8.9 s9 0.1)
//   options: --issue N (default: trackingIssue in the probe list) · --no-ask (skip owner-observation questions)
//            --only <step id> (repeatable, v6.8.8 K2): run only that step of the stage, with the stage's set-up steps;
//            every other step reads NOT RUN · NOT_SELECTED on the receipt
//            --with-calls (v6.8.8.7 s2): also run the steps that spend Apple's cloud only when asked (`withCalls` in the
//            probe list); without it they read NOT RUN · ASKED_FOR_ONLY
//
// Results go to .locai/probe/outbox/ first. Raw probe output stays in .locai/probe/logs/ on the Mac.
import { createInterface } from 'node:readline/promises';
import { pathToFileURL } from 'node:url';
import { gitIdentity, newestOutbox, outboxRuns, produceReceipt, readOutbox, writeOutbox } from './kit.mjs';
import { isSha, isStage } from './receipt.mjs';

const USAGE = 'Usage: npm run probe -- --stage <name> [--sha <40-char sha>] [--only <step id>]... [--only-list <list>] [--model <local profile key>] [--with-calls] [--no-post] [--resend] [--issue N] [--no-ask]';
const STEP_ID = /^[a-z][a-z0-9-]{1,63}$/;

export async function main(argv = process.argv.slice(2), { root = process.cwd(), log = console.log, prompt, postWith } = {}) {
  const flag = n => { const i = argv.indexOf(`--${n}`); return i === -1 ? undefined : argv[i + 1]; };
  const has = n => argv.includes(`--${n}`);
  const stage = flag('stage'), sha = flag('sha'), issueArg = flag('issue'), onlyList = flag('only-list'), localModel = flag('model');   // v6.8.8.9 s4 (G5): --model <key>, a local profile for the local seat's measure   // v6.8.8.8 s2 (P4): one named list of a step that has lists
  // v6.8.8 K2 (item 1): --only is repeatable; a comma list is taken too.
  const only = argv.flatMap((a, i) => (a === '--only' ? String(argv[i + 1] ?? '').split(',') : [])).map(x => x.trim());
  if (!isStage(stage) || (sha !== undefined && !isSha(sha)) || (issueArg !== undefined && !/^\d+$/.test(issueArg)) || only.some(x => !STEP_ID.test(x)) || (onlyList !== undefined && !STEP_ID.test(onlyList)) || (localModel !== undefined && !/^[a-z0-9][a-z0-9.-]{1,40}$/.test(localModel))) { log(USAGE); return 2; }
  const interactive = !!prompt || (process.stdin.isTTY && process.stdout.isTTY);
  let rl = null;
  // v6.8.7.4 (R1, the close): a step's question can be cancelled (its `signal`): a step that times out takes its question
  // with it, so the terminal is free for the next step and for "Post it?".
  const ask = prompt ?? (interactive ? async (q, o = {}) => { rl ??= createInterface({ input: process.stdin, output: process.stdout }); return rl.question(`${q} `, o.signal ? { signal: o.signal } : {}); } : null);
  try {
    let entry, path;
    if (has('resend')) {
      const id = gitIdentity(root);
      path = id.commit && newestOutbox(root, id.commit, stage);   // 0.1: the newest run of this commit and stage
      entry = path && readOutbox(path);
      if (!entry) { log(`Nothing in the outbox for ${id.commit?.slice(0, 12) ?? 'this checkout'} / ${stage}. Run the stage first.`); return 1; }
    } else {
      const id = gitIdentity(root);
      // Corrective round 2 (Q5): a result of this part that was saved and never posted is offered first, never replaced.
      // 0.1: the newest saved run that was never posted (each run has its own file now, so nothing is replaced either way).
      let saved = null, savedPath = null;
      for (const run of id.commit ? outboxRuns(root, id.commit, stage) : []) { let e = null; try { e = readOutbox(run.path); } catch { e = null; } if (e?.state === 'pending') { saved = e; savedPath = run.path; break; } }
      if (saved && saved.state === 'pending' && ask && !has('no-post')) {
        log(`An earlier result of ${stage} on this commit was saved and never posted (${saved.receipt?.counts?.pass ?? '?'} pass · ${saved.receipt?.counts?.fail ?? '?'} fail · ${saved.receipt?.counts?.notRun ?? '?'} not run, finished ${saved.receipt?.finishedAt ?? 'earlier'}).`);
        const a = String(await ask('Post that one now (p), or run the part again and keep the earlier one as it is (r)? [p/r]')).trim().toLowerCase();
        if (a === 'p' || a === 'post') { entry = saved; path = savedPath; }
      }
      if (!entry) {
      log(`Checked-out commit: ${id.commit ?? 'NOT A GIT CHECKOUT'}`);
      log(`Tree: ${id.tree ?? '-'} · ${id.dirty ? 'UNCOMMITTED CHANGES (receipt will be INVALID)' : 'clean'}`);
      if (sha && sha !== id.commit) log(`Expected commit: ${sha} — HEAD does not match (receipt will be INVALID).`);
      log(only.length ? `Running stage ${stage}, only ${only.join(', ')} (and its set-up steps)…` : `Running stage ${stage}…`);
      let kept = null;
      ({ entry, path, keptUnposted: kept } = await produceReceipt({
        root, stage, expectedCommit: sha ?? null, issue: issueArg ? Number(issueArg) : null,
        ask: has('no-ask') ? null : ask, only: only.length ? only : null, withCalls: has('with-calls'), ...(onlyList ? { onlyList } : {}), ...(localModel ? { localModel } : {}), out: { write: (t) => log(String(t).replace(/\n$/, '')) },
        onResult: (r, def) => { log(`  ${r.status === 'pass' ? 'PASS   ' : r.status === 'fail' ? 'FAIL   ' : r.status === 'not-applicable' ? 'N/A    ' : 'NOT RUN'} ${def.title ?? r.id} · ${r.code} · ${Math.round(r.durationMs)} ms`); if (r.status !== 'pass') for (const [k, v] of Object.entries(r.detail ?? {})) log(`          ${k}: ${v}`); },
      }));
      if (kept) log(`The earlier unposted result was kept: ${kept.slice(root.length + 1)}`);
      }
    }
    const { receipt } = entry;
    log(`\nReceipt: ${receipt.validity}${receipt.invalidReasons.length ? ` (${receipt.invalidReasons.join(', ')})` : ''} · ${receipt.counts.pass} pass · ${receipt.counts.fail} fail · ${receipt.counts.notRun} not run`);
    log(`Saved to the outbox: ${path.slice(root.length + 1)}`);
    if (entry.state === 'blocked-privacy') { log(`NOT POSTING: the text matched a privacy check (${entry.privacyFindings.join(', ')}). Nothing left the Mac.`); return 1; }
    if (entry.state === 'posted' && !has('resend')) { log('Already posted.'); return 0; }
    if (has('no-post')) { log('Not posted (--no-post). Post it later with: npm run probe -- --stage ' + stage + ' --resend'); return 0; }
    if (!ask) { log('Not posted: posting needs you at the keyboard. Run it again in Terminal, or use --resend later.'); return 0; }

    log('\n──────── This exact text will be posted to GitHub ────────\n');
    log(entry.comment);
    log('\n──────────────────────────────────────────────────────────\n');
    const post = postWith ?? (async () => { const { macMutations } = await import('./post.mjs'); return macMutations(root); });
    const { postEntry } = await import('./post.mjs');
    const { service, mutations } = await post();
    const outcome = await postEntry({ service, mutations, entry, confirm: async p => {
      log(p.target ? `This updates this run's own receipt comment (comment ${p.target}); other runs' comments are left as they are.` : `This adds one new comment for this run; earlier runs' comments are left as they are.`);
      const a = String(await ask(`Post it to issue #${entry.issue}? macOS will then ask you to approve the exact write. [y/N]`)).trim().toLowerCase();
      return a === 'y' || a === 'yes';
    } });
    if (!outcome.posted) { log(`Not posted: ${outcome.reason}. It stays in the outbox.`); return outcome.reason === 'OWNER_DECLINED' ? 0 : 1; }
    writeOutbox(path, { ...entry, state: 'posted', postedAt: new Date().toISOString(), commentId: outcome.commentId, url: outcome.url });
    log(`${outcome.updated ? 'Updated' : 'Posted'}: ${outcome.url}`);
    return 0;
  } catch (e) {
    log(`Probe kit stopped: ${e?.message ?? e}`);
    return 1;
  } finally { rl?.close(); }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(await main());
