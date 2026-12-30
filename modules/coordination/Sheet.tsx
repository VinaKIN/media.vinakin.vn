import { useState, useRef, useEffect, type FormEvent } from "react";
import { X, ArrowRight, History } from "lucide-react";
import { readSheets, writeXlsx, maxFile } from "../../shared/data/logic/sheet";
import {
  actual,
  assigned,
  behind,
  canSee,
  execute,
  eligibleLink,
  viewable,
  measured,
  faces,
  late,
  makeGoal,
  makeJob,
  manager,
  needsApproval,
  next,
  pay,
  people,
  previous,
  score,
  stages,
  today,
  type Action,
  type Entry,
  type Goal,
  type Job,
} from "./logic/model";
import {
  Builder,
  Distribution,
  Relations,
  CreateFields,
  Special,
  specialTitles,
  formAction,
  groupName,
  summary,
} from "./GoalForms";
import { waitingOn } from "./logic/model";
import {
  first,
  periodOf,
  pace,
  ruleOf,
  span,
  sampleOrders,
} from "./logic/performance";
import { amount, number, timeline, type Desk } from "./Review";
const lines = (s: string) =>
  Array.from(
    new Set(
      s
        .split(/\r?\n/)
        .map((x) => x.trim())
        .filter(Boolean),
    ),
  );
const label = (e: unknown) =>
  e instanceof Error && e.name === "Error"
    ? e.message
    : "Kiểm tra lại dữ liệu, quyền và định dạng các trường.";
