import { useEffect } from 'react';

/** Below this, a touch is a tap on a row, not a swipe. */
const SLOP = 8;
/** How much of its speed a flick keeps each frame (at 60 fps). */
const FRICTION = 0.95;

type Scrollable = { getScrollableNode?: () => unknown };

/**
 * On iPhone Safari, the music list in its sheet (a Modal over the page) didn't move when
 * swiped, though it scrolled with a mouse wheel on a laptop and by touch in Chrome. Here
 * the list follows the finger itself, and keeps going after a flick, slowing down.
 *
 * `list` is the FlatList or ScrollView itself, kept in state from its `ref`: inside a
 * Modal on the web it mounts after the sheet, so a ref object would still be empty.
 * Taps still reach the rows: nothing is taken from the browser until the finger has
 * moved SLOP pixels.
 */
export function useTouchScroll(list: Scrollable | null, enabled: boolean) {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || !('ontouchstart' in window)) return;
    const node = list?.getScrollableNode?.();
    if (!(node instanceof HTMLElement)) return;

    let lastY = 0;
    let lastT = 0;
    let startY = 0;
    let dragging = false;
    /** Pixels per millisecond, upward positive (the way scrollTop grows). */
    let velocity = 0;
    let glide = 0;

    const stopGlide = () => {
      cancelAnimationFrame(glide);
      glide = 0;
    };

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      stopGlide();
      startY = lastY = e.touches[0].clientY;
      lastT = performance.now();
      dragging = false;
      velocity = 0;
    };

    const onMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const y = e.touches[0].clientY;
      if (!dragging && Math.abs(y - startY) < SLOP) return;
      dragging = true;
      // The list moves, not the page or the sheet under it.
      if (e.cancelable) e.preventDefault();
      const now = performance.now();
      const dy = lastY - y;
      node.scrollTop += dy;
      const dt = Math.max(1, now - lastT);
      velocity = 0.8 * (dy / dt) + 0.2 * velocity;
      lastY = y;
      lastT = now;
    };

    const onEnd = () => {
      if (!dragging) return;
      dragging = false;
      // A finger that stopped before lifting doesn't fling.
      if (performance.now() - lastT > 80) velocity = 0;
      let prev = performance.now();
      // Kept unrounded: scrollTop may round small steps away.
      let pos = node.scrollTop;
      const end = node.scrollHeight - node.clientHeight;
      const step = (now: number) => {
        const dt = now - prev;
        prev = now;
        velocity *= Math.pow(FRICTION, dt / 16.7);
        pos = Math.min(end, Math.max(0, pos + velocity * dt));
        node.scrollTop = pos;
        // Stops when slow, or at either end of the list.
        if (Math.abs(velocity) < 0.02 || pos <= 0 || pos >= end) return stopGlide();
        glide = requestAnimationFrame(step);
      };
      if (Math.abs(velocity) > 0.05) glide = requestAnimationFrame(step);
    };

    node.addEventListener('touchstart', onStart, { passive: true });
    node.addEventListener('touchmove', onMove, { passive: false });
    node.addEventListener('touchend', onEnd);
    node.addEventListener('touchcancel', onEnd);
    return () => {
      stopGlide();
      node.removeEventListener('touchstart', onStart);
      node.removeEventListener('touchmove', onMove);
      node.removeEventListener('touchend', onEnd);
      node.removeEventListener('touchcancel', onEnd);
    };
  }, [list, enabled]);
}
