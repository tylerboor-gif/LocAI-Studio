/* ── useSourceDrop (v5.0.4) ───────────────────────────────────────────────────
 *
 * One drag-and-drop mechanism for every surface in the app that accepts source
 * images, parameterised by how many slots it has.
 *
 * WHY IT IS A HOOK AND NOT CODE IN A PAGE. `MultiImageEdit` takes three
 * sources, `ReferenceToVideo` takes up to seven, `ReferenceBuilder` is
 * variable, `ImageToImage` takes one, and every provider space has its own
 * shape of edit tab. Writing drag handling into one page and retrofitting it
 * five times is how `CollectionDef` ended up declared four times: the copies
 * compile, they run, and they drift without announcing it. A page should
 * DECLARE "three slots, fill in order" rather than implement dragging.
 *
 * ── THE INTERACTION, AND WHY IT CHANGES WITH SLOT COUNT ─────────────────────
 *
 * Collapsing an empty source panel to a strip makes a smaller drop target, and
 * a smaller drop target means arranging your desktop windows to hit it. That is
 * a real cost and it is the reason the panels were big in the first place.
 *
 * ONE SLOT: the whole window is the target. There is exactly one place the file
 * can go, so precision is meaningless — drop anywhere.
 *
 * MANY SLOTS: the window can't be the target, because the app would have to
 * guess which slot you meant. Instead the slots themselves grow while a drag is
 * in flight, so each is a large target and the ambiguity is resolved by
 * geometry. Three things keep that forgiving rather than fussy:
 *   · a drop that misses every slot fills the NEXT EMPTY one, in order — so an
 *     imprecise drop still does the obvious thing;
 *   · dropping several files at once fills consecutive empty slots, which is
 *     the actual gesture for a multi-image edit;
 *   · dropping onto a filled slot replaces it.
 *
 * ── TWO IMPLEMENTATION DETAILS THAT DECIDE WHETHER THIS FEELS SOLID ─────────
 *
 * 1. THE ENTER/LEAVE TRACKER IS A DEPTH COUNTER, NOT A BOOLEAN. `dragenter` and
 *    `dragleave` fire for every element the pointer crosses, so a boolean flips
 *    off the moment you pass over any child and the whole canvas strobes. The
 *    counter increments on enter, decrements on leave, and only clears at zero.
 *
 * 2. IT ONLY ARMS FOR FILES. `dataTransfer.types` must contain `Files`, or
 *    dragging a Gallery card, a collection chip or a text selection inside the
 *    app would dim the canvas and promise something that cannot happen.
 *
 * ── HOW THE OVERLAY AND THE SLOTS COEXIST ──────────────────────────────────
 * The overlay a page draws is PURELY VISUAL (`pointer-events: none`); drops are
 * caught at the window. A slot that wants a targeted drop calls
 * `stopPropagation` in its own handler, which means the window listener never
 * sees it. Anything the slots don't claim reaches the window and falls through
 * to the next empty slot. No z-index contest, and no overlay swallowing the
 * drop it was drawn to invite.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

export interface SourceDropOptions {
  /** How many slots this surface has. 1 means the whole window is the target. */
  slotCount: number;
  /**
   * Which slots are currently empty, lowest index first. The hook does not
   * track occupancy — the page already knows, and a second copy of that
   * knowledge is a second thing to keep in sync.
   */
  emptySlots: () => number[];
  /** Put a file in a slot. Called once per file, in slot order. */
  onFile: (slotIndex: number, file: File) => void;
  /** Off while a modal is up, or for any other page-level reason. */
  enabled?: boolean;
  /**
   * ⚠️ REQUIRED IN PRACTICE, AND THE REASON IS KEEP-ALIVE.
   *
   * Generative pages are not unmounted on navigation — they hide with
   * `display: none` and keep running. A window-level drag listener therefore
   * fires on EVERY generate page at once, so one dropped file would land in
   * Image → Image, Multi-Image Edit, Reference → Video and six others
   * simultaneously. Nothing would throw; you would just find images in tabs
   * you never opened.
   *
   * Point this at any element inside the page. `offsetParent === null` is the
   * documented runtime visibility test for this codebase, and it is evaluated
   * WHEN THE EVENT FIRES rather than during render — testing visibility during
   * render is the mistake the architecture notes call out separately.
   */
  hostRef?: { current: HTMLElement | null };
}

