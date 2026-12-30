import { Artwork } from "./Artwork";
import { useState } from "react";
import { ArrowUpRight, Copy, MessageCircle, CalendarPlus } from "lucide-react";
import { useSales } from "../useSales";
import { list, isOpenTask, type Row } from "../../../lib/crm/sales-model";
import { norm } from "../../../lib/crm/relations";
import { noContact } from "../../../lib/crm/web-view";
import { vi, confirmed } from "../../../lib/crm/sales-calc";
import { linkTo } from "../../../lib/crm/quick-find";
import { illustration, photo } from "./photos";

const phrases = [
  [
    "Khảo sát",
    "Anh/chị cho em xin khung giờ thuận tiện để đội kỹ thuật khảo sát công trình nhé.",
  ],
  [
    "Bản vẽ",
    "Anh/chị vui lòng xác nhận kích thước và màu khung trên bản vẽ trước khi em lập báo giá.",
  ],
  [
    "Hẹn giao",
    "Anh/chị cho em xin thời gian và đầu mối tiếp nhận tại công trình.",
  ],
  [
    "Sau bán",
    "Cửa và phụ kiện đang vận hành thế nào ạ? Em có thể sắp xếp kiểm tra nếu anh/chị cần.",
  ],
];

export function Interests({ customer }: { customer: Row }) {
  const m = useSales();
  const records = [
    ...list(m.db, "quote"),
    ...list(m.db, "order").filter(confirmed),
  ].filter((r) => r.customer === customer.id);
  const codes = [
    ...new Set(records.flatMap((r) => r.lines?.map((l) => l.sku) ?? [])),
  ];
  const products = codes
    .map((id) => m.db[id])
    .filter((p) => p?.kind === "product");
  return (
    <section className="at">
      <div className="at-heading">
        <h3>Sản phẩm đã hỏi và mua</h3>
        <a
          href={m.href("crm-activities", { desk: "chat", client: customer.id })}
        >
          <MessageCircle size={16} />
          Trao đổi
        </a>
      </div>
      <small>Tổng hợp từ báo giá và đơn đã xác nhận</small>
      {products.slice(0, 3).map((p) => (
        <a
          key={p.id}
          className="at-row"
          href={m.href("crm-products", { view: p.id })}
        >
          <Artwork src={photo(m.portable, illustration(p.name))} alt="" />
          <span>
            <b>{p.name}</b>
            <small>
              {p.brand} · {p.id}
            </small>
          </span>
          <ArrowUpRight size={16} />
        </a>
      ))}
      {!products.length && <p>Chưa có mã hàng liên quan.</p>}
      {products.length > 3 && (
        <button onClick={() => m.set({ section: "Bán hàng" })}>
          Xem giao dịch của {products.length} mã hàng
        </button>
      )}
    </section>
  );
}

