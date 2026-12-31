import { useState } from "react";
import {
  cash,
  debt,
  dues,
  inventory,
  quantity,
  paid,
  sum,
  vi,
} from "../../lib/crm/sales-calc";
import {
  askingRelease,
  recheckRelease,
  released,
  cancelPending,
} from "../../lib/crm/sales-links";
import { list, stockRooms } from "../../lib/crm/sales-model";
import { norm } from "../../lib/crm/relations";
import { releaseCheck, sampleTier } from "./logic/control";
import type { Decision } from "./logic/finance";
import type { Context } from "./state";
export function Accounting({ ctx }: { ctx: Context }) {
  const {
    env: { db, role, day },
    commit,
    book,
  } = ctx;
  const [filter, set] = useState(""),
    [wh, select] = useState(stockRooms[0]);
  const [decision, choose] = useState<{
    cmd: Decision;
    label: string;
    amount: string;
    rev: number;
  }>();
  const orders = list(db, "order");
  const pending = orders.filter((o) => askingRelease(o) && !cancelPending(o));
  const tickets = list(db, "stockout").filter((t) =>
    ["Chờ xử lý", "Đã chuẩn bị"].includes(t.status),
  );
  const held = orders.filter(o => !cancelPending(o) &&
    (recheckRelease(db, o, day) || (askingRelease(o) && o.release?.reason)));
  const ready = orders.filter(
    (o) =>
      released(o) && !held.includes(o) &&
      !cancelPending(o) &&
      ["Đã xác nhận", "Đang giao", "Giao một phần"].includes(o.status),
  );
  const claims = orders.flatMap((o) =>
    (o.claims ?? [])
      .map((c, i) => ({ c, i, o }))
      .filter((x) => x.c.state === "Chờ Kế toán"),
  );
  const stock = inventory(db);
  const goods = list(db, "product").filter(
    (r) =>
      r.nature === "Hàng hóa" &&
      norm(r.id + " " + r.name).includes(norm(filter)),
  );
  const confirm = (cmd: Decision, label: string, amount: string) =>
    choose({ cmd, label, amount, rev: ctx.change.revision });
  const returns =
    decision &&
    ["returnReceipt", "holdRelease", "void"].includes(decision.cmd.action);
  return (
    <>
      {role !== "warehouse" && (
        <>
          <div className="op-cards op-stats">
            {[
              ["Còn phải thu", cash(sum(orders, debt))],
              ["Đã thu hôm nay", cash(sum(orders, (o) => paid(o, day, day)))],
              [
                "Nợ quá hạn",
                cash(
                  sum(
                    orders.flatMap(dues).filter((p) => p.date < day),
                    (p) => p.amount,
                  ),
                ),
              ],
              ["Chờ duyệt xuất", pending.length + " đơn"],
            ].map(([k, v]) => (
              <article key={k}>
                <small>{k}</small>
                <h2>{v}</h2>
              </article>
            ))}
          </div>
          <div className="op-split">
            <article>
              <h2>Khoản thu chờ xác nhận · {claims.length}</h2>
              {!claims.length && <p>Không có chứng từ đang chờ.</p>}
              {claims.map(({ c, i, o }) => (
                <section className="op-box" key={o.id + i}>
                  <strong>
                    {o.id} · {cash(c.amount)}
                  </strong>
                  <p>
                    {db[o.customer ?? ""]?.name} · {vi(c.date)}
                  </p>
                  <p>Chứng từ mẫu · {c.proof}
                    {c.proofTotal && c.proofTotal > c.amount ? " · Tổng chứng từ " + cash(c.proofTotal) : ""}
                  </p>
                  {role === "finance" && (
                    <div className="op-line">
                      <button
                        onClick={() =>
                          confirm(
                            {
                              id: o.id,
                              index: i,
                              action: "returnReceipt",
                              reason: "",
                            },
                            "Trả lại khoản thu",
                            cash(c.amount),
                          )
                        }
                      >
                        Trả lại
                      </button>
                      <button
                        className="op-primary"
                        onClick={() =>
                          confirm(
                            {
                              id: o.id,
                              index: i,
                              action: "clearReceipt",
                              reason: "",
                            },
                            "Xác nhận đã thu",
                            cash(c.amount),
                          )
                        }
                      >
                        Đã nhận tiền
                      </button>
                    </div>
                  )}
                </section>
              ))}
              <details>
                <summary>Công nợ theo đơn</summary>
                {orders
                  .filter((o) => debt(o) > 0)
                  .map((o) => (
                    <p key={o.id}>
                      {o.id} · {db[o.customer ?? ""]?.name} ·{" "}
                      <strong>{cash(debt(o))}</strong>
                    </p>
                  ))}
              </details>
            </article>
            <article>
              <h2>Kiểm tra trước khi xuất</h2>
              {db.settings.creditTier?.over !== sampleTier.over ||
              db.settings.creditTier.late !== sampleTier.late ? (
                <p className="op-warn">
                  Ngưỡng CRM hiện tại khác ngưỡng mẫu. Áp dụng cấp duyệt cao hơn
                  sau khi kiểm tra cả hai quy tắc.
                </p>
              ) : null}
              {!pending.length && <p>Chưa có đề nghị xuất đang chờ.</p>}
              {pending.map((o) => {
                const review = releaseCheck(db, o, day);
                return (
                  <section key={o.id} className="op-box">
                    <strong>
                      {o.id} · {o.warehouse}
                    </strong>
                    <p>
                      Hạn mức{" "}
                      {review.limit === undefined
                        ? "Chưa cấu hình"
                        : cash(review.limit)}{" "}
                      · Dư nợ {cash(review.projected)}
                    </p>
                    <p>
                      Quá hạn {cash(review.overdue)} · {review.oldest} ngày
                    </p>
                    <p>
                      {review.shortage
                        ? "Thiếu hàng giữ"
                        : "Đã kiểm tra hàng giữ"}{" "}
                      ·{" "}
                      {review.pending
                        ? "Chờ " +
                          (review.reviewer === "director" ? "Giám đốc" : "QLKD")
                        : "Đã kiểm tra ngoại lệ"}
                    </p>
                    {role === "finance" && (
                      <div className="op-line">
                        <button
                          onClick={() =>
                            confirm(
                              { id: o.id, action: "holdRelease", reason: "" },
                              "Trả lại đề nghị",
                              cash(review.projected),
                            )
                          }
                        >
                          Trả lại
                        </button>
                        <button
                          disabled={review.blocked}
                          className="op-primary"
                          onClick={() =>
                            confirm(
                              { id: o.id, action: "release", reason: "" },
                              "Duyệt xuất hàng",
                              cash(review.projected),
                            )
                          }
                        >
                          Duyệt xuất
                        </button>
                      </div>
                    )}
                  </section>
                );
              })}
            </article>
          </div>
        </>
      )}
      {role === "warehouse" && (
        <article>
          <h2>Đã duyệt xuất · {ready.length} đơn</h2>
          {held.map(o => <p key={o.id}>{o.id} · Giữ hàng, chờ kiểm tra công nợ và duyệt xuất lại.</p>)}
          {!ready.length && <p>Chưa có đơn chờ giao.</p>}
          {ready.map((o) => {
            const requests = tickets.filter((t) => t.order === o.id);
            return (
              <section key={o.id} className="op-box">
                <strong>
                  {o.id} · {o.warehouse} · {o.status}
                </strong>
                {requests.map((t) => (
                  <div className="op-line" key={t.id}>
                    <span>
                      {t.id} ·{" "}
                      {t.items
                        ?.map((i) => o.lines?.[i.index]?.sku + " × " + i.qty)
                        .join(", ")}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        confirm(
                          {
                            id: t.id,
                            action:
                              t.status === "Chờ xử lý" ? "prepare" : "issue",
                            reason: "",
                          },
                          t.status === "Chờ xử lý"
                            ? "Chuẩn bị phiếu"
                            : "Xác nhận xuất theo phiếu",
                          o.id,
                        )
                      }
                    >
                      {t.status === "Chờ xử lý"
                        ? "Chuẩn bị phiếu"
                        : "Xuất theo phiếu"}
                    </button>
                  </div>
                ))}
                {!requests.length && o.status === "Đã xác nhận" && (
                  <button
                    type="button"
                    onClick={() =>
                      confirm(
                        { id: o.id, action: "dispatch", reason: "" },
                        "Bắt đầu giao",
                        o.warehouse ?? "",
                      )
                    }
                  >
                    Bắt đầu giao
                  </button>
                )}
                {!requests.length &&
                  o.lines?.map((l, index) => {
                    const rest = quantity(l) - l.delivered;
                    if (rest <= 0) return null;
                    return (
                      <form
                        className="op-line"
                        key={index}
                        onSubmit={(e) => {
                          e.preventDefault();
                          const qty = Number(
                            new FormData(e.currentTarget).get("qty"),
                          );
                          confirm(
                            {
                              id: o.id,
                              action: "ship",
                              index,
                              qty,
                              reason: "",
                            },
                            "Xác nhận giao hàng",
                            l.sku + " × " + qty,
                          );
                        }}
                      >
                        <label>
                          {l.sku} · Còn {rest}
                          <input
                            name="qty"
                            aria-label={"Số lượng giao " + l.sku}
                            type="number"
                            min="0.01"
                            step="0.01"
                            max={rest}
                            required
                          />
                        </label>
                        <button className="op-primary">Lập phiếu giao</button>
                      </form>
                    );
                  })}
              </section>
            );
          })}
        </article>
      )}
      {role === "finance" && (
        <article>
          <details>
            <summary>Đối chiếu khoản đã thu</summary>
            {orders.flatMap((o) =>
              (o.payments ?? []).map((p, index) => (
                <div key={o.id + ":" + index} className="op-line">
                  <span>
                    {o.id} · {vi(p.date)} · {p.proof} · {cash(p.amount)}
                  </span>
                  {p.void ? (
                    <span>Đã hủy · {p.void}</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        confirm(
                          { id: o.id, action: "void", index, reason: "" },
                          "Hủy khoản thu",
                          cash(p.amount),
                        )
                      }
                    >
                      Hủy khoản thu
                    </button>
                  )}
                </div>
              )),
            )}
          </details>
        </article>
      )}
      {decision && (
        <div className="op-back">
          <article
            role="dialog"
            aria-modal="true"
            aria-label={decision.label}
            onKeyDown={(e) => {
              if (e.key === "Escape") choose(undefined);
            }}
          >
            <h2>{decision.label}</h2>
            <p>
              {decision.cmd.id} · {decision.amount} ·{" "}
              {db[db[decision.cmd.id]?.customer ?? ""]?.name}
            </p>
            <form
              className="op-form"
              onSubmit={async (e) => {
                e.preventDefault();
                if (decision.rev !== ctx.change.revision) return;
                const reason = String(
                  new FormData(e.currentTarget).get("reason") ?? "",
                );
                if (await commit({ ...decision.cmd, reason }))
                  choose(undefined);
              }}
            >
              {returns && (
                <label>
                  Lý do
                  <input name="reason" required maxLength={240} />
                </label>
              )}
              {decision.rev !== ctx.change.revision && (
                <p>Dữ liệu đã thay đổi. Mở lại để kiểm tra.</p>
              )}
              <div className="op-line">
                <button
                  type="button"
                  autoFocus
                  onClick={() => choose(undefined)}
                >
                  Hủy
                </button>
                <button
                  disabled={decision.rev !== ctx.change.revision}
                  className="op-primary"
                >
                  Xác nhận
                </button>
              </div>
            </form>
          </article>
        </div>
      )}
      <article>
        <div className="op-line">
          <h2>Đối chiếu tồn kho</h2>
          <select
            aria-label="Kho"
            value={wh}
            onChange={(e) => select(e.target.value)}
          >
            {stockRooms.map((w) => (
              <option key={w}>{w}</option>
            ))}
          </select>
          <input
            aria-label="Tìm mã hàng"
            placeholder="Tìm mã hàng…"
            value={filter}
            onChange={(e) => set(e.target.value)}
          />
        </div>
        <p>
          Kế toán gửi yêu cầu kiểm tra. Chỉ Kho thực hiện nghiệp vụ nhập, xuất
          và kiểm kê.
        </p>
        {book.checks.map((c) => (
          <div className="op-box" key={c.id}>
            <strong>
              {c.sku} · {c.warehouse}
            </strong>{" "}
            · {c.reason} · {c.closed ? "Đã kiểm tra" : "Đang chờ Kho"}
            {!c.closed && role === "warehouse" && (
              <button onClick={() => commit({ op: "resolve", id: c.id })}>
                Xác nhận đã kiểm tra
              </button>
            )}
          </div>
        ))}
        {!goods.length && <p>Không tìm thấy hàng hóa.</p>}
        {goods.map((r) => {
          const bin = stock(r.id, wh);
          return (
            <div className="op-stock" key={r.id}>
              <strong>
                {r.id} · {r.name}
              </strong>
              <span>
                Thực tế <b>{bin.actual}</b>
              </span>
              <span>
                Đang giữ <b>{bin.held}</b>
              </span>
              <span>
                Khả dụng <b>{bin.available}</b>
              </span>
              {role === "finance" && (
                <details key={wh}>
                  <summary>Yêu cầu kiểm tra</summary>
                  <form
                    className="op-form"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const form = e.currentTarget;
                      if (
                        await commit({
                          op: "check",
                          sku: r.id,
                          warehouse: wh,
                          reason: String(new FormData(form).get("reason")),
                        })
                      ) {
                        form.reset();
                        form.closest("details")?.removeAttribute("open");
                      }
                    }}
                  >
                    <input
                      name="reason"
                      placeholder="Lý do"
                      aria-label="Lý do"
                      maxLength={240}
                      required
                    />
                    <button>Gửi Kho</button>
                  </form>
                </details>
              )}
            </div>
          );
        })}
      </article>
    </>
  );
}
