import { useState, useRef } from "react";
import {
  CalendarRange,
  GripVertical,
  ArrowRight,
  LibraryBig,
  Layers3,
  ChartNoAxesCombined,
  ShieldCheck,
} from "lucide-react";
import { type Desk, number, amount } from "./Review";
import {
  actual,
  directorRole,
  canSee,
  people,
  score,
  measured,
  type Goal,
  type Action,
} from "./logic/model";
import {
  type Period,
  demoPeriod,
  type Rule,
  periodOf,
  first,
  pace,
  dimensions,
  catalog,
  allocate,
  endDate,
  evaluateRule,
  modes,
  ruleOf,
} from "./logic/performance";
export const teams = [...new Set(catalog.map((t) => String(t[0])))];
export const groupName = (g: Goal) =>
  g.scope ||
  (g.axis === "Cá nhân"
    ? people[g.owner].name
    : g.axis === "Công ty"
      ? "VinaKIN"
      : people[g.owner].team);
export const findAreas = (g: Goal) => [people[g.owner].team, ...g.partners];
export const period = (d: Desk) => periodOf(d.m, d.q.get("period"));
export const when = (date: string) => date.split("-").reverse().join("/");
export const cycleGoals = (d: Desk) =>
  d.m.goals.filter((x) => x.cycle === period(d).id);
export const summary = (r: Rule) =>
  r.mode +
  " · " +
  number(r.target) +
  " × " +
  r.weight +
  " điểm · " +
  r.threshold +
  "% " +
  r.expression;
