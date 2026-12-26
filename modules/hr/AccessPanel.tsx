import { useState } from "react";
import { ShieldCheck, UserCog } from "lucide-react";
import { roleOf } from "./logic/calendar";
import { matrix } from "./logic/role-matrix";
import { accessFor, scopeText, scopeOptions } from "./logic/access";
import { roles, type Role, type UserAccess } from "./types";
import { uid, useHr } from "./ui";
export function AccountEditor() {
  const { db, busy, save, me, today } = useHr();
  const [current, edit] = useState<UserAccess>(() => accessFor(db, me.id));
  const base = roleOf(current.employee);
  const person = db.employees.find((p) => p.id === current.employee);
  const choices = [
    { id: base, name: roles[base] },
    ...(db.access?.profiles.filter((p) => p.base === base) ?? []),
  ];
  const expired = !person?.active || !!(person.left && person.left <= today);
  const [confirm, ask] = useState(false);
  const change = (next: UserAccess) => {
    edit(next);
    ask(false);
  };
  return (
    <details className="hr-part">
      <summary>
        <UserCog size={16} /> Quản lý truy cập
      </summary>
      <div className="h-stack">
        <label>
          Người dùng
          <select value={current.employee} onChange={(e) => change(accessFor(db, e.target.value))}>
            {db.employees.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.code}
              </option>
            ))}
          </select>
        </label>
        <label>
          Phạm vi dữ liệu
          <select
            value={current.scope}
            onChange={(e) => change({ ...current, scope: e.target.value as UserAccess["scope"] })}
          >
            {scopeOptions(base).map((k) => (
              <option key={k} value={k}>
                {scopeText[k]}
              </option>
            ))}
          </select>
        </label>
        <b>Vai trò được áp dụng</b>
        <small>
          Chọn nhiều vai trò để cộng các quyền trong cùng nhóm. Bỏ chọn vai trò gốc khi cần thu hẹp quyền.
        </small>
        {choices.map((p) => (
          <label className="h-check" key={p.id}>
            <input
              type="checkbox"
              checked={current.profiles.includes(p.id)}
              onChange={(e) =>
                change({
                  ...current,
                  profiles: e.target.checked
                    ? [...current.profiles, p.id]
                    : current.profiles.filter((id) => id !== p.id),
                })
              }
            />
            {p.name}
          </label>
        ))}
        {expired ? (
          <p>Đã ngừng làm việc. Tài khoản không còn quyền truy cập.</p>
        ) : (
          <label className="h-check">
            <input
              type="checkbox"
              checked={current.locked}
              onChange={(e) => change({ ...current, locked: e.target.checked })}
            />
            Tạm khóa tài khoản
          </label>
        )}
        {confirm && (
          <div className="h-warn">
            Xác nhận thay đổi quyền của 1 người dùng · {person?.name} ·{" "}
            {current.locked ? "Tạm khóa" : scopeText[current.scope]}
          </div>
        )}
        <div className="h-wrap">
          <button
            type="button"
            disabled={expired || busy || !current.profiles.length}
            className="h-main"
            onClick={async () => {
              if (!confirm) return ask(true);
              if (await save({ action: "userAccess", account: current }, "Đã cập nhật truy cập.")) ask(false);
            }}
          >
            {confirm ? "Xác nhận thay đổi" : "Lưu quyền truy cập"}
          </button>
          <button type="button" onClick={() => change(accessFor(db, current.employee))}>
            Hủy thay đổi
          </button>
        </div>
      </div>
    </details>
  );
}
export function ProfileEditor({ base }: { base: Role }) {
  const { db, busy, save } = useHr();
  const [name, set] = useState(""),
    [denied, deny] = useState<string[]>([]);
  return (
    <details className="hr-part">
      <summary>
        <ShieldCheck size={16} /> Nhân bản vai trò {roles[base]}
      </summary>
      <p>Chọn các quyền cần giữ. Bản sao chỉ được giảm quyền. Gán tại Người dùng → Quản lý truy cập.</p>
      <label>
        Tên vai trò mới *<input value={name} maxLength={70} onChange={(e) => set(e.target.value)} />
      </label>
      {Object.entries(matrix(base))
        .filter(([, rights]) => rights.length)
        .map(([area, rights]) => (
          <div className="h-wrap" key={area}>
            <b>{area}</b>
            {rights.map((r) => {
              const key = area + "/" + r;
              return (
                <label key={key} className="h-check">
                  <input
                    type="checkbox"
                    disabled={r !== "Xem" && denied.includes(area + "/Xem")}
                    checked={!denied.includes(key) && !denied.includes(area + "/Xem")}
                    onChange={(e) =>
                      deny(e.target.checked ? denied.filter((x) => x !== key) : [...denied, key])
                    }
                  />
                  {r}
                </label>
              );
            })}
          </div>
        ))}
      <button
        className="h-main"
        disabled={busy || !name.trim()}
        onClick={async () => {
          if (
            await save(
              { action: "accessProfile", profile: { id: uid(), name: name.trim(), base, denied } },
              "Đã tạo bản sao vai trò.",
            )
          ) {
            set("");
            deny([]);
          }
        }}
      >
        Tạo bản sao
      </button>
      {db.access?.profiles
        .filter((p) => p.base === base)
        .map((p) => (
          <p key={p.id}>
            {p.name} · {p.denied.length ? "Đã bỏ " + p.denied.join(", ") : "Giữ quyền gốc"}
          </p>
        ))}
    </details>
  );
}
