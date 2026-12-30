import { useState } from "react";
import {
  BadgeCheck,
  ChevronRight,
  ClipboardCheck,
  ShieldCheck,
  Network,
  FileCheck2,
  CheckCircle2,
  CircleDashed,
} from "lucide-react";
import { Field, Popup, useDesk, dt } from "./Desk";
import {
  standardGroups,
  standardLabels,
  standardSchema,
  type Standard,
} from "../logic/standards";
import { latestProof, readiness } from "../logic/readiness";
import type { Row } from "../logic/directory";
import { exitStages, intakeStages } from "../logic/people-data";
type View = { p: Row; move: (tab: number) => void };

export function QualitySummary({ p, move }: View) {
  const { editor, d, today } = useDesk();
  if (!editor) return null;
  const q = readiness(p, d, today);
  const items = [
    {
      title: "Thông tin đã khai",
      detail: q.gaps.length
        ? q.gaps.length + " mục cần bổ sung"
        : "Đủ thông tin chính",
      score: q.complete,
      icon: ClipboardCheck,
      tab: 9,
    },
    {
      title: "Đã xác minh",
      detail: q.verified.length + " / " + d.docs.length + " giấy tờ",
      score: q.proof,
      icon: FileCheck2,
      tab: 4,
    },
    {
      title: p.quit ? "Bàn giao" : "Điều kiện chính thức",
      detail: p.quit
        ? exitStages[p.info.exit]
        : q.ready
          ? "Đủ điều kiện"
          : q.blocks.length + " nhóm cần kiểm tra",
      score: p.quit
        ? p.info.exit * 25
        : Math.round(100 * (1 - q.blocks.length / (p.joined > today ? 5 : 4))),
      icon: BadgeCheck,
      tab: 9,
    },
  ];
  return (
    <div className="pq-summary" aria-label="Chất lượng dữ liệu">
      {items.map(({ title, detail, score, icon: Icon, tab }) => (
        <button key={title} onClick={() => move(tab)}>
          <span>
            <Icon size={16} />
            {title}
          </span>
          <strong>{score}%</strong>
          <progress value={score} max={100} />
          <small>
            {detail} <ChevronRight size={14} />
          </small>
        </button>
      ))}
    </div>
  );
}

