import { useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  CircleAlert,
  Clock3,
  FileBox,
  History,
  Images,
  LockKeyhole,
  PanelsTopLeft,
  Plus,
  RefreshCw,
  ShieldCheck,
  Store,
  X,
} from "lucide-react";
import { extensions, type PageSlug } from "../../config/group.config";
import {
  brands,
  can,
  eventLabel,
  finishes,
  kinds,
  positions,
  project,
  states,
  timeline,
  titles,
  type Action,
  type Command,
  type Medium,
  type Project,
  type View,
} from "../../lib/group/model";
import { useGroup } from "./useGroup";
import { DesignPreview } from "./DesignPreview";

const icons = {
  "crm-design": PanelsTopLeft,
  "crm-media": Images,
  "crm-dealer": Store,
};
const date = (iso: string) =>
  new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(iso));
const time = (iso: string) =>
  new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
const amount = (n: number) => n.toLocaleString("vi-VN") + " đ";
const field = (f: FormData, key: string) => String(f.get(key) ?? "");
type SendCommand = (cmd: Command) => Promise<boolean>;
type CaseProps = {
  v: View;
  p: Project;
  send: SendCommand;
  link: (slug: PageSlug) => string;
};
function details(p: Project, v: View) {
  const s = timeline(v, p);
  const remaining = Math.ceil(
    (Date.parse(p.until) - Date.parse(v.now)) / 86400000,
  );
  return {
    ...s,
    remaining,
    expiry: remaining > 0 ? "Còn " + remaining + " ngày" : "Hết hạn",
    active: remaining > 0 || s.phase >= 6,
  };
}

