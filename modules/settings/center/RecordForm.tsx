import { catalogFields, levels, managed } from "../logic/directory";
import { actors } from "../logic/control";
import { searchApp } from "../../../components/crm/launcher-behavior";
import { useState } from "react";
import type { Context } from "../Center";
import { Editor, Changes } from "./Editor";
import {
  type Item,
  type Family,
  type Registry,
  type Base,
  active,
  actions,
  functions,
  bases,
  scope,
  actionCodes,
  ceiling,
  labels,
  targetOf,
  plan,
  submit,
  rolesOf,
  builtIn,
  allowed,
} from "../logic/registry";

const fields: Record<Family, string> = {
  ...(Object.fromEntries(
    Object.entries(catalogFields).map(([key, list]) => [key, list.join(" ")]),
  ) as Record<keyof typeof catalogFields, string>),
  user: "email state person unit position head phone",
  role: "base note",
  group: "note",
  mail: "app host port tls email",
  security: "minutes ip from to domain note",
  general: "source note",
};
const names: Record<string, string> = {
  usage: "Trạng thái sử dụng",
  parent: "Cấp trên",
  level: "Cấp tổ chức",
  site: "Khu vực",
  short: "Tên viết tắt",
  sort: "Thứ tự",
  area: "Lĩnh vực",
  head: "Người phụ trách",
  responsibility: "Chức năng, nhiệm vụ",
  registration: "Số đăng ký",
  issued: "Ngày cấp",
  place: "Nơi cấp",
  address: "Địa chỉ",
  unit: "Đơn vị công tác",
  title: "Chức danh",
  cluster: "Nhóm vị trí",
  email: "Email mẫu",
  state: "Trạng thái",
  person: "Mã nhân viên",
  position: "Vị trí công việc",
  phone: "Điện thoại",
  base: "Vai trò cơ sở",
  note: "Mô tả",
  type: "Loại hình",
  tax: "Mã số thuế",
  app: "Ứng dụng",
  host: "Máy chủ gửi thư",
  port: "Cổng",
  tls: "Bảo mật đường truyền",
  minutes: "Đăng xuất sau (phút)",
  ip: "Phạm vi IP (CIDR)",
  from: "Từ giờ",
  to: "Đến giờ",
  domain: "Tên miền email",
  source: "Nguồn lấy tồn kho",
};
const options: Record<string, string[]> = {
  usage: levels,
  site: ["Hà Nội", "Đà Nẵng", "TP.HCM"],
  level: ["Phòng ban", "Đội", "Bộ phận"],
  area: ["Sản xuất", "Kinh doanh", "Hỗ trợ", "Văn phòng"],
  state: ["Chờ kích hoạt", "Hoạt động", "Tạm ngưng"],
  type: ["Doanh nghiệp", "Cá nhân"],
  app: ["Mặc định", "Kinh doanh", "Nhân sự", "Workflow", "Marketing"],
  tls: ["TLS", "STARTTLS"],
  source: ["Tồn khả dụng theo kho", "Tồn thực tế theo kho"],
};
const lookup: Record<string, Family> = {
  unit: "unit",
  position: "position",
  head: "user",
};
const inputs: Record<string, string> = {
  issued: "date",
  from: "time",
  to: "time",
  minutes: "number",
  sort: "number",
  port: "number",
  email: "email",
};
const examples: Record<string, string> = {
  ip: "192.0.2.0/24",
  email: "ten@example.test",
  host: "smtp.example.test",
  domain: "example.test",
};
const describe = (list: string[], rows: Item[]) =>
  list.map((id) => rows.find((r) => r.id === id)?.name || id).join(", ");
const readable = (key: string, value: string, rows: Item[]) =>
  key === "base"
    ? bases[value as Base]
    : lookup[key] || key === "parent"
      ? describe([value], rows)
      : value;
