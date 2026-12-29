import { useState } from "react";
import { channels } from "../spec";
import { answer, type Action } from "../desk";
import { localMoment } from "../operations";
import { products } from "./logic";
import { Clock, amount, nameOf, options, val } from "./kit";
import { allowed } from "../suite";
import {
  packet,
  reconcile,
  total,
  type Packet,
} from "../../../modules/marketing/logic/reconciliation";
import type { Props } from "./Workbench";
import { download } from "./Reports";

export function CampaignCare({ ctx, d, exec }: Props) {
  const { m, cid, tickets } = ctx;
  const [count, set] = useState(2);
  const [selected, choose] = useState("");
  const people = tickets.filter((t) => m.attribution[t.id] === cid);
  const t = people.find((t) => t.id === selected) ?? people[0];
  const plans = d.plans.filter((p) => p.campaign === cid);
  return (
    <>
      <h3>{nameOf(m, cid)}</h3>
      <p>
        Chạy thử trên thiết bị này. Mỗi bước kiểm tra lại lựa chọn nhận tin của
        khách. Dừng khi khách phản hồi hoặc có đơn.
      </p>
      <details open={!plans.length}>
        <summary>Thiết kế hành trình</summary>
        <form
          className="opBox"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              f = new FormData(form);
            const trigger = val(f, "trigger");
            const steps = Array.from({ length: count }, (_, i) => ({
              channel:
                channels.find((c) => c === val(f, "channel" + i)) ?? "Email",
              body: val(f, "body" + i),
              wait: Number(val(f, "wait" + i)),
            }));
            if (
              await exec({
                kind: "plan",
                campaign: cid,
                name: val(f, "name"),
                trigger:
                  trigger === "Nhận Form" || trigger === "Đã giao hàng"
                    ? trigger
                    : "Chọn hồ sơ",
                steps,
              })
            ) {
              form.reset();
              set(2);
              form.closest("details")?.removeAttribute("open");
            }
          }}
        >
          <label>
            Tên hành trình
            <input
              name="name"
              maxLength={240}
              required
              placeholder="Chăm sóc sau tư vấn"
            />
          </label>
          <label>
            Điểm bắt đầu
            <select name="trigger">
              {options(["Chọn hồ sơ", "Nhận Form", "Đã giao hàng"])}
            </select>
          </label>
          {Array.from({ length: count }, (_, i) => (
            <div key={i} className="opBox">
              <div className="opLine">
                <label>
                  Bước {i + 1}
                  <select name={"channel" + i} defaultValue={channels[i % 3]}>
                    {options(channels)}
                  </select>
                </label>
                <label>
                  Chờ thêm (phút)
                  <input
                    name={"wait" + i}
                    type="number"
                    required
                    min={0}
                    max={43200}
                    defaultValue={i ? 30 : 0}
                  />
                </label>
              </div>
              <label>
                Nội dung thử
                <textarea name={"body" + i} maxLength={3000} required />
              </label>
            </div>
          ))}
          <div className="opLine">
            <button
              className="btn"
              type="button"
              disabled={count >= 6}
              onClick={() => set(count + 1)}
            >
              + Thêm bước
            </button>
            <button
              type="button"
              disabled={count <= 2}
              className="btn"
              onClick={() => set(count - 1)}
            >
              Bỏ bước cuối
            </button>
            <button className="btn primary">Lưu & bật thử</button>
          </div>
          <small>
            Chọn ít nhất hai kênh khác nhau. Dừng phiên bản hiện tại trước khi
            lưu phiên bản mới.
          </small>
        </form>
      </details>
      <label>
        Hồ sơ chạy thử
        <select value={t?.id ?? ""} onChange={(e) => choose(e.target.value)}>
          {people.map((x) => (
            <option key={x.id} value={x.id}>
              {x.id} · {x.name} · {x.interest}
            </option>
          ))}
        </select>
      </label>
      {t && (
        <div className="opLine">
          {channels.map((c) => (
            <small key={c}>
              {c} · {allowed(m, t, c) ? "Đủ điều kiện" : "Chặn"}
            </small>
          ))}
          <button className="link" onClick={() => ctx.pick(t)}>
            Xem hồ sơ
          </button>
        </div>
      )}
      <Clock ctx={ctx} />
      {plans.map((p) => (
        <div key={p.id} className="opBox">
          <b>
            {p.name} · v{p.version} · {p.state}
          </b>
          <small>
            {p.trigger} →{" "}
            {p.steps.map((s) => s.channel + " (+" + s.wait + "′)").join(" → ")}
          </small>
          <details>
            <summary>Nội dung theo bước</summary>
            {p.steps.map((s, i) => (
              <p key={i}>
                {s.channel} · {s.body}
              </p>
            ))}
          </details>
          {p.state !== "Dừng" && (
            <div className="opLine">
              {t && p.state === "Chạy thử" && p.trigger === "Chọn hồ sơ" && (
                <button
                  className="btn primary"
                  disabled={d.runs.some(
                    (r) => r.plan === p.id && r.lead === t.id,
                  )}
                  onClick={() => exec({ kind: "start", id: p.id, lead: t.id })}
                >
                  Chạy thử {t.id}
                </button>
              )}
              <button
                className="btn"
                onClick={() =>
                  exec({
                    kind: "toggle",
                    id: p.id,
                    mode: p.state === "Tạm dừng" ? "Tiếp tục" : "Tạm dừng",
                  })
                }
              >
                {p.state === "Tạm dừng" ? "Tiếp tục" : "Tạm dừng"}
              </button>
              <button
                className="btn"
                onClick={() => exec({ kind: "toggle", id: p.id, mode: "Dừng" })}
              >
                Dừng phiên bản
              </button>
            </div>
          )}
          {d.runs
            .filter((r) => r.plan === p.id)
            .map((r) => (
              <details key={r.id}>
                <summary>
                  {r.lead} · {r.state}{" "}
                  {r.state === "Chờ" && " · " + localMoment(r.at)}
                </summary>
                {r.log.map((l, i) => (
                  <p key={i}>{l}</p>
                ))}
                {r.state === "Chờ" && (
                  <button
                    className="btn"
                    onClick={() =>
                      exec({
                        kind: "reply",
                        lead: r.lead,
                        note: "Khách phản hồi trong hành trình thử",
                      })
                    }
                  >
                    Thử khách phản hồi
                  </button>
                )}
              </details>
            ))}
        </div>
      ))}
    </>
  );
}

