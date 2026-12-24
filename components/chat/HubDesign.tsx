import { useId, useState, type MouseEvent } from "react";
import {
  Check,
  ChevronRight,
  CircleAlert,
  Maximize2,
  Pencil,
  ScanLine,
  ShieldCheck,
} from "lucide-react";
import {
  checks,
  decisions,
  versionRows,
  type Decision,
  type Marker,
} from "../../lib/group/chat-hub";
import { localTime } from "../../lib/group/chat-work";
import { eventLabel, titles } from "../../lib/group/model";
import type { Hub } from "./HubContext";

// Parametric illustration of a four-panel glazed opening, never a shop drawing.
export function Elevation({
  finish,
  light,
  plan = false,
}: {
  finish: string;
  light: string;
  plan?: boolean;
}) {
  const id = useId(),
    color =
      finish === "Champagne"
        ? "#bb8c51"
        : finish === "Graphite"
          ? "#293444"
          : finish === "Đồng nâu"
            ? "#83533b"
            : "#c0c7cc";
  const warm = light === "3000K";
  if (plan)
    return (
      <svg
        viewBox="0 0 320 180"
        role="img"
        aria-label="Sơ đồ mặt đứng minh họa"
      >
        <rect width="320" height="180" fill="#123c68" />
        <g stroke="#a3d0fb" fill="none" strokeWidth="1.2">
          <path d="M25 30h270v116H25zM29 34h262v108H29zM25 15h270M25 10v12M295 10v12M310 30v116M305 30h10M305 146h10" />
          {[0, 1, 2, 3].map((i) => (
            <g key={i} transform={"translate(" + (30 + i * 65) + ",35)"}>
              <rect width="64" height="106" />
              <path d="M0 0l64 53-64 53" strokeDasharray="3 3" />
            </g>
          ))}
        </g>
        <text x="160" y="169" textAnchor="middle" fontSize="11" fill="white">
          MẶT ĐỨNG · MINH HỌA
        </text>
      </svg>
    );
  return (
    <svg
      role="img"
      aria-label={"Phối cảnh minh họa " + finish + " · " + light}
      viewBox="0 0 320 180"
    >
      <defs>
        <linearGradient id={id + "glass"} x1="0" y1="0" x2=".4" y2="1">
          <stop stopColor={warm ? "#97afba" : "#7297b3"} />
          <stop offset=".55" stopColor={warm ? "#fae5bd" : "#dae8ec"} />
          <stop offset="1" stopColor="#889f94" />
        </linearGradient>
        <linearGradient id={id + "wall"}>
          <stop stopColor={warm ? "#9a6e44" : "#868f99"} />
          <stop offset=".38" stopColor={warm ? "#ffdda1" : "#ebf0f6"} />
          <stop offset=".9" stopColor={warm ? "#c49a69" : "#a1a8ad"} />
        </linearGradient>
        <linearGradient id={id + "wood"} x2="0" y2="1">
          <stop stopColor={warm ? "#76624f" : "#5a5857"} />
          <stop offset="1" stopColor={warm ? "#c09060" : "#877560"} />
        </linearGradient>
      </defs>
      <rect width="320" height="180" fill={"url(#" + id + "wall)"} />
      <path d="M0 141H320V180H0Z" fill={"url(#" + id + "wood)"} />
      <path d="M49 141H270L303 180H20Z" fill="#fdf2d9" opacity=".35" />
      <path d="M44 13H277V142H44Z" fill="#211e1d" />
      <rect
        x={48}
        y={17}
        width={225}
        height={122}
        fill={"url(#" + id + "glass)"}
      />
      <path
        d="M48 90L86 61L132 95L181 69L193 82L219 72L273 87V128H48"
        fill="#889291"
        opacity=".68"
      />
      <path
        d="M48 89L82 98L120 80L176 106L228 86L273 99V135H48"
        fill="#536a68"
      />
      <path d="M48 105H273V138H48Z" fill="#96b2ba" />
      <path
        d="M96 17H138L76 137H49ZM173 17H182L125 137H115Z"
        fill="white"
        opacity=".18"
      />
      <path
        stroke="#203339"
        strokeWidth="2"
        d="M48 112H273M78 111V141M134 111V141M191 111V141M247 111V141"
      />
      <g stroke={color} fill="none" strokeWidth={5}>
        {[0, 1, 2, 3].map((i) => (
          <rect key={i} x={48 + i * 56} y={17} width={56} height={122} />
        ))}
      </g>
      <path
        d="M155 77v15m10-15v15M47 142h227"
        stroke="#201d1b"
        strokeWidth="2"
      />
      <path
        d="M287 0V150M296 0V150M305 0V150M314 0V150"
        stroke="#4a382b"
        strokeWidth={6}
        opacity=".7"
      />
      <path
        d="M15 131Q30 108 10 81M22 126Q15 90 39 73M23 116Q42 101 41 89"
        stroke="#394733"
        fill="none"
        strokeWidth={3}
      />
      {[
        [14, 85, -25],
        [36, 80, 22],
        [40, 100, 42],
        [21, 97, -15],
        [10, 109, -38],
      ].map(([x, y, r]) => (
        <ellipse
          key={y}
          cx={x}
          cy={y}
          rx={6}
          ry={16}
          transform={"rotate(" + r + " " + x + " " + y + ")"}
          fill="#3f5841"
        />
      ))}
      <path d="M9 124H40L35 154H14Z" fill="#ede4d4" />
      <ellipse cx="220" cy="169" rx="110" ry="9" fill="#493b35" opacity=".35" />
      <path
        d="M210 167L217 133Q220 122 237 124L318 123V180H210Z"
        fill="#dbcebc"
      />
      <path d="M179 177V162Q181 149 194 149H320V180H179Z" fill="#f2e7d7" />
      <path d="M248 149L258 120L291 127L288 150Z" fill={color} />
    </svg>
  );
}
export function Concepts({ h }: { h: Hub }) {
  const t = h.thread;
  if (!t.sample || !t.file)
    return <small>Chưa trình mẫu. Xem bản vẽ tại Tài liệu.</small>;
  const [f, l] = versionRows(t);
  return (
    <div className="ph-variants">
      {(["A", "B"] as const).map((k) => {
        const a = k === "A",
          finish = a ? t.sample?.finish : f.b,
          light = a ? t.sample?.light : l.b;
        return (
          <button
            key={k}
            onClick={() => {
              h.chooseVersion(t.file?.id);
              h.open("compare");
            }}
          >
            <Elevation finish={finish ?? ""} light={light ?? ""} />
            <strong>
              {k} · {finish}
            </strong>
            <small>
              {light} · {a ? (t.obsolete ? "Đã khóa" : "Đã trình") : "Minh họa"}
            </small>
          </button>
        );
      })}
    </div>
  );
}
export function Design({ h }: { h: Hub }) {
  const t = h.thread;
  return (
    <>
      <div className="ph-card">
        <h3>
          <ScanLine size={17} />
          Đối chiếu phương án
        </h3>
        <Concepts h={h} />
        {t.sample && (
          <button
            className="ph-link"
            onClick={() => {
              h.chooseVersion(t.file?.id);
              h.open("compare");
            }}
          >
            So sánh và ghi chú <Maximize2 size={14} />
          </button>
        )}
        <small>
          Hình minh họa theo màu và ánh sáng. Chỉ mẫu đã trình được xét duyệt.
        </small>
      </div>
      <div className="ph-card">
        <h3>Lịch sử trình mẫu</h3>
        <RevisionTable h={h} />
        {t.events
          .filter((e) => e.action.op === "sample" || e.action.op === "review")
          .map((e) => (
            <button key={e.id} className="ph-row" onClick={() => h.jump(e)}>
              <span>
                {eventLabel(e.action)}
                <small>
                  {titles[e.position]} · {localTime(e.at).replace("T", " ")}
                </small>
              </span>
              <ChevronRight size={14} />
            </button>
          ))}
        {!t.sample && <small>Chưa có mẫu để so sánh.</small>}
      </div>
    </>
  );
}
function RevisionTable({ h }: { h: Hub }) {
  const versions = h.thread.events.flatMap((e) => {
    const a = e.action;
    if (a.op !== "sample") return [];
    const drawing = h.v.media.find((m) => m.id === a.drawing);
    return [{ ...a, version: drawing?.version }];
  });
  if (versions.length < 2) return null;
  const prev = versions[versions.length - 2],
    current = versions[versions.length - 1];
  return (
    <div className="ph-table">
      <div>
        <small>So sánh</small>
        <strong>Lần trước</strong>
        <strong>Mới nhất</strong>
      </div>
      {[
        ["Màu", prev.finish, current.finish],
        ["Ánh sáng", prev.light, current.light],
        ["Bản vẽ", "v" + prev.version, "v" + current.version],
      ].map(([label, a, b]) => (
        <div key={label}>
          <small>{label}</small>
          <span>{a}</span>
          <strong className={a !== b ? "ph-diff" : ""}>{b}</strong>
        </div>
      ))}
    </div>
  );
}
export function Comparison({ h }: { h: Hub }) {
  const t = h.thread;
  const [variant, pick] = useState<Marker["variant"]>("A");
  const [point, setPoint] = useState({ x: 50, y: 50 });
  const [note, write] = useState("");
  const [zoom, enlarge] = useState(false);
  const [plan, blueprint] = useState(false);
  const source = t.events
    .filter((e) => e.action.op === "sample" && e.action.drawing === h.version)
    .at(-1)?.action;
  const file = h.v.media.find(
    (m) => m.id === h.version && m.brand === h.p.brand && m.kind === "Bản vẽ",
  );
  if (!file) return <p>Không tìm thấy bản vẽ.</p>;
  const locked =
    file.id !== t.head?.id || file.id !== t.file?.id || t.phase >= 4;
  const rows = versionRows({
    ...t,
    file,
    sample: source?.op === "sample" ? source : undefined,
  });
  const marks = h.book.markers.filter((m) => m.file === file.id);
  function mark(e: MouseEvent<HTMLButtonElement>, k: Marker["variant"]) {
    if (locked || plan) return;
    pick(k);
    const r = e.currentTarget.getBoundingClientRect();
    setPoint(
      e.detail
        ? {
            x: Math.round(((e.clientX - r.left) / r.width) * 100),
            y: Math.round(((e.clientY - r.top) / r.height) * 100),
          }
        : { x: 50, y: 50 },
    );
  }
  return (
    <div className="ph-compare">
      <div className="cw-actions">
        <strong>
          {h.p.name} · v{file.version}
        </strong>
        {locked && <small>Chỉ xem</small>}
        {source && (
          <button onClick={() => blueprint(!plan)}>
            {plan ? "Phối cảnh" : "Mặt đứng"}
          </button>
        )}
        <button onClick={() => enlarge(!zoom)}>
          {zoom ? "Thu nhỏ" : "Phóng to"}
        </button>
      </div>
      <div className={zoom ? "ph-pair large" : "ph-pair"}>
        {source?.op === "sample" && !plan ? (
          (["A", "B"] as const).map((k) => {
            const a = k === "A";
            return (
              <div key={k}>
                <button
                  className="ph-picture"
                  onClick={(e) => mark(e, k)}
                  aria-label={"Đánh dấu mẫu " + k}
                >
                  <Elevation
                    finish={a ? source.finish : rows[0].b}
                    light={a ? source.light : rows[1].b}
                  />
                  {marks.map(
                    (m, i) =>
                      m.variant === k && (
                        <b key={i} style={{ left: m.x + "%", top: m.y + "%" }}>
                          {i + 1}
                        </b>
                      ),
                  )}
                  {!locked && k === variant && (
                    <b
                      className="draft"
                      style={{ left: point.x + "%", top: point.y + "%" }}
                    >
                      +
                    </b>
                  )}
                </button>
                <strong>
                  {a ? "A · Mẫu đã trình" : "B · Mẫu đối chiếu giả định"}
                </strong>
              </div>
            );
          })
        ) : (
          <Elevation plan finish="" light="" />
        )}
      </div>
      {source?.op === "sample" && (
        <div className="ph-table">
          {[
            ["Màu khung", source.finish, rows[0].b],
            ["Ánh sáng", source.light, rows[1].b],
            ["Bản vẽ", "v" + file.version, "Cùng bản vẽ"],
          ].map(([label, a, b]) => (
            <div key={label}>
              <small>{label}</small>
              <strong>{a}</strong>
              <strong>{b}</strong>
            </div>
          ))}
        </div>
      )}
      <small>
        Minh họa kết cấu và sắc độ, không dùng cho thi công. B chưa được trình
        duyệt.
      </small>
      {!locked && !plan && source && (
        <form
          className="ph-note"
          onSubmit={(e) => {
            e.preventDefault();
            if (
              note.trim() &&
              h.save({
                ...h.book,
                markers: [
                  ...h.book.markers,
                  { file: file.id, variant, ...point, text: note.trim() },
                ],
              })
            )
              write("");
          }}
        >
          <input
            required
            aria-label="Ghi chú vị trí"
            placeholder={"Chạm vào ảnh rồi ghi chú mẫu " + variant}
            value={note}
            onChange={(e) => write(e.target.value)}
            maxLength={200}
          />
          <button disabled={!note.trim()}>
            <Pencil size={15} />
            Lưu
          </button>
        </form>
      )}
      {marks.map((m, i) => (
        <p key={i}>
          {i + 1}. {m.variant} · {m.text}
        </p>
      ))}
      {h.issue && <p role="alert">{h.issue}</p>}
    </div>
  );
}
export function Review({ h }: { h: Hub }) {
  const { v, p, thread: t } = h;
  const [mode, choose] = useState<Decision>("Duyệt mẫu");
  const [note, write] = useState("");
  const [ack, setAck] = useState(false);
  const [when, schedule] = useState("");
  const [recipient, assign] = useState("Sale");
  const [error, problem] = useState("");
  const target = checks(v, p, t);
  const current = h.book.needs.filter((n) => !n.done).length;
  const requested = t.events.some(
    (e) =>
      e.position === "dealer" &&
      e.action.op === "message" &&
      e.action.text.toLowerCase().includes("so sánh"),
  );
  const warning = current > 0 || requested;
  const official = mode === "Duyệt mẫu" || mode === "Trả mẫu";
  const ready =
    target.allowed &&
    !h.busy &&
    (mode === "Duyệt mẫu" ? !warning || ack : !!note.trim()) &&
    (mode !== "Hẹn xem lại" || when > localTime(v.now));
  async function send() {
    if (!ready) return;
    const prefix =
      mode === "Hẹn xem lại"
        ? when.replace("T", " ")
        : mode === "Chuyển xử lý"
          ? "@" + recipient
          : "";
    const ok = await h.submit(
      official
        ? { op: "review", accept: mode === "Duyệt mẫu", reason: note.trim() }
        : {
            op: "message",
            internal: true,
            text:
              "[Quyết định · v" +
              t.file?.version +
              "] " +
              mode +
              " " +
              prefix +
              " · " +
              note.trim(),
          },
    );
    if (ok) {
      h.open(null);
      h.go("Lịch sử");
    } else problem("Chưa lưu được. Kiểm tra lại trạng thái phòng.");
  }
  return (
    <div className="ph-review">
      <h3>
        <ShieldCheck size={17} />
        {p.name} · {t.sample?.finish} · {t.sample?.light} · v{t.file?.version}
      </h3>
      {target.rows.map((r) => (
        <p key={r.text}>
          {r.ok ? <Check size={16} /> : <CircleAlert size={16} />}
          {r.text}
        </p>
      ))}
      {warning && (
        <div className="ph-warning">
          {requested
            ? "Khách yêu cầu so sánh hai màu. Hiện chỉ có một mẫu chính thức."
            : current + " yêu cầu chưa hoàn tất."}
        </div>
      )}
      <div className="cw-tabs">
        {decisions.map((d) => (
          <button
            key={d}
            aria-pressed={d === mode}
            onClick={() => {
              choose(d);
              write("");
              setAck(false);
            }}
          >
            {d}
          </button>
        ))}
      </div>
      {mode === "Duyệt mẫu" && warning && (
        <label>
          <input
            type="checkbox"
            checked={ack}
            onChange={(e) => setAck(e.target.checked)}
          />{" "}
          Tôi đã đối chiếu yêu cầu và chọn mẫu A đã trình.
        </label>
      )}
      {!official && (
        <small>
          Ghi nhận vào luồng nội bộ. Trạng thái phê duyệt và người có thẩm quyền
          giữ nguyên.
        </small>
      )}
      {mode === "Hẹn xem lại" && (
        <input
          type="datetime-local"
          aria-label="Thời gian xem lại"
          min={localTime(v.now)}
          value={when}
          onChange={(e) => schedule(e.target.value)}
        />
      )}
      {mode === "Chuyển xử lý" && (
        <select
          value={recipient}
          aria-label="Người nhận"
          onChange={(e) => assign(e.target.value)}
        >
          <option>Sale</option>
          <option>{v.position === "director" ? "QLKD" : "GiamDoc"}</option>
        </select>
      )}
      {mode === "Trả mẫu" && (
        <small>
          Lý do trả mẫu sẽ xuất hiện trong lịch sử công trình, gồm cả phía đại
          lý.
        </small>
      )}
      {mode !== "Duyệt mẫu" && (
        <textarea
          aria-label="Nội dung xử lý"
          rows={3}
          value={note}
          maxLength={320}
          placeholder={
            mode === "Trả mẫu"
              ? "Lý do trả mẫu…"
              : "Nhập yêu cầu hoặc điều kiện…"
          }
          onChange={(e) => write(e.target.value)}
        />
      )}
      <button className="cw-primary" disabled={!ready} onClick={send}>
        Xác nhận · {mode}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
