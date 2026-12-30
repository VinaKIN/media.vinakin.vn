import { useState } from "react";
import { ArrowRight, CircleCheck, CircleAlert } from "lucide-react";
import type { Action } from "../desk";
import { type Ctx, amount, type Destination } from "./kit";
import { localMoment } from "../operations";
import { outreach, extractFacts, priority } from "../funnel";
import { ComposeB } from "./ComposeB";
import { MediaB } from "./MediaB";
import { Workbench } from "./Workbench";

export type BProps = {
  ctx: Ctx;
  route: string;
  goto: (key: string) => void;
  exec: (action: Action) => Promise<boolean>;
};
function Audit({ ctx }: BProps) {
  const { m, tickets, cid, go } = ctx;
  const scope = tickets.filter((t) => m.attribution[t.id] === cid);
  const posts = m.posts.filter((p) => p.campaign === cid);
  const waiting = scope.filter((t) => t.stage === 4);
  const count = (surface: string) =>
    m.assets.filter((a) => a.campaign === cid && a.art.surface === surface)
      .length;
  const sales = m.sales.filter((s) => s.campaign === cid);
  const checks: [Destination, string, number, string][] = [
    [
      "Studio nội dung",
      "Bài viết",
      posts.length,
      "Tạo bài hoặc chọn chiến dịch khi soạn.",
    ],
    [
      "Lịch đăng",
      "Bài đã đăng thử",
      posts.filter((p) => p.status === "Đã đăng thử").length,
      "Kiểm tra phê duyệt và lịch.",
    ],
    [
      "URL tracking",
      "Đường dẫn theo dõi",
      m.links.filter((l) => l.campaign === cid).length,
      "Gắn nguồn và chiến dịch vào đường dẫn.",
    ],
    [
      "Landing page",
      "Trang đích",
      count("Landing page"),
      "Liên kết trang đích với chiến dịch.",
    ],
    ["Form", "Biểu mẫu", count("Form"), "Thêm biểu mẫu và thử tiếp nhận."],
    ["Lead Data", "Nhu cầu", scope.length, "Rà nguồn và thử gửi biểu mẫu."],
    [
      "CRM Kinh doanh",
      "Đã giao",
      scope.filter((t) => t.stage >= 4).length,
      "Kiểm tra thông tin liên hệ, nhu cầu và địa bàn.",
    ],
    ["Báo cáo", "Đơn mẫu", sales.length, "Đối chiếu kết quả trong báo cáo."],
  ];
  return (
    <div className="bgrid">
      <section className="bpanel">
        <h2>Kiểm tra chuỗi chiến dịch</h2>
        <p>
          Số lượng theo hồ sơ đã liên kết. Mục trống cần rà soát theo loại chiến
          dịch.
        </p>
        <div className="brows">
          {checks.map(([page, name, n, fix]) => (
            <button key={page} onClick={() => go(page)}>
              {n ? <CircleCheck /> : <CircleAlert className="bwarn" />}
              <span>
                <b>{name}</b>
                <small>{n ? "Đã có dữ liệu" : fix}</small>
              </span>
              <b>{n}</b>
              <ArrowRight />
            </button>
          ))}
        </div>
      </section>
      <div className="bstack">
        <section className="bpanel">
          <h2>Kiểm tra kết quả</h2>
          <strong>{amount(sales.reduce((v, s) => v + s.amount, 0))} đ</strong>
          <p>
            Doanh số từ bộ đơn mẫu. Theo dõi riêng kết quả nhận từ Kinh doanh.
          </p>
          <button onClick={() => go("Báo cáo")}>Đối chiếu trong báo cáo</button>
        </section>
        <section className="bpanel">
          <h2>Chờ Sale nhận · {waiting.length}</h2>
          <div className="brows">
            {waiting.map((t) => (
              <button key={t.id} onClick={() => ctx.pick(t)}>
                <span>
                  <b>{t.name}</b>
                  <small>
                    {t.region} · {t.owner}
                  </small>
                </span>
                <ArrowRight />
              </button>
            ))}
          </div>
          {!waiting.length && <p>Không có hồ sơ chờ nhận.</p>}
        </section>
      </div>
    </div>
  );
}

