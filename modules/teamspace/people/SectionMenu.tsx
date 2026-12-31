import { ChevronDown, ListTree } from "lucide-react";
import { useState, type ReactNode } from "react";
import { availableSections, currentSection, type Entry } from "./sections";
import type { primarySections } from "./navigation";
import { useDesk } from "./Desk";
type Area = (typeof primarySections)[number];

function useSection(area: Area) {
  const { role, params, go } = useDesk();
  const choices = availableSections(area, role);
  const selected = currentSection(
    area,
    params.get("tab") || "dashboard",
    params,
    role,
  );
  function href(e: Entry) {
    const q = new URLSearchParams();
    for (const k of ["role", "sample", "seat"])
      if (params.has(k)) q.set(k, params.get(k)!);
    for (const [k, v] of Object.entries(e.target)) q.set(k, v);
    return "?" + q.toString();
  }
  return { choices, selected, go, href };
}

export function SectionGroup({
  area,
  name,
  active,
  children,
}: {
  area: Area;
  name: string;
  active: boolean;
  children: ReactNode;
}) {
  const { choices, selected, go, href } = useSection(area);
  const [expand, toggle] = useState(active);
  const multiple = choices.length > 1;
  return (
    <div className="pp-section-group">
      <div
        className="pp-tree-head"
        onClickCapture={(e) => {
          if (!expand && (e.target as Element).closest("button:first-child"))
            toggle(true);
        }}
      >
        {children}
        {multiple && (
          <button
            type="button"
            className="pp-tree-toggle"
            aria-expanded={expand}
            aria-controls={"tree-" + area}
            aria-label={(expand ? "Thu gọn " : "Mở rộng ") + name}
            onClick={() => toggle(!expand)}
          >
            <ChevronDown size={15} />
          </button>
        )}
      </div>
      {multiple && (
        <div className="pp-children" id={"tree-" + area} hidden={!expand}>
          {choices.map((item) => (
            <a
              key={item.title}
              href={href(item)}
              aria-current={active && selected === item ? "page" : undefined}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                e.preventDefault();
                go(item.target);
              }}
            >
              {item.title}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

export function CompactSections({ area }: { area: Area }) {
  const { choices, selected, go } = useSection(area);
  if (choices.length < 2) return null;
  return (
    <label className="pp-sections">
      <ListTree size={17} aria-hidden />
      <select
        aria-label="Chọn mục con"
        value={selected?.title || ""}
        onChange={(e) => {
          const item = choices.find((i) => i.title === e.target.value);
          if (item) go(item.target);
        }}
      >
        <option value="" disabled>
          Chọn chức năng
        </option>
        {choices.map((item) => (
          <option key={item.title}>{item.title}</option>
        ))}
      </select>
    </label>
  );
}
