// v6.8.8.5 session 5 (Q20): what an Antigravity receipt is priced on is said on the receipt. Ty (12-04): the model charge stays as it is; the receipt
// must say its basis (model tokens at the seat's model, no environment charge reported) rather than leave "$0 runtime" to be read as a price.
// Proves: the REAL UsageReceiptView puts ANTIGRAVITY_BASIS on the line of a gemini.antigravity service and on no other service's line or receipt, and the
// service table's note for gemini.antigravity is the same text (one source). Fixed values; $0: no provider, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { UsageReceiptView } from '../../src/components/UsageReceiptView';
import { ANTIGRAVITY_BASIS, SERVICE_PRICES, servicePrice } from '../../src/utils/servicePricing';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const E = ['production-mount', 'production-behavior'] as ['production-mount', 'production-behavior'];
const receipt = (services: Array<Record<string, unknown>>) => ({
  confidence: 'derived' as const, inputTokens: 1200, outputTokens: 300,
  billing: { modelUsd: 0.0123, runtimeUsd: 0, toolUsd: 0, derivedUsd: 0.0123, reconciliationStatus: 'derived' as const, pricingConfidence: 'derived' as const, services },
}) as never;
async function mount(r: unknown) {
  const host = document.createElement('div'); document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(<UsageReceiptView receipt={r as never} />));
  return { host, async close() { await act(async () => root.unmount()); host.remove(); } };
}
/** The service lines: each is a <dt> (its id and units) with the <dd> that follows. */
const lines = (host: Element) => [...host.querySelectorAll('dt')].filter(dt => /gemini\.|anthropic\./.test(dt.textContent ?? '')).map(dt => ({ id: (dt.textContent ?? '').split(' · ')[0], text: dt.nextElementSibling?.textContent ?? '' }));

proves({ claim: undefined as never, id: 'v6885.s5.q20.the_basis_is_one_text_in_the_receipt_and_the_service_row_note', evidence: 'production-behavior', sourceRef: 'servicePricing.ANTIGRAVITY_BASIS / SERVICE_PRICES gemini.antigravity' }, () => {
  assert.ok(ANTIGRAVITY_BASIS.length > 40, 'the basis is a sentence, not a stub');
  assert.equal(servicePrice('gemini.antigravity')?.note, ANTIGRAVITY_BASIS, 'the service row\'s note is the same text');
  assert.equal(SERVICE_PRICES.filter(s => s.note === ANTIGRAVITY_BASIS).length, 1, 'and only that row carries it');
  assert.equal(servicePrice('gemini.antigravity')?.usd, 0, 'the environment line is still not priced');
});

await provesAsync({ claim: undefined as never, id: 'v6885.s5.q20.an_antigravity_receipt_says_its_basis_on_the_same_line_and_other_services_do_not', evidence: E, sourceRef: 'UsageReceiptView billing.services' }, async () => {
  const m = await mount(receipt([
    { authorityId: 'gemini.antigravity', quantity: 1, usd: 0, runningMs: 60_000, idleMs: 5_000, environmentId: 'env_fixture' },
    { authorityId: 'gemini.google_search', quantity: 2, usd: 0.028 },
  ]));
  try {
    const rows = lines(m.host);
    const ag = rows.find(r => r.id === 'gemini.antigravity')!, search = rows.find(r => r.id === 'gemini.google_search')!;
    assert.ok(ag && search, `both service lines are shown: ${JSON.stringify(rows)}`);
    assert.ok(ag.text.includes(ANTIGRAVITY_BASIS), `the Antigravity line carries the basis: ${ag.text}`);
    assert.ok(ag.text.includes('env_fixture') && ag.text.includes('60s running'), 'in the same line as the figures it explains');
    assert.ok(!search.text.includes(ANTIGRAVITY_BASIS), 'another service\'s line does not');
    assert.equal(m.host.textContent!.split(ANTIGRAVITY_BASIS).length - 1, 1, 'said once on the receipt');
  } finally { await m.close(); }
  const plain = await mount(receipt([{ authorityId: 'gemini.google_search', quantity: 1, usd: 0.014 }]));
  try { assert.ok(!plain.host.textContent!.includes(ANTIGRAVITY_BASIS), 'a receipt with no Antigravity service says nothing about it'); } finally { await plain.close(); }
  const none = await mount({ confidence: 'derived', inputTokens: 10, outputTokens: 5 });
  try { assert.ok(!none.host.textContent!.includes(ANTIGRAVITY_BASIS)); } finally { await none.close(); }
});

finishEvidenceSuite('v6885-s5-antigravity-basis');