export function GroupWorkspace({
  slug,
  href,
  selected,
  live = false,
}: {
  slug: PageSlug;
  href: (slug: PageSlug) => string;
  selected?: string;
  live?: boolean;
}) {
  const portal = slug === "crm-dealer",
    home = slug === "crm-workspace";
  const {
    current: v,
    switchRole,
    notice,
    error,
    send,
    busy,
    refresh,
  } = useGroup(live, portal);
  const [id, choose] = useState(selected);
  const p = v?.projects.find((x) => x.id === id) ?? v?.projects[0];
  const link = (slug: PageSlug) => href(slug) + (p ? "?view=" + p.id : "");
  if (!v)
    return (
      <section className="panel group-space" role="status">
        {error || "Đang kiểm tra phiên làm việc…"}
        {live && <button onClick={refresh}>Tải lại</button>}
      </section>
    );
  const dealer = v.position === "dealer";
  const projects = v.projects.map((p) => ({ p, s: details(p, v) }));
  const waiting = projects.filter(
    ({ s }) =>
      s.active &&
      !s.obsolete &&
      s.phase ===
        (v.position === "director"
          ? 3
          : v.position === "manager"
            ? 2
            : v.position === "sale"
              ? 1
              : 5),
  );
  const ledger = slug === "crm-orders" || slug === "crm-quotes";
  const title = ledger
    ? slug === "crm-orders"
      ? "Đơn hàng công trình"
      : "Báo giá công trình"
    : home
      ? [
          "Điều hành toàn hệ thống",
          "Quản lý đội kinh doanh",
          "Công trình được giao",
          "Công trình của đại lý",
        ][positions.indexOf(v.position)]
      : portal
        ? live
          ? "Cổng đại lý"
          : "Winboss · Cổng đại lý"
        : slug === "crm-media"
          ? "Thư viện tài sản chuẩn"
          : "Duyệt phương án thiết kế";
  const projectPicker = (
    <div className="gh-projects">
      <h3>
        Công trình <span className="count">{projects.length}</span>
      </h3>
      {projects.map(({ p: item, s }) => (
        <button
          key={item.id}
          aria-pressed={p?.id === item.id}
          onClick={() => choose(item.id)}
        >
          <span>
            <b>{item.name}</b>
            <small>
              {item.brand} · {s.label}
            </small>
          </span>
          <ChevronRight size={15} />
        </button>
      ))}
    </div>
  );
  const props = p ? { v, p, send, link } : null;
  return (
    <section className={"group-space" + (home ? " home-hub" : "")}>
      <div className="section-title gh-heading">
        <div>
          <small className="gh-kicker">
            {portal
              ? "gertio.com"
              : slug === "crm-media"
                ? "media.vinakin.vn"
                : "VinaKIN Group"}{" "}
            · {live ? "Phiên xác thực" : "Dữ liệu giả định (demo)"}
          </small>
          <h2>{title}</h2>
        </div>
        <div className="table-actions">
          {live ? (
            <>
              <span>{titles[v.position]}</span>
              <button className="gh-btn" onClick={refresh}>
                <RefreshCw size={14} />
                Tải lại
              </button>
            </>
          ) : portal ? (
            <span className="gh-pill">
              <Store size={15} />
              Đại lý
            </span>
          ) : (
            <label className="gh-role">
              Vai trò demo
              <select
                value={v.position}
                onChange={(e) => {
                  const r = positions.find((r) => r === e.target.value);
                  if (r) switchRole(r);
                }}
              >
                {positions.map((r) => (
                  <option key={r} value={r}>
                    {titles[r]}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>
      <div className="gh-tabs">
        {extensions.map((ext) => {
          const Icon = icons[ext.slug];
          return (
            <a
              key={ext.slug}
              aria-current={slug === ext.slug ? "page" : undefined}
              href={link(ext.slug)}
            >
              <Icon size={16} />
              {ext.label}
            </a>
          );
        })}
      </div>
      {(notice || error) && (
        <div
          className={"gh-feedback " + (error ? "red" : "green")}
          role={error ? "alert" : "status"}
        >
          {error ? <CircleAlert size={16} /> : <Check size={16} />}
          {error || notice}
        </div>
      )}
      <fieldset className="gh-main" disabled={busy} key={v.position}>
        {ledger ? (
          <section className="panel gh-projects">
            {projects
              .filter(({ s }) => s.phase >= (slug === "crm-orders" ? 6 : 5))
              .map(({ p, s }) => (
                <a
                  className="gh-order"
                  key={p.id}
                  href={
                    href(dealer ? "crm-dealer" : "crm-design") + "?view=" + p.id
                  }
                >
                  <span>
                    <b>
                      {p.name} · {p.brand}
                    </b>
                    <small>
                      {s.label} · Bản vẽ v{s.file?.version}
                      {s.obsolete ? " · Đã khóa" : ""}
                    </small>
                  </span>
                  <strong>{amount(s.amount)}</strong>
                  <ChevronRight size={16} />
                </a>
              ))}
            {!projects.some(
              ({ s }) => s.phase >= (slug === "crm-orders" ? 6 : 5),
            ) && <p>Chưa có hồ sơ.</p>}
            {!live && (
              <small>
                Bảng công trình độc lập với số liệu thuyết trình tháng 12.
              </small>
            )}
          </section>
        ) : home ? (
          <div className="gh-overview panel">
            <div className="gh-stat">
              <small>{dealer ? "Hồ sơ đại lý" : "Công trình"}</small>
              <b>{projects.length}</b>
            </div>
            <div className="gh-stat">
              <small>{dealer ? "Chờ đặt hàng" : "Cần xử lý"}</small>
              <b>{waiting.length}</b>
            </div>
            <div className="gh-stat">
              <small>Đang sản xuất</small>
              <b>{projects.filter((r) => r.s.phase === 7).length}</b>
            </div>
            <div className="gh-stat">
              <small>Đã giao</small>
              <b>{projects.filter(({ s }) => s.phase === 8).length}</b>
            </div>
            <div className="gh-inbox">
              <h3>{titles[v.position]} · Việc cần làm</h3>
              {waiting.map(({ p, s }) => (
                <a
                  href={
                    href(dealer ? "crm-dealer" : "crm-design") + "?view=" + p.id
                  }
                  key={p.id}
                >
                  <span>
                    {p.name} · {s.label}
                  </span>
                  <ArrowUpRight size={16} />
                </a>
              ))}
              {!waiting.length && <span>Không có việc chờ xử lý.</span>}
            </div>
          </div>
        ) : slug === "crm-media" ? (
          <Media v={v} live={live} send={send} />
        ) : (
          <>
            {portal && can(v, "register") && (
              <Register send={send} onCreate={() => choose(undefined)} />
            )}
            {!p || !props ? (
              <div className="panel">Chưa có công trình được chia sẻ.</div>
            ) : (
              <div className="gh-layout">
                <div className="panel gh-pick">{projectPicker}</div>
                <div
                  className="gh-context"
                  key={p.id + "-" + timeline(v, p).revision}
                >
                  <CaseHeader {...props} />
                  {slug === "crm-design" && <Design {...props} />}
                  {portal && (
                    <div className="panel gh-track">
                      <h3>Tiến độ công trình</h3>
                      {[
                        "Đã đăng ký",
                        "Chờ khảo sát",
                        "Đã duyệt mẫu",
                        "Đã báo giá",
                        "Đã đặt hàng",
                        "Đang sản xuất",
                        "Đã giao",
                      ].map((label) => (
                        <span
                          key={label}
                          className={
                            states.findIndex((s) => s === label) <=
                            timeline(v, p).phase
                              ? "completed"
                              : ""
                          }
                        >
                          <Check size={14} />
                          {label}
                        </span>
                      ))}
                    </div>
                  )}
                  {slug !== "crm-design" && <Actions {...props} />}
                  <details className="panel gh-log">
                    <summary>
                      <History size={15} /> Nhật ký công trình
                    </summary>
                    {timeline(v, p)
                      .events.filter((e) => e.action.op !== "message")
                      .reverse()
                      .map((e) => (
                        <p key={e.id}>
                          <b>
                            {titles[e.position]} · {eventLabel(e.action)}
                          </b>
                          <small>
                            {date(e.at)} · {time(e.at)}
                          </small>
                        </p>
                      ))}
                    <p>Đăng ký · {date(p.at)}</p>
                  </details>
                </div>
              </div>
            )}
          </>
        )}
      </fieldset>
    </section>
  );
}
function Register({
  send,
  onCreate,
}: {
  send: SendCommand;
  onCreate: () => void;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const ok = await send({
      op: "register",
      name: field(data, "name"),
      address: field(data, "address"),
      partner: project.shape.partner.parse(data.get("partner")),
      brand: project.shape.brand.parse(data.get("brand")),
    });
    if (ok) {
      form.reset();
      onCreate();
      if (ref.current) ref.current.open = false;
    }
  }
  return (
    <details className="panel gh-register" ref={ref}>
      <summary>
        <Plus size={17} /> Đăng ký công trình
      </summary>
      <form onSubmit={submit}>
        <label>
          Tên công trình
          <input name="name" maxLength={140} required placeholder="Tên dự án" />
        </label>
        <label>
          Địa chỉ công trình
          <input
            name="address"
            maxLength={140}
            required
            placeholder="Số nhà, đường, tỉnh/thành"
          />
        </label>
        <label>
          Đối tác
          <select name="partner">
            {project.shape.partner.options.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Thương hiệu
          <select name="brand">
            {brands.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <button className="gh-btn major">Kiểm tra và đăng ký</button>
      </form>
    </details>
  );
}

function CaseHeader({ v, p }: CaseProps) {
  const s = details(p, v);
  return (
    <section className="panel gh-case">
      <div className="section-title">
        <h2>{p.name}</h2>
        <span className="gh-pill">{s.label}</span>
      </div>
      <p>
        {p.brand} · {p.partner} · {p.address}
      </p>
      <div className="gh-line">
        <ShieldCheck size={15} /> Bảo vệ đến {date(p.until)} · {s.expiry}
      </div>
      {s.file && (
        <div className="gh-line">
          <FileBox size={15} /> Bản vẽ v{s.file.version}
          {s.obsolete ? " · Đã khóa" : ""}
        </div>
      )}
      {s.sample && (
        <p>
          Phương án · {s.sample.finish} / {s.sample.light}
        </p>
      )}
      {s.amount > 0 && (
        <strong>
          {amount(s.amount)} · Bản vẽ v{s.file?.version}
        </strong>
      )}
      {s.reason && <p className="red">Cần chỉnh sửa · {s.reason}</p>}
    </section>
  );
}

function Actions({ v, p, send, link }: CaseProps) {
  const s = details(p, v);
  const head = s.head;
  const [reason, setReason] = useState("");
  const submit = (action: Action) =>
    send({ op: "append", project: p.id, revision: s.revision, action });
  const review =
    can(v, "review") &&
    ((v.position === "manager" && s.phase === 2) ||
      (v.position === "director" && s.phase === 3));
  return (
    <section className="panel gh-actions">
      <h3>Bước tiếp theo</h3>
      {!s.active ? (
        <p className="red">Hết hạn bảo vệ. Liên hệ quản lý để kiểm tra lại.</p>
      ) : s.phase === 0 && can(v, "request") ? (
        head ? (
          <button
            className="gh-btn major"
            onClick={() => submit({ op: "request", drawing: head.id })}
          >
            Yêu cầu báo giá · Bản vẽ v{head.version}
          </button>
        ) : (
          <p>Chưa có bản vẽ phù hợp.</p>
        )
      ) : s.obsolete && s.phase < 6 ? (
        <p className="red">
          Bản cũ đã khóa. Sale cần trình lại bản vẽ mới nhất.
        </p>
      ) : review ? (
        <>
          <label>
            Lý do khi trả mẫu
            <textarea
              rows={2}
              value={reason}
              maxLength={320}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <div className="table-actions">
            <button
              className="gh-btn"
              disabled={!reason.trim()}
              onClick={() => submit({ op: "review", accept: false, reason })}
            >
              Trả mẫu
            </button>
            <button
              className="gh-btn major"
              onClick={() => submit({ op: "review", accept: true, reason: "" })}
            >
              <Check size={15} />
              Duyệt mẫu
            </button>
          </div>
        </>
      ) : s.phase === 4 && can(v, "quote") ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit({
              op: "quote",
              amount: Number(new FormData(e.currentTarget).get("amount")),
            });
          }}
        >
          <label>
            Giá bán (đồng)
            <input
              type="number"
              name="amount"
              min="1"
              max="999999999999"
              step="1"
              required
            />
          </label>
          <button className="gh-btn major">
            Phát hành báo giá kèm bản vẽ v{s.file?.version}
          </button>
        </form>
      ) : s.phase === 5 && can(v, "order") ? (
        <button
          className="gh-btn major"
          onClick={() => submit({ op: "order" })}
        >
          Đặt hàng · {amount(s.amount)}
        </button>
      ) : [6, 7].includes(s.phase) && can(v, "advance") ? (
        <button
          className="gh-btn major"
          onClick={() => submit({ op: "advance" })}
        >
          {s.phase === 6 ? "Bắt đầu sản xuất" : "Xác nhận đã giao"}
        </button>
      ) : (
        <p>
          {
            [
              "Đại lý gửi yêu cầu báo giá.",
              "Sale trình mẫu trong Thiết kế & Thẩm mỹ.",
              "Chờ QLKD duyệt.",
              "Chờ Giám đốc duyệt.",
              "Giám đốc phát hành báo giá.",
              "Chờ đại lý đặt hàng.",
              "Sale xác nhận sản xuất.",
              "Sale xác nhận giao hàng.",
              "Đã hoàn tất đơn hàng.",
            ][s.phase]
          }
        </p>
      )}
      <div className="table-actions">
        <a className="text-link" href={link("crm-design")}>
          Xem thiết kế <ArrowRight size={14} />
        </a>
      </div>
    </section>
  );
}

function Design({ p, v, send, link }: CaseProps) {
  const s = details(p, v);
  const head = s.head;
  const sample = s.sample;
  const [finish, change] = useState<(typeof finishes)[number]>(
    s.sample?.finish ?? "Champagne",
  );
  const [light, setLight] = useState<"3000K" | "4000K" | "6500K">(
    s.sample?.light ?? "3000K",
  );
  const editable =
    can(v, "sample") &&
    s.active &&
    (s.phase === 1 || (s.phase >= 2 && s.phase < 6 && s.obsolete));
  return (
    <>
      <section className="panel">
        <div className="section-title">
          <h3>Đối chiếu vật liệu & ánh sáng</h3>
          <span className="gh-kicker">Minh họa</span>
        </div>
        <div className="gh-split">
          <figure>
            <DesignPreview finish="Graphite" light="6500K" />
            <figcaption>Mẫu đối chiếu · Graphite / 6500K</figcaption>
          </figure>
          <figure>
            <DesignPreview finish={finish} light={light} />
            <figcaption>
              {s.sample &&
              finish === s.sample.finish &&
              light === s.sample.light
                ? "Mẫu đã trình"
                : "Xem thử"}{" "}
              · {finish} / {light}
            </figcaption>
          </figure>
        </div>
        <div className="table-actions">
          <label>
            Hoàn thiện
            <select
              value={finish}
              onChange={(e) =>
                change(finishes.find((x) => x === e.target.value) ?? finish)
              }
            >
              {finishes.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </label>
          <label>
            Ánh sáng
            <select
              value={light}
              onChange={(e) =>
                setLight(
                  e.target.value === "3000K"
                    ? "3000K"
                    : e.target.value === "4000K"
                      ? "4000K"
                      : "6500K",
                )
              }
            >
              {["3000K", "4000K", "6500K"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          {editable && head && (
            <button
              className="gh-btn major"
              onClick={() =>
                send({
                  op: "append",
                  project: p.id,
                  revision: s.revision,
                  action: { op: "sample", drawing: head.id, finish, light },
                })
              }
            >
              Trình mẫu v{head.version}
            </button>
          )}
          {sample && (finish !== sample.finish || light !== sample.light) && (
            <button
              className="gh-btn"
              onClick={() => {
                change(sample.finish);
                setLight(sample.light);
              }}
            >
              Khôi phục mẫu đã trình
            </button>
          )}
        </div>
        {!editable && (
          <p>
            Thay đổi tại đây chỉ để so sánh. Quyết định duyệt áp dụng cho mẫu đã
            trình ghi trên hồ sơ.
          </p>
        )}
      </section>
      {sample && (finish !== sample.finish || light !== sample.light) ? (
        <p className="panel">Khôi phục mẫu đã trình trước khi xử lý hồ sơ.</p>
      ) : (
        <Actions v={v} p={p} send={send} link={link} />
      )}
    </>
  );
}

function Media({
  v,
  live,
  send,
}: {
  v: View;
  live: boolean;
  send: SendCommand;
}) {
  const [brand, filter] = useState<(typeof brands)[number]>(brands[0]);
  const [kind, setKind] = useState("");
  const [publishing, choose] = useState<Medium["kind"]>();
  const [objectId, setId] = useState("");
  return (
    <>
      <div className="section-title panel">
        <div className="table-actions">
          {brands.map((b) => (
            <button
              className="gh-btn"
              aria-pressed={brand === b}
              key={b}
              onClick={() => {
                filter(b);
                choose(undefined);
              }}
            >
              {b}
            </button>
          ))}
        </div>
        <select
          aria-label="Loại tài sản"
          value={kind}
          onChange={(e) => setKind(e.target.value)}
        >
          <option value="">Mọi loại tài sản</option>
          {kinds.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </div>
      <div className="gh-gallery">
        {kinds
          .filter((k) => !kind || k === kind)
          .map((k, i) => {
            const files = v.media
              .filter((m) => m.brand === brand && m.kind === k)
              .sort((a, b) => b.version - a.version);
            const latest = files[0];
            return (
              <section className="panel" key={k}>
                <div className="gh-cover">
                  <DesignPreview
                    finish={
                      finishes[(brands.indexOf(brand) + i) % finishes.length]
                    }
                    light={i % 2 ? "4000K" : "3000K"}
                    section={k === "Bản vẽ" || k === "Mặt cắt"}
                  />
                  <small>Minh họa</small>
                </div>
                <div className="section-title">
                  <h3>{k}</h3>
                  <span className="gh-pill">
                    {latest ? "v" + latest.version : "Chưa có"}
                  </span>
                </div>
                <p>
                  {brand}
                  {latest ? " · " + date(latest.at) : ""}
                </p>
                {latest && (
                  <details className="gh-log">
                    <summary>
                      <Clock3 size={14} /> Lịch sử phiên bản
                    </summary>
                    {files.map((m) => (
                      <p key={m.id}>
                        {m.version !== latest.version && (
                          <LockKeyhole size={13} />
                        )}
                        v{m.version} ·{" "}
                        {m.version === latest.version ? "Hiện hành" : "Đã khóa"}
                        <small>{m.id}</small>
                      </p>
                    ))}
                  </details>
                )}
                {can(v, "publish") &&
                  (publishing === k ? (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (
                          await send({
                            op: "publish",
                            kind: k,
                            brand,
                            previous: latest?.version ?? 0,
                            objectId: live ? objectId : crypto.randomUUID(),
                          })
                        ) {
                          choose(undefined);
                          setId("");
                        }
                      }}
                    >
                      <p>
                        Phiên bản trước sẽ bị khóa.
                        {k === "Bản vẽ"
                          ? " Các mẫu chưa đặt hàng phải trình lại."
                          : ""}
                      </p>
                      {live && (
                        <label>
                          Mã tài sản đã kiểm duyệt
                          <input
                            required
                            value={objectId}
                            onChange={(e) => setId(e.target.value)}
                            placeholder="UUID"
                          />
                        </label>
                      )}
                      <div className="table-actions">
                        <button className="gh-btn major">
                          Xác nhận phát hành
                        </button>
                        <button
                          type="button"
                          aria-label="Hủy"
                          className="gh-btn"
                          onClick={() => choose(undefined)}
                        >
                          <X size={15} />
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      className="gh-btn"
                      onClick={() => {
                        choose(k);
                        setId("");
                      }}
                    >
                      <Plus size={15} />
                      Phiên bản mới
                    </button>
                  ))}
              </section>
            );
          })}
      </div>
    </>
  );
}
