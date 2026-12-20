// v6.8.8.9 session 3, Gate D4 (D4.2) mounted: the conversation's document card. The real TaiDocumentCard over a made-up route.document,
// the launcher a stand-in (setDocumentTransportForTests) that records every call. No model, no network. $0.
// Proves: the card shows the file's name and its one line; Preview reads the parts through the launcher and hands them to the preview pane (v6.8.8.9 s9: nothing renders in the transcript, no "Hide preview"); "Reveal in Finder" posts /launcher/tai/docs/reveal with the path; a document that did not write shows no card.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiDocumentCard } from '../../src/components/TaiDocumentCard';
import { setDocumentTransportForTests } from '../../src/utils/tai/documents/inPlay';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = (ms = 30) => new Promise(r => setTimeout(r, ms));
const q = (h: ParentNode, sel: string) => h.querySelector(sel) as HTMLElement | null;
const click = async (el: Element | null) => { assert.ok(el, 'the element to click exists'); await act(async () => { (el as HTMLElement).click(); await settle(60); }); };
const mount = async (node: React.ReactNode) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(node); await settle(60); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const PATH = '/Users/ty/LocAI/.locai/tai/documents/Resume v2.md';
const DOC = { op: 'edit' as const, ok: true, name: 'Resume v2.md', path: PATH, partsChanged: 1, line: 'Changed 1 part of Resume v2.md; the copy is Resume v2.md.' };
const calls: Array<{ url: string; body: any }> = [];
const serve = () => {
  calls.length = 0;
  setDocumentTransportForTests((async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : null; calls.push({ url: String(url), body });
    const out = String(url).endsWith('/read') ? { ok: true, kind: 'markdown', total: 2, next: null, parts: [{ id: 1, kind: 'block', text: 'Ty Example' }, { id: 2, kind: 'block', text: 'Builds local-first software.' }] } : { ok: true };
    return new Response(JSON.stringify(out), { status: 200 });
  }) as typeof fetch);
};

await provesAsync({ ...C, id: 'v6889.s3.d4.the_card_shows_the_files_name_and_its_line_and_preview_hands_its_parts_to_the_preview_pane_and_renders_nothing_in_the_transcript', sourceRef: 'TaiDocumentCard.tsx preview (v6.8.8.9 s9 0.5: openPreview); inPlay.ts docCall read, partLine' }, async () => {
  // v6.8.8.9 s9 (0.5), rule 19: Preview used to render the parts inside the transcript card ("Hide preview"); it opens the slide-out pane now
  // (the pane itself is proved in tests/mounted-ui/v6889-s9-gate-0-docs-ui.tsx). The card keeps the name, the line and the buttons.
  serve();
  const opened: Array<Record<string, any>> = [];
  const m = await mount(<TaiDocumentCard doc={DOC} turnId="t1" open={((t: Record<string, any>) => { opened.push(t); }) as never} />);
  try {
    const card = q(m.host, '[data-tai-document="t1"]')!; assert.ok(card, 'the card is there'); assert.equal(card.getAttribute('data-tai-document-op'), 'edit');
    assert.equal(q(card, 'strong')!.textContent, 'Resume v2.md'); assert.match(card.textContent ?? '', /Changed 1 part of Resume v2\.md/);
    assert.equal(q(m.host, '[data-tai-document-preview]')!.textContent, 'Preview'); assert.equal(calls.length, 0); assert.equal(opened.length, 0, 'nothing is read or opened before he asks');
    await click(q(m.host, '[data-tai-document-preview]'));
    assert.deepEqual(calls.map(c => c.url), ['/launcher/tai/docs/read']); assert.equal(calls[0]!.body.path, PATH);
    assert.equal(opened.length, 1, 'one preview opened'); assert.equal(opened[0]!.kind, 'file'); assert.equal(opened[0]!.name, 'Resume v2.md.txt'); assert.equal(opened[0]!.title, 'Resume v2.md');
    assert.equal(opened[0]!.text, '[1] Ty Example\n[2] Builds local-first software.', 'the numbered parts, as the pane shows them');
    assert.equal(q(m.host, '[data-tai-document-parts]'), null, 'nothing renders in the transcript card'); assert.equal(q(m.host, '[data-tai-document-preview]')!.textContent, 'Preview', 'and the button never turns into "Hide preview"');
    assert.ok(!/Hide preview/.test(m.host.textContent ?? ''));
    assert.equal(q(m.host, '[role="status"]'), null, 'no failure line when it opened');
  } finally { await m.unmount(); setDocumentTransportForTests(null); }
});

await provesAsync({ ...C, id: 'v6889.s3.d4.reveal_in_finder_posts_the_path_and_a_document_that_did_not_write_shows_no_card', sourceRef: 'TaiDocumentCard.tsx reveal, the ok guard' }, async () => {
  serve();
  const m = await mount(<TaiDocumentCard doc={DOC} turnId="t2" />);
  try {
    const btn = q(m.host, '[data-tai-document-reveal]')!; assert.equal(btn.textContent, 'Reveal in Finder');
    await click(btn);
    assert.equal(calls.length, 1); assert.equal(calls[0]!.url, '/launcher/tai/docs/reveal'); assert.deepEqual(calls[0]!.body, { path: PATH });
  } finally { await m.unmount(); }
  for (const bad of [{ ...DOC, ok: false, code: 'REFUSED' }, { ...DOC, path: undefined }]) {
    const n = await mount(<TaiDocumentCard doc={bad} turnId="t3" />);
    try { assert.equal(q(n.host, '[data-tai-document]'), null, 'no card'); assert.equal(n.host.textContent, ''); } finally { await n.unmount(); }
  }
  setDocumentTransportForTests(null);
});

finishEvidenceSuite('v6.8.8.9 s3 Gate D4 mounted: the document card, Preview and Reveal in Finder');
