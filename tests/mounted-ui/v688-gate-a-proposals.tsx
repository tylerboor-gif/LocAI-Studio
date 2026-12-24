// v6.8.8 Gate A, item 2 — TIA's proposals on Today and "Ask TIA to gather the facts" (her packet) on a New models card, mounted.
// Real components, the real findings store (in memory), the real packet records; the web and the local model are fakes.
// $0, no network, no model.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { TaiToday } from '../../src/components/TaiToday';
import { NewModelsSpace } from '../../src/components/NewModelsSpace';
import { setAnalystBackingForTests, loadAnalyst, writeFinding, findingsNow } from '../../src/utils/tai/analyst/store';
import { DRAFT_KEPT_LINE, type ActionHost } from '../../src/utils/tai/analyst/actions';
import type { Finding } from '../../src/utils/tai/analyst/finding';
import { preparePacketFor } from '../../src/utils/tai/analyst/live';
import { resetPacketRunsForTests, setPacketRunner } from '../../src/utils/tai/analyst/runs';
import type { PacketWeb } from '../../src/utils/tai/analyst/packet';
import { recordRawCatalog, pendingDiscoveries, packetFor, __resetDiscoveriesForTests } from '../../src/utils/modelDiscovery';
import { __resetIntakeForTests } from '../../src/utils/modelIntake';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
globalThis.fetch = (async () => ({ ok: false, status: 404, json: async () => ({}) }) as Response) as typeof fetch;
const C = { claim: 'v688.gate_a.analyst_ui', evidence: 'production-mount' as const };
const settle = (ms = 40) => new Promise(r => setTimeout(r, ms));
const NOW = Date.now(), SHA = 'b'.repeat(40);
let mem: string | null = null;
setAnalystBackingForTests({ load: async () => mem, save: async t => { mem = t; } });

const mount = async (el: JSX.Element) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(el); await settle(60); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const q = (h: Element, sel: string) => h.querySelector(sel) as HTMLElement | null;
const qa = (h: Element, sel: string) => [...h.querySelectorAll(sel)] as HTMLElement[];
const click = async (el: Element | null) => { assert.ok(el, 'control present'); await act(async () => { (el as HTMLElement).click(); await settle(60); }); };
const text = (el: Element | null) => el?.textContent ?? '';

const addressed: Finding = { id: 'addressed:#13@bbbbbbb', subject: 'cleanup', kind: 'issue-addressed', code: 'addressed', title: 'Issue #13 may already be done', summary: 'Commit bbbbbbb (2026-11-21) looks like it already does what issue #13 asks.', createdAt: NOW, state: 'open',
  evidence: [{ kind: 'issue', ref: '13', url: 'https://github.com/o/r/issues/13' }, { kind: 'commit', ref: SHA, url: `https://github.com/o/r/commit/${SHA}` }], actions: ['open-in-work-queue', 'dismiss'], focusIssue: 13 };
const stopped: Finding = { id: 'job:job-a', subject: 'cleanup', kind: 'job-follow-up', code: 'stopped-job', title: '“Tides” stopped and wasn’t run again', summary: 'The Hub job “Tides” stopped.', createdAt: NOW - 1, state: 'open',
  evidence: [{ kind: 'job', ref: 'job-a' }], actions: ['make-draft-job', 'file-as-ticket', 'dismiss'], job: { name: 'Redo: Tides', goal: 'Tides' }, ticket: { title: 'Hub job stopped: Tides', type: 'task', description: 'd' } };

