import { useEffect, useRef, useState } from 'react';

/* ── DocxOriginalView (v6.4.7 §6.1) ──────────────────────────────────────────
   An in-app Original view for .docx, so the owner can sanity-check that LocAI
   parsed a document correctly BEFORE trusting Deep Work over it.

   PDF already has this through a native iframe. Browsers cannot render DOCX, so
   this uses `docx-preview` (Apache-2.0, pinned 0.4.0) purely as a VIEWER.

   ⚠️ IT REPLACES NOTHING. Structured extraction, Rendered mode, Text mode, Deep
   Work, `read_file` and Original download all remain exactly as they were. This
   is a human sanity check, not a parsing path — and it is explicitly not a claim
   of Word-fidelity rendering.

   Bytes come from the preserved original Blob; rendering is entirely local and
   makes no provider or network call. */

export function DocxOriginalView({ blob, title }: { blob: Blob; title: string }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    setError('');
    // Clear any previous render before drawing the next file.
    host.replaceChildren();

    void (async () => {
      try {
        const { renderAsync } = await import('docx-preview');
        const buffer = await blob.arrayBuffer();
        if (cancelled || !hostRef.current) return;
        await renderAsync(buffer, hostRef.current, undefined, {
          className: 'docx-original',
          inWrapper: true,
          ignoreWidth: false,
          ignoreHeight: true,
          breakPages: true,
          experimental: false,
        });
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();

    return () => {
      cancelled = true;
      /* Release the rendered DOM when the file or view changes. A DOCX render
         is a large subtree; leaving several of them attached is how a preview
         pane quietly becomes the heaviest thing on the page. */
      host.replaceChildren();
    };
  }, [blob]);

  if (error) {
    /* A renderer failure must not take Preview down with it. The original bytes
       are still intact and downloadable — say so, rather than showing a blank
       pane or crashing the surrounding surface. */
    return (
      <div className="preview-unsupported">
        <strong>This document could not be rendered for preview.</strong>
        <div style={{ marginTop: 6, fontSize: 11, color: 'var(--text-dimmer)' }}>
          The original is preserved byte-for-byte and is unaffected — use Original download to open
          it in Word. Rendered and Text modes still show LocAI’s parsed content.
        </div>
        <div style={{ marginTop: 6, fontFamily: 'var(--font-mono)', fontSize: 10, opacity: .75 }}>{error}</div>
      </div>
    );
  }

  return <div className="docx-original-host" ref={hostRef} aria-label={`Original ${title}`} />;
}
