import { useState } from "react";
import { ArrowUp, ArrowDown, GripVertical } from "lucide-react";
import { extras, type Sheet, type Column, type Extra } from "./attendance-options";
import { control, Toggle, type TabProps } from "./RuleFields";
import { organs, type Org } from "./types";
import { Grid, useHr, num } from "./ui";
import { dateAt, stamp } from "./logic/calendar";
import { columnsFor, numeric, validateLayout } from "./logic/columns";
import { ancestors } from "./logic/rules";

export function LayoutEditor(props: TabProps) {
  const { options: o, patch } = props;
  const [sheet, select] = useState<Sheet>("detail");
  const columns = o.layouts[sheet] ?? columnsFor(sheet);
  const save = (cols: Column[]) => patch?.({ layouts: { ...o.layouts, [sheet]: cols } });
  const move = (i: number, j: number) => {
    if (!Number.isInteger(i) || i < 0 || i >= columns.length || j < 0 || j >= columns.length) return;
    const list = [...columns];
    list.splice(j, 0, ...list.splice(i, 1));
    save(list);
  };
  let message = "",
    demo: Record<string, number> = {};
  try {
    demo = validateLayout(sheet, columns);
  } catch (e) {
    message = (e as Error).message;
  }
  const shown = columns.filter((c) => c.visible);
  return (
    <section className="hr-span">
      {control(props)("autoCreate")}
      <div className="h-wrap">
        {(["detail", "summary"] as const).map((k) => (
          <button type="button" aria-pressed={k === sheet} key={k} onClick={() => select(k)}>
            {k === "detail" ? "Chi tiết" : "Tổng hợp"}
          </button>
        ))}
        {patch && (
          <button
            type="button"
            onClick={() => {
              if (window.confirm("Đặt lại " + columns.length + " cột của bảng đang xem?"))
                save(columnsFor(sheet));
            }}
          >
            Lấy lại mặc định
          </button>
        )}
      </div>
      <h4>Xem trước · số minh họa</h4>
      {message ? (
        <p role="alert" className="h-warn">
          {message}
        </p>
      ) : (
        <Grid
          heads={shown.map((c) => c.label)}
          rows={[shown.map((c) => (numeric(c) ? num(demo[c.id]) : "—"))]}
        />
      )}
      {patch && (
        <>
          <small>
            Kéo thả hoặc dùng nút mũi tên. Công thức dùng mã cột số, ví dụ (credit + 1) × 2. Không nhập dấu
            bằng.
          </small>
          {columns.map((c, i) => {
            const edit = (v: Partial<Column>) =>
              save(columns.map((x) => (x.id === c.id ? { ...x, ...v } : x)));
            return (
              <div
                className="hr-col"
                key={c.id}
                draggable
                onDragStart={(e) => e.dataTransfer.setData("text/plain", String(i))}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  move(+e.dataTransfer.getData("text/plain"), i);
                }}
              >
                <GripVertical size={15} />
                <input
                  aria-label={"Hiện " + c.id}
                  type="checkbox"
                  checked={c.visible}
                  onChange={(e) => edit({ visible: e.target.checked })}
                />
                <label>
                  {c.id}
                  {numeric(c) ? " · Số" : ""} *
                  <input
                    required
                    maxLength={90}
                    value={c.label}
                    onChange={(e) => edit({ label: e.target.value })}
                  />
                </label>
                <button type="button" aria-label={"Lên " + c.id} disabled={!i} onClick={() => move(i, i - 1)}>
                  <ArrowUp size={15} />
                </button>
                <button
                  type="button"
                  aria-label={"Xuống " + c.id}
                  disabled={i === columns.length - 1}
                  onClick={() => move(i, i + 1)}
                >
                  <ArrowDown size={15} />
                </button>
                {c.formula !== undefined && (
                  <div className="hr-span h-wrap">
                    <label>
                      Công thức {c.id} *
                      <input
                        required
                        maxLength={180}
                        value={c.formula}
                        onChange={(e) => edit({ formula: e.target.value })}
                      />
                    </label>
                    <button type="button" onClick={() => save(columns.filter((x) => x !== c))}>
                      Bỏ cột
                    </button>
                  </div>
                )}
              </div>
            );
          })}
          <button
            type="button"
            disabled={columns.length >= 35}
            onClick={() =>
              save([
                ...columns,
                {
                  id:
                    "X" +
                    (1 +
                      Math.max(
                        0,
                        ...columns.filter((c) => c.formula !== undefined).map((c) => +c.id.slice(1)),
                      )),
                  label: "Cột mới",
                  formula: "credit",
                  visible: true,
                },
              ])
            }
          >
            + Thêm cột công thức
          </button>
        </>
      )}
    </section>
  );
}

