import { useState, useEffect, type ReactNode } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  CheckCheck,
  Mail,
  Network,
  ClipboardCheck,
  ChartNoAxesCombined,
  Plus,
  Clock3,
  Tag,
  CalendarDays,
  Send,
  MessagesSquare,
  ShoppingBag,
  Activity,
  ShieldCheck,
  Users,
  BookOpen,
  BellRing,
  ArrowLeft,
  Download,
  Search,
  Rows3,
  Play,
} from "lucide-react";
import { inboxLink, type MarketingOrigin } from "../../modules/mail/links";
import { writeXlsx } from "../../shared/data/logic/sheet";
import {
  type Hub,
  type Task,
  type Action,
  type Env,
  type Ticket,
  createJourney,
  templates,
  eligible,
  metrics,
  issues,
  approver,
  date,
  deadline,
  day,
  iso,
  when,
  minute,
  migrateTime,
  signals,
  places,
} from "./engine";
import { Builder } from "./Builder";
import "./hub.css";

type Options = {
  hub: Hub;
  now: number;
  user: string;
  origin: MarketingOrigin;
  workflow: boolean;
  env: Pick<Env, "marketing">;
  tickets: Ticket[];
  posts: { campaign: string; title: string; body: string; status: string }[];
  campaigns: { id: string; brand: string; name: string }[];
  canExport: boolean;
  exec: (a: Action) => Promise<boolean>;
  change: (name: "Marketing" | "Giám đốc" | "Huy") => void;
  go: (
    v:
      | "Lead Data"
      | "CRM Kinh doanh"
      | "Trung tâm kết nối"
      | "Hộp thư"
      | "Chiến dịch",
  ) => void;
  open: (id: string) => void;
  upload: () => void;
  children: ReactNode;
};
const tabs = [
  "Tổng quan",
  "Chiến dịch",
  "Tự động hóa",
  "Chờ duyệt",
  "Báo cáo",
  "Nhóm nhận",
  "Thư viện",
  "Phản hồi & lịch hẹn",
  "Vận hành",
  "Công cụ cũ",
];
const icons = [
  ChartNoAxesCombined,
  Mail,
  Network,
  ClipboardCheck,
  Rows3,
  Tag,
  BookOpen,
  MessagesSquare,
  Activity,
];
const labels = [
  "Thư đã chuyển",
  "Nhu cầu phản hồi",
  "Lịch hẹn",
  "Đơn liên quan",
];
const kIcons = [Send, MessagesSquare, CalendarDays, ShoppingBag];
function load(key: string) {
  try {
    return sessionStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}
function remember(key: string, v: string) {
  try {
    sessionStorage.setItem(key, v);
  } catch {
    return false;
  }
  return true;
}
const norm = (s: string) => s.normalize("NFC").trim().toLocaleLowerCase("vi");
export function EmailHub(o: Options) {
  const { hub: h, tickets, origin, now, user, go, exec, workflow, env } = o;
  const prefix = "vk.hub." + origin + ".";
  const [tab, setTab] = useState(() => {
    if (workflow) return 2;
    if (window.location.hash === "#email-groups") return 5;
    if (window.location.hash === "#email-inbox") return 7;
    const previous = Number(load(prefix + "tab"));
    return tabs[previous] ? previous : 0;
  });
  const [id, setId] = useState(() => load(prefix + "id"));
  const [q, filter] = useState(() => load(prefix + "q"));
  const [status, byStatus] = useState(() => load(prefix + "status"));
  const [author, byAuthor] = useState(() => load(prefix + "author"));
  const [brand, byBrand] = useState(() => load(prefix + "brand"));
  const [focus, select] = useState(() => load(prefix + "person"));
  const [note, say] = useState("");
  const [reason, why] = useState("");
  const [choice, choose] = useState(0);
  const [campaign, link] = useState("C1");
  const [picked, mark] = useState<string[]>([]);
  const [days, period] = useState(() => Number(load(prefix + "days")) || 30);
  const [kpi, drill] = useState(-1);
  const [mode, display] = useState("Bảng");
  const [dirty, changed] = useState(false);
  const [slot, setSlot] = useState(() => iso(now + 41 * minute));
  const [place, location] = useState<(typeof places)[number]>("Showroom");
  const [topic, setTopic] = useState("Sản phẩm");
  const [freq, frequency] = useState<"Tuần" | "Tháng">("Tuần");
  const [tag, setTag] = useState("Quan tâm GERTIO");
  const [join, match] = useState("Và");
  const [condition, conditions] = useState<Record<string, string>>({});
  const [confirm, ask] = useState("");
  const [issue, filterIssue] = useState("Tất cả");
  const [order, orderRef] = useState("");
  const [delegate, until] = useState("");
  const p = h.plans.find((x) => x.id === id) ?? h.plans[0];
  const c = o.campaigns.find((x) => x.id === campaign) ?? o.campaigns[0];
  const index = new Map(tickets.map((t) => [t.id, t]));
  const same = tickets.filter((t) => norm(t.brand) === norm(p.brand));
  const tagList = (t: Ticket) => h.tags[t.id] ?? t.intake?.segments ?? [];
  const excluded = (t: Ticket) =>
    p.stopTag && tagList(t).includes(p.stopTag)
      ? "Có thẻ dừng"
      : eligible(h, env, t, "Email");
  const valid = (t: Ticket) => !excluded(t);
  const audience = same.filter(
    (t) => p.targets.includes(t.id) || (!!p.tag && tagList(t).includes(p.tag)),
  );
  const allowed = audience.filter(valid);
  const runs = h.runs.filter((r) => r.plan === p.id);
  const people = runs.flatMap((r) => index.get(r.lead) ?? []);
  const recipient = people.find((t) => t.id === focus) ?? people[0];
  const booking = h.bookings.find(
    (b) => b.active && b.plan === p.id && b.lead === recipient?.id,
  );
  const current = h.events.filter(
    (e) => e.plan === p.id && e.at >= now - days * day,
  );
  const report = metrics(current),
    values = [report.delivered, report.replies, report.bookings, report.orders];
  const queue = h.plans.filter((x) => x.status === "Chờ duyệt");
  const checklist = issues(p, p.status === "Đang chạy" ? 0 : now);
  const migration = h.runs.filter(
    (r) =>
      !r.stop &&
      h.plans.some(
        (x) =>
          x.id === r.plan && x.series === p.series && x.version < p.version,
      ),
  );
  const selected = migration.filter((r) => picked.includes(r.lead));
  const exportRows = () => {
    const head = [
      "Thời điểm GMT+7",
      "Phiên bản",
      "Nhu cầu",
      "Sự kiện",
      "Chi tiết",
      "Tham chiếu",
    ];
    const file = writeXlsx([
      {
        name: "Tổng hợp",
        rows: [
          [p.name, "v" + p.version, days + " ngày"],
          labels,
          values.map(String),
          ["Nhấp xác nhận", "Nghi tự động"],
          [String(report.clicks), String(report.robots)],
        ],
      },
      {
        name: "Nhật ký",
        rows: [
          head,
          ...current.map((e) => [
            date(e.at),
            p.id,
            e.lead,
            e.event,
            e.detail,
            e.ref,
          ]),
        ],
      },
    ]);
    const url = URL.createObjectURL(
      new Blob([file], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "Email-" + p.id + ".xlsx";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  };
  useEffect(() => {
    for (const [key, value] of Object.entries({
      tab,
      id: p.id,
      q,
      author,
      status,
      brand,
      person: focus,
      days,
    }))
      remember(prefix + key, String(value));
  }, [prefix, tab, p.id, q, author, status, brand, focus, days]);
  const guard = () =>
    !dirty ||
    window.confirm("Bản đang soạn chưa lưu. Rời để giữ bản đã lưu gần nhất?");
  function show(n: number, newId = p.id) {
    if (!guard()) return;
    changed(false);
    setTab(n);
    setId(newId);
    say("");
    ask("");
    why("");
    mark([]);
    drill(-1);
  }
  async function act(
    a: Action,
    success = "Đã ghi nhận trên máy này",
    to?: number,
    next = p.id,
  ) {
    if (await exec(a)) {
      if (to !== undefined) {
        setTab(to);
        setId(next);
        changed(false);
        mark([]);
      }
      say(success);
      ask("");
      why("");
    }
  }
  const trial = async () => {
    await act(
      { kind: "enroll", id: p.id, leads: allowed.map((t) => t.id) },
      "Đã kiểm tra điều kiện từng nhu cầu. Mỗi người chỉ vào chuỗi một lần.",
      7,
    );
  };
  function openSignal(event: (typeof signals)[number]) {
    const ref = ["Đơn xác nhận", "Hủy đơn"].includes(event)
      ? order.trim() || "DH-" + recipient.id
      : p.id + "-" + recipient.id + "-" + event;
    void act(
      { kind: "signal", id: p.id, lead: recipient.id, event, ref },
      "Đã kiểm tra sự kiện " + ref + ". Sự kiện lặp chỉ tính một lần.",
    );
  }
  function toggle(k: string) {
    mark((prev) =>
      prev.includes(k) ? prev.filter((v) => v !== k) : [...prev, k],
    );
  }
  const esc = applicable();
  function applicable() {
    const ids = new Set(h.tasks.filter((t) => !t.result).map((t) => t.lead));
    return [
      ...queue.map((x) => ({
        name: x.name,
        id: x.id,
        type:
          now >= deadline(x.submitted, 24)
            ? "Trễ duyệt"
            : now >= deadline(x.submitted, 20)
              ? "Sắp trễ"
              : "Chờ duyệt",
        tab: 3,
        lead: "",
      })),
      ...h.runs
        .filter(
          (r) =>
            [
              "Chưa rõ kết quả",
              "Thư trả lại",
              "Khiếu nại",
              "Cần đối soát phiên bản",
            ].includes(r.stop) || r.stop.startsWith("Chưa có quyền"),
        )
        .map((r) => ({
          name: index.get(r.lead)?.name ?? r.lead,
          id: r.plan,
          type: r.stop,
          tab: 7,
          lead: r.lead,
        })),
      ...Array.from(ids).map((k) => ({
        name: index.get(k)?.name ?? k,
        id: p.id,
        type:
          (index.get(k)?.stage ?? 0) < 4 ? "Chờ phân công" : "Chờ Sale nhận",
        tab: 11,
        lead: k,
      })),
    ];
  }
  const controls = (
    <div className="em-row">
      <label>
        Hành trình
        <select
          aria-label="Hành trình"
          value={p.id}
          onChange={(e) => show(tab, e.target.value)}
        >
          {h.plans.map((x) => (
            <option key={x.id} value={x.id}>
              {x.brand} · {x.name} · v{x.version}
            </option>
          ))}
        </select>
      </label>
      <label>
        Thời gian
        <select value={days} onChange={(e) => period(Number(e.target.value))}>
          {[1, 7, 30, 90].map((n) => (
            <option key={n} value={n}>
              {n} ngày qua
            </option>
          ))}
        </select>
      </label>
      <span className="em-flag">{p.status}</span>
    </div>
  );
  const cards = (
    <div className="em-stats">
      {values.map((v, i) => {
        const Icon = kIcons[i];
        return (
          <button
            key={i}
            aria-pressed={kpi === i}
            onClick={() => {
              show(4);
              drill(kpi === i ? -1 : i);
              display("Bảng");
            }}
          >
            <span>
              <Icon size={17} />
              {labels[i]}
            </span>
            <strong>{v}</strong>
            <ArrowUpRight size={17} />
          </button>
        );
      })}
    </div>
  );
  const trend = Array.from({ length: Math.min(days, 7) }, (_, i) => {
    const at = now - (Math.min(days, 7) - 1 - i) * day;
    const log = current.filter(
      (e) => iso(e.at).slice(0, 10) === iso(at).slice(0, 10),
    );
    return { at, ...metrics(log) };
  });
  const charts = (
    <div className="em-grid">
      <section className="em-panel">
        <h3>Chuyển thư và phản hồi</h3>
        <small>
          ● Email &nbsp; <b className="em-good">● Nhu cầu phản hồi</b> ·{" "}
          {trend.length} ngày gần nhất
        </small>
        {values.some(Boolean) ? (
          <div className="em-bars">
            {trend.map((t) => (
              <button
                key={t.at}
                onClick={() => {
                  show(4);
                  display("Bảng");
                }}
                title={
                  date(t.at) +
                  " · " +
                  t.delivered +
                  " thư · " +
                  t.replies +
                  " phản hồi"
                }
              >
                <span>{t.delivered || ""}</span>
                <div
                  style={{
                    height: Math.max(
                      2,
                      (t.delivered /
                        Math.max(1, ...trend.map((k) => k.delivered))) *
                        110,
                    ),
                  }}
                />
                <div
                  style={{
                    height: Math.max(
                      2,
                      (t.replies /
                        Math.max(1, ...trend.map((k) => k.delivered))) *
                        110,
                    ),
                  }}
                />
                <small>{date(t.at).slice(0, 5)}</small>
              </button>
            ))}
          </div>
        ) : (
          <p className="em-empty">
            Chưa phát sinh lượt chuyển trong khoảng này. Chạy thử hoặc đổi thời
            gian để xem biểu đồ.
          </p>
        )}
      </section>
      <section className="em-panel">
        <h3>Hành trình khách hàng</h3>
        <small>Các mốc trong kỳ · mỗi mốc có thể phát sinh độc lập</small>
        {labels.map((l, i) => (
          <button
            className="em-funnel"
            key={i}
            onClick={() => {
              show(4);
              drill(i);
              display("Bảng");
            }}
          >
            <span>{l}</span>
            <b>{values[i]}</b>
            <i
              style={{
                width: (values[i] / Math.max(1, ...values)) * 100 + "%",
              }}
            />
          </button>
        ))}
      </section>
    </div>
  );
  const quick = (
    <div className="em-row">
      {p.status === "Đang chạy" && (
        <button
          className="em-primary"
          disabled={!allowed.length}
          onClick={() => ask("enroll")}
        >
          <Play size={16} />
          {!runs.length
            ? "Chạy thử " + allowed.length + " khách"
            : "Xem nhóm vào chuỗi"}
        </button>
      )}
      {!!runs.length && (
        <button onClick={() => show(7)}>
          Phản hồi & lịch hẹn <ArrowRight size={15} />
        </button>
      )}
      <button onClick={() => show(2)}>Mở sơ đồ</button>
    </div>
  );
  const eligibleIds = new Set(allowed.map((t) => t.id));
  const pending = allowed.filter(
    (t) =>
      !h.runs.some(
        (r) =>
          r.lead === t.id &&
          h.plans.some((x) => x.id === r.plan && x.series === p.series),
      ),
  );
  const newId = "E" + (h.plans.length + 1);
  function fresh(single = false) {
    const draft = createJourney(single ? 7 : choice, c.id, c.brand);
    if (tag && tab === 5) draft.tag = tag;
    void act(
      { kind: "save", draft },
      "Đã tạo bản nháp. Chọn nhóm nhận trước khi trình duyệt.",
      2,
      newId,
    );
  }
  const rows = h.plans.filter(
    (x) =>
      norm(x.name + " " + x.brand).includes(norm(q)) &&
      (!brand || x.brand === brand) &&
      (!author || x.author === author) &&
      (!status || x.status === status),
  );
  const cols = [
    "Thương hiệu",
    "Sản phẩm",
    "Thẻ",
    "Tỉnh thành",
    "Loại hồ sơ",
    "Nguồn",
    "Bước bán hàng",
  ];
  const attrs = (t: Ticket) => [
    [t.brand],
    [t.interest],
    tagList(t),
    [t.place.region || t.region],
    [t.place.kind],
    [t.source],
    [String(t.stage)],
  ];
  const group = tickets.filter((t) => {
    const keys = Object.keys(condition).filter((k) => condition[k]);
    const tests = keys.map((k) =>
      attrs(t)[cols.indexOf(k)].includes(condition[k]),
    );
    return (
      !keys.length ||
      (join === "Và" ? tests.every(Boolean) : tests.some(Boolean))
    );
  });
  const events = current
    .filter(
      (e) =>
        kpi < 0 ||
        [
          ["Email"],
          ["Hỏi báo giá"],
          ["Đặt hẹn", "Hủy hẹn"],
          ["Đơn xác nhận", "Hủy đơn"],
        ][kpi].includes(e.event),
    )
    .slice()
    .reverse();
  return (
    <div className="em-hub">
      <div className="em-head">
        <div>
          <h1>Trung tâm Email Marketing</h1>
          <small>Chạy thử cục bộ · GMT+7 · Không gửi ra ngoài</small>
        </div>
        <div className="em-row">
          <a
            href={inboxLink(origin)}
            onClick={(e) => {
              if (dirty) {
                e.preventDefault();
                say("Lưu bản nháp trước khi mở Mail để giữ đúng nội dung.");
              }
            }}
          >
            <Mail size={17} />
            Mở hộp thư nội bộ
          </a>
          <button className="em-primary" onClick={() => show(6)}>
            <Plus size={17} />
            Tạo chiến dịch
          </button>
        </div>
      </div>
      <div className="em-row em-tools">
        <nav aria-label="Trung tâm Email">
          {tabs.slice(0, 5).map((x, i) => {
            const Icon = icons[i];
            return (
              <button
                key={x}
                aria-current={i === tab ? "page" : undefined}
                onClick={() => show(i)}
              >
                <Icon size={16} />
                {x}
                {i === 3 && queue.length > 0 && " (" + queue.length + ")"}
              </button>
            );
          })}
        </nav>
        <button onClick={() => show(5)}>
          <Users size={16} />
          Nhóm nhận
        </button>
        <button onClick={() => show(8)}>
          <BellRing size={16} />
          Vận hành · {esc.length}
        </button>
      </div>
      {note && (
        <p className="em-info" role="status">
          {note}
        </p>
      )}
      {tab >= 5 && (
        <div className="em-row">
          <button onClick={() => show(0)}>
            <ArrowLeft size={15} /> Tổng quan
          </button>
          <h2>{tabs[tab]}</h2>
        </div>
      )}
      {![1, 3, 5, 6, 9].includes(tab) && controls}
      {confirm === "enroll" && (
        <section className="em-panel em-confirm">
          <h3>Xác nhận nhóm chạy thử</h3>
          <p>
            {pending.length} mới · {allowed.length - pending.length} đã vào ·{" "}
            {audience.length - eligibleIds.size} bị loại. Chỉ áp dụng cho phiên
            bản v{p.version}.
          </p>
          <p>{pending.map((t) => t.name).join(" · ")}</p>
          <div className="em-row">
            <button onClick={() => ask("")}>Hủy</button>
            <button
              className="em-primary"
              disabled={!pending.length}
              onClick={trial}
            >
              Xác nhận chạy thử
            </button>
          </div>
        </section>
      )}
      {tab === 0 && (
        <>
          <section className="em-hero">
            <div>
              <span className="em-kicker">
                {p.brand} &nbsp; / &nbsp; PHIÊN BẢN {p.version}
              </span>
              <h2>{p.name}</h2>
              <p>
                {audience.length} nhu cầu · {allowed.length} đủ điều kiện ·{" "}
                {runs.filter((r) => !r.stop).length} đang chờ bước tiếp theo
              </p>
              {quick}
            </div>
            <div className="em-mini">
              {p.steps.slice(0, 4).map((n, i) => (
                <button key={n.key} onClick={() => show(2)}>
                  <span>{i + 1}</span>
                  {n.kind === "Chờ"
                    ? n.minutes % 1440 === 0
                      ? n.minutes / 1440 + " ngày"
                      : n.minutes + " phút"
                    : n.kind}
                </button>
              ))}
            </div>
          </section>
          {cards}
          {charts}
          <div className="em-grid">
            <section className="em-panel">
              <h3>Việc cần xử lý</h3>
              {esc.length ? (
                esc.slice(0, 4).map((x, i) => (
                  <button
                    key={i}
                    className="em-line"
                    onClick={() => {
                      if (x.tab === 11) o.open(x.lead);
                      else {
                        select(x.lead);
                        show(x.tab, x.id);
                      }
                    }}
                  >
                    {x.name}
                    <b>{x.type}</b>
                  </button>
                ))
              ) : (
                <p>Không có việc chờ xử lý trong nhóm hiện tại.</p>
              )}
              <button onClick={() => show(8)}>Kiểm tra kênh và đối soát</button>
            </section>
            <section className="em-panel">
              <h3>Bắt đầu chiến dịch</h3>
              <div className="em-row">
                {[5, 6, 2, 3, 4].map((n, i) => (
                  <button key={i} onClick={() => show(n)}>
                    {i + 1}.{" "}
                    {
                      [
                        "Chọn nhóm",
                        "Chọn mẫu",
                        "Soạn và lên lịch",
                        "Duyệt",
                        "Đo lường",
                      ][i]
                    }
                  </button>
                ))}
              </div>
            </section>
          </div>
        </>
      )}
      {tab === 1 && (
        <section className="em-panel">
          <div className="em-row">
            <Search size={18} />
            <input
              aria-label="Tìm chiến dịch"
              placeholder="Tên hoặc thương hiệu"
              value={q}
              onChange={(e) => filter(e.target.value)}
            />
            {(["status", "brand", "author"] as const).map((k, i) => (
              <select
                aria-label={["Trạng thái", "Thương hiệu", "Người soạn"][i]}
                key={k}
                value={[status, brand, author][i]}
                onChange={(e) =>
                  [byStatus, byBrand, byAuthor][i](e.target.value)
                }
              >
                <option value="">
                  {["Mọi trạng thái", "Mọi thương hiệu", "Mọi người soạn"][i]}
                </option>
                {Array.from(new Set(h.plans.map((x) => x[k]))).map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            ))}
            <button onClick={() => go("Chiến dịch")}>Hồ sơ Marketing</button>
          </div>
          {!rows.length && <p>Không có chiến dịch khớp bộ lọc.</p>}
          {rows
            .slice()
            .reverse()
            .map((x) => (
              <div className="em-line" key={x.id}>
                <button onClick={() => show(2, x.id)}>
                  <strong>
                    {x.name} · v{x.version}
                  </strong>
                </button>
                <span>
                  {x.brand} · {x.author} · {x.status}
                </span>
                <small>
                  {x.targets.length} đã chọn ·{" "}
                  {x.start ? date(x.start) : "Khi xác nhận"} ·{" "}
                  {metrics(h.events.filter((e) => e.plan === x.id)).delivered}{" "}
                  thư
                </small>
                <button
                  onClick={() =>
                    act(
                      { kind: "copy", id: x.id },
                      "Đã sao chép nội dung, cần chọn lại người nhận.",
                      2,
                      newId,
                    )
                  }
                >
                  Nhân bản
                </button>
                {x.author === user &&
                  ["Nháp", "Đã dừng", "Đã duyệt"].includes(x.status) && (
                    <button onClick={() => act({ kind: "archive", id: x.id })}>
                      Lưu trữ
                    </button>
                  )}
              </div>
            ))}
        </section>
      )}
      {tab === 6 && (
        <section className="em-panel">
          <h3>Chọn hồ sơ chiến dịch và mẫu khởi đầu</h3>
          <div className="em-row">
            <select
              value={c.id}
              aria-label="Hồ sơ Marketing"
              onChange={(e) => link(e.target.value)}
            >
              {o.campaigns.map((x) => (
                <option value={x.id} key={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
            <button onClick={() => fresh(true)}>Gửi một lần</button>
          </div>
          <div className="em-library">
            {templates.map((x, i) => (
              <button
                aria-pressed={choice === i}
                key={x}
                onClick={() => choose(i)}
              >
                <strong>{x}</strong>
                <small>
                  {createJourney(i, c.id, c.brand)
                    .steps.map((n) => n.kind)
                    .join(" → ")}
                </small>
              </button>
            ))}
          </div>
          <button className="em-primary" onClick={() => fresh()}>
            Dùng mẫu đã chọn
          </button>
        </section>
      )}

      {tab === 2 && (
        <>
          <Builder
            key={p.id + "." + user + "." + p.status}
            plan={p}
            user={user}
            tickets={same}
            audience={audience}
            hub={h}
            env={env}
            now={now}
            posts={o.posts}
            dirty={changed}
            save={async (draft) => {
              const ok = await exec({ kind: "save", draft });
              if (ok) {
                changed(false);
                say("Đã lưu bản nháp trên máy này.");
              }
              return ok;
            }}
          />
          <div className="em-row em-panel">
            {p.status === "Nháp" && p.author === user && (
              <button
                className="em-primary"
                disabled={dirty || !!checklist.length || !allowed.length}
                onClick={() =>
                  act(
                    { kind: "submit", id: p.id },
                    "Đã chuyển cả kịch bản sang hàng chờ.",
                    3,
                  )
                }
              >
                Trình duyệt toàn bộ
              </button>
            )}
            {p.status === "Chờ duyệt" && (
              <button onClick={() => show(3)}>Xem phiếu duyệt</button>
            )}
            {p.status === "Đã duyệt" && (
              <button
                className="em-primary"
                disabled={!!checklist.length}
                onClick={() =>
                  act(
                    { kind: "activate", id: p.id },
                    "Bản này chỉ nhận người mới. Các lịch đã chạy được giữ nguyên.",
                  )
                }
              >
                Bật chạy thử
              </button>
            )}
            {["Đang chạy", "Ngừng nhận mới", "Tạm dừng", "Đã dừng"].includes(
              p.status,
            ) && (
              <button
                onClick={() =>
                  act(
                    { kind: "fork", id: p.id },
                    "Đã tạo phiên bản nháp. Lịch cũ vẫn giữ nguyên.",
                    2,
                    newId,
                  )
                }
              >
                Tạo phiên bản mới
              </button>
            )}
            {p.status === "Đang chạy" && (
              <>
                <button onClick={() => act({ kind: "pause", id: p.id })}>
                  Tạm dừng
                </button>
                <button onClick={() => act({ kind: "close", id: p.id })}>
                  Ngừng nhận mới
                </button>
                <button onClick={() => ask("enroll")}>
                  Thêm người vào chuỗi
                </button>
              </>
            )}
            {p.status === "Tạm dừng" && (
              <button onClick={() => act({ kind: "resume", id: p.id })}>
                Tiếp tục
              </button>
            )}
            {["Đang chạy", "Ngừng nhận mới", "Tạm dừng"].includes(p.status) && (
              <button
                onClick={() => {
                  if (
                    window.confirm(
                      "Dừng tất cả lịch còn lại của phiên bản này?",
                    )
                  )
                    void act({ kind: "stop", id: p.id });
                }}
              >
                Dừng phiên bản
              </button>
            )}
            {dirty && <small>Lưu thay đổi trước khi trình.</small>}
            {p.reason && <p>Lý do trả sửa · {p.reason}</p>}
          </div>
          {migration.length > 0 && p.status === "Đang chạy" && (
            <section className="em-panel">
              <h3>Chuyển nhóm sang v{p.version}</h3>
              <p>
                Giữ nguyên nếu chưa chọn. Lịch đã qua chuyển sang một giờ sau
                thời điểm kiểm tra.
              </p>
              {migration.map((r) => (
                <label key={r.lead} className="em-line">
                  <input
                    type="checkbox"
                    checked={picked.includes(r.lead)}
                    onChange={() => toggle(r.lead)}
                  />
                  {index.get(r.lead)?.name} · {r.plan} → {p.id} · {date(r.due)}{" "}
                  → {date(migrateTime(Math.max(p.start, r.due), now))}
                </label>
              ))}
              <button
                disabled={!selected.length}
                onClick={() => {
                  if (
                    window.confirm(
                      "Xác nhận chuyển " +
                        selected.length +
                        " nhu cầu đã chọn?",
                    )
                  )
                    void act(
                      {
                        kind: "move",
                        id: p.id,
                        leads: selected.map((x) => x.lead),
                      },
                      "Đã chuyển nhóm.",
                      2,
                    );
                }}
              >
                Xác nhận chuyển {selected.length} nhu cầu
              </button>
            </section>
          )}
        </>
      )}
      {tab === 3 && (
        <>
          <section className="em-panel">
            <div className="em-row">
              <h3>Phiếu duyệt · {queue.length}</h3>
              <span>Vai trò thử</span>
              {(["Marketing", "Huy", "Giám đốc"] as const).map((name) => (
                <button
                  key={name}
                  aria-pressed={name === user}
                  onClick={() => o.change(name)}
                >
                  {name}
                </button>
              ))}
            </div>
            {user === "Huy" && (
              <div className="em-row">
                <label>
                  Ủy quyền duyệt Email cho Giám đốc đến
                  <input
                    type="datetime-local"
                    value={delegate}
                    onChange={(e) => until(e.target.value)}
                  />
                </label>
                <button
                  disabled={!(when(delegate) > now)}
                  onClick={() =>
                    act({ kind: "delegate", from: now, until: when(delegate) })
                  }
                >
                  Ủy quyền
                </button>
              </div>
            )}
            {!queue.length && (
              <p>
                Không có kịch bản chờ duyệt. Chọn mẫu, kiểm tra nhóm nhận và lưu
                trước khi trình.
              </p>
            )}
            {queue.map((x) => (
              <button
                className="em-line"
                key={x.id}
                aria-pressed={p.id === x.id}
                onClick={() => show(3, x.id)}
              >
                <b>
                  {x.name} · v{x.version}
                </b>
                <span>
                  {x.author} →{" "}
                  {approver(x, now, h.delegation) || "Chờ người duyệt hợp lệ"}
                </span>
                <small>
                  Nhắc {date(deadline(x.submitted, 20))} · Hạn{" "}
                  {date(deadline(x.submitted, 24))}
                </small>
              </button>
            ))}
          </section>
          {p.status === "Chờ duyệt" && (
            <section className="em-panel">
              <h3>
                {p.name} · v{p.version}
              </h3>
              <p>
                {allowed.length} đủ điều kiện ·{" "}
                {audience.length - allowed.length} bị loại ·{" "}
                {p.start ? date(p.start) : "Bắt đầu khi xác nhận nhóm"} ·{" "}
                {p.steps.length} khối
              </p>
              {p.steps.map((n) => (
                <div className="em-line" key={n.key}>
                  <b>{n.kind}</b>
                  <span>
                    {n.kind === "Chờ" ? n.minutes + " phút" : n.subject}
                  </span>
                  <small>{n.body}</small>
                </div>
              ))}
              <p>{checklist.join(" · ")}</p>
              <button onClick={() => show(2)}>
                Xem thiết kế và chạy mô phỏng
              </button>
              <div className="em-row">
                <input
                  aria-label="Lý do trả sửa"
                  value={reason}
                  onChange={(e) => why(e.target.value)}
                  placeholder="Lý do trả sửa"
                />
                <button
                  disabled={
                    !reason.trim() || approver(p, now, h.delegation) !== user
                  }
                  onClick={() =>
                    act(
                      { kind: "return", id: p.id, reason },
                      "Đã trả cho người soạn.",
                      2,
                    )
                  }
                >
                  Trả sửa
                </button>
                <button
                  className="em-primary"
                  disabled={
                    approver(p, now, h.delegation) !== user ||
                    !!checklist.length ||
                    !allowed.length
                  }
                  onClick={() =>
                    act(
                      { kind: "approve", id: p.id },
                      "Đã duyệt toàn bộ. Bật chạy thử khi sẵn sàng.",
                      2,
                    )
                  }
                >
                  <CheckCheck size={16} />
                  Duyệt phiên bản
                </button>
              </div>
            </section>
          )}
        </>
      )}
      {tab === 5 && (
        <section className="em-panel">
          <div className="em-row">
            <h3>Phân nhóm nhu cầu</h3>
            <button disabled={user === "Huy"} onClick={o.upload}>
              Nhập CSV / Excel
            </button>
            <button onClick={() => go("Lead Data")}>Lead Data</button>
          </div>
          <div className="em-row">
            <label>
              Kết hợp
              <select value={join} onChange={(e) => match(e.target.value)}>
                <option>Và</option>
                <option>Hoặc</option>
              </select>
            </label>
            {cols.map((x, i) => (
              <label key={x}>
                {x}
                <select
                  value={condition[x] ?? ""}
                  onChange={(e) =>
                    conditions({ ...condition, [x]: e.target.value })
                  }
                >
                  <option value="">Tất cả</option>
                  {Array.from(new Set(tickets.flatMap((t) => attrs(t)[i])))
                    .filter(Boolean)
                    .sort()
                    .map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                </select>
              </label>
            ))}
          </div>
          <p>
            {group.length} nhu cầu · {group.filter(valid).length} đủ điều kiện
            Email · {picked.length} đã chọn. Việc gắn thẻ không tự khởi chạy.
          </p>
          <div className="em-row">
            <button onClick={() => mark(h.examples)}>Chọn 5 mẫu GERTIO</button>
            <button onClick={() => mark(group.map((t) => t.id))}>
              Chọn kết quả lọc
            </button>
            <button onClick={() => mark([])}>Bỏ chọn</button>
            <input
              value={tag}
              aria-label="Tên thẻ"
              onChange={(e) => setTag(e.target.value)}
            />
            {[false, true].map((remove) => (
              <button
                disabled={!tag.trim() || !picked.length}
                key={String(remove)}
                onClick={() =>
                  act({ kind: "tag", leads: picked, name: tag.trim(), remove })
                }
              >
                {remove ? "Gỡ" : "Gắn"} thẻ
              </button>
            ))}
            <button disabled={!tag.trim()} onClick={() => fresh()}>
              Tạo từ thẻ · {c.brand}
            </button>
          </div>
          <div className="em-list">
            {group.map((t) => (
              <label className="em-line" key={t.id}>
                <input
                  type="checkbox"
                  checked={picked.includes(t.id)}
                  onChange={() => toggle(t.id)}
                />
                <strong>{t.name}</strong>
                <span>
                  {t.brand} · {t.id}
                </span>
                <small>{tagList(t).join(", ")}</small>
                <span>{excluded(t) || "Đủ điều kiện"}</span>
              </label>
            ))}
          </div>
        </section>
      )}
      {tab === 7 && (
        <>
          <div className="em-row">
            {quick}
            <button
              onClick={() =>
                act(
                  { kind: "tick", id: p.id },
                  "Đã rà lịch đến hạn, giữ nguyên các bước chưa đến giờ.",
                )
              }
            >
              <Clock3 size={16} />
              Rà lịch đến hạn
            </button>
          </div>
          {!recipient ? (
            <section className="em-panel">
              <p>Chưa có người vào chuỗi này.</p>
              {h.plans
                .filter((x) =>
                  h.runs.some((r) => r.plan === x.id && index.has(r.lead)),
                )
                .map((x) => (
                  <button key={x.id} onClick={() => show(7, x.id)}>
                    Xem phản hồi · {x.name} · v{x.version}
                  </button>
                ))}
            </section>
          ) : (
            <div className="em-grid">
              <section className="em-panel">
                <h3>Nhu cầu đang theo dõi</h3>
                {runs.map((r) => (
                  <button
                    aria-pressed={r.lead === recipient.id}
                    className="em-line"
                    key={r.lead}
                    onClick={() => {
                      select(r.lead);
                      orderRef("");
                    }}
                  >
                    <strong>{index.get(r.lead)?.name}</strong>
                    <small>{r.stop || date(r.due)}</small>
                  </button>
                ))}
                <h3>Hộp thư chung · thử phản hồi</h3>
                <p>
                  {recipient.id} · {recipient.name} · {recipient.interest} ·{" "}
                  {recipient.owner}
                </p>
                <div className="em-row">
                  {signals.slice(0, -2).map((event) => (
                    <button
                      key={event}
                      className={event === "Hỏi báo giá" ? "em-primary" : ""}
                      onClick={() => openSignal(event)}
                    >
                      {event}
                    </button>
                  ))}
                </div>
                <div className="em-row">
                  <button onClick={() => o.open(recipient.id)}>
                    Xem nhu cầu
                  </button>
                  <button
                    disabled={user === "Huy"}
                    onClick={() => go("CRM Kinh doanh")}
                  >
                    Việc Sale <ArrowRight size={16} />
                  </button>
                </div>
                <h3>Đối chiếu trạng thái đơn</h3>
                <div className="em-row">
                  <input
                    aria-label="Mã đơn thử"
                    placeholder={"DH-" + recipient.id}
                    value={order}
                    onChange={(e) => orderRef(e.target.value)}
                  />
                  <button onClick={() => openSignal("Đơn xác nhận")}>
                    Đơn xác nhận
                  </button>
                  <button onClick={() => openSignal("Hủy đơn")}>Hủy đơn</button>
                </div>
                <small>
                  Thử theo mã đơn. Không ghi doanh số vào sổ bán hàng.
                </small>
              </section>
              <section className="em-panel">
                <h3>Lịch hẹn</h3>
                {booking && (
                  <p>
                    {booking.place} · {date(booking.at)} · Đã xác nhận.{" "}
                    {booking.reminders
                      .map((d) => "Nhắc " + date(d))
                      .join(" · ")}
                  </p>
                )}
                <div className="em-row">
                  {places.map((x) => (
                    <button
                      key={x}
                      aria-pressed={place === x}
                      onClick={() => location(x)}
                    >
                      {x}
                    </button>
                  ))}
                </div>
                <div className="em-row">
                  <input
                    aria-label="Giờ hẹn"
                    type="datetime-local"
                    value={slot}
                    onChange={(e) => setSlot(e.target.value)}
                  />
                  <button
                    disabled={!(when(slot) > now)}
                    onClick={() =>
                      act({
                        kind: "book",
                        lead: recipient.id,
                        id: p.id,
                        place,
                        at: when(slot),
                      })
                    }
                  >
                    {booking ? "Đổi lịch" : "Đặt hẹn"}
                  </button>
                  {booking && (
                    <button
                      onClick={() =>
                        act({ kind: "cancel", lead: recipient.id, id: p.id })
                      }
                    >
                      Hủy hẹn
                    </button>
                  )}
                </div>
                <h3>Tùy chọn nhận thư</h3>
                <p>
                  {eligible(h, env, recipient, "Email") || "Đủ điều kiện thử"} ·{" "}
                  {h.preferences[recipient.contactId]?.topic}{" "}
                  {h.preferences[recipient.contactId]?.frequency}
                </p>
                <div className="em-row">
                  <select
                    aria-label="Chủ đề"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                  >
                    <option>Sản phẩm</option>
                    <option>Sự kiện</option>
                  </select>
                  <select
                    aria-label="Tần suất"
                    value={freq}
                    onChange={(e) =>
                      frequency(e.target.value === "Tuần" ? "Tuần" : "Tháng")
                    }
                  >
                    <option>Tuần</option>
                    <option>Tháng</option>
                  </select>
                  <button
                    onClick={() =>
                      act({
                        kind: "preferences",
                        lead: recipient.id,
                        topic,
                        frequency: freq,
                      })
                    }
                  >
                    Lưu tùy chọn
                  </button>
                </div>
                <h3>Lịch sử đã chia sẻ</h3>
                {events
                  .filter((e) => e.lead === recipient.id)
                  .slice(0, 10)
                  .map((e, i) => (
                    <div key={i} className="em-line">
                      {e.event}
                      <small>{date(e.at)}</small>
                    </div>
                  ))}
              </section>
            </div>
          )}
        </>
      )}
      {tab === 4 && (
        <>
          {cards}
          <div className="em-row">
            {["Bảng", "Xu hướng", "Trên sơ đồ"].map((x) => (
              <button
                key={x}
                aria-pressed={mode === x}
                onClick={() => display(x)}
              >
                {x}
              </button>
            ))}
            {o.canExport && (
              <button onClick={exportRows}>
                <Download size={16} /> Xuất Excel theo kỳ
              </button>
            )}
            <span>
              Nhấp xác nhận {report.clicks} · Nghi tự động {report.robots}
            </span>
          </div>
          {mode === "Xu hướng" ? (
            charts
          ) : mode === "Trên sơ đồ" ? (
            <section className="em-panel">
              {p.steps.map((n, i) => (
                <button className="em-line" key={n.key} onClick={() => show(2)}>
                  {i + 1} · {n.kind} · {n.subject}
                  <b>
                    {runs.filter((r) => r.done.includes(n.key)).length} đã đi
                    qua
                  </b>
                </button>
              ))}
            </section>
          ) : (
            <section className="em-panel">
              <h3>
                {labels[kpi] ?? "Nhật ký theo phiên bản"} · {events.length} sự
                kiện
              </h3>
              {kpi >= 0 && (
                <button onClick={() => drill(-1)}>Xem tất cả</button>
              )}
              <div className="em-list">
                {events.map((e, i) => (
                  <div key={i} className="em-line">
                    <small>{date(e.at)}</small>
                    <strong>{e.event}</strong>
                    {e.lead && (
                      <button onClick={() => o.open(e.lead)}>
                        {index.get(e.lead)?.name}
                      </button>
                    )}
                    <span>{e.detail}</span>
                    <small>{e.actor}</small>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
      {tab === 8 && (
        <div className="em-grid">
          <section className="em-panel">
            <h3>Hàng chờ xử lý</h3>
            <select
              aria-label="Lọc cảnh báo"
              value={issue}
              onChange={(e) => filterIssue(e.target.value)}
            >
              {Array.from(new Set(["Tất cả", ...esc.map((x) => x.type)])).map(
                (x) => (
                  <option key={x}>{x}</option>
                ),
              )}
            </select>
            {esc
              .filter((x) => issue === "Tất cả" || x.type === issue)
              .map((x, i) => (
                <div className="em-line" key={i}>
                  <button
                    onClick={() => {
                      if (x.tab === 11) o.open(x.lead);
                      else {
                        select(x.lead);
                        show(x.tab, x.id);
                      }
                    }}
                  >
                    {x.name} · {x.type}
                  </button>
                  <button
                    onClick={() =>
                      act({
                        kind: "claim",
                        id: x.id,
                        reason: x.type + " " + x.lead,
                      })
                    }
                  >
                    Nhận xử lý
                  </button>
                </div>
              ))}
            {!esc.length && <p>Không có cảnh báo đang mở.</p>}
            {h.events
              .filter((e) => e.event === "Nhận xử lý")
              .slice(-5)
              .map((e, i) => (
                <small key={i}>
                  {e.actor} · {e.detail} · {date(e.at)}
                </small>
              ))}
          </section>
          <section className="em-panel">
            <h3>
              <ShieldCheck size={19} />
              Sức khỏe gửi
            </h3>
            <p>
              Nhà cung cấp và tên miền gửi · Chưa cấu hình. Chưa có số đo giao
              nhận thật.
            </p>
            <p>Địa chỉ ngừng nhận trong bản thử · {h.optOut.length}</p>
            <button
              disabled={user === "Huy"}
              onClick={() => go("Trung tâm kết nối")}
            >
              Trung tâm kết nối
            </button>
            <h3>Vì sao khách chưa nhận?</h3>
            {audience
              .filter((t) => !valid(t))
              .map((t) => (
                <p key={t.id}>
                  {t.name} · {excluded(t)}
                </p>
              ))}
            <button onClick={() => show(7)}>Lịch và nguyên nhân dừng</button>
          </section>
        </div>
      )}
      {tab === 9 ? (
        <div className="em-legacy">{o.children}</div>
      ) : (
        o.children && (
          <div className="em-row">
            <button onClick={() => show(9)}>
              Mở công cụ {workflow ? "Workflow" : "Email"} trước đây
            </button>
            <small>Giữ các mẫu và lịch cũ để đối chiếu.</small>
          </div>
        )
      )}
    </div>
  );
}

export function SaleTasks({
  tasks,
  tickets,
  user,
  open,
  act,
  origin,
}: {
  tasks: Task[];
  tickets: Ticket[];
  user: string;
  open: (id: string) => void;
  act: (a: Action) => Promise<boolean>;
  origin: MarketingOrigin;
}) {
  const [note, write] = useState<Record<string, string>>({});
  if (!tasks.length) return null;
  return (
    <div className="em-hub">
      <section className="em-panel">
        <h3>Phản hồi Email · {tasks.length} nhu cầu</h3>
        {tasks.map((j) => {
          const t = tickets.find((x) => x.id === j.lead);
          if (!t) return null;
          const mine =
            t.owner === (user === "Sale" ? "Minh Khang" : user) && t.stage >= 4;
          return (
            <div key={t.id} className="em-line">
              <button onClick={() => open(t.id)}>
                <b>
                  {t.id} · {t.name}
                </b>
              </button>
              <div>
                <strong>{j.note}</strong>
                <p>
                  {t.brand} · {t.source} · {t.place.project || t.region} ·{" "}
                  {t.owner}
                </p>
                <small>
                  {j.result || (t.stage < 4 ? "Chờ phân công" : "Chờ xác nhận")}{" "}
                  · Hạn {date(j.due)}
                </small>
              </div>
              {mine &&
                (!j.result ? (
                  <button
                    className="em-primary"
                    onClick={() =>
                      act({ kind: "handle", lead: t.id, result: "Đã nhận" })
                    }
                  >
                    Nhận việc
                  </button>
                ) : (
                  <div className="em-row">
                    <input
                      placeholder="Kết quả liên hệ"
                      aria-label="Kết quả liên hệ"
                      value={note[t.id] ?? ""}
                      onChange={(e) =>
                        write({ ...note, [t.id]: e.target.value })
                      }
                    />
                    <button
                      disabled={!note[t.id]?.trim()}
                      onClick={() =>
                        act({ kind: "handle", lead: t.id, result: note[t.id] })
                      }
                    >
                      Ghi kết quả
                    </button>
                    <a href={inboxLink(origin)}>Mail nội bộ</a>
                  </div>
                ))}
            </div>
          );
        })}
      </section>
    </div>
  );
}