export function hint(e: unknown) {
  return e instanceof Error && e.name === "Error"
    ? e.message
    : "Kiểm tra các trường bắt buộc.";
}
export function CreateFields({ d }: { d: Desk }) {
  const p = period(d);
  const [template, setTemplate] = useState(""),
    [value, set] = useState("10"),
    [axis, level] = useState("Cá nhân");
  const tpl = template ? catalog[Number(template)] : undefined;
  return (
    <>
      <label>
        Thư viện KPI theo chức danh
        <select
          name="template"
          value={template}
          onChange={(e) => {
            setTemplate(e.target.value);
            set(e.target.value ? "" : "10");
          }}
        >
          <option value="">Tự nhập chỉ tiêu</option>
          {teams.map((t) => (
            <optgroup label={t} key={t}>
              {catalog.map(
                (c, i) =>
                  c[0] === t && (
                    <option value={i} key={i}>
                      {c[1]} · {c[2]}
                    </option>
                  ),
              )}
            </optgroup>
          ))}
        </select>
      </label>
      <div key={template} className="gx-stack">
        <label>
          Tên chỉ tiêu
          <input
            name="title"
            required
            maxLength={120}
            defaultValue={tpl?.[2] || ""}
          />
        </label>
        <div className="gx-fields">
          <label>
            Đơn vị
            <input
              name="unit"
              required
              maxLength={24}
              defaultValue={tpl?.[3] || ""}
              placeholder="hồ sơ, công trình…"
            />
          </label>
          <label>
            Hướng đo
            <select name="direction" defaultValue={tpl?.[4] || "Thuận"}>
              <option>Thuận</option>
              <option>Nghịch</option>
            </select>
          </label>
        </div>
        <label>
          Nguồn đối chiếu mẫu
          <input
            name="source"
            maxLength={120}
            defaultValue={tpl?.[5] || ""}
            placeholder="Nhập tay hoặc mã nguồn đối chiếu"
          />
        </label>
      </div>
      <div className="gx-fields">
        <label>
          Cấp giao chỉ tiêu
          <select
            name="axis"
            value={axis}
            onChange={(e) => level(e.target.value)}
          >
            {dimensions.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Tên phạm vi
          <input
            name="scope"
            key={axis}
            maxLength={45}
            placeholder="Theo người phụ trách"
            required={axis !== "Cá nhân"}
            defaultValue={axis === "Công ty" ? "VinaKIN" : ""}
            list="gx-scope"
          />
        </label>
      </div>
      <datalist id="gx-scope">
        {[
          ...teams,
          "Hà Nội",
          "Đà Nẵng",
          "Hồ Chí Minh",
          "CMECH",
          "CIVRO",
          "Romadio",
          "Ponzio",
        ].map((x) => (
          <option key={x}>{x}</option>
        ))}
      </datalist>
      <div className="gx-fields">
        <label>
          Chỉ tiêu kỳ
          <input
            type="number"
            name="target"
            min={1}
            max={1e12}
            value={value}
            required
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <label>
          Mốc đến {when(p.asOf)}
          <input
            type="number"
            name="milestone"
            key={value}
            min={0}
            max={Number(value)}
            required
            defaultValue={Math.round(Number(value) * pace(p))}
          />
        </label>
      </div>
      <small>
        KPI nghịch có giới hạn bằng đích. Số đo thấp hơn hoặc bằng giới hạn đạt
        100%. Trọng số và đích là số mẫu để thử.
      </small>
    </>
  );
}
export function Builder({
  d,
  g,
  dirty,
}: {
  d: Desk;
  g: Goal;
  dirty: () => void;
}) {
  const p = period(d),
    r = ruleOf(d.m, g);
  const newest = d.m.proposals.find((x) => x.goal === g.id);
  const draft =
    newest?.user === d.user && newest.state === "Nháp" ? newest : undefined;
  const [rule, update] = useState(draft?.after || r);
  const [test, simulate] = useState(actual(d.m, g));
  const input = useRef<HTMLTextAreaElement>(null);
  const pending = d.m.proposals.find(
    (x) => x.goal === g.id && ["Chờ duyệt", "Đã duyệt"].includes(x.state),
  );
  if (pending)
    return (
      <p>
        {pending.id} · {pending.state} · {when(pending.active)}. Mở Thiết lập để
        đối chiếu phiên bản.
      </p>
    );
  function patch(x: Partial<Rule>) {
    update({ ...rule, ...x });
    dirty();
  }
  function insert(token: string) {
    const node = input.current;
    const index = node?.selectionStart ?? rule.expression.length;
    const expr =
      rule.expression.slice(0, index) +
      token +
      rule.expression.slice(node?.selectionEnd ?? index);
    patch({ expression: expr });
    requestAnimationFrame(() => {
      node?.focus();
      node?.setSelectionRange(index + token.length, index + token.length);
    });
  }
  let preview = "",
    error = "";
  try {
    const s = evaluateRule(
      rule,
      test,
      Math.round((g.milestone * rule.target) / g.target),
    );
    preview = s + "% · " + number(Math.round(s * rule.weight) / 100) + " điểm";
  } catch (e) {
    error = hint(e);
  }
  return (
    <>
      <h3>Quy tắc đang dùng</h3>
      <p>{summary(r)}</p>
      {draft && <small>Đã mở nháp {draft.id}. Dữ liệu gốc chưa đổi.</small>}
      <div className="gx-fields">
        {(
          [
            ["target", "Đích kỳ", 1e12],
            ["weight", "Trọng số", 100],
            ["threshold", "Cảnh báo (%)", 200],
          ] as const
        ).map(([k, t, max]) => (
          <label key={k}>
            {t}
            <input
              name={k}
              type="number"
              required
              max={max}
              min={1}
              value={rule[k] || ""}
              onChange={(e) => patch({ [k]: Number(e.target.value) })}
            />
          </label>
        ))}
        <label>
          Hiệu lực từ
          <input
            name="effective"
            type="date"
            min={p.asOf}
            max={p.end}
            required
            defaultValue={
              draft && draft.active >= p.asOf ? draft.active : p.asOf
            }
          />
        </label>
      </div>
      <label>
        Cách tính
        <select
          name="method"
          value={rule.mode}
          onChange={(e) =>
            patch({
              mode: e.target.value as Rule["mode"],
              expression:
                e.target.value === "Công thức"
                  ? "X / T * 100"
                  : e.target.value === "Theo bậc"
                    ? "0:0;80:70;100:100"
                    : "",
            })
          }
        >
          {modes.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      {rule.mode === "Công thức" && (
        <>
          <small>
            Kéo vào ô hoặc bấm để chèn. X là thực tế, T là đích, W là trọng số,
            M là mốc. Biểu thức trả về % trước khi nhân trọng số.
          </small>
          <div className="kg-tools">
            {[
              "X",
              "T",
              "W",
              "M",
              "+",
              "-",
              "*",
              "/",
              "(",
              ")",
              "100",
              "MIN(",
              "MAX(",
              ", ",
            ].map((v) => (
              <button
                className="kg-btn"
                type="button"
                draggable
                key={v}
                onDragStart={(e) => e.dataTransfer.setData("text/plain", v)}
                onClick={() => insert(v)}
              >
                <GripVertical />
                {v}
              </button>
            ))}
          </div>
        </>
      )}
      {["Công thức", "Theo bậc"].includes(rule.mode) ? (
        <label>
          {rule.mode === "Công thức"
            ? "Công thức nâng cao"
            : "Bậc % đạt và % điểm · ví dụ 0:0;80:70;100:100"}
          <textarea
            name="expr"
            ref={input}
            rows={2}
            required
            maxLength={220}
            value={rule.expression}
            onChange={(e) => patch({ expression: e.target.value })}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              insert(e.dataTransfer.getData("text/plain"));
            }}
          />
        </label>
      ) : (
        <p>
          {rule.mode === "Nghịch"
            ? "T / MAX(X,T) × 100. Thấp hơn tốt hơn."
            : "X / T × 100. Cao hơn tốt hơn."}
        </p>
      )}
      <div className="kg-scenario">
        <label>
          Thử giá trị
          <input
            type="number"
            min={0}
            value={test}
            onChange={(e) => simulate(Number(e.target.value))}
          />
        </label>
        <b aria-live="polite">{error || preview}</b>
      </div>
      <label>
        Lý do lưu phiên bản
        <textarea
          name="reason"
          rows={2}
          required
          maxLength={500}
          defaultValue={draft?.reason}
        />
      </label>
      <div className="gx-actions">
        <button
          className="kg-btn"
          type="submit"
          value="draft"
          disabled={!!error}
        >
          Lưu nháp
        </button>
        <button
          className="kg-btn kg-mainbtn"
          type="submit"
          value="submit"
          disabled={!!error}
        >
          Gửi duyệt
        </button>
      </div>
    </>
  );
}
export function Distribution({
  d,
  g,
  dirty,
}: {
  d: Desk;
  g: Goal;
  dirty: () => void;
}) {
  const options = people
    .map((p, i) => ({ ...p, i }))
    .filter((p) => canSee(d.user, p.i));
  const [axis, set] = useState("Cá nhân"),
    [rows, edit] = useState(
      options
        .slice(0, 2)
        .map((p) => ({ owner: p.i, scope: p.name, ratio: 50 })),
    );
  function change(i: number, item: Partial<(typeof rows)[number]>) {
    dirty();
    edit(rows.map((r, k) => (k === i ? { ...r, ...item } : r)));
  }
  let dist: number[] = [],
    error = "";
  try {
    dist = allocate(
      g.target,
      rows.map((r) => r.ratio),
    );
  } catch (e) {
    error = hint(e);
  }
  const spread = () => {
    const n = rows.length;
    edit(
      rows.map((r, i) => ({
        ...r,
        ratio: Math.floor(100 / n) + (i < 100 % n ? 1 : 0),
      })),
    );
    dirty();
  };
  return (
    <>
      <p>
        Chia {amount(g.target, g.unit)} theo một chiều. Kết quả cấp trên sẽ lấy
        tổng các phần.
      </p>
      <label>
        Phân bổ theo
        <select
          name="allocAxis"
          value={axis}
          onChange={(e) => {
            const v = e.target.value;
            set(v);
            edit(
              rows.map((r) => ({
                ...r,
                scope: v === "Cá nhân" ? people[r.owner].name : "",
              })),
            );
          }}
        >
          {dimensions.slice(1).map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      {rows.map((r, i) => (
        <section key={i} className="kg-card">
          <div className="gx-fields">
            <label>
              {axis}
              <input
                name="allocScope"
                required
                maxLength={40}
                value={r.scope}
                readOnly={axis === "Cá nhân"}
                onChange={(e) => change(i, { scope: e.target.value })}
              />
            </label>
            <label>
              Người nhận
              <select
                name="allocOwner"
                value={r.owner}
                onChange={(e) =>
                  change(i, {
                    owner: +e.target.value,
                    ...(axis === "Cá nhân"
                      ? { scope: people[+e.target.value].name }
                      : {}),
                  })
                }
              >
                {options.map((p) => (
                  <option key={p.i} value={p.i}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Tỷ lệ (%)
              <input
                name="ratio"
                type="number"
                min={1}
                max={100}
                value={r.ratio || ""}
                required
                onChange={(e) => change(i, { ratio: +e.target.value })}
              />
            </label>
            <p>{dist[i] ? amount(dist[i], g.unit) : "—"}</p>
          </div>
          <button
            className="kg-link"
            type="button"
            disabled={rows.length <= 2}
            onClick={() => {
              dirty();
              edit(rows.filter((_, j) => j !== i));
            }}
          >
            Bỏ phần
          </button>
        </section>
      ))}
      <div className="kg-tools">
        <button
          type="button"
          className="kg-btn"
          disabled={rows.length >= 20}
          onClick={() => {
            const p =
              options.find((o) => rows.every((r) => r.owner !== o.i)) ||
              options[0];
            dirty();
            edit([
              ...rows,
              { owner: p.i, scope: axis === "Cá nhân" ? p.name : "", ratio: 0 },
            ]);
          }}
        >
          Thêm phần
        </button>
        <button type="button" className="kg-btn" onClick={spread}>
          Chia đều
        </button>
      </div>
      <p>
        {error ||
          "Tổng phân bổ · " +
            amount(
              dist.reduce((a, b) => a + b, 0),
              g.unit,
            )}
      </p>
      <button className="kg-btn kg-mainbtn" type="submit" disabled={!!error}>
        Xác nhận phân bổ
      </button>
    </>
  );
}
export function Relations({ d, g }: { d: Desk; g: Goal }) {
  return (
    <>
      <label>
        Chiều quản trị
        <select name="axis" defaultValue={g.axis}>
          {dimensions.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <label>
        Tên phạm vi
        <input
          name="scope"
          maxLength={45}
          defaultValue={groupName(g)}
          required
        />
      </label>
      <h3>Đơn vị phối hợp</h3>
      <div className="gx-fields">
        {teams
          .filter((x) => x !== people[g.owner].team)
          .map((x) => (
            <label key={x} className="kg-check">
              <input
                name="partner"
                type="checkbox"
                value={x}
                defaultChecked={g.partners.includes(x)}
              />
              {x}
            </label>
          ))}
      </div>
      <p>
        {people[g.owner].name} chịu trách nhiệm chính. Các đơn vị phối hợp không
        nhận điểm trùng hoặc quyền sửa.
      </p>
      <h3>Phải hoàn thành trước</h3>
      {cycleGoals(d)
        .filter((x) => x.id !== g.id && canSee(d.user, x.owner))
        .map((x) => (
          <label key={x.id} className="kg-check">
            <input
              name="dependency"
              type="checkbox"
              value={x.id}
              defaultChecked={g.requires.includes(x.id)}
            />
            {x.title} · {score(d.m, x)}%
          </label>
        ))}
      <button className="kg-btn kg-mainbtn" type="submit">
        Lưu phối hợp
      </button>
    </>
  );
}
export function CycleForm({ d }: { d: Desk }) {
  const p = period(d),
    [kind, choose] = useState<Period["kind"]>("Tháng");
  const [start, set] = useState(
    new Date(Date.parse(p.end) + 86400000).toISOString().slice(0, 10),
  );
  const end = endDate(kind, start);
  return (
    <>
      <label>
        Tên chu kỳ
        <input
          name="name"
          required
          maxLength={80}
          placeholder="Ví dụ Quý I/2027"
        />
      </label>
      <label>
        Độ dài
        <select
          name="kind"
          value={kind}
          onChange={(e) => choose(e.target.value as Period["kind"])}
        >
          {["Tuần", "Tháng", "Quý", "Năm", "Tùy chỉnh"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <div className="gx-fields">
        <label>
          Bắt đầu
          <input
            type="date"
            required
            name="start"
            value={start}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <label>
          Kết thúc
          <input
            type="date"
            name="end"
            min={start}
            key={start + kind}
            readOnly={kind !== "Tùy chỉnh"}
            required
            defaultValue={end}
          />
        </label>
      </div>
      <label>
        Ngày đối chiếu mẫu
        <input
          type="date"
          name="asOf"
          required
          min={start}
          key={start}
          defaultValue={start}
        />
      </label>
      <label>
        Sao chép cấu trúc
        <select name="copy">
          <option value="">Tạo kỳ trống</option>
          {d.m.periods.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </label>
      <p>
        Chỉ kế thừa chỉ tiêu, quy tắc đang áp dụng, quan hệ và mục tiêu con
        trong phạm vi. Số liệu và phiếu kỳ cũ được giữ riêng.
      </p>
      <button className="kg-btn kg-mainbtn" type="submit">
        Tạo chu kỳ
      </button>
    </>
  );
}
export const specialTitles: Record<string, string> = {
  cycles: "Thêm chu kỳ",
  freeze: "Chốt kỳ KPI",
  advance: "Ngày đối chiếu",
  access: "Phạm vi báo cáo",
  sign: "Đối chiếu phiên bản",
  grid: "Cập nhật hàng loạt",
  relocate: "Xác nhận chuyển nhánh",
};
export function Special({
  d,
  view,
  mode,
}: {
  d: Desk;
  view: string;
  mode: string;
}) {
  const p = period(d),
    { m, user } = d;
  if (view === "cycles") return <CycleForm d={d} />;
  if (view === "grid") return <Batch d={d} ids={mode.split(",")} />;
  if (view === "relocate") {
    const [id, parent] = mode.split(","),
      gs = cycleGoals(d).filter((g) => canSee(user, g.owner));
    return (
      <>
        <p>
          Chuyển {gs.find((g) => g.id === id)?.title} vào{" "}
          {gs.find((g) => g.id === parent)?.title || "cấp cao nhất"}. Điểm tổng
          chỉ tính các mục tiêu cuối nhánh. Dữ liệu gốc của các mục tiêu được
          giữ lại.
        </p>
        <button className="kg-btn kg-mainbtn">Xác nhận chuyển</button>
      </>
    );
  }
  if (!directorRole(user)) return <p>Cần vai trò Giám đốc.</p>;
  if (view === "access")
    return (
      <>
        <p>
          Quyền xem toàn bộ kết quả trong bản thử. Hai vai trò này chỉ đọc và
          đối soát. Người trực tiếp quản lý vẫn chịu trách nhiệm phê duyệt.
        </p>
        {(["Nhân sự", "Kế toán"] as const).map((x) => (
          <label key={x} className="kg-check">
            <input
              name="auditor"
              type="checkbox"
              value={x}
              defaultChecked={m.access.includes(x)}
            />
            {x}
          </label>
        ))}
        <button className="kg-btn kg-mainbtn">Lưu quyền xem</button>
      </>
    );
  if (view === "advance")
    return (
      <>
        <label>
          Ngày mới trong {p.name}
          <input type="date" name="date" min={p.asOf} max={p.end} required />
        </label>
        <p>
          Chỉ tiến về phía trước. Tính lại mốc tuyến tính cho các chỉ tiêu mở và
          áp dụng công thức đã duyệt đến hạn.
        </p>
        <button className="kg-btn kg-mainbtn">Cập nhật mốc</button>
      </>
    );
  if (view === "freeze")
    return (
      <>
        <p>
          Khóa {p.name} và lưu bản chốt. Sau bước này chỉ được ghi nhận điều
          chỉnh riêng.
        </p>
        <label>
          Lý do chốt
          <textarea required name="reason" maxLength={500} />
        </label>
        <button className="kg-btn kg-mainbtn">Chốt kỳ</button>
      </>
    );
  const x = m.proposals.find((r) => r.id === mode);
  if (!x || x.state !== "Chờ duyệt") return <p>Không có yêu cầu chờ duyệt.</p>;
  return (
    <>
      <h3>{m.goals.find((g) => g.id === x.goal)?.title}</h3>
      <p>
        {people[x.user].name} · {x.reason}
      </p>
      <p>Đang dùng · {summary(x.before)}</p>
      <div className="kg-scenario">
        Đề xuất · {summary(x.after)}
        <p>Từ {when(x.active)}</p>
      </div>
      <label>
        Ý kiến phê duyệt
        <textarea required name="reason" maxLength={400} />
      </label>
      <div className="gx-actions">
        <button type="submit" className="kg-btn" value="reject">
          Từ chối
        </button>
        <button type="submit" className="kg-btn kg-mainbtn" value="approve">
          Duyệt phiên bản
        </button>
      </div>
    </>
  );
}

function Batch({ d, ids }: { d: Desk; ids: string[] }) {
  const gs = ids
    .map((id) =>
      cycleGoals(d).find(
        (g) => g.id === id && canSee(d.user, g.owner) && !g.locked && !g.split,
      ),
    )
    .filter((g): g is Goal => !!g);
  const [values, set] = useState(gs.map((g) => [String(g.base), ""]));
  const invalid = values.some(
    ([n, r], i) =>
      !/^\d+$/.test(n) ||
      !r.trim() ||
      (+n === gs[i].base && measured(d.m, gs[i])) ||
      (+n < gs[i].base && gs[i].mode !== "Nghịch"),
  );
  return (
    <>
      <p>
        Dán 2 cột từ Excel theo thứ tự bên dưới, mỗi dòng gồm lũy kế nhập tay và
        minh chứng. Giữ nguyên phần cộng từ Workflow.
      </p>
      {gs.map((g, i) => (
        <div key={g.id} className="gx-stack">
          <b>
            {g.title} · {number(g.base)} {g.unit}
          </b>
          <div className="gx-fields">
            {["value", "proof"].map((k, j) => (
              <input
                key={k}
                aria-label={(j ? "Minh chứng " : "Lũy kế ") + g.id}
                name={k}
                value={values[i][j]}
                maxLength={j ? 500 : 15}
                required
                placeholder={j ? "Minh chứng" : "Lũy kế"}
                onChange={(e) =>
                  set(
                    values.map((v, n) =>
                      n === i
                        ? v.map((a, b) => (b === j ? e.target.value : a))
                        : v,
                    ),
                  )
                }
                onPaste={(e) => {
                  const s = e.clipboardData.getData("text");
                  if (!s.match(/[\t\n]/)) return;
                  e.preventDefault();
                  const data = s
                    .trimEnd()
                    .split(/\r?\n/)
                    .map((l) => l.split("\t"));
                  if (
                    data.length > gs.length - i ||
                    data.some((row) => row.length + j > 2)
                  ) {
                    e.currentTarget.setCustomValidity(
                      "Số dòng hoặc cột vượt vùng đã chọn.",
                    );
                    e.currentTarget.reportValidity();
                    e.currentTarget.setCustomValidity("");
                    return;
                  }
                  set(
                    values.map((v, n) =>
                      v.map((a, b) => data[n - i]?.[b - j] ?? a),
                    ),
                  );
                  e.currentTarget.dispatchEvent(
                    new Event("input", { bubbles: true }),
                  );
                }}
              />
            ))}
          </div>
        </div>
      ))}
      <small>
        {invalid
          ? "Kiểm tra minh chứng, giá trị trống, trùng hoặc giảm."
          : "Đã kiểm tra " + gs.length + " dòng. Lưu tất cả cùng lúc."}
      </small>
      <button
        type="submit"
        className="kg-btn kg-mainbtn"
        disabled={invalid || !gs.length}
      >
        Xác nhận cập nhật {gs.length} dòng
      </button>
    </>
  );
}
export function formAction(
  d: Desk,
  form: FormData,
  view: string,
  mode: string,
  tab: string,
  button: string,
  g?: Goal,
): Action | undefined {
  const v = (s: string) => String(form.get(s) || "").trim(),
    n = (s: string) => Number(v(s)),
    all = (s: string) => form.getAll(s).map((x) => String(x).trim());
  const p = period(d),
    reason = v("reason");
  if (view === "cycles")
    return {
      kind: "period",
      value: {
        name: v("name"),
        id: "P-" + (d.m.version + 1),
        kind: v("kind") as Period["kind"],
        start: v("start"),
        end: v("end"),
        asOf: v("asOf"),
        locked: false,
      },
      copy: v("copy"),
    };
  if (view === "advance") return { kind: "advance", id: p.id, date: v("date") };
  if (view === "access")
    return { kind: "access", value: all("auditor") as Desk["m"]["access"] };
  if (view === "freeze") return { kind: "freeze", id: p.id, reason };
  if (view === "sign")
    return { kind: "sign", id: mode, reason, approve: button === "approve" };
  if (view === "grid")
    return {
      kind: "sheet",
      rows: mode.split(",").map((id, i) => ({
        id,
        reason: all("proof")[i],
        value: Number(all("value")[i]),
      })),
    };
  if (view === "relocate")
    return {
      kind: "link",
      id: mode.split(",")[0],
      parent: mode.split(",")[1] || "",
    };
  if (!g) return;
  const id = g.id;
  if (tab === "rule")
    return {
      kind: "proposal",
      id,
      reason,
      date: v("effective"),
      draft: button === "draft",
      rule: {
        mode: v("method") as Rule["mode"],
        weight: n("weight"),
        target: n("target"),
        threshold: n("threshold"),
        expression: v("expr"),
      },
    };
  if (tab === "allocate")
    return {
      kind: "allocate",
      id,
      rows: all("ratio").map((v, i) => ({
        owner: Number(all("allocOwner")[i]),
        ratio: Number(v),
        axis: String(form.get("allocAxis")) as Goal["axis"],
        scope: all("allocScope")[i],
      })),
    };
  if (tab === "scope")
    return {
      kind: "scope",
      id,
      axis: v("axis") as Goal["axis"],
      scope: v("scope"),
      partners: all("partner"),
      requires: all("dependency"),
    };
  if (tab === "self" || tab === "comment") return { kind: tab, id, reason };
  if (tab === "krAdd") return { kind: "krAdd", id, value: reason };
  if (tab === "correct")
    return { kind: "correct", id, reason, delta: n("delta") };
  if (tab === "remedy")
    return {
      kind: "remedy",
      id,
      title: v("title"),
      reason,
      owner: n("owner"),
      due: n("due"),
    };
}
export function Settings({ d, all }: { d: Desk; all: Goal[] }) {
  const { m, user, open } = d,
    p = period(d),
    director = directorRole(user);
  const proposals = m.proposals.filter(
    (x) =>
      all.some((g) => g.id === x.goal) &&
      (x.state !== "Nháp" || x.user === user),
  );
  const freeze = m.freezes.find((x) => x.cycle === p.id);
  return (
    <div className="gx-settings">
      <div className="gx-stack">
        <section className="kg-card">
          <div className="kg-row">
            <h2>
              <CalendarRange /> Chu kỳ mục tiêu
            </h2>
            <button className="kg-btn" onClick={() => open("cycles")}>
              Thêm chu kỳ
            </button>
          </div>
          {director && !m.periods.some((x) => x.id === demoPeriod) && (
            <button
              className="kg-link"
              onClick={() => {
                if (d.send({ kind: "example" }))
                  d.go({
                    period: demoPeriod,
                    page: "reports",
                    filter: "",
                    owner: "",
                    area: "",
                    term: "",
                    face: "",
                    isolate: "",
                    pg: "",
                  });
              }}
            >
              Thử 6 phạm vi và đơn hàng mẫu <ArrowRight />
            </button>
          )}
          {m.periods.map((x) => (
            <button
              key={x.id}
              className="kg-line"
              onClick={() =>
                d.go({ period: x.id, filter: "", owner: "", pg: "", pick: "" })
              }
            >
              <span>
                <b>{x.name}</b>
                <br />
                <small>
                  {when(x.start)} – {when(x.end)}
                </small>
              </span>
              <mark>
                {x.locked ? "Đã khóa" : x.id === p.id ? "Đang xem" : "Mở"}
              </mark>
            </button>
          ))}
          <p>
            Mốc {when(p.asOf)} · {all.filter((x) => x.locked).length}/
            {all.length} chỉ tiêu đã khóa trong phạm vi.
          </p>
          {director && !p.locked && (
            <div className="kg-tools">
              <button className="kg-btn" onClick={() => open("advance")}>
                Đổi mốc
              </button>
              <button className="kg-btn" onClick={() => open("freeze")}>
                Chốt kỳ KPI
              </button>
            </div>
          )}
          {freeze && (
            <details>
              <summary>Bản chốt · {freeze.reason}</summary>
              {freeze.rows
                .filter((r) => all.some((g) => g.id === r.id))
                .map((r) => (
                  <p key={r.id}>
                    {r.id} · {number(r.value)} · {r.score}% · {summary(r.rule)}
                  </p>
                ))}
            </details>
          )}
        </section>
        <section className="kg-card">
          <h2>
            <ShieldCheck /> Liên kết và quyền xem
          </h2>
          <p>
            Workflow ·{" "}
            {m.connect && m.auto
              ? "Tự động sau nghiệm thu"
              : "Không cộng tự động"}{" "}
            · {first.name}
          </p>
          <button className="kg-btn" onClick={() => open("settings")}>
            Cài đặt liên kết
          </button>
          <p>
            Giám đốc duyệt công thức, quản lý điều phối nhóm, nhân viên cập nhật
            chỉ tiêu của mình.
          </p>
          <p>Đọc báo cáo toàn công ty · {m.access.join(", ") || "Chưa cấp"}</p>
          {director && (
            <button className="kg-btn" onClick={() => open("access")}>
              Phân quyền báo cáo
            </button>
          )}
        </section>
        <section className="kg-card">
          <h2>
            <LibraryBig /> Thư viện KPI
          </h2>
          <p>{catalog.length} mẫu theo bộ phận và chức danh</p>
          <button
            className="kg-link"
            disabled={p.locked}
            onClick={() => open("new", "goal")}
          >
            Chọn mẫu khi thêm mục tiêu <ArrowRight />
          </button>
        </section>
      </div>
      <div className="gx-stack">
        <section className="kg-card">
          <h2>
            <Layers3 /> Duyệt và đối chiếu phiên bản
          </h2>
          {!proposals.length && (
            <p>Chọn Quy tắc ở chỉ tiêu bên dưới để lập phiên bản.</p>
          )}
          {proposals.map((r) => (
            <div key={r.id} className="gx-rule">
              <div className="kg-row">
                <b>
                  {r.id} · {all.find((x) => x.id === r.goal)?.title}
                </b>
                <mark>{r.state}</mark>
              </div>
              <small>
                {people[r.user].name} · {when(r.active)} · {r.reason}
              </small>
              <details>
                <summary>So sánh thay đổi</summary>
                <p>Trước · {summary(r.before)}</p>
                <p>Sau · {summary(r.after)}</p>
                {r.signature}
              </details>
              {r.state === "Chờ duyệt" && director && r.user !== user && (
                <button className="kg-btn" onClick={() => open("sign", r.id)}>
                  Xem và duyệt
                </button>
              )}
              {r.state === "Nháp" &&
                r === proposals.find((x) => x.goal === r.goal) && (
                  <button
                    className="kg-link"
                    onClick={() => open(r.goal, "rule")}
                  >
                    Mở lại nháp
                  </button>
                )}
            </div>
          ))}
          {m.corrections.map(
            (x, i) =>
              all.some((g) => g.id === x.goal) && (
                <div key={i} className="gx-rule">
                  {x.goal} · Điều chỉnh {number(x.delta)} · {x.reason}
                  {x.approved === undefined ? (
                    <button
                      className="kg-btn"
                      disabled={x.by === user}
                      onClick={() =>
                        d.send({ kind: "validateCorrection", index: i })
                      }
                    >
                      Duyệt điều chỉnh
                    </button>
                  ) : (
                    <mark>Đã duyệt riêng</mark>
                  )}
                </div>
              ),
          )}
        </section>
        <section className="kg-card">
          <h2>
            <ChartNoAxesCombined /> Quy tắc theo chỉ tiêu
          </h2>
          {all.map((g) => (
            <button
              key={g.id}
              className="kg-line"
              onClick={() => open(g.id, g.locked ? "log" : "rule")}
            >
              <span>
                <b>{g.title}</b>
                <br />
                <small>
                  {g.mode} · {g.weight} điểm trọng số · V
                  {1 + m.rules.filter((x) => x.goal === g.id).length}
                </small>
              </span>
              <span>{g.locked ? "Đã khóa" : "Quy tắc"} ›</span>
            </button>
          ))}
        </section>
      </div>
    </div>
  );
}
