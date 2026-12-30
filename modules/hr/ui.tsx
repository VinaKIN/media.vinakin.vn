import { SharedPortrait } from "../../shared/ui/PersonImage";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type FormEvent,
} from "react";
import { X, Inbox } from "lucide-react";
import { organs, kinds, type Kind, type Command, type Employee, type Org } from "./types";
import { grants, usable } from "./logic/access";
import { roleOf, visible, workday, range, endMonth, period, vietnam } from "./logic/calendar";
import { fold } from "./logic/import";
import { persist, type Snapshot } from "./storage";
export const screens = {
  home: "Tổng quan",
  people: "Nhân sự",
  shifts: "Danh mục ca",
  assign: "Phân ca chi tiết",
  roster: "Bảng phân ca",
  registration: "Đăng ký ca",
  logs: "Dữ liệu chấm công",
  detail: "Bảng công chi tiết",
  summary: "Bảng công tổng hợp",
  requests: "Đơn từ",
  approval: "Phê duyệt",
  leaves: "Tổng hợp ngày nghỉ",
  otYear: "Tổng hợp làm thêm",
  plan: "Kế hoạch nghỉ phép",
  reports: "Tất cả báo cáo",
  schedule: "Lịch gửi báo cáo",
  settings: "Thiết lập nhân sự",
  devices: "Thiết bị",
  audit: "Nhật ký",
  punch: "Chấm công",
  profile: "Cá nhân",
} as const;
export type Page = keyof typeof screens;
export type Overlay = {
  type:
    | "staff"
    | "shift"
    | "assignment"
    | "form"
    | "thread"
    | "map"
    | "groups"
    | "punch"
    | "day"
    | "import"
    | "projects"
    | "journal"
    | "batches"
    | "reconcile"
    | "confirm"
    | "review"
    | "period"
    | "settings"
    | "preferences"
    | "bin"
    | "binDraft"
    | "schedule"
    | "alerts"
    | "search"
    | "roles"
    | "menu"
    | "calendar";
  id?: string;
  tab?: number;
  unit?: string;
  mode?: "office" | "trip";
  half?: "Sáng" | "Chiều";
  day?: string;
  kind?: Kind;
  employee?: string;
};
export type Filter = {
  org: string;
  shift: string;
  status: string;
  from: string;
  to: string;
  kind: string;
};
const empty: Filter = {
  org: "",
  shift: "",
  status: "",
  from: "",
  to: "",
  kind: "",
};
export function locationState(fallback: Page) {
  const [name, search] = location.hash.slice(1).split("?");
  const q = new URLSearchParams(search);
  const page = Object.hasOwn(screens, name) ? (name as Page) : fallback;
  const filter = { ...empty };
  for (const k of Object.keys(filter) as (keyof Filter)[]) filter[k] = q.get(k) ?? "";
  if (page === "settings") filter.status = q.get("section") ?? "";
  if (!Object.hasOwn(kinds, filter.kind)) filter.kind = "";
  if (!Object.hasOwn(organs, filter.org)) filter.org = "";
  if (
    !/^\d{4}-\d\d-\d\d$/.test(filter.from) ||
    !/^\d{4}-\d\d-\d\d$/.test(filter.to) ||
    !range(filter.from, filter.to).length
  )
    filter.from = filter.to = "";
  return { page, filter };
}
export function useModel(
  snapshot: Snapshot,
  set: (value: Snapshot) => void,
  initial: Page,
  portable: boolean,
) {
  const [route, move] = useState(() => locationState(initial)),
    [term, search] = useState("");
  const [actor, switchActor] = useState(() => sessionStorage.getItem("hr.actor") ?? "VNK03");
  const [linked] = useState(() => {
    if (location.hash !== "#people?linked=1") return;
    const code = sessionStorage.getItem("vk.people.open");
    const db = snapshot.db;
    if (!code || !usable(db, actor) || !grants(db, actor, "Hồ sơ", "Xem")) return;
    const links = new Map(db.staffLinks?.map(x => [x.employee, x.code]));
    const match = visible(db, actor).filter(p => links.get(p.id) === code);
    return match.length === 1 ? match[0].id : undefined;
  });
  useEffect(() => {
    if (location.hash === "#people?linked=1") sessionStorage.removeItem("vk.people.open");
  }, []);
  const [overlay, setOverlay] = useState<Overlay | undefined>(() => {
      if (linked) return { type: "staff", id: linked };
      const site = new URLSearchParams(location.hash.split("?")[1] ?? "").get("site");
      if (
        site &&
        route.page === "home" &&
        /^[a-z0-9_-]{1,90}$/i.test(site) &&
        grants(snapshot.db, actor, "Hồ sơ", "Xem")
      )
        return { type: "projects", id: site };
      return undefined;
    }),
    [info, notice] = useState(location.hash === "#people?linked=1" && !linked ? "Chưa có mã đã xác minh trong phạm vi được xem." : ""),
    [busy, saving] = useState(false);
  function show(item?: Overlay) {
    if (item) notice("");
    setOverlay(item);
  }
  const [present, presenting] = useState(false);
  const [time, tick] = useState(() => new Date().toISOString());
  const { page, filter } = route,
    db = snapshot.db;
  const today = vietnam(time).slice(0, 10),
    now = vietnam(time).slice(11);
  const me =
      db.employees.find((p) => p.id === actor && p.active) ?? db.employees.find((p) => p.id === "VNK03")!,
    role = roleOf(me.id);
  const staff = usable(db, me.id, today) ? visible(db, me.id) : [];
  const selected = staff.filter(
    (p) =>
      (!filter.org || p.org === filter.org) &&
      (!term || fold([p.name, p.code, p.id, p.title, organs[p.org], p.shift].join(" ")).includes(fold(term))),
  );
  const month = period(filter.from || today);
  const from = filter.from || today,
    to = filter.to || today;
  const days = range(from, to);
  const rows = selected
    .flatMap((p) => days.filter((d) => p.joined <= d).map((d) => workday(db, p, d, today)))
    .filter((r) => !filter.shift || r.shift.id === filter.shift);
  const forms = db.forms.filter(
    (f) =>
      (f.status !== "Nháp" || f.employee === me.id) &&
      (selected.some((p) => f.employee === p.id) ||
        (!term &&
          !filter.org &&
          (f.flow
            ? f.flow.some((s) => s.person === me.id && !s.blocked)
            : role === "accountant" && f.steps.includes(role)))) &&
      (!filter.kind || filter.kind === f.kind) &&
      (!filter.from || (f.to >= from && f.from <= to)) &&
      (!filter.shift || db.employees.some((e) => e.id === f.employee && e.shift === filter.shift)),
  );
  const pending = snapshot.pending.filter((v) => v.employee === me.id);
  const manager = role === "manager" || role === "director";
  const hr = role === "hr",
    leader = manager || hr;
  function go(next: Page, params: Partial<Filter> = {}, replace = false) {
    const nextFilter = { ...empty, ...params };
    const qs = new URLSearchParams(Object.entries(nextFilter).filter(([, v]) => !!v));
    if (next === "settings" && nextFilter.status) {
      qs.delete("status");
      qs.set("section", nextFilter.status);
    }
    const hash = "#" + next + (qs.size ? "?" + qs : "");
    if (replace) history.replaceState(history.state, "", hash);
    else if (location.hash !== hash) history.pushState(history.state, "", hash);
    move({ page: next, filter: nextFilter });
    if (!replace) {
      search("");
      notice("");
    }
    show(undefined);
    if (!replace) window.scrollTo(0, 0);
  }
  function change(id: string) {
    if (!usable(db, id, today)) return;
    sessionStorage.setItem("hr.actor", id);
    switchActor(id);
    search("");
    show(undefined);
    notice("");
    if (
      page === "home" ||
      page === "punch" ||
      page === "audit" ||
      page === "settings" ||
      page === "devices" ||
      page === "approval"
    ) {
      const mine = roleOf(id) === "employee" || window.matchMedia("(max-width: 767px)").matches;
      go(mine && !db.system?.hidden.includes("punch") ? "punch" : "home");
    } else go(page);
  }
  function fail(error: unknown) {
    notice(
      error instanceof Error && error.name === "Error" && error.message.length < 200
        ? error.message
        : "Không thể lưu dữ liệu. Kiểm tra thời gian, định dạng và dung lượng trình duyệt.",
    );
  }
  async function save(command: Command, message = "Đã lưu thay đổi.", stay = false) {
    if (busy) return;
    saving(true);
    notice("");
    try {
      const op = command.action === "punch" ? command.punch.id : crypto.randomUUID();
      const next = await persist(
        { at: new Date().toISOString(), op, actor: me.id, rev: db.rev },
        command,
        command.action === "punch" && command.punch.offline,
      );
      set(next);
      if (!stay) show(undefined);
      notice(next.conflict ? "Có mốc chờ cần đối chiếu." : message);
      return next.db;
    } catch (err) {
      fail(err);
    } finally {
      saving(false);
    }
  }
  async function refresh() {
    try {
      const next = await persist();
      set(next);
      notice(
        next.conflict
          ? "Có mốc chưa thể đồng bộ. Kiểm tra lịch sử và kỳ công."
          : "Đã làm mới dữ liệu trên thiết bị.",
      );
    } catch (err) {
      fail(err);
    }
  }
  useEffect(() => {
    const run = () => tick(new Date().toISOString()),
      timer = setInterval(run, 30000);
    const back = () => {
      move(locationState(initial));
      search("");
      notice("");
      show(undefined);
    };
    const sync = () => {
      persist().then(set).catch(fail);
    };
    const update = (e: StorageEvent) => {
      if (e.key === "vk.hr.preview.1") sync();
    };
    window.addEventListener("online", sync);
    window.addEventListener("storage", update);
    window.addEventListener("popstate", back);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", sync);
      window.removeEventListener("storage", update);
      window.removeEventListener("popstate", back);
    };
  }, [initial, set]);
  const label = (id: string) => db.employees.find((p) => p.id === id)?.name ?? "Nhân viên";
  function filterBy(next: Partial<Filter>) {
    go(page, { ...filter, ...next }, true);
  }
  function switchMonth(m: string) {
    if (/^\d{4}-(0[1-9]|1[012])$/.test(m)) filterBy({ from: m + "-01", to: endMonth(m) });
  }
  return {
    db,
    now,
    time,
    me,
    role,
    staff,
    hr,
    manager,
    leader,
    selected,
    forms,
    rows,
    term,
    search,
    filterBy,
    filter,
    page,
    month,
    switchMonth,
    go,
    change,
    show,
    overlay,
    info,
    notice,
    save,
    refresh,
    busy,
    from,
    to,
    days,
    today,
    pending,
    portable,
    label,
    present,
    presenting,
  };
}
export type Model = ReturnType<typeof useModel>;
export const Context = createContext<Model | null>(null);
export function useHr() {
  return useContext(Context)!;
}
export const uid = () => crypto.randomUUID();
export const money = (n: number) => n.toLocaleString("vi-VN") + " ₫";
export { sampleNumber as num } from "./system-options";
export function Avatar({ p }: { p: Employee }) {
  return (
    <span className="h-av" data-org={p.org}><SharedPortrait id={p.id}>
      {p.name
        .split(" ")
        .map((s) => s[0])
        .slice(-2)
        .join("")}</SharedPortrait>
      </span>
  );
}
export function Person({ p }: { p: Employee }) {
  const { show } = useHr();
  return (
    <button type="button" className="h-person" onClick={() => show({ type: "staff", id: p.id })}>
      <Avatar p={p} />
      <span>
        <b>{p.name}</b>
        <small>
          {p.id} · {p.title}
        </small>
      </span>
    </button>
  );
}
export function Badge({ text, action }: { text: string; action?: () => void }) {
  const tone = /^Đã khóa/.test(text)
    ? "locked"
    : text === "Đã duyệt"
      ? "approved"
      : text === "Đi công tác"
        ? "travel"
        : text === "Nghỉ phép năm"
          ? "leave"
          : /Từ chối|Ngoài|Thiếu|Quá hạn|Chưa chấm|Đã nghỉ việc|Lệch|Trùng giờ|Vượt giờ/.test(text)
            ? "red"
            : /muộn|sớm|Chờ|Muộn|Chưa|Đã vào/.test(text)
              ? "gold"
              : /duyệt|Đủ|hợp lệ|Hợp lệ|Đang làm|khóa|xác nhận|đăng ký/.test(text)
                ? "green"
                : "blue";
  return action ? (
    <button type="button" className="h-badge" data-tone={tone} onClick={action}>
      {text}
    </button>
  ) : (
    <span className="h-badge" data-tone={tone}>
      {text}
    </span>
  );
}
export function Tags({ p, shift }: { p: Employee; shift?: string }) {
  const { go, from, to } = useHr();
  return (
    <div className="h-wrap">
      <Badge text={organs[p.org]} action={() => go("people", { org: p.org })} />
      <Badge text={shift || p.shift} action={() => go("roster", { shift: shift || p.shift, from, to })} />
    </div>
  );
}
export function Empty({ children }: { children?: ReactNode }) {
  return (
    <div className="h-empty">
      <Inbox size={27} />
      {children ?? "Chưa có dữ liệu phù hợp. Hãy thử đổi bộ lọc."}
    </div>
  );
}
export function Grid({ heads, rows, empty }: { heads: string[]; rows: ReactNode[][]; empty?: string }) {
  const [at, index] = useState(0),
    page = Math.min(at, Math.max(0, Math.ceil(rows.length / 20) - 1));
  if (!rows.length) return <Empty>{empty}</Empty>;
  return (
    <>
      <div className="h-over">
        <table>
          <thead>
            <tr>
              {heads.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(page * 20, page * 20 + 20).map((cells, i) => (
              <tr key={i}>
                {cells.map((c, k) => (
                  <td key={k}>{c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > 20 && (
        <div className="h-row h-pad">
          <button disabled={!page} onClick={() => index(page - 1)}>
            Trước
          </button>
          <small>
            {page * 20 + 1} – {Math.min(rows.length, (page + 1) * 20)} / {rows.length}
          </small>
          <button disabled={(page + 1) * 20 >= rows.length} onClick={() => index(page + 1)}>
            Sau
          </button>
        </div>
      )}
    </>
  );
}
export function Panel({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="h-box">
      <header className="h-row h-pad">
        <h3>{title}</h3>
        {action}
      </header>
      {children}
    </section>
  );
}
export function Drawer({
  title,
  children,
  onSubmit,
  submit,
  wide,
  changed = false,
}: {
  title: string;
  children: ReactNode;
  onSubmit?: (d: FormData) => void;
  submit?: string;
  wide?: boolean;
  changed?: boolean;
}) {
  const { busy, show, info } = useHr();
  const ref = useRef<HTMLDialogElement>(null);
  const [dirty, setDirty] = useState(false),
    [ask, asking] = useState(false);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    el.querySelector<HTMLInputElement>("input[data-search-focus]")?.focus();
    return () => el.close();
  }, []);
  function close() {
    if ((dirty || changed) && onSubmit) asking(true);
    else show(undefined);
  }
  function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!busy) onSubmit?.(new FormData(e.currentTarget));
  }
  return (
    <dialog
      ref={ref}
      className={"h-drawer" + (wide ? " h-wide" : "")}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <form onSubmit={send} onChange={() => setDirty(true)}>
        <header className="h-row h-pad">
          <h2>{title}</h2>
          <button type="button" onClick={close} aria-label="Đóng">
            <X size={19} />
          </button>
        </header>
        <div className="h-content">{children}</div>
        {info && (
          <div role="status" className="h-note">
            {info}
          </div>
        )}
        {ask ? (
          <footer>
            <b>Bỏ thay đổi?</b>
            <button type="button" onClick={() => asking(false)}>
              Sửa tiếp
            </button>
            <button type="button" onClick={() => show(undefined)}>
              Bỏ thay đổi
            </button>
          </footer>
        ) : (
          onSubmit && (
            <footer>
              <button type="button" onClick={close}>
                Hủy
              </button>
              <button disabled={busy} type="submit" className="h-main">
                {busy ? "Đang lưu…" : (submit ?? "Lưu")}
              </button>
            </footer>
          )
        )}
      </form>
    </dialog>
  );
}
export const field = (d: FormData, k: string) => String(d.get(k) ?? "").trim();
export const bounds = (month: string) => ({
  from: month + "-01",
  to: endMonth(month),
});
export function OrgSelect({ value, onChange }: { value?: Org; onChange?: (v: string) => void }) {
  return (
    <select name="org" defaultValue={value} onChange={(e) => onChange?.(e.target.value)}>
      {Object.entries(organs).map(([id, t]) => (
        <option value={id} key={id}>
          {t}
        </option>
      ))}
    </select>
  );
}
export function ShiftSelect({ value }: { value?: string }) {
  const { db } = useHr();
  return (
    <select name="shift" defaultValue={value}>
      {db.shifts.map((s) => (
        <option value={s.id} key={s.id}>
          {s.id} · {s.name}
        </option>
      ))}
    </select>
  );
}
