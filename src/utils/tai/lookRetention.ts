/**
 * v6.8.5.2 — host observer for the owner's "Save image with conversation" choice. It watches the same session events the
 * transcript recorder does; when a look turn the owner opted to keep reaches its outcome, it saves the exact approved
 * bytes (still in the look's in-memory preview) against that conversation and reply. It never changes the conversation:
 * a failure only reports "not retained" with its reason, through the look state the pane shows.
 */
import { lookState, setLookRetention } from './senses/look';
import { previewBytes } from './lookMedia';
import { saveTaiLookImage } from './transcriptStore';
import type { TaiSessionEvent, TaiSessionV1 } from './sessionProtocol';

/** Outcomes after which the approved frame is final evidence for its turn (a cancelled or failed look is not kept). */
const KEEP = new Set(['answered', 'blank-image', 'refused', 'expired']);

export function createLookRetention(save = saveTaiLookImage) {
  const done = new Set<string>();
  return {
    observe(e: TaiSessionEvent, s: TaiSessionV1) {
      if (e.type !== 'response.local-receipt') return;
      const image = e.receipt.image;
      if (!image?.retainRequested || !image.sha256 || !KEEP.has(image.outcome)) return;
      const id = `${s.sessionId}:${image.sha256}`;
      if (done.has(id)) return;
      done.add(id); if (done.size > 100) done.delete(done.values().next().value!);
      const ev = lookState().evidence, sha = image.sha256;
      const decoded = ev?.capture.sha256 === sha ? previewBytes(ev.capture.preview) : null;
      if (!decoded) { setLookRetention(sha, { state: 'not-retained', reason: 'Not retained: the approved preview was already released from memory.', bytes: 0 }); return; }
      setLookRetention(sha, { state: 'saving', reason: null, bytes: decoded.bytes.byteLength });
      void save({ sessionId: s.sessionId, responseId: e.responseId, sha256: sha, source: image.source, type: decoded.type, bytes: decoded.bytes })
        .then(r => setLookRetention(sha, r.state === 'retained' ? { state: 'retained', reason: null, bytes: r.bytes } : { state: 'not-retained', reason: r.reason, bytes: r.bytes }))
        .catch(err => setLookRetention(sha, { state: 'not-retained', reason: `Not retained: ${String((err as Error)?.message ?? err).slice(0, 120)}`, bytes: decoded.bytes.byteLength }));
    },
  };
}
