import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Printer,
  Pencil,
  Maximize2,
  FileText,
  Plus,
} from "lucide-react";
import { Drawer } from "../Forms";
import { scores, units, shifts } from "../logic/model";
import { type Row, type Change } from "../logic/directory";
import {
  contractSchema,
  orderSchema,
  gearSchema,
  studySchema,
  offices,
  noticeTypes,
  intakeStages,
  exitStages,
  checks,
  exitChecks,
} from "../logic/people-data";
import {
  useDesk,
  Audit,
  Field,
  Popup,
  read,
  Empty,
  Status,
  panels,
  initials,
  dt,
  type Edit,
} from "./Desk";

export function Profile({ p, close }: { p: Row; close: () => void }) {
  const {
    params,
    rows,
    go,
    open,
    editor,
    edit,
    link,
    d,
    book,
    role,
    demo,
    linked,
    today,
  } = useDesk();
  const [wide, expand] = useState(false);
  const requested = Number(params.get("panel"));
  const tab = Number.isInteger(requested) && panels[requested] ? requested : 0;
  const f = p.info,
    idx = rows.findIndex((x) => x.id === p.id);
  const jobs = book.tasks.filter((x) => x.tech === p.id || x.sales === p.id);
  const gear = f.gear
    .map((g, index) => ({ ...g, index }))
    .filter((g) => (tab === 5 ? g.kind === "Tài sản" : g.kind !== "Tài sản"));
  const move = (index: number) => go({ panel: String(index) });
  const stage = p.quit ? f.exit : f.stage,
    steps = p.quit ? exitStages : intakeStages;
  const command = (action: Edit["action"], title: string, kind?: string) =>
    editor && (
      <button
        className="ts-btn"
        onClick={() => edit({ id: p.id, action, kind })}
      >
        <Plus size={15} />
        {title}
      </button>
    );
  return (
    <Drawer title="Chi tiết hồ sơ" dirty={false} close={close} error="">
      <section className={"pp-profile" + (wide ? " pp-wide" : "")}>
        <div className="pp-banner">
          <div className="pp-bar">
            <span className="pp-photo">{initials(p.name)}</span>
            <div className="pp-grow">
              <h2>{p.name}</h2>
              {p.id} · {p.title}
              <p>
                {p.department} · {p.branch}
              </p>
              <Status p={p} />
            </div>
            <div className="pp-bar">
              <button
                disabled={!idx}
                aria-label="Hồ sơ trước"
                onClick={() => open(rows[idx - 1].id, tab)}
              >
                <ArrowLeft size={17} />
              </button>
              <button
                disabled={idx === rows.length - 1}
                aria-label="Hồ sơ sau"
                onClick={() => open(rows[idx + 1].id, tab)}
              >
                <ArrowRight size={17} />
              </button>
              <button aria-label="Toàn màn hình" onClick={() => expand(!wide)}>
                <Maximize2 size={17} />
              </button>
            </div>
          </div>
          <div className="pp-bar">
            {editor && (
              <button onClick={() => edit({ id: p.id, action: "edit" })}>
                <Pencil size={15} />
                Sửa hồ sơ
              </button>
            )}
            <button onClick={() => move(1)}>
              <FileText size={15} />
              Hợp đồng
            </button>
            {editor && !p.quit && (
              <button onClick={() => edit({ id: p.id, action: "order" })}>
                Ghi nhận quyết định
              </button>
            )}
          </div>
        </div>
        <div className="pp-tabs">
          {panels.slice(0, 3).map((label, i) => (
            <button
              key={label}
              aria-pressed={tab === i}
              onClick={() => move(i)}
            >
              {label}
            </button>
          ))}
          <select
            aria-label="Thêm tab hồ sơ"
            value={tab >= 3 ? tab : ""}
            onChange={(e) => move(Number(e.target.value))}
          >
            <option value="" disabled>
              Thêm
            </option>
            {panels.slice(3).map((t, i) => (
              <option key={t} value={i + 3}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div className="pp-content">
          {tab === 0 && (
            <>
              <div className="pp-box">
                <h3>Thông tin công tác</h3>
                <div className="pp-fields">
                  {[
                    ["Mã nhân viên", p.id],
                    ["Ngày vào làm", dt(p.joined)],
                    ["Khối", units[p.org]],
                    ["Bộ phận", p.team],
                    ["Vị trí", p.position],
                    ["Ca", shifts[p.shift]],
                    [
                      "Quản lý",
                      rows.find((r) => r.id === p.manager)?.name || "—",
                    ],
                    ["Ngày sinh", dt(f.birthday)],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <small>{k}</small>
                      <b>{v}</b>
                    </div>
                  ))}
                </div>
                {!demo && (
                  <div className="pp-bar">
                    {editor && linked.has(p.id) ? (
                      <a
                        className="ts-btn"
                        href={link("hr") + "#people?linked=1"}
                        onClick={() =>
                          sessionStorage.setItem("vk.people.open", p.id)
                        }
                      >
                        Mở hồ sơ chấm công
                      </a>
                    ) : (
                      <a
                        className="pp-link"
                        href={link("hr") + (editor ? "#people" : "")}
                      >
                        {editor
                          ? "Đối chiếu mã chấm công"
                          : "Mở Chấm công & Đơn từ"}
                      </a>
                    )}
                  </div>
                )}
              </div>
              <div className="pp-box">
                <div className="pp-bar">
                  <h3 className="pp-grow">Hồ sơ hoàn thiện · {p.percent}%</h3>
                  <button className="pp-link" onClick={() => move(4)}>
                    Xem giấy tờ
                  </button>
                </div>
                <progress value={p.percent} max={100} />
                <p>
                  {p.missing.length
                    ? "Còn thiếu " + p.missing.join(", ")
                    : "Đã đủ giấy tờ"}
                </p>
              </div>
              <div className="pp-box">
                <h3>
                  {p.quit ? "Nghỉ việc" : "Tiếp nhận"} · {steps[stage]}
                </h3>
                <p>
                  {f.owner} · Hạn {dt(f.due)}
                </p>
                {(p.quit ? exitChecks : checks).map((x, i) => (
                  <small key={x}>
                    {stage > i ? "✓" : "○"} {x}
                  </small>
                ))}
                {editor && stage < steps.length - 1 && (
                  <button
                    className="ts-btn"
                    onClick={() =>
                      edit({ id: p.id, action: p.quit ? "quit" : "stage" })
                    }
                  >
                    Chuyển bước
                  </button>
                )}
              </div>
            </>
          )}
          {tab === 1 && <Documents key={p.info.contracts.length} p={p} />}
          {tab === 2 && (
            <section className="pp-box">
              <h3>Quá trình công tác</h3>
              {!p.quit && command("order", "Ghi nhận quyết định")}
              <div className="pp-timeline">
                {[...f.orders].reverse().map((o) => (
                  <article key={o.number}>
                    <b>
                      {o.kind} · {dt(o.on)}{" "}
                      {o.on > today ? " · Chờ hiệu lực" : ""}
                    </b>
                    <p>
                      {o.number} · Ký {dt(o.signed)} · {o.signer}
                    </p>
                    <small>
                      {o.to.title} · {o.to.department} · {o.to.branch}
                    </small>
                  </article>
                ))}
                <article>
                  <b>Tiếp nhận · {dt(p.joined)}</b>
                  <small>
                    {f.base.title} · {f.base.department}
                  </small>
                </article>
              </div>
            </section>
          )}
          {(tab === 3 || tab === 5) && (
            <section className="pp-box">
              <h3>{panels[tab]}</h3>
              {!p.left &&
                command(
                  "gear",
                  "Cấp phát",
                  tab === 5 ? "Tài sản" : "Đồng phục",
                )}
              {gear.map((g) => (
                <div key={g.index} className="pp-line">
                  <div>
                    <b>
                      {g.item} × {g.qty}
                    </b>
                    <small>
                      {g.kind} · Cấp {dt(g.date)} · Nhận {dt(g.received)} · Trả{" "}
                      {dt(g.returned)}
                    </small>
                  </div>
                  {editor && !g.returned && (
                    <button
                      className="ts-btn"
                      onClick={() =>
                        edit({
                          id: p.id,
                          action: g.received ? "return" : "receive",
                          index: g.index,
                        })
                      }
                    >
                      {g.received ? "Thu hồi" : "Xác nhận nhận"}
                    </button>
                  )}
                </div>
              ))}
              {!gear.length && <Empty>Chưa có cấp phát.</Empty>}
            </section>
          )}
          {tab === 4 && (
            <section className="pp-box">
              <h3>Giấy tờ & Phúc lợi</h3>
              {d.docs.map((x) => (
                <div className="pp-line" key={x}>
                  {x}
                  <span
                    className={
                      "pp-badge " + (f.files.includes(x) ? "good" : "warn")
                    }
                  >
                    {f.files.includes(x) ? "Đã nộp" : "Chờ bổ sung"}
                  </span>
                </div>
              ))}
              <p>Phúc lợi · {f.benefits || "Chưa cập nhật"}</p>
              {command("edit", "Cập nhật hồ sơ")}
            </section>
          )}
          {tab === 6 && (
            <section className="pp-box">
              <h3>Đào tạo & Chứng chỉ</h3>
              {command("course", "Ghi nhận đào tạo")}
              {f.courses.map((c, i) => (
                <article key={i}>
                  <b>
                    {c.name} · {c.percent}%
                  </b>
                  <progress max={100} value={c.percent} />
                  <small>
                    Ngày cấp {dt(c.issued)} · Đến {dt(c.end)}
                  </small>
                </article>
              ))}
              {!f.courses.length && <Empty>Chưa ghi nhận khóa học.</Empty>}
            </section>
          )}
          {tab === 7 && (
            <section className="pp-box">
              <h3>{scores(book, p.id, today.slice(0, 7))} điểm trong tháng</h3>
              {jobs.map((j) => (
                <div className="pp-line" key={j.id}>
                  <span>
                    {j.name}
                    <progress value={j.stage} max={3} />
                  </span>
                  <a
                    className="pp-link"
                    href={
                      link("workflow") +
                      "?tab=list&role=" +
                      encodeURIComponent(editor ? p.id : role) +
                      "&view=" +
                      encodeURIComponent(j.id)
                    }
                  >
                    {j.id} ↗
                  </a>
                </div>
              ))}
              {!jobs.length && <Empty>Chưa có công việc liên kết.</Empty>}
            </section>
          )}
          {tab === 8 && <Audit id={p.id} />}
        </div>
      </section>
    </Drawer>
  );
}
function Documents({ p }: { p: Row }) {
  const { editor, save, edit, d } = useDesk();
  const list = p.info.contracts;
  const [index, choose] = useState(Math.max(0, list.length - 1)),
    [zoom, scale] = useState(1),
    [compare, toggle] = useState(false);
  const x = list[index],
    prev = list[index - 1];
  const assignment =
    x &&
    (p.info.orders.filter((o) => o.on <= x.on && o.kind !== "Nghỉ việc").at(-1)
      ?.to ??
      p.info.base);
  return (
    <>
      <div className="pp-bar">
        {editor &&
          !p.left &&
          ["Hợp đồng", "Phụ lục", "Gia hạn"].map((k) => (
            <button
              className="ts-btn"
              key={k}
              onClick={() => edit({ id: p.id, action: "contract", kind: k })}
            >
              + {k}
            </button>
          ))}
        {x && (
          <>
            <select
              aria-label="Thu phóng"
              value={zoom}
              onChange={(e) => scale(Number(e.target.value))}
            >
              {[0.75, 1, 1.25, 1.5].map((z) => (
                <option key={z} value={z}>
                  {z * 100}%
                </option>
              ))}
            </select>
            {editor && (
              <button
                className="ts-btn"
                onClick={async () => {
                  if (await save(p.id, { kind: "print", count: 1 }))
                    window.print();
                }}
              >
                <Printer size={15} />
                In / Lưu PDF
              </button>
            )}
          </>
        )}
      </div>
      {!x || !assignment ? (
        <Empty>
          Chưa có hợp đồng. Ghi nhận hợp đồng gốc trước khi tạo phụ lục.
        </Empty>
      ) : (
        <div className="pp-docs">
          <div className="pp-preview">
            <article style={{ zoom }} className="pp-paper">
              <center>
                <b>VINAKIN GROUP</b>
                <h2>
                  {x.kind === "Phụ lục"
                    ? "PHỤ LỤC HỢP ĐỒNG"
                    : "HỢP ĐỒNG LAO ĐỘNG"}
                </h2>
                Số {x.number}
              </center>
              <p>Đại diện đơn vị · {x.signer}</p>
              <p>
                Người lao động · {p.name} ({p.id})
              </p>
              <p>
                {assignment.title} · {assignment.department} ·{" "}
                {assignment.branch}
              </p>
              <p>Loại · {x.kind}</p>
              <p>
                Hiệu lực từ {dt(x.on)} đến{" "}
                {x.end ? dt(x.end) : "không xác định thời hạn"}
              </p>
              <p>{x.terms}</p>
              <p>
                Quyền lợi và nghĩa vụ theo văn bản đã được hai bên thống nhất.
              </p>
              <small>Dữ liệu giả định · Mẫu minh họa, không dùng để ký</small>
            </article>
          </div>
          <div>
            <section className="pp-box">
              <b>Hợp đồng hiện tại</b>
              <p>{p.contract?.number || "Chưa hiệu lực"}</p>
              <small>
                {p.due === undefined
                  ? ""
                  : p.due < 0
                    ? "Đã hết hạn"
                    : "Còn " + p.due + " ngày"}
              </small>
            </section>
            <section className="pp-box">
              <b>Phiên bản & phụ lục</b>
              {list.map((c, i) => (
                <button
                  className="pp-chip"
                  key={c.number}
                  aria-pressed={i === index}
                  onClick={() => choose(i)}
                >
                  {c.number} · {dt(c.on)}
                </button>
              ))}
              {prev && (
                <button className="pp-link" onClick={() => toggle(!compare)}>
                  So với bản trước
                </button>
              )}
              {compare &&
                prev &&
                (["kind", "on", "end", "signer", "terms"] as const).map(
                  (k) =>
                    x[k] !== prev[k] && (
                      <p key={k}>
                        <del>{prev[k] || "—"}</del> → <mark>{x[k] || "—"}</mark>
                      </p>
                    ),
                )}
            </section>
            <section className="pp-box">
              <b>Lịch sử in</b>
              {d.events
                .filter((e) => e.id === p.id && e.action === "Mở bản in")
                .map((e, i) => (
                  <small key={i}>
                    {new Date(e.at).toLocaleString("vi-VN")}
                  </small>
                ))}
            </section>
          </div>
        </div>
      )}
    </>
  );
}
const titles = {
  edit: "Sửa hồ sơ",
  order: "Ghi nhận quyết định",
  contract: "Hợp đồng và phụ lục",
  gear: "Cấp phát",
  course: "Đào tạo và chứng chỉ",
  stage: "Tiếp nhận nhân viên",
  quit: "Nghỉ việc",
  receive: "Xác nhận nhận",
  return: "Thu hồi",
};
export function RecordForm({
  state: s,
  close,
}: {
  state: Edit;
  close: () => void;
}) {
  const { rows, today, d, save } = useDesk();
  const [id, select] = useState(s.id || rows.find((r) => !r.quit)?.id);
  const p = rows.find((r) => r.id === id);
  const [kind, set] = useState(s.kind || "Điều chuyển");
  if (!p)
    return (
      <Drawer title="Hồ sơ" close={close} error="" dirty={false}>
        <Empty />
      </Drawer>
    );
  const a = s.action,
    f = p.info,
    to = s.to ?? p,
    exit = a === "quit",
    step = exit ? f.exit : f.stage;
  const item = f.gear[s.index ?? -1];
  function submit(data: FormData) {
    if (!p) return;
    const get = (key: string) => read(data, key);
    const action = (c: Change) => void save(p.id, c);
    if (a === "edit")
      action({
        kind: a,
        name: get("name"),
        birthday: get("birthday"),
        benefits: get("benefits"),
        owner: get("owner"),
        due: get("due"),
        files: data.getAll("files").map(String),
      });
    if (a === "order")
      action({
        kind: a,
        value: orderSchema.parse({
          kind,
          number: get("number"),
          signed: get("signed"),
          on: get("on"),
          signer: get("signer"),
          to:
            kind === "Nghỉ việc"
              ? {
                  branch: p.branch,
                  org: p.org,
                  department: p.department,
                  team: p.team,
                  position: p.position,
                  title: p.title,
                  manager: p.manager,
                }
              : Object.fromEntries(
                  [
                    "branch",
                    "org",
                    "department",
                    "team",
                    "position",
                    "title",
                    "manager",
                  ].map((k) => [k, get(k)]),
                ),
        }),
      });
    if (a === "contract")
      action({
        kind: a,
        value: contractSchema.parse(Object.fromEntries(data)),
      });
    if (a === "gear")
      action({
        kind: a,
        value: gearSchema.parse({
          kind: get("kind"),
          item: get("item"),
          qty: Number(get("qty")),
          date: get("date"),
          received: get("received"),
          returned: "",
        }),
      });
    if (a === "course")
      action({
        kind: a,
        value: studySchema.parse({
          ...Object.fromEntries(data),
          percent: Number(get("percent")),
        }),
      });
    if (a === "receive" || a === "return")
      action({ kind: a, index: s.index ?? -1 });
    if (a === "stage" || a === "quit")
      action({
        kind: "stage",
        from: step,
        exit,
        confirmed: data.has("confirm"),
      });
  }
  return (
    <Popup
      key={p.id}
      close={close}
      title={titles[a]}
      submit={submit}
      label={
        a === "order"
          ? "Ghi nhận quyết định"
          : a === "edit"
            ? "Lưu hồ sơ"
            : "Xác nhận"
      }
    >
      {!s.id ? (
        <label>
          Nhân viên
          <select value={id} onChange={(e) => select(e.target.value)}>
            {rows
              .filter((r) => !r.quit)
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} · {r.id}
                </option>
              ))}
          </select>
        </label>
      ) : (
        <b className="pp-all">
          {p.name} · {p.id}
        </b>
      )}
      {a === "edit" && (
        <>
          <Field name="name" label="Họ và tên" value={p.name} />
          <Field
            name="birthday"
            type="date"
            optional
            label="Ngày sinh"
            value={f.birthday}
          />
          <Field name="owner" label="Người phụ trách" value={f.owner} />
          <Field
            name="due"
            label="Hạn xử lý"
            type="date"
            optional
            value={f.due}
          />
          <Field name="benefits" label="Phúc lợi" optional value={f.benefits} />
          <fieldset className="pp-all">
            <legend>Giấy tờ đã nộp · Chỉ đánh dấu trạng thái</legend>
            {d.docs.map((x) => (
              <label className="pp-check" key={x}>
                <input
                  type="checkbox"
                  name="files"
                  value={x}
                  defaultChecked={f.files.includes(x)}
                />
                {x}
              </label>
            ))}
          </fieldset>
          <small className="pp-all">
            Chức danh và đơn vị thay đổi bằng quyết định. Ca hiện tại ·{" "}
            {shifts[p.shift]}.
          </small>
        </>
      )}
      {a === "order" && (
        <>
          <label>
            Loại quyết định
            <select value={kind} onChange={(e) => set(e.target.value)}>
              {orderSchema.shape.kind.options.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <Field name="number" label="Số quyết định" />
          <Field
            name="signed"
            label="Ngày ban hành"
            type="date"
            value={today}
          />
          <Field name="on" label="Ngày hiệu lực" type="date" value={today} />
          <Field name="signer" label="Người ký" />
          {kind !== "Nghỉ việc" && (
            <>
              <p className="pp-all">
                Hiện tại · {p.title} · {p.department} · {p.branch}. Kiểm tra
                thông tin mới bên dưới.
              </p>
              <Field
                name="branch"
                label="Chi nhánh"
                options={offices}
                value={to.branch}
              />
              <Field name="org" label="Khối" options={units} value={to.org} />
              <Field
                name="department"
                label="Phòng ban"
                value={to.department}
              />
              <Field name="team" label="Bộ phận" value={to.team} />
              <Field name="position" label="Vị trí" value={to.position} />
              <Field name="title" label="Chức danh" value={to.title} />
              <Field
                name="manager"
                label="Quản lý trực tiếp"
                optional
                value={to.manager}
                options={{
                  "": "Không có",
                  ...Object.fromEntries(
                    rows
                      .filter((x) => x.active && x.id !== id)
                      .map((x) => [x.id, x.name + " · " + x.id]),
                  ),
                }}
              />
            </>
          )}
          <label className="pp-check pp-all">
            <input required type="checkbox" />
            Quyết định đã được duyệt bên ngoài.{" "}
            {kind === "Nghỉ việc"
              ? "Đưa vào hàng bàn giao, mô phỏng khóa truy cập từ ngày hiệu lực."
              : ""}
          </label>
        </>
      )}
      {a === "contract" && (
        <>
          <Field
            label="Loại văn bản"
            name="kind"
            value={s.kind === "Hợp đồng" ? "Xác định thời hạn" : s.kind}
            options={contractSchema.shape.kind.options}
          />
          <Field name="number" label="Số văn bản" />
          <Field name="on" type="date" value={today} label="Ngày hiệu lực" />
          <Field
            name="end"
            type="date"
            optional
            label="Ngày hết hạn (nếu có)"
          />
          <Field name="signer" label="Người ký" />
          <Field
            name="terms"
            label="Nội dung tóm tắt"
            value="Theo vị trí công tác"
          />
          <label className="pp-check pp-all">
            <input type="checkbox" required />
            Văn bản đã duyệt bên ngoài. Không nhập thông tin lương, giấy tờ cá
            nhân hoặc chữ ký.
          </label>
        </>
      )}
      {a === "gear" && (
        <>
          <Field
            name="kind"
            label="Loại"
            value={s.kind}
            options={gearSchema.shape.kind.options}
          />
          <Field name="item" label="Tên vật phẩm" />
          <Field name="qty" label="Số lượng" type="number" value={1} min={1} />
          <Field name="date" label="Ngày cấp" type="date" value={today} />
          <Field name="received" label="Ngày nhận" type="date" optional />
        </>
      )}
      {a === "course" && (
        <>
          <Field name="name" label="Tên khóa học / chứng chỉ" />
          <Field
            name="issued"
            label="Ngày ghi nhận"
            type="date"
            value={today}
          />
          <Field name="end" label="Hạn chứng chỉ" type="date" optional />
          <Field
            name="percent"
            label="Tiến độ (%)"
            type="number"
            min={0}
            max={100}
            value={100}
          />
        </>
      )}
      {item && (
        <p>
          {item.item} × {item.qty} · {dt(today)}
        </p>
      )}
      {(a === "stage" || a === "quit") && (
        <>
          <p className="pp-all">
            {(exit ? exitStages : intakeStages)[step]} →{" "}
            {(exit ? exitStages : intakeStages)[step + 1]}
          </p>
          <label className="pp-check pp-all">
            <input type="checkbox" name="confirm" required />
            {(exit ? exitChecks : checks)[step]}
          </label>
        </>
      )}
    </Popup>
  );
}
export function SettingsForm() {
  const { d, save, book } = useDesk();
  return (
    <form
      className="pp-box pp-settings"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const nums = (prefix: string) =>
          Object.fromEntries(
            Array.from(data)
              .filter(([k, v]) => k.startsWith(prefix) && v !== "")
              .map(([k, v]) => [k.slice(prefix.length), Number(v)]),
          );
        void save("", {
          kind: "settings",
          targets: nums("target."),
          reminders: nums("alert."),
          docs: read(data, "documents")
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean),
          handover: data.has("handover"),
        });
      }}
    >
      <h3>Danh mục hồ sơ</h3>
      <p>
        Áp dụng cho {book.staff.length} hồ sơ. Mục bỏ trống là chưa cấu hình.
      </p>
      <label>
        Giấy tờ bắt buộc, cách nhau bằng dấu phẩy
        <input name="documents" required defaultValue={d.docs.join(", ")} />
      </label>
      <label className="pp-check">
        <input
          type="checkbox"
          name="handover"
          defaultChecked={book.config.requireHandover}
        />
        Yêu cầu bước bàn giao khi tiếp nhận
      </label>
      <h3>Nhắc trước hạn · số ngày</h3>
      <div className="pp-fields">
        {noticeTypes
          .filter((x) => !["Đối chiếu mã", "Tài sản", "Giấy tờ"].includes(x))
          .map((x) => (
            <Field
              name={"alert." + x}
              key={x}
              label={x}
              type="number"
              min={0}
              max={366}
              value={d.reminders[x] ?? ""}
              optional
            />
          ))}
      </div>
      <p>
        Giấy tờ thiếu, mã chưa xác minh và tài sản chưa thu hồi khi nghỉ được
        báo ngay.
      </p>
      <h3>Định biên theo chi nhánh và khối</h3>
      <div className="pp-fields">
        {offices.flatMap((o) =>
          Object.entries(units).map(([k, name]) => (
            <Field
              name={"target." + o + "-" + k}
              key={o + k}
              label={o + " · " + name}
              type="number"
              min={0}
              value={d.targets[o + "-" + k] ?? ""}
              optional
            />
          )),
        )}
      </div>
      <div className="ts-actions">
        <button className="ts-btn ts-main">Lưu thiết lập</button>
      </div>
    </form>
  );
}
