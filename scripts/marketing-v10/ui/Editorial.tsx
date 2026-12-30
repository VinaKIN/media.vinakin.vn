import { useState, useSyncExternalStore } from "react";
import {
  FileText,
  CalendarDays,
  PanelsTopLeft,
  Images,
  FolderTree,
  Import,
  PenLine,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { type Ctx, Clock, nameOf, options, val } from "./kit";
import { dayVN, minuteVN, traffic } from "../editorial";
import { ContentImport, MediaShelf } from "./ContentImport";
import { Reports } from "./Reports";

type Post = Ctx["m"]["posts"][number];
const states = [
  "Bản nháp",
  "Chờ duyệt",
  "Đã duyệt",
  "Đã lên lịch",
  "Đã đăng thử",
];
const tabs = [
  ["studio", "Bài viết", FileText],
  ["studio-board", "Kanban", PanelsTopLeft],
  ["studio-topics", "Cụm chủ đề", FolderTree],
  ["studio-media", "Thư viện media", Images],
  ["studio-import", "Nhập dữ liệu", Import],
  ["studio-compose", "Soạn bài", PenLine],
] as const;
function listen(cb: () => void) {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}
function useView() {
  return useSyncExternalStore(
    listen,
    () => location.hash.slice(1),
    () => "",
  );
}
const dateLabel = (day: string) => day.split("-").reverse().join("/");
const matches = (text: string, term: string) =>
  text
    .toLowerCase()
    .normalize("NFC")
    .includes(term.trim().toLowerCase().normalize("NFC"));

function Publication({
  ctx,
  x,
  edit,
}: {
  ctx: Ctx;
  x: Post;
  edit: (post: Post) => void;
}) {
  const { seat, act } = ctx;
  const [action, select] = useState<
    "Duyệt" | "Trả lại" | "Đăng thử" | "Lên lịch"
  >(x.status === "Chờ duyệt" ? "Duyệt" : "Lên lịch");
  if (x.due)
    return (
      <small>
        {new Date(x.due).toLocaleString("vi-VN", {
          timeZone: "Asia/Ho_Chi_Minh",
        })}{" "}
        · {x.reach} tiếp cận · {x.clicks} nhấp
      </small>
    );
  if (x.status === "Bản nháp") {
    const incomplete = !x.body.trim() || x.channel === "Chưa chọn kênh";
    return (
      <div className="vbar">
        {x.author === seat && (
          <button className="btn" onClick={() => edit(x)}>
            Sửa
          </button>
        )}
        {x.author === "Giám đốc" ? (
          seat === "Marketing" ? (
            <button className="btn" onClick={() => edit(x)}>
              Sao chép sang bài Marketing
            </button>
          ) : (
            <small>Marketing cần sao chép và trình bài trước khi duyệt.</small>
          )
        ) : (
          <button
            className="btn primary"
            disabled={incomplete || seat !== x.author}
            onClick={() =>
              act({
                kind: "publish",
                id: x.id,
                action: "Trình duyệt",
                minutes: 0,
                reason: "",
              })
            }
          >
            Trình duyệt
          </button>
        )}
        {incomplete && (
          <small>Bổ sung nội dung và chọn kênh trước khi trình.</small>
        )}
      </div>
    );
  }
  const review = x.status === "Chờ duyệt";
  if (review && (seat !== "Giám đốc" || x.author === seat))
    return <small>Chờ Giám đốc duyệt</small>;
  return (
    <form
      className="vbar"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const at =
          action === "Lên lịch"
            ? Date.parse(val(data, "at") + ":00+07:00")
            : undefined;
        void act({
          kind: "publish",
          id: x.id,
          action,
          minutes: 0,
          at,
          reason: val(data, "reason"),
        });
      }}
    >
      <select
        name="action"
        aria-label="Thao tác bài viết"
        value={action}
        onChange={(e) => select(e.target.value as typeof action)}
      >
        {options(review ? ["Duyệt", "Trả lại"] : ["Lên lịch", "Đăng thử"])}
      </select>
      {action === "Trả lại" && (
        <input
          required
          name="reason"
          maxLength={150}
          placeholder="Lý do trả lại"
        />
      )}
      {action === "Lên lịch" && (
        <label>
          Giờ Việt Nam
          <input
            required
            type="datetime-local"
            name="at"
            min={minuteVN(ctx.now + 60000)}
            max={minuteVN(ctx.now + 30 * 86400000)}
            defaultValue={minuteVN(ctx.now + 600000)}
          />
        </label>
      )}
      <button className="btn primary">
        {review ? "Xác nhận quyết định" : "Xác nhận đăng"}
      </button>
    </form>
  );
}

