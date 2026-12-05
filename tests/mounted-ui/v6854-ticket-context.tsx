// v6.8.5.4 linked ticket context, rewritten in v6.8.8.5 session 5 (X6, issue #63; house rule 19).
// Before: the actions lived inside a folded <details> ("Add latest reply as diagnosis" and Unlink) and the room's findings were not offered.
// Now the banner is one pill: the fold keeps the ticket facts, and the three actions are buttons outside it: "Attach this reply", "Attach the room's
// findings" (Roundtable only) and "Unlink". An attach first shows its exact text (data-attach-preview) with "Add to the ticket" and "Cancel", and only
// "Add to the ticket" writes. Results say "... added locally to N of M linked tickets ... Nothing was posted to GitHub."
// Everything the old test protected still holds: no write on mount, the pending draft's Replace / Append / Dismiss, partial, all-unavailable and throwing
// attaches, a success never shown for a different reply, disabled with no reply, the title following the store, and the Roundtable's durable unlink.
// Added: roomFindings (named seats, seats not heard from, not a synthesis, sinceIndex, null when nobody replied), and the real RoundtableWorkspace's
// onAttachRoom adding the room text to the ticket. Fixed timestamps only. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import TestRenderer from 'react-test-renderer';
import { RoundtableWorkspace } from '../../src/components/RoundtableWorkspace';
import { newProject, saveProjects, loadProjects } from '../../src/utils/projectChat';
import { HandoffBanner } from '../../src/components/HandoffBanner';
import { __useLegacyTicketFixture, ensureTicketsLoaded, setTickets, getTickets, newTicket } from '../../src/utils/tickets';
import { attachReplyAsDiagnosis } from '../../src/utils/workHandoff';
import { roomFindings, type RoomMessage } from '../../src/utils/roundtableFindings';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

__useLegacyTicketFixture();
await ensureTicketsLoaded();
const E = ['production-mount', 'production-behavior'] as ['production-mount', 'production-behavior'];