function Tasks({ ctx, exec }: BProps) {
  const [title, set] = useState(""),
    [owner, assign] = useState<"Marketing" | "Giám đốc">("Marketing"),
    [hours, wait] = useState(4);
  const [note, edit] = useState<Record<string, string>>({});
  const { cid, m, now } = ctx;
  const rows = m.desk?.work.filter((w) => w.campaign === cid) ?? [];
  return (
    <div className="bgrid">
      <section className="bpanel">
        <h2>Giao việc theo chiến dịch</h2>
        <label>
          Tên việc
          <input
            maxLength={240}
            value={title}
            onChange={(e) => set(e.target.value)}
            placeholder="Ví dụ · Rà nguồn đăng ký xem mẫu"
          />
        </label>
        <label>
          Người nhận
          <select
            value={owner}
            onChange={() =>
              assign(owner === "Marketing" ? "Giám đốc" : "Marketing")
            }
          >
            <option>Marketing</option>
            <option>Giám đốc</option>
          </select>
        </label>
        <label>
          Hạn sau (giờ)
          <input
            type="number"
            min={1}
            max={720}
            value={hours}
            onChange={(e) => wait(+e.target.value)}
          />
        </label>
        <button
          className="bmain"
          disabled={!title.trim() || !(hours >= 1 && hours <= 720)}
          onClick={async () => {
            if (
              await exec({
                kind: "work",
                page: "Dashboard",
                title,
                owner,
                campaign: cid,
                due: now + hours * 3600000,
              })
            )
              set("");
          }}
        >
          Giao việc
        </button>
      </section>
      <section className="bpanel">
        <h2>Việc đã giao · {rows.length}</h2>
        {!rows.length && (
          <p>
            Chưa giao việc tay trong chiến dịch này. Việc phát sinh từ Lead nằm
            ở Hôm nay.
          </p>
        )}
        {rows.map((w) => (
          <article key={w.id}>
            <b>{w.title}</b>
            <small
              className={w.due < now && w.state !== "Hoàn tất" ? "bwarn" : ""}
            >
              {w.owner} · {w.state} · {localMoment(w.due)}
            </small>
            {ctx.seat === w.owner &&
              w.state !== "Hoàn tất" &&
              (w.state === "Đang làm" ? (
                <div className="bfilters">
                  <input
                    aria-label="Kết quả hoặc lý do trả lại"
                    placeholder="Kết quả hoặc lý do trả lại"
                    value={note[w.id] ?? ""}
                    onChange={(e) => edit({ ...note, [w.id]: e.target.value })}
                  />
                  {(["Hoàn tất", "Trả lại"] as const).map((action) => (
                    <button
                      key={action}
                      disabled={!note[w.id]?.trim()}
                      onClick={() =>
                        exec({
                          kind: "move",
                          action,
                          id: w.id,
                          note: note[w.id],
                        })
                      }
                    >
                      {action}
                    </button>
                  ))}
                </div>
              ) : (
                <button
                  onClick={() =>
                    exec({ kind: "move", action: "Nhận việc", id: w.id })
                  }
                >
                  Nhận việc
                </button>
              ))}
            <details>
              <summary>Lịch sử</summary>
              {w.log.map((s, i) => (
                <p key={i}>{s}</p>
              ))}
            </details>
          </article>
        ))}
      </section>
    </div>
  );
}

