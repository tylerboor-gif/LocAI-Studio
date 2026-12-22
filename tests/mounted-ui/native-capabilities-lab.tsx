// v6.8.5 M6 — Decision Lab → Native capabilities mounted against the real launcher routes and the fixture twins:
// one card per sense, reading once (no polling), consent turned on and off from the card, a smoke run, the camera card
// with no smoke button; and the image drop's "Read text on this Mac" action handing the text to TAI. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import TestRenderer, { act } from 'react-test-renderer';
import { NativeCapabilitiesLab } from '../../src/components/NativeCapabilitiesLab';
import { peekRequestedTestLabView } from '../../src/utils/tai/hostBridge';
import { CalendarPreviewCard } from '../../src/components/CalendarPreviewCard';
import { TaiImageDrop } from '../../src/components/tai/TaiImageDrop';
import { setNativeTransportForTests, nativeConsent } from '../../src/utils/tai/nativeClient';
import { readDroppedImageText } from '../../src/utils/tai/senses/vision';
import { requestCalendarAccess, upcomingEvents, previewEvent } from '../../src/utils/tai/senses/calendar';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { governorContext } from '../support/governorFixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const text = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(text).join('');
const settle = (ms = 30) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : undefined), platform: 'linux' });
const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
const port = (server.address() as { port: number }).port;
let calls = 0;
setNativeTransportForTests(((input: string, init?: RequestInit) => { calls++; return fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init); }) as typeof fetch);
const until = async (f: () => boolean, label: string) => { for (let i = 0; i < 200 && !f(); i++) await settle(25); assert.ok(f(), label); };