await provesAsync({ claim: undefined as never, id: 'v6854.d.compact_context_truthful_mutation_and_pending_draft', evidence: E, sourceRef: 'Actual HandoffBanner → real attachReplyAsDiagnosis → local ticket store; preview then add; unavailable/partial/throw cases' }, async () => {
  const original = getTickets();
  const first = newTicket({ title: 'A long linked title with enough detail to inspect in a narrow rail '.repeat(3) });
  const second = newTicket({ title: 'Second linked ticket' });
  setTickets([first, second]);
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  let replace = 0, append = 0, dismiss = 0, unlink = 0, calls = 0;
  const raw = 'Only the latest speaker reply.\nRoot cause: missing containment.';
  const render = async (ids = [first.id], mode: 'real' | 'throw' = 'real', reply: string | null = raw) => {
    await act(async () => root.render(<HandoffBanner linked={{ ticketIds: ids, egress: 'Only selected ticket text leaves when explicitly sent.' }}
      pendingText="An unsent ticket draft" latestReply={reply ? { raw: reply, provider: 'anthropic', model: 'fixture' } : null}
      onReplace={() => replace++} onAppend={() => append++} onDismissPending={() => dismiss++} onUnlink={() => unlink++}
      onAttach={() => { calls++; if (mode === 'throw') throw Error('fixture failure'); return attachReplyAsDiagnosis({ ticketIds: ids, raw: reply!, surface: 'roundtable' }); }} />));
  };
  const button = (text: string) => [...host.querySelectorAll('button')].find(b => b.textContent === text);
  const click = async (text: string) => { const b = button(text); assert.ok(b, `a "${text}" button is shown`); await act(async () => b.click()); };
  const status = () => host.querySelector('[role=status]')?.textContent ?? null;
  /** Attach the latest reply the way Ty does: press it, read the preview, add it. */
  const attach = async () => { await click('Attach this reply'); await click('Add to the ticket'); };
  try {
    await render(); assert.equal(calls, 0, 'mounting never attaches or sends');
    assert.equal(host.querySelector('details')?.hasAttribute('open'), false, 'context is initially compact');
    assert.match(host.querySelector('summary')!.textContent!, new RegExp(first.id));
    assert.match(host.textContent!, /Attachment context: inspect linked tickets/);
    assert.match(host.querySelector('pre')!.textContent!, /unsent ticket draft/);
    /* the actions are outside the fold, as buttons, and Roundtable's is absent where no room was offered */
    const fold = host.querySelector('details.handoff-context')!;
    for (const text of ['Attach this reply', 'Unlink']) { const b = button(text)!; assert.ok(b, `${text} is a button`); assert.equal(fold.contains(b), false, `${text} is outside the fold`); }
    assert.equal(button("Attach the room's findings"), undefined, 'no room button where the surface offers no room');
    assert.equal(button('Add latest reply as diagnosis'), undefined, 'the old folded action is gone');
    assert.equal(host.querySelector('[data-attach-preview]'), null, 'no preview until a reply is asked for');
    for (const text of ['Replace', 'Append', 'Dismiss', 'Unlink']) await click(text);
    assert.deepEqual([replace, append, dismiss, unlink], [1, 1, 1, 1]); assert.equal(calls, 0);

    /* pressing Attach shows the exact text and writes nothing; Cancel leaves it unwritten */
    await click('Attach this reply');
    const preview = host.querySelector('[data-attach-preview]')!;
    assert.ok(preview, 'a preview is shown'); assert.equal(preview.getAttribute('data-attach-preview'), 'reply');
    assert.equal(preview.querySelector('pre')!.textContent, raw, 'the preview is the exact text that would be added');
    assert.match(preview.textContent!, /fixture/, 'it names the model whose reply it is');
    assert.match(preview.textContent!, /does not post to GitHub/);
    assert.ok(button('Add to the ticket') && button('Cancel'), 'Add to the ticket and Cancel');
    assert.equal(calls, 0, 'showing the preview attaches nothing'); assert.equal(getTickets()[0].diagnoses.length, 0, 'and writes nothing');
    await click('Cancel');
    assert.equal(host.querySelector('[data-attach-preview]'), null, 'Cancel closes the preview');
    assert.equal(calls, 0); assert.equal(getTickets()[0].diagnoses.length, 0, 'Cancel writes nothing');

    /* only "Add to the ticket" writes, locally, and says nothing went to GitHub */
    await attach();
    assert.equal(calls, 1, 'one write');
    assert.match(status()!, /added locally to 1 of 1 linked ticket\./); assert.match(status()!, /Nothing was posted to GitHub\./);
    assert.match(status()!, /anthropic|fixture/, 'the result says whose reply was added');
    assert.equal(host.querySelector('[data-attach-preview]'), null, 'the preview closes once it has added');
    assert.equal(getTickets()[0].diagnoses.at(-1)?.raw, raw); assert.equal(getTickets()[1].diagnoses.length, 0);

    await render([first.id, second.id, 'missing']); assert.equal(host.querySelectorAll('.handoff-tickets li').length, 3);
    assert.match(host.textContent!, /Link retained · unavailable locally/);
    await attach(); assert.match(status()!, /added locally to 2 of 3 linked tickets\. Some links are unavailable\. Nothing was posted to GitHub\./);
    await render(['missing']); await attach(); assert.match(status()!, /Nothing added/); assert.doesNotMatch(status()!, /added locally/);
    await render([first.id], 'throw', 'Another latest reply'); assert.equal(status(), null, 'old success never follows a different reply');
    await attach(); assert.match(status()!, /Could not finish/); assert.equal(getTickets()[0].diagnoses.at(-1)?.raw, raw, 'a throw adds nothing');

    /* a preview opened for one reply is not carried over to another */
    await render([first.id], 'real', raw); await click('Attach this reply'); assert.ok(host.querySelector('[data-attach-preview]'));
    await render([first.id], 'real', 'A newer reply arrived while the preview was open');
    assert.equal(host.querySelector('[data-attach-preview]'), null, 'the preview of the old reply is withdrawn when the reply changes');

    await render([first.id], 'real', null);
    assert.equal(button('Attach this reply')!.disabled, true, 'disabled with no reply');
    await click('Attach this reply'); assert.equal(host.querySelector('[data-attach-preview]'), null, 'a disabled button opens nothing');
    await act(async () => setTickets(getTickets().map(t => t.id === first.id ? { ...t, title: 'Updated title' } : t)));
    assert.match(host.querySelector('summary')!.textContent!, /Updated title/, 'linked title reflects the canonical store');
  } finally { await act(async () => root.unmount()); host.remove(); setTickets(original); }
});

