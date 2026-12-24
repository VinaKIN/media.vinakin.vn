import { useEffect, useRef } from "react";
import { backSteps } from "../../lib/group/back-steps";

const steps =
  typeof window === "undefined"
    ? null
    : backSteps(
        () => window.history,
        (f) => setTimeout(f),
      );
if (steps) window.addEventListener("popstate", steps.moved);

export const useCleanHistory = () => useEffect(() => steps?.tidy(), []);
// On a phone, Back closes what is open instead of leaving Chat.
export function useBack(open: boolean, close: () => void) {
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    if (!open || !steps || !window.matchMedia("(max-width: 760px)").matches)
      return;
    return steps.add(() => latest.current());
  }, [open]);
}
