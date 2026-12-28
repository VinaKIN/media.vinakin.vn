import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import { Search, ChevronRight, LockKeyhole } from "lucide-react";
import { type Book, fold } from "../logic/model";
import type { View, Nav } from "../Workspace";
import {
  type Action,
  type Lab,
  type Order,
  actors,
  roles,
  stages,
  late,
  pending,
} from "./logic/model";
export type Desk = {
  s: Lab;
  b: Book;
  today: string;
  v: View;
  nav: Nav;
  manager: boolean;
  admin: boolean;
  locked: boolean;
  who: (id: string) => string;
  save: (a: Action, stay?: boolean, actor?: string) => void;
  show: (view: string) => void;
  hit: (q: string) => boolean;
};
export const Context = createContext<Desk | null>(null);
export function useDesk() {
  return useContext(Context)!;
}
export function short(v: number) {
  return Math.abs(v) >= 1e9
    ? (v / 1e9).toLocaleString("vi-VN", { maximumFractionDigits: 2 }) + " tỷ"
    : Math.abs(v) >= 1e6
      ? (v / 1e6).toLocaleString("vi-VN", { maximumFractionDigits: 2 }) + " tr"
      : v.toLocaleString("vi-VN");
}
export function money(v: number) {
  return short(v) + " đ";
}
export const read = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="wf-field">
      {label}
      {children}
    </label>
  );
}
export function Empty({ children }: { children?: ReactNode }) {
  return (
    <p className="wf-empty">
      {children || "Chưa có dữ liệu phù hợp. Thử đổi kỳ hoặc bỏ bộ lọc."}
    </p>
  );
}
export function Pill({
  children,
  tone = "slate",
}: {
  children: ReactNode;
  tone?: string;
}) {
  return <span className={"wf-pill " + tone}>{children}</span>;
}
export function Bar({ p }: { p: number }) {
  return (
    <span className="wf-bar">
      <i style={{ width: Math.min(100, Math.max(0, p)) + "%" }} />
    </span>
  );
}
export function Tabs({ items }: { items: string[] }) {
  const { v, nav } = useDesk();
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = bar.current;
    const item = el?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (item && el)
      el.scrollLeft = Math.max(0, item.offsetLeft - el.offsetLeft - 16);
  }, [v.unit]);
  return (
    <div className="wf-tabs" ref={bar}>
      {items.map((label, i) => (
        <button
          key={label}
          aria-pressed={label === (v.unit || items[0])}
          onClick={() => nav({ unit: i ? label : "", metric: "", q: "" })}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
export function Find({ text }: { text: string }) {
  const { v, nav } = useDesk();
  return (
    <div className="ts-search">
      <Search size={16} />
      <input
        type="search"
        aria-label={text}
        placeholder={text}
        value={v.q}
        onChange={(e) => nav({ q: e.target.value })}
      />
    </div>
  );
}
export function Locked() {
  return (
    <Pill>
      <LockKeyhole size={13} /> Kỳ đã khóa
    </Pill>
  );
}
export function OrderLine({ o }: { o: Order }) {
  const { today, show, hit, v } = useDesk();
  if (
    !v.view &&
    !hit(
      [
        o.id,
        o.doc,
        o.quote,
        o.name,
        roles[actors[o.stage]],
        stages[o.stage],
      ].join(" "),
    )
  )
    return null;
  return (
    <button className="wf-line" onClick={() => show(o.id)}>
      <span className="wf-grow">
        <b>{o.name}</b>
        <small>
          {o.id} · {roles[actors[o.stage]]} · {stages[o.stage]}
        </small>
      </span>
      <strong>{money(o.total)}</strong>
      <Pill
        tone={
          late(o, today)
            ? "red"
            : pending(o)
              ? "blue"
              : o.stage === "done"
                ? "green"
                : "slate"
        }
      >
        {late(o, today)
          ? "Quá hạn"
          : o.stage === "done"
            ? "Đã duyệt"
            : o.delivered + "/" + o.qty + " đã giao"}
      </Pill>
      <ChevronRight size={15} />
    </button>
  );
}
export const matchesText = (x: string, q: string) => fold(x).includes(fold(q));
