import { useState } from "react";
import {
  ArrowRight,
  Mail,
  GitBranch,
  CircleCheck,
  Handshake,
} from "lucide-react";
import { type Ctx, Clock, options, val } from "./kit";
import { allowed, members, smsParts, type Channel } from "../suite";
import { channels } from "../spec";
import { Drawer } from "./Leads";
import { PlaceFields } from "./Controls";
import { products, regions, norm } from "./logic";
import { categories } from "./imports/logic";
import { time, empty, routeLead } from "../operations";
import { design, type Art, type Surface } from "./creative/studio";
import { packTemplate } from "./creative/templates";
import { Studio, Artwork } from "./creative/Editor";
import { preview } from "./creative/logic";
import { DeliveryHistory, Options } from "./Cadence";

import { extractFacts } from "../funnel";
function Intake({
  ctx,
  thread,
  asset,
  finish,
}: {
  ctx: Ctx;
  thread?: string;
  asset?: string;
  finish: () => void;
}) {
  const { cid, m, act } = ctx;

  const art = m.assets.find((x) => x.id === asset)?.art;
  const chat = m.threads.find((t) => t.id === thread);
  const facts = extractFacts(chat?.messages.filter(x => x.dir === "Khách").at(-1)?.body ?? "");
  const [place, change] = useState(() => ({ ...empty, region: facts.region || empty.region }));
  const brand = chat ? facts.brand :
    products.find((b) => norm(b) === norm(art?.brand ?? "")) ??
    m.campaigns.find((c) => c.id === cid)?.brand;
  const [sent, show] = useState(false);
  const attrs = m.settings
    .filter((s) => s.name === "Trường bổ sung")
    .filter((s, i, a) => a.findIndex((z) => z.title === s.title) === i)
    .slice(0, 8);
  if (sent)
    return (
      <article className="card">
        <h3>
          <CircleCheck />
          {art?.thank || "Đã tạo nhu cầu"}
        </h3>
        <p>
          Đã ghi nhận nguồn và địa bàn. Lead có email đồng ý sẽ vào quy trình
          đang chạy nếu chiến dịch đã có mẫu thư. Khách cũ được ưu tiên chuyển
          cho Sale phụ trách.
        </p>
        <div className="vbar">
          <button className="btn primary" onClick={() => ctx.go("Workflow")}>
            Xem Workflow
          </button>
          <button className="btn" onClick={() => ctx.go("Lead Data")}>
            Mở Lead Data
          </button>
        </div>
      </article>
    );
  return (
    <form
      className="vform"
      onSubmit={async (e) => {
        e.preventDefault();
        const d = new FormData(e.currentTarget);
        const ok = await act({
          kind: "capture",
          campaign: cid,
          thread,
          asset,
          medium: chat?.source || "Website",
          url: val(d, "url"),
          name: val(d, "name"),
          email: val(d, "email"),
          phone: val(d, "phone"),
          brand: val(d, "brand"),
          interest: val(d, "interest"),
          region: place.region,
          ward: place.ward,
          project: place.project,
          addressKind: place.kind,
          opt: d.has("opt"),
          share: d.has("share"),
          extra: attrs
            .map((s, i) => ({ label: s.title, value: val(d, "field" + i) }))
            .filter((x) => x.value),
        });
        if (ok) {
          if (thread) finish();
          else show(true);
        }
      }}
    >
      <h3>{thread ? "Tạo Lead từ hội thoại" : "Đăng ký tư vấn thử"}</h3>
      <label>
        Họ tên
        <input name="name" required defaultValue={chat?.name} maxLength={150} />
      </label>
      <div className="vpair">
        <label>
          Email
          <input
            type="email"
            name="email"
            required={art?.requireMail}
            placeholder="ten@example.com"
          />
        </label>
        <label>
          Điện thoại
          <input type="tel" name="phone" required={art?.requirePhone} />
        </label>
      </div>
      <small>Nhập email hoặc điện thoại. Chỉ dùng thông tin giả.</small>
      <div className="vpair">
        <label>
          Thương hiệu
          <select name="brand" required defaultValue={brand}>
            {chat && <option value="">Chọn thương hiệu</option>}
            {options(products)}
          </select>
        </label>
        <label>
          Nhu cầu
          <select name="interest" defaultValue={art?.interest}>
            {options(categories)}
          </select>
        </label>
      </div>
      {attrs.map((s, i) => (
        <label key={s.title}>
          {s.title}
          <input name={"field" + i} placeholder={s.body} maxLength={150} />
        </label>
      ))}
      {!thread && (
        <label>
          Đường dẫn vào trang
          <select name="url">
            <option value="">Trực tiếp · Website</option>
            {m.links
              .filter((l) => l.campaign === cid)
              .map((l) => (
                <option key={l.url}>{l.url}</option>
              ))}
          </select>
        </label>
      )}
      {chat && <small>Đối chiếu thương hiệu và khu vực với tin gốc trước khi lưu. {facts.size && "Kích thước khách ghi " + facts.size}</small>}
      <PlaceFields place={place} onChange={change} />
      <small>
        Khách mới · {routeLead(place).owner || "Chờ bổ sung địa bàn"} · Khách cũ
        giữ người phụ trách
      </small>
      {!thread && place.kind === "Công trình" && (
        <label className="opsCheck">
          <input type="checkbox" name="share" /> Đồng ý chia sẻ nhu cầu công
          trình và thông tin liên hệ với đại lý khu vực
        </label>
      )}
      <label className="vcheck">
        <input type="checkbox" name="opt" /> Đồng ý nhận Email Marketing cho lần
        thử
      </label>
      <button className="btn primary">
        {thread ? "Tạo nhu cầu" : "Gửi biểu mẫu thử"}
      </button>
    </form>
  );
}
export function Creative({ ctx, surface }: { ctx: Ctx; surface: Surface }) {
  const { m, cid, act } = ctx;
  const [edit, open] = useState<Art | null>(null),
    [chosen, select] = useState("");
  const all = m.assets.filter((x) => x.campaign === cid);
  const rows = all.filter((x) => x.art.surface === surface);
  const active = rows.find((x) => x.id === chosen) ?? rows[0];
  const footer =
    m.settings.find((x) => x.name === "Người gửi")?.title || "VinaKIN Group";
  const library: Record<string, Art[]> = {};
  for (const x of all) (library[x.art.surface] ??= []).push(x.art);
  if (edit)
    return (
      <Studio
        library={library}
        art={edit}
        person={ctx.tickets[0]?.intake}
        footer={footer}
        close={() => open(null)}
        save={async (a) => {
          if (
            await act({
              kind: "art",
              surface,
              campaign: cid,
              source: packTemplate(a),
            })
          ) {
            select("");
            open(null);
          }
        }}
      />
    );
  return (
    <>
      <div className="vbar">
        <button className="btn primary" onClick={() => open(design(surface))}>
          + Thiết kế {surface}
        </button>
        {active && (
          <>
            <select
              aria-label="Phiên bản"
              value={active.id}
              onChange={(e) => select(e.target.value)}
            >
              {rows.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.id} · {a.art.name}
                </option>
              ))}
            </select>
            <button className="btn" onClick={() => open(active.art)}>
              Sửa thành bản mới
            </button>
          </>
        )}
        {surface !== "Email" && (
          <button className="btn" onClick={() => ctx.go("URL tracking")}>
            Tạo link theo dõi
          </button>
        )}
      </div>
      {!active ? (
        <section className="card">
          Hãy tạo mẫu đầu tiên để xem trước và chạy thử.
        </section>
      ) : (
        <div className="vsplit">
          <article className="card">
            <h3>Xem trước · {active.art.name}</h3>
            <div className="vsample">
              <Artwork
                key={active.id}
                art={active.art}
                person={ctx.tickets[0]?.intake}
                footer={footer}
                form={
                  <button
                    type="button"
                    className="btn primary"
                    onClick={() =>
                      document
                        .querySelector<HTMLInputElement>(
                          'main input[name="name"]',
                        )
                        ?.focus()
                    }
                  >
                    {active.art.blocks.find((b) => b.kind === "form")?.text ||
                      "Đăng ký tư vấn"}{" "}
                    →
                  </button>
                }
              />
            </div>
          </article>
          <article className="card">
            {surface === "Email" ? (
              <Delivery ctx={ctx} channel="Email" asset={active.id} />
            ) : surface === "Landing page" || surface === "Form" ? (
              <Intake
                key={active.id}
                ctx={ctx}
                asset={active.id}
                finish={() => {}}
              />
            ) : (
              <>
                <h3>Hành trình sau cú nhấp</h3>
                {active.art.blocks
                  .filter((b) => b.kind === "button")
                  .map((b, i) => (
                    <p key={i}>
                      {b.text} · {b.url || "Chưa có URL"}
                    </p>
                  ))}
                <p>
                  Liên kết ngoài được giữ trong bản thiết kế. Thử bước tiếp theo
                  trên trang nội bộ.
                </p>
                <button className="btn" onClick={() => ctx.go("Landing page")}>
                  Mở Landing page <ArrowRight size={15} />
                </button>
              </>
            )}
          </article>
        </div>
      )}
    </>
  );
}

