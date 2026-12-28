import { useEffect, useState, type ReactNode } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  LockKeyhole,
  LockKeyholeOpen,
  Pencil,
  Plus,
  Search,
  X,
  UserRoundSearch,
} from "lucide-react";
import { canLock, directoryRows, filterDirectory, type SystemState } from "../logic/system-preview";

export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .filter((_, i, a) => !i || i === a.length - 1)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}
function FilterSelect({
  label,
  value,
  change,
  children,
}: {
  label: string;
  value: string;
  change: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <select aria-label={label} value={value} onChange={(e) => change(e.target.value)}>
      {children}
    </select>
  );
}
function Pagination({
  data,
  move,
  resize,
}: {
  data: ReturnType<typeof filterDirectory>;
  move: (page: number) => void;
  resize: (limit: number) => void;
}) {
  const { page, pages, total, offset, items, limit } = data;
  return (
    <div className="su-foot">
      <span role="status">
        Tổng số bản ghi <b>{total}</b>
      </span>
      <label>
        Số dòng/trang{" "}
        <FilterSelect label="Số dòng/trang" value={String(limit)} change={(v) => resize(+v)}>
          {[10, 20, 50].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </FilterSelect>
      </label>
      <span>
        {total ? offset + 1 : 0} – {offset + items.length}
      </span>
      <div>
        {[ChevronsLeft, ChevronLeft, ChevronRight, ChevronsRight].map((Icon, i) => (
          <button
            key={i}
            aria-label={["Trang đầu", "Trang trước", "Trang sau", "Trang cuối"][i]}
            disabled={i < 2 ? page === 1 : page === pages}
            onClick={() => move([1, page - 1, page + 1, pages][i])}
          >
            <Icon size={17} />
          </button>
        ))}
      </div>
    </div>
  );
}
const columns = [
  "Mã nhân viên",
  "Họ và tên",
  "SĐT tài khoản",
  "Email tài khoản",
  "Đơn vị công tác",
  "Vị trí công việc",
  "Vai trò",
  "Trạng thái tài khoản",
  "Thao tác",
];
function DataTable({ state, items }: { state: SystemState; items: ReturnType<typeof directoryRows> }) {
  return (
    <div className="su-scroll" tabIndex={0} role="region" aria-label="Danh sách người dùng">
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((p) => (
            <tr key={p.id}>
              <td>{p.id}</td>
              <td>
                <button className="su-person" data-act={"acInspect:" + p.id}>
                  <span>{initials(p.name)}</span>
                  {p.name}
                </button>
              </td>
              <td>{p.phone || "—"}</td>
              <td>{p.email || "—"}</td>
              <td>{p.team}</td>
              <td>{p.job}</td>
              <td>{p.roleName}</td>
              <td>
                <span className={p.locked ? "su-locked" : "su-active"}>
                  {p.locked ? "Đã khóa" : "Đang hoạt động"}
                </span>
              </td>
              <td>
                {p.edit && (
                  <button
                    title="Sửa quyền"
                    aria-label={"Sửa quyền " + p.name}
                    data-act={"acPerson:" + p.id}
                  >
                    <Pencil size={15} /> Sửa
                  </button>
                )}
                {canLock(state.who, state.admin, p) ? (
                  <button
                    aria-label={(p.locked ? "Mở khóa " : "Khóa ") + p.name}
                    data-act={"acLock:" + p.id}
                    className={p.locked ? "" : "su-danger"}
                  >
                    {p.locked ? <LockKeyholeOpen size={15} /> : <LockKeyhole size={15} />}
                    {p.locked ? "Mở khóa" : "Khóa"}
                  </button>
                ) : (
                  !p.edit && <button data-act={"acInspect:" + p.id}>Xem quyền</button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function EmptyState({ reset }: { reset: () => void }) {
  return (
    <div className="su-blank">
      <UserRoundSearch size={34} />
      <strong>Dữ liệu trống</strong>
      <button onClick={reset}>Xóa bộ lọc</button>
    </div>
  );
}
// The URL carries an opaque session reference. Phone numbers and names stay out of browser history.
function searchKey(who: string) {
  return "vk.directory." + who + ".";
}
function initial(who: string) {
  const url = new URLSearchParams(location.hash.split("?")[1]);
  const token = url.get("q") || "";
  let value = "";
  try {
    if (/^[a-f0-9-]{36}$/.test(token)) value = sessionStorage.getItem(searchKey(who) + token) || "";
  } catch {}
  return {
    text: value,
    token: value ? token : "",
    role: url.get("role") || "",
    page: Number(url.get("page")) || 1,
    size: Number(url.get("size")) || 20,
  };
}
export function UserDirectory({ state }: { state: SystemState }) {
  const [filters, set] = useState(() => initial(state.who));
  const [input, type] = useState(filters.text);
  const rows = directoryRows(state.users, state.who, state.admin);
  const roles = new Map(rows.map((p) => [p.role, p.roleName]));
  const role = roles.has(filters.role) ? filters.role : "";
  const result = filterDirectory(rows, filters.text, role, filters.page, filters.size);
  useEffect(() => {
    if (input === filters.text) return;
    const t = setTimeout(() => {
      let token = "";
      try {
        if (input.trim()) {
          token = crypto.randomUUID();
          sessionStorage.setItem(searchKey(state.who) + token, input);
        }
        if (filters.token) sessionStorage.removeItem(searchKey(state.who) + filters.token);
      } catch {
        token = "";
      }
      set((old) => ({ ...old, text: input, token, page: 1 }));
    }, 300);
    return () => clearTimeout(t);
  }, [input, filters.text, filters.token, state.who]);
  useEffect(() => {
    const u = new URLSearchParams();
    if (role) u.set("role", role);
    if (filters.token) u.set("q", filters.token);
    if (result.page !== 1) u.set("page", String(result.page));
    if (result.limit !== 20) u.set("size", String(result.limit));
    if (document.getElementById("system-users"))
      history.replaceState(null, "", "#3.10" + (u.size ? "?" + u : ""));
  }, [role, filters.token, result.page, result.limit]);
  function reset() {
    type("");
    set({ ...filters, text: "", token: "", page: 1, role: "" });
  }
  if (!state.ready)
    return (
      <p role="alert">
        Chưa đọc được dữ liệu mẫu. Cho phép lưu dữ liệu trong trình duyệt rồi tải lại trang.
      </p>
    );
  if (!rows.length) return <p role="status">Tài khoản này chưa có quyền xem danh sách.</p>;
  return (
    <div className="su-box">
      <div className="su-controls">
        <div className="su-search">
          <Search size={17} />
          <input
            type="search"
            maxLength={100}
            placeholder="Tìm mã, họ tên, email, số điện thoại…"
            aria-label="Tìm kiếm người dùng"
            value={input}
            onChange={(e) => type(e.target.value)}
          />
        </div>
        <FilterSelect label="Vai trò" value={role} change={(v) => set({ ...filters, role: v, page: 1 })}>
          <option value="">Tất cả vai trò</option>
          {Array.from(roles, ([id, name]) => (
            <option value={id} key={id}>
              {name}
            </option>
          ))}
        </FilterSelect>
        {(role || input) && (
          <button onClick={reset}>
            <X size={15} /> Xóa lọc
          </button>
        )}
        {state.create && (
          <button className="su-add" data-act="acCreate">
            <Plus size={17} />
            Thêm mới
          </button>
        )}
      </div>
      {result.total ? <DataTable state={state} items={result.items} /> : <EmptyState reset={reset} />}
      <Pagination
        data={result}
        move={(page) => set({ ...filters, page })}
        resize={(size) => set({ ...filters, size, page: 1 })}
      />
    </div>
  );
}
