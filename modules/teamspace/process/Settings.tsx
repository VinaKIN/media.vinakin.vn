import { useState } from "react";
import { Frame, Person, useDesk, type Popup } from "./ui";
import { Checks } from "./Inputs";
import {
  byStep,
  field,
  fold,
  modes,
  must,
  options,
  removeStage,
  reverse,
  step,
} from "./logic/board";
import { uid } from "./store";
import { filters } from "./logic/search";
export const lines = (s: string) => [
  ...new Set(
    s
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean),
  ),
];
export function Filter() {
  const { flow, go, query, close } = useDesk();
  const keys = ["term", ...filters];
  const [v, set] = useState(() =>
    Object.fromEntries(keys.map((k) => [k, query.get(k) || ""])),
  );
  function attrs(k: string) {
    return {
      value: v[k],
      onChange: (e: { target: { value: string } }) =>
        set({ ...v, [k]: e.target.value }),
    };
  }
  const control = (
    name: string,
    k: string,
    items = Object.fromEntries(flow.stages.map((s) => [s.id, s.name])),
  ) => (
    <label>
      {name}
      <select {...attrs(k)}>
        <option value="">Tất cả</option>
        {Object.entries(items).map(([a, b]) => (
          <option key={a} value={a}>
            {b}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <Frame
      title="Bộ lọc"
      onSave={() => {
        go({ ...v, job: "" });
        close();
      }}
      extra={
        <button
          type="button"
          onClick={() => set(Object.fromEntries(keys.map((k) => [k, ""])))}
        >
          Đặt lại
        </button>
      }
    >
      <div className="bp-form">
        <label>
          Tên nhiệm vụ
          <input {...attrs("term")} />
        </label>
        <label>
          Mã nhiệm vụ
          <input {...attrs("ids")} placeholder="CT-001, CT-002" />
        </label>
        {control("Giai đoạn", "column")}
        {control("Vai trò", "who", {
          self: "Giao cho tôi",
          by: "Tôi tạo",
          watch: "Tôi theo dõi",
        })}
        {control("Trạng thái", "stateJob", {
          open: "Đang xử lý",
          late: "Quá hạn",
          done: "Hoàn thành",
          failed: "Thất bại",
        })}
        {["made", "assigned"].map((k, i) => (
          <label key={k}>
            {i ? "Đã giao cho" : "Tạo bởi"}
            <Person
              all
              value={v[k] ? Number(v[k]) : -1}
              set={(n) => set({ ...v, [k]: n < 0 ? "" : String(n) })}
            />
          </label>
        ))}
      </div>
      {Object.entries({
        created: "Ngày tạo",
        due: "Hạn giai đoạn",
        end: "Ngày hoàn thành",
        trans: "Ngày chuyển bước",
      }).map(([k, n]) => (
        <div key={k} className="bp-form">
          <label>
            {n} từ
            <input type="date" {...attrs(k + "A")} />
          </label>
          <label>
            Đến
            <input type="date" min={v[k + "A"]} {...attrs(k + "B")} />
          </label>
        </div>
      ))}
      <div className="bp-form">
        {control("Chuyển từ", "fromStep")}
        {control("Chuyển đến", "toStep")}
      </div>
    </Frame>
  );
}
export function FieldEditor({ id }: { id?: string }) {
  const { flow, save } = useDesk();
  const [x, set] = useState(
    () => flow.fields.find((v) => v.id === id) || field(uid(), ""),
  );
  const [choices, edit] = useState(x.options.join("\n")),
    [after, pos] = useState(
      flow.fields[(id ? flow.fields.indexOf(x) : flow.fields.length) - 1]?.id ||
        "",
    );
  const fields = flow.fields.filter((t) => t.id !== id);
  return (
    <Frame
      title={id ? "Sửa trường" : "Thêm trường"}
      onSave={() =>
        save("Đã cập nhật trường", (f) => {
          must(
            x.name.trim() && !fields.some((y) => fold(y.name) === fold(x.name)),
            "Tên trường trống hoặc trùng",
          );
          must(
            !x.type.startsWith("Chọn") || lines(choices).length,
            "Cần danh sách lựa chọn",
          );
          must(!x.when || x.equals.trim(), "Nhập giá trị điều kiện");
          must(!x.out || x.step, "Chọn giai đoạn có trường đầu ra");
          let parent = x.when;
          for (let i = 0; parent; i++) {
            must(
              i < fields.length && parent !== x.id,
              "Điều kiện tham chiếu vòng",
            );
            parent = fields.find((y) => y.id === parent)?.when || "";
          }
          f.fields = f.fields.filter((y) => y.id !== id);
          f.fields.splice(f.fields.findIndex((y) => y.id === after) + 1, 0, {
            ...x,
            name: x.name.trim(),
            options: lines(choices),
          });
        })
      }
    >
      <label>
        Tên trường
        <input
          value={x.name}
          onChange={(e) => set({ ...x, name: e.target.value })}
        />
      </label>
      <label>
        Kiểu dữ liệu
        <select
          value={x.type}
          disabled={
            !!id &&
            flow.tasks.some((t) => t.data[x.id] || t.files[x.id]?.length)
          }
          onChange={(e) => set({ ...x, type: e.target.value })}
        >
          {options.map((n, i) => (
            <option key={n} disabled={i >= 14} value={n}>
              {n}
              {i >= 14 ? " · Chưa hỗ trợ" : ""}
            </option>
          ))}
        </select>
      </label>
      {x.type.startsWith("Chọn") && (
        <label>
          Lựa chọn · Mỗi dòng một giá trị
          <textarea value={choices} onChange={(e) => edit(e.target.value)} />
        </label>
      )}
      <label>
        Giải thích
        <input
          value={x.hint}
          onChange={(e) => set({ ...x, hint: e.target.value })}
        />
      </label>
      <label>
        Giai đoạn
        <select
          value={x.step}
          onChange={(e) =>
            set({ ...x, step: e.target.value, out: !!e.target.value && x.out })
          }
        >
          <option value="">Khi nhập mới</option>
          {flow.stages.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          checked={x.required}
          onChange={(e) => set({ ...x, required: e.target.checked })}
        />
        Bắt buộc
      </label>
      {x.step && (
        <label>
          <input
            type="checkbox"
            checked={x.out}
            onChange={(e) => set({ ...x, out: e.target.checked })}
          />
          Đầu ra khi chuyển bước
        </label>
      )}
      <label>
        Đặt sau
        <select value={after} onChange={(e) => pos(e.target.value)}>
          <option value="">Đầu danh sách</option>
          {fields.map((y) => (
            <option key={y.id} value={y.id}>
              {y.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Chỉ hiển thị khi
        <select
          value={x.when}
          onChange={(e) => set({ ...x, when: e.target.value })}
        >
          <option value="">Luôn hiện</option>
          {fields.map((y) => (
            <option key={y.id} value={y.id}>
              {y.name}
            </option>
          ))}
        </select>
      </label>
      {x.when && (
        <label>
          Bằng
          <input
            value={x.equals}
            onChange={(e) => set({ ...x, equals: e.target.value })}
          />
        </label>
      )}
    </Frame>
  );
}
export function Stage({ popup }: { popup: Popup }) {
  const { flow, save } = useDesk();
  const { id, type } = popup,
    add = ["before", "after", "add"].includes(type);
  const [s, set] = useState(() => (add ? step(uid(), "") : byStep(flow, id!)));
  const [todo, edit] = useState(s.defaults.join("\n"));
  const i = flow.stages.findIndex((current) => current.id === id),
    before = flow.stages.slice(0, i);
  if (type === "removeStep")
    return (
      <Frame
        title="Xóa giai đoạn"
        onSave={() => save("Đã xóa " + s.name, (f) => removeStage(f, s.id))}
        submit="Xóa"
      >
        <p>{s.name} · Chỉ xóa bước trống không có dữ liệu liên kết.</p>
      </Frame>
    );
  const basic = add || type === "stage",
    rules = type === "stageRules";
  return (
    <Frame
      title={add ? "Thêm giai đoạn" : s.name}
      onSave={() =>
        save((add ? "Đã thêm " : "Đã sửa ") + s.name, (f) => {
          must(
            s.team.length && s.hours >= 0 && s.hours <= 87600,
            "Kiểm tra nhóm và thời hạn",
          );
          must(
            s.rules.every(
              (r) => r.field && r.value && s.team.includes(r.owner),
            ),
            "Kiểm tra điều kiện phân công",
          );
          must(
            s.back !== reverse[2] || s.allowed.length,
            "Chọn bước được kéo ngược",
          );
          const at =
            type === "add"
              ? f.stages.length - 2
              : add
                ? f.stages.findIndex((t) => t.id === id) +
                  (type === "after" ? 1 : 0)
                : i;
          f.stages.splice(at, add ? 0 : 1, { ...s, defaults: lines(todo) });
        })
      }
    >
      {basic && (
        <>
          <label>
            Tên giai đoạn
            <input
              value={s.name}
              onChange={(e) => set({ ...s, name: e.target.value })}
            />
          </label>
          <label>
            Thời hạn (giờ)
            <input
              type="number"
              min="0"
              step="0.25"
              value={s.hours}
              onChange={(e) => set({ ...s, hours: +e.target.value })}
            />
          </label>
          <label>
            Phân công
            <select
              value={s.mode}
              onChange={(e) => set({ ...s, mode: e.target.value })}
            >
              {modes.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          <h3>Thành viên</h3>
          <Checks ids={s.team} set={(team) => set({ ...s, team })} />
        </>
      )}
      {(basic || rules) && (
        <>
          {(
            [
              ["skipSun", "Bỏ qua Chủ nhật"],
              ["required", "Hoàn thành công việc trước khi chuyển"],
              ["keep", "Giữ người xử lý cũ làm người theo dõi"],
            ] as const
          ).map(([k, label]) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={s[k]}
                onChange={(e) => set({ ...s, [k]: e.target.checked })}
              />
              {label}
            </label>
          ))}
        </>
      )}
      {rules && (
        <>
          <h3>Điều kiện giao việc theo thứ tự ưu tiên</h3>
          {s.rules.map((r, i) => {
            const change = (patch: Partial<typeof r>) =>
              set({
                ...s,
                rules: s.rules.map((v, k) =>
                  i === k ? { ...v, ...patch } : v,
                ),
              });
            return (
              <div className="bp-form" key={i}>
                <select
                  value={r.field}
                  onChange={(e) => change({ field: e.target.value })}
                >
                  <option value="">Chọn trường</option>
                  {flow.fields.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
                <input
                  placeholder="Bằng"
                  value={r.value}
                  onChange={(e) => change({ value: e.target.value })}
                />
                <Person
                  value={r.owner}
                  ids={s.team}
                  set={(owner) => change({ owner })}
                />
                <button
                  type="button"
                  onClick={() =>
                    set({ ...s, rules: s.rules.filter((t) => t !== r) })
                  }
                >
                  Bỏ điều kiện
                </button>
              </div>
            );
          })}
          <button
            type="button"
            onClick={() =>
              set({
                ...s,
                rules: [...s.rules, { field: "", value: "", owner: -1 }],
              })
            }
          >
            Thêm điều kiện
          </button>
        </>
      )}
      {type === "reverse" && (
        <>
          <label>
            Cho phép kéo ngược
            <select
              value={s.back}
              onChange={(e) => set({ ...s, back: e.target.value })}
            >
              {reverse.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          {s.back === reverse[2] &&
            before.map((t) => (
              <label key={t.id}>
                <input
                  type="checkbox"
                  checked={s.allowed.includes(t.id)}
                  onChange={(e) =>
                    set({
                      ...s,
                      allowed: e.target.checked
                        ? [...s.allowed, t.id]
                        : s.allowed.filter((n) => n !== t.id),
                    })
                  }
                />
                {t.name}
              </label>
            ))}
        </>
      )}
      {type === "defaults" && (
        <label>
          Công việc tạo sẵn · Mỗi dòng một việc
          <textarea
            rows={6}
            value={todo}
            onChange={(e) => edit(e.target.value)}
          />
        </label>
      )}
      {type === "guide" && (
        <label>
          Hướng dẫn hoàn thành
          <textarea
            rows={6}
            value={s.how}
            onChange={(e) => set({ ...s, how: e.target.value })}
          />
        </label>
      )}
    </Frame>
  );
}
