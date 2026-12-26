import { useState } from "react";
import { type Shift, organs } from "./types";
import { Drawer, Grid, num, useHr } from "./ui";
import { shiftAt, around, checkShift, netMinutes } from "./logic/shift-plans";
import { chosen, endMonth, range, employed, shiftWindow, stamp } from "./logic/calendar";
import { canArchiveShift } from "./logic/bin";
import { download } from "./ImportWizard3Step";

export function ShiftCatalog() {
  const { db, filter, selected, hr, show, go, from, today, save, busy } = useHr();
  const [remove, ask] = useState("");
  const heads = [
    "Ca",
    "Loại",
    "Đơn vị",
    "Vào – Ra",
    "Khung Vào",
    "Khung Ra",
    "Nghỉ giữa ca",
    "Giờ công",
    "Ngày công",
    "Thứ Bảy",
    "Hệ số công",
    "Số người",
    "Trạng thái",
  ];
  const shifts = db.shifts
    .map((s) => shiftAt(db, s.id, from)!)
    .filter((s) => (!filter.shift || filter.shift === s.id) && (!filter.org || filter.org === s.site));
  const rows = shifts.map((s) => [
    s.id + " · " + s.name,
    s.kind || "Theo lịch",
    organs[s.site],
    s.start + " – " + s.end + (s.start > s.end ? " hôm sau" : ""),
    s.inWindow?.join(" – ") || "Theo quy định",
    s.outWindow?.join(" – ") || "Theo quy định",
    s.breakEnabled === false ? "Không nghỉ" : s.lunch + " – " + s.resume,
    num((s.standardMinutes ?? netMinutes(s)) / 60),
    num(s.dayCredit ?? 1),
    s.saturday === "off" ? "Nghỉ" : s.saturday === "full" ? "Cả ngày" : s.sat,
    s.rates?.join(" / ") ?? "Theo quy định",
    String(selected.filter((p) => employed(p, from) && chosen(db, p, from).id === s.id).length),
    s.active === false ? "Ngừng dùng" : "Đang dùng",
  ]);
  return (
    <>
      <div className="h-pad h-wrap">
        <small>
          Áp dụng ngày {stamp(from)} · {shifts.length} ca
        </small>
        {hr && (
          <button type="button" onClick={() => download("Danh-muc-ca-" + from, [heads, ...rows])}>
            Xuất danh mục
          </button>
        )}
      </div>
      {hr && remove && (
        <div className="h-pad h-wrap">
          <small>Chuyển 1 ca chưa dùng {remove} vào thùng rác trong 30 ngày?</small>
          <button
            disabled={busy}
            onClick={async () => {
              if (await save({ action: "archive", kind: "shift", id: remove })) ask("");
            }}
          >
            Xác nhận xóa
          </button>
          <button onClick={() => ask("")}>Hủy</button>
        </div>
      )}
      <Grid
        heads={hr ? [...heads, "Thao tác"] : heads}
        rows={shifts.map((s, i) => [
          <button
            className="h-link"
            key={s.id}
            style={{ borderInlineStart: "4px solid " + (s.color || "var(--h-blue)") }}
            onClick={() => go("roster", { shift: s.id })}
          >
            {rows[i][0]}
          </button>,
          ...rows[i].slice(1),
          ...(hr
            ? [
                <div className="h-wrap" key={s.id}>
                  <button onClick={() => show({ type: "shift", id: s.id, day: from > today ? from : today })}>
                    Sửa
                  </button>
                  <button onClick={() => show({ type: "shift", id: s.id, tab: 1 })}>Nhân bản</button>
                  {canArchiveShift(db, s.id) && <button onClick={() => ask(s.id)}>Xóa</button>}
                </div>,
              ]
            : []),
        ])}
      />
      {hr && !!db.shiftRevisions?.length && (
        <details className="vk-options">
          <summary>Lịch sử áp dụng ca</summary>
          <Grid
            heads={["Mã ca", "Từ ngày", "Khung giờ", "Người cập nhật"]}
            rows={db.shiftRevisions.map((x) => [
              x.shift.id,
              stamp(x.from),
              x.shift.start + " – " + x.shift.end,
              x.by,
            ])}
          />
        </details>
      )}
    </>
  );
}

