import { useCallback, useEffect, useState } from "react";
import type { View } from "./Home";

type Board = { view: View; filter: string; q: string; selected: string };
const initial: Board = { view: "Tổng quan", filter: "", q: "", selected: "" };

function previous(owner: string) {
  const entry = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  const snapshot = history.state?.vkHome;
  if (entry?.type !== "back_forward" || snapshot?.owner !== owner || location.hash ||
      !["Tổng quan", "Cảnh báo", "Khách hàng", "Vận hành"].includes(snapshot.view) ||
      ![snapshot.filter, snapshot.q, snapshot.selected].every(v => typeof v === "string"))
    return initial;
  return snapshot as Board;
}

// Chỉ lưu ngữ cảnh trong chính mục lịch sử này, không lưu bản ghi hoặc đưa từ khóa vào URL.
export function useHomeBoard(owner: string) {
  const [board, set] = useState<Board>(() => previous(owner));
  const [visit, reset] = useState(0);
  const change = useCallback((view: View, filter = "") => {
    set({ ...initial, view, filter });
    reset(n => n + 1);
  }, []);
  useEffect(() => {
    const remember = (event: MouseEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest("a[href]")) return;
      const offsets = Array.from(document.querySelectorAll(".vh-home main .vh-scroll"), el => el.scrollTop);
      history.replaceState({ ...history.state, vkHome: { owner, ...board, offsets, y: window.scrollY } }, "");
    };
    document.addEventListener("click", remember, true);
    return () => document.removeEventListener("click", remember, true);
  }, [board, owner]);
  useEffect(() => {
    if (!visit && previous(owner) === initial) return;
    const frame = requestAnimationFrame(() => {
      if (visit) {
        const top = document.querySelector(".vh-home > .vh-top")?.getBoundingClientRect().bottom ?? 0;
        const nav = document.querySelector(".vh-home .vh-nav");
        if (nav) window.scrollBy(0, nav.getBoundingClientRect().top - top - 8);
      } else {
        const { offsets, y } = history.state.vkHome;
        document.querySelectorAll(".vh-home main .vh-scroll").forEach((el, i) => {
          if (Number.isFinite(offsets?.[i])) el.scrollTop = offsets[i];
        });
        if (Number.isFinite(y)) window.scrollTo(0, y);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [visit, owner]);
  return { ...board, change, update: (patch: Partial<Omit<Board, "view">>) =>
    set(current => ({ ...current, ...patch })) };
}
