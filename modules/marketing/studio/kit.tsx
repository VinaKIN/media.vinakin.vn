import {
  createContext,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { GripVertical } from "lucide-react";
import type { Ticket } from "../../../scripts/marketing-v10/operations";
import type { StudioData, Right } from "./domain";
export type Context = {
  s: StudioData;
  user: string;
  rows: Ticket[];
  marketing: import("../../../scripts/marketing-v10/suite").Marketing | null;
  focus?: string;
  go: (key: string, focus?: string) => void;
  pick: (id: string) => void;
  access: (r: Right) => boolean;
  save: (
    cap: Right | "ops",
    label: string,
    fn: (next: StudioData) => void,
    undoable?: boolean,
  ) => Promise<boolean>;
  unsubscribe: (id: string) => Promise<boolean>;
  notify: (text: string) => void;
};
export const StudioContext = createContext<Context | null>(null);
export const useStudio = () => useContext(StudioContext)!;
type D = { id: string; label: string; over?: HTMLElement };
const DragContext = createContext<{
  active: D | null;
  start: (x: D) => void;
  hover: (e?: HTMLElement) => void;
  end: (drop: boolean) => void;
} | null>(null);
export function DragSurface({ children }: { children: ReactNode }) {
  const drag = useRef<D | null>(null),
    [active, set] = useState<D | null>(null),
    [live, say] = useState("");
  function start(x: D) {
    drag.current = x;
    set(x);
    say(
      "Đang cầm " +
        x.label +
        ". Dùng phím mũi tên, phím cách để thả, Escape để hủy.",
    );
  }
  function hover(el?: HTMLElement) {
    const x = drag.current;
    if (!x || x.over === el) return;
    x.over?.removeAttribute("data-over");
    x.over = el;
    if (el) {
      el.dataset.over = "1";
      say(el.dataset.drop ?? "");
    }
  }
  function end(drop: boolean) {
    const x = drag.current;
    if (!x) return;
    x.over?.removeAttribute("data-over");
    if (drop && x.over) {
      x.over.dispatchEvent(new CustomEvent("vkdrop", { detail: x.id }));
      say("Đã thả vào " + x.over.dataset.drop);
    } else say("Đã hủy kéo");
    drag.current = null;
    set(null);
  }
  return (
    <DragContext.Provider value={{ active, start, hover, end }}>
      <div
        className="vsurface"
        data-drag={!!active}
        onKeyDown={(e) => {
          const x = drag.current;
          if (!x) return;
          const zones = Array.from(
            e.currentTarget.querySelectorAll<HTMLElement>("[data-drop]"),
          ).filter(
            (el) => el.offsetWidth && el.dataset.for === x.id.split(":")[0],
          );
          if (e.key === "Escape") {
            e.preventDefault();
            end(false);
          } else if (e.key.startsWith("Arrow") && zones.length) {
            e.preventDefault();
            const inc = ["ArrowLeft", "ArrowUp"].includes(e.key) ? -1 : 1;
            const i = x.over ? zones.indexOf(x.over) : inc === 1 ? -1 : 0;
            const zone = zones[(i + inc + zones.length) % zones.length];
            hover(zone);
            zone.scrollIntoView({ block: "nearest", inline: "nearest" });
          }
        }}
      >
        {children}
        <span className="vsr" aria-live="assertive">
          {live}
        </span>
      </div>
    </DragContext.Provider>
  );
}
export function Grip({ id, label }: { id: string; label: string }) {
  const d = useContext(DragContext)!,
    timer = useRef<number>(0),
    held = useRef(false);
  return (
    <button
      type="button"
      className="vgrip"
      draggable
      title={"Kéo " + label + " · Phím cách và mũi tên"}
      aria-label={"Di chuyển " + label}
      aria-pressed={d.active?.id === id}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", id);
        d.start({ id, label });
      }}
      onDragEnd={() => d.end(false)}
      onKeyDown={(e) => {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          if (!e.repeat) {
            if (d.active) d.end(true);
            else d.start({ id, label });
          }
        }
      }}
      onPointerDown={(e) => {
        if (e.pointerType === "mouse") return;
        e.currentTarget.setPointerCapture(e.pointerId);
        timer.current = window.setTimeout(() => {
          held.current = true;
          d.start({ id, label });
        }, 250);
      }}
      onPointerMove={(e) => {
        if (!held.current) return;
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const zone = el?.closest<HTMLElement>("[data-drop]");
        d.hover(zone?.dataset.for === id.split(":")[0] ? zone : undefined);
        const scroller = el?.closest(".vscroll");
        if (scroller) {
          const box = scroller.getBoundingClientRect();
          scroller.scrollBy(
            e.clientX < box.left + 38
              ? -20
              : e.clientX > box.right - 38
                ? 20
                : 0,
            0,
          );
        }
        if (e.clientY < 90 || e.clientY > innerHeight - 70)
          el?.closest("main")?.scrollBy(0, e.clientY < 90 ? -30 : 30);
      }}
      onPointerUp={() => {
        clearTimeout(timer.current);
        if (held.current) d.end(true);
        held.current = false;
      }}
      onPointerCancel={() => {
        clearTimeout(timer.current);
        held.current = false;
        d.end(false);
      }}
    >
      <GripVertical size={16} />
    </button>
  );
}
export function Drop({
  kind,
  label,
  onDrop,
  children,
  cls = "",
  invalid = false,
}: {
  kind: string;
  label: string;
  onDrop: (id: string) => void;
  children: ReactNode;
  cls?: string;
  invalid?: boolean;
}) {
  const d = useContext(DragContext)!;
  return (
    <div
      className={cls}
      data-drop={label}
      data-for={kind}
      data-invalid={invalid}
      ref={(el) => {
        if (!el) return;
        const listener = (e: Event) => {
          if (
            e instanceof CustomEvent &&
            typeof e.detail === "string" &&
            e.detail.startsWith(kind + ":")
          )
            onDrop(e.detail.slice(kind.length + 1));
        };
        el.addEventListener("vkdrop", listener);
        return () => el.removeEventListener("vkdrop", listener);
      }}
      onDragOver={(e) => {
        if (d.active?.id.startsWith(kind + ":")) {
          e.preventDefault();
          e.stopPropagation();
          d.hover(e.currentTarget);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (d.active?.id.startsWith(kind + ":")) {
          d.hover(e.currentTarget);
          d.end(true);
        }
      }}
    >
      {children}
    </div>
  );
}
export function Select({
  value,
  items,
  on,
  label,
}: {
  value: string;
  items: readonly string[];
  on: (s: string) => void;
  label: string;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => on(e.target.value)}
    >
      {items.map((x) => (
        <option key={x}>{x}</option>
      ))}
    </select>
  );
}
export function Heading({
  title,
  sub,
  children,
}: {
  title: string;
  sub?: string;
  children?: ReactNode;
}) {
  return (
    <div className="vhead">
      <div>
        <h2>{title}</h2>
        {sub && <small>{sub}</small>}
      </div>
      {children}
    </div>
  );
}
export function Tabs({
  items,
  value,
  on,
}: {
  items: readonly string[];
  value: number;
  on: (i: number) => void;
}) {
  return (
    <div className="vtabs">
      {items.map((a, i) => (
        <button key={a} aria-pressed={value === i} onClick={() => on(i)}>
          {a}
        </button>
      ))}
    </div>
  );
}
export function download(name: string, text: string, mime = "text/plain") {
  const link = document.createElement("a"),
    url = URL.createObjectURL(new Blob([text], { type: mime }));
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