export function differences(before: Item | undefined, r: Item, rows: Item[]) {
  const pairs: [string, string, string][] = [
    ["Mã", before?.id || "", r.id],
    ["Tên", before?.name || "", r.name],
  ];
  for (const k of fields[r.kind].split(" "))
    pairs.push([
      names[k],
      readable(k, before?.data[k] || "", rows) || "",
      readable(k, r.data[k] || "", rows) || "",
    ]);
  for (const key of ["roles", "members"] as const)
    pairs.push([
      key === "roles" ? "Vai trò" : "Thành viên",
      describe(before?.[key] || [], rows),
      describe(r[key], rows),
    ]);
  if (r.links || before?.links)
    pairs.push([
      "Mã hồ sơ gốc",
      before?.links?.join(", ") ?? "",
      r.links?.join(", ") ?? "",
    ]);
  for (const f of functions) {
    const rights = (item?: Item) =>
      actions
        .filter((a, i) => item?.grants.includes(f.id + "." + actionCodes[i]))
        .join(", ");
    if (rights(before) !== rights(r))
      pairs.push([f.label, rights(before), rights(r)]);
  }
  if (!!before?.removed !== r.removed)
    pairs.push([
      "Trạng thái lưu trữ",
      before?.removed ? "Thùng rác" : "Đang dùng",
      r.removed ? "Thùng rác" : "Đang dùng",
    ]);
  return pairs;
}
export function Matrix({
  item,
  update,
}: {
  item: Item;
  update?: (i: Item) => void;
}) {
  const b = item.data.base as Base;
  if (!Object.hasOwn(bases, b))
    return <p>Chọn vai trò cơ sở để giới hạn các quyền có thể chọn.</p>;
  const max = ceiling(b);
  return (
    <>
      <div className="vk-bar">
        <h3>
          {bases[b]} · {scope[b]}
        </h3>
        <small>
          {item.grants.length} / {max.length} quyền
        </small>
      </div>
      <p>
        Ô có dấu gạch nằm ngoài phạm vi. Mỗi lần chỉ dùng một vai trò và không
        được tự duyệt.
      </p>
      <div className="vk-scroll" tabIndex={0}>
        <table className="vk-table vk-matrix">
          <thead>
            <tr>
              <th>Chức năng</th>
              {actions.map((a) => (
                <th key={a}>{a}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {functions.map((f) => (
              <tr key={f.id}>
                <th scope="row">
                  <small>{f.app}</small>
                  {f.label}
                </th>
                {actions.map((a, i) => {
                  const key = f.id + "." + actionCodes[i],
                    checked = item.grants.includes(key);
                  return (
                    <td key={a}>
                      {!max.includes(key) ? (
                        <span aria-label="Ngoài phạm vi">—</span>
                      ) : (
                        <label>
                          <input
                            type="checkbox"
                            aria-label={a + " · " + f.label}
                            disabled={!update}
                            checked={checked}
                            onChange={() => {
                              const next = new Set(item.grants);
                              if (checked) {
                                next.delete(key);
                                if (!i)
                                  for (const value of next)
                                    if (value.startsWith(f.id + "."))
                                      next.delete(value);
                              } else {
                                next.add(f.id + ".v");
                                next.add(key);
                              }
                              update?.({ ...item, grants: [...next] });
                            }}
                          />
                        </label>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function RecordForm({
  ctx,
  reg,
  source,
  fresh,
  close,
  staff,
  records,
}: {
  ctx: Context;
  reg: Registry;
  source: Item;
  fresh: boolean;
  close: () => void;
  staff: string[];
  records: { id: string; name: string; href: string }[];
}) {
  const [find, search] = useState("");
  const [r, set] = useState(source),
    [initial] = useState(reg),
    [review, preview] = useState(false),
    [problem, warn] = useState(""),
    [archive, move] = useState(false);
  const locked = !allowed(ctx.actor, r.kind) || builtIn(r),
    restore = source.removed;
  const candidate = archive
    ? { ...source, removed: true }
    : { ...r, removed: false };
  const showLinks =
    ctx.actor === "director" &&
    ["customerGroup", "materialGroup", "supplier"].includes(r.kind);
  const refs = r.links ?? [];
  const missing = refs.filter((id) => !records.some((v) => v.id === id));
  const before = fresh ? undefined : source,
    rows = initial.rows,
    pairs = differences(before, candidate, rows);
  const dirty = fresh
    ? JSON.stringify(source) !== JSON.stringify(r)
    : pairs.some(([, a, b]) => a !== b);
  const stale = JSON.stringify(initial) !== JSON.stringify(reg);
  const apply = (next: Item) => {
    warn("");
    set(next);
  };
  const write = (key: string, value: string) => {
    const data = { ...r.data, [key]: value };
    if (key === "unit") data.position = "";
    apply({ ...r, data, grants: key === "base" ? [] : r.grants });
  };
  const pick = (key: "members" | "roles", kind: Family) => (
    <fieldset>
      <legend>
        {key === "roles" ? "Phân vai trò" : "Chọn người dùng"} · {r[key].length}
      </legend>
      <div className="vk-checks">
        {active(rows, kind).map((v) => (
          <label key={v.id}>
            <input
              type="checkbox"
              checked={r[key].includes(v.id)}
              onChange={(e) =>
                apply({
                  ...r,
                  [key]: e.target.checked
                    ? [...r[key], v.id]
                    : r[key].filter((id) => id !== v.id),
                })
              }
            />
            {v.name}
            <small>{v.id}</small>
          </label>
        ))}
      </div>
    </fieldset>
  );
  const trial = () => {
    if (!locked && (review || restore))
      try {
        return plan(reg, ctx.actor, candidate, !fresh);
      } catch {
        return null;
      }
  };
  const impact = trial();
  const persist = (remove = false) => {
    try {
      if (locked || stale) throw Error("Danh mục đã đổi. Hãy đóng và mở lại.");
      const x = remove ? { ...source, removed: true } : candidate;
      if (
        x.kind === "user" &&
        x.data.person &&
        !staff.includes(x.data.person) &&
        !x.removed
      )
        throw Error("Mã không khớp hồ sơ nhân sự. Kiểm tra lại mã.");
      if (showLinks && missing.length && !x.removed)
        throw Error("Có mã không còn ở nguồn. Gỡ mã trước khi lưu.");
      const check = plan(initial, ctx.actor, x, !fresh);
      if (!review) {
        move(remove);
        preview(true);
        warn("");
        return;
      }
      const result = submit(
        initial,
        ctx.actor,
        x,
        !fresh,
        new Date().toISOString(),
      );
      ctx.change(
        { ...ctx.book, registry: result },
        (check.approval
          ? "Chờ Giám đốc duyệt"
          : restore
            ? "Đã khôi phục"
            : archive
              ? "Đã lưu trữ"
              : "Đã lưu mẫu") +
          " · " +
          labels[x.kind] +
          " · " +
          x.id,
        undefined,
        close,
      );
    } catch (e) {
      warn(e instanceof Error ? e.message : "Không thể lưu.");
    }
  };
  const roles = r.kind === "user" ? rolesOf(rows, r) : [];
  return (
    <Editor
      title={
        (review
          ? "Xem tác động"
          : fresh
            ? "Thêm"
            : restore
              ? "Khôi phục"
              : locked
                ? "Chi tiết"
                : "Chỉnh sửa") +
        " · " +
        labels[r.kind]
      }
      dirty={!locked && dirty && !restore}
      close={close}
      error={
        stale ? "Danh mục vừa thay đổi. Đóng và mở lại trước khi lưu." : problem
      }
      submit={() => {
        if (!locked) persist();
      }}
      buttons={
        !locked && (
          <>
            {!fresh &&
              !restore &&
              !review &&
              !["warehouse", "general", "security"].includes(r.kind) &&
              !["VP", "CT", "KHO", "SR-HN", "SR-DN", "SR-HCM"].includes(
                r.id,
              ) && (
                <button
                  type="button"
                  disabled={dirty}
                  onClick={() => persist(true)}
                >
                  Chuyển vào thùng rác
                </button>
              )}
            {review && (
              <button
                type="button"
                onClick={() => {
                  preview(false);
                  move(false);
                  warn("");
                }}
              >
                Quay lại
              </button>
            )}
            <button
              key={String(review)}
              className="sc-primary"
              disabled={stale || (!dirty && !fresh && !restore)}
              type="submit"
            >
              {!review
                ? "Xem tác động"
                : impact?.approval
                  ? "Gửi Giám đốc"
                  : archive
                    ? "Xác nhận lưu trữ"
                    : restore
                      ? "Khôi phục"
                      : "Lưu mẫu"}
            </button>
          </>
        )
      }
    >
      {review ? (
        <>
          <div className="sc-tip">
            <b>
              {impact?.approval
                ? "Cần Giám đốc duyệt trước khi áp dụng trong bản thử"
                : "Chỉ cập nhật bản thử trên trình duyệt này"}
            </b>
            <p>
              {(impact?.affected.length || 0) +
                new Set([...(source.links ?? []), ...refs]).size}{" "}
              hồ sơ liên quan ·{" "}
              {[
                describe(impact?.affected ?? [], rows),
                ...records
                  .filter(
                    (v) => refs.includes(v.id) || source.links?.includes(v.id),
                  )
                  .map((v) => v.name + " (" + v.id + ")"),
              ]
                .filter(Boolean)
                .join(", ") || "Chưa có liên kết khác"}
            </p>
          </div>
          <Changes pairs={pairs} />
        </>
      ) : (
        <>
          <p>
            {locked
              ? builtIn(r)
                ? "Vai trò chuẩn được giữ cố định. Thêm vai trò để tạo bộ quyền riêng."
                : "Chế độ chỉ xem. Chọn Quản trị hệ thống để lập đề nghị."
              : restore
                ? "Kiểm tra lại liên kết trước khi khôi phục."
                : "Chỉ dùng dữ liệu giả định. Không cấp quyền thật, gửi thư hoặc thay đổi đăng nhập."}
          </p>
          {!fresh && managed(r.kind) && (
            <details className="dc-history">
              <summary>
                Lịch sử thay đổi ·{" "}
                {reg.history?.filter((h) => h.after.id === r.id).length ?? 0}
              </summary>
              {(reg.history ?? [])
                .filter((h) => h.after.id === r.id)
                .map((h) => (
                  <div key={h.version} className="sc-tip">
                    <strong>
                      v{h.version} ·{" "}
                      {actors[h.by]} ·{" "}
                      {new Date(h.at).toLocaleString("vi-VN", {
                        timeZone: "Asia/Ho_Chi_Minh",
                      })}{" "}
                      · Thiết lập
                    </strong>
                    <Changes pairs={differences(h.before, h.after, rows)} />
                  </div>
                ))}
            </details>
          )}
          <fieldset disabled={locked || restore}>
            <legend>Thông tin chung</legend>
            <div className="vk-inputs">
              <label>
                Mã *
                <input
                  required
                  name="code"
                  maxLength={31}
                  disabled={!fresh || ["general", "security"].includes(r.kind)}
                  value={r.id}
                  onChange={(e) =>
                    apply({ ...r, id: e.target.value.trim().toUpperCase() })
                  }
                />
              </label>
              <label>
                Tên *
                <input
                  required
                  name="name"
                  maxLength={130}
                  value={r.name}
                  onChange={(e) => apply({ ...r, name: e.target.value })}
                />
              </label>
              {fields[r.kind].split(" ").map((k) => {
                const rel = k === "parent" ? targetOf[r.kind] : lookup[k];
                const choices: [string, string][] | undefined = rel
                  ? active(rows, rel)
                      .filter(
                        (v) =>
                          v.id !== r.id &&
                          (v.data.usage !== "Ngừng dùng" ||
                            v.id === r.data[k]) &&
                          (k !== "position" || v.data.unit === r.data.unit),
                      )
                      .map((v) => [
                        v.id,
                        v.name +
                          " · " +
                          v.id +
                          (v.data.person ? " / " + v.data.person : ""),
                      ])
                  : k === "base"
                    ? Object.entries(bases)
                    : options[k]?.map((s) => [s, s]);
                const value = r.data[k] || (k === "usage" ? "Đang dùng" : ""),
                  required =
                    [
                      "email",
                      "state",
                      "unit",
                      "level",
                      "base",
                      "app",
                      "tls",
                      "source",
                      "host",
                      "port",
                    ].includes(k) && !(k === "email" && r.kind === "supplier");
                const fixed =
                  (k === "base" && !fresh) ||
                  (r.kind === "warehouse" && k === "site") ||
                  ((k === "level" || k === "site") &&
                    source.data.level === "Showroom");
                return (
                  <label key={k}>
                    {k === "parent" && r.kind === "supplier"
                      ? "Nhóm nhà cung cấp"
                      : k === "parent" && r.kind === "supplierGroup"
                        ? "Nhóm nhà cung cấp cha"
                        : k === "head" && r.kind === "unit"
                          ? "Trưởng đơn vị"
                          : names[k]}
                    {required ? " *" : ""}
                    {choices ? (
                      <select
                        name={k}
                        disabled={fixed}
                        required={required}
                        value={value}
                        onChange={(e) => write(k, e.target.value)}
                      >
                        <option value="">Chưa chọn</option>
                        {value && !choices.some(([id]) => id === value) && (
                          <option value={value}>{value}</option>
                        )}
                        {choices.map(([id, title]) => (
                          <option key={id} value={id}>
                            {title}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        name={k}
                        list={k === "person" ? "vk-person-list" : undefined}
                        type={inputs[k] ?? "text"}
                        placeholder={examples[k]}
                        maxLength={250}
                        required={required}
                        value={value}
                        onChange={(e) =>
                          write(
                            k,
                            k === "person"
                              ? e.target.value.toUpperCase()
                              : e.target.value,
                          )
                        }
                      />
                    )}
                  </label>
                );
              })}
            </div>
          </fieldset>
          {r.kind === "user" && (
            <>
              <datalist id="vk-person-list">
                {staff.map((id) => (
                  <option key={id} value={id} />
                ))}
              </datalist>
              {r.data.person &&
                staff.includes(r.data.person) &&
                ctx.actor === "director" && (
                  <a
                    target="_blank"
                    rel="noopener"
                    className="sc-row"
                    href={
                      (ctx.portable ? "people.html" : "/people") +
                      "?view=" +
                      encodeURIComponent(r.data.person)
                    }
                  >
                    Hồ sơ nhân viên · {r.data.person} ↗
                  </a>
                )}
            </>
          )}
          {showLinks && (
            <fieldset disabled={restore}>
              <legend>Liên kết hồ sơ gốc · {refs.length}</legend>
              <p>
                {r.kind === "supplier"
                  ? "Liên kết phiếu đề nghị mua theo mã. Kiểm tra trạng thái trước khi đổi nhà cung cấp."
                  : "Chọn mã để đối chiếu trong Thiết lập. Nhóm ở CRM giữ nguyên."}
              </p>
              <input
                type="search"
                aria-label="Tìm hồ sơ gốc"
                placeholder="Tìm tên hoặc mã"
                value={find}
                onChange={(e) => search(e.target.value)}
              />
              {missing.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() =>
                    apply({ ...r, links: refs.filter((code) => code !== id) })
                  }
                >
                  Gỡ mã thiếu {id}
                </button>
              ))}
              <div className="vk-checks">
                {records
                  .filter((v) =>
                    searchApp(v.id + " " + v.name).includes(searchApp(find)),
                  )
                  .map((v) => (
                    <label key={v.id}>
                      <input
                        type="checkbox"
                        checked={refs.includes(v.id)}
                        onChange={(e) =>
                          apply({
                            ...r,
                            links: e.target.checked
                              ? [...refs, v.id]
                              : refs.filter((id) => id !== v.id),
                          })
                        }
                      />
                      {v.name}
                      <small>{v.id}</small>
                    </label>
                  ))}
              </div>
              {records
                .filter((v) => refs.includes(v.id))
                .map((v) => (
                  <a
                    key={v.id}
                    href={v.href}
                    target="_blank"
                    rel="noopener"
                    className="sc-row"
                  >
                    {v.id} · {v.name} ↗
                  </a>
                ))}
            </fieldset>
          )}
          {r.kind === "role" && (
            <Matrix item={r} update={locked || restore ? undefined : apply} />
          )}
          {["user", "group"].includes(r.kind) && (
            <fieldset className="vk-unbox" disabled={locked || restore}>
              {pick("roles", "role")}
              {r.kind === "group" && pick("members", "user")}
            </fieldset>
          )}
          {r.kind === "user" && (
            <div className="sc-tip">
              Vai trò trực tiếp và qua nhóm ·{" "}
              {roles.map((v) => v.name).join(", ") || "Chưa cấp"}
              <p>
                Mỗi lần chỉ dùng một vai trò. Mã nhân viên nếu nhập phải trùng
                hồ sơ gốc.
              </p>
            </div>
          )}
        </>
      )}
    </Editor>
  );
}