function Place({ value, set }: { value: string; set?: (v: string) => void }) {
  const { db } = useHr();
  return (
    <label>
      Địa điểm *
      <select required disabled={!set} value={value} onChange={(e) => set?.(e.target.value)}>
        <option value="">Chọn điểm</option>
        {db.sites?.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
    </label>
  );
}
export function MachineEditor({ options: { machines }, patch, unit }: TabProps) {
  const { db, show } = useHr();
  const [q, search] = useState(""),
    [active, filter] = useState("");
  const staff = db.employees.filter((e) => ancestors(db, e.unit ?? e.org).includes(unit));
  const list = machines.filter(
    (m) =>
      (m.id + " " + m.brand + " " + m.name).toLowerCase().includes(q.toLowerCase()) &&
      (!active || String(m.active) === active),
  );
  return (
    <section className="hr-span">
      <h4>Máy chấm công · Chưa kết nối</h4>
      <small>
        Chưa có lần đồng bộ. Dùng Nhập Excel → Đối chiếu với mã đã ghép. Dữ liệu đối chiếu không tạo mốc.
      </small>
      {!patch && (
        <>
          <div className="h-wrap">
            <input
              type="search"
              aria-label="Tìm máy"
              placeholder="Tìm mã, tên, hãng"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            <select aria-label="Lọc máy" value={active} onChange={(e) => filter(e.target.value)}>
              <option value="">Mọi trạng thái</option>
              <option value="true">Đang dùng</option>
              <option value="false">Ngừng dùng</option>
            </select>
            <button type="button" onClick={() => show({ type: "import" })}>
              Nhập Excel
            </button>
          </div>
          <Grid
            heads={["Mã", "Tên máy", "Hãng", "Điểm", "Đồng bộ cuối", "Trạng thái", "Chưa ghép"]}
            rows={list.map((m) => [
              m.id,
              m.name,
              m.brand,
              m.site,
              "Chưa kết nối",
              m.active ? "Đang dùng" : "Ngừng dùng",
              m.codes
                .filter((c) => !c.employee)
                .map((c) => c.code)
                .join(", ") || "—",
            ])}
            empty="Chưa có máy phù hợp. Chọn Điều chỉnh để khai báo máy."
          />
        </>
      )}
      {patch &&
        machines.map((m, i) => {
          const edit = (v: Partial<typeof m>) =>
            patch({ machines: machines.map((x, j) => (i === j ? { ...x, ...v } : x)) });
          return (
            <div key={i} className="hr-part h-stack">
              <div className="hr-fields">
                {(["id", "name", "brand"] as const).map((k, j) => (
                  <label key={k}>
                    {["Mã máy", "Tên máy", "Hãng"][j]} *
                    <input
                      required
                      maxLength={j ? 90 : 24}
                      value={m[k]}
                      onChange={(e) => edit({ [k]: j ? e.target.value : e.target.value.toUpperCase() })}
                    />
                  </label>
                ))}
                <Place value={m.site} set={(site) => edit({ site })} />
              </div>
              <Toggle
                title={m.active ? "Đang dùng" : "Ngừng dùng"}
                value={m.active}
                on={(active) => edit({ active })}
              />
              {m.codes.map((c, n) => {
                const set = (v: Partial<typeof c>) =>
                  edit({ codes: m.codes.map((x, j) => (j === n ? { ...x, ...v } : x)) });
                return (
                  <div className="hr-fields" key={n}>
                    <label>
                      Mã chấm *
                      <input
                        required
                        value={c.code}
                        maxLength={24}
                        onChange={(e) => set({ code: e.target.value.toUpperCase() })}
                      />
                    </label>
                    <label>
                      Nhân viên
                      <select value={c.employee} onChange={(e) => set({ employee: e.target.value })}>
                        <option value="">Chưa ghép</option>
                        {staff.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.id} · {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button type="button" onClick={() => edit({ codes: m.codes.filter((_, j) => j !== n) })}>
                      Bỏ mã
                    </button>
                  </div>
                );
              })}
              <button type="button" onClick={() => edit({ codes: [...m.codes, { code: "", employee: "" }] })}>
                + Ghép mã chấm công
              </button>
            </div>
          );
        })}
      {patch && (
        <button
          type="button"
          onClick={() =>
            patch({
              machines: [...machines, { id: "", name: "", site: "", brand: "", active: true, codes: [] }],
            })
          }
        >
          + Thêm máy
        </button>
      )}
    </section>
  );
}

export const extraNames: Record<Extra, string> = {
  qr: "QR tại điểm",
  wifi: "Wi-Fi · Mô phỏng",
  face: "Khuôn mặt · Mô phỏng, không nhận diện",
  document: "Tài liệu · Mô phỏng",
  review: "Quản lý xác nhận",
};
export function AppMethods(props: TabProps) {
  const { db, show, today } = useHr(),
    { options: o, policy, patch, edit, from } = props,
    field = control(props);
  return (
    <>
      <section>
        <h4>Kênh chấm công</h4>
        {field("web")}
        {field("phone")}
        <small>
          Một máy đã đăng ký, GPS và ảnh trực tiếp khi Vào/Ra luôn bắt buộc. Không cho chấm thiếu xác thực tự
          động hợp lệ.
        </small>
        <label>
          Sai số GPS tối đa (m) *
          <input
            required
            disabled={!edit}
            type="number"
            min={1}
            value={policy.accuracy}
            onChange={(e) => edit?.({ accuracy: +e.target.value })}
          />
        </label>
        {(Object.keys(organs) as Org[]).map((k) => (
          <label key={k}>
            {organs[k]} (m) *
            <input
              disabled={!edit}
              type="number"
              min={1}
              required
              value={policy.radius[k]}
              onChange={(e) => edit?.({ radius: { ...policy.radius, [k]: +e.target.value } })}
            />
          </label>
        ))}
      </section>
      <section>
        <h4>Xác thực bổ sung</h4>
        <small>
          Không chọn phạm vi con sẽ áp dụng cho mọi người trong quy định. Kết hợp chỉ áp dụng với phương thức
          bổ sung.
        </small>
        {extras.map((k) => {
          const group = o.methods[k],
            methods = { ...o.methods };
          return (
            <div key={k}>
              <Toggle
                value={!!group}
                title={extraNames[k]}
                on={
                  !patch
                    ? undefined
                    : (v) => {
                        if (v) methods[k] = { people: [], units: [] };
                        else delete methods[k];
                        patch({ methods });
                      }
                }
              />
              {group && (
                <details>
                  <summary>
                    {group.units.length} đơn vị · {group.people.length} nhân viên
                  </summary>
                  {(["units", "people"] as const).map((field) => (
                    <div key={field}>
                      <b>{field === "units" ? "Đơn vị" : "Nhân viên"}</b>
                      {(field === "units" ? (db.units ?? []) : db.employees).map((item) => (
                        <Toggle
                          key={item.id}
                          title={item.name}
                          value={group[field].includes(item.id)}
                          on={
                            patch
                              ? (v) =>
                                  patch({
                                    methods: {
                                      ...methods,
                                      [k]: {
                                        ...group,
                                        [field]: v
                                          ? [...group[field], item.id]
                                          : group[field].filter((x) => x !== item.id),
                                      },
                                    },
                                  })
                              : undefined
                          }
                        />
                      ))}
                    </div>
                  ))}
                </details>
              )}
            </div>
          );
        })}
        {field("combine")}
        {field("failure")}
      </section>
      <section className="hr-span">
        <h4>GPS và QR theo điểm</h4>
        <small>Bán kính tại điểm ưu tiên hơn mặc định. Mã mô phỏng chỉ dùng để kiểm tra trong bản thử.</small>
        {!patch && (
          <button type="button" onClick={() => show({ type: "projects" })}>
            Mở danh mục công trình và địa điểm
          </button>
        )}
        {db.sites?.map((s) => {
          const q = o.qrCodes.find((x) => x.site === s.id);
          const update = (v: NonNullable<typeof q>) =>
            patch?.({ qrCodes: [...o.qrCodes.filter((x) => x.site !== s.id), v] });
          return (
            <div key={s.id} className="hr-part h-stack">
              <b>
                {s.name} · {s.radius} m
              </b>
              <small>
                {organs[s.site]} · {s.lat === undefined ? "Chưa đặt tọa độ" : s.lat + ", " + s.lng}
              </small>
              <div className="h-wrap">
                {q?.revoked
                  ? "Đã thu hồi"
                  : (q?.token ?? s.qr) +
                    " · " +
                    ((q?.expires ?? s.to) < today ? "Hết hạn" : "Đến") +
                    " " +
                    stamp(q?.expires ?? s.to)}
                {patch && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        update({
                          site: s.id,
                          token: s.id + "-" + Date.now().toString(36).toUpperCase(),
                          expires: dateAt(from, 30),
                          revoked: false,
                        })
                      }
                    >
                      Tạo mã mới
                    </button>
                    {!q?.revoked && (
                      <button
                        type="button"
                        onClick={() =>
                          update({
                            site: s.id,
                            token: q?.token ?? s.qr,
                            expires: q?.expires ?? s.to,
                            revoked: true,
                          })
                        }
                      >
                        Thu hồi
                      </button>
                    )}
                  </>
                )}
              </div>
              {patch && q && !q.revoked && (
                <label>
                  Hạn dùng *
                  <input
                    type="date"
                    required
                    min={from}
                    value={q.expires}
                    onChange={(e) => update({ ...q, expires: e.target.value })}
                  />
                </label>
              )}
            </div>
          );
        })}
      </section>
    </>
  );
}
export function OtherSettings(props: TabProps) {
  const { options: o, patch } = props;
  return (
    <>
      <section>
        <h4>Chấm hộ</h4>
        <p>Chưa áp dụng. Nhân viên quên chấm gửi đơn Cập nhật công để quản lý duyệt.</p>
        <h4>Tự động đủ công</h4>
        <small>Chưa áp dụng. Không tự thêm mốc hoặc ghi đè ngày nghỉ.</small>
      </section>
      <section>
        <h4>Máy tính bảng · Mô phỏng</h4>
        {control(props)("tablet")}
        {o.tablet && (
          <Place value={o.tabletSite} set={patch ? (tabletSite) => patch({ tabletSite }) : undefined} />
        )}
        <small>Chỉ cho thử tại điểm đã chọn. Giữ kiểm tra máy, GPS và ảnh của từng người.</small>
      </section>
    </>
  );
}