export function Conversation() {
  const m = useSales(),
    [query, search] = useState(""),
    [drafts, store] = useState<Record<string, string>>({}),
    [filter, choose] = useState("Tất cả");
  const work = list(m.db, "activity"),
    clients = list(m.db, "customer").filter((c) => c.active);
  const related = (r: Row) => work.filter((w) => w.customer === r.id);
  const due = (r: Row) =>
    related(r).some((w) => isOpenTask(w) && w.date <= m.today);
  const shown = clients.filter(
    (c) =>
      norm(c.id + " " + c.name).includes(norm(query)) &&
      (filter === "Tất cả" || (filter === "Đến hạn" ? due(c) : !!drafts[c.id])),
  );
  const client = m.params.client
    ? clients.find((c) => c.id === m.params.client)
    : shown[0];
  const text = client ? drafts[client.id] || "" : "";
  const change = (value: string) => {
    if (client) {
      if (!m.params.client) m.set({ client: client.id }, true);
      store({ ...drafts, [client.id]: value });
    }
  };
  const assistant = /^@(Sale|CSKH|BáoGiá)(?:\s|$)/iu
    .exec(text)?.[1]
    ?.toLowerCase();
  const events = client
    ? related(client).sort((a, b) => b.date.localeCompare(a.date))
    : [];
  return (
    <>
      <div className="at-tools">
        <a
          href={m.portable ? "chat.html" : "/crm/chat"}
          target="_blank"
          rel="noopener"
        >
          Mở VINAKIN CHAT <ArrowUpRight size={15} />
        </a>
        <span>
          Soạn nội dung từ lịch chăm sóc. Bản nháp chỉ giữ khi đang mở mục này.
        </span>
      </div>
      <div className="at-split at-inbox">
        <article className="at-card">
          <input
            type="search"
            aria-label="Tìm khách trao đổi"
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="Tên hoặc mã khách"
          />
          <div className="at-switch">
            {["Tất cả", "Đến hạn", "Bản nháp"].map((x) => (
              <button
                key={x}
                aria-pressed={x === filter}
                onClick={() => choose(x)}
              >
                {x}
              </button>
            ))}
          </div>
          <div className="at-list">
            {shown.map((c) => (
              <button
                key={c.id}
                className="at-row"
                aria-pressed={client?.id === c.id}
                onClick={() => m.set({ client: c.id })}
              >
                <span>
                  <b>{c.name}</b>
                  <small>
                    {c.id} ·{" "}
                    {drafts[c.id] ? "Đang soạn" : due(c) ? "Cần xử lý" : c.rep}
                  </small>
                </span>
              </button>
            ))}
            {!shown.length && <p>Không tìm thấy khách phù hợp.</p>}
          </div>
        </article>
        <article className="at-card">
          {client ? (
            <>
              <div className="at-heading">
                <h3>{client.name}</h3>
                <a
                  href={m.href("crm-customers", { view: client.id, full: "1" })}
                >
                  Hồ sơ <ArrowUpRight size={15} />
                </a>
              </div>
              <div className="at-list">
                {events.map((r) => (
                  <a key={r.id} href={m.href(...linkTo(r))} className="at-row">
                    <span>
                      <b>{r.name}</b>
                      <small>
                        {vi(r.date)} · {r.status}
                      </small>
                    </span>
                    <ArrowUpRight size={15} />
                  </a>
                ))}
              </div>
              {noContact(client) ? (
                <p role="alert">
                  Khách đã từ chối liên hệ. Không soạn tin cho hồ sơ này.
                </p>
              ) : (
                <>
                  <div className="at-tools">
                    {phrases.map(([label, phrase]) => (
                      <button
                        key={label}
                        onClick={() =>
                          change([text, phrase].filter(Boolean).join("\n"))
                        }
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <details open={text.startsWith("@") || undefined}>
                    <summary>Gõ @ để gọi trợ lý theo hồ sơ</summary>
                    <div className="at-tools">
                      {["Sale", "CSKH", "BáoGiá"].map((name) => (
                        <button
                          key={name}
                          onClick={() =>
                            change(
                              "@" + name + " " + text.replace(/^@\S*\s*/, ""),
                            )
                          }
                        >
                          @{name}
                        </button>
                      ))}
                    </div>
                    {assistant && (
                      <Assistant name={assistant} client={client} />
                    )}
                  </details>
                  <textarea
                    rows={4}
                    aria-label="Nội dung nháp"
                    value={text}
                    onChange={(e) => change(e.target.value)}
                    placeholder="Soạn nội dung hoặc gõ @ để chọn trợ lý…"
                  />
                  <div className="at-tools">
                    <button
                      disabled={!text.trim() || text.startsWith("@")}
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(text);
                          m.say(
                            "Đã chép nội dung. Kiểm tra người nhận và quyền liên hệ trước khi gửi.",
                          );
                        } catch {
                          m.warn("Hãy chọn và sao chép nội dung trong ô soạn.");
                        }
                      }}
                    >
                      <Copy size={15} />
                      Sao chép
                    </button>
                    <a
                      href={m.href("crm-activities", {
                        view: "new",
                        from: client.id,
                      })}
                    >
                      <CalendarPlus size={16} />
                      Ghi hoạt động
                    </a>
                  </div>
                  <small>
                    Chưa gửi tin. Kiểm tra sự đồng ý của khách trước khi liên
                    hệ.
                  </small>
                </>
              )}
            </>
          ) : (
            <p>Chọn một khách thuộc phạm vi của bạn.</p>
          )}
        </article>
      </div>
    </>
  );
}

function Assistant({ name, client }: { name: string; client: Row }) {
  const m = useSales(),
    kind = name === "sale" ? "deal" : name === "cskh" ? "activity" : "quote";
  const records = list(m.db, kind)
    .filter(
      (r) =>
        r.customer === client.id &&
        r.active &&
        (kind === "deal"
          ? r.status === "Đang mở"
          : kind === "activity"
            ? isOpenTask(r)
            : true),
    )
    .sort((a, b) =>
      kind === "activity"
        ? a.date.localeCompare(b.date)
        : b.date.localeCompare(a.date),
    );
  return (
    <div className="at-callout" role="status">
      <b>
        {kind === "deal"
          ? "Cơ hội đang mở"
          : kind === "activity"
            ? "Việc chưa hoàn tất"
            : "Báo giá gần nhất"}{" "}
        · {records.length}
      </b>
      <small>Tra cứu nội bộ theo quy tắc, không gửi nội dung cho AI.</small>
      {records.slice(0, 3).map((row) => (
        <a key={row.id} href={m.href(...linkTo(row))}>
          {row.id} · {row.status} · {vi(row.date)} <ArrowUpRight size={14} />
        </a>
      ))}
      {!records.length && <p>Chưa có bản ghi phù hợp.</p>}
    </div>
  );
}
