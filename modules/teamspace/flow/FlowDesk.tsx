import { useEffect, useState } from "react";
import {
  ChevronRight,
  Plus,
  CalendarDays,
  Boxes,
  Target,
  Zap,
} from "lucide-react";
import { z } from "zod";
import { Drawer } from "../Forms";
import {
  apply,
  sample,
  schema,
  type Lab,
  type Action,
  roles,
} from "./logic/model";
import { Context, type Desk, Empty, Locked, matchesText } from "./shared";
import { Goals, GoalPanel } from "./Goals";
import { Orders, OrderPanel } from "./Orders";
import { Automation, Studio } from "./Automation";
import { ProjectDesk } from "./ProjectDesk";

const key = "vk.workflow.local.1";
function Cycle({
  period,
  onChange,
}: {
  period: string;
  onChange: (period: string) => void;
}) {
  const [year, month] = period.split("-");
  return (
    <div className="wf-month">
      <CalendarDays size={16} />
      <select
        aria-label="Tháng của chu kỳ"
        value={month}
        onChange={(e) => onChange(year + "-" + e.target.value)}
      >
        {Array.from({ length: 12 }, (_, i) =>
          String(i + 1).padStart(2, "0"),
        ).map((m) => (
          <option key={m} value={m}>
            Tháng {m}
          </option>
        ))}
      </select>
      <select
        aria-label="Năm của chu kỳ"
        value={year}
        onChange={(e) => onChange(e.target.value + "-" + month)}
      >
        {Array.from({ length: 100 }, (_, i) => 2000 + i).map((y) => (
          <option key={y}>{y}</option>
        ))}
      </select>
    </div>
  );
}
const section = {
  goals: ["Mục tiêu và KPI", "Tạo mục tiêu", "Chi tiết mục tiêu", Target],
  orders: ["Quy trình đặt hàng", "Tạo phiếu", "Hồ sơ đơn hàng", Boxes],
  automation: ["Tự động hóa", "Thiết kế luồng", "Chi tiết luồng", Zap],
} as const;
export function FlowDesk({
  portable,
  b,
  v,
  today,
  nav,
}: Pick<Desk, "b" | "v" | "today" | "nav"> & {portable: boolean}) {
  const [data, set] = useState<Lab | null>(null),
    [error, warn] = useState(""),
    [dirty, mark] = useState(false),
    [note, say] = useState("");
  const [blocked, block] = useState(false);
  useEffect(() => {
    function load() {
      try {
        const raw = localStorage.getItem(key);
        const next = raw ? schema.parse(JSON.parse(raw)) : sample(b, today);
        set(next);
        block(false);
      } catch {
        block(true);
      }
    }
    function changed(e: StorageEvent) {
      if (e.key === key) {
        if (v.view) warn("Dữ liệu đã đổi ở thẻ khác. Đóng và mở lại hồ sơ.");
        else load();
      }
    }
    load();
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [b, today, v.view]);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => say(""), 3200);
    return () => clearTimeout(t);
  }, [note]);
  if (blocked || !data)
    return (
      <p role="status">
        {blocked
          ? "Không đọc được sổ thử. Dữ liệu cũ được giữ nguyên. Kiểm tra quyền lưu trên máy."
          : "Đang mở sổ…"}
      </p>
    );
  const s = data,
    manager = v.role === "manager",
    admin = manager || v.role === "director",
    locked = s.closed.includes(v.period);
  const show = (view: string) => {
    mark(false);
    warn("");
    nav({ view });
  };
  const save = async (a: Action, stay = false, actor?: string) => {
    const commit = () => {
      const raw = localStorage.getItem(key);
      const current = raw ? schema.parse(JSON.parse(raw)) : s;
      const next = apply(
        current,
        a,
        manager && actor ? actor : v.role,
        today,
        s.rev,
      );
      localStorage.setItem(key, JSON.stringify(next));
      set(next);
      mark(false);
      warn("");
      if (!stay) {
        show("");
        if (a.kind === "order" || a.kind === "goal")
          nav({ q: "", metric: "", unit: "", view: "" });
      }
      say("Đã lưu trên máy · " + next.audit[0].note);
    };
    try {
      if (navigator.locks) await navigator.locks.request(key, commit);
      else commit();
    } catch (e) {
      warn(
        e instanceof z.ZodError
          ? "Kiểm tra lại các trường bắt buộc, số lượng và độ dài."
          : e instanceof Error
            ? e.message
            : "Không lưu được trên máy.",
      );
    }
  };
  const value: Desk = {
    s,
    b,
    v,
    today,
    manager,
    admin,
    nav,
    locked,
    show,
    save,
    hit: (q) => matchesText(q, v.q),
    who: (id) =>
      b.staff.find((x) => x.id === id)?.name ??
      roles[id as keyof typeof roles] ??
      id,
  };
  if (v.tab === "desk" || v.tab === "projects")
    return <Context.Provider value={value}><ProjectDesk key={v.tab} portable={portable} /></Context.Provider>;
  const [name, add, details, Icon] = section[v.tab as keyof typeof section];
  const isOrder = s.orders.some((o) => o.id === v.view);
  const isNew = v.view === "new",
    isLock = v.view === "lock";
  const title = isNew
    ? add
    : isLock
      ? "Khóa chu kỳ"
      : isOrder
        ? "Hồ sơ đơn hàng"
        : details;
  const disabled = !manager || (v.tab === "goals" && locked);
  return (
    <Context.Provider value={value}>
      <div className="wf">
        <div className="ts-between wf-title">
          <div>
            <div className="ts-crumb">
              <Icon size={15} /> Workflow <ChevronRight size={13} />
              {v.tab === "goals"
                ? "Hiệu suất"
                : v.tab === "orders"
                  ? "Vận hành"
                  : "Thiết kế"}
            </div>
            <h1>{name}</h1>
          </div>
          <div className="ts-row">
            {v.tab === "goals" && (
              <>
                {locked && <Locked />}
                <Cycle
                  period={v.period}
                  onChange={(period) => nav({ period, metric: "", q: "" })}
                />
              </>
            )}
            {!disabled && (
              <button className="ts-btn ts-main" onClick={() => show("new")}>
                <Plus size={17} />
                {add}
              </button>
            )}
          </div>
        </div>
        {note && (
          <div role="status" className="wf-toast">
            {note}
          </div>
        )}
        {error && !v.view && (
          <p role="alert" className="ts-error">
            {error}
          </p>
        )}
        {v.tab === "goals" ? (
          <Goals key={v.period} />
        ) : v.tab === "orders" ? (
          <Orders />
        ) : (
          <Automation key={v.unit} />
        )}
        {v.view && (
          <Drawer
            key={v.view}
            title={title}
            dirty={dirty}
            close={() => show("")}
            error={error}
          >
            <div
              className="wf-panel"
              onChange={(e) => {
                if ((e.target as Element).closest("form")) mark(true);
              }}
            >
              {isNew && disabled ? (
                <Empty>Chưa có quyền tạo hoặc kỳ đã khóa.</Empty>
              ) : isLock && manager && v.tab === "goals" ? (
                <>
                  <p>
                    Ngừng cập nhật mục tiêu và ghi nhận doanh số trong kỳ{" "}
                    {v.period}. Bản thử không mở lại được kỳ đã khóa.
                  </p>
                  <button
                    className="ts-btn ts-main"
                    onClick={() => save({ kind: "lock", period: v.period })}
                  >
                    Xác nhận khóa kỳ
                  </button>
                </>
              ) : isOrder || v.tab === "orders" ? (
                <OrderPanel />
              ) : v.tab === "goals" ? (
                <GoalPanel />
              ) : (
                <Studio dirty={() => mark(true)} />
              )}
            </div>
          </Drawer>
        )}
      </div>
    </Context.Provider>
  );
}
