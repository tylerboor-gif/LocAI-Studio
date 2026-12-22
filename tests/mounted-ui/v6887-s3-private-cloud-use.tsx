// v6.8.8.7 session 3, Gate F4 and F5 mounted: "Private cloud use" (Check-up › System & Spend) shows today's numbers (answered and
// refused, by route), a day-by-day popover and today's conversations in a popover, and an Export that gives counts as CSV; it
// says so when the launcher does not answer. TIA's chip is a button that opens that place, and says its window is closed or
// being reopened. Made-up use, a stand-in reader, no launcher, no model. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { PrivateCloudUse, useRowWords } from '../../src/components/PrivateCloudUse';
import { TiaQuotaChip } from '../../src/components/TiaQuotaChip';
import { useCsv, setPccAccountTransportForTests, resetPccAccountForTests, accountChipWords, accountLine, accountDetail, type PccUse, type PccAccount, type UseCounts } from '../../src/utils/tai/brains/pccAccount';
import { PROVIDER_GLYPH } from '../../src/providerTints';
import { peekPendingLabView, takePendingLabView } from '../../src/utils/tai/insights/labNav';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
globalThis.fetch = (async () => { throw new Error('No launcher in this test'); }) as typeof fetch;
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = (ms = 30) => new Promise(r => setTimeout(r, ms));
const q = (h: Element | Document, sel: string) => h.querySelector(sel) as HTMLElement | null;
const click = async (el: Element | null) => { assert.ok(el, 'the element to click exists'); await act(async () => { (el as HTMLElement).click(); await settle(); }); };
const mountNode = async (node: React.ReactNode) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(node); await settle(120); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};

const kinds = (o: Partial<Record<string, [number, number]>> = {}) => Object.fromEntries(['conversation', 'sleep', 'checks', 'overrides', 'proving'].map(k => [k, { answered: o[k]?.[0] ?? 0, refused: o[k]?.[1] ?? 0 }])) as UseCounts['byKind'];
const counts = (answered: number, refused: number, notReached: number, k: Partial<Record<string, [number, number]>> = {}): UseCounts => ({ answered, refused, notReached, byKind: kinds(k) });
const none = counts(0, 0, 0);
const USE: PccUse = { at: Date.UTC(2026, 10, 28, 15), days: 30, today: '2026-11-28',
  dayRows: [
    { day: '2026-11-28', calls: 20, routes: { pcc: counts(12, 3, 2, { conversation: [9, 3], sleep: [3, 0] }), 'cloud-pro': counts(3, 0, 0, { conversation: [3, 0] }) } },
    { day: '2026-11-26', calls: 5, routes: { pcc: counts(5, 0, 0, { checks: [5, 0] }), 'cloud-pro': none } },
  ],
  conversations: [
    { id: 'sess-aaa', named: true, first: Date.UTC(2026, 10, 28, 14), last: Date.UTC(2026, 10, 28, 15), calls: 8, routes: { pcc: counts(8, 0, 0, { conversation: [8, 0] }), 'cloud-pro': none } },
    { id: '(sleep)', named: false, first: Date.UTC(2026, 10, 28, 3), last: Date.UTC(2026, 10, 28, 4), calls: 3, routes: { pcc: counts(3, 0, 0, { sleep: [3, 0] }), 'cloud-pro': none } },
  ] };

await provesAsync({ ...C, id: 'v6887.s3.f4.private_cloud_use_shows_today_the_days_and_the_conversations', sourceRef: 'src/components/PrivateCloudUse.tsx' }, async () => {
  const m = await mountNode(<PrivateCloudUse read={async () => USE} />);
  try {
    assert.equal(q(m.host, '[data-private-cloud-use]')!.getAttribute('data-private-cloud-use'), 'read');
    const today = q(m.host, '[data-use-today-pcc]')!;
    assert.match(today.textContent ?? '', /12/, 'today\'s answered calls on the private cloud'); assert.match(today.textContent ?? '', /3 refused/, 'and the refused ones beside them');
    assert.match(q(m.host, '[data-use-today-pro]')!.textContent ?? '', /3/);
    assert.match(q(m.host, '[data-use-day]')!.textContent ?? '', /Private cloud: 12 answered, 3 refused, 2 never reached Apple · conversation 9 \(3 refused\), sleep 3/, 'today\'s row says what the calls were for');
    assert.equal(document.querySelector('[data-use-day-row]'), null, 'the day list is not on the page until opened');
    await click(q(m.host, '[data-use-days] .ui-detail-pill'));
    const rows = [...document.querySelectorAll('[data-use-day-row]')].map(r => r.getAttribute('data-use-day-row'));
    assert.deepEqual(rows, ['2026-11-28', '2026-11-26'], 'a row per day, newest first');
    assert.match(q(document, '[data-use-day-row="2026-11-26"]')!.textContent ?? '', /check-ups and probes 5/);
    await click(document.querySelector('.ui-popover [aria-label*="Close"], .ui-popover button') as HTMLElement | null);
    await click(q(m.host, '[data-use-conversations] .ui-detail-pill'));
    const convs = [...document.querySelectorAll('[data-use-conversation]')];
    assert.deepEqual(convs.map(c => c.getAttribute('data-use-conversation')), ['sess-aaa', '(sleep)']);
    assert.match(convs[0]!.textContent ?? '', /^Conversation from .*\(until .*\): Private cloud: 8 answered/, 'a named conversation is told by when it began, never by its id');
    assert.doesNotMatch(convs[0]!.textContent ?? '', /sess-aaa/, 'the id is not shown as words');
    assert.match(convs[1]!.textContent ?? '', /^sleep: Private cloud: 3 answered/, 'LocAI\'s own calls are told by what they were for');
  } finally { await m.unmount(); document.querySelectorAll('.ui-popover').forEach(p => p.remove()); }
});

