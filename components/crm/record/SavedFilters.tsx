import { type SyntheticEvent, useState, useSyncExternalStore } from "react";
import { useSales } from "../useSales";

const key = "vk.crm.filters.v1";
type Saved = {
  slug: string;
  name: string;
  query: Record<string, string>;
  folder?: string;
  role?: string;
};
const kept =
  /^(q|f\d|sort|sortMore|desc|metric|hide|layout|mode|tab|period|start|end|scope|by|debtBy|span)$/;

const subscribe = (notify: () => void) => {
  window.addEventListener("storage", notify);
  window.addEventListener(key, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(key, notify);
  };
};
const read = () => {
  try {
    return localStorage.getItem(key) ?? "[]";
  } catch {
    return "[]";
  }
};
// A broken or foreign value counts as no saved filters.
function parse(raw: string): Saved[] {
  try {
    const list: unknown = JSON.parse(raw);
    return Array.isArray(list)
      ? list.filter(
          (x): x is Saved =>
            !!x &&
            typeof x.slug === "string" &&
            typeof x.name === "string" &&
            !!x.query &&
            (x.folder === undefined || typeof x.folder === "string") &&
            Object.values(x.query).every((v) => typeof v === "string"),
        )
      : [];
  } catch {
    return [];
  }
}

// A menu opens leftwards from its button. When the button has wrapped to the
// left edge, shift the menu so it does not cover the sidebar.
export function keepInside(e: SyntheticEvent<HTMLDetailsElement>) {
  const menu = e.currentTarget.querySelector<HTMLElement>(".sx-pop"),
    page = e.currentTarget.closest("main");
  if (!menu || !page || !e.currentTarget.open) return;
  menu.style.translate = "";
  const over =
    page.getBoundingClientRect().left + 12 - menu.getBoundingClientRect().left;
  if (over > 0) menu.style.translate = over + "px 0";
}
// Saved conditions of this page and role. Older ones carry no role.
export function useSavedFilters() {
  const m = useSales(),
    all = parse(useSyncExternalStore(subscribe, read, () => "[]"));
  const ours = (x: Saved) =>
    x.slug === m.slug && (!x.role || x.role === m.role);
  const write = (list: Saved[]) => {
    try {
      localStorage.setItem(key, JSON.stringify(list));
      window.dispatchEvent(new Event(key));
      return true;
    } catch {
      m.warn("Trình duyệt chặn ghi nên chưa lưu được bộ lọc.");
      return false;
    }
  };
  const save = (name: string, folder = "") => {
    const query = Object.fromEntries(
      Object.entries(m.params).filter(([k, v]) => v && kept.test(k)),
    ) as Record<string, string>;
    return write([
      ...all.filter((x) => !ours(x) || x.name !== name),
      {
        slug: m.slug,
        name,
        query,
        role: m.role,
        ...(folder ? { folder } : {}),
      },
    ]);
  };
  const remove = (name: string) =>
    write(all.filter((x) => !ours(x) || x.name !== name));
  return { mine: all.filter(ours), save, remove };
}

export function SavedFilters() {
  const m = useSales(),
    { mine, save, remove } = useSavedFilters();
  const [name, type] = useState(""),
    [picked, pick] = useState("");
  return (
    <details onToggle={keepInside}>
      <summary>Bộ lọc đã lưu</summary>
      <div className="sx-pop panel">
        {mine.map((x) => (
          <button
            key={x.name}
            type="button"
            aria-pressed={picked === x.name}
            onClick={() => {
              pick(x.name);
              m.set(x.query, false, true);
            }}
          >
            {x.name}
          </button>
        ))}
        <input
          aria-label="Tên bộ lọc"
          placeholder="Tên bộ lọc"
          maxLength={60}
          value={name}
          onChange={(e) => type(e.target.value)}
        />
        <button
          type="button"
          disabled={!name.trim()}
          onClick={() => {
            if (save(name.trim())) {
              pick(name.trim());
              type("");
            }
          }}
        >
          Lưu bộ lọc hiện tại
        </button>
        {mine.some((x) => x.name === picked) && (
          <button type="button" onClick={() => remove(picked)}>
            Bỏ “{picked}”
          </button>
        )}
      </div>
    </details>
  );
}
