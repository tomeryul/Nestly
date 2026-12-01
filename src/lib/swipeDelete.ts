import { useCallback, useRef } from "react";
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from "react";
import { haptic, FLICK } from "./motion";

type Handlers = {
  onPointerDown?: (e: ReactPointerEvent) => void;
  onPointerMove?: (e: ReactPointerEvent) => void;
  onPointerUp?: (e: ReactPointerEvent) => void;
  onPointerCancel?: (e: ReactPointerEvent) => void;
  onPointerLeave?: (e: ReactPointerEvent) => void;
  onClickCapture?: (e: ReactMouseEvent) => void;
  onContextMenu?: (e: ReactMouseEvent) => void;
};

const START = 12; // px of sideways travel before the row is "being swiped"
const COMMIT = 0.38; // share of the row's width past which a release deletes

/**
 * Swipe a row toward its trailing edge to delete it, as in Mail or Reminders.
 * The row follows the finger, a red "מחיקה" shows in the gap it leaves (the
 * `.swipe-row` CSS), and letting go past ~40% (or with a flick) slides it away
 * and calls `onDelete` — which in Nestly deletes at once with an Undo toast.
 * Short of that it springs back. Vertical movement is left to the page scroll.
 *
 * `bind(onDelete, other)` returns the row's pointer handlers, chained with
 * `other` (e.g. the long-press handlers) so both gestures live on one row.
 */
export function useSwipeDelete() {
  const st = useRef<{ x: number; y: number; t: number; el: HTMLElement; dir: 1 | -1; dx: number; v: number; on: boolean; off: boolean } | null>(null);
  const swallow = useRef(false);

  const reset = (el: HTMLElement, animate: boolean) => {
    const done = () => {
      el.style.transition = "";
      el.style.removeProperty("--swipe");
      el.removeAttribute("data-swiping");
      el.removeAttribute("data-settling");
    };
    if (!animate) {
      el.style.transform = "";
      return done();
    }
    // The row and its red gap spring back together, then the gap is dropped.
    el.setAttribute("data-settling", "");
    el.style.transition = "transform 260ms cubic-bezier(0.2, 0.9, 0.3, 1)";
    el.style.transform = "";
    el.style.setProperty("--swipe", "0px");
    window.setTimeout(done, 280);
  };

  return useCallback(
    (onDelete: () => void, other: Handlers = {}): Handlers & { className?: string } => ({
      onPointerDown: (e) => {
        other.onPointerDown?.(e);
        if (e.pointerType === "mouse") return; // a computer has the trash in the menu
        if ((e.target as HTMLElement).closest(".nst-grip, input, textarea")) return;
        const el = e.currentTarget as HTMLElement;
        // Trailing edge: left in Hebrew, so the row slides to the right.
        const dir = getComputedStyle(el).direction === "rtl" ? 1 : -1;
        st.current = { x: e.clientX, y: e.clientY, t: e.timeStamp, el, dir, dx: 0, v: 0, on: false, off: false };
      },
      onPointerMove: (e) => {
        other.onPointerMove?.(e);
        const s = st.current;
        if (!s || s.off) return;
        const dx = e.clientX - s.x;
        const dy = e.clientY - s.y;
        if (!s.on) {
          if (Math.abs(dy) > START && Math.abs(dy) > Math.abs(dx)) {
            s.off = true; // it's a scroll
            return;
          }
          if (Math.abs(dx) < START || Math.abs(dx) < Math.abs(dy) * 1.2) return;
          s.on = true;
          s.x = e.clientX; // start from here so the row doesn't jump
          s.el.setAttribute("data-swiping", "");
          s.el.style.transition = "";
          try {
            s.el.setPointerCapture(e.pointerId);
          } catch {
            /* not capturable — still works while the finger stays on the row */
          }
          return;
        }
        // Only toward the trailing edge; the other way barely gives.
        const raw = (e.clientX - s.x) * s.dir;
        const d = raw > 0 ? raw : raw / 6;
        const dt = Math.max(1, e.timeStamp - s.t);
        s.v = 0.6 * ((d - s.dx) / dt) + 0.4 * s.v; // points/ms, smoothed
        s.dx = d;
        s.t = e.timeStamp;
        s.el.style.transform = `translateX(${d * s.dir}px)`;
        s.el.style.setProperty("--swipe", `${Math.max(0, d)}px`);
      },
      onPointerUp: (e) => {
        other.onPointerUp?.(e);
        const s = st.current;
        st.current = null;
        if (!s?.on) return;
        // The click that ends a swipe must not also tick the row.
        swallow.current = true;
        window.setTimeout(() => (swallow.current = false), 350);
        const w = s.el.offsetWidth;
        const fast = s.dx > 50 && s.v > FLICK * 6 && e.timeStamp - s.t < 80;
        if (s.dx > w * COMMIT || fast) {
          haptic(10);
          const el = s.el;
          el.style.transition = "transform 200ms cubic-bezier(0.3, 0, 0.8, 0.15)";
          el.style.transform = `translateX(${w * 1.05 * s.dir}px)`;
          el.style.setProperty("--swipe", `${w * 1.05}px`);
          window.setTimeout(() => {
            onDelete();
            // If the row is still here (a failed delete, or Undo), put it back.
            window.setTimeout(() => el.isConnected && reset(el, false), 400);
          }, 190);
        } else {
          reset(s.el, true);
        }
      },
      onPointerCancel: (e) => {
        other.onPointerCancel?.(e);
        const s = st.current;
        st.current = null;
        if (s?.on) reset(s.el, true);
      },
      onPointerLeave: (e) => {
        other.onPointerLeave?.(e);
      },
      onClickCapture: (e) => {
        if (swallow.current) {
          swallow.current = false;
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        other.onClickCapture?.(e);
      },
      onContextMenu: other.onContextMenu,
    }),
    [],
  );
}