await provesAsync({ ...C, id: 'v6887.s3.f4.export_gives_counts_as_csv_and_an_unreadable_launcher_is_said', sourceRef: 'src/components/PrivateCloudUse.tsx export; pccAccount.ts useCsv' }, async () => {
  const blobs: Blob[] = []; const downloads: string[] = [];
  const realCreate = URL.createObjectURL, realRevoke = URL.revokeObjectURL;
  URL.createObjectURL = ((b: Blob) => { blobs.push(b); return 'blob:made-up'; }) as typeof URL.createObjectURL; URL.revokeObjectURL = (() => undefined) as typeof URL.revokeObjectURL;
  const realCreateElement = document.createElement.bind(document);
  document.createElement = ((tag: string, o?: ElementCreationOptions) => { const el = realCreateElement(tag, o); if (String(tag).toLowerCase() === 'a') (el as HTMLAnchorElement).click = () => { downloads.push((el as HTMLAnchorElement).download); }; return el; }) as typeof document.createElement;
  const m = await mountNode(<PrivateCloudUse read={async () => USE} />);
  try {
    await click(q(m.host, '[data-use-export]'));
    assert.deepEqual(downloads, ['locai-private-cloud-use-2026-11-28.csv']); assert.equal(blobs.length, 1);
    const text = await blobs[0]!.text();
    assert.equal(text, useCsv(USE));
    const lines = text.trim().split('\n');
    assert.match(lines[0]!, /^row,when,route,answered,refused,never reached,Conversation answered,Conversation refused,Sleep answered/);
    assert.equal(lines.length, 1 + 2 * (USE.dayRows.length + USE.conversations.length), 'a line per route for each day and each conversation');
    assert.ok(lines.some(l => l.startsWith('day,2026-11-28,private cloud,12,3,2,9,3,3,0')), lines.join('\n'));
    assert.ok(lines.some(l => l.startsWith('conversation sess-aaa,')) && lines.some(l => l.startsWith('(sleep),')));
    assert.ok(!/[a-z]{4,} [a-z]{4,} [a-z]{4,} [a-z]{4,}/.test(lines.slice(1).join('\n')), 'counts only: no sentences');
  } finally { await m.unmount(); URL.createObjectURL = realCreate; URL.revokeObjectURL = realRevoke; document.createElement = realCreateElement as typeof document.createElement; }
  const down = await mountNode(<PrivateCloudUse read={async () => null} />);
  try {
    assert.equal(q(down.host, '[data-private-cloud-use]')!.getAttribute('data-private-cloud-use'), 'unknown');
    assert.match(down.host.textContent ?? '', /cannot be read right now/); assert.equal(q(down.host, '[data-use-export]'), null, 'nothing to export');
  } finally { await down.unmount(); }
  const empty = await mountNode(<PrivateCloudUse read={async () => ({ ...USE, dayRows: [], conversations: [] })} />);
  try { assert.match(empty.host.textContent ?? '', /No calls in the last 30 days/); assert.match(q(empty.host, '[data-use-today-pcc]')!.textContent ?? '', /0/); } finally { await empty.unmount(); }
});

proves({ ...C, evidence: 'production-behavior', id: 'v6887.s3.f4.a_use_row_is_told_per_route_and_a_quiet_route_is_left_out', sourceRef: 'PrivateCloudUse.tsx useRowWords' }, () => {
  assert.deepEqual(useRowWords({ calls: 0, routes: { pcc: none, 'cloud-pro': none } }), []);
  assert.deepEqual(useRowWords({ calls: 4, routes: { pcc: none, 'cloud-pro': counts(4, 0, 0, { conversation: [4, 0] }) } }), ['Cloud Pro: 4 answered · conversation 4']);
});

