import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { planNotes } from "./logic/today";
import { Camera, MapPin, Plus, X, Trash2 } from "lucide-react";
import { monday, flags, issues, type Op, type Trip, type Stop, type Visit, type Cost } from "./logic/routes";
import { timeText, dateText } from "./logic/summary";
import type { BoardProps, Capture } from "./types";
export type Mode = "plan" | "extra" | "in" | "out" | "decide" | "expense" | "review" | "finish" | "proof" | "link";
const titles = {
  plan: "Kế hoạch tuần",
  extra: "Ghé ngoài kế hoạch",
  in: "Check-in",
  out: "Check-out",
  decide: "Duyệt tuyến",
  expense: "Thêm chi phí",
  review: "Xác minh lượt ghé",
  finish: "Báo cáo cuối tuyến",
  proof: "Xem bằng chứng",
  link: "Gắn hồ sơ kinh doanh",
};
export type Target = { mode: Mode; r?: Trip; s?: Stop; proof?: Visit | Cost };
function Field({
  label,
  name,
  required = false,
  wide = false,
}: {
  label: string;
  name: string;
  required?: boolean;
  wide?: boolean;
}) {
  return (
    <label className={wide ? "vt-wide" : ""}>
      {label}
      {required ? " *" : ""}
      {wide ? (
        <textarea name={name} required={required} maxLength={name === "reason" ? 240 : 1024} rows={3} />
      ) : (
        <input name={name} required={required} maxLength={240} />
      )}
    </label>
  );
}
function Proof({ p, r, file }: { p: BoardProps; r: Trip; file: Visit | Cost }) {
  const [data, show] = useState<Capture>();
  const [err, warn] = useState("");
  const [reason, change] = useState("");
  return (
    <section className="vt-stack">
      {data ? (
        <>
          {data.photo &&
            // eslint-disable-next-line @next/next/no-img-element -- never send private data to an image optimizer
            (p.demo ? <SamplePhoto /> : <img className="vt-photo" src={data.photo} alt="Bằng chứng lượt ghé" />)}
          {data.position && (
            <p>
              GPS · {data.position.lat.toFixed(6)}, {data.position.lng.toFixed(6)} · ±
              {Math.round(data.position.accuracy)} m
            </p>
          )}
          {"received" in file && (
            <small>
              Thiết bị {timeText(file.at)} · Máy chủ nhận {timeText(file.received)}{" "}
              {file.offline ? " · Ngoại tuyến" : ""}
            </small>
          )}
        </>
      ) : (
        <>
          <p>Việc mở ảnh và vị trí được ghi nhật ký. Chỉ sử dụng để đối chiếu công việc.</p>
          <label>
            Lý do xem
            <input value={reason} maxLength={160} onChange={(e) => change(e.target.value)} />
          </label>
          <button
            type="button"
            disabled={!reason.trim()}
            onClick={async () => {
              try {
                show(await p.reveal(r.id, file.id, reason.trim()));
              } catch {
                warn("Bằng chứng đã hết hạn hoặc bạn không có quyền xem.");
              }
            }}
          >
            Mở bằng chứng
          </button>
          {err && <p role="alert">{err}</p>}
        </>
      )}
    </section>
  );
}
export function SamplePhoto() {
  return (
    <svg className="vt-photo" viewBox="0 0 380 145" role="img" aria-label="Ảnh minh họa cửa hàng">
      <rect width="380" height="145" fill="#b7d8dc" />
      <path d="M0 128V72H85V128M272 127V47H380V127" fill="#89a6ae" />
      <path d="M0 125H380V145H0" fill="#657887" />
      <path d="M68 125V16H312V125" fill="#e7dbc6" />
      <path d="M62 14H318V54H62" fill="#133966" />
      <text x="190" y="40" fill="#fff1bc" textAnchor="middle" fontWeight="bold" fontSize="17">
        VinaKIN
      </text>
      {[78, 136, 194, 252].map((x) => (
        <g key={x}>
          <rect x={x} y="60" width="50" height="65" fill="#264968" />
          <path d={"M" + (x + 2) + " 121v-58h46z"} fill="#577e94" />
        </g>
      ))}
      <rect x="5" y="114" width="119" height="25" rx="5" fill="#082449" />
      <text x="13" y="131" fill="white" fontSize="12">
        Ảnh minh họa
      </text>
    </svg>
  );
}
export function EventLine({ event: e, open }: { event: Visit; open: () => void }) {
  return (
    <div className="vt-row">
      <span>
        <b>
          {e.kind === "in" ? "Đến" : "Rời"} · {timeText(e.at)}
        </b>
        <small>
          {e.distance === null ? "Chưa có khoảng cách" : Math.round(e.distance) + " m từ điểm hẹn"} ·{" "}
          {e.accuracy === null ? "Thiếu GPS" : "±" + Math.round(e.accuracy) + " m"}
          {e.reason && " · " + e.reason}
        </small>
      </span>
      {(e.photo || e.accuracy !== null) && (
        <button type="button" onClick={open}>
          <Camera size={15} /> {e.photo ? "Ảnh" : "GPS"}
        </button>
      )}
    </div>
  );
}
export function VisitDialog({
  p,
  t,
  close,
  saved,
}: {
  p: BoardProps;
  t: Target;
  close: () => void;
  saved: (r: Trip, mode: Mode) => void;
}) {
  const { r, s, mode, proof } = t;
  const modal = useRef<HTMLDialogElement>(null),
    lock = useRef(false);
  const [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [dirty, touch] = useState(false),
    [leaving, ask] = useState(false);
  const [capture, change] = useState<Capture>();
  const [week, setWeek] = useState(r?.week ?? monday(p.today)),
    [city, filter] = useState("");
  const options = p.clients.filter((c) => !city || c.city === city);
  const newPoint = (i: number) => ({
    id: crypto.randomUUID(),
    customer: p.preselect || options[0]?.id || "",
    day: week === monday(p.today) ? p.today : week,
    time: String(8 + (i % 15)).padStart(2, "0") + ":00",
    site: "",
  });
  const [points, edit] = useState(() =>
    mode === "plan" && r
      ? r.stops.map(({ id, customer, day, time, site }) => ({ id, customer, day, time, site }))
      : mode === "plan" && p.legacy
        ? p.legacy.split(" → ").map((x, i) => ({ ...newPoint(i), site: x, customer: "" }))
        : [newPoint(0)],
  );
  const [key] = useState(() => crypto.randomUUID()),
    [route] = useState(() => r?.id ?? crypto.randomUUID());
  const [choice, choose] = useState("yes");
  useEffect(() => {
    const node = modal.current!;
    node.showModal();
    return () => node.close();
  }, []);
  function leave() {
    if (!lock.current) {
      if (dirty && mode !== "proof" && !leaving) ask(true);
      else close();
    }
  }
  function make(f: FormData): Op {
    const get = (name: string) => String(f.get(name) || "").trim();
    switch (mode) {
      case "plan":
        return { action: mode, week, title: get("title"), points };
      case "extra":
        return { action: mode, point: points[0], reason: get("reason") };
      case "in":
      case "out": {
        if (!capture) throw Error("Hãy ghi nhận tại điểm hoặc chọn giải trình.");
        const record = { ...capture, stop: s!.id, reason: get("reason") };
        return mode === "in"
          ? { action: "in", ...record }
          : {
              action: "out",
              ...record,
              report: {
                person: get("person"),
                stock: get("stock"),
                needs: get("needs"),
                brand: get("brand"),
                feedback: get("feedback"),
                result: get("result"),
                next: get("next") || undefined,
              },
            };
      }
      case "decide":
        return { action: mode, accept: choice === "yes", reason: get("reason") };
      case "review":
        return {
          action: mode,
          accept: choice === "yes",
          reason: get("reason"),
          stop: s!.id,
          verifySite: get("verifySite") === "on",
        };
      case "expense":
        return {
          action: mode,
          category: get("category") as Cost["category"],
          amount: Number(get("amount")),
          note: get("note"),
          photo: capture?.photo,
        };
      case "finish":
        return { action: mode, summary: get("summary") };
      case "link":
        return { action: mode, stop: s!.id, record: get("record") };
      default:
        throw Error("Kiểm tra thao tác.");
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (lock.current || mode === "proof" || leaving) return;
    try {
      lock.current = true;
      wait(true);
      warn("");
      const next = await p.send({ key, route, version: r?.version ?? 0, op: make(new FormData(e.currentTarget)) });
      saved(next, mode);
    } catch (err) {
      warn(
        err instanceof Error && err.name !== "ZodError"
          ? err.message
          : "Kiểm tra các trường bắt buộc, thời gian và điểm ghé.",
      );
    } finally {
      wait(false);
      lock.current = false;
    }
  }
  const reason = (must: boolean) => <Field label="Lý do / giải trình" name="reason" wide required={must} />;
  const captureBox = (kind: "in" | "out" | "expense") => (
    <p.CapturePanel
      mode={kind}
      onChange={(v) => {
        change(v);
        touch(true);
      }}
      value={capture}
    />
  );
  const preview =
    mode === "decide"
      ? r?.stops
      : mode === "plan"
        ? points
        : mode === "extra"
          ? [...(r?.stops ?? []), ...points]
          : undefined;
  const warnings = preview ? planNotes(p.routes, p.clients, r?.owner ?? p.actor.id, route, preview) : [];
  let body: ReactNode;
  if (mode === "plan" || mode === "extra")
    body = (
      <>
        {mode === "plan" && (
          <>
            <label>
              Tên tuyến *<input required name="title" maxLength={200} defaultValue={r?.title} />
            </label>
            <label>
              Tuần bắt đầu từ thứ Hai
              <input
                type="date"
                required
                value={week}
                onChange={(e) => {
                  if (e.target.value) {
                    const w = monday(e.target.value);
                    setWeek(w);
                    edit(points.map((x) => ({ ...x, day: w })));
                  }
                }}
              />
            </label>
          </>
        )}
        {p.legacy && (
          <p className="vt-note">Đã đọc các điểm văn bản. Chọn lại khách hàng tương ứng trước khi lưu.</p>
        )}
        <label>
          Lọc khách theo tỉnh
          <select value={city} onChange={(e) => filter(e.target.value)}>
            <option value="">Tất cả khu vực</option>
            {[...new Set(p.clients.map((x) => x.city).filter(Boolean))].sort().map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        {points.map((point, i) => {
          const patch = (value: Partial<typeof point>) =>
            edit(points.map((x, j) => (i === j ? { ...x, ...value } : x)));
          return (
            <section key={point.id} className="vt-box vt-stack">
              <div className="vt-row">
                <b>Điểm {i + 1}</b>
                {points.length > 1 && (
                  <button
                    type="button"
                    aria-label="Bỏ điểm"
                    onClick={() => {
                      edit(points.filter((x) => x !== point));
                      touch(true);
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
              <label>
                Khách hàng *
                <select required value={point.customer} onChange={(e) => patch({ customer: e.target.value })}>
                  <option value="">Chọn khách</option>
                  {p.clients
                    .filter((x) => x.id === point.customer || options.includes(x))
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} · {c.city}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Đại lý / công trình *
                <input
                  maxLength={240}
                  required
                  value={point.site}
                  onChange={(e) => patch({ site: e.target.value })}
                  placeholder="Tên điểm gặp khách"
                />
              </label>
              <div className="vt-grid">
                <label>
                  Ngày hẹn
                  <input type="date" required value={point.day} onChange={(e) => patch({ day: e.target.value })} />
                </label>
                <label>
                  Giờ hẹn
                  <input
                    type="time"
                    required
                    value={point.time}
                    onChange={(e) => patch({ time: e.target.value })}
                  />
                </label>
              </div>
            </section>
          );
        })}
        {mode === "plan" ? (
          <button
            type="button"
            onClick={() => {
              edit([...points, newPoint(points.length)]);
              touch(true);
            }}
          >
            <Plus size={16} /> Thêm điểm đến
          </button>
        ) : (
          reason(true)
        )}
      </>
    );
  if (mode === "in" || mode === "out")
    body = (
      <>
        <div className="vt-row">
          <span>
            <MapPin size={16} /> {s!.site} · {dateText(s!.day)} · {s!.time}
          </span>
        </div>
        {captureBox(mode)}
        {reason(!!capture && (!capture.photo || !capture.position || s!.extra))}
        {mode === "out" && (
          <div className="vt-grid">
            <Field name="person" label="Người đã gặp" />
            <Field name="stock" label="Tồn tại đại lý" />
            <Field label="Nhu cầu" name="needs" />
            <Field name="brand" label="Thương hiệu" />
            <Field name="feedback" label="Phản hồi, đối thủ" />
            <label>
              Hẹn chăm sóc
              <input type="date" name="next" />
            </label>
            <Field label="Kết quả làm việc" name="result" required wide />
          </div>
        )}
      </>
    );
  if (mode === "review" || mode === "decide")
    body = (
      <>
        <b>{s?.site ?? r?.title}</b>
        {s ? (
          <>
            <p>
              {issues(s)
                .map((x) => flags[x])
                .join(" · ")}
            </p>
            {s.events.map((x) => (
              <p key={x.id}>
                {timeText(x.at)} · {x.reason || "Không có ghi chú"}
              </p>
            ))}
            <p>{s.report?.result}</p>
          </>
        ) : (
          r?.stops.map((x) => (
            <span key={x.id}>
              {dateText(x.day)} · {x.time} · {x.site}
            </span>
          ))
        )}
        <label>
          Quyết định
          <select value={choice} onChange={(e) => choose(e.target.value)}>
            <option value="yes">Chấp thuận</option>
            <option value="no">{s ? "Không công nhận" : "Trả lại để sửa"}</option>
          </select>
        </label>
        {s && !p.demo && choice === "yes" && s.events[0].issues.join() === "NEW" && (
          <label>
            <input type="checkbox" name="verifySite" /> Tôi đã đối chiếu vị trí đến và xác nhận làm mốc cho điểm
            này.
          </label>
        )}
        {reason(mode === "review" || choice === "no")}
      </>
    );
  if (mode === "expense")
    body = (
      <>
        <label>
          Loại chi phí
          <select name="category">
            {["Di chuyển", "Cầu đường, gửi xe", "Lưu trú", "Tiếp khách", "Khác"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Số tiền (₫) *<input required name="amount" min="1" type="number" step="1" />
        </label>
        <Field label="Nội dung" name="note" />
        {captureBox("expense")}
        <small>Chi phí chờ đối chiếu, không tự ghi lương hay thanh toán.</small>
      </>
    );
  if (mode === "finish")
    body = (
      <>
        <Field label="Kết quả chuyến và lý do bỏ qua điểm chưa ghé (nếu có)" name="summary" wide required />
        <small>Sau khi kết thúc, điểm chưa ghé vẫn được báo cáo riêng.</small>
      </>
    );
  if (mode === "proof") body = <Proof p={p} r={r!} file={proof!} />;
  const used =
    mode === "link" ? new Set(p.routes.flatMap((route) => route.stops.flatMap((stop) => stop.links))) : undefined;
  const available = used ? p.links.filter((l) => l.customer === s?.customer && !used.has(l.id)) : [];
  if (mode === "link")
    body = (
      <label>
        Hồ sơ của khách
        <select name="record" required>
          <option value="">Chọn hồ sơ</option>
          {available.map((l) => (
            <option key={l.id} value={l.id}>
              {l.id}
            </option>
          ))}
        </select>
        {!available.length && (
          <small>Không còn hồ sơ cùng khách có thể gắn. Mỗi hồ sơ chỉ gắn với một lượt ghé.</small>
        )}
      </label>
    );
  return (
    <dialog
      className="vt-modal panel"
      aria-label={titles[mode]}
      ref={modal}
      onCancel={(e) => {
        e.preventDefault();
        if (leaving) ask(false);
        else leave();
      }}
    >
      <form onSubmit={submit} onChange={() => touch(true)}>
        <header className="vt-row">
          <strong>{titles[mode]}</strong>
          <button type="button" aria-label="Đóng" onClick={leave}>
            <X size={17} />
          </button>
        </header>
        <div className="vt-stack vt-middle">
          {body}
          {!!warnings.length && (
            <section className="vt-note" role="status">
              <b>Đối chiếu lịch trước khi xác nhận</b>
              {warnings.map((t) => (
                <p key={t}>{t}</p>
              ))}
            </section>
          )}
        </div>
        {error && (
          <div role="alert" className="vt-note">
            {error}
          </div>
        )}
        <footer className="vt-actions">
          {leaving ? (
            <>
              <b>Bỏ thay đổi?</b>
              <button type="button" onClick={() => ask(false)}>
                Tiếp tục sửa
              </button>
              <button type="button" onClick={close}>
                Bỏ thay đổi
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={leave}>
                Đóng
              </button>
              {mode !== "proof" && (
                <button
                  type="submit"
                  className="vt-main"
                  disabled={busy || (mode === "link" && !available.length)}
                >
                  {busy
                    ? "Đang lưu…"
                    : mode === "in"
                      ? "Xác nhận check-in"
                      : mode === "out"
                        ? "Xác nhận check-out"
                        : mode === "plan"
                          ? "Lưu kế hoạch"
                          : "Xác nhận"}
                </button>
              )}
            </>
          )}
        </footer>
      </form>
    </dialog>
  );
}
