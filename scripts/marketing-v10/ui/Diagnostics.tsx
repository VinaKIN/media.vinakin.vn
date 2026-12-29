import { qrPath } from "../../../lib/group/qr";
import { packTemplate } from "./creative/templates";
import { useState } from "react";
import { amount, nameOf, val } from "./kit";
import { alarms, localMoment, type Ticket } from "../operations";
import { members, allowed, smsParts } from "../suite";
import { designError, safeUrl } from "./creative/studio";
import { total } from "../../../modules/marketing/logic/reconciliation";
import type { Props } from "./Workbench";

function ShowQR({ url }: { url: string }) {
  const [visible, set] = useState(false);
  if (!visible)
    return (
      <button className="btn" onClick={() => set(true)}>
        Tạo QR cho điểm trưng bày
      </button>
    );
  let code;
  try {
    code = qrPath(url);
  } catch {
    return <p>Liên kết quá dài. Hãy rút gọn tên chiến dịch.</p>;
  }
  const { size, path } = code;
  const src =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
    size +
    " " +
    size +
    '"><rect width="100%" height="100%" fill="white"/><path d="' +
    path +
    '"/></svg>';
  return (
    <div className="opBox">
      <svg
        width="210"
        height="210"
        role="img"
        aria-label="QR của liên kết"
        viewBox={"0 0 " + size + " " + size}
      >
        <rect width="100%" height="100%" fill="white" />
        <path d={path} />
      </svg>
      <a
        className="link"
        href={"data:image/svg+xml;charset=utf-8," + encodeURIComponent(src)}
        download="VinaKIN-QR.svg"
      >
        Tải QR
      </a>
    </div>
  );
}
export function Diagnostics({ page, ctx, d, exec }: Props) {
  const { m, cid, tickets, pick, now } = ctx;
  const [query, find] = useState("");
  const [group, select] = useState("");
  const [content, type] = useState(
    "Xin chào {{ten}}, cảm ơn bạn đã quan tâm {{san_pham}}.",
  );
  const [fee, rate] = useState("");
  const [target, choose] = useState("");
  const filter = (
    <input
      aria-label="Tìm hồ sơ"
      placeholder="Tìm tên, mã, địa bàn, nguồn…"
      value={query}
      onChange={(e) => find(e.target.value)}
    />
  );
  const match = (v: string) =>
    v.toLocaleLowerCase("vi").includes(query.trim().toLocaleLowerCase("vi"));
  const list = (all: Ticket[]) => {
    const results = all.filter((t) =>
      match([t.id, t.name, t.region, t.source, t.interest, t.brand].join(" ")),
    );
    return (
      <>
        {filter}
        <small>{results.length} nhu cầu · Hiện tối đa 20 kết quả đầu</small>
        {results.slice(0, 20).map((t) => (
          <button className="task" key={t.id} onClick={() => pick(t)}>
            <span>
              <b>
                {t.id} · {t.name}
              </b>
              <br />
              {t.interest} · {t.owner} ·{" "}
              {alarms(t, now).join(" · ") || "Đã liên hệ"}
            </span>
          </button>
        ))}
      </>
    );
  };
  const stats = (cells: [string, string | number][]) => (
    <div className="opStats">
      {cells.map(([k, v]) => (
        <div key={k} className="opBox">
          <small>{k}</small>
          <strong>{v}</strong>
        </div>
      ))}
    </div>
  );
  const scope = tickets.filter((t) => m.attribution[t.id] === cid);
  const orders = d.ledger.filter(
    (o) => o.ticket && m.attribution[o.ticket] === cid && o.state !== "Đã hủy",
  );
  const spend = m.costs
    .filter((c) => c.campaign === cid)
    .reduce((s, c) => s + c.amount, 0);
  const people = members(
    tickets,
    m.groups.find((g) => g.id === group),
  );
  const selected = people.find((t) => t.id === target) ?? people[0];
  const person = (
    <label>
      Nhu cầu
      <select
        value={selected?.id ?? ""}
        onChange={(e) => choose(e.target.value)}
      >
        {people.map((t) => (
          <option value={t.id} key={t.id}>
            {t.id} · {t.name}
          </option>
        ))}
      </select>
    </label>
  );
  const groups = (
    <label>
      Nhóm liên hệ
      <select value={group} onChange={(e) => select(e.target.value)}>
        <option value="">Tất cả liên hệ</option>
        {m.groups.map((g) => (
          <option value={g.id} key={g.id}>
            {g.name}
          </option>
        ))}
      </select>
    </label>
  );
  const campaign = <b>{nameOf(m, cid)}</b>;
  switch (page) {
    case "Bắt đầu sử dụng":
    case "Trung tâm kết nối":
      return (
        <>
          <p>
            Kiểm tra dữ liệu trên trình duyệt. Các kênh ngoài chưa được kích
            hoạt.
          </p>
          {stats([
            ["Có người nhận", tickets.filter((t) => t.stage >= 4).length],
            ["Sale đã nhận", tickets.filter((t) => t.stage >= 5).length],
            ["Đơn chưa ghép", d.ledger.filter((x) => !x.ticket).length],
            [
              "Người gửi đã khai báo",
              m.settings.filter((x) => x.name === "Người gửi").length,
            ],
          ])}
          {[
            "Website",
            "Facebook",
            "Zalo OA",
            "Email",
            "Sự kiện",
            "Google Ads",
            "Meta",
            "TikTok",
          ].map((name) => {
            const all = tickets.filter((x) => x.source === name);
            return (
              <div key={name} className="opBox">
                <b>
                  {name} · {all.length} nhu cầu
                </b>
                <small>
                  {all.filter((t) => t.stage >= 5).length} đã nhận ·{" "}
                  {all.filter((t) => t.stage < 4).length} chưa giao ·{" "}
                  {all.filter((t) => t.stage === 4).length} chờ Sale nhận
                </small>
                {all[0] && (
                  <button className="link" onClick={() => pick(all[0])}>
                    Xem {all[0].id}
                  </button>
                )}
              </div>
            );
          })}
        </>
      );
    case "Dashboard":
    case "Lead Data": {
      const queue = tickets.filter((t) => alarms(t, now).length);
      const groups = [
        "Quá hạn",
        "Chờ Sale nhận",
        "Cần bổ sung",
        "Thiếu địa bàn",
        "Hẹn gọi lại",
        "Chờ đại lý",
        "Cần chuyển đại lý",
      ];
      return (
        <>
          {stats([
            ["Cần theo dõi", queue.length],
            ["Quá hạn", queue.filter((t) => t.late).length],
            ["Trả về", tickets.filter((t) => t.rework).length],
            [
              "Nhận / đã giao",
              tickets.some((t) => t.stage >= 4)
                ? amount(
                    (100 * tickets.filter((t) => t.stage >= 5).length) /
                      tickets.filter((t) => t.stage >= 4).length,
                  ) + "%"
                : "—",
            ],
            ["Sale đã nhận", tickets.filter((t) => t.stage >= 5).length],
            ["Đã hẹn", tickets.filter((t) => t.callAt).length],
          ])}
          <select
            aria-label="Lọc vấn đề"
            value={group}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">Mọi vấn đề</option>
            {groups.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
          {list(
            queue
              .filter((t) => !group || alarms(t, now).includes(group))
              .sort((a, b) => Number(b.late) - Number(a.late)),
          )}
        </>
      );
    }
    case "GERTIO":
    case "ROMADIO": {
      const all = tickets.filter((t) => t.brand === page);
      return (
        <>
          {stats([
            ["Có đại lý", all.filter((t) => t.referral).length],
            [
              "Chờ phản hồi",
              all.filter((t) => t.referral && !t.referral.accepted).length,
            ],
            ["Đã phản hồi", all.filter((t) => t.referral?.accepted).length],
            [
              "Đã chuyển lại",
              all.filter((t) => t.referral?.prior.length).length,
            ],
          ])}
          <p>Chọn hồ sơ để xem xác nhận chia sẻ và lịch sử chuyển đại lý.</p>
          {list(all.filter((t) => t.shareProof || t.referral))}
        </>
      );
    }
    case "Cài đặt":
      return (
        <>
          {filter}
          {m.settings.map((s, i) => {
            const latest = m.settings.find(
              (x) => x.name === s.name && x.title === s.title,
            );
            return (
              match(s.title + s.name) && (
                <section key={i} className="opBox">
                  <b>
                    {s.name} · {s.title}
                  </b>
                  <p>{s.body}</p>
                  {latest !== s && (
                    <>
                      <small>Mới nhất · {latest?.body}</small>
                      {ctx.seat === "Giám đốc" && (
                        <button
                          className="btn"
                          onClick={() => exec({ kind: "restore", index: i })}
                        >
                          Khôi phục thành bản mới
                        </button>
                      )}
                    </>
                  )}
                </section>
              )
            );
          })}
          {!m.settings.length && <p>Chưa lưu cấu hình.</p>}
        </>
      );
    case "Hộp thư":
      return (
        <>
          {m.threads
            .filter((t) => !t.lead)
            .map((t) => (
              <form
                className="opBox"
                key={t.id}
                onSubmit={(e) => {
                  e.preventDefault();
                  void exec({
                    kind: "attach",
                    id: t.id,
                    lead: val(new FormData(e.currentTarget), "lead"),
                  });
                }}
              >
                <b>
                  {t.source} · {t.name}
                </b>
                <p>{t.messages.at(-1)?.body}</p>
                <label>
                  Đối chiếu trước khi gắn
                  <select name="lead" required defaultValue="">
                    <option value="">Chọn nhu cầu đã xác minh</option>
                    {tickets.map((r) => (
                      <option value={r.id} key={r.id}>
                        {r.id} · {r.name} · {r.interest} · {r.region}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="btn">Gắn hội thoại</button>
              </form>
            ))}
          {list(tickets.filter((t) => m.threads.some((x) => x.lead === t.id)))}
        </>
      );
    case "Chiến dịch":
    case "Chi phí": {
      const assisted = m.threads.filter(
        (h) => h.lead && m.attribution[h.lead] === cid,
      );
      const accepted = scope.filter((r) => r.stage >= 5);
      return (
        <>
          {campaign}
          {stats([
            ["Chi phí", amount(spend) + " đ"],
            [
              "Chi / Sale nhận",
              accepted.length
                ? amount(Math.round(spend / accepted.length)) + " đ"
                : "—",
            ],
            ["Đơn đối soát", orders.length],
            [
              "Doanh số",
              amount(orders.reduce((s, r) => s + total(r), 0)) + " đ",
            ],
            ["Liên hệ", members(scope).length],
            ["Nhu cầu", scope.length],
          ])}
          <p>
            {m.posts.filter((p) => p.campaign === cid).length} bài ·{" "}
            {m.assets.filter((a) => a.campaign === cid).length} thiết kế ·{" "}
            {assisted.length} hội thoại hỗ trợ
          </p>
          {list(scope)}
        </>
      );
    }
    case "Studio nội dung":
    case "Lịch đăng": {
      const rows = m.posts
        .filter((p) => (page === "Lịch đăng" ? p.due > 0 : p.campaign === cid))
        .filter((p) => match(p.title + p.channel))
        .sort((a, b) => a.due - b.due);
      return (
        <>
          {filter}
          {!rows.length && <p>Chưa có bài phù hợp.</p>}
          {rows.map((p) => (
            <section key={p.id} className="opBox">
              <b>{p.title}</b>
              <small>
                {p.channel} · {p.status} {p.due > 0 && localMoment(p.due)}
              </small>
              <p>{p.body}</p>
              {d.revisions
                .filter((x) => x.post === p.id)
                .map((x, i) => (
                  <details key={i}>
                    <summary>Trước sửa · {localMoment(x.at)}</summary>
                    <p>{x.title}</p>
                    <p>{x.body}</p>
                  </details>
                ))}
              {ctx.seat === p.author &&
                ["Đã duyệt", "Đã lên lịch", "Chờ duyệt"].includes(p.status) && (
                  <button
                    className="btn"
                    onClick={() => exec({ kind: "amend", id: p.id })}
                  >
                    Hủy lịch và đưa về nháp để sửa
                  </button>
                )}
            </section>
          ))}
        </>
      );
    }
    case "Email":
    case "SMS Brandname":
    case "Zalo ZNS": {
      const eligible = people.filter((t) => allowed(m, t, page));
      const render = (t: Ticket) =>
        content
          .replaceAll("{{ten}}", t.name)
          .replaceAll("{{san_pham}}", t.brand);
      const parts = eligible.reduce((n, t) => n + smsParts(render(t)), 0);
      return (
        <>
          {groups}
          {stats([
            ["Trong nhóm", people.length],
            ["Đủ điều kiện", eligible.length],
            ["Bị loại", people.length - eligible.length],
            [
              "Lượt đã thử",
              m.batches
                .filter((b) => b.channel === page && b.campaign === cid)
                .reduce((s, b) => s + b.sent.length, 0),
            ],
          ])}
          {page === "Email" && (
            <p>
              Người gửi khai báo ·{" "}
              {m.settings.find((s) => s.name === "Người gửi")?.body ??
                "Chưa khai báo"}{" "}
              · Chưa xác thực gửi thật
            </p>
          )}
          {page === "Zalo ZNS" && (
            <small>
              Mẫu kiểm thử nội bộ. Chưa đối chiếu trạng thái duyệt từ OA.
            </small>
          )}
          {person}
          <label>
            Thử biến nội dung
            <textarea
              value={content}
              onChange={(e) => type(e.target.value)}
              maxLength={3000}
            />
          </label>
          {selected && (
            <p className="opBox">
              {render(selected)}
              <small>
                {allowed(m, selected, page)
                  ? "Có thể chạy thử"
                  : "Không đủ điều kiện"}
                {render(selected).includes("{{") && " · Còn biến chưa ghép"}
              </small>
            </p>
          )}
          {page === "SMS Brandname" && (
            <>
              <label>
                Đơn giá thử mỗi phần
                <input
                  type="number"
                  min="0"
                  value={fee}
                  onChange={(e) => rate(e.target.value)}
                />
              </label>
              <b>
                {parts} phần dự kiến ·{" "}
                {fee && +fee >= 0
                  ? amount(parts * Number(fee)) + " đ"
                  : "Chưa có đơn giá"}
              </b>
            </>
          )}
          <h3>Kiểm tra trường hợp bị loại</h3>
          {list(people.filter((t) => !allowed(m, t, page)))}
        </>
      );
    }
    case "Nhóm liên hệ": {
      const ids = new Set(people.map((t) => t.contactId));
      return (
        <>
          {groups}
          {m.groups
            .filter((g) => g.id !== group)
            .map((g) => {
              const overlap = members(tickets, g).filter((t) =>
                ids.has(t.contactId),
              );
              return (
                <details key={g.id}>
                  <summary>
                    {g.name} · {overlap.length} liên hệ chung
                  </summary>
                  {list(overlap)}
                </details>
              );
            })}
        </>
      );
    }
    case "Liên hệ":
    case "Điểm tiềm năng": {
      const t = tickets.find((t) => t.id === target) ?? tickets[0];
      if (!t) return <p>Chưa có hồ sơ.</p>;
      const related = tickets.filter((x) => x.contactId === t.contactId);
      return (
        <>
          <select
            aria-label="Nhu cầu cần xem"
            value={t.id}
            onChange={(e) => choose(e.target.value)}
          >
            {tickets.map((x) => (
              <option value={x.id} key={x.id}>
                {x.id} · {x.name}
              </option>
            ))}
          </select>
          {stats([
            ["Điểm hiện tại", t.points],
            ["Số nhu cầu", related.length],
          ])}
          {m.events
            .filter((e) => e.lead === t.id)
            .map((e, i) => (
              <p key={i}>
                {localMoment(e.at)} · {e.event} · {e.delta > 0 ? "+" : ""}
                {e.delta}
              </p>
            ))}
          {list(related)}
        </>
      );
    }
    case "URL tracking":
      return (
        <>
          {campaign}
          {m.links
            .filter((l) => l.campaign === cid)
            .map((l) => (
              <details key={l.url}>
                <summary>
                  {l.source} · {l.url}
                </summary>
                <ShowQR url={l.url} />
                {list(
                  scope.filter((t) =>
                    m.events.some(
                      (e) => e.lead === t.id && e.event.endsWith(" · " + l.url),
                    ),
                  ),
                )}
              </details>
            ))}
          {!m.links.some((l) => l.campaign === cid) && (
            <p>
              Tạo liên kết trên trang URL tracking để theo dõi nhu cầu theo
              đường dẫn.
            </p>
          )}
        </>
      );
    default: {
      const designs = m.assets.filter(
        (a) => a.campaign === cid && a.art.surface === page,
      );
      return (
        <>
          {campaign}
          <small>
            Kiểm tra cấu trúc liên kết trên máy. Chưa xác minh trang đích trực
            tuyến.
          </small>
          {!designs.length && <p>Hãy lưu thiết kế trước khi kiểm tra.</p>}
          {designs.map(({ art, id }) => (
            <section key={id} className="opBox">
              <b>
                {art.name} · {id}
              </b>
              <button
                className="btn"
                onClick={() =>
                  ctx.act({
                    kind: "art",
                    surface: art.surface,
                    campaign: cid,
                    source: packTemplate(art),
                  })
                }
              >
                Tạo bản mới từ phiên bản này
              </button>
              <small>{designError(art) || "Đủ trường trong thiết kế"}</small>
              {art.blocks
                .filter((b) => b.kind === "button")
                .map((b, i) => (
                  <p key={i}>
                    {b.text} ·{" "}
                    {b.url && safeUrl(b.url) ? b.url : "Cần sửa liên kết"}
                  </p>
                ))}
              {["Form", "Landing page"].includes(page) && (
                <p>
                  {art.brand} · {art.interest} · {art.thank}
                </p>
              )}
            </section>
          ))}
          {page === "Form" && list(scope.filter((t) => t.source === "Website"))}
        </>
      );
    }
  }
}