function download(rows: string[][], name: string) {
  const blob = new Blob([writeXlsx([{ name, rows }])], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name + ".xlsx";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function Importer({ d, fail }: { d: Desk; fail: (s: string) => void }) {
  const [rows, set] = useState<Entry[]>([]);
  const { goal, m, user } = d;
  const cols = goal
    ? ["Chỉ tiêu", "Người phụ trách", "Đơn vị", "Đích kỳ"]
    : ["Nhiệm vụ", "Người phụ trách", "Công trình", "Ngày hạn"];
  const example = goal
    ? ["Đối chiếu hồ sơ", people[user].name, "hồ sơ", "20"]
    : ["Khảo sát", people[user].name, "CT-100", "30"];
  async function load(file: File) {
    set([]);
    fail("");
    try {
      if (file.size > maxFile) throw Error("Chọn tệp nhỏ hơn 10 MB.");
      const sheet = (
        await readSheets(file.name, await file.arrayBuffer(), true)
      )[0];
      if (
        !sheet ||
        sheet.rows[0]
          ?.map((x, i) =>
            goal && i === 3 && x === "Đích tháng" ? "Đích kỳ" : x,
          )
          .join() !== cols.join()
      )
        throw Error("Tiêu đề sai. Tải tệp mẫu để kiểm tra bốn cột.");
      const values = sheet.rows
        .slice(1)
        .filter((row) => row.some((x) => x.trim()));
      if (values.length < 1 || values.length > 100)
        throw Error("Chọn từ 1 đến 100 dòng dữ liệu.");
      let dry = m;
      const data = values.map((row, i) => {
        const [name, who, unit, val] = row.map((x) => x.trim());
        const owner = people.findIndex((p) => p.name === who);
        if (
          row.length !== 4 ||
          !name ||
          !unit ||
          owner < 0 ||
          !canSee(user, owner) ||
          !/^\d+$/.test(val)
        )
          throw Error(
            "Dòng " + (i + 2) + " có dữ liệu sai hoặc ngoài phạm vi.",
          );
        const id = (goal ? "MT-" : "WF-") + (m.version + i + 100);
        const action: Entry = goal
          ? {
              kind: "newGoal",
              value: {
                ...makeGoal(id, name, owner, unit, Number(val)),
                cycle: periodOf(m, d.q.get("period")).id,
                milestone: Math.round(
                  Number(val) * pace(periodOf(m, d.q.get("period"))),
                ),
              },
            }
          : {
              kind: "newJob",
              value: {
                ...makeJob(id, name, owner, user, m.flows[0], false),
                project: unit,
                due: Number(val),
              },
            };
        try {
          dry = execute(
            dry,
            user,
            action,
            new Date().toISOString(),
            dry.version,
          );
        } catch (e) {
          throw Error("Dòng " + (i + 2) + " · " + label(e));
        }
        return action;
      });
      set(data);
    } catch (e) {
      fail(label(e));
    }
  }
  return (
    <>
      <button
        type="button"
        className="kg-btn"
        onClick={() => download([cols, example], "Mau-nhap")}
      >
        Tải mẫu Excel
      </button>
      <p>
        Nhập tối đa 100 dòng từ trang tính đầu tiên.{" "}
        {goal
          ? "Đích kỳ là số nguyên dương."
          : "Ngày hạn từ 28 đến 31, quy trình " + m.flows[0].name + "."}{" "}
        Tên người phụ trách phải thuộc phạm vi của bạn.
      </p>
      <input
        aria-label="Tệp nhập"
        type="file"
        accept=".xlsx,.csv,.tsv"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void load(f);
        }}
      />
      {rows.map(({ value: x }) => (
        <div className="kg-line" key={x.id}>
          <b>{x.title}</b>
          {people[x.owner].name} ·{" "}
          {"target" in x
            ? amount(x.target, x.unit)
            : x.project + " · " + x.due + "/12"}
        </div>
      ))}
      <button
        type="button"
        disabled={!rows.length}
        className="kg-btn kg-mainbtn"
        onClick={() => {
          try {
            d.send({ kind: "bulk", rows }, true);
          } catch (e) {
            fail(label(e));
          }
        }}
      >
        Xác nhận nhập {rows.length} dòng
      </button>
    </>
  );
}
export function Sheet({ d }: { d: Desk }) {
  const { user, m, goal, q, open } = d,
    view = q.get("view") || "",
    mode = q.get("mode") || "";
  const dialog = useRef<HTMLDialogElement>(null);
  const [dirty, edit] = useState(false),
    [ask, confirm] = useState(false),
    [error, fail] = useState("");
  const cycle = periodOf(m, goal ? q.get("period") : first.id);
  const gs = m.goals.filter(
      (g) =>
        g.cycle === cycle.id &&
        (goal ? viewable(m, user, g) : canSee(user, g.owner)),
    ),
    js = assigned(m, user);
  const g = gs.find((x) => x.id === view),
    j = js.find((x) => x.id === view);
  const extra = mode === "extra" ? j : undefined;
  const [owner, assign] = useState(
    extra?.owner ?? j?.owner ?? g?.owner ?? user,
  );
  const [flow, setFlow] = useState(
    m.flows.find((x) => x.name === (extra?.flow || q.get("flow"))) ||
      m.flows[0],
  );
  const [bonus, simulate] = useState(""),
    [change, adjust] = useState(0);
  const [tab, setTab] = useState(mode);
  const [trace, inspect] = useState<string>("");
  const boss = manager(user);
  const [stale] = useState(m.version);
  const canEdit = !!g && canSee(user, g.owner) && !g.locked;
  const draftKey = ["vk.goal.draft", user, cycle.id, view, mode, tab].join(".");
  const [hasDraft, remember] = useState(() => {
    try {
      return goal && !!sessionStorage.getItem(draftKey);
    } catch {
      return false;
    }
  });
  const restoring = useRef(false);
  function clearDraft() {
    try {
      sessionStorage.removeItem(draftKey);
    } catch {}
    remember(false);
  }
  function saveDraft() {
    if (
      !goal ||
      restoring.current ||
      ["pay", "import", "export", "help"].includes(view) ||
      tab === "pay"
    )
      return;
    const form = dialog.current?.querySelector("form");
    if (!form) return;
    try {
      sessionStorage.setItem(
        draftKey,
        JSON.stringify({
          version: stale,
          fields: [...new FormData(form)].filter(
            ([, value]) => typeof value === "string",
          ),
        }),
      );
    } catch {
      fail("Không thể lưu nháp trong phiên này.");
    }
  }
  async function restoreDraft() {
    const form = dialog.current?.querySelector("form");
    if (!form) return;
    try {
      const data = JSON.parse(sessionStorage.getItem(draftKey) || "{}");
      if (data.version !== m.version) {
        fail(
          "Dữ liệu gốc đã đổi. Đối chiếu nháp trước khi nhập lại · " +
            data.fields.map((x: string[]) => x[1]).join(" / "),
        );
        return;
      }
      restoring.current = true;
      const counts = new Map<string, number>();
      for (const [name, value] of data.fields as string[][]) {
        const index = counts.get(name) || 0;
        counts.set(name, index + 1);
        const inputs = Array.from(form.elements).filter(
          (
            n,
          ): n is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement =>
            (n instanceof HTMLInputElement ||
              n instanceof HTMLSelectElement ||
              n instanceof HTMLTextAreaElement) &&
            n.name === name,
        );
        const el = inputs[index];
        if (!el || el.type === "file") continue;
        if (el.type === "checkbox") continue;
        Object.getOwnPropertyDescriptor(
          Object.getPrototypeOf(el),
          "value",
        )?.set?.call(el, value);
        el.dispatchEvent(
          new Event(el instanceof HTMLSelectElement ? "change" : "input", {
            bubbles: true,
          }),
        );
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
      for (const el of Array.from(
        form.querySelectorAll<HTMLInputElement>("input[type=checkbox][name]"),
      )) {
        const checked = data.fields.some(
          ([n, v]: string[]) => n === el.name && v === el.value,
        );
        if (el.checked !== checked) el.click();
      }
      remember(false);
      edit(true);
    } catch {
      fail("Không đọc được bản nháp.");
    } finally {
      restoring.current = false;
    }
  }
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  useEffect(() => {
    if (!dirty) return;
    function guard(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);
  const exit = () => d.go({ view: "", mode: "" }, true);
  const close = () => (dirty ? confirm(true) : exit());
  function run(a: Action, stay = false) {
    fail("");
    try {
      d.send(a, !stay);
      if (goal) clearDraft();
      edit(false);
      if (a.kind === "period")
        d.go(
          {
            period: a.value.id,
            owner: "",
            pick: "",
            filter: "",
            pg: "",
            area: "",
            term: "",
            face: "",
            isolate: "",
          },
          true,
        );
    } catch (e) {
      fail(label(e));
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget),
      v = (k: string) => String(data.get(k) || "").trim(),
      n = (k: string) => Number(v(k));
    const id = (goal ? "MT-" : "WF-") + (m.version + 100),
      reason = v("reason");
    if (goal) {
      const action = formAction(
        d,
        data,
        view,
        mode,
        tab,
        (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") || "",
        g,
      );
      if (action) return run(action);
    }
    if (view === "settings")
      return run({
        kind: "settings",
        alert: goal ? m.alert : n("alert"),
        capacity: goal ? m.capacity : n("capacity"),
        auto: !!v("auto"),
        connect: !!v("connect"),
        extra: goal ? m.extra : !!v("extra"),
      });
    if (view === "new" && goal) {
      const created = makeGoal(id, v("title"), owner, v("unit"), n("target"));
      return run({
        kind: "newGoal",
        value: {
          ...created,
          cycle: cycle.id,
          mode: v("direction") as Goal["mode"],
          axis: v("axis") as Goal["axis"],
          scope: v("scope"),
          source: v("source"),
          type: v("type") as Goal["type"],
          weight: n("weight"),
          face: n("face"),
          kr: lines(v("kr")),
          milestone: n("milestone"),
        },
      });
    }
    if (view === "new" || extra) {
      const created = makeJob(
        id,
        v("title"),
        owner,
        user,
        flow,
        !!v("priority"),
      );
      return run({
        kind: "newJob",
        value: {
          ...created,
          extra: extra?.id || "",
          project: extra?.project || v("project"),
          due: n("due"),
          details: reason,
          checks: lines(v("checks")),
          goal: v("goal"),
          amount: 1,
        },
      });
    }
    if (g) {
      if (tab === "checkin")
        run({ kind: "checkin", id: g.id, value: n("base"), reason });
      if (tab === "review")
        run({ kind: "review", id: g.id, reason, lock: !!v("lock") });
      if (tab === "rule")
        run({
          kind: "rule",
          id: g.id,
          threshold: n("threshold"),
          target: n("target"),
          weight: n("weight"),
          reason,
        });
    }
    if (j) {
      if (tab === "next" || tab === "back")
        run({
          kind: "step",
          id: j.id,
          to: tab === "next" ? next(j) : previous(j),
          reason,
        });
      if (tab === "assign") run({ kind: "assign", id: j.id, owner });
      if (tab === "bind") run({ kind: "bind", id: j.id, value: v("goal") });
    }
  }
  const selectPeople = (
    <label>
      Người phụ trách
      <select
        name="owner"
        value={owner}
        onChange={(e) => assign(Number(e.target.value))}
      >
        {people.map(
          (p, i) =>
            canSee(user, i) && (
              <option key={i} value={i}>
                {p.name}
              </option>
            ),
        )}
      </select>
    </label>
  );
  const binding = (
    <label>
      Ghi nhận KPI khi nghiệm thu
      <select
        key={owner}
        name="goal"
        defaultValue={j?.owner === owner ? j.goal : ""}
      >
        <option value="">Không liên kết</option>
        {gs
          .filter((x) => x.owner === owner && eligibleLink(x))
          .map((x) => (
            <option key={x.id} value={x.id}>
              {x.title} · +1 {x.unit}
            </option>
          ))}
      </select>
    </label>
  );
  const numeric = (
    name: string,
    title: string,
    defaultValue: number,
    min = 1,
    max = 1000000000000,
  ) => (
    <label>
      {title}
      <input
        name={name}
        type="number"
        min={min}
        max={max}
        defaultValue={defaultValue}
        required
      />
    </label>
  );
  const text = (name: string, title: string, required = true) => (
    <label>
      {title}
      <textarea maxLength={500} name={name} rows={3} required={required} />
    </label>
  );
  const submitBtn = (name: string) => (
    <button type="submit" className="kg-btn kg-mainbtn">
      {name}
    </button>
  );
  const btn = (name: string, t: string, disabled = false) => (
    <button
      key={t}
      type="button"
      className="kg-btn"
      disabled={disabled}
      aria-pressed={tab === t}
      onClick={() => {
        if (dirty) {
          fail("Hãy lưu hoặc đóng biểu mẫu trước khi chuyển mục.");
          return;
        }
        fail("");
        if (goal) {
          open(view, t);
          return;
        }
        setTab(t);
      }}
    >
      {name}
    </button>
  );
  function goalDetail(x: Goal) {
    const n = actual(m, x),
      s = score(m, x),
      credit = m.credits.filter((c) => c.goal === x.id);
    return (
      <>
        <div className="kg-scenario">
          <b>{s}%</b> {number(n)} / {number(x.target)} {x.unit}
          <p>
            {people[x.owner].name} · {x.type} ·{" "}
            {x.locked ? "Đã khóa" : "Đang mở"}
          </p>
        </div>
        <div className="kg-tools">
          {btn("Nguồn", "")}
          {canEdit &&
            !x.split &&
            x.id !== "CTM-1" &&
            btn("Check-in", "checkin")}
          {canEdit && x.owner === user && btn("Tự đánh giá", "self")}
          {canEdit && btn("Bình luận", "comment")}
          {canEdit && btn("Thêm KR", "krAdd")}
          {canEdit && boss && !x.split && btn("Phối hợp", "scope")}
          {canEdit &&
            boss &&
            !x.split &&
            !measured(m, x) &&
            x.mode === "Thuận" &&
            btn("Phân bổ", "allocate")}
          {canEdit &&
            cycle.id === first.id &&
            m.connect &&
            btn("Khắc phục", "remedy")}
          {x.locked &&
            !x.split &&
            canSee(user, x.owner) &&
            btn("Điều chỉnh", "correct")}
          {boss && btn("Quy tắc", "rule", x.locked)}
          {boss && btn("Đánh giá", "review", x.owner === user || x.locked)}
          {btn("Thu nhập", "pay")}
          {btn("Lịch sử", "log")}
        </div>
        {!tab && (
          <>
            <h3>Cơ cấu kết quả</h3>
            <p>
              {x.axis} · {groupName(x)} · {summary(ruleOf(m, x))}
            </p>
            <p>
              Nguồn · {x.source || "Check-in và Workflow"} ·{" "}
              {x.partners.length
                ? "Phối hợp " + x.partners.join(", ")
                : "Một đầu mối"}
            </p>
            {x.self && <p>Tự đánh giá · {x.self}</p>}
            {waitingOn(m, x).length > 0 && (
              <p className="kg-alert">
                Còn {waitingOn(m, x).length} phụ thuộc chưa đạt.{" "}
                {waitingOn(m, x)
                  .filter((y) => gs.includes(y))
                  .map((y) => y.title)
                  .join(", ")}
              </p>
            )}
            {x.split &&
              gs
                .filter((y) => y.parent === x.id)
                .map((y) => (
                  <button
                    className="kg-line"
                    type="button"
                    key={y.id}
                    onClick={() => open(y.id)}
                  >
                    {y.title}
                    <b>
                      {number(actual(m, y))} / {number(y.target)}
                    </b>
                  </button>
                ))}
            {m.corrections
              .filter((c) => c.goal === x.id)
              .map((c, i) => (
                <p key={i}>
                  Điều chỉnh riêng {c.delta} · {c.reason} ·{" "}
                  {c.approved === undefined ? "Chờ duyệt" : "Đã duyệt"}
                </p>
              ))}
            {js
              .filter((j) => j.project === x.id)
              .map((j) => (
                <p key={j.id}>
                  Khắc phục {j.id} · {j.title} · {stages[j.step]}
                </p>
              ))}
            {x.id === "CTM-1" ? (
              <>
                <p>
                  Tổng gồm VAT sau khi giao đủ và quản lý duyệt. Khoản trả hàng
                  trừ theo ngày duyệt trả. Dữ liệu minh họa, không liên kết CRM
                  thật.
                </p>
                {sampleOrders.map((r) => (
                  <details key={r.id} className="gx-rule">
                    <summary>
                      {r.id} ·{" "}
                      {r.delivered && r.approved
                        ? amount(r.value, "đ")
                        : !r.delivered
                          ? "Chưa giao đủ"
                          : "Chờ duyệt"}
                    </summary>
                    <p>
                      {r.client} · {r.date} · {number(r.value)} đ
                    </p>
                    <p>
                      {r.delivered && r.approved
                        ? "Đã tính"
                        : "Không tính vào tổng"}
                    </p>
                  </details>
                ))}
              </>
            ) : (
              !x.split && (
                <p>
                  Đầu kỳ và check-in · {number(x.base)} {x.unit}
                </p>
              )
            )}
            {credit.map((c) => (
              <button
                key={c.job}
                type="button"
                className="kg-line"
                onClick={() => inspect(trace === c.job ? "" : c.job)}
              >
                {c.job} ·{" "}
                {js.find((t) => t.id === c.job)?.title || "Nghiệm thu"}
                <b>+{c.qty} ›</b>
              </button>
            ))}
            <h3>Công việc liên quan</h3>
            {js
              .filter((t) => t.goal === x.id && t.step !== 4)
              .map((t) => (
                <button
                  type="button"
                  className="kg-line"
                  key={t.id}
                  onClick={() => inspect(trace === t.id ? "" : t.id)}
                >
                  {t.id} · {t.title}
                  <span>{stages[t.step]} ›</span>
                </button>
              ))}
            {!js.some((t) => t.goal === x.id) && <p>Chưa có phiếu liên kết.</p>}
            {js
              .filter((t) => t.id === trace && t.goal === x.id)
              .map((t) => (
                <section key={t.id} className="kg-card">
                  <h3>
                    {t.project} · {t.title}
                  </h3>
                  <p>
                    {people[t.owner].name} · Hạn {t.due}/12 · {stages[t.step]}
                  </p>
                  {timeline(m, [t.id])}
                </section>
              ))}
            <p>Đánh giá · {x.review || "Chưa đánh giá"}</p>
          </>
        )}
        {tab === "scope" && canEdit && boss && <Relations d={d} g={x} />}
        {tab === "allocate" && canEdit && boss && (
          <Distribution d={d} g={x} dirty={() => edit(true)} />
        )}
        {tab === "self" && x.owner === user && canEdit && (
          <>
            {text("reason", "Kết quả, vướng mắc và đề xuất")}
            {submitBtn("Gửi tự đánh giá")}
          </>
        )}
        {tab === "comment" && canEdit && (
          <>
            {text("reason", "Nội dung bình luận")}
            {submitBtn("Ghi bình luận")}
          </>
        )}
        {tab === "krAdd" && canEdit && (
          <>
            {text("reason", "Tên kết quả then chốt")}
            {submitBtn("Thêm kết quả")}
          </>
        )}
        {tab === "correct" && x.locked && (
          <>
            <p>
              Số liệu đã khóa được giữ nguyên. Yêu cầu ghi riêng để đối soát.
            </p>
            {numeric("delta", "Chênh lệch đề nghị", 0, -1e12)}
            {text("reason", "Lý do và minh chứng")}
            {submitBtn("Gửi điều chỉnh")}
          </>
        )}
        {tab === "remedy" && canEdit && (
          <>
            <p>
              Chuyển thành nhiệm vụ Workflow liên quan tới {x.id}. Hoàn thành
              việc khắc phục không tự cộng thêm kết quả.
            </p>
            <label>
              Tên nhiệm vụ
              <input
                name="title"
                defaultValue={"Cải thiện " + x.title}
                maxLength={150}
                required
              />
            </label>
            {selectPeople}
            {numeric("due", "Hạn xử lý tháng 12", 31, 28, 31)}
            {text("reason", "Nguyên nhân và hành động")}
            {submitBtn("Tạo việc trong Workflow")}
          </>
        )}
        {tab === "checkin" && canEdit && !x.split && x.id !== "CTM-1" && (
          <>
            {numeric(
              "base",
              "Lũy kế nhập tay, không gồm phần từ Workflow",
              x.base,
              x.mode === "Nghịch" ? 0 : x.base,
            )}
            {text("reason", "Minh chứng / kết quả đạt được")}
            {submitBtn("Cập nhật kết quả")}
          </>
        )}
        {tab === "review" && boss && canEdit && (
          <>
            <p>Tự đánh giá · {x.self || "Chưa gửi"}</p>
            {text("reason", "Nhận xét của người đánh giá")}
            <label className="kg-check">
              <input type="checkbox" name="lock" defaultChecked={!x.locked} />
              Khóa kết quả sau đánh giá
            </label>
            {submitBtn("Lưu đánh giá")}
          </>
        )}
        {tab === "rule" && canEdit && boss && (
          <Builder d={d} g={x} dirty={() => edit(true)} />
        )}
        {tab === "log" && timeline(m, [x.id])}
        {tab === "pay" && (
          <>
            <label>
              Quỹ hiệu suất giả định (đ)
              <input
                type="number"
                min="0"
                max="1000000000"
                value={bonus}
                onChange={(e) => simulate(e.target.value)}
              />
            </label>
            <label>
              Tiến độ mô phỏng · {s + change}%
              <input
                type="range"
                min={-s}
                max={Math.max(150 - s, 0)}
                value={change}
                onChange={(e) => adjust(Number(e.target.value))}
              />
            </label>
            <div className="kg-scenario">
              {bonus &&
              Number.isSafeInteger(+bonus) &&
              +bonus >= 0 &&
              +bonus <= 1e9
                ? number(pay(+bonus, s + change)) + " đ"
                : "Nhập quỹ mẫu hợp lệ"}
            </div>
            <p>
              Minh họa tuyến tính theo tiến độ của chỉ tiêu này. Không lưu số
              tiền, không cập nhật bảng lương.
            </p>
          </>
        )}
      </>
    );
  }
  function jobDetail(x: Job) {
    const readonly = x.step === 4,
      approve = needsApproval(x),
      allowed = boss && x.by !== user && x.owner !== user;
    return (
      <>
        <div className="kg-scenario">
          <h3>
            {x.id} · {stages[x.step]}
          </h3>
          <p>
            {people[x.owner].name} · Hạn {x.due}/12 · Lần {x.round}
          </p>
          <p>{x.details}</p>
        </div>
        <div className="kg-tools">
          {btn("Hồ sơ", "")}
          {btn("Lịch sử", "log")}
          {!readonly && boss && btn("Giao lại", "assign")}
          {!readonly && boss && m.connect && btn("Liên kết", "bind")}
        </div>
        {!tab && (
          <>
            <p>
              {x.project} · {x.flow}
              {x.extra ? " · Phát sinh từ " + x.extra : ""}
            </p>
            <p>
              Chỉ tiêu ·{" "}
              {gs.find((t) => t.id === x.goal)?.title || "Chưa liên kết"}
            </p>
            {x.checks.map((c) => (
              <label key={c} className="kg-check">
                <input
                  type="checkbox"
                  checked={x.done.includes(c)}
                  disabled={readonly}
                  onChange={() =>
                    run({ kind: "check", id: x.id, value: c }, true)
                  }
                />
                {c}
              </label>
            ))}
            {!readonly && (
              <div className="kg-tools">
                <button
                  type="button"
                  className="kg-btn kg-mainbtn"
                  disabled={approve && !allowed}
                  onClick={() => setTab("next")}
                >
                  {next(x) === 4
                    ? "Nghiệm thu"
                    : approve
                      ? "Phê duyệt"
                      : "Chuyển bước"}{" "}
                  <ArrowRight />
                </button>
                {previous(x) !== undefined && btn("Trả lại", "back")}
                <button
                  type="button"
                  className="kg-btn"
                  onClick={() =>
                    run({ kind: "follow", id: x.id, value: "" }, true)
                  }
                >
                  {x.watch.includes(user) ? "Bỏ theo dõi" : "Theo dõi"}
                </button>
                {approve && !allowed && (
                  <p>Cần quản lý khác người lập và người thực hiện duyệt.</p>
                )}
              </div>
            )}
            {m.extra && (
              <button
                type="button"
                className="kg-link"
                onClick={() => open(x.id, "extra")}
              >
                ＋ Tạo việc phát sinh
              </button>
            )}
          </>
        )}
        {tab === "log" && timeline(m, [x.id])}
        {tab === "assign" && (
          <>
            {selectPeople}
            <p>
              Khi đổi người phụ trách, liên kết KPI được gỡ để bạn chọn lại đúng
              chỉ tiêu.
            </p>
            {submitBtn("Xác nhận giao lại")}
          </>
        )}
        {tab === "bind" && (
          <>
            {binding}
            {submitBtn("Lưu liên kết")}
          </>
        )}
        {(tab === "next" || tab === "back") && (
          <>
            <h3>
              {tab === "next"
                ? "Chuyển đến " + stages[next(x)]
                : "Trả về " + stages[previous(x)]}
            </h3>
            {text(
              "reason",
              tab === "back"
                ? "Lý do yêu cầu làm lại"
                : "Minh chứng và ghi chú",
              tab === "back" || next(x) === 4,
            )}
            {next(x) === 4 && tab === "next" && (
              <p>
                {m.connect && m.auto && x.goal
                  ? "Nghiệm thu cộng 1 lần vào " + x.goal + "."
                  : "Phiếu này không tự cộng điểm."}
              </p>
            )}
            {submitBtn("Xác nhận")}
          </>
        )}
      </>
    );
  }
  const title =
    goal && Object.hasOwn(specialTitles, view)
      ? specialTitles[view]
      : view === "new"
        ? goal
          ? "Thêm mục tiêu"
          : "Tạo nhiệm vụ"
        : extra
          ? "Ghi nhận phát sinh"
          : view === "help"
            ? "Trợ lý · Phân tích mẫu"
            : view === "settings"
              ? "Thiết lập liên kết"
              : view === "import"
                ? "Nhập dữ liệu"
                : view === "export"
                  ? "Xuất dữ liệu"
                  : (goal ? g : j)?.title || "Không có quyền xem";
  const exportRows = goal
    ? [
        ["Mã", "Mục tiêu", "Phụ trách", "Đơn vị", "Thực tế", "Đích"],
        ...gs.map((x) => [
          x.id,
          x.title,
          people[x.owner].name,
          x.unit,
          String(actual(m, x)),
          String(x.target),
        ]),
      ]
    : [
        ["Mã", "Nhiệm vụ", "Phụ trách", "Bước", "Hạn"],
        ...js.map((x) => [
          x.id,
          x.title,
          people[x.owner].name,
          stages[x.step],
          x.due + "/12/2026",
        ]),
      ];
  return (
    <dialog
      className="kg-sheet"
      data-draft={dirty ? "true" : undefined}
      aria-label={title}
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <form
        onSubmit={submit}
        onInput={() => {
          if (goal && tab !== "pay") {
            edit(true);
            requestAnimationFrame(saveDraft);
          }
        }}
        onDrop={() => {
          if (goal) {
            edit(true);
            requestAnimationFrame(saveDraft);
          }
        }}
        className="kg-stack"
        onChange={(e) => {
          if (goal) requestAnimationFrame(saveDraft);
          if (
            tab !== "pay" &&
            !(
              e.target instanceof HTMLInputElement &&
              e.target.type === "checkbox" &&
              !e.target.name
            )
          )
            edit(true);
        }}
      >
        <div className="kg-row kg-sheethead">
          <h2>{title}</h2>
          <button type="button" aria-label="Đóng" onClick={close}>
            <X />
          </button>
        </div>
        {hasDraft && !dirty && (
          <div className="kg-tools">
            <button type="button" className="kg-btn" onClick={restoreDraft}>
              Khôi phục nháp
            </button>
            <button type="button" className="kg-link" onClick={clearDraft}>
              Xóa nháp
            </button>
          </div>
        )}
        {ask && (
          <div className="kg-alert" role="alert">
            Bỏ phần đang nhập?
            <div className="kg-tools">
              <button
                type="button"
                className="kg-btn"
                onClick={() => confirm(false)}
              >
                Tiếp tục nhập
              </button>
              {goal && view !== "import" && (
                <button
                  type="button"
                  className="kg-btn"
                  onClick={() => {
                    saveDraft();
                    exit();
                  }}
                >
                  Giữ nháp
                </button>
              )}
              <button
                type="button"
                className="kg-btn"
                onClick={() => {
                  if (goal) clearDraft();
                  exit();
                }}
              >
                Bỏ thay đổi
              </button>
            </div>
          </div>
        )}
        {goal && Object.hasOwn(specialTitles, view) ? (
          <Special d={d} view={view} mode={mode} />
        ) : view === "help" ? (
          <>
            <div className="kg-mascot" />
            <p>Gợi ý từ quy tắc tại máy · Không gửi dữ liệu ra ngoài.</p>
            {goal
              ? gs
                  .filter((x) => behind(m, x))
                  .map((x) => (
                    <button
                      type="button"
                      key={x.id}
                      className="kg-line"
                      onClick={() => open(x.id)}
                    >
                      {x.title} ·{" "}
                      {x.mode === "Nghịch"
                        ? "Giới hạn " + amount(x.target, x.unit)
                        : "Cần thêm " +
                          amount(
                            Math.max(0, x.target - actual(m, x)),
                            x.unit,
                          )}{" "}
                      · Còn {span(cycle.asOf, cycle.end) - 1} ngày. Kiểm tra{" "}
                      {js.filter((v) => v.goal === x.id && v.step !== 4).length}{" "}
                      phiếu mở.
                    </button>
                  ))
              : js
                  .filter((x) => x.due <= today + m.alert && x.step !== 4)
                  .map((x) => (
                    <button
                      type="button"
                      key={x.id}
                      className="kg-line"
                      onClick={() => open(x.id)}
                    >
                      {x.id} ·{" "}
                      {late(x)
                        ? "Trễ " + (today - x.due) + " ngày"
                        : "Sắp đến hạn"}{" "}
                      ·{" "}
                      {needsApproval(x)
                        ? "Cần quản lý duyệt"
                        : "Đề nghị " +
                          people[x.owner].name +
                          " hoàn tất " +
                          (x.checks.length - x.done.length) +
                          " mục còn lại"}
                      .
                    </button>
                  ))}
          </>
        ) : view === "settings" && boss ? (
          <>
            <label className="kg-check">
              <input
                type="checkbox"
                name="connect"
                defaultChecked={m.connect}
              />
              Cho phép liên kết giữa Goal và Workflow
            </label>
            <label className="kg-check">
              <input type="checkbox" name="auto" defaultChecked={m.auto} />
              Tự động ghi nhận KPI sau nghiệm thu
            </label>
            {!goal && (
              <>
                <label className="kg-check">
                  <input
                    type="checkbox"
                    name="extra"
                    defaultChecked={m.extra}
                  />
                  Cho phép việc phát sinh có duyệt
                </label>
                {numeric(
                  "capacity",
                  "Sức chứa mỗi người (việc mở)",
                  m.capacity,
                  1,
                  40,
                )}
                {numeric("alert", "Số ngày nhắc trước hạn", m.alert, 0, 10)}
              </>
            )}
            <p>
              Áp dụng cho lần nghiệm thu tiếp theo. Không tính lại các phiếu đã
              đóng.
            </p>
            {submitBtn("Lưu thiết lập")}
          </>
        ) : view === "import" && boss ? (
          <Importer d={d} fail={fail} />
        ) : view === "export" && boss ? (
          <>
            <p>
              Xuất toàn bộ {exportRows.length - 1} dòng trong phạm vi của{" "}
              {people[user].name}. Hoạt động này được ghi nhật ký.
            </p>
            <button
              type="button"
              className="kg-btn kg-mainbtn"
              onClick={() => {
                try {
                  d.send(
                    { kind: "export", count: exportRows.length - 1, goal },
                    true,
                  );
                  download(exportRows, goal ? "Goal" : "Workflow");
                } catch (e) {
                  fail(label(e));
                }
              }}
            >
              Tải Excel
            </button>
          </>
        ) : view === "new" || extra ? (
          <>
            {!goal && (
              <label>
                {goal ? "Tên chỉ tiêu" : "Tên nhiệm vụ"}
                <input name="title" required maxLength={120} />
              </label>
            )}
            {selectPeople}
            {goal && boss ? (
              <>
                <CreateFields d={d} />
                <label>
                  Loại
                  <select name="type">
                    {["KPI", "OKR", "BSC", "MBO"].map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Góc nhìn BSC
                  <select name="face">
                    {faces.map((t, i) => (
                      <option key={i} value={i}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
                {numeric("weight", "Trọng số", 10, 1, 100)}
                {text("kr", "Kết quả then chốt · mỗi dòng một mục", false)}
                {submitBtn("Tạo mục tiêu")}
              </>
            ) : !goal ? (
              <>
                <label>
                  Quy trình
                  <select
                    value={flow.name}
                    onChange={(e) =>
                      setFlow(m.flows.find((x) => x.name === e.target.value)!)
                    }
                  >
                    {m.flows.map((f) => (
                      <option key={f.name}>{f.name}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Mã công trình
                  <input
                    name="project"
                    required
                    readOnly={!!extra}
                    defaultValue={extra?.project}
                    pattern="[a-zA-Z0-9_\-]{1,32}"
                  />
                </label>
                <div key={flow.name}>
                  {numeric(
                    "due",
                    "Ngày hạn tháng 12",
                    Math.min(31, today + flow.sla),
                    28,
                    31,
                  )}
                </div>
                <label className="kg-check">
                  <input name="priority" type="checkbox" />
                  Khẩn {flow.fast ? "· bỏ qua thi công" : ""}
                </label>
                {m.connect && binding}
                {text("checks", "Checklist · mỗi dòng một mục", false)}
                {text("reason", "Mô tả và yêu cầu", !!extra)}
                {submitBtn("Tạo nhiệm vụ")}
              </>
            ) : (
              <p>Không đủ quyền.</p>
            )}
          </>
        ) : goal && g ? (
          goalDetail(g)
        ) : !goal && j ? (
          jobDetail(j)
        ) : (
          <p>Hồ sơ không tồn tại hoặc ngoài phạm vi.</p>
        )}
        {error && (
          <p role="alert" className="kg-alert">
            {error}
          </p>
        )}
        {stale !== m.version && dirty && (
          <small>Phiên bản đã thay đổi. Hãy kiểm tra lại trước khi lưu.</small>
        )}
        <small className="kg-row">
          <History /> Bản thử trên máy · {cycle.name}
        </small>
      </form>
    </dialog>
  );
}
