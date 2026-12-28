import { useState } from "react";
import {
  cash,
  debt,
  dues,
  inventory,
  paid,
  sum,
  vi,
} from "../../lib/crm/sales-calc";
import { askingRelease } from "../../lib/crm/sales-links";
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
  const pending = orders.filter(askingRelease);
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
    decision && ["returnReceipt", "holdRelease"].includes(decision.cmd.action);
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
                  <p>Chứng từ mẫu · {c.proof}</p>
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
                await commit({ ...decision.cmd, reason });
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