type Draft = { post?: Post; topic?: string; media?: string };
function Composer({
  ctx,
  draft,
  dirty,
  finish,
}: {
  ctx: Ctx;
  draft: Draft;
  dirty: () => void;
  finish: () => void;
}) {
  const { cid, m, seat } = ctx,
    p = draft.post,
    copy = p && p.author !== seat;
  const [body, type] = useState(p?.body ?? ""),
    [media, attach] = useState(draft.media ?? p?.mediaId ?? "");
  const ref = m.desk?.library.find(
    (a) =>
      a.status === "Đã duyệt" &&
      a.public &&
      a.expires > ctx.now &&
      a.brand === m.campaigns.find((c) => c.id === cid)?.brand,
  );
  const image = m.media?.find((f) => f.id === media);
  return (
    <form
      className="card vform ed-form"
      onChange={dirty}
      onSubmit={async (e) => {
        e.preventDefault();
        const d = new FormData(e.currentTarget),
          format = val(d, "format");
        if (
          await ctx.act({
            kind: "post",
            id: copy ? undefined : p?.id,
            campaign: cid,
            title: val(d, "title"),
            channel: val(d, "channel"),
            format:
              format === "Hình ảnh" || format === "Video" ? format : "Bài viết",
            body,
            topic: val(d, "topic"),
            keyword: val(d, "keyword"),
            mediaId: media,
          })
        )
          finish();
      }}
    >
      <div className="vbar">
        <h3 className="push">
          {copy
            ? "Sao chép sang bài Marketing"
            : p
              ? "Sửa bản nháp"
              : "Soạn nội dung"}
        </h3>
        <small>{nameOf(m, cid)}</small>
      </div>
      <label>
        Tiêu đề
        <input
          required
          maxLength={150}
          name="title"
          placeholder="Đặt tên bài viết"
          defaultValue={copy ? "" : p?.title}
        />
      </label>
      <div className="ed-fields">
        <label>
          Chủ đề
          <input
            list="ed-topics"
            maxLength={150}
            name="topic"
            placeholder="VD. Cửa nhôm hệ"
            defaultValue={draft.topic ?? p?.topic}
          />
        </label>
        <datalist id="ed-topics">
          {[
            ...new Set(
              m.posts
                .filter((x) => x.campaign === cid && x.topic)
                .map((x) => x.topic),
            ),
          ].map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
        <label>
          Từ khóa SEO
          <input maxLength={150} name="keyword" defaultValue={p?.keyword} />
        </label>
        <label>
          Kênh
          <select
            required
            name="channel"
            defaultValue={
              p?.channel === "Chưa chọn kênh" ? "" : (p?.channel ?? "Facebook")
            }
          >
            <option value="">Chọn kênh</option>
            {options([
              "Facebook",
              "Zalo OA",
              "Website",
              "TikTok",
              "YouTube",
              "Instagram",
            ])}
          </select>
        </label>
        <label>
          Định dạng
          <select
            name="format"
            defaultValue={p?.format ?? (draft.media ? "Hình ảnh" : "Bài viết")}
          >
            {options(["Bài viết", "Hình ảnh", "Video"])}
          </select>
        </label>
      </div>
      <label>
        Nội dung
        <textarea
          rows={7}
          maxLength={5000}
          value={body}
          required
          onChange={(e) => type(e.target.value)}
          placeholder="Viết nội dung, kịch bản video hoặc mô tả hình ảnh…"
        />
      </label>
      <div className="vbar">
        <small>{body.length}/5.000</small>
        <button
          type="button"
          className="link"
          onClick={() => {
            dirty();
            type(
              (
                body +
                "\n" +
                nameOf(m, cid) +
                "\n" +
                (ref?.answer || "Khám phá giải pháp nhôm kính tại showroom.") +
                "\nĐặt lịch nhận mẫu cùng VinaKIN."
              )
                .trim()
                .slice(0, 5000),
            );
          }}
        >
          {ref ? "Chèn gợi ý · " + ref.source : "Chèn gợi ý theo mẫu"}
        </button>
        <a className="link" href="#knowledge" target="_blank" rel="noreferrer">
          Nguồn gợi ý
        </a>
      </div>
      <div className="vbar">
        <label>
          Ảnh đính kèm
          <select
            aria-label="Ảnh đính kèm"
            value={media}
            onChange={(e) => attach(e.target.value)}
          >
            <option value="">Không đính kèm</option>
            {m.media?.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
        {image && <img className="ed-thumb" src={image.url} alt={image.name} />}
        <a href="#studio-media" className="link">
          Mở thư viện
        </a>
      </div>
      <div className="vbar">
        <small className="push">
          Marketing trình bài, Giám đốc duyệt trước khi lên lịch.
        </small>
        <a href="#studio" className="btn">
          Quay lại
        </a>
        <button className="btn primary">Lưu nháp</button>
      </div>
    </form>
  );
}

function Calendar({ ctx }: { ctx: Ctx }) {
  const [offset, move] = useState(-7),
    [day, pick] = useState(""),
    [status, filter] = useState("");
  const days = Array.from({ length: 30 }, (_, i) =>
    dayVN(ctx.now + (i + offset) * 86400000),
  );
  const posts = ctx.m.posts
    .filter(
      (x) =>
        x.due > 0 &&
        days.includes(dayVN(x.due)) &&
        (!status || x.status === status),
    )
    .sort((a, b) => a.due - b.due);
  const visible = posts.filter((p) => !day || dayVN(p.due) === day);
  const jump = (n: number) => {
    move(n);
    pick("");
  };
  return (
    <section className="card vstack ed">
      <div className="vbar">
        <h3 className="push">
          <CalendarDays size={18} />
          Lịch 30 ngày
        </h3>
        <select
          aria-label="Trạng thái bài"
          value={status}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">Tất cả trạng thái</option>
          {options(states.slice(3))}
        </select>
        <Clock ctx={ctx} />
      </div>
      <div className="vbar">
        <button
          className="btn"
          aria-label="30 ngày trước"
          onClick={() => jump(offset - 30)}
        >
          <ChevronLeft size={17} />
        </button>
        <b>
          {dateLabel(days[0])} – {dateLabel(days[29])}
        </b>
        <button
          className="btn"
          aria-label="30 ngày sau"
          onClick={() => jump(offset + 30)}
        >
          <ChevronRight size={17} />
        </button>
        <button
          className="link"
          onClick={() => {
            jump(0);
            pick(dayVN(ctx.now));
          }}
        >
          Hôm nay
        </button>
      </div>
      <div className="ed-month">
        {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((w) => (
          <small key={w}>{w}</small>
        ))}
        {days.map((d, i) => {
          const n = posts.filter((p) => dayVN(p.due) === d).length;
          return (
            <button
              key={d}
              style={
                i === 0
                  ? { gridColumnStart: ((new Date(d).getUTCDay() + 6) % 7) + 1 }
                  : undefined
              }
              aria-label={dateLabel(d) + " · " + n + " bài"}
              aria-pressed={d === day}
              data-today={d === dayVN(ctx.now)}
              onClick={() => pick(day === d ? "" : d)}
            >
              {d.slice(-2)}
              {n > 0 && <b>{n}</b>}
            </button>
          );
        })}
      </div>
      <div className="vbar">
        <b className="push">
          {day ? dateLabel(day) : "Tất cả chiến dịch"} · {visible.length} bài
        </b>
        {day && (
          <button className="link" onClick={() => pick("")}>
            Cả 30 ngày
          </button>
        )}
        <a className="link" href="#studio">
          Quản lý bài viết
        </a>
      </div>
      {!visible.length && (
        <p>
          Chưa có bài trong khoảng đã chọn. Mở bài đã duyệt trong Studio để lên
          lịch.
        </p>
      )}
      {visible.map((p) => (
        <div className="ed-result" key={p.id}>
          <b>
            {dateLabel(dayVN(p.due))}
            <small>{minuteVN(p.due).slice(-5)}</small>
          </b>
          <div>
            <button
              className="link"
              onClick={() => {
                ctx.setCid(p.campaign);
                location.hash = "studio";
              }}
            >
              {p.title}
            </button>
            <small>
              {nameOf(ctx.m, p.campaign)} · {p.channel}
            </small>
          </div>
          <span className="badge">{p.status}</span>
        </div>
      ))}
      <small>Giờ Việt Nam · Lịch thử trên trình duyệt này</small>
    </section>
  );
}
export function Publishing({ ctx, calendar }: { ctx: Ctx; calendar: boolean }) {
  return calendar ? <Calendar ctx={ctx} /> : <Studio ctx={ctx} />;
}
function Studio({ ctx }: { ctx: Ctx }) {
  const { m, cid } = ctx,
    hash = useView();
  const active = tabs.find(([key]) => key === hash)?.[0] ?? "studio";
  const [status, filter] = useState(""),
    [term, search] = useState(""),
    [focus, select] = useState(""),
    [draft, prepare] = useState<Draft>({}),
    [revision, reset] = useState(0),
    [changed, dirty] = useState(false),
    [pending, ask] = useState<Draft | null>(null);
  const all = m.posts.filter((p) => p.campaign === cid);
  const rows = all.filter(
    (p) =>
      (!status || p.status === status) &&
      matches([p.title, p.channel, p.topic, p.keyword, p.body].join(" "), term),
  );
  const topics = [...new Set(all.map((p) => p.topic || ""))];
  const selected = rows.find((p) => p.id === focus);
  function replace(next: Draft) {
    prepare(next);
    dirty(false);
    ask(null);
    reset(revision + 1);
    location.hash = "studio-compose";
  }
  function compose(next: Draft) {
    if (changed) ask(next);
    else replace(next);
  }
  function finish() {
    prepare({});
    reset(revision + 1);
    dirty(false);
    ask(null);
    search("");
    filter("");
    select("");
    location.hash = "studio";
  }
  function detail(p: Post) {
    const image = m.media?.find((a) => a.id === p.mediaId);
    return (
      <div className="ed-detail vstack">
        <small>
          {p.author} · {p.format} · {p.keyword || "Chưa gắn từ khóa"}
        </small>
        {image && <img className="ed-thumb" src={image.url} alt={image.name} />}
        <p className="ed-copy">{p.body || "Chưa có nội dung"}</p>
        {p.previous && (
          <small>
            Bản gốc · {p.previous.status} · {p.previous.reach} tiếp cận ·{" "}
            {p.previous.clicks} nhấp{" "}
            {p.previous.scheduled && "· Lịch cũ " + p.previous.scheduled}
          </small>
        )}
        {p.reason && <b>Lý do trả · {p.reason}</b>}
        <Publication
          key={p.id + p.status}
          ctx={ctx}
          x={p}
          edit={(post) => compose({ post })}
        />
      </div>
    );
  }
  function row(p: Post, compact = false) {
    return (
      <button
        key={p.id}
        className={compact ? "ed-tile" : "ed-line"}
        onClick={() => select(focus === p.id ? "" : p.id)}
        aria-expanded={focus === p.id}
      >
        <span>
          <b>{p.title}</b>
          <small>{p.topic || "Chưa phân nhóm"}</small>
        </span>
        <span>{p.channel}</span>
        {!compact && (
          <>
            <span className={"ed-status ed-s" + states.indexOf(p.status)}>
              {p.status}
            </span>
            <small>
              {p.due ? minuteVN(p.due).replace("T", " ") : p.author}
            </small>
            <ChevronRight size={16} />
          </>
        )}
      </button>
    );
  }
  return (
    <div className="ed vstack">
      <nav className="ed-tabs" aria-label="Quản lý nội dung">
        {tabs.map(([key, title, Icon]) => (
          <a
            href={"#" + key}
            key={key}
            aria-current={active === key ? "page" : undefined}
          >
            <Icon size={16} />
            {key === "studio-compose" && changed ? "Đang soạn" : title}
          </a>
        ))}
      </nav>
      {pending && (
        <div className="card vbar" role="alert">
          <b className="push">
            Bỏ bản đang soạn để thay bằng nội dung vừa chọn?
          </b>
          <button
            className="btn"
            onClick={() => {
              ask(null);
              location.hash = "studio-compose";
            }}
          >
            Giữ bản đang soạn
          </button>
          <button className="btn" onClick={() => replace(pending)}>
            Thay nội dung
          </button>
        </div>
      )}
      <div hidden={active !== "studio-compose"}>
        <Composer
          key={revision}
          ctx={ctx}
          draft={draft}
          dirty={() => dirty(true)}
          finish={finish}
        />
      </div>
      {active === "studio-import" && <ContentImport ctx={ctx} />}
      {active === "studio-media" && (
        <MediaShelf ctx={ctx} compose={(media) => compose({ media })} />
      )}
      {active === "studio-topics" && (
        <section className="ed-grid">
          {topics.length === 0 && (
            <p>Đặt chủ đề khi soạn bài để tạo cụm mới.</p>
          )}
          {topics.map((topic) => {
            const posts = all.filter((p) => (p.topic || "") === topic);
            return (
              <div className="card vstack" key={topic}>
                <h3>{topic || "Chưa phân nhóm"}</h3>
                <small>
                  {posts.length} bài · {traffic(posts).total} đã đăng thử
                </small>
                {posts.map((p) => (
                  <button
                    key={p.id}
                    className="link"
                    onClick={() => {
                      search("");
                      filter("");
                      select(p.id);
                      location.hash = "studio";
                    }}
                  >
                    {p.title}
                  </button>
                ))}
                <button className="btn" onClick={() => compose({ topic })}>
                  Soạn theo chủ đề
                </button>
              </div>
            );
          })}
        </section>
      )}
      {(active === "studio" || active === "studio-board") && (
        <section className="card vstack">
          <div className="vbar">
            <h3 className="push">Kho bài · {rows.length}</h3>
            <input
              type="search"
              aria-label="Tìm trong kho bài"
              value={term}
              onChange={(e) => search(e.target.value)}
              placeholder="Tìm bài, chủ đề, kênh…"
            />
            <select
              aria-label="Trạng thái bài"
              value={status}
              onChange={(e) => filter(e.target.value)}
            >
              <option value="">Tất cả trạng thái</option>
              {options(states)}
            </select>
            <a href="#calendar" className="btn">
              <CalendarDays size={16} />
              Lịch đăng
            </a>
          </div>
          {!rows.length && (
            <p>
              Chưa có bài phù hợp.{" "}
              <a className="link" href="#studio-compose">
                Soạn bài
              </a>{" "}
              hoặc{" "}
              <a className="link" href="#studio-import">
                nhập dữ liệu
              </a>
              .
            </p>
          )}
          {active === "studio-board" ? (
            <>
              <div className="ed-board">
                {states
                  .filter((s) => !status || s === status)
                  .map((s, i) => {
                    const posts = rows.filter((p) => p.status === s);
                    return (
                      <div
                        className={"ed-lane ed-s" + states.indexOf(s)}
                        key={i}
                      >
                        <b>
                          {s} · {posts.length}
                        </b>
                        {posts.map((p) => row(p, true))}
                      </div>
                    );
                  })}
              </div>
              {selected && (
                <div>
                  <h3>{selected.title}</h3>
                  {detail(selected)}
                </div>
              )}
            </>
          ) : (
            !!rows.length && (
              <div className="ed-list">
                <div className="ed-line ed-head">
                  <span>Bài viết / Chủ đề</span>
                  <span>Kênh</span>
                  <span>Trạng thái</span>
                  <span>Lịch / Tác giả</span>
                </div>
                {rows.map((p) => (
                  <div key={p.id}>
                    {row(p)}
                    {focus === p.id && detail(p)}
                  </div>
                ))}
              </div>
            )
          )}
        </section>
      )}
    </div>
  );
}

export function Insights({ ctx }: { ctx: Ctx }) {
  const tab = useView(),
    [term, search] = useState(""),
    [site, setSite] = useState("");
  const rows = ctx.m.seoRows ?? [];
  const seo = rows.filter(
    (r) => (!site || r.site === site) && matches(r.url + " " + r.query, term),
  );
  const channels = [
    ...new Set(
      ctx.m.posts
        .filter((p) => p.status === "Đã đăng thử")
        .map((p) => p.channel),
    ),
  ];
  const all = traffic(ctx.m.posts);
  const pct = (clicks: number, reach: number) =>
    reach
      ? ((100 * clicks) / reach).toLocaleString("vi-VN", {
          maximumFractionDigits: 2,
        }) + "%"
      : "—";
  return (
    <>
      <nav className="ed-tabs" aria-label="Báo cáo Marketing">
        {[
          ["reports", "Tổng hợp"],
          ["reports-analytics", "Analytics"],
          ["reports-seo", "SEO website"],
        ].map(([key, name]) => (
          <a
            key={key}
            href={"#" + key}
            aria-current={tab === key ? "page" : undefined}
          >
            {name}
          </a>
        ))}
      </nav>
      {tab === "reports-seo" ? (
        <div className="card vstack">
          <div className="vbar">
            <h3 className="push">SEO website · {seo.length}</h3>
            <select
              aria-label="Website"
              value={site}
              onChange={(e) => setSite(e.target.value)}
            >
              <option value="">Tất cả website</option>
              {options([...new Set(rows.map((r) => r.site))])}
            </select>
            <input
              aria-label="Tìm từ khóa, URL"
              placeholder="Từ khóa hoặc URL"
              value={term}
              onChange={(e) => search(e.target.value)}
            />
            <a className="btn" href="#studio-import">
              Nhập dữ liệu
            </a>
          </div>
          {seo.length ? (
            <div className="ed-table">
              <table>
                <thead>
                  <tr>
                    {[
                      "Ngày",
                      "Website",
                      "Từ khóa / URL",
                      "Hiển thị",
                      "Nhấp",
                      "CTR",
                      "Vị trí",
                    ].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {seo.map((r, i) => (
                    <tr key={i}>
                      <td>{dateLabel(r.date)}</td>
                      <td>{r.site}</td>
                      <td>
                        {r.query}
                        <small>{r.url}</small>
                      </td>
                      <td>{r.views}</td>
                      <td>{r.clicks}</td>
                      <td>{pct(r.clicks, r.views)}</td>
                      <td>{r.position || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p>
              Chưa có dữ liệu phù hợp. Chọn số liệu SEO trong mục Nhập dữ liệu
              để đối chiếu.
            </p>
          )}
        </div>
      ) : tab === "reports-analytics" ? (
        <div className="card vstack">
          <h3>Hiệu quả bài đã đăng thử</h3>
          <p>
            {all.total} bài · {all.reach.toLocaleString("vi-VN")} lượt tiếp cận
            · {all.clicks} lượt nhấp
          </p>
          {channels.map((channel) => {
            const t = traffic(ctx.m.posts.filter((p) => p.channel === channel));
            return (
              <div key={channel} className="ed-traffic">
                <b>
                  {channel} · {t.total} bài
                </b>
                <progress
                  aria-label={channel}
                  value={t.reach}
                  max={all.reach || 1}
                />
                <span>
                  {t.reach.toLocaleString("vi-VN")} tiếp cận · {t.clicks} nhấp ·{" "}
                  {pct(t.clicks, t.reach)}
                </span>
              </div>
            );
          })}
          <small>
            Tỷ lệ nhấp tính theo lượt tiếp cận. Số liệu gốc của bài nhập được
            giữ riêng trong chi tiết bài.
          </small>
        </div>
      ) : (
        <Reports ctx={ctx} />
      )}
    </>
  );
}
