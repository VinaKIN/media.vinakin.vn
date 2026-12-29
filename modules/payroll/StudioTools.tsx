import { useState } from "react";
import { z } from "zod";
import {
  ArrowRight,
  Bookmark,
  Clock3,
  GripVertical,
  Star,
  X,
  RotateCcw,
} from "lucide-react";
import { Panel, UnitTree } from "./Panels";
import {
  type Catalog,
  type Item,
  type Op,
  component,
  live,
  units,
  visibility,
  fold,
} from "./logic/catalog";
import { query, type Query } from "./logic/filter";
const profile = z.strictObject({
  motion: z.enum(["Đầy đủ", "Nhẹ", "Tắt"]),
  dense: z.boolean(),
  stars: z.array(component.shape.code).max(15),
  filters: z
    .array(z.strictObject({ title: z.string().max(60), filter: query }))
    .max(8),
});
export type Preferences = z.infer<typeof profile>;
export const startPrefs: Preferences = {
  motion: "Đầy đủ",
  dense: false,
  stars: [],
  filters: [],
};
export function readPrefs(key: string): Preferences {
  try {
    return profile.parse(JSON.parse(localStorage.getItem(key) ?? "null"));
  } catch {
    return startPrefs;
  }
}
export function Personal({
  prefs,
  apply,
  filter,
  close,
  run,
  items,
}: {
  prefs: Preferences;
  apply: (n: Preferences) => void;
  filter: Query;
  close: () => void;
  run: (f: Query) => void;
  items: Item[];
}) {
  const [title, name] = useState(""),
    [term, find] = useState(""),
    [drag, move] = useState("");
  const update = (p: Partial<Preferences>) => apply({ ...prefs, ...p });
  const swap = (a: string, b: string) => {
    if (a === b || !prefs.stars.includes(a) || !prefs.stars.includes(b)) return;
    const stars = prefs.stars.filter((x) => x !== a);
    stars.splice(prefs.stars.indexOf(b), 0, a);
    update({ stars });
  };
  return (
    <Panel
      title="Cá nhân hóa"
      close={close}
      footer={
        <button className="p-primary" onClick={close}>
          Xong
        </button>
      }
    >
      <div className="pa-stack">
        <div className="pa-between">
          <b>Hiệu ứng giao diện</b>
          <div className="p-row">
            {profile.shape.motion.options.map((x) => (
              <button
                key={x}
                aria-pressed={prefs.motion === x}
                onClick={() => update({ motion: x })}
              >
                {x}
              </button>
            ))}
          </div>
        </div>
        <label className="p-check">
          <input
            type="checkbox"
            checked={prefs.dense}
            onChange={(e) => update({ dense: e.target.checked })}
          />
          Bảng gọn · Hiển thị nhiều dòng hơn
        </label>
        <h3>
          <Bookmark /> Bộ lọc cá nhân
        </h3>
        <div className="pa-ask">
          <input
            placeholder="Tên bộ lọc hiện tại"
            aria-label="Tên bộ lọc hiện tại"
            maxLength={60}
            value={title}
            onChange={(e) => name(e.target.value)}
          />
          <button
            disabled={
              !title.trim() ||
              prefs.filters.length >= 8 ||
              prefs.filters.some((x) => fold(x.title) === fold(title))
            }
            onClick={() => {
              update({
                filters: [
                  ...prefs.filters,
                  { title: title.trim(), filter: { ...filter, offset: 0 } },
                ],
              });
              name("");
            }}
          >
            Lưu bộ lọc
          </button>
        </div>
        {prefs.filters.map((f) => (
          <div key={f.title} className="pa-between">
            <button
              onClick={() => {
                run(f.filter);
                close();
              }}
            >
              {f.title} <ArrowRight />
            </button>
            <button
              aria-label={"Gỡ " + f.title}
              onClick={() =>
                update({ filters: prefs.filters.filter((x) => x !== f) })
              }
            >
              <X />
            </button>
          </div>
        ))}
        <h3>
          <Star /> Ghim thành phần · {prefs.stars.length}/15
        </h3>
        <input
          type="search"
          value={term}
          aria-label="Tìm để ghim"
          placeholder="Tìm theo tên hoặc mã"
          onChange={(e) => find(e.target.value)}
        />
        <div className="pa-choices">
          {items
            .filter(
              (r) =>
                !prefs.stars.includes(r.code) &&
                fold(r.code + " " + r.name).includes(fold(term)),
            )
            .slice(0, 5)
            .map((r) => (
              <button
                key={r.code}
                disabled={prefs.stars.length >= 15}
                onClick={() => update({ stars: [...prefs.stars, r.code] })}
              >
                <Star />
                {r.name}
              </button>
            ))}
        </div>
        {prefs.stars.map((code, i) => (
          <div
            draggable
            key={code}
            className="pa-pin"
            onDragStart={(e) => {
              move(code);
              e.dataTransfer.setData("text/plain", code);
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              swap(drag, code);
              move("");
            }}
            onDragEnd={() => move("")}
          >
            <GripVertical />
            <span>{items.find((r) => r.code === code)?.name ?? code}</span>
            <button
              aria-label={"Đưa lên " + code}
              disabled={!i}
              onClick={() => swap(code, prefs.stars[i - 1])}
            >
              ↑
            </button>
            <button
              aria-label={"Đưa xuống " + code}
              disabled={i === prefs.stars.length - 1}
              onClick={() => swap(code, prefs.stars[i + 1])}
            >
              ↓
            </button>
            <button
              aria-label={"Bỏ ghim " + code}
              onClick={() =>
                update({ stars: prefs.stars.filter((x) => x !== code) })
              }
            >
              <X />
            </button>
          </div>
        ))}
        <small>
          Lưu riêng trên trình duyệt theo vai trò. Có thể kéo để đổi thứ tự mục
          ghim.
        </small>
        <button onClick={() => update({ motion: "Đầy đủ", dense: false })}>
          <RotateCcw />
          Đặt lại hiệu ứng và mật độ
        </button>
      </div>
    </Panel>
  );
}
export function Bulk({
  selected,
  close,
  submit,
}: {
  selected: string[];
  close: () => void;
  submit: (op: Extract<Op, { action: "batch" }>) => void;
}) {
  const [scope, set] = useState<string[]>([]),
    [show, change] = useState<Item["visible"]>();
  return (
    <Panel
      title="Sửa hàng loạt"
      close={close}
      footer={
        <>
          <button onClick={close}>Hủy</button>
          <button
            disabled={(!scope.length && !show) || selected.length > 200}
            className="p-primary"
            onClick={() =>
              submit({
                action: "batch",
                codes: selected,
                ...(show ? { visible: show } : {}),
                ...(scope.length
                  ? { units: units.filter((x) => scope.includes(x)) }
                  : {}),
              })
            }
          >
            Xem thay đổi
          </button>
        </>
      }
    >
      <div className="pa-stack">
        <b>{selected.length} thành phần đã chọn · Tối đa 200</b>
        <label>
          Hiển thị trên phiếu lương{" "}
          <select
            aria-label="Chế độ hiển thị"
            value={show ?? ""}
            onChange={(e) =>
              change(visibility.find((v) => v === e.target.value))
            }
          >
            <option value="">Giữ nguyên</option>
            {visibility.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <b>Đơn vị áp dụng · {scope.length ? scope.join(", ") : "Giữ nguyên"}</b>
        <UnitTree value={scope} change={set} />
        <small>
          Các đơn vị được chọn sẽ thay thế phạm vi cũ. Bỏ tất cả để giữ nguyên.
        </small>
      </div>
    </Panel>
  );
}
const property: Record<keyof Item, string> = {
  name: "Tên",
  code: "Mã",
  english: "Tên tiếng Anh",
  units: "Đơn vị",
  type: "Loại",
  nature: "Tính chất",
  formula: "Công thức",
  visible: "Hiển thị trên phiếu",
  origin: "Nguồn",
  status: "Trạng thái",
  mode: "Cách tính",
  target: "Thành phần cộng",
  scope: "Phạm vi cộng",
  tax: "Thuế",
  reduction: "Giảm trừ",
  exempt: "Phần miễn thuế",
  taxable: "Phần chịu thuế",
  cap: "Định mức",
  exceed: "Vượt định mức",
  kind: "Kiểu giá trị",
  note: "Mô tả",
};
const names: Record<string, string> = {
  batch: "Sửa hàng loạt",
  create: "Thêm",
  edit: "Sửa",
  add: "Thêm từ thư viện",
  stop: "Ngừng theo dõi",
  resume: "Theo dõi lại",
  remove: "Xóa mềm",
  restore: "Khôi phục",
};
const repr = (v: Item[keyof Item] | undefined) =>
  v === true
    ? "Có"
    : v === false
      ? "Không"
      : Array.isArray(v)
        ? v.join(", ")
        : v || "—";
export function Revisions({
  catalog,
  admin,
  close,
  reopen,
}: {
  catalog: Catalog;
  admin: boolean;
  close: () => void;
  reopen: (r: Item, prior: Item) => void;
}) {
  const [q, search] = useState("");
  const entries = (catalog.history ?? []).filter((e) =>
    fold(e.after.name + " " + e.after.code).includes(fold(q)),
  );
  return (
    <Panel
      wide
      title="Lịch sử phiên bản"
      close={close}
      footer={<button onClick={close}>Đóng lịch sử</button>}
    >
      <div className="pa-stack">
        <input
          type="search"
          placeholder="Tìm theo tên hoặc mã"
          aria-label="Tìm trong lịch sử"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <small>
          500 thay đổi gần nhất từ bản nâng cấp. Khôi phục mở bản nháp để kiểm
          tra trước khi lưu phiên bản mới.
        </small>
        {!entries.length && <p>Chưa có thay đổi phù hợp.</p>}
        {entries.map(({ version, before, after, action, at }, i) => {
          const current = catalog.items.find(
            (r) => live(r) && r.code === after.code,
          );
          const changed = (Object.keys(property) as (keyof Item)[]).filter(
            (k) =>
              before
                ? JSON.stringify(before[k]) !== JSON.stringify(after[k])
                : ["name", "code", "formula", "units"].includes(k),
          );
          return (
            <details
              key={version + "-" + after.code}
              open={i === 0}
              className="pa-version"
            >
              <summary>
                <Clock3 />
                <span>
                  V{version} · {names[action] ?? action} · {after.name}
                </span>
                <small>{new Date(at).toLocaleString("vi-VN")}</small>
              </summary>
              {changed.map((k) => (
                <div className="pa-compare" key={k}>
                  <b>{property[k]}</b>
                  <span>{repr(before?.[k])}</span>
                  <ArrowRight />
                  <strong>{repr(after[k])}</strong>
                </div>
              ))}
              {!changed.length && <p>Không đổi giá trị.</p>}
              {admin &&
                current &&
                before &&
                (action === "edit" || action === "batch") && (
                  <button
                    onClick={() =>
                      reopen(current, { ...before, status: current.status })
                    }
                  >
                    Khôi phục thành bản nháp <ArrowRight />
                  </button>
                )}
            </details>
          );
        })}
      </div>
    </Panel>
  );
}
