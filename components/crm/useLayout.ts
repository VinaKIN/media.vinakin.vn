import { useMemo, useSyncExternalStore } from "react";
import { useSales } from "./useSales";
import {
  layoutKey,
  readLayout,
  writeLayout,
  type Layout,
} from "../../lib/crm/layout";

const subscribe = (notify: () => void) => {
  window.addEventListener("storage", notify);
  window.addEventListener(layoutKey, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(layoutKey, notify);
  };
};
const read = () => {
  try {
    return localStorage.getItem(layoutKey);
  } catch {
    return null;
  }
};

// The layout of the current role on this browser.
export function useLayout() {
  const m = useSales(),
    raw = useSyncExternalStore(subscribe, read, () => null);
  const layout = useMemo(() => readLayout(raw, m.role), [raw, m.role]);
  // Starts from what is stored now, so another tab's change is not lost.
  const change = (edit: (now: Layout) => Partial<Layout>) => {
    try {
      const latest = localStorage.getItem(layoutKey),
        now = readLayout(latest, m.role);
      localStorage.setItem(
        layoutKey,
        writeLayout(latest, m.role, { ...now, ...edit(now) }),
      );
      window.dispatchEvent(new Event(layoutKey));
      return true;
    } catch {
      m.warn("Trình duyệt chặn ghi nên chưa lưu được cách sắp xếp.");
      return false;
    }
  };
  return { layout, change };
}
