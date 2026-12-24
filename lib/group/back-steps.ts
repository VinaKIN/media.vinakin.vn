// Keeps the browser's history in step with what is open on a phone: a room, its
// information, a dialog. One history entry per open layer, so the Back button
// closes the top layer and leaves the page only when nothing is open.
type Past = Pick<History, "state" | "pushState" | "go">;
export function backSteps(past: () => Past, later: (f: () => void) => void) {
  const open: { close: () => void }[] = [];
  let planned = false,
    // A jump we asked for ourselves; its popstate must not close anything.
    waiting = false;
  const depth = () => Number(past().state?.vkSteps ?? 0) || 0;
  function settle() {
    planned = false;
    if (waiting) return;
    const extra = depth() - open.length;
    if (extra > 0) {
      waiting = true;
      past().go(-extra);
    } else
      for (let n = depth() + 1; n <= open.length; n++)
        past().pushState({ ...past().state, vkSteps: n }, "");
  }
  // Closing one dialog and opening the next happen together, so only the end
  // result is written.
  function plan() {
    if (planned) return;
    planned = true;
    later(settle);
  }
  return {
    add(close: () => void) {
      const layer = { close };
      open.push(layer);
      plan();
      return () => {
        const at = open.indexOf(layer);
        if (at >= 0) open.splice(at, 1);
        plan();
      };
    },
    // After a reload: drops steps left by the page before it.
    tidy: plan,
    moved() {
      if (!waiting) {
        const shut = open.splice(depth());
        shut.reverse().forEach((l) => l.close());
      }
      waiting = false;
      plan();
    },
  };
}
