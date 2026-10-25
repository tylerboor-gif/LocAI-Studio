import React, { useLayoutEffect, useRef, useEffect, useState, type ReactNode } from 'react';

/**
 * CardMarquee — a self-contained, transform-driven horizontal card strip.
 *
 * WHY THIS EXISTS: the welcome-screen card row resisted every native-overflow
 * scrolling fix across several builds — some layer of the grid/flex/overlay chain
 * kept the row from ever registering as scrollable, and horizontal swipes fell
 * through to browser back/forward navigation. This component sidesteps native
 * scrolling entirely:
 *
 *   • Motion is a CSS transform driven by requestAnimationFrame — the strip
 *     auto-drifts right-to-left regardless of any ancestor overflow behavior.
 *   • Content is duplicated once (marquee-style) for a seamless infinite loop.
 *   • Wheel/trackpad horizontal gestures are intercepted with a NON-passive
 *     listener and preventDefault(), so they move the strip and can never reach
 *     the browser's swipe-to-navigate. Vertical wheel passes through untouched.
 *   • Pointer drag (mouse or touch) scrubs the strip directly; a drag suppresses
 *     the click so you don't accidentally open a card while scrubbing.
 *   • If content fits the viewport, it centers statically — no motion, no loop.
 *
 * The first child renders leftmost at start (pass newest-first).
 */
interface Props {
  children: ReactNode;
  /** px per frame of auto-drift (~0.4 ≈ 24px/s at 60fps) */
  speed?: number;
  /** gap between cards, and between the two content copies */
  gap?: number;
  /** ms to pause auto-drift after the user interacts */
  resumeAfterMs?: number;
}

export function CardMarquee({ children, speed = 0.4, gap = 10, resumeAfterMs = 2500 }: Props) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const offsetRef = useRef(0);
  const loopWidthRef = useRef(0);       // width of one content copy + gap
  const pausedUntilRef = useRef(0);
  const dragRef = useRef<{ pointerId: number; startX: number; startOffset: number } | null>(null);
  const movedRef = useRef(false);
  const [overflowing, setOverflowing] = useState(false);
  const overflowingRef = useRef(false);

  // Keep a ref in sync so the rAF loop and listeners see the latest value.
  useLayoutEffect(()=>{ overflowingRef.current = overflowing; },[overflowing]);

  const wrap = (x: number) => {
    const L = loopWidthRef.current;
    if (L <= 0) return 0;
    return ((x % L) + L) % L;
  };

  const applyTransform = () => {
    const track = trackRef.current;
    if (track) track.style.transform = `translate3d(${-offsetRef.current}px, 0, 0)`;
  };

  // Measure content vs viewport; decide whether we loop at all.
  useEffect(() => {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    if (!viewport || !content) return;

    const measure = () => {
      const contentW = content.getBoundingClientRect().width;
      const viewportW = viewport.getBoundingClientRect().width;
      loopWidthRef.current = contentW + gap;
      const over = contentW > viewportW + 2;
      if (over !== overflowingRef.current) setOverflowing(over);
      if (!over) { offsetRef.current = 0; applyTransform(); }
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(viewport);
    ro.observe(content);
    return () => ro.disconnect();
  }, [gap, children]);

  // Auto-drift loop — pure transform, no scrollLeft involved.
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (!overflowingRef.current) return;
      if (dragRef.current) return;                    // paused while dragging
      if (Date.now() < pausedUntilRef.current) return; // paused after interaction
      offsetRef.current = wrap(offsetRef.current + speed);
      applyTransform();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [speed]);

  // Wheel: consume horizontal gestures (this is what previously escaped to
  // browser back/forward). Must be non-passive to preventDefault.
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const onWheel = (e: WheelEvent) => {
      if (!overflowingRef.current) return;
      const scale = e.deltaMode === 1 ? 16 : 1; // line-mode (Firefox) → px
      const dx = e.deltaX * scale;
      const dy = e.deltaY * scale;
      // Horizontal intent: trackpad horizontal swipe, or shift+wheel.
      const delta = Math.abs(dx) > Math.abs(dy) ? dx : (e.shiftKey ? dy : 0);
      if (delta === 0) return; // vertical scroll — let the page have it
      e.preventDefault();      // never let it become browser navigation
      offsetRef.current = wrap(offsetRef.current + delta);
      applyTransform();
      pausedUntilRef.current = Date.now() + resumeAfterMs;
    };
    viewport.addEventListener('wheel', onWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', onWheel);
  }, [resumeAfterMs]);

  // Pointer drag — mouse and touch scrubbing. touchAction:'pan-y' on the viewport
  // means vertical touch scrolls the page while horizontal moves come to us.
  function onPointerDown(e: React.PointerEvent) {
    if (!overflowingRef.current) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragRef.current = { pointerId: e.pointerId, startX: e.clientX, startOffset: offsetRef.current };
    movedRef.current = false;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: React.PointerEvent) {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    if (Math.abs(dx) > 5) movedRef.current = true;
    offsetRef.current = wrap(d.startOffset - dx); // drag right → strip follows finger
    applyTransform();
  }
  function endDrag(e: React.PointerEvent) {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;
    pausedUntilRef.current = Date.now() + resumeAfterMs;
  }
  // A real drag shouldn't also open the card under the pointer.
  function onClickCapture(e: React.MouseEvent) {
    if (movedRef.current) {
      e.preventDefault();
      e.stopPropagation();
      movedRef.current = false;
    }
  }

  return (
    <div
      ref={viewportRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onClickCapture={onClickCapture}
      style={{
        alignSelf: 'stretch',
        width: '100%',
        minWidth: 0,
        overflow: 'hidden',
        touchAction: 'pan-y',
        cursor: overflowing ? 'grab' : 'default',
        paddingTop: 4,
        paddingBottom: 8,
        // Belt-and-braces: even if something re-introduces horizontal overflow
        // upstream, gestures at our edges stay here.
        overscrollBehaviorX: 'contain',
      }}
    >
      <div
        ref={trackRef}
        style={{
          display: 'flex',
          gap,
          width: 'max-content',
          willChange: 'transform',
          ...(overflowing ? {} : { width: '100%', justifyContent: 'center' }),
        }}
      >
        <div ref={contentRef} style={{ display: 'flex', gap, flexShrink: 0 }}>
          {children}
        </div>
        {overflowing && (
          <div aria-hidden style={{ display: 'flex', gap, flexShrink: 0 }}>
            {children}
          </div>
        )}
      </div>
    </div>
  );
}

