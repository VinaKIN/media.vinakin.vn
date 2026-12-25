import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type TouchEvent,
} from "react";

const far = 48,
  longest = 76,
  skip = (e: { target: EventTarget }) =>
    !!(e.target as Element).closest("a,button,input,audio,dialog");
type Hold = {
  x: number;
  y: number;
  timer: number;
  mode: "wait" | "pull" | "held" | "off";
};
// Gestures on one message of a phone: pull aside to answer, tap twice to like,
// hold or tap once for everything else.
export function useTouch(
  on: boolean,
  own: boolean,
  act: { answer: () => void; like: () => void; more: () => void },
) {
  const [pull, move] = useState(0),
    hold = useRef<Hold | null>(null),
    tap = useRef(0);
  useEffect(
    () => () => {
      clearTimeout(hold.current?.timer);
      clearTimeout(tap.current);
    },
    [],
  );
  if (!on) return { pull: 0, touch: {} };
  const stop = () => {
    clearTimeout(hold.current?.timer);
    hold.current = null;
    move(0);
  };
  return {
    pull,
    touch: {
      onTouchStart: (e: TouchEvent) => {
        clearTimeout(hold.current?.timer);
        if (e.touches.length > 1 || skip(e)) {
          hold.current = null;
          return;
        }
        const { clientX: x, clientY: y } = e.touches[0];
        hold.current = {
          x,
          y,
          mode: "wait",
          timer: window.setTimeout(() => {
            if (hold.current?.mode !== "wait") return;
            hold.current.mode = "held";
            act.more();
          }, 450),
        };
      },
      onTouchMove: (e: TouchEvent) => {
        const h = hold.current;
        if (!h || h.mode === "off" || h.mode === "held") return;
        const across = (e.touches[0].clientX - h.x) * (own ? -1 : 1),
          down = Math.abs(e.touches[0].clientY - h.y);
        if (h.mode === "wait") {
          if (down < 10 && Math.abs(across) < 10) return;
          clearTimeout(h.timer);
          h.mode = across > down ? "pull" : "off";
        }
        if (h.mode === "pull") move(Math.max(0, Math.min(longest, across)));
      },
      onTouchEnd: (e: TouchEvent) => {
        const mode = hold.current?.mode,
          enough = mode === "pull" && pull >= far;
        stop();
        // The finger already did its work: no click afterwards.
        if ((mode === "pull" || mode === "held") && e.cancelable)
          e.preventDefault();
        if (enough) act.answer();
      },
      onTouchCancel: stop,
      // Holding must not bring up the browser's own menu as well.
      onContextMenu: (e: MouseEvent) => {
        if (!skip(e)) e.preventDefault();
      },
      onClick: (e: MouseEvent) => {
        if (skip(e)) return;
        // Pressed through a screen reader: there is no second tap to wait for.
        if (e.detail === 0) return act.more();
        if (tap.current) {
          clearTimeout(tap.current);
          tap.current = 0;
          return act.like();
        }
        tap.current = window.setTimeout(() => {
          tap.current = 0;
          act.more();
        }, 260);
      },
    },
  };
}
