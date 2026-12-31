import { useEffect, useState, useRef } from "react";
import {
  can,
  initial,
  studioSchema,
  rights,
  type StudioData,
  type Right,
} from "./domain";
import {
  StudioContext,
  DragSurface,
  useStudio,
  Heading,
  type Context,
} from "./kit";
import { Production, Planner } from "./production";
import { Desk } from "./desk";
import { Schedule } from "./schedule";
import { Gallery } from "./builder";
import { Designer } from "./workflow";
import { Pipeline, Conversations, Segments } from "./people";
import "./studio.css";
const pages: Record<string, [Right | "ops", () => React.ReactNode]> = {
  desk: ["desk", Desk],
  board: ["write", Production],
  planner: ["plan", Planner],
  schedule: ["email", Schedule],
  "email-library": ["design", () => <Gallery type="email" />],
  "landing-library": ["design", () => <Gallery type="landing" />],
  designer: ["flow", Designer],
  pipeline: ["lead", Pipeline],
  conversations: ["inbox", Conversations],
  segments: ["segments", Segments],
  permissions: ["ops", Permissions],
};
export const studioRoute = (route: string) => Object.hasOwn(pages, route);
const storageKey = "vk.b.studio.3012.v1";
function read() {
  const raw = localStorage.getItem(storageKey);
  return raw === null ? initial() : studioSchema.parse(JSON.parse(raw));
}
function Permissions() {
  const { s, save } = useStudio(),
    [index, choose] = useState(0),
    [draft, edit] = useState(s.profiles[0]),
    [limit, set] = useState(s.limit);
  const dirty =
    JSON.stringify(s.profiles[index]) !== JSON.stringify(draft) ||
    s.limit !== limit;
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    const leave = (e: MouseEvent) => {
      if (
        e.target instanceof Element &&
        e.target.closest("button,a") &&
        !e.target.closest(".vstudio") &&
        !confirm("Bỏ thay đổi quyền chưa lưu?")
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", warn);
    window.addEventListener("click", leave, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("click", leave, true);
    };
  }, [dirty]);
  function open(i: number) {
    if (dirty && !confirm("Bỏ thay đổi chưa lưu?")) return;
    choose(i);
    edit(s.profiles[i] ?? { name: "", rights: [], members: [] });
  }
  return (
    <>
      <Heading
        title="Quyền Marketing"
        sub="Quản trị vận hành · Quyền các nhóm cộng dồn trong bản thử. Không thay đổi quyền CRM Kinh doanh."
      >
        <button onClick={() => open(s.profiles.length)}>
          + Tạo nhóm quyền
        </button>
      </Heading>
      <div className="vthree">
        <div className="vpanel vstack">
          {s.profiles.map((p, i) => (
            <button key={i} aria-pressed={i === index} onClick={() => open(i)}>
              {p.name}
            </button>
          ))}
        </div>
        <div className="vpanel vstack">
          <label>
            Tên nhóm quyền
            <input
              value={draft.name}
              onChange={(e) => edit({ ...draft, name: e.target.value })}
            />
          </label>
          {Object.entries(rights).map(([key, value]) => (
            <label key={key}>
              <input
                type="checkbox"
                checked={draft.rights.some((x) => x === key)}
                onChange={(e) =>
                  edit({
                    ...draft,
                    rights: e.target.checked
                      ? [
                          ...draft.rights,
                          ...studioSchema.shape.profiles.element.shape.rights.element.options.filter(
                            (x) => x === key,
                          ),
                        ]
                      : draft.rights.filter((x) => x !== key),
                  })
                }
              />{" "}
              {value}
            </label>
          ))}
        </div>
        <div className="vpanel vstack">
          <h3>Thành viên thử</h3>
          {["Giám đốc", "Marketing", "Huy"].map((u) => (
            <label key={u}>
              <input
                type="checkbox"
                checked={draft.members.includes(u)}
                onChange={(e) =>
                  edit({
                    ...draft,
                    members: e.target.checked
                      ? [...draft.members, u]
                      : draft.members.filter((m) => m !== u),
                  })
                }
              />{" "}
              {u}
            </label>
          ))}
          <label>
            Giới hạn bài mỗi bước
            <input
              type="number"
              min="1"
              max="15"
              value={limit}
              onChange={(e) => set(+e.target.value)}
            />
          </label>
          <button
            className="vprimary"
            disabled={!dirty || !draft.name.trim()}
            onClick={() =>
              save(
                "ops",
                "Cấu hình quyền Marketing",
                (next) => {
                  if (
                    next.profiles.some(
                      (p, i) => p.name === draft.name.trim() && i !== index,
                    )
                  )
                    throw Error("Tên nhóm đã tồn tại.");
                  next.profiles[index] = draft;
                  next.limit = limit;
                },
                false,
              )
            }
          >
            Lưu thay đổi
          </button>
          <small>
            Huy chỉ dùng các trang Email và Workflow theo phạm vi tài khoản gốc.
          </small>
        </div>
      </div>
      <div className="vpanel vstack">
        <h3>Nhật ký trên máy</h3>
        {s.audit.slice(0, 20).map((entry, i) => (
          <small key={i}>
            {new Date(entry.at).toLocaleString("vi")} · {entry.who} ·{" "}
            {entry.what}
          </small>
        ))}
      </div>
    </>
  );
}
export function Studio({
  route,
  unsubscribe,
  user,
  marketing,
  focus,
  rows,
  go,
  pick,
}: Pick<Context, "unsubscribe" | "user" | "rows" | "go" | "pick" | "marketing" | "focus"> & {
  route: string;
}) {
  const [s, set] = useState<StudioData | undefined>(() => {
      try {
        return read();
      } catch {
        return undefined;
      }
    }),
    [status, notify] = useState(""),
    [undo, remember] = useState<StudioData>(),
    [online, net] = useState(navigator.onLine),
    pending = useRef(false);
  useEffect(() => {
    const reset = () => net(navigator.onLine);
    const refreshRights = (e: StorageEvent) => {
      if (e.key !== storageKey) return;
      try {
        const data = read();
        remember(undefined);
        set((old) =>
          !old || JSON.stringify(old.profiles) !== JSON.stringify(data.profiles)
            ? data
            : old,
        );
      } catch {
        set(undefined);
      }
    };
    window.addEventListener("storage", refreshRights);
    window.addEventListener("online", reset);
    window.addEventListener("offline", reset);
    return () => {
      window.removeEventListener("storage", refreshRights);
      window.removeEventListener("online", reset);
      window.removeEventListener("offline", reset);
    };
  }, []);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => remember(undefined), 8000);
    return () => clearTimeout(timer);
  }, [undo]);
  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => notify(""), 6500);
    return () => clearTimeout(timer);
  }, [status]);
  const [needed, View] = pages[route];
  if (!s)
    return (
      <p role="alert">
        Không đọc được bản lưu. Giữ nguyên dữ liệu, kiểm tra quyền lưu trữ rồi
        tải lại.
      </p>
    );

  const access = (r: Right) => can(s, user, r);
  const allowed = (r: Right | "ops") =>
    r === "ops" ? user === "Quản trị" : access(r);
  if (
    !allowed(needed) &&
    !(route === "board" && (access("content.review") || access("approve")))
  )
    return (
      <p className="notice">
        Chưa có quyền sử dụng. Liên hệ Quản trị vận hành.
      </p>
    );
  const save: Context["save"] = async (cap, what, fn, undoable = true) => {
    if (pending.current) return false;
    if (!allowed(cap) || !navigator.onLine || !navigator.locks) {
      notify(
        !allowed(cap)
          ? "Thiếu quyền thao tác."
          : "Cần trình duyệt trực tuyến có khóa lưu trữ.",
      );
      return false;
    }
    pending.current = true;
    try {
      return await navigator.locks.request(storageKey, () => {
        const current = read();
        if (current.rev !== s.rev) {
          notify("Dữ liệu đã thay đổi ở thẻ khác. Tải lại trước khi lưu.");
          return false;
        }
        const next = structuredClone(s);
        try {
          fn(next);
        } catch (e) {
          notify(e instanceof Error ? e.message : "Kiểm tra dữ liệu.");
          return false;
        }
        next.rev++;
        next.audit = [{ at: Date.now(), who: user, what }, ...s.audit].slice(
          0,
          500,
        );
        const result = studioSchema.safeParse(next);
        if (!result.success) {
          notify("Dữ liệu sai tại " + result.error.issues[0].path.join("."));
          return false;
        }
        localStorage.setItem(storageKey, JSON.stringify(result.data));
        set(result.data);
        remember(undoable ? s : undefined);
        notify("Đã lưu trên máy · " + what);
        return true;
      });
    } catch {
      notify("Không ghi được. Kiểm tra dung lượng trình duyệt.");
      return false;
    } finally {
      pending.current = false;
    }
  };
  return (
    <StudioContext.Provider
      value={{
        s,
        user,
        marketing,
        focus,
        rows,
        go,
        pick,
        unsubscribe,
        save,
        notify,
        access,
      }}
    >
      <div className="vstudio">
        {!online && <mark>Ngoại tuyến · Tạm khóa lưu</mark>}
        <DragSurface>
          <View />
        </DragSurface>
        {(status || undo) && (
          <div className="vtoast" role="status">
            {status || "Thao tác gần nhất"}
            {status.includes("thẻ khác") && (
              <button onClick={() => location.reload()}>Tải lại</button>
            )}
            {undo && (
              <button
                onClick={() =>
                  save(
                    needed,
                    "Hoàn tác",
                    (x) => {
                      Object.assign(x, undo, { rev: s.rev });
                    },
                    false,
                  )
                }
              >
                Hoàn tác
              </button>
            )}
          </div>
        )}
      </div>
    </StudioContext.Provider>
  );
}