const initial: Shift = {
  id: "",
  name: "",
  site: "VP",
  start: "08:00",
  end: "17:00",
  sat: "12:00",
  lunch: "12:00",
  resume: "13:00",
  color: "#1d65ce",
  saturday: "short",
  inWindow: around("08:00"),
  outWindow: around("17:00"),
};
export function ShiftEditor() {
  const { db, overlay, today, save } = useHr();
  const original = overlay?.id ? shiftAt(db, overlay.id, overlay.day || today) : undefined;
  const edit = !!original && !overlay?.tab;
  const [s, set] = useState<Shift>(() =>
    original
      ? edit
        ? original
        : { ...original, id: "", name: original.name + " (bản sao)", active: true }
      : initial,
  );
  const [from, when] = useState(overlay?.day || today),
    [error, fail] = useState(""),
    [ready, preview] = useState(false);
  const patch = (x: Partial<Shift>) => {
    set({ ...s, ...x });
    fail("");
    preview(false);
  };
  const period = from ? range(from, endMonth(from.slice(0, 7))) : [];
  const span = shiftWindow(s, false);
  const minutes = netMinutes(s);
  const affected =
    ready && edit
      ? db.employees
          .map((p) => period.filter((d) => employed(p, d) && chosen(db, p, d).id === s.id).length)
          .filter(Boolean)
      : [];
  return (
    <Drawer
      title={edit ? "Sửa ca từ ngày hiệu lực" : original ? "Nhân bản ca" : "Khai báo ca làm việc"}
      wide
      submit={edit && !ready ? "Kiểm tra tác động" : edit ? "Xác nhận lưu ca" : "Lưu ca"}
      onSubmit={() => {
        try {
          const shift = checkShift(s);
          if (!edit && db.shifts.some((t) => t.id === s.id)) throw Error("Mã ca đã dùng.");
          if (edit && !ready) return preview(true);
          void save(edit ? { action: "reviseShift", shift, from } : { action: "shift", shift });
        } catch (e) {
          fail((e as Error).message);
        }
      }}
    >
      <div className="hr-fields">
        <label>
          Mã ca *
          <input
            required
            maxLength={16}
            readOnly={edit}
            value={s.id}
            onChange={(e) => patch({ id: e.target.value.trim().toUpperCase() })}
          />
        </label>
        <label>
          Tên ca *
          <input required maxLength={90} value={s.name} onChange={(e) => patch({ name: e.target.value })} />
        </label>
        <label>
          Nhóm ca
          <input
            list="shift-kinds"
            maxLength={60}
            value={s.kind ?? ""}
            onChange={(e) => patch({ kind: e.target.value || undefined })}
          />
        </label>
        <datalist id="shift-kinds">
          {[...new Set(db.shifts.map((x) => x.kind).filter(Boolean))].map((x) => (
            <option key={x} value={x} />
          ))}
        </datalist>
        <label>
          Địa điểm
          <select value={s.site} onChange={(e) => patch({ site: e.target.value as Shift["site"] })}>
            {Object.entries(organs).map(([k, t]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label>
          Màu lịch
          <input
            type="color"
            value={s.color ?? "#1d65ce"}
            onChange={(e) => patch({ color: e.target.value })}
          />
        </label>
        {edit && (
          <label>
            Hiệu lực từ *
            <input
              type="date"
              min={today}
              required
              value={from}
              onChange={(e) => {
                when(e.target.value);
                preview(false);
              }}
            />
          </label>
        )}
      </div>
      {(["start", "end"] as const).map((k) => {
        const enter = k === "start",
          field = enter ? "inWindow" : "outWindow",
          title = enter ? "Vào" : "Ra";
        const slot = s[field];
        return (
          <section key={k} className="hr-part">
            <div className="hr-fields">
              <label>
                Giờ {title} *
                <input
                  type="time"
                  required
                  value={s[k]}
                  onChange={(e) =>
                    patch({
                      [k]: e.target.value,
                      [field]: e.target.value ? around(e.target.value) : undefined,
                    })
                  }
                />
              </label>
              {([0, 1] as const).map((i) => (
                <label key={i}>
                  Khung {title} {i === 0 ? "từ" : "đến"}
                  <input
                    type="time"
                    value={slot?.[i] ?? ""}
                    onChange={(e) => {
                      const a = slot ? [...slot] : around(s[k]);
                      a[i] = e.target.value;
                      patch({ [field]: e.target.value ? a : undefined });
                    }}
                  />
                </label>
              ))}
            </div>
          </section>
        );
      })}
      <label className="h-check">
        <input
          type="checkbox"
          checked={s.breakEnabled !== false}
          onChange={(e) => patch({ breakEnabled: e.target.checked })}
        />
        Nghỉ giữa ca
      </label>
      <div className="hr-fields">
        {s.breakEnabled !== false &&
          (["lunch", "resume"] as const).map((k) => (
            <label key={k}>
              {k === "lunch" ? "Giờ nghỉ *" : "Trở lại *"}
              <input type="time" required value={s[k]} onChange={(e) => patch({ [k]: e.target.value })} />
            </label>
          ))}
        <label>
          Thứ Bảy
          <select
            value={s.saturday ?? "short"}
            onChange={(e) => patch({ saturday: e.target.value as Shift["saturday"] })}
          >
            <option value="short">Nửa ngày</option>
            <option value="full">Cả ca</option>
            <option value="off">Nghỉ</option>
          </select>
        </label>
        {(s.saturday ?? "short") === "short" && (
          <label>
            Ra thứ Bảy *
            <input type="time" required value={s.sat} onChange={(e) => patch({ sat: e.target.value })} />
          </label>
        )}
      </div>
      {s.start && s.end && Number.isFinite(minutes) && (
        <div className="h-stack">
          <b>
            {s.start} – {s.end}
            {s.end < s.start ? " hôm sau" : ""} ·{" "}
            {minutes > 0 ? minutes + " phút làm việc" : "Kiểm tra thời gian nghỉ"}
          </b>
          <div
            style={{ display: "flex", height: 18, gap: 1 }}
            aria-label="Thời gian làm việc trong 24 giờ"
            role="img"
          >
            {Array.from({ length: 96 }, (_, i) => {
              const x = i * 15 + (i * 15 < span.start ? 1440 : 0);
              return (
                <span
                  key={i}
                  style={{
                    flex: 1,
                    background:
                      x >= span.start && x < span.end
                        ? x >= span.lunch && x < span.resume
                          ? "var(--vk-gold)"
                          : s.color || "var(--h-blue)"
                        : "var(--h-line)",
                  }}
                />
              );
            })}
          </div>
          <div className="h-row">
            {["00", "06", "12", "18", "24"].map((t) => (
              <small key={t}>{t}h</small>
            ))}
          </div>
        </div>
      )}
      <div className="hr-fields">
        <label>
          Phút chuẩn
          <input
            type="number"
            min={1}
            max={1440}
            placeholder={minutes > 0 ? String(minutes) : "Tự tính"}
            value={s.standardMinutes ?? ""}
            onChange={(e) => patch({ standardMinutes: e.target.value ? +e.target.value : undefined })}
          />
        </label>
        <label>
          Ngày công
          <input
            type="number"
            min={0.01}
            step="any"
            placeholder="1"
            value={s.dayCredit ?? ""}
            onChange={(e) => patch({ dayCredit: e.target.value ? +e.target.value : undefined })}
          />
        </label>
        {(["lateGrace", "earlyGrace"] as const).map((k) => (
          <label key={k}>
            Dung sai {k === "lateGrace" ? "đi trễ" : "về sớm"} (phút)
            <input
              type="number"
              min={0}
              max={180}
              placeholder="Theo đơn vị"
              value={s[k] ?? ""}
              onChange={(e) => patch({ [k]: e.target.value ? +e.target.value : undefined })}
            />
          </label>
        ))}
      </div>
      <details className="vk-options">
        <summary>Hệ số công, suất ăn và điều động</summary>
        <div className="h-stack">
          <label className="h-check">
            <input
              type="checkbox"
              checked={!!s.rates}
              onChange={(e) => patch({ rates: e.target.checked ? [1, 2, 3] : undefined })}
            />
            Dùng hệ số công riêng của ca
          </label>
          <small>Hệ số theo ngày làm việc thực tế. Không nhân hệ số này vào giờ làm thêm hoặc phép.</small>
          {s.rates && (
            <div className="hr-fields">
              {["Ngày thường", "Ngày nghỉ", "Ngày lễ"].map((label, i) => (
                <label key={label}>
                  {label}
                  <input
                    required
                    type="number"
                    min="0"
                    step="any"
                    value={s.rates![i]}
                    onChange={(e) =>
                      patch({
                        rates: s.rates!.map((x, j) => (i === j ? +e.target.value : x)) as Shift["rates"],
                      })
                    }
                  />
                </label>
              ))}
            </div>
          )}
          <small>
            Suất ăn và công điều động chỉ thống kê riêng. Mức tính theo công thực tế trước hệ số. Suất ăn
            không tính cho ngày công tác hoặc có nghỉ hưởng lương.
          </small>
          {(["meals", "dispatch"] as const).map((kind) => {
            const values = s[kind] ?? [],
              title = kind === "meals" ? "suất ăn" : "công điều động";
            return (
              <div className="h-stack" key={kind}>
                {values.map((r, i) => (
                  <div className="hr-fields" key={i}>
                    {(["from", "to", "value"] as const).map((k) => (
                      <label key={k}>
                        {k === "from" ? "Từ công" : k === "to" ? "Đến công" : "Số " + title}
                        <input
                          required
                          type="number"
                          min="0"
                          step={k === "value" && kind === "meals" ? 1 : "any"}
                          value={r[k]}
                          onChange={(e) =>
                            patch({
                              [kind]: values.map((x, j) => (i === j ? { ...x, [k]: +e.target.value } : x)),
                            })
                          }
                        />
                      </label>
                    ))}
                    <button type="button" onClick={() => patch({ [kind]: values.filter((x, j) => i !== j) })}>
                      Bỏ mức
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => patch({ [kind]: [...values, { from: 0, to: 0, value: 0 }] })}
                >
                  Thêm mức {title}
                </button>
              </div>
            );
          })}
        </div>
      </details>
      {ready && (
        <p className="h-note">
          Từ {stamp(from)} đến hết tháng có {affected.length} người, {affected.reduce((a, b) => a + b, 0)}{" "}
          ngày áp dụng ca. Kỳ đã chốt giữ nguyên.
        </p>
      )}
      {error && (
        <p role="alert" className="h-warn">
          {error}
        </p>
      )}
    </Drawer>
  );
}
