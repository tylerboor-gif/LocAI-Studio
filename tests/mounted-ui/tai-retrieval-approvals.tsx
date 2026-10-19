// v6.8.5.1 Gate D1 — the existing TAI read-only approval card, for a Spotlight search: the owner sees and can correct the
// name, sees the armed folders but cannot change them here, and cannot approve an empty search. Mounted with React.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiRetrievalApprovals } from '../../src/components/TaiRetrievalApprovals';
import { requestToolApproval } from '../../src/utils/toolApproval';
import { SPOTLIGHT_TOOL_ID } from '../../src/utils/tai/senses/spotlight';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const props = (el: Element) => (el as unknown as Record<string, Record<string, (e?: unknown) => void>>)[Object.keys(el).find(k => k.startsWith('__reactProps'))!];
await provesAsync({ claim: ['v6851.spotlight_conversation'], id: 'v6851.d.spotlight_card_edits_the_name_never_the_folders', evidence: ['production-mount'], sourceRef: 'TaiRetrievalApprovals (tai-local provider) → settleApproval with the edited name; folders rendered as text only' }, async () => {
  const host = document.createElement('div'); document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<TaiRetrievalApprovals />));
    let outcome: Awaited<ReturnType<typeof requestToolApproval>> | null = null;
    await act(async () => { void requestToolApproval({ name: SPOTLIGHT_TOOL_ID, args: { query: 'nashville', folders: ['/Users/owner/Music'], limit: 20 }, provider: 'tai-local', providerLabel: 'TAI · local Qwen · read only / $0 model charge' }).then(o => { outcome = o; }); });
    const card = host.querySelector(`[data-tai-tool-approval="${SPOTLIGHT_TOOL_ID}"]`)!;
    assert.ok(card, 'the shared card shows the Spotlight request');
    assert.match(card.textContent!, /names and details/); assert.match(card.textContent!, /contents are never read/);
    assert.match(card.textContent!, /\/Users\/owner\/Music/); assert.equal(card.querySelectorAll('input').length, 1, 'only the name is editable');
    const input = card.querySelector('input[aria-label="Name to look for"]')!;
    const approve = [...card.querySelectorAll('button')].find(b => /Approve/.test(b.textContent!))! as HTMLButtonElement;
    await act(async () => props(input).onChange!({ target: { value: ' ' } }));
    assert.equal(approve.disabled, true, 'an empty name cannot be approved');
    await act(async () => props(input).onChange!({ target: { value: 'Nashville Mix' } }));
    assert.equal(approve.disabled, false);
    await act(async () => { approve.click(); await new Promise(r => setTimeout(r, 0)); });
    assert.deepEqual(outcome, { approved: true, args: { query: 'Nashville Mix', folders: ['/Users/owner/Music'], limit: 20 } });
  } finally { await act(async () => root.unmount()); host.remove(); }
});
finishEvidenceSuite('v6.8.5.1 Gate D1 — Spotlight approval card (mounted)');
