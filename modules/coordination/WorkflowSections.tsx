"use client";
import { createContext, useContext } from "react";
import { ListChecks, Columns3, Workflow, Target, Link2, ChevronDown } from "lucide-react";
import { goalHref, sections, type Section } from "./logic/workspace";

const items = [
  ["work", "Công việc", ListChecks],
  ["process", "Quy trình", Columns3],
  ["studio", "Tự động hóa", Workflow],
  ["goals", "Mục tiêu & KPI", Target],
  ["linked", "Việc gắn KPI", Link2],
] as const;

// Chỉ nhớ bộ lọc trong lần mở trang hiện tại, tách từng người xem.
export const SectionHistory = createContext<Map<string, string> | null>(null);
export function WorkflowSections({
  active,
  actor,
  portable,
}: {
  active: Section;
  actor: number | undefined;
  portable: boolean;
}) {
  const memory = useContext(SectionHistory);
  const targets = sections(actor);
  const available = items.filter(([id]) => id === active || targets[id]);
  if (available.length < 2) return null;
  const base = portable ? "workflow.html" : "/workflow";
  const key = (id: Section) => actor + "." + id;
  const route = (id: Section) => memory?.get(key(id)) || targets[id];
  const href = (id: Section) =>
    id === "goals" ? goalHref(portable, route(id)) : base + route(id);
  function go(id: Section) {
    if (active === id || !targets[id]) return;
    const url = new URL(href(id), location.href);
    if (url.pathname !== location.pathname) {
      location.assign(url.href);
      return;
    }
    const query = new URLSearchParams(location.search);
    for (const k of ["view", "mode", "panel", "focus", "show", "quick"])
      query.delete(k);
    if (active === "goals" && actor !== undefined) {
      query.delete("tab");
      query.delete("role");
      query.set("studio", "goals");
      query.set("actor", String(actor));
    }
    memory?.set(key(active), "?" + query.toString());
    window.history.pushState(null, "", url);
    window.dispatchEvent(new Event("vk-pair"));
    window.scrollTo(0, 0);
    requestAnimationFrame(() => {
      const select = document.querySelector<HTMLSelectElement>(
        ".gw-sections select",
      );
      const current = select?.offsetWidth
        ? select
        : document.querySelector<HTMLElement>(
            ".gw-sections [aria-current=page]",
          );
      current?.focus({ preventScroll: true });
    });
  }
  return (
    <nav className="gw-sections" aria-label="Khu vực Workflow">
      {available.map(([id, label, Icon]) => (
        <a
          key={id}
          aria-current={id === active ? "page" : undefined}
          href={href(id)}
          onClick={(e) => {
            if (
              e.ctrlKey ||
              e.metaKey ||
              e.altKey ||
              e.shiftKey ||
              e.button !== 0
            )
              return;
            e.preventDefault();
            go(id);
          }}
        >
          <Icon size={16} aria-hidden />
          {label}
        </a>
      ))}
      <label>
        <select
          aria-label="Chuyển khu vực Workflow"
          value={active}
          onChange={(e) => go(e.target.value as Section)}
        >
          {available.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <ChevronDown size={15} aria-hidden />
      </label>
    </nav>
  );
}
