import { useState } from "react";
import { ChatbotCenter } from "./ChatbotCenter";
import {
  ArrowRight,
  SlidersHorizontal,
  BookOpenCheck,
  CalendarDays,
  ChartColumn,
  FileText,
  Eye,
  MousePointerClick,
  Percent,
  Radio,
} from "lucide-react";
import {
  Clock,
  type Ctx,
  type Tool,
  todo,
  val,
  options,
  nameOf,
  amount,
} from "./kit";
import { Contacts, Inbox, Groups, Creative, Delivery, Workflow } from "./Care";
import { Reports, Costs } from "./Reports";
import { sources } from "../spec";
import { norm, products } from "./logic";
import { tracked, type Task } from "../suite";
import { time } from "../operations";
type Kind<K> = Extract<Task, { kind: K }>;
const journey = [
  "Studio nội dung",
  "Chiến dịch",
  "URL tracking",
  "Form",
  "Workflow",
  "CRM Kinh doanh",
  "Báo cáo",
] as const;
export function Overview({ ctx }: { ctx: Ctx }) {
  const { m, go } = ctx,
    posts = m.posts.filter((x) => x.status === "Đã đăng thử");
  const a = posts.reduce((n, p) => n + p.reach, 0),
    b = posts.reduce((n, p) => n + p.clicks, 0);
  return (
    <section className="vkit vover card" aria-label="Hiệu quả nội dung">
      <div className="vbar">
        <h2>Hiệu quả nội dung</h2>
        <button className="btn primary" onClick={() => go("Báo cáo")}>
          <ChartColumn size={17} /> Hiệu quả kênh
        </button>
        <button className="btn" onClick={() => go("Chi phí")}>
          Chi phí & Ads
        </button>
        <button className="btn" onClick={() => go("Bắt đầu sử dụng")}>
          <BookOpenCheck size={17} /> Hành trình thử
        </button>
        {todo(m).map(
          ([p, n, l]) =>
            n > 0 && (
              <button key={p} className="link" onClick={() => go(p)}>
                {n} {l}
              </button>
            ),
        )}
      </div>
      <div className="vbrief">

        <button onClick={() => go("Lịch đăng")}>
          <FileText /> <span><b>{posts.length}</b> bài đã đăng thử</span>
        </button>
        <button onClick={() => go("Báo cáo")}>
          <Eye /> <span><b>{amount(a)}</b> lượt tiếp cận</span>
        </button>
        <button onClick={() => go("Báo cáo")}>
          <MousePointerClick /> <span><b>{amount(b)}</b> lượt nhấp</span>
        </button>
        <button onClick={() => go("Báo cáo")}>
          <Percent /> <span><b>{a ? amount((100 * b) / a) + "%" : "—"}</b> CTR</span>
        </button>
      </div>
    </section>
  );
}
function Guide({ ctx }: { ctx: Ctx }) {
  const { m, go, tickets } = ctx;
  const [target, setTarget] = useState(0);
  const did = (k: string) => m.steps.includes(k);
  const sections: [
    string,
    [Tool | "Lead Data" | "CRM Kinh doanh", string, boolean][],
  ][] = [
    [
      "Gửi Email Marketing",
      [
        ["Nhóm liên hệ", "Tạo nhóm", did("group")],
        ["Cài đặt", "Lưu địa chỉ gửi thử", did("sender")],
        ["Email", "Thiết kế nội dung", did("Email")],
        [
          "Email",
          "Chạy một đợt gửi",
          m.batches.some((x) => x.channel === "Email" && x.sent.length > 0),
        ],
        ["Báo cáo", "Xem báo cáo", did("Báo cáo")],
      ],
    ],
    [
      "Thu thập khách hàng",
      [
        ["Form", "Lưu Form", did("Form")],
        ["Landing page", "Thiết kế trang", did("Landing page")],
        ["Form", "Gửi nhu cầu", did("capture")],
      ],
    ],
    [
      "Theo dõi nguồn",
      [
        ["URL tracking", "Gắn UTM", did("link")],
        ["Form", "Nhận từ link", did("tracking")],
      ],
    ],
    [
      "Tự động hóa",
      [
        ["Workflow", "Lưu quy trình", did("workflow")],
        ["Email", "Thử hai tiêu đề A/B", m.batches.some((b) => !!b.alternate)],
        [
          "Workflow",
          "Chạy lịch chăm sóc lặp",
          m.batches.some((b) => b.series && b.sent.length > 0),
        ],
        [
          "Workflow",
          "Kiểm tra nhánh xử lý",
          m.jobs.some((x) => ["Hoàn tất", "Hết thời gian"].includes(x.status)),
        ],
      ],
    ],
    [
      "Điểm tiềm năng",
      [
        ["Điểm tiềm năng", "Đặt mức điểm", did("score")],
        ["Liên hệ", "Ghi nhận sự kiện", m.events.some((e) => e.delta > 0)],
      ],
    ],
    [
      "Đồng bộ Kinh doanh",
      [
        [
          "Lead Data",
          "Bàn giao Sale",
          tickets.some((x) => x.id.startsWith("NK-") && x.stage >= 4),
        ],
        [
          "CRM Kinh doanh",
          "Sale phản hồi",
          tickets.some((x) => x.id.startsWith("NK-") && x.stage === 6),
        ],
      ],
    ],
  ];
  const all = sections.flatMap(([, r]) => r),
    n = all.filter((r) => r[2]).length;
  return (
    <>
      <div className="vpair">
        {["Gửi Email Marketing", "Ứng dụng Marketing Automation"].map(
          (label, i) => (
            <button
              className="card vstack"
              key={label}
              aria-pressed={target === i}
              onClick={() => setTarget(i)}
            >
              <h3>{label}</h3>
              <p>
                {i
                  ? "Thu thập nhu cầu, theo dõi hành vi, chuyển Sale"
                  : "Chọn nhóm nhận, thiết kế thư và đo lường"}
              </p>
              <b>
                Khám phá <ArrowRight size={16} />
              </b>
            </button>
          ),
        )}
      </div>
      <div className="card vstack">
        <h3>
          Tiến độ của phòng thử · {n}/{all.length}
        </h3>
        <progress value={n} max={all.length} />
        <div className="vbar">
          {journey.map((p, i) => (
            <button key={p} className="link" onClick={() => go(p)}>
              {i + 1}. {p} <ArrowRight size={14} />
            </button>
          ))}
        </div>
        <p>
          Chọn chiến dịch GERTIO. Thử Form có email đồng ý nhận, chọn địa bàn
          rồi mở Workflow. Ở vai Giám đốc bấm +31 phút thử và mở thư, sau đó đổi
          sang Sale được giao để nhận và liên hệ.
        </p>
      </div>
      <div className="vtiles">
        {[...sections.slice(target), ...sections.slice(0, target)].map(
          ([title, items]) => (
            <section key={title} className="card">
              <h3>
                {title} · {items.filter((x) => x[2]).length}/{items.length}
              </h3>
              {items.map(([p, label, done]) => (
                <button key={label} className="task" onClick={() => go(p)}>
                  <b>{done ? "✓" : "○"}</b> {label}
                  <ArrowRight className="push" />
                </button>
              ))}
            </section>
          ),
        )}
      </div>
    </>
  );
}
function Posts({ ctx, calendar }: { ctx: Ctx; calendar: boolean }) {
  const { cid, m, act, seat } = ctx;
  const [status, set] = useState(""),
    [edit, choose] = useState(""),
    [body, type] = useState("");
  const rows = m.posts
    .filter((x) => (calendar ? x.due > 0 : x.campaign === cid))
    .filter((x) => !status || x.status === status);
  if (calendar) rows.sort((a, b) => b.due - a.due);
  const ref = m.desk?.library.find(
      (a) =>
        a.status === "Đã duyệt" &&
        a.public &&
        a.expires > ctx.now &&
        a.brand === m.campaigns.find((c) => c.id === cid)?.brand,
    ),
    p = m.posts.find((x) => x.id === edit);
  return (
    <>
      {!calendar && (
        <form
          key={edit}
          className="card vform"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = e.currentTarget,
              d = new FormData(f),
              format = val(d, "format");
            if (
              await act({
                kind: "post",
                id: edit || undefined,
                campaign: cid,
                format:
                  format === "Video" || format === "Hình ảnh"
                    ? format
                    : "Bài viết",
                channel: val(d, "channel"),
                title: val(d, "title"),
                body,
              })
            ) {
              choose("");
              f.reset();
              type("");
            }
          }}
        >
          <div className="vbar">
            <h3>{edit ? "Sửa bản nháp" : "Soạn nội dung"}</h3>
            <label>
              Tiêu đề
              <input
                required
                maxLength={150}
                name="title"
                defaultValue={p?.title}
              />
            </label>
            <label>
              Định dạng
              <select name="format" defaultValue={p?.format}>
                {options(["Bài viết", "Hình ảnh", "Video"])}
              </select>
            </label>
            <label>
              Kênh
              <select name="channel" defaultValue={p?.channel}>
                {options([
                  "Facebook",
                  "Zalo OA",
                  "Website",
                  "TikTok",
                  "YouTube",
                ])}
              </select>
            </label>
          </div>
          <textarea
            rows={3}
            maxLength={5000}
            value={body}
            required
            onChange={(e) => type(e.target.value)}
            placeholder="Nội dung, kịch bản video hoặc mô tả hình ảnh…"
          />
          <div className="vbar">
            <button className="btn primary">Lưu nháp</button>
            <button
              type="button"
              className="btn"
              onClick={() =>
                type(
                  (
                    body +
                    "\n" +
                    nameOf(m, cid) +
                    "\n" +
                    (ref?.answer ||
                      "Khám phá giải pháp mở rộng không gian tại showroom.") +
                    "\nĐặt lịch nhận mẫu cùng VinaKIN."
                  ).trim(),
                )
              }
            >
              {ref ? "Chèn gợi ý · " + ref.source : "Chèn gợi ý theo mẫu"}
            </button>
            <button
              type="button"
              className="link"
              onClick={() => ctx.go("Tri thức AI")}
            >
              Nguồn gợi ý
            </button>
            <small>
              Marketing soạn và trình, Giám đốc duyệt. Người soạn không tự
              duyệt.
            </small>
          </div>
        </form>
      )}
      <div className="vbar">
        <h3>
          <CalendarDays size={18} />
          {calendar ? "Lịch toàn bộ chiến dịch" : "Kho bài"} · {rows.length}
        </h3>
        <select
          aria-label="Trạng thái bài"
          value={status}
          onChange={(e) => set(e.target.value)}
        >
          <option value="">Tất cả trạng thái</option>
          {options(
            calendar
              ? ["Đã lên lịch", "Đã đăng thử"]
              : [
                  "Bản nháp",
                  "Chờ duyệt",
                  "Đã duyệt",
                  "Đã lên lịch",
                  "Đã đăng thử",
                ],
          )}
        </select>
        <Clock ctx={ctx} />
      </div>
      {!rows.length && <p>Chưa có bài trong bộ lọc này.</p>}
      {rows.map((x) => (
        <article className="card vstack" key={x.id}>
          <div className="vbar">
            <h3>{x.title}</h3>
            <span className="badge">{x.status}</span>
            <small>
              {x.format} · {x.channel} · {x.author}
            </small>
          </div>
          <p>{x.body}</p>
          {x.reason && <b>Lý do trả · {x.reason}</b>}
          {x.due > 0 ? (
            <small>
              {new Date(x.due).toLocaleString("vi-VN", {
                timeZone: "Asia/Ho_Chi_Minh",
              })}{" "}
              · {x.reach} tiếp cận · {x.clicks} nhấp
            </small>
          ) : (
            <form
              className="vbar"
              onSubmit={(e) => {
                e.preventDefault();
                const d = new FormData(e.currentTarget),
                  a = val(d, "action");
                const action =
                  a === "Duyệt" ||
                  a === "Trả lại" ||
                  a === "Lên lịch" ||
                  a === "Đăng thử"
                    ? a
                    : "Trình duyệt";
                void act({
                  kind: "publish",
                  action,
                  id: x.id,
                  reason: val(d, "reason"),
                  minutes: Number(val(d, "minutes")),
                });
              }}
            >
              {x.status === "Bản nháp" ? (
                <>
                  {x.author === seat && (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        choose(x.id);
                        type(x.body);
                        window.scrollTo(0, 0);
                      }}
                    >
                      Sửa
                    </button>
                  )}
                  {x.author === "Giám đốc" ? (
                    seat === "Marketing" ? (
                      <button
                        className="btn"
                        type="button"
                        onClick={() => {
                          choose("");
                          type(x.body);
                          window.scrollTo(0, 0);
                        }}
                      >
                        Sao chép sang bài Marketing
                      </button>
                    ) : (
                      <small>
                        Đổi vai Marketing để sao chép, đặt tiêu đề và trình
                        duyệt.
                      </small>
                    )
                  ) : (
                    <button className="btn primary">Trình duyệt</button>
                  )}
                </>
              ) : x.status === "Chờ duyệt" ? (
                seat === "Giám đốc" && x.author !== seat ? (
                  <>
                    <select name="action">
                      {options(["Duyệt", "Trả lại"])}
                    </select>
                    <input name="reason" placeholder="Lý do khi trả lại" />
                    <button className="btn primary">Xác nhận quyết định</button>
                  </>
                ) : (
                  <small>Chờ người duyệt độc lập</small>
                )
              ) : (
                <>
                  <select name="action">
                    {options(["Đăng thử", "Lên lịch"])}
                  </select>
                  <label>
                    Chờ khi lên lịch (phút)
                    <input
                      type="number"
                      name="minutes"
                      min="1"
                      max="10080"
                      defaultValue="10"
                    />
                  </label>
                  <button className="btn primary">Xác nhận đăng</button>
                </>
              )}
            </form>
          )}
        </article>
      ))}
    </>
  );
}
function Campaigns({ ctx }: { ctx: Ctx }) {
  const { m, act, cid, tickets } = ctx;
  return (
    <>
      <form
        className="card vbar"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = e.currentTarget,
            d = new FormData(f);
          if (
            await act({
              kind: "campaign",
              name: val(d, "name"),
              brand: val(d, "brand"),
              budget: Number(val(d, "budget")),
            })
          )
            f.reset();
        }}
      >
        <label>
          Tên chiến dịch
          <input name="name" required maxLength={150} />
        </label>
        <label>
          Thương hiệu<select name="brand">{options(products)}</select>
        </label>
        <label>
          Ngân sách ₫
          <input
            name="budget"
            type="number"
            required
            min="0"
            max="1000000000000"
          />
        </label>
        <button className="btn primary">Tạo chiến dịch</button>
      </form>
      <div className="vtiles">
        {m.campaigns.map((c) => (
          <button
            className="card vstack"
            key={c.id}
            aria-pressed={cid === c.id}
            onClick={() => ctx.setCid(c.id)}
          >
            <h3>{c.name}</h3>
            <p>
              {amount(c.budget)} ₫ ·{" "}
              {m.posts.filter((p) => p.campaign === c.id).length} bài ·{" "}
              {m.assets.filter((x) => x.campaign === c.id).length} mẫu
            </p>
            <b>
              {tickets.filter((t) => m.attribution[t.id] === c.id).length} Lead
              · {m.sales.filter((x) => x.campaign === c.id).length} đơn mẫu
            </b>
          </button>
        ))}
      </div>
      <div className="card vstack">
        <h3>{nameOf(m, cid)}</h3>
        <div className="vbar">
          {journey.map((p) => (
            <button className="link" key={p} onClick={() => ctx.go(p)}>
              {p} →
            </button>
          ))}
        </div>
        <div className="vscroll">
          {tickets
            .filter((t) => m.attribution[t.id] === cid)
            .map((t) => (
              <button key={t.id} className="task" onClick={() => ctx.pick(t)}>
                {t.name} · {t.source}
                <small className="push">{t.owner}</small>
              </button>
            ))}
        </div>
      </div>
    </>
  );
}
function Tracking({ ctx }: { ctx: Ctx }) {
  const { cid, m, act } = ctx;
  const [error, warn] = useState("");
  return (
    <>
      <form
        className="vform card"
        onSubmit={(e) => {
          e.preventDefault();
          const d = new FormData(e.currentTarget);
          try {
            const source = val(d, "source"),
              url = tracked(val(d, "url"), {
                source,
                medium: val(d, "medium"),
                campaign: val(d, "campaign"),
                content: val(d, "content"),
                term: val(d, "term"),
              });
            warn("");
            void act({ kind: "link", campaign: cid, url, source });
          } catch {
            warn("Cần URL http hoặc https, không kèm tài khoản.");
          }
        }}
      >
        <label>
          URL trang đích
          <input
            name="url"
            required
            type="url"
            defaultValue="https://example.com/showroom"
          />
        </label>
        <div className="vbar">
          <label>
            utm_source
            <select name="source">
              {options([
                ...new Set([
                  ...sources,
                  ...m.settings
                    .filter((x) => x.name === "Nguồn")
                    .map((x) => x.title),
                ]),
              ])}
            </select>
          </label>
          {["medium", "campaign", "content", "term"].map((k) => (
            <label key={k}>
              utm_{k}
              <input
                name={k}
                defaultValue={
                  k === "campaign"
                    ? nameOf(m, cid)
                    : k === "medium"
                      ? "cpc"
                      : ""
                }
              />
            </label>
          ))}
        </div>
        <button className="btn primary">Tạo URL</button>
        <p>{error || "Chọn URL đã lưu tại Form để kiểm tra nguồn đầu vào."}</p>
      </form>
      {m.links
        .filter((l) => l.campaign === cid)
        .map((l) => (
          <div className="card vstack" key={l.url}>
            <b>{l.source}</b>
            <input readOnly value={l.url} onFocus={(e) => e.target.select()} />
            <button className="link" onClick={() => ctx.go("Form")}>
              Mở Form
            </button>
          </div>
        ))}
    </>
  );
}

