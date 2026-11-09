// v6.8.6.6 Gate 4a — the Contacts reader, read only, by stable identifier. "What's Sam's number", "when's Mom's birthday":
// the host reads Contacts through the governed dispatcher (the Contacts switch is a standing read the owner turns on) and
// answers from the data; two people with the same name are never merged (TAI asks which, by what tells them apart); the
// reply is marked with the contacts source (local-only conversation). Production readers.ts, the launcher's native
// routes and consent ledger, and the fixture LocAI Senses contacts twin. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { withReaders, contactsRequest, contactsAnswer, type ContactsRead } from '../../src/utils/tai/senses/readers';
import { setNativeTransportForTests, nativeInvoke, nativeConsentArm, NativeCallError } from '../../src/utils/tai/nativeClient';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { ttsLauncher } from '../support/v6861-tts-launcher';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never };

proves({ ...C, id: 'v6866.g4a.recognised', evidence: 'production-behavior', sourceRef: 'readers.contactsRequest' }, () => {
  assert.deepEqual(contactsRequest("What's Sam's number?"), { who: 'Sam', want: 'phone' });
  assert.deepEqual(contactsRequest("when's Mom's birthday"), { who: 'Mom', want: 'birthday' });
  assert.deepEqual(contactsRequest("What is Sam Rivera's email?"), { who: 'Sam Rivera', want: 'email' });
  assert.deepEqual(contactsRequest('Do I have a contact for Dana?'), { who: 'Dana', want: 'any' });
  assert.equal(contactsRequest('add a new contact for Sam'), null, 'a change is never a read');
  assert.equal(contactsRequest('what number is it'), null);
});

proves({ ...C, id: 'v6866.g4a.duplicate_names_ask_which', evidence: 'production-behavior', sourceRef: 'readers.contactsAnswer' }, () => {
  const two: ContactsRead = { matched: 2, contacts: [{ id: 'a', name: 'Sam Rivera', organization: 'Mix Room', phones: [{ label: 'mobile', number: '+1 312 555 0101' }], emails: [] }, { id: 'b', name: 'Sam Rivera', phones: [{ label: 'home', number: '+1 773 555 0199' }], emails: [] }] };
  assert.equal(contactsAnswer(two, { who: 'Sam', want: 'phone' }), 'I found 2 people called Sam: Sam Rivera (Mix Room); Sam Rivera (home ending 0199). Which one?', 'never a guess between two people');
  assert.equal(contactsAnswer({ matched: 1, contacts: [two.contacts[0]] }, { who: 'Sam', want: 'phone' }), 'Sam Rivera: mobile +1 312 555 0101.');
  assert.match(contactsAnswer({ matched: 1, contacts: [{ id: 'm', name: 'Dana Mom', phones: [], emails: [], birthday: '--11-20' }] }, { who: 'Mom', want: 'birthday' }), /^Dana Mom's birthday is November 20\.$/);
  assert.equal(contactsAnswer({ matched: 0, contacts: [] }, { who: 'Zed', want: 'email' }), "I didn't find Zed in your contacts.");
});

await provesAsync({ ...C, id: 'v6866.g4a.through_the_launcher_by_identifier', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'readers.withReaders → dispatcher → /tai/native/invoke (consent contacts-read) → contacts twin' }, async () => {
  const L = await ttsLauncher('all-downloaded');
  setNativeTransportForTests(L.fetcher);
  try {
    await assert.rejects(nativeInvoke('senses', 'contacts', 'search', { query: 'Sam' }), (e: unknown) => e instanceof NativeCallError && e.code === 'consent', 'off until the owner turns it on');
    await nativeConsentArm('contacts-read', { standing: true });
    const r = await nativeInvoke<ContactsRead>('senses', 'contacts', 'search', { query: 'Sam' });
    assert.deepEqual(r.result.contacts.map(c => c.id), ['C-0001:ABPerson', 'C-0002:ABPerson'], 'two people, two identifiers');
    const one = await nativeInvoke<{ contact: { id: string; name: string } }>('senses', 'contacts', 'contact', { id: 'C-0002:ABPerson' });
    assert.equal(one.result.contact.id, 'C-0002:ABPerson', 'read back by identifier, never by name');
    await assert.rejects(nativeInvoke('senses', 'contacts', 'contact', { id: 'C-9999:ABPerson' }), (e: unknown) => e instanceof NativeCallError && e.code === 'gone', 'a gone id is said, never replaced');
    await assert.rejects(nativeInvoke('senses', 'contacts', 'update', { id: 'C-0001:ABPerson' }), (e: unknown) => e instanceof NativeCallError, 'no write operation exists');
    // TAI answers from the read; no model is asked.
    let asked = 0; const routes: TaiTurnRoute[] = [];
    const brain = { source: 'qwen-local', respond: async () => { asked++; return 'x'; } } as unknown as TaiResponder;
    const said = await withReaders(brain).respond("When's Mom's birthday?", { turnIndex: 1, sessionId: 's', onRoute: r => routes.push(r) } as TaiResponderContext);
    assert.equal(said, "Dana Mom's birthday is November 20."); assert.equal(asked, 0);
    assert.ok(routes.some(x => (x.restrictedSources ?? []).includes('contacts')), 'the reply carries the contacts source (local-only)');
    const both = await withReaders(brain).respond("What's Sam's number?", { turnIndex: 2, sessionId: 's' } as TaiResponderContext);
    assert.match(both, /I found 2 people called Sam: .*Which one\?/);
  } finally { setNativeTransportForTests(null); await L.close(); }
});

finishEvidenceSuite();