const paths = [
  [
    "Chào khách mới",
    "Gửi form, tải catalogue",
    "Ngay: email tài liệu đúng loại hàng. Ngày 1: email ba mẫu. Ngày 3: Zalo mời xem mẫu. Ngày 7: email công trình cùng tỉnh. Ngày 14: xét điểm",
    "Trả lời, đặt hẹn, có Sale nhận",
  ],
  [
    "Hỏi thêm thông tin",
    "Thiếu tỉnh, loại hàng, điện thoại",
    "Ngay: chatbot hỏi. Sau 4 giờ: người trực gọi. Ngày 1: Zalo form 2 ô. Ngày 7: email cuối",
    "Đủ thông tin",
  ],
  [
    "Trước hẹn showroom",
    "Có ngày giờ hẹn",
    "Ngay: Zalo xác nhận. Báo người tiếp. Trước hẹn 1 ngày: Zalo nhắc. Sau hẹn 1 ngày: gọi, ghi kết quả",
    "Đổi hoặc hủy hẹn",
  ],
  [
    "Sale trả về",
    "Sale ghi Cần bổ sung",
    "Trong 2 giờ: gọi bổ sung. Giao lại Sale cũ. Chưa mua: hạ điểm. Ngày 30, 60, 90: email nhắc",
    "Sale nhận lại",
  ],
  [
    "Khách nguội",
    "30 ngày không hoạt động",
    "Ngay: email công trình mới. Ngày 7: xét, không mở thì mỗi tháng một email",
    "180 ngày im lặng thì ngừng gửi",
  ],
  [
    "Sau khi mua",
    "Đơn Đã giao",
    "Ngay: Zalo cảm ơn. Ngày 7: gọi hỏi thăm. Ngày 14: xin ảnh công trình. Ngày 30: mời giới thiệu",
    "Có khiếu nại thì chuyển người trực",
  ],
];
function Flow({ ctx, exec }: BProps) {
  const [idx, pick] = useState(0),
    [opt, change] = useState([false, false, false, false, false]);
  const [hour, time] = useState(9);
  const [name, trigger, steps, end] = paths[idx];
  const status = outreach({
    consent: opt[0],
    stopped: opt[1],
    accepted: opt[2],
    replied: opt[3],
    hour,
    last: opt[4] ? ctx.now : undefined,
    now: ctx.now,
  });
  const [mail, setMail] = useState(
    "Mời anh chị tham khảo bộ mẫu phù hợp với nhu cầu đã đăng ký.",
  );
  const [zns, setZns] = useState(
    "VinaKIN đã tiếp nhận yêu cầu. Vui lòng xác nhận lịch hẹn.",
  );
  return (
    <>
      <div className="bgrid">
        <section className="bpanel">
          <h2>Hành trình chăm sóc</h2>
          <div className="bfilters">
            {paths.map(([n], i) => (
              <button key={n} aria-pressed={i === idx} onClick={() => pick(i)}>
                {n}
              </button>
            ))}
          </div>
          <ol className="bpath">
            {[
              trigger,
              ...steps.split(/\. (?=[A-ZĐ])/),
              "Dừng khi · " + end,
            ].map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
          <small>Kịch bản tham khảo. Chưa có kênh gửi thật.</small>
        </section>
        <section className="bpanel">
          <h2>Kiểm tra trước khi liên hệ</h2>
          <p>Thử điều kiện chung trên một khách giả định.</p>
          {[
            "Đã cho phép kênh này",
            "Đã rút đồng ý",
            "Sale đã nhận",
            "Khách trả lời",
            "Đã liên hệ trong 24 giờ",
          ].map((s, i) => (
            <label className="bcheck" key={s}>
              <input
                type="checkbox"
                checked={opt[i]}
                onChange={() => change(opt.map((v, j) => (i === j ? !v : v)))}
              />
              {s}
            </label>
          ))}
          <label>
            Giờ thử tại Việt Nam · {hour}h
            <input
              type="range"
              min={0}
              max={23}
              value={hour}
              onChange={(e) => time(+e.target.value)}
            />
          </label>
          <b
            role="status"
            className={status === "Có thể chạy thử" ? "" : "bwarn"}
          >
            {status}
          </b>
        </section>
      </div>
      <section className="bpanel">
        <h2>Thử hai bước theo hồ sơ</h2>
        <p>
          Đặt tên theo hành trình. Chọn khách thủ công trong trình quản lý bên
          dưới. Ghi nhận thử ngay qua Email, sau 24 giờ qua Zalo ZNS nếu đủ điều
          kiện.
        </p>
        <div className="bgrid">
          <label>
            Email
            <textarea value={mail} onChange={(e) => setMail(e.target.value)} />
          </label>
          <label>
            Zalo ZNS
            <textarea value={zns} onChange={(e) => setZns(e.target.value)} />
          </label>
        </div>
        <button
          className="bmain"
          disabled={!mail.trim() || !zns.trim() || status !== "Có thể chạy thử"}
          onClick={() =>
            exec({
              kind: "plan",
              name,
              campaign: ctx.cid,
              trigger: "Chọn hồ sơ",
              steps: [
                { channel: "Email", wait: 0, body: mail },
                { channel: "Zalo ZNS", wait: 1440, body: zns },
              ],
            })
          }
        >
          Lưu hai bước chạy thử
        </button>
      </section>
      <Workbench ctx={ctx} page="Workflow" exec={exec} />
    </>
  );
}

function Qualify({ ctx, route, goto }: BProps) {
  const [raw, set] = useState(
    "Tôi cần báo giá cửa GERTIO 7m, Đà Nẵng, tháng 2 lắp",
  );
  const [cut, change] = useState(70),
    [filter, sort] = useState("Tất cả"),
    [query, search] = useState("");
  const f = extractFacts(raw);
  const stats = ctx.tickets
    .map((t) => ({ t, level: priority(t.points, t.interest, cut) }))
    .sort((a, b) => b.t.points - a.t.points);
  if (route === "qualify/script")
    return (
      <div className="bgrid">
        <section className="bpanel">
          <h2>Thử câu hỏi lọc khách</h2>
          <label>
            Tin nhắn mẫu
            <textarea
              maxLength={500}
              rows={5}
              value={raw}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <p>
            Phân tích bằng từ khóa cục bộ. Người trực kiểm tra thông tin trước
            khi ghi vào hồ sơ.
          </p>
          <button
            disabled={!raw.trim()}
            onClick={async () => {
              if (
                await ctx.act({
                  kind: "inbound",
                  name: "Khách thử",
                  body: raw,
                  source: "Chatbot",
                })
              )
                goto("social-media");
            }}
          >
            Chuyển thử vào Hộp thư
          </button>
        </section>
        <section className="bpanel">
          <h2>Thông tin nhận biết</h2>
          {[
            ["Thương hiệu", f.brand],
            ["Kích thước", f.size],
            ["Khu vực", f.region],
            ["Tháng lắp", f.month],
          ].map(([k, v]) => (
            <article className="bline" key={k}>
              {k}
              <b>{v || "Chưa rõ"}</b>
            </article>
          ))}
          <b className={f.human ? "bwarn" : ""}>
            {!raw.trim()
              ? "Chờ tin nhắn"
              : f.human
                ? "Dừng bot · cần người trực tư vấn"
                : !f.brand
                  ? "Anh chị quan tâm dòng sản phẩm nào?"
                  : !f.region
                    ? "Công trình ở khu vực nào?"
                    : !f.size
                      ? "Kích thước dự kiến bao nhiêu?"
                      : !f.month
                        ? "Anh chị dự kiến lắp vào tháng mấy?"
                        : "Xin phép liên hệ để tư vấn chi tiết."}
          </b>
          <button onClick={() => goto("chatbot")}>Mở Trung tâm Chatbot</button>
        </section>
      </div>
    );
  const rows = stats.filter(
    ({ t, level }) =>
      (filter === "Tất cả" || filter === level) &&
      [t.name, t.id, t.region, t.brand, t.owner]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <div className="bgrid">
      <section className="bpanel">
        <h2>
          {route === "qualify" ? "Ưu tiên tư vấn" : "Thử thay đổi ngưỡng"}
        </h2>
        <label>
          Ngưỡng ưu tiên cao · {cut} điểm
          <input
            type="range"
            min={40}
            max={100}
            value={cut}
            onChange={(e) => change(+e.target.value)}
          />
        </label>
        <p>
          {stats.filter((x) => x.t.points >= cut).length} hồ sơ đạt ngưỡng điểm.
          Khách hỏi báo giá, hẹn showroom được ưu tiên riêng.
        </p>
        <div className="bfilters">
          {["Tất cả", "Cao", "Vừa", "Thấp"].map((f) => (
            <button key={f} aria-pressed={filter === f} onClick={() => sort(f)}>
              {f} ·{" "}
              {stats.filter((x) => f === "Tất cả" || x.level === f).length}
            </button>
          ))}
        </div>
        <p>
          Thử ngưỡng chỉ đổi cách xem. Có liên hệ hợp lệ và nhu cầu thì bàn
          giao, giữ Sale cũ. Thiếu địa bàn cần phân công.
        </p>
        <button onClick={() => goto("scoring")}>Xem điểm tiềm năng</button>
        <button onClick={() => goto("sales")}>Xem bàn giao Sale</button>
      </section>
      <section className="bpanel">
        <h2>Hồ sơ theo quyền · {rows.length}</h2>
        <input
          aria-label="Tìm khách hoặc khu vực"
          value={query}
          onChange={(e) => search(e.target.value)}
          placeholder="Tên, mã Lead, khu vực, Sale…"
        />
        <div className="brows blimit">
          {rows.map(({ t, level }) => (
            <button key={t.id} onClick={() => ctx.pick(t)}>
              <span>
                <b>{t.name}</b>
                <small>
                  {t.brand} · {t.region} · {t.owner}
                </small>
              </span>
              <em>
                {level} · {t.points}
              </em>
              <ArrowRight />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
export function ToolsB(props: BProps) {
  const { ctx, route } = props;
  const campaigns = !route.startsWith("qualify") && route !== "limits";
  return (
    <div className="bview">
      {campaigns && (
        <div className="bline">
          <select
            aria-label="Chiến dịch thao tác"
            value={ctx.cid}
            onChange={(e) => ctx.setCid(e.target.value)}
          >
            {ctx.m.campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <small>Chỉ lưu trên trình duyệt · Không phát ra ngoài</small>
        </div>
      )}
      {route === "work" ? (
        <Tasks {...props} />
      ) : route === "audit" ? (
        <Audit {...props} />
      ) : route === "workflow" ? (
        <Flow {...props} />
      ) : route.startsWith("qualify") || route === "limits" ? (
        <Qualify {...props} />
      ) : ["ai-image", "ai-video", "library"].includes(route) ? (
        <MediaB {...props} />
      ) : (
        <ComposeB {...props} />
      )}
    </div>
  );
}