try {
  await provesAsync({ claim: ['v685.native_capabilities_lab', 'v685.senses_consent'], id: 'v685.m6.native_capabilities_lab_mounted', evidence: ['production-mount', 'production-callsite', 'production-behavior'], sourceRef: 'NativeCapabilitiesLab → senseStates/nativeConsent*/smoke.ts → launcher /tai/native/* → consent ledger → fixture twins' }, async () => {
    await act(async () => { await (await import('../../src/utils/tai/nativeClient')).nativeEnsure('senses'); });
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<NativeCapabilitiesLab />); });
    const card = (id: string) => r.root.findAll(n => n.props['data-capability'] === id)[0];
    await until(() => !!card('camera'), 'cards rendered');
    const after = calls; await settle(300); assert.equal(calls, after, 'no polling after the first read');
    // v6.8.6.4 rewrite: one card per sense; the order is presentation (calendar moved first in v6.8.6.3; Gate 5 redesigns this page).
    // v6.8.6.4 Gate 5 rewrite: cards are the shared Surface, so count rendered elements only (not the component too).
    assert.deepEqual(r.root.findAll(n => typeof n.type === 'string' && n.props['data-capability']).map(n => n.props['data-capability']).sort(), ['vision-text', 'screen-capture', 'camera', 'language', 'calendar-read', 'calendar-create', 'spotlight'].sort());   // v6.8.8.3 Gate C (D7): the model and integration tests (Apple model, the private cloud's serve card, compose) are in Check-up › Health
    // v6.8.8.11 Gate Z.0: "Where TIA looks" (her cameras and displays) left this page for Abilities › Permissions & Sources.
    assert.equal(r.root.findAll(n => typeof n.type === 'string' && n.props['data-look-sources'] !== undefined).length, 0, 'the look sources left this page');
    // Camera: status only, no smoke button, not available to TAI.
    assert.match(text(card('camera')), /Built, not enabled for TIA/); assert.match(text(card('camera')), /Not available to TIA/);
    assert.equal(card('camera').findAll(n => n.type === 'button' && /smoke/i.test(text(n))).length, 0);
    assert.match(text(card('screen-capture')), /Asked each time/);
    // Calendar read: ask macOS, then turn on and off from the card.
    const ask = card('calendar-read').findAll(n => n.type === 'button' && /Ask macOS/.test(text(n)))[0];
    await act(async () => { ask.props.onClick(); }); await until(() => /granted/.test(text(card('calendar-read'))), 'permission shown after asking (manifest refreshed)');
    const on = card('calendar-read').findAll(n => n.type === 'button' && text(n) === 'Turn on for today')[0];
    await act(async () => { on.props.onClick(); }); await until(() => /on until/.test(text(card('calendar-read'))), 'armed');
    assert.equal((await nativeConsent()).capabilities.find(c => c.id === 'calendar-read')?.armed, true);
    const smoke = card('calendar-read').findAll(n => n.type === 'button' && text(n) === 'Run smoke')[0];
    await act(async () => { smoke.props.onClick(); }); await until(() => card('calendar-read').findAll(n => n.props['data-smoke-status']).length > 0, 'smoke shown');
    assert.match(text(card('calendar-read')), /Mix review with Sam/, 'events are shown on screen');
    // v6.8.6.4 Gate 5 rewrite: the consent line reads "Your go-ahead" (copy for Ty), not "LocAI consent".
    const off = card('calendar-read').findAll(n => n.type === 'button' && text(n) === 'Turn off')[0];
    await act(async () => { off.props.onClick(); }); await until(() => /Your go-ahead\s*off/.test(text(card('calendar-read'))), 'disarmed');
    // Vision smoke on the bundled image.
    const vs = card('vision-text').findAll(n => n.type === 'button' && text(n) === 'Run smoke')[0];
    await act(async () => { vs.props.onClick(); }); await until(() => card('vision-text').findAll(n => n.props['data-smoke-status'] === 'pass').length > 0, 'vision smoke passed');
    // v6.8.8.3 Gate C (D1): the folders TIA may search are chosen in Abilities; this card has no folder box and no turn-on of its own.
    assert.equal(card('spotlight').findAll(n => typeof n.type === 'string' && (n.type === 'textarea' || n.props.id === 'ncl-folders')).length, 0, 'no second folder editor');
    assert.equal(card('spotlight').findAll(n => n.type === 'button' && /Turn on/.test(text(n))).length, 0);
    const open = card('spotlight').findAll(n => typeof n.type === 'string' && n.props['data-ncl-open-abilities'] !== undefined)[0];
    assert.ok(open, 'a link to Abilities instead'); assert.match(text(open), /Open Abilities/);
    await act(async () => { open.props.onClick(); });
    assert.equal(peekRequestedTestLabView(), 'tai-capabilities', 'the link asks for the Abilities view');
    await act(async () => r.unmount());
    // The model and integration tests: the same component, shown in Check-up › Health.
    await act(async () => { r = TestRenderer.create(<NativeCapabilitiesLab only="model-tests" />); });
    const caps = r.root.findAll(n => typeof n.type === 'string' && n.props['data-capability']).map(n => n.props['data-capability']).sort();
    assert.deepEqual(caps, ['apple-model', 'pcc-serve'].sort());
    assert.equal(r.root.findAll(n => typeof n.type === 'string' && n.props['data-compose-test'] !== undefined).length, 1, 'the compose test is here');
    assert.equal(r.root.findAll(n => typeof n.type === 'string' && n.props['data-native-capabilities'] !== undefined).length, 0, 'and not the senses');
    await act(async () => r.unmount());
  });

  await provesAsync({ claim: ['v685.calendar'], id: 'v685.m6.calendar_preview_card_writes_only_after_tick_and_confirm', evidence: ['production-mount', 'production-behavior'], sourceRef: 'CalendarPreviewCard → createConfirmedEvent → consent grant bound to the preview → fixture calendar.create' }, async () => {
    await requestCalendarAccess();
    const before = (await import('../../src/utils/tai/nativeClient')).nativeConsentArm;
    await before('calendar-read', { minutes: 5 });
    const count = (await upcomingEvents({ days: 14 })).events.length;
    const preview = previewEvent({ title: 'LocAI smoke test', start: new Date(Date.now() + 3600000), end: new Date(Date.now() + 5400000) });
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<CalendarPreviewCard preview={preview} />); });
    const confirm = () => r.root.findAll(n => n.type === 'button' && /Confirm/.test(text(n)))[0];
    assert.equal(confirm().props.disabled, true, 'nothing can be written before the tick');
    // v6.8.6.4 Gate 5 rewrite: the tick is the shared Toggle (a role="switch" button), not a raw checkbox.
    await act(async () => { r.root.find(n => n.type === 'button' && n.props.role === 'switch').props.onClick(); });
    await act(async () => { confirm().props.onClick(); });
    await until(() => r.root.findAll(n => n.props['data-calendar-result'] === 'done').length === 1, 'created');
    assert.equal((await upcomingEvents({ days: 14 })).events.length, count + 1);
    await act(async () => r.unmount());
  });

  await provesAsync({ claim: ['v685.vision_sources'], id: 'v685.m6.image_drop_reads_text_and_hands_it_to_tai', evidence: ['production-mount', 'production-callsite', 'production-behavior'], sourceRef: 'TaiImageDrop onReadText (host: readDroppedImageText → exchange → vision drop source) → onAskTai' }, async () => {
    const asked: string[] = [];
    const image = `data:image/png;base64,${Buffer.from('\x89PNGLOCAI-TEXT:Bounce the mix at -14 LUFS').toString('base64')}`;
    const readImage = async () => ({ uri: image, name: 'note.png', mime: 'image/png', bytes: 40 } as never);
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<TaiImageDrop enabled context={governorContext} onOpenDraft={() => undefined} readImage={readImage}
      onReadText={async (uri, signal) => { const t = await readDroppedImageText(uri, { signal }); return { text: t.text, lines: t.lines.length }; }} onAskTai={t => asked.push(t)}><div className="tai-host" /></TaiImageDrop>); });
    const drop = r.root.findAll(n => n.props['data-tai-image-drop'] === 'ready')[0];
    await act(async () => { drop.props.onDrop({ preventDefault() {}, dataTransfer: { files: [{ name: 'note.png' }] } }); });
    await until(() => r.root.findAll(n => n.props['data-tai-read-text']).length > 0, 'read-text action offered for the dropped image');
    await act(async () => { r.root.findAll(n => n.props['data-tai-read-text'])[0].props.onClick(); });
    await until(() => r.root.findAll(n => n.props['data-tai-image-ocr'] === 'done').length > 0, 'text read');
    assert.match(text(r.root.findAll(n => n.props['data-tai-image-ocr'])[0]), /Bounce the mix at -14 LUFS/);
    await act(async () => { r.root.findAll(n => n.type === 'button' && text(n) === 'Ask TIA about this text')[0].props.onClick(); });
    assert.deepEqual(asked, ['Bounce the mix at -14 LUFS']);
    await act(async () => r.unmount());
  });
} finally { setNativeTransportForTests(null); await tai.native.shutdown(); await new Promise<void>(r => server.close(() => r())); }

finishEvidenceSuite('v6.8.5 M6 Decision Lab Native capabilities, calendar preview card and image text, mounted');