export function Delivery({
  ctx,
  channel,
  asset,
}: {
  ctx: Ctx;
  channel: Channel;
  asset?: string;
}) {
  const { m, cid, tickets, act } = ctx;
  const [gid, choose] = useState(m.groups[0]?.id ?? ""),
    [subject, title] = useState(""),
    [body, type] = useState("");
  const group = m.groups.find((g) => g.id === gid),
    list = members(tickets, group),
    eligible = list.filter((t) => allowed(m, t, channel));
  const sender = m.settings.find((s) => s.name === "Người gửi");
  const art = m.assets.find((x) => x.id === asset)?.art;
  return (
    <section className="vstack">
      <form
        className="vform card"
        onSubmit={async (e) => {
          e.preventDefault();
          const d = new FormData(e.currentTarget);
          if (
            await act({
              kind: "batch",
              channel,
              asset,
              campaign: cid,
              group: gid,
              title: val(d, "title"),
              alternate: val(d, "alternate") || undefined,
              repeat: d.has("times")
                ? {
                    times: Number(val(d, "times")),
                    minutes: Number(val(d, "interval")),
                  }
                : undefined,
              body: art?.name || body,
              wait: Number(val(d, "wait")),
            })
          )
            type("");
        }}
      >
        <h3>
          <Mail size={19} />
          Lên lịch {channel}
        </h3>
        <small>
          {channel === "Email"
            ? sender
              ? sender.title + " · " + sender.body
              : "Chưa khai báo người gửi"
            : channel === "Zalo ZNS"
              ? "Mẫu thông báo OA"
              : "Tin nhắn thương hiệu"}{" "}
          · Chỉ chạy cục bộ
        </small>
        <label>
          Tên đợt gửi / tiêu đề
          <input
            required
            name="title"
            maxLength={150}
            value={subject}
            onChange={(e) => title(e.target.value)}
          />
        </label>
        {!asset && (
          <label>
            Nội dung
            <textarea
              required
              rows={4}
              value={body}
              onChange={(e) => type(e.target.value)}
              placeholder="Xin chào {{ten}}, …"
            />
            <small>
              {preview(body, eligible[0]?.intake)}{" "}
              {channel === "SMS Brandname" &&
                " · " + smsParts(body) + " phần tin"}
            </small>
          </label>
        )}
        <label>
          Nhóm nhận
          <select value={gid} onChange={(e) => choose(e.target.value)}>
            <option value="">Tất cả liên hệ</option>
            {m.groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        <p>
          {eligible.length}/{list.length} đủ điều kiện · Kiểm tra lại quyền nhận
          ngay khi chạy.
        </p>
        {channel === "Email" && (
          <Options size={eligible.length} subject={subject} />
        )}
        <label>
          Chờ trước khi gửi (phút)
          <input
            type="number"
            name="wait"
            defaultValue="0"
            min="0"
            max="10080"
            required
          />
        </label>
        <div className="vbar">
          <button className="btn primary" disabled={!eligible.length}>
            Chạy gửi thử
          </button>
          <button
            type="button"
            className="link"
            onClick={() => ctx.go("Liên hệ")}
          >
            Quyền nhận tin
          </button>
          <button
            type="button"
            className="link"
            onClick={() => ctx.go("Nhóm liên hệ")}
          >
            Tạo nhóm
          </button>
        </div>
      </form>
      <DeliveryHistory ctx={ctx} channel={channel} />
    </section>
  );
}

export function Workflow({ ctx }: { ctx: Ctx }) {
  const [scheduled, show] = useState(false);
  const { m, cid, act, tickets } = ctx,
    w = m.workflow,
    mail = m.assets.find(
      (x) => x.campaign === cid && x.art.surface === "Email",
    );
  const jobs = m.jobs.filter((j) => j.campaign === cid);
  return (
    <>
      <div className="cad-tabs">
        <button
          className="btn"
          aria-pressed={!scheduled}
          onClick={() => show(false)}
        >
          Sau đăng ký
        </button>
        <button
          className="btn"
          aria-pressed={scheduled}
          onClick={() => show(true)}
        >
          Theo lịch · Email
        </button>
      </div>
      {scheduled ? (
        <DeliveryHistory ctx={ctx} channel="Email" recurring />
      ) : (
        <>
          <div className="vsplit">
            <article className="card vflow">
              <h3>
                Chăm sóc sau đăng ký{" "}
                <span className="badge">
                  {w.state} · v{w.version}
                </span>
              </h3>
              <button onClick={() => ctx.go("Form")}>
                Form · Landing page · Hộp thư
              </button>
              <i>↓</i>
              <button onClick={() => ctx.go("Email")}>
                <Mail size={17} />{" "}
                {mail
                  ? w.wait + " phút → " + mail.art.name
                  : "Chưa có mẫu thư · tạo Email"}
              </button>
              <i>↓</i>
              <strong>
                <GitBranch size={17} /> {w.trigger ?? "Mở hoặc nhấp"} trong{" "}
                {w.timeout} phút?
              </strong>
              <div className="vpair">
                <span>Có · Cộng điểm</span>
                <span>Không · Nhắc gọi lại</span>
              </div>
              <button onClick={() => ctx.go("CRM Kinh doanh")}>
                <Handshake size={17} /> Bàn giao Sale theo địa bàn
              </button>
              <small>
                Khách cũ ưu tiên Sale phụ trách. Thiếu địa bàn vào hàng chờ.
                Ngoài nhóm, thiếu mẫu hoặc chưa đồng ý Email thì bỏ qua thư.
              </small>
            </article>
            <form
              className="card vform"
              onSubmit={(e) => {
                e.preventDefault();
                const d = new FormData(e.currentTarget);
                const state = val(d, "state");
                void act({
                  kind: "workflow",
                  trigger:
                    val(d, "trigger") === "Nhấp liên kết"
                      ? "Nhấp liên kết"
                      : "Mở hoặc nhấp",
                  audience: val(d, "audience"),
                  state:
                    state === "Đã dừng" || state === "Tạm dừng"
                      ? state
                      : "Đang chạy",
                  wait: Number(val(d, "wait")),
                  timeout: Number(val(d, "timeout")),
                });
              }}
            >
              <h3>Quy tắc chung</h3>
              <label>
                Trạng thái
                <select name="state" defaultValue={w.state}>
                  {options(["Đang chạy", "Tạm dừng", "Đã dừng"])}
                </select>
              </label>
              <div className="vpair">
                <label>
                  Liên hệ mới
                  <select name="audience" defaultValue={w.audience || ""}>
                    <option value="">Tất cả</option>
                    {m.groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Điều kiện nhánh Có
                  <select name="trigger" defaultValue={w.trigger}>
                    {options(["Mở hoặc nhấp", "Nhấp liên kết"])}
                  </select>
                </label>
              </div>
              <div className="vpair">
                <label>
                  Chờ gửi (phút)
                  <input
                    type="number"
                    min="0"
                    max="10080"
                    name="wait"
                    defaultValue={w.wait}
                    required
                  />
                </label>
                <label>
                  Hạn phản hồi (phút)
                  <input
                    type="number"
                    min="1"
                    max="10080"
                    name="timeout"
                    defaultValue={w.timeout}
                    required
                  />
                </label>
              </div>
              <p>
                Giữ mẫu và thời hạn của lượt đang chạy. Tạm dừng giữ lịch cũ.
                Dừng hẳn chặn các lượt chờ trên mọi chiến dịch.
              </p>
              <div className="vbar">
                <button className="btn primary">Lưu phiên bản</button>
                <button
                  type="button"
                  className="link"
                  onClick={() => ctx.go("Điểm tiềm năng")}
                >
                  Cấu hình điểm
                </button>
              </div>
            </form>
          </div>
          <div className="vbar">
            <h3>Lịch sử chạy · {jobs.length}</h3>
            <Clock ctx={ctx} />
            <button className="btn" onClick={() => ctx.go("Form")}>
              Thử gửi Form
            </button>
          </div>
          {jobs.map((j) => {
            const t = tickets.find((t) => t.id === j.lead);
            return (
              t && (
                <article className="card" key={j.id}>
                  <div className="vbar">
                    <button className="link" onClick={() => ctx.pick(t)}>
                      {t.name} · {t.id}
                    </button>
                    <b>{j.status}</b>
                    <small>
                      v{j.version} · {j.template.name} ·{" "}
                      {j.clickOnly ? "Chờ nhấp" : "Mở hoặc nhấp"} · Mốc{" "}
                      {time(j.due)} · {t.points} điểm
                    </small>
                    {j.status === "Chờ tương tác" &&
                      w.state === "Đang chạy" &&
                      (["Mở thư", "Nhấp liên kết", "Hủy nhận"] as const).map(
                        (event) => (
                          <button
                            className="btn"
                            key={event}
                            onClick={() =>
                              act({ kind: "signal", id: t.id, event })
                            }
                          >
                            {event}
                          </button>
                        ),
                      )}
                  </div>
                  <p>
                    {t.owner} · {t.history.at(-1)}
                  </p>
                </article>
              )
            );
          })}
        </>
      )}
    </>
  );
}

export function Contacts({ ctx }: { ctx: Ctx }) {
  const { m, tickets, act } = ctx;
  const [search, filter] = useState(""),
    [id, select] = useState(""),
    [channel, change] = useState<Channel>("Email");
  const list = members(tickets).filter((t) =>
    norm(
      t.name +
        " " +
        t.contactId +
        " " +
        (t.intake?.email ?? "") +
        " " +
        (t.intake?.phone ?? ""),
    ).includes(norm(search)),
  );
  const t = list.find((x) => x.id === id) ?? list[0];
  const stop = t && m.stopped.includes(t.contactId);
  return (
    <div className="vsplit">
      <section className="card vstack">
        <h3>Liên hệ · {list.length}</h3>
        <input
          aria-label="Tìm liên hệ"
          placeholder="Tên, mã, điện thoại hoặc email"
          value={search}
          onChange={(e) => filter(e.target.value)}
        />
        <div className="vscroll">
          {list.map((x) => (
            <button
              className="task"
              key={x.id}
              aria-pressed={x === t}
              onClick={() => select(x.id)}
            >
              <b>{x.name}</b>
              <small className="push">
                {x.contactId} · {x.points} điểm
              </small>
            </button>
          ))}
        </div>
      </section>
      {t && (
        <article className="card vstack" key={t.id}>
          <h3>
            {t.name}{" "}
            <span className="badge">{stop ? "Đã dừng" : "Đang theo dõi"}</span>
          </h3>
          <p>
            {[t.intake?.email, t.intake?.phone, t.owner]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <h3>Nhu cầu và công trình</h3>
          {tickets
            .filter((x) => x.contactId === t.contactId)
            .map((x) => (
              <button key={x.id} className="task" onClick={() => ctx.pick(x)}>
                {x.id} · {x.brand} · {x.interest}{" "}
                <ArrowRight className="push" />
              </button>
            ))}
          <form
            className="vform"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = e.currentTarget,
                d = new FormData(f);
              const op = val(d, "op"),
                proof = val(d, "reason");
              if (
                await act(
                  op === "Tạm ngừng"
                    ? {
                        kind: "signal",
                        id: t.id,
                        reason: proof,
                        event: stop ? "Chăm sóc lại" : "Dừng chăm sóc",
                      }
                    : {
                        kind: "consent",
                        id: t.id,
                        channel,
                        grant: op === "Đồng ý",
                        proof,
                      },
                )
              )
                f.reset();
            }}
          >
            <h3>Quyền nhận tin</h3>
            <div className="vbar">
              {channels.map((c) => (
                <button
                  className="btn"
                  type="button"
                  aria-pressed={c === channel}
                  key={c}
                  onClick={() => change(c)}
                >
                  {c} · {allowed(m, t, c) ? "Đủ điều kiện" : "Chặn"}
                </button>
              ))}
            </div>
            <label>
              Thao tác
              <select name="op">
                <option>Hủy nhận</option>
                <option value="Đồng ý" disabled={!t.intake}>
                  Ghi nhận đồng ý
                </option>
                <option value="Tạm ngừng">
                  {stop ? "Chăm sóc lại" : "Dừng chăm sóc mọi kênh"}
                </option>
              </select>
            </label>
            <label>
              Căn cứ / lý do
              <input name="reason" required maxLength={150} />
            </label>
            <button className="btn">Lưu lựa chọn</button>
          </form>
          {m.events
            .filter((x) =>
              tickets.some(
                (a) => a.contactId === t.contactId && a.id === x.lead,
              ),
            )
            .slice(0, 8)
            .map((x, i) => (
              <small key={i}>
                {time(x.at)} · {x.event} · +{x.delta}
              </small>
            ))}
        </article>
      )}
    </div>
  );
}
export function Groups({ ctx }: { ctx: Ctx }) {
  const { m, tickets, act } = ctx;
  const [manual, set] = useState(false),
    [ids, choose] = useState<string[]>([]),
    [rule, change] = useState<{
      brand: string;
      region: string;
      min: number;
      join: "AND" | "OR";
    }>({ brand: "", region: "", min: 0, join: "AND" });
  const g = { kind: "group" as const, name: "", manual, ids, rule };
  const list = members(tickets, { ...g, id: "" });
  return (
    <div className="vsplit">
      <form
        className="card vform"
        onSubmit={(e) => {
          e.preventDefault();
          void act({ ...g, name: val(new FormData(e.currentTarget), "name") });
        }}
      >
        <h3>Nhóm mới · {list.length} liên hệ</h3>
        <label>
          Tên nhóm
          <input name="name" required maxLength={150} />
        </label>
        <div className="vbar">
          {["Điều kiện động", "Chọn thủ công"].map((v, i) => (
            <button
              type="button"
              className="btn"
              key={v}
              aria-pressed={manual === !!i}
              onClick={() => set(!!i)}
            >
              {v}
            </button>
          ))}
        </div>
        {manual ? (
          <div className="vscroll">
            {members(tickets).map((t) => (
              <label className="vcheck" key={t.id}>
                <input
                  type="checkbox"
                  checked={ids.includes(t.contactId)}
                  onChange={(e) =>
                    choose(
                      e.target.checked
                        ? [...ids, t.contactId]
                        : ids.filter((x) => x !== t.contactId),
                    )
                  }
                />
                {t.name} · {t.contactId}
              </label>
            ))}
          </div>
        ) : (
          <>
            <label>
              Thỏa mãn
              <select
                value={rule.join}
                onChange={(e) =>
                  change({
                    ...rule,
                    join: e.target.value === "AND" ? "AND" : "OR",
                  })
                }
              >
                <option value="AND">Tất cả điều kiện</option>
                <option value="OR">Một trong các điều kiện</option>
              </select>
            </label>
            <label>
              Thương hiệu
              <select
                value={rule.brand}
                onChange={(e) => change({ ...rule, brand: e.target.value })}
              >
                <option value="">Mọi thương hiệu</option>
                {options(products)}
              </select>
            </label>
            <label>
              Tỉnh / thành
              <select
                value={rule.region}
                onChange={(e) => change({ ...rule, region: e.target.value })}
              >
                <option value="">Tất cả</option>
                {options(regions)}
              </select>
            </label>
            <label>
              Điểm tối thiểu
              <input
                type="number"
                value={rule.min}
                min={0}
                max={100}
                onChange={(e) =>
                  change({ ...rule, min: Number(e.target.value) })
                }
              />
            </label>
          </>
        )}
        <button className="btn primary" disabled={manual && !ids.length}>
          Lưu nhóm
        </button>
      </form>
      <article className="card">
        <h3>Nhóm đã lưu</h3>
        {!m.groups.length && <p>Nhóm động được tính lại khi lập đợt gửi.</p>}
        {m.groups.map((g) => (
          <details key={g.id}>
            <summary>
              {g.name} · {members(tickets, g).length} liên hệ
            </summary>
            {members(tickets, g).map((x) => (
              <button className="task" key={x.id} onClick={() => ctx.pick(x)}>
                {x.name}
              </button>
            ))}
          </details>
        ))}
        <button className="btn" onClick={() => ctx.go("Email")}>
          Soạn email <ArrowRight size={16} />
        </button>
      </article>
    </div>
  );
}
export function Inbox({ ctx }: { ctx: Ctx }) {
  const { m, act } = ctx;
  const [id, select] = useState<string>(() => typeof history === "undefined" ? "" : history.state?.studioFocus || ""),
    [add, show] = useState(false),
    [msg, type] = useState(""),
    [q, filter] = useState("");
  const rows = m.threads.filter((t) =>
    norm(t.source + " " + t.name + " " + t.messages.at(-1)?.body).includes(
      norm(q),
    ),
  );
  const t = id ? rows.find((x) => x.id === id) : rows[0];
  const lead = ctx.tickets.find((r) => r.id === t?.lead);
  return (
    <>
      <form
        className="vbar card"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            d = new FormData(form);
          if (
            await act({
              kind: "inbound",
              source:
                val(d, "source") === "Chatbot"
                  ? "Chatbot"
                  : val(d, "source") === "Facebook"
                    ? "Facebook"
                    : "Zalo OA",
              name: val(d, "name"),
              body: val(d, "body"),
            })
          ) {
            select("");
            type("");
            filter("");
            form.reset();
          }
        }}
      >
        <select aria-label="Kênh" name="source">
          {options(["Facebook", "Zalo OA", "Chatbot"])}
        </select>
        <input required name="name" placeholder="Tên khách" />
        <input required name="body" placeholder="Tin nhắn đến" />
        <button className="btn">Nhận tin thử</button>
      </form>
      <div className="vinbox">
        <article className="card">
          <input
            aria-label="Tìm hội thoại"
            value={q}
            onChange={(e) => {
              filter(e.target.value);
              type("");
            }}
            placeholder="Tìm khách, kênh…"
          />
          {rows.map((r) => (
            <button
              key={r.id}
              className="task"
              aria-pressed={r === t}
              onClick={() => {
                select(r.id);
                type("");
              }}
            >
              <span>
                <b>{r.name}</b>
                <br />
                <small>
                  {r.source} · {r.lead || "Chưa tạo Lead"}
                </small>
              </span>
            </button>
          ))}
        </article>
        {t && (
          <>
            <article className="card vstack">
              <h3>
                {t.name} · {t.source}
              </h3>
              <div className="vscroll">
                {t.messages.map((x, i) => (
                  <section className="vmsg" data-dir={x.dir} key={i}>
                    <small>
                      {x.dir} · {time(x.at)}
                    </small>
                    <div>{x.body}</div>
                  </section>
                ))}
              </div>
              <form
                className="vform"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (
                    await act({
                      kind: "message",
                      id: t.id,
                      body: msg,
                      internal: new FormData(e.currentTarget).has("private"),
                    })
                  )
                    type("");
                }}
              >
                <textarea
                  required
                  placeholder="Soạn phản hồi…"
                  value={msg}
                  onChange={(e) => type(e.target.value)}
                />
                <label className="vcheck">
                  <input type="checkbox" name="private" />
                  Ghi chú nội bộ
                </label>
                <button className="btn primary">Lưu trong hội thoại thử</button>
              </form>
            </article>
            <article className="card vstack">
              <h3>Trực hội thoại</h3>
              <small>
                {t.owner ?? "Chưa nhận trực"}
                {t.transfer && " · Chờ " + t.transfer + " nhận ca"}
              </small>
              {!t.owner && (
                <button
                  className="btn"
                  onClick={() =>
                    act({
                      kind: "shift",
                      id: t.id,
                      action: "Nhận trực",
                      note: "",
                    })
                  }
                >
                  Nhận trực
                </button>
              )}
              {t.transfer === ctx.seat && (
                <button
                  className="btn primary"
                  onClick={() =>
                    act({
                      kind: "shift",
                      id: t.id,
                      action: "Nhận ca",
                      note: "",
                    })
                  }
                >
                  Nhận ca
                </button>
              )}
              {t.owner === ctx.seat &&
                (t.transfer ? (
                  <button
                    className="btn"
                    onClick={() =>
                      act({
                        kind: "shift",
                        id: t.id,
                        action: "Hủy chuyển",
                        note: "",
                      })
                    }
                  >
                    Hủy chuyển
                  </button>
                ) : (
                  <form
                    className="vform"
                    key={t.id}
                    onSubmit={(e) => {
                      e.preventDefault();
                      void act({
                        kind: "shift",
                        id: t.id,
                        action: "Chuyển ca",
                        note: val(new FormData(e.currentTarget), "handover"),
                      });
                    }}
                  >
                    <input
                      required
                      maxLength={150}
                      name="handover"
                      placeholder="Điều cần xử lý tiếp"
                    />
                    <button className="btn">
                      Bàn giao cho{" "}
                      {ctx.seat === "Marketing" ? "Giám đốc" : "Marketing"}
                    </button>
                  </form>
                ))}
              <h3>Hồ sơ khách</h3>
              <button
                className="btn"
                disabled={!lead && !!t.owner && t.owner !== ctx.seat}
                onClick={() => (lead ? ctx.pick(lead) : show(true))}
              >
                {lead ? "Mở " + lead.id : "Tạo Lead"}
              </button>
              <h3>Câu trả lời nhanh</h3>
              {m.desk?.library
                .filter(
                  (a) =>
                    a.status === "Đã duyệt" &&
                    a.public &&
                    a.brand === lead?.brand &&
                    a.expires > ctx.now,
                )
                .map((a) => (
                  <button
                    key={a.id}
                    className="task"
                    onClick={() => type(a.answer)}
                  >
                    {a.question} · {a.source}
                  </button>
                ))}
              <small>Bản nháp nội bộ · kiểm tra trước khi sử dụng</small>
              {m.settings
                .filter((x) => x.name === "Trả lời")
                .map((x, i) => (
                  <button className="task" key={i} onClick={() => type(x.body)}>
                    {x.title}
                  </button>
                ))}
              <button
                className="link"
                onClick={() => ctx.go("Trung tâm Chatbot")}
              >
                Thêm câu trả lời
              </button>
            </article>
          </>
        )}
      </div>
      {add && t && (
        <Drawer title="Tạo Lead" close={() => show(false)}>
          <div className="vkit">
            <Intake ctx={ctx} thread={t.id} finish={() => show(false)} />
          </div>
        </Drawer>
      )}
    </>
  );
}