function Config({
  ctx,
  category,
  draft,
}: {
  ctx: Ctx;
  category: Kind<"config">["name"];
  draft?: { title: string; text: string };
}) {
  const { m, act } = ctx,
    items = m.settings.filter((x) => x.name === category);
  const [q, search] = useState("");
  return (
    <div className="vsplit">
      <form
        className="vform card"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = e.currentTarget,
            d = new FormData(f);
          if (
            await act({
              kind: "config",
              name: category,
              title: val(d, "name"),
              body: val(d, "body"),
            })
          )
            f.reset();
        }}
      >
        <h3>{category}</h3>
        <label>
          {category === "Trả lời"
            ? "Câu hỏi"
            : category === "Người gửi"
              ? "Tên hiển thị"
              : "Tên"}
          <input required name="name" maxLength={150} defaultValue={draft?.title} />
        </label>
        <label>
          {category === "Trường bổ sung" ? "Gợi ý nhập trên Form" : "Nội dung"}
          {category === "Người gửi" ? (
            <input type="email" required name="body" />
          ) : (
            <textarea rows={4} maxLength={5000} name="body" required defaultValue={draft?.text} />
          )}
        </label>
        <button className="btn primary">Lưu cấu hình thử</button>
        <small>
          {
            {
              "Trả lời":
                "Dùng câu trả lời đã lưu trong Hộp thư. Nhân viên kiểm tra trước khi phản hồi.",
              "Tài liệu":
                "Tài liệu mới nhất dùng để gợi ý trong Studio. Chưa gọi mô hình AI.",
              "Người gửi": "Chỉ khai báo địa chỉ. Chưa xác thực người gửi.",
              "Tên miền": "Ghi chú cấu hình thử, chưa thay đổi DNS.",
              Nguồn: "Thêm vào danh sách utm_source.",
              "Kết nối": "Chỉ lưu ghi chú nội bộ. Không nhập khóa hoặc token.",
              "Trường bổ sung":
                "Tối đa 8 tên trường gần nhất xuất hiện trên Form. Giá trị lưu trong lịch sử Lead.",
            }[category]
          }
        </small>
      </form>
      <article className="card vstack">
        <h3>Phiên bản đã lưu · {items.length}</h3>
        <input
          value={q}
          placeholder="Tìm nội dung…"
          onChange={(e) => search(e.target.value)}
        />
        {items
          .filter((x) => norm(x.title + " " + x.body).includes(norm(q)))
          .map((x, i) => (
            <section key={i}>
              <b>{x.title}</b>
              <p>{x.body}</p>
            </section>
          ))}
      </article>
    </div>
  );
}
export function Connectors({ ctx }: { ctx: Ctx }) {
  const names = [
    "Website",
    "CRM Kinh doanh",
    "Facebook",
    "Zalo OA",
    "Zalo ZNS",
    "Email",
    "SMS Brandname",
    "Google Ads",
    "Meta",
    "TikTok",
    "Tawk.to",
  ] as const;
  const [q, filter] = useState("");
  const destination: Tool[] = [
    "Form",
    "Chiến dịch",
    "Hộp thư",
    "Hộp thư",
    "Zalo ZNS",
    "Email",
    "SMS Brandname",
    "Chi phí",
    "Chi phí",
    "URL tracking",
    "URL tracking",
  ];
  return (
    <details className="vkit card vconnect">
      <summary>
        <Radio size={18} /> Kênh Marketing · thử nghiệm cục bộ
      </summary>
      <div className="vstack">
        <input
          aria-label="Tìm kênh"
          placeholder="Tìm ứng dụng"
          value={q}
          onChange={(e) => filter(e.target.value)}
        />
        <div className="vtiles">
          {names.map(
            (n, i) =>
              norm(n).includes(norm(q)) && (
                <button
                  key={n}
                  className="card vstack"
                  onClick={() =>
                    ctx.go(i === 1 ? "CRM Kinh doanh" : destination[i])
                  }
                >
                  <b>{n}</b>
                  <small>
                    {i < 2 ? "Nội bộ phòng thử" : "Chưa kết nối thật"} ·{" "}
                    {i === 1 ? "Mở hàng chờ" : destination[i]} →
                  </small>
                </button>
              ),
          )}
        </div>
        <Config ctx={ctx} category="Kết nối" />
        {ctx.seat === "Giám đốc" && (
          <details>
            <summary>Nhật ký tác vụ Marketing</summary>
            <div className="vscroll">
              {ctx.m.trail.map((x, i) => (
                <p key={i}>{x}</p>
              ))}
            </div>
          </details>
        )}
      </div>
    </details>
  );
}
function Settings({ ctx }: { ctx: Ctx }) {
  const tabs = ["Người gửi", "Tên miền", "Trường bổ sung", "Nguồn"] as const;
  const [tab, set] = useState<(typeof tabs)[number]>("Người gửi");
  return (
    <>
      <div className="vbar">
        {tabs.map((x) => (
          <button
            key={x}
            className="btn"
            aria-pressed={x === tab}
            onClick={() => set(x)}
          >
            {x}
          </button>
        ))}
        <button className="btn" onClick={() => ctx.go("Trung tâm kết nối")}>
          Kết nối & tích hợp
        </button>
        <button className="btn" onClick={() => ctx.go("Điểm tiềm năng")}>
          Điểm tiềm năng
        </button>
      </div>
      <Config ctx={ctx} key={tab} category={tab} />
    </>
  );
}
function Score({ ctx }: { ctx: Ctx }) {
  const { m, act } = ctx;
  return (
    <div className="vsplit">
      <form
        className="card vform"
        onSubmit={(e) => {
          e.preventDefault();
          const d = new FormData(e.currentTarget);
          void act({
            kind: "points",
            submit: +val(d, "submit"),
            open: +val(d, "open"),
            click: +val(d, "click"),
          });
        }}
      >
        <h3>Chấm điểm tự động</h3>
        {(["submit", "open", "click"] as const).map((x, i) => (
          <label key={x}>
            {["Tiếp nhận", "Mở thư", "Nhấp liên kết"][i]}
            <input
              type="number"
              name={x}
              required
              min="0"
              max="100"
              defaultValue={m.weights[x]}
            />
          </label>
        ))}
        <p>
          Áp dụng cho sự kiện mới. Mỗi loại chỉ cộng một lần trên một nhu cầu,
          tối đa 100 điểm. Điểm mới giảm 10% sau mỗi 30 ngày không cộng thêm.
        </p>
        <button className="btn primary">Lưu quy tắc</button>
      </form>
      <article className="card">
        <h3>Lịch sử cộng điểm</h3>
        {m.events
          .filter((x) => x.delta > 0)
          .slice(0, 15)
          .map((e, i) => (
            <p key={i}>
              {time(e.at)} · {e.lead} · {e.event} +{e.delta}
            </p>
          ))}
      </article>
    </div>
  );
}
function Module({ ctx, page }: { ctx: Ctx; page: Tool }) {
  switch (page) {
    case "Bắt đầu sử dụng":
      return <Guide ctx={ctx} />;
    case "Báo cáo":
      return <Reports ctx={ctx} />;
    case "Chi phí":
      return <Costs ctx={ctx} />;
    case "Studio nội dung":
    case "Lịch đăng":
      return <Posts ctx={ctx} calendar={page === "Lịch đăng"} />;
    case "Chiến dịch":
      return <Campaigns ctx={ctx} />;
    case "URL tracking":
      return <Tracking ctx={ctx} />;
    case "Workflow":
      return <Workflow ctx={ctx} />;
    case "Hộp thư":
      return <Inbox ctx={ctx} />;
    case "Liên hệ":
      return <Contacts ctx={ctx} />;
    case "Nhóm liên hệ":
      return <Groups ctx={ctx} />;
    case "Điểm tiềm năng":
      return <Score ctx={ctx} />;
    case "Cài đặt":
      return <Settings ctx={ctx} />;
    case "Tri thức AI":
      return <Config ctx={ctx} category="Tài liệu" />;
    case "Trung tâm Chatbot":
      return (
        <ChatbotCenter ctx={ctx} editor={(draft) =>
          <Config key={draft?.key} ctx={ctx} category="Trả lời" draft={draft} />
        } />
      );
    case "SMS Brandname":
    case "Zalo ZNS":
      return <Delivery ctx={ctx} channel={page} />;
    default:
      return <Creative ctx={ctx} surface={page} />;
  }
}
export function Suite({ ctx, page }: { ctx: Ctx; page: Tool }) {
  const specific = [
    "Studio nội dung",
    "Landing page",
    "Form",
    "Banner",
    "CTA",
    "Chiến dịch",
    "Email",
    "SMS Brandname",
    "Zalo ZNS",
    "URL tracking",
    "Workflow",
    "Hộp thư",
    "Chi phí",
  ].includes(page);
  return (
    <div className="vkit vstack">
      {specific && (
        <div className="vbar vtitle">
          <label className="vcheck push">
            <SlidersHorizontal size={17} />
            Chiến dịch
            <select
              aria-label="Chiến dịch hiện tại"
              value={ctx.cid}
              onChange={(e) => ctx.setCid(e.target.value)}
            >
              {ctx.m.campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <Module key={specific ? ctx.cid : page} ctx={ctx} page={page} />
    </div>
  );
}