await provesAsync({ claim: undefined as never, id: 'v6885.s5.x6.the_room_button_previews_then_adds_the_rooms_findings_and_is_disabled_with_none', evidence: E, sourceRef: 'HandoffBanner roomFindings / onAttachRoom → real attachReplyAsDiagnosis' }, async () => {
  const original = getTickets();
  const ticket = newTicket({ title: 'Room fixture ticket' }); setTickets([ticket]);
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  let replyCalls = 0, roomCalls = 0;
  const room = roomFindings([{ speaker: 'anthropic', model: 'claude-fixture', content: 'Claude says A.' }, { speaker: 'kimi', model: 'kimi-fixture', content: 'Kimi says B.' }], ['anthropic', 'kimi', 'gpt'], s => s.toUpperCase());
  assert.ok(room);
  const render = async (r: typeof room | null) => act(async () => root.render(<HandoffBanner linked={{ ticketIds: [ticket.id] }} latestReply={{ raw: 'Latest single reply', model: 'claude-fixture' }}
    onAttach={() => { replyCalls++; return 1; }} roomFindings={r} onAttachRoom={() => { roomCalls++; return attachReplyAsDiagnosis({ ticketIds: [ticket.id], raw: r!.text, surface: 'roundtable' }); }} />));
  const button = (text: string) => [...host.querySelectorAll('button')].find(b => b.textContent === text);
  try {
    await render(null);
    assert.equal(button("Attach the room's findings")!.disabled, true, 'disabled while no seat has replied');
    assert.equal(button('Attach this reply')!.disabled, false);
    await render(room);
    assert.equal(button("Attach the room's findings")!.disabled, false);
    await act(async () => button("Attach the room's findings")!.click());
    const preview = host.querySelector('[data-attach-preview]')!;
    assert.equal(preview.getAttribute('data-attach-preview'), 'room');
    assert.equal(preview.querySelector('pre')!.textContent, room!.text, 'the preview is the exact room text');
    assert.match(preview.textContent!, /2 of 3 seats/);
    assert.equal(roomCalls, 0); assert.equal(getTickets()[0].diagnoses.length, 0, 'nothing is written by the preview');
    await act(async () => button('Add to the ticket')!.click());
    assert.equal(roomCalls, 1); assert.equal(replyCalls, 0, 'the room button never adds the single reply');
    assert.equal(getTickets()[0].diagnoses.at(-1)?.raw, room!.text);
    assert.match(host.querySelector('[role=status]')!.textContent!, /The room's findings \(2 of 3 seats\) added locally to 1 of 1 linked ticket\..*Nothing was posted to GitHub\./);
  } finally { await act(async () => root.unmount()); host.remove(); setTickets(original); }
});

/* ── roomFindings: the text a Roundtable attach adds ─────────────────────────────────────────────────────────────── */
const SEAT = (s: string) => ({ anthropic: 'Claude', kimi: 'Kimi', gpt: 'GPT', grok: 'Grok' } as Record<string, string>)[s] ?? s;
const M = (speaker: string, content: string, over: Partial<RoomMessage> = {}): RoomMessage => ({ speaker, model: `${speaker}-model`, content, ...over });

proves({ claim: undefined as never, id: 'v6885.s5.x6.roomFindings_names_each_seats_latest_reply_with_model_and_reply_number', evidence: 'production-behavior', sourceRef: 'roundtableFindings.roomFindings' }, () => {
  const r = roomFindings([M('anthropic', 'First claude reply'), M('kimi', 'Only kimi reply'), M('anthropic', 'Second claude reply')], ['anthropic', 'kimi'], SEAT)!;
  assert.ok(r);
  assert.ok(r.text.includes('## Claude · anthropic-model · reply 2\nSecond claude reply'), `each seat's latest reply, named with its model and reply number:\n${r.text}`);
  assert.ok(r.text.includes('## Kimi · kimi-model · reply 1\nOnly kimi reply'), r.text);
  assert.ok(!r.text.includes('First claude reply'), 'only the latest reply of a seat, not its earlier ones');
  assert.ok(r.text.indexOf('## Claude') < r.text.indexOf('## Kimi'), 'in room order');
  assert.deepEqual([r.seats, r.heard, r.models], [2, 2, ['anthropic-model', 'kimi-model']]);
  /* a reply with no model is still named by its seat, with no stray separator */
  const noModel = roomFindings([{ speaker: 'kimi', content: 'Unlabelled' }], ['kimi'], SEAT)!;
  assert.ok(noModel.text.includes('## Kimi · reply 1\nUnlabelled'), noModel.text); assert.deepEqual(noModel.models, []);
});

proves({ claim: undefined as never, id: 'v6885.s5.x6.roomFindings_names_the_seats_not_heard_from_and_says_it_is_not_a_synthesis', evidence: 'production-behavior', sourceRef: 'roundtableFindings.roomFindings' }, () => {
  const r = roomFindings([M('anthropic', 'Claude answer'), M('gpt', '', { participation: { status: 'skipped', reason: 'no key for this provider' } }), M('gpt', '   ')], ['anthropic', 'gpt', 'grok'], SEAT)!;
  assert.deepEqual([r.seats, r.heard], [3, 1]);
  assert.match(r.text, /NEEDS_MORE_EVIDENCE/, 'a room with seats missing says so');
  assert.match(r.text, /2 of 3 seats not heard from/);
  assert.ok(r.text.includes('GPT (skipped: no key for this provider)'), `a skipped seat with its reason:\n${r.text}`);
  assert.ok(r.text.includes('Grok (no reply yet)'), 'a seat that never spoke');
  assert.match(r.text, /Not a synthesis/, 'it says it is not a synthesis');
  /* a skipped seat with no reason still says it was skipped */
  assert.ok(roomFindings([M('anthropic', 'x'), M('gpt', '', { participation: { status: 'skipped' } })], ['anthropic', 'gpt'], SEAT)!.text.includes('GPT (skipped: no reason given)'));
  /* a seat that spoke earlier and was skipped later is heard from, not missing */
  const later = roomFindings([M('gpt', 'GPT spoke'), M('gpt', '', { participation: { status: 'skipped', reason: 'busy' } })], ['gpt'], SEAT)!;
  assert.doesNotMatch(later.text, /NEEDS_MORE_EVIDENCE/); assert.ok(later.text.includes('## GPT · gpt-model · reply 1\nGPT spoke'));
  /* every seat heard: no missing-evidence status, and the text never claims the seats agree */
  const all = roomFindings([M('anthropic', 'A'), M('kimi', 'K')], ['anthropic', 'kimi'], SEAT)!;
  assert.doesNotMatch(all.text, /NEEDS_MORE_EVIDENCE/); assert.match(all.text, /Not a synthesis/);
  assert.doesNotMatch(all.text, /seats agree|consensus|in agreement/i);
});

proves({ claim: undefined as never, id: 'v6885.s5.x6.roomFindings_respects_sinceIndex_and_is_null_when_no_seat_replied', evidence: 'production-behavior', sourceRef: 'roundtableFindings.roomFindings' }, () => {
  const msgs = [M('anthropic', 'Before the ticket was linked'), M('kimi', 'Kimi before'), M('anthropic', 'After the link')];
  const since = roomFindings(msgs, ['anthropic', 'kimi'], SEAT, 2)!;
  assert.ok(!since.text.includes('Before the ticket was linked') && !since.text.includes('Kimi before'), 'replies before the link are not the ticket\'s');
  assert.ok(since.text.includes('## Claude · anthropic-model · reply 1\nAfter the link'), 'reply numbers count from the link');
  assert.ok(since.text.includes('Kimi (no reply yet)'), 'a seat that only spoke before the link has not been heard from');
  assert.deepEqual([since.seats, since.heard], [2, 1]);
  assert.equal(roomFindings(msgs, ['anthropic', 'kimi'], SEAT, 3), null, 'nothing since the index');
  assert.equal(roomFindings(msgs, ['anthropic', 'kimi'], SEAT, 99), null);
  assert.equal(roomFindings([], ['anthropic'], SEAT), null, 'an empty room');
  assert.equal(roomFindings([M('gpt', '', { participation: { status: 'skipped', reason: 'x' } }), M('kimi', ' \n ')], ['gpt', 'kimi'], SEAT), null, 'only skipped or empty replies: no seat replied');
  /* with no named participants the seats are the speakers */
  const derived = roomFindings([M('kimi', 'K'), M('grok', 'G')], [], SEAT)!;
  assert.deepEqual([derived.seats, derived.heard], [2, 2]);
});

await provesAsync({ claim: undefined as never, id: 'v6854.d.roundtable_latest_reply_and_durable_unlink', evidence: E, sourceRef: 'Mounted real RoundtableWorkspace → HandoffBanner callbacks (reply, room) → ticket diagnoses; unlink → saved conversation' }, async () => {
  const ticket = newTicket({ title: 'Linked context fixture' }); setTickets([ticket]);
  const project = newProject('Roundtable context fixture');
  project.chats[0].ticketIds = [ticket.id];
  project.chats[0].messages = [
    { id: 'older', role: 'assistant', speaker: 'kimi', model: 'fixture-kimi', content: 'Earlier room reply', createdAt: 1 },
    { id: 'latest', role: 'assistant', speaker: 'anthropic', model: 'fixture-claude', content: 'Latest single reply', createdAt: 2 },
  ];
  await saveProjects('compare', [project]);
  let root!: TestRenderer.ReactTestRenderer, calls = 0;
  await act(async () => { root = TestRenderer.create(<RoundtableWorkspace connections={[]} available={[]} models={{}} runSpeaker={async () => { calls++; throw Error('no generation allowed'); }} />); });
  try {
    for (let i = 0; i < 30 && !root.root.findAllByType(HandoffBanner).length; i++) await act(async () => { await new Promise(r => setTimeout(r, 20)); });
    const banner = root.root.findByType(HandoffBanner); assert.equal(banner.props.latestReply.raw, 'Latest single reply');
    /* the latest reply is still only the latest speaker's */
    await act(async () => banner.props.onAttach());
    assert.equal(getTickets()[0].diagnoses.length, 1); assert.equal(getTickets()[0].diagnoses[0].raw, 'Latest single reply'); assert.equal(getTickets()[0].diagnoses[0].provider, 'anthropic');
    /* the room: both seats' latest replies, named, in one entry */
    const room = banner.props.roomFindings;
    assert.ok(room, 'the Roundtable offers the room'); assert.deepEqual([room.seats, room.heard], [2, 2]);
    assert.ok(room.text.includes('Earlier room reply') && room.text.includes('Latest single reply'), 'both seats\' replies are in it');
    assert.ok(room.text.includes('fixture-kimi') && room.text.includes('fixture-claude'), 'each named by its model');
    await act(async () => banner.props.onAttachRoom());
    assert.equal(getTickets()[0].diagnoses.length, 2, 'the room text was added to the ticket');
    assert.equal(getTickets()[0].diagnoses[1].raw, room.text); assert.equal(getTickets()[0].diagnoses[1].provider, 'roundtable');
    assert.equal(getTickets()[0].diagnoses[0].raw, 'Latest single reply', 'the earlier entry is untouched');
    assert.equal(calls, 0, 'no generation by attaching');
    await act(async () => banner.props.onUnlink());
    await act(async () => { await new Promise(r => setTimeout(r, 60)); });
    assert.equal(root.root.findAllByType(HandoffBanner).length, 0); assert.deepEqual((await loadProjects('compare'))[0].chats[0].ticketIds, []);
    assert.equal((await loadProjects('compare'))[0].chats[0].messages.length, 2); assert.equal(calls, 0);
  } finally { await act(async () => root.unmount()); }
});
finishEvidenceSuite('v6.8.5.4 linked ticket context · local evidence only');
