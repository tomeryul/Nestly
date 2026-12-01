import { useCallback, useEffect, useRef } from "react";
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from "react";
import { haptic } from "./motion";

const HOLD_MS = 450;
const SLOP = 10; // px a finger may wander before it's a scroll, not a press

/**
 * Press and hold a row for its quick actions. One hook per list; `bind(fn)` gives
 * the handlers for one row. The tap that ends a long press is swallowed, so the
 * row's own click (open, tick) doesn't also fire. A scroll, or a drag on the
 * row's grip, cancels it. Right-click does the same on a computer.
 */
export function useLongPress() {
  const timer = useRef<number | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);

  const cancel = useCallback(() => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    start.current = null;
  }, []);
  useEffect(() => cancel, [cancel]);

  return useCallback(
    (onLong: () => void) => ({
      onPointerDown: (e: ReactPointerEvent) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        // The grip reorders the list; holding it must not open the menu too.
        if ((e.target as HTMLElement).closest(".nst-grip, input, textarea")) return;
        fired.current = false;
        cancel();
        start.current = { x: e.clientX, y: e.clientY };
        timer.current = window.setTimeout(() => {
          timer.current = null;
          fired.current = true;
          haptic(12);
          onLong();
        }, HOLD_MS);
      },
      onPointerMove: (e: ReactPointerEvent) => {
        const s = start.current;
        if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > SLOP) cancel();
      },
      onPointerUp: cancel,
      onPointerCancel: cancel,
      onPointerLeave: cancel,
      onClickCapture: (e: ReactMouseEvent) => {
        if (!fired.current) return;
        fired.current = false;
        e.preventDefault();
        e.stopPropagation();
      },
      onContextMenu: (e: ReactMouseEvent) => {
        e.preventDefault();
        if (fired.current) return; // iOS may send one after the hold
        cancel();
        onLong();
      },
    }),
    [cancel],
  );
}