export function Knowledge({ ctx, d, page, exec }: Props | (Pick<Props, "ctx" | "d"> & {page:"Trung tâm Chatbot"; exec?:never})) {
  const [brand, set] = useState(products[0]);
  const [question, ask] = useState("");
  const [conversation, chat] = useState<string[]>([]);
  const found = answer(d, brand, question, ctx.now);
  const lib = d.library.filter((a) => a.brand === brand);
  return (
    <>
      <label>
        Sản phẩm
        <select
          value={brand}
          onChange={(e) => {
            set(e.target.value);
            ask("");
            chat([]);
          }}
        >
          {options(products)}
        </select>
      </label>
      {page === "Tri thức AI" ? (
        <>
          {ctx.seat === "Marketing" && (
            <form
              className="opBox"
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget,
                  f = new FormData(form);
                if (
                  await exec({
                    kind: "article",
                    brand,
                    question: val(f, "question"),
                    answer: val(f, "answer"),
                    source: val(f, "source"),
                    public: f.has("public"),
                    expires: Date.parse(val(f, "expires") + "T23:59:59+07:00"),
                  })
                )
                  form.reset();
              }}
            >
              <label>
                Câu hỏi
                <input name="question" required maxLength={240} />
              </label>
              <label>
                Câu trả lời
                <textarea name="answer" required maxLength={3000} />
              </label>
              <label>
                Nguồn và phiên bản
                <input
                  name="source"
                  required
                  placeholder="Catalogue · mã tài liệu · trang"
                  maxLength={240}
                />
              </label>
              <label>
                Dùng đến hết ngày
                <input name="expires" required type="date" />
              </label>
              <label className="opsCheck">
                <input name="public" type="checkbox" />
                Cho phép dùng để trả lời khách
              </label>
              <button className="btn primary">Trình Giám đốc duyệt</button>
            </form>
          )}
          {!lib.length && (
            <p>
              Marketing soạn tài liệu, Giám đốc kiểm tra nguồn trước khi duyệt.
            </p>
          )}
          {lib.map((a) => (
            <div key={a.id} className="opBox">
              <b>
                {a.question} · v{a.version}
              </b>
              <p>{a.answer}</p>
              <small>
                {a.source} · {a.public ? "Dùng cho khách" : "Nội bộ"} ·{" "}
                {localMoment(a.expires)}
              </small>
              <strong>
                {a.expires <= ctx.now ? "Hết hiệu lực" : a.status}
              </strong>
              {ctx.seat === "Giám đốc" && (
                <div className="opLine">
                  {a.status === "Chờ duyệt" && a.expires > ctx.now && (
                    <button
                      className="btn primary"
                      onClick={() =>
                        exec({ kind: "review", id: a.id, action: "Duyệt" })
                      }
                    >
                      Duyệt
                    </button>
                  )}
                  {["Đã duyệt", "Chờ duyệt"].includes(a.status) && (
                    <button
                      className="btn"
                      onClick={() =>
                        exec({ kind: "review", id: a.id, action: "Thu hồi" })
                      }
                    >
                      Thu hồi
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </>
      ) : (
        <>
          <small>Tra cứu mẫu đã duyệt. Chưa dùng dịch vụ AI bên ngoài.</small>
          {conversation.map((line, i) => (
            <p className="opBox" key={i}>
              {line}
            </p>
          ))}
          <form
            className="opBox"
            onSubmit={(e) => {
              e.preventDefault();
              if (question.trim()) {
                chat([
                  ...conversation,
                  "Khách · " + question,
                  "Tư vấn · " +
                    (found
                      ? found.answer +
                        " — " +
                        found.source +
                        " · v" +
                        found.version
                      : "Chưa có câu trả lời đã duyệt. Chuyển nhân viên."),
                ]);
                ask("");
              }
            }}
          >
            <label>
              Câu hỏi thử
              <input
                maxLength={240}
                required
                value={question}
                onChange={(e) => ask(e.target.value)}
              />
            </label>
            {lib
              .filter((x) => answer(d, brand, x.question, ctx.now)?.id === x.id)
              .map((a) => (
                <button
                  className="link"
                  type="button"
                  key={a.id}
                  onClick={() => ask(a.question)}
                >
                  {a.question}
                </button>
              ))}
            <button className="btn primary">Thử trả lời</button>
          </form>
          {!!conversation.length && (
            <button
              className="btn"
              onClick={async () => {
                if (
                  await ctx.act({
                    kind: "inbound",
                    source: "Chatbot",
                    name: "Tư vấn " + brand,
                    body: conversation.join("\n").slice(-5000),
                  })
                )
                  ctx.go("Hộp thư");
              }}
            >
              Chuyển hội thoại cho nhân viên
            </button>
          )}
        </>
      )}
    </>
  );
}

export function Reconciliation({ ctx, d, exec }: Props) {
  const [pending, load] = useState<Packet>();
  const [error, fail] = useState("");
  const [term, filter] = useState("");
  const [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const [scope, choose] = useState("");
  const rows = d.ledger.filter(
    (r) =>
      (scope === "unmatched"
        ? !r.ticket
        : !scope || (r.ticket && ctx.m.attribution[r.ticket] === scope)) &&
      [r.order, r.lead, r.ticket, r.deal, r.source, r.campaign]
        .join(" ")
        .toLowerCase()
        .includes(term.trim().toLowerCase()) &&
      ((!from && !to) ||
        r.entries.some((e) => e.date >= from && (!to || e.date <= to))),
  );
  const sum = (r: (typeof rows)[number]) => total(r, from, to || "9999");
  const cost = ctx.m.costs
    .filter((c) => scope && c.campaign === scope)
    .reduce((a, c) => a + c.amount, 0);
  const revenue = rows.reduce((s, r) => s + sum(r), 0);
  const leads = ctx.tickets.filter((t) => ctx.m.attribution[t.id] === scope);
  async function read(file: File) {
    fail("");
    load(undefined);
    try {
      if (file.size > 5000000) throw Error();
      const batch = packet.parse(JSON.parse(await file.text()));
      reconcile(d.ledger, batch);
      load(batch);
    } catch {
      fail(
        "Tệp quá lớn, sai định dạng, cũ hơn hoặc xung đột nguồn. Chưa ghi dữ liệu.",
      );
    }
  }
  return (
    <>
      <small>
        CRM Kinh doanh → Báo cáo → Nguồn khách → Xuất đối soát Marketing. Chỉ
        dùng tệp thử từ hệ thống này. Tách riêng số mẫu của báo cáo cũ.
      </small>
      {ctx.seat === "Giám đốc" && (
        <div className="opBox">
          <label>
            Nhập kết quả từ Kinh doanh
            <input
              type="file"
              accept=".json"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void read(f);
                e.target.value = "";
              }}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          {pending && (
            <>
              <p>
                {pending.rows.length} đơn ·{" "}
                {amount(pending.rows.reduce((s, r) => s + total(r), 0))} đ ·{" "}
                {pending.rows.filter((r) => r.state === "Đã hủy").length} hủy
              </p>
              <button
                className="btn primary"
                onClick={async () => {
                  if (await exec({ kind: "import", packet: pending }))
                    load(undefined);
                }}
              >
                Xác nhận đối soát
              </button>
            </>
          )}
        </div>
      )}
      <div className="opLine">
        <input
          placeholder="Tìm mã, nguồn hoặc chiến dịch"
          aria-label="Tìm đơn"
          value={term}
          onChange={(e) => filter(e.target.value)}
        />
        <select
          aria-label="Chiến dịch đối soát"
          value={scope}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">Mọi chiến dịch</option>
          <option value="unmatched">Chưa ghép</option>
          {ctx.m.campaigns.map((c) => (
            <option value={c.id} key={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <div className="opLine">
        <label>
          Ngày ghi từ
          <input
            type="date"
            max={to}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label>
          Đến
          <input
            min={from}
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
      </div>
      <h3>
        {rows.filter((r) => r.state !== "Đã hủy").length} đơn ·{" "}
        {amount(revenue)} đ
      </h3>
      <small>
        {rows.filter((r) => r.state === "Đã hủy").length} hủy ·{" "}
        {rows.filter((r) => !r.ticket).length} chưa ghép · Nguồn đầu tiên theo
        Kinh doanh
      </small>
      {scope && scope !== "unmatched" && !from && !to && !term && (
        <p>
          Toàn chiến dịch · {leads.length} nhu cầu · Chi {amount(cost)} đ ·
          Doanh số / chi phí {cost ? amount(revenue / cost) : "—"}
        </p>
      )}
      {ctx.canExport && rows.length > 0 && (
        <button
          className="btn"
          onClick={() =>
            download([
              {
                name: "Đối soát",
                rows: [
                  [
                    "Đơn",
                    "Lead KD",
                    "Nhu cầu",
                    "Cơ hội",
                    "Nguồn",
                    "Trạng thái",
                    "Doanh số",
                  ],
                  ...rows.map((r) => [
                    r.order,
                    r.lead,
                    r.ticket ?? "",
                    r.deal ?? "",
                    r.source,
                    r.state,
                    String(sum(r)),
                  ]),
                ],
              },
            ])
          }
        >
          Xuất Excel theo bộ lọc
        </button>
      )}
      {rows.map((r) => {
        const ticket = ctx.tickets.find((t) => t.id === r.ticket);
        return (
          <details className="opBox" key={r.order}>
            <summary>
              {r.order} · {r.source} · {amount(sum(r))} đ · {r.state}
            </summary>
            <small>
              {r.lead} · {r.deal ?? "Chưa có cơ hội"} ·{" "}
              {r.campaign ?? "Không có chiến dịch KD"}
            </small>
            {r.entries.map((x, i) => (
              <p key={i}>
                {x.date} · {amount(x.amount)} đ
              </p>
            ))}
            {r.changes.map((x, i) => (
              <small key={i}>Trước đó · {x}</small>
            ))}
            {ticket ? (
              <button className="link" onClick={() => ctx.pick(ticket)}>
                {ticket.id} · {ticket.name} ·{" "}
                {nameOf(ctx.m, ctx.m.attribution[ticket.id])}
              </button>
            ) : (
              ctx.seat === "Giám đốc" &&
              r.state !== "Đã hủy" && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const c: Action = {
                      kind: "match",
                      order: r.order,
                      lead: val(new FormData(e.currentTarget), "lead"),
                    };
                    void exec(c);
                  }}
                >
                  <label>
                    Ghép các đơn của {r.lead} vào nhu cầu
                    <select required name="lead" defaultValue="">
                      <option value="">Chọn sau khi kiểm tra</option>
                      {ctx.tickets
                        .filter((t) => t.stage >= 5 && ctx.m.attribution[t.id])
                        .map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.id} · {t.name} · {t.interest} · {t.source}
                          </option>
                        ))}
                    </select>
                  </label>
                  <button className="btn">Xác nhận ghép</button>
                </form>
              )
            )}
          </details>
        );
      })}
    </>
  );
}