/** True when a drag carries actual files rather than in-app content. */
function carriesFiles(dt: DataTransfer | null): boolean {
  if (!dt) return false;
  // `types` is a DOMStringList in older Safari, so `includes` is not safe.
  for (let i = 0; i < dt.types.length; i++) if (dt.types[i] === 'Files') return true;
  return false;
}

export function useSourceDrop(opts: SourceDropOptions): { dragging: boolean } {
  const { slotCount, emptySlots, onFile, enabled = true, hostRef } = opts;
  const [dragging, setDragging] = useState(false);

  // Refs so the window listeners never need re-binding when a page re-renders,
  // which on these keep-alive pages is often.
  const depth = useRef(0);
  const latest = useRef({ emptySlots, onFile, slotCount, enabled, hostRef });
  latest.current = { emptySlots, onFile, slotCount, enabled, hostRef };

  /** Enabled AND actually on screen. See `hostRef` above. */
  const live = () => {
    const l = latest.current;
    if (!l.enabled) return false;
    if (!l.hostRef) return true;
    const el = l.hostRef.current;
    return !!el && el.offsetParent !== null;
  };

  /**
   * Fill from a drop that no slot claimed. Files go into empty slots in order;
   * if every slot is full, the last file replaces the final slot rather than
   * being silently discarded — a drop that appears to do nothing reads as a
   * broken drop target.
   */
  const fillFrom = useCallback((files: File[]) => {
    const { emptySlots: getEmpty, onFile: put, slotCount: n } = latest.current;
    const images = files.filter(f => f.type.startsWith('image/'));
    if (!images.length) return;
    const empties = getEmpty();
    images.forEach((file, i) => {
      const target = i < empties.length ? empties[i] : Math.min(n - 1, empties.length ? empties[empties.length - 1] : n - 1);
      put(target, file);
    });
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const onEnter = (e: DragEvent) => {
      if (!live() || !carriesFiles(e.dataTransfer)) return;
      depth.current += 1;
      if (depth.current === 1) setDragging(true);
    };
    const onLeave = () => {
      if (depth.current === 0) return;
      depth.current -= 1;
      if (depth.current === 0) setDragging(false);
    };
    const onOver = (e: DragEvent) => {
      if (!live() || !carriesFiles(e.dataTransfer)) return;
      // Without this the browser navigates to the dropped file and the app is
      // simply gone — the single most common way a drop target "silently fails".
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    };
    const onDrop = (e: DragEvent) => {
      depth.current = 0;
      setDragging(false);
      if (!live() || !carriesFiles(e.dataTransfer)) return;
      e.preventDefault();
      fillFrom(Array.from(e.dataTransfer?.files ?? []));
    };
    // Dragging out of the window entirely fires neither leave nor drop in every
    // browser; this is the reset that stops the canvas staying dimmed.
    const onEnd = () => { depth.current = 0; setDragging(false); };

    window.addEventListener('dragenter', onEnter);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('dragover', onOver);
    window.addEventListener('drop', onDrop);
    window.addEventListener('dragend', onEnd);
    return () => {
      window.removeEventListener('dragenter', onEnter);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('drop', onDrop);
      window.removeEventListener('dragend', onEnd);
      depth.current = 0;
    };
  }, [enabled, fillFrom]);
  /* eslint-disable-next-line react-hooks/exhaustive-deps */

  void slotCount;
  return { dragging };
}
