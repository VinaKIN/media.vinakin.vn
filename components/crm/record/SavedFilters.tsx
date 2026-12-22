import { type SyntheticEvent, useState, useSyncExternalStore } from "react";
import { useSales } from "../useSales";

const key = "vk.crm.filters.v1";
type Saved = { slug: string; name: string; query: Record<string, string> };
const kept = /^(q|f\d|sort|desc|metric|hide|layout|mode|tab)$/;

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
export function SavedFilters() {
  const m = useSales(),
    all = parse(useSyncExternalStore(subscribe, read, () => "[]")),
    mine = all.filter((x) => x.slug === m.slug);
  const [name, type] = useState(""),
    [picked, pick] = useState("");
  const write = (list: Saved[]) => {
    try {
      localStorage.setItem(key, JSON.stringify(list));
      window.dispatchEvent(new Event(key));
    } catch {
      m.warn("Trình duyệt chặn ghi nên chưa lưu được bộ lọc.");
    }
  };
  const save = () => {
    const query = Object.fromEntries(
      Object.entries(m.params).filter(([k, v]) => v && kept.test(k)),
    ) as Record<string, string>;
    write([
      ...all.filter((x) => x.slug !== m.slug || x.name !== name.trim()),
      { slug: m.slug, name: name.trim(), query },
    ]);
    pick(name.trim());
    type("");
  };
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
        <button type="button" disabled={!name.trim()} onClick={save}>
          Lưu bộ lọc hiện tại
        </button>
        {mine.some((x) => x.name === picked) && (
          <button
            type="button"
            onClick={() =>
              write(all.filter((x) => x.slug !== m.slug || x.name !== picked))
            }
          >
            Bỏ “{picked}”
          </button>
        )}
      </div>
    </details>
  );
}