try {
  await provesAsync({ ...C, id: 'v688.a.today_proposals_evidence_and_actions', sourceRef: 'TaiToday Needs you › Idea rows (was TaiProposals) → analyst/actions.actOnProposal' }, async () => {
    await loadAnalyst(); await writeFinding(addressed); await writeFinding(stopped);
    const seen: string[] = []; let dirty = true;
    const host: ActionHost = {
      requestWorkQueueFocus: n => { seen.push(`focus:${n}`); }, ticketDraftDirty: async () => dirty, prefillTicket: t => { seen.push(`prefill:${t.title}`); }, openTicketSheet: () => { seen.push('sheet'); },
      openDraftJob: j => { seen.push(`draft:${j.name}`); return true; }, record: async e => { seen.push(`activity:${String((e.evidence as { action: string }).action)}`); },
    };
    // v6.8.8.6 s3 Gate T: TaiProposals is gone; TIA's proposals are the "Idea" rows of Today's one Needs you list (props: proposalHost).
    const m = await mount(<TaiToday proposalHost={host} />);
    try {
      assert.match(text(q(m.host, '#tai-today-needs-h')), /Needs you/);
      const rows = qa(m.host, '[data-tai-proposal]');
      assert.deepEqual(rows.map(r => r.getAttribute('data-kind')), ['idea', 'idea'], 'each proposal is an Idea row');
      assert.equal(rows.length, 2);
      const a = rows.find(r => r.getAttribute('data-tai-proposal') === addressed.id)!;
      assert.equal(q(a, 'a[data-tai-evidence="issue"]')!.getAttribute('href'), 'https://github.com/o/r/issues/13'); assert.equal(text(q(a, 'a[data-tai-evidence="issue"]')), '#13');
      assert.equal(q(a, 'a[data-tai-evidence="commit"]')!.getAttribute('href'), `https://github.com/o/r/commit/${SHA}`); assert.equal(text(q(a, 'a[data-tai-evidence="commit"]')), 'bbbbbbb');
      assert.deepEqual(qa(a, '[data-tai-proposal-action]').map(b => b.getAttribute('data-tai-proposal-action')), ['open-in-work-queue', 'dismiss'], 'only the actions that fit (the main one, then the quiet Dismiss)');
      const s = rows.find(r => r.getAttribute('data-tai-proposal') === stopped.id)!;
      assert.ok(q(s, 'button[data-tai-evidence="job"]'), 'a job is a button that opens it');
      assert.deepEqual(qa(s, '[data-tai-proposal-action]').map(b => b.textContent), ['Make a draft job', 'Dismiss'], 'the main action and Dismiss are on the row');
      await click(q(s, '[data-tai-need-more] button.ui-detail-pill'));
      assert.deepEqual(qa(document, '.ui-detail-popover [data-tai-proposal-action]').map(b => b.textContent), ['File as a ticket'], 'the other action is under More');
      await click(document.querySelector('.ui-popover-backdrop'));
      assert.equal(qa(m.host, 'input[type="checkbox"], select, details').length, 0, 'no checkbox, native select or caret fold');
      // File as a ticket over Ty's own draft: kept, said on the proposal.
      await click(q(s, '[data-tai-need-more] button.ui-detail-pill'));
      await click(document.querySelector('.ui-detail-popover [data-tai-proposal-action="file-as-ticket"]'));
      assert.equal(text(q(s, '[data-tai-need-note]')), DRAFT_KEPT_LINE); assert.ok(!seen.some(x => x.startsWith('prefill') || x === 'sheet'), 'the draft is not touched');
      dirty = false;
      await click(q(m.host, `[data-tai-proposal="${stopped.id}"] [data-tai-proposal-action="make-draft-job"]`));
      assert.ok(seen.includes('draft:Redo: Tides')); assert.equal(q(m.host, `[data-tai-proposal="${stopped.id}"]`), null, 'acted: it leaves the list');
      assert.match(text(q(m.host, '[data-tai-proposals-status]')), /hasn’t started/);
      await click(q(m.host, `[data-tai-proposal="${addressed.id}"] [data-tai-proposal-action="open-in-work-queue"]`));
      assert.ok(seen.includes('focus:13'));
      assert.ok(q(m.host, '[data-tai-today-needs-empty]'), 'nothing left to propose');
      assert.deepEqual(seen.filter(x => x.startsWith('activity:')), ['activity:file-as-ticket', 'activity:make-draft-job', 'activity:open-in-work-queue'], 'each press is recorded');
      assert.deepEqual(findingsNow().map(f => f.state).sort(), ['acted', 'acted']);
    } finally { await m.unmount(); document.querySelectorAll('.ui-detail-popover').forEach(e => e.remove()); }
  });

  await provesAsync({ ...C, id: 'v688.a.new_models_card_packet', sourceRef: 'NewModelsSpace FactTable ← analyst/live.preparePacketFor; Confirm → confirmPacketPrices' }, async () => {
    __resetDiscoveriesForTests(); __resetIntakeForTests(); resetPacketRunsForTests();
    recordRawCatalog('openai', [{ id: 'gpt-9.9-astra-fixture', displayName: 'GPT-9.9 Astra Fixture' }]);
    const tzWas = process.env.TZ; process.env.TZ = 'America/New_York';   // v6.8.8 close (F9): Ty's zone, UTC-5 in November
    const m = await mount(<NewModelsSpace />);
    try {
      const card = () => q(m.host, '[data-discovery="openai:gpt-9.9-astra-fixture"]')!;
      /* v6.8.8.12 session 2A (B3): on a new card the ask is the step's one primary button. */
      const ask = () => q(card(), '[data-primary="gather"]');
      assert.equal(text(ask()), 'Gather facts');
      assert.ok(!/packet/i.test(text(card())), 'plain words on the card');
      // The real button, on a Mac where web pages are off (the launcher does not answer here): it says so and reads nothing.
      // The card is a Hub surface and only asks (analyst/runs.ts requestPacketRun); TIA's host runs it. Here the runner is
      // registered exactly as TaiAppHost registers it (the TIA-only Shortcuts boundary: the Hub never imports the runner).
      const undo = setPacketRunner(async target => { await preparePacketFor(target as never, { requestedBy: 'owner-intent' }); });
      await click(ask());
      await act(async () => { await settle(200); });
      undo();
      assert.match(text(q(card(), '[data-tia-packet-web-off]')), /Web pages are off in Abilities, so TIA read nothing/);
      // With pages (fakes): every fact with its page and date, or unknown after looking; the price waits for Confirm.
      // v6.8.8 close (F8): a price is kept only from the provider's own site, so the page is OpenAI's (was example.test).
      // F9: read at 01:46 UTC on the 23rd, which is the 22nd in a UTC-5 zone; the card and the summary show the same day.
      const page = { url: 'https://developers.openai.com/api/docs/models/gpt-9.9-astra-fixture', title: 'GPT-9.9 Astra Fixture', text: 'Model gpt-9.9-astra-fixture: input $2.50; output $10.00.\nContext window: 400,000 tokens.', fetchedAt: Date.parse('2026-11-23T01:46:00Z') };
      const web: PacketWeb = { pagesOn: async () => true, read: async () => [page], rank: async () => [{ label: 'W1', text: page.text, page }] };
      const d = pendingDiscoveries().find(x => x.model === 'gpt-9.9-astra-fixture')!;
      await act(async () => { await preparePacketFor(d, { web, ask: async qq => /context window/.test(qq.prompt) ? { value: '400,000 tokens', source: 'W1' } : /input tokens/.test(qq.prompt) ? { value: '$2.50', source: 'W1' } : { value: '', source: 'not_found' } }); await settle(60); });
      /* v6.8.8.12 s3 (A3, rule 19): one table of facts, each once, with its state; optional ones nobody found are folded until opened. */
      if (q(card(), '[data-nm-optional][aria-expanded="false"]')) await click(q(card(), '[data-nm-optional]'));
      const fact = (f: string) => q(card(), `[data-fact="${f}"]`)!;
      assert.equal(qa(card(), '[data-nm-facts]').length, 1);
      const listed = qa(card(), '[data-fact]').map(n => n.getAttribute('data-fact'));
      assert.equal(new Set(listed).size, listed.length, 'no fact twice'); assert.equal(listed.length, 22, 'every packet field and the four price modes');
      const ctx = fact('limits.context');
      assert.equal(ctx.getAttribute('data-state'), 'confirmed'); assert.equal(q(ctx, 'a')!.getAttribute('href'), page.url); assert.match(text(ctx), /400,000 tokens.*GPT-9\.9 Astra Fixture.*(?:Nov 22|22 Nov)/);
      assert.ok(/Nov 22|22 Nov/.test(text(ctx)) && !/Nov 23|23 Nov/.test(text(ctx)), `Ty's own day: ${text(ctx)}`);
      assert.match(q(ctx, 'a')!.getAttribute('title')!, /Nov 22, 2026/);
      const dep = fact('lifecycle.deprecation');
      assert.equal(dep.getAttribute('data-state'), 'optional'); assert.match(text(q(dep, '[data-fact-why]')), /do not state it for this model.*developers\.openai\.com/, 'Gate C1: the card says why');
      const price = fact('pricing.input');
      assert.equal(price.getAttribute('data-state'), 'needs-confirm'); assert.match(text(price), /\$2\.50.*Needs confirm/);
      assert.equal(packetFor('openai', 'gpt-9.9-astra-fixture')!.facts['pricing.input'].status, 'unknown', 'not resolved before Confirm');
      await click(q(card(), '[data-tia-packet-confirm]'));
      assert.equal(packetFor('openai', 'gpt-9.9-astra-fixture')!.facts['pricing.input'].status, 'known');
      assert.equal(fact('pricing.input').getAttribute('data-state'), 'confirmed'); assert.match(text(fact('pricing.input')), /confirmed by you/);
      assert.equal(q(card(), '[data-tia-packet-confirm]'), null, 'nothing left to confirm');
      assert.equal(qa(card(), 'input[type="checkbox"], select, details').length, 0);
    } finally { await m.unmount(); if (tzWas === undefined) delete process.env.TZ; else process.env.TZ = tzWas; }
  });
} finally { setAnalystBackingForTests(null); }
finishEvidenceSuite('v6.8.8 Gate A, item 2 — TIA’s proposals on Today and the New models packet, mounted');