function StandardForm({ p, close }: { p: Row; close: () => void }) {
  const { save } = useDesk();
  const [error, warn] = useState("");
  function submit(f: FormData) {
    const data = Object.fromEntries([...f].filter(([, v]) => String(v).trim()));
    const parsed = standardSchema.safeParse(data);
    if (!parsed.success) {
      const key = parsed.error.issues[0].path[0] as keyof Standard;
      warn(
        "Kiểm tra " +
          standardLabels[key] +
          ". Mã gồm 2–40 ký tự chữ, số, dấu gạch dưới hoặc gạch ngang.",
      );
      document
        .querySelector<HTMLInputElement>('dialog[open] [name="' + key + '"]')
        ?.focus();
      return;
    }
    warn("");
    void save(p.id, { kind: "standard", values: parsed.data }).then((ok) => {
      if (ok) close();
    });
  }
  return (
    <Popup
      close={close}
      title={"Dữ liệu chuẩn · " + p.id}
      submit={submit}
      label="Lưu dữ liệu chuẩn"
    >
      <div className="pp-all pp-info">
        Chỉ ghi dữ liệu giả định và mã đối chiếu. Thay đổi mã sẽ tạo yêu cầu
        kiểm tra ở Đấu nối. Không nhập số định danh, tài khoản ngân hàng hoặc
        lương.
      </div>
      {error && (
        <div className="pp-all ts-error" role="alert">
          {error}
        </div>
      )}
      {standardGroups.map(([name, keys], i) =>
        i === 5 && !p.quit ? null : (
          <section className="pp-all pi-section" key={name}>
            <h3>{name}</h3>
            <div className="pp-fields">
              {keys.map((k) => {
                const options =
                  k === "gender"
                    ? standardSchema.shape.gender.unwrap().options
                    : k === "evaluation"
                      ? standardSchema.shape.evaluation.unwrap().options
                      : undefined;
                const type =
                  k === "lockedAt"
                    ? "datetime-local"
                    : ["evaluated", "started"].includes(k)
                      ? "date"
                      : "text";
                const current = p.info.standard?.[k] ?? "";
                if (
                  p.info.officialOn &&
                  [
                    "evaluation",
                    "reviewer",
                    "evaluated",
                    "evidence",
                    "started",
                  ].includes(k)
                )
                  return (
                    <label key={k}>
                      {standardLabels[k]}
                      <input readOnly value={current} name={k} />
                    </label>
                  );
                return (
                  <Field
                    key={k}
                    name={k}
                    label={standardLabels[k]}
                    type={type}
                    value={current}
                    optional
                    options={options ? ["", ...options] : undefined}
                  />
                );
              })}
            </div>
          </section>
        ),
      )}
    </Popup>
  );
}
export function Proof({ p, item }: { p: Row; item: string }) {
  const { editor, save } = useDesk();
  const [show, toggle] = useState(false);
  if (latestProof(p, item))
    return <span className="pp-badge good">Đã xác minh</span>;
  if (
    !editor ||
    p.info.requests?.some(
      (x) => x.item === item && x.state !== "Đã xác minh" && x.versions.length,
    )
  )
    return null;
  return (
    <>
      <button
        className="pp-link"
        onClick={() => toggle(true)}
        aria-label={"Đối chiếu bản giấy " + item}
      >
        Đối chiếu bản giấy
      </button>
      {show && (
        <Popup
          title={"Đối chiếu · " + item}
          close={() => toggle(false)}
          label="Xác nhận đối chiếu"
          submit={(data) =>
            void save(p.id, {
              kind: "original",
              item,
              note: String(data.get("note")).trim(),
            }).then((ok) => {
              if (ok) toggle(false);
            })
          }
        >
          <div className="pp-info pp-all">
            {p.name} · {p.id}. Chỉ ghi mã biên nhận nội bộ, không ghi số giấy
            tờ.
          </div>
          <Field name="note" label="Mã biên nhận" />
          <label className="pp-check pp-all">
            <input type="checkbox" required />
            Đã đối chiếu bản gốc với đúng người
          </label>
        </Popup>
      )}
    </>
  );
}
export function Readiness({ p, move }: View) {
  const { d, today, editor, edit, go, linked, demo, payroll, link, book } =
    useDesk();
  const [show, set] = useState(false);
  if (!editor) return null;
  const q = readiness(p, d, today),
    s = p.info.standard;
  const packets = d.packets?.filter((x) => x.id === p.id) ?? [];
  const tasks = book.tasks.filter(
    (t) =>
      (t.tech === p.id || t.sales === p.id) && t.stage < 3 && t.cancel !== 3,
  );
  const stage = p.quit ? p.info.exit : p.info.stage;
  const steps = p.quit ? exitStages : intakeStages;
  const links = [
    ["VinaKIN ID", s?.account],
    ["Chấm công & Đơn từ", s?.attendance || p.id],
    ["Bảng lương", s?.payroll || p.id],
    ["Workflow", p.id],
    ["CRM Kinh doanh", p.id],
    ["Kho", p.id],
    ["VinaKIN CHAT", p.id],
  ];
  return (
    <div className="pq-body">
      <section className="pp-box">
        <div className="pp-bar">
          <h3 className="pp-grow">Vòng đời nhân viên</h3>
          {p.info.exit === 4 && s?.receipt && s.lockedAt && s.returnedTo ? (
            <span className="pp-badge good">Đã chốt bàn giao</span>
          ) : (
            <button className="ts-btn ts-main" onClick={() => set(true)}>
              Cập nhật dữ liệu chuẩn
            </button>
          )}
        </div>
        <ol className="pq-route">
          {steps.map((label, i) => (
            <li
              key={label}
              aria-current={i === stage ? "step" : undefined}
              className={i < stage ? "past" : ""}
            >
              {label}
            </li>
          ))}
        </ol>
        {p.info.officialOn && (
          <small>Chính thức từ {dt(p.info.officialOn)}</small>
        )}
        {p.quit ? (
          <p>
            {p.quit.reason || "Chưa có lý do nghỉ"} · {dt(p.quit.on)} ·{" "}
            {p.debt.length} mục chưa thu hồi
          </p>
        ) : (
          <>
            <div className="pq-list">
              {[
                ["Thông tin tiếp nhận", q.gaps.join(", "), 9],
                ["Đối chiếu giấy tờ", q.missing.join(", "), 4],
                [
                  "Hợp đồng",
                  q.blocks.find((x) => x.startsWith("Cần hợp đồng")),
                  1,
                ],
                [
                  "Kết quả thử việc",
                  q.blocks.find((x) => x.startsWith("Cần đánh giá")),
                  9,
                ],
              ].map(([title, issue, tab]) => (
                <button
                  key={title}
                  onClick={() => (tab === 9 ? set(true) : move(Number(tab)))}
                >
                  {issue ? (
                    <CircleDashed size={19} />
                  ) : (
                    <CheckCircle2 size={19} />
                  )}
                  <span>
                    <b>{title}</b>
                    <small>{issue || "Đã kiểm tra"}</small>
                  </span>
                  <ChevronRight size={16} />
                </button>
              ))}
            </div>
            {p.joined > today && (
              <p>Chưa đến ngày nhận việc. Nhân sự có thể nhận hộ bản nộp.</p>
            )}
          </>
        )}
        <div className="pp-bar">
          {!p.left && (
            <button
              className="ts-btn"
              onClick={() => edit({ id: p.id, action: "edit" })}
            >
              Sửa thông tin liên hệ
            </button>
          )}
          {stage < steps.length - 1 && (
            <button
              className="ts-btn"
              onClick={() =>
                edit({ id: p.id, action: p.quit ? "quit" : "stage" })
              }
            >
              Chuyển bước · {steps[stage + 1]}
            </button>
          )}
          <button className="pp-link" onClick={() => move(8)}>
            Nhật ký hồ sơ
          </button>
        </div>
      </section>
      <section className="pp-box">
        <div className="pp-bar">
          <h3 className="pp-grow">
            <Network size={16} /> Liên kết ứng dụng
          </h3>
          <button
            className="pp-link"
            onClick={() => go({ tab: "sync", person: p.id })}
          >
            Đối chiếu · {packets.length} lượt
          </button>
        </div>
        <div className="pq-grid">
          {links.map(([target, code]) => {
            const last = packets.find((x) => x.target === target);
            const status =
              target === "Chấm công & Đơn từ" && !demo
                ? linked.has(code ?? "")
                  ? "Khớp mã"
                  : "Chưa khớp mã"
                : target === "Bảng lương" && payroll
                  ? payroll.has(code ?? "")
                    ? payroll.get(code ?? "")
                      ? "Khớp mã · Đang làm"
                      : "Khớp mã · Đã nghỉ"
                    : "Chưa khớp mã"
                  : undefined;
            return (
              <div key={target}>
                <small>{target}</small>
                <b>{code || "Chưa gắn mã"}</b>
                <small>
                  {status || last?.status || "Chưa đối chiếu"} {last?.receipt}
                </small>
                {target === "Workflow" && (
                  <button className="pp-link" onClick={() => move(7)}>
                    {tasks.length} việc cần theo dõi
                  </button>
                )}
                {target === "Chấm công & Đơn từ" && !demo && (
                  <a
                    className="pp-link"
                    href={
                      link("hr") +
                      (linked.has(code || "") ? "#people?linked=1" : "#people")
                    }
                    onClick={() => {
                      if (code && linked.has(code))
                        sessionStorage.setItem("vk.people.open", code);
                    }}
                  >
                    Mở Chấm công
                  </a>
                )}
                {target === "Bảng lương" && !demo && (
                  <a className="pp-link" href={link("payroll")}>
                    Mở Bảng lương
                  </a>
                )}
              </div>
            );
          })}
        </div>
        <small>
          Biên nhận thử trong sổ Nhân sự. Chưa thay đổi tài khoản hoặc dữ liệu
          bên ngoài.
        </small>
      </section>
      {standardGroups.map(
        ([title, keys]) =>
          keys.some((k) => s?.[k]) && (
            <section key={title} className="pp-box">
              <h3>{title}</h3>
              <div className="pq-grid">
                {keys.map(
                  (k) =>
                    s?.[k] && (
                      <div key={k}>
                        <small>{standardLabels[k]}</small>
                        <b>
                          {["started", "evaluated"].includes(k)
                            ? dt(s[k])
                            : k === "lockedAt"
                              ? s[k]?.replace("T", " ")
                              : s[k]}
                        </b>
                      </div>
                    ),
                )}
              </div>
            </section>
          ),
      )}
      <section className="pp-box">
        <h3>
          <ShieldCheck size={17} /> Thông tin hạn chế
        </h3>
        <p>
          Định danh, bảo hiểm và tài khoản ngân hàng được tách khỏi mẫu Excel.
          Bản cục bộ không thu thập các giá trị này.
        </p>
      </section>
      {show && <StandardForm p={p} close={() => set(false)} />}
    </div>
  );
}