/* ── the chip ── */
const NOW = Date.UTC(2026, 10, 28, 15);
const route = (r: string, o: Record<string, unknown>) => ({ route: r, used: 62, answered: 62, refused: 0, notReached: 0, byKind: { conversation: 62, sleep: 0, checks: 0, overrides: 0, proving: 0 }, refusals: [], limit: { value: 140, basis: 'outside-estimate', at: null, from: 0 }, left: 78, limited: null, turnFirst: false, reserve: 77, ...o });
const acct = (pcc: Record<string, unknown> = {}, down: PccAccount['down'] = null): PccAccount => ({ at: NOW, windowMs: 86_400_000, routes: { pcc: route('pcc', pcc), 'cloud-pro': route('cloud-pro', { used: 0, answered: 0, limit: { value: 50, basis: 'outside-estimate', at: null, from: 0 } }) }, checks: { used: 0, budget: 40, left: 40, sleepUsed: 0, sleepCap: 15, sleepLeft: 15 }, down }) as unknown as PccAccount;
const served = (get: () => PccAccount): typeof fetch => (async () => new Response(JSON.stringify(get()), { status: 200 })) as unknown as typeof fetch;

await provesAsync({ ...C, id: 'v6887.s3.f1.chip_says_answered_and_refused_is_a_button_to_health_and_says_a_closed_window', sourceRef: 'TiaQuotaChip → accountChipWords, requestLabView' }, async () => {
  for (const [a, words, attr] of [[acct({ refused: 9 }), '62 of about 140 · 9 refused', 'counted'], [acct(), '62 of about 140', 'counted'],
    [acct({}, { why: 'not-in-this-context', at: NOW, reopening: true, line: "Apple's private cloud needs its own Terminal window (“LocAI private cloud”), and it is not open; LocAI is reopening it." }), 'reopening its window', 'down'],
    [acct({}, { why: 'not-in-this-context', at: NOW, reopening: false, line: 'It could not be reopened.' }), 'its window is not open', 'down']] as const) {
    resetPccAccountForTests(); setPccAccountTransportForTests(served(() => a));
    const m = await mountNode(<TiaQuotaChip />);
    try {
      const chip = q(m.host, '[data-tia-quota-chip]')!;
      assert.equal(chip.tagName, 'BUTTON', 'the chip is a button'); assert.equal(chip.getAttribute('data-tia-quota-chip'), attr);
      assert.equal(chip.textContent, `${PROVIDER_GLYPH.apple} ${words}`, 'Apple\'s mark, then the count: the words "Private cloud:" are gone (P3)');
      assert.match(chip.getAttribute('title')!, /Check-up › System & Spend › Every brain's use/, 'the title leads to the use view');
      if (attr === 'down') assert.match(chip.getAttribute('title')!, new RegExp(a.down!.line.slice(0, 30).replace(/[()“”]/g, '.')), 'the down line is the title\'s first words');
      takePendingLabView(); await click(chip);
      assert.deepEqual(peekPendingLabView(), { lens: 'tai', tab: 'health' }, 'pressing it opens TIA › Check-up › System & Spend');
    } finally { takePendingLabView(); await m.unmount(); setPccAccountTransportForTests(null); resetPccAccountForTests(); }
  }
});

proves({ ...C, evidence: 'production-behavior', id: 'v6887.s3.f1.chip_and_line_words_for_answered_refused_and_down', sourceRef: 'pccAccount.ts accountChipWords, accountLine, accountDetail' }, () => {
  assert.equal(accountChipWords(acct({ refused: 9 })), '62 of about 140 · 9 refused'); assert.equal(accountChipWords(acct({ limited: { since: 1, lastAt: 1, until: NOW, refusals: 1 } })), 'at its limit', 'a limit is said before the count');
  assert.equal(accountChipWords(acct({ refused: 9 }, { why: 'not-in-this-context', at: NOW, reopening: true, line: 'x' })), 'reopening its window', 'a closed window is said before the count');
  assert.match(accountLine(acct({ refused: 9 }), NOW), /62 answered in the last 24 hours, of about 140 \(.*\) · 9 refused\.$/);
  assert.match(accountLine(acct({}, { why: 'not-in-this-context', at: NOW, reopening: true, line: 'Needs its window.' }), NOW), /^Needs its window\. /);
  assert.match(accountDetail(acct({ notReached: 4 }), null, NOW), /; 4 never reached Apple \(its Terminal window was not open\)/);
});

finishEvidenceSuite('v6887-s3-private-cloud-use');
