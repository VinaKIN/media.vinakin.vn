import { useState } from "react";
import { ArrowRight, FlaskConical, Send } from "lucide-react";
import type { Context } from "../Center";
import {
  actors,
  decide,
  display,
  price,
  propose,
  route,
  rules,
  simulate,
  valid,
  type Rule,
} from "../logic/control";

function Comparison({ rows }: { rows: ReturnType<typeof simulate>["rows"] }) {
  return (
    <div className="sc-table">
      <table>
        <thead>
          <tr>
            <th>Tình huống mẫu</th>
            <th>Trước</th>
            <th>Sau</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.name}>
              <td>{x.name}</td>
              <td>{x.old}</td>
              <td className={x.old !== x.value ? "sc-diff" : ""}>{x.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Economics({ book, actor }: Context) {
  const [brand, select] = useState("A"),
    [unit, measure] = useState("Cây"),
    [amount, quantity] = useState(2),
    [excess, set] = useState(16),
    [days, late] = useState(0);
  const p = book.config,
    tier = brand === "A" ? 5 : 3;
  const result = price(p, brand, 100000 * amount, tier);
  return (
    <div className="sc-grid">
      <article>
        <h2>Giá theo thương hiệu</h2>
        <div className="sc-fields">
          <label>
            Thương hiệu
            <select value={brand} onChange={(e) => select(e.target.value)}>
              <option>A</option>
              <option>B</option>
            </select>
          </label>
          <label>
            Đơn vị
            <select value={unit} onChange={(e) => measure(e.target.value)}>
              {["Cây", "Mét", "Bộ", "m²"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Số lượng
            <input
              type="number"
              min="1"
              value={amount || ""}
              onChange={(e) => quantity(Number(e.target.value))}
            />
          </label>
        </div>
        <p>
          100.000 đ/{unit} · Hạng {tier}% · Ưu đãi {result.offer}%
        </p>
        {amount > 0 && Number.isFinite(result.amount) ? (
          <p className="sc-ok">
            {result.source} −{result.best}% ·{" "}
            {result.amount.toLocaleString("vi-VN")} đ
          </p>
        ) : (
          <p>Nhập số lượng hợp lệ.</p>
        )}
        <p>
          Chỉ dùng mức tốt hơn.{" "}
          {result.best > 10
            ? "Cần duyệt giá mẫu trước khi gửi."
            : "Kiểm tra lại giá sàn khi lập báo giá."}
        </p>
      </article>
      <article>
        <h2>Cấp duyệt công nợ</h2>
        <div className="sc-fields">
          <label>
            Vượt hạn mức (%)
            <input
              type="number"
              min="0"
              value={excess}
              onChange={(e) => set(e.target.valueAsNumber)}
            />
          </label>
          <label>
            Quá hạn (ngày)
            <input
              type="number"
              min="0"
              value={days}
              onChange={(e) => late(e.target.valueAsNumber)}
            />
          </label>
        </div>
        <p className="sc-ok">
          {excess < 0 || !Number.isInteger(days)
            ? "Kiểm tra dữ liệu"
            : route(p, excess, days)}
        </p>
        <p>
          Chuyển cấp khi vượt một trong hai ngưỡng mẫu. Kế toán vẫn kiểm tra
          trước xuất.
        </p>
        {actor !== "sale" && (
          <small>
            Doanh số sau giao đủ và duyệt. Chỉ ghi nhận hoa hồng với phần đã xác
            nhận thu.
          </small>
        )}
      </article>
    </div>
  );
}
export function Policies(ctx: Context & { start: Rule }) {
  const { book, actor, start } = ctx;
  const [key, choose] = useState(start);
  const commerce = ["credit", "days", "deal"].includes(start);
  const owner = rules[key].owner;
  return (
    <>
      {commerce && <Economics {...ctx} />}
      <article>
        <h2>
          <FlaskConical size={19} /> Chạy thử quy định · v{book.version}
        </h2>
        {commerce && (
          <div className="sc-actions">
            {(["credit", "days", "deal"] as const).map((k) => (
              <button
                key={k}
                aria-pressed={k === key}
                onClick={() => choose(k)}
              >
                {rules[k].label}
              </button>
            ))}
          </div>
        )}
        <p>
          {actors[owner]} đề nghị → Giám đốc duyệt ·{" "}
          {key === "bank"
            ? "Cập nhật tài khoản trên mẫu in CRM của trình duyệt này."
            : "Chỉ áp dụng cho mô phỏng tại Thiết lập."}
        </p>
        <Editor key={key + book.version} {...ctx} field={key} />
        {book.requests.some(
          (r) =>
            r.key === key &&
            r.status === "Chờ duyệt" &&
            (actor === "director" || actor === owner),
        ) && (
          <button onClick={() => ctx.go("audit")}>
            Xem phiếu chờ <ArrowRight size={15} />
          </button>
        )}
      </article>
    </>
  );
}
function Editor({
  book,
  field,
  actor,
  companyVersion,
  change,
}: Context & { field: Rule }) {
  const f = rules[field],
    current = book.config[field];
  const [to, set] = useState(() => {
    const restored =
      typeof location === "undefined"
        ? NaN
        : Number(location.hash.split("/")[2]);
    return valid(field, restored) && restored !== current
      ? restored
      : current === f.max
        ? current - 1
        : current + 1;
  });
  const [trial, run] = useState<ReturnType<typeof simulate>>(),
    [reason, type] = useState(""),
    [error, warn] = useState("");
  function edit(s: string) {
    set(Number(s));
    run(undefined);
    warn("");
  }
  function submit() {
    try {
      if (!trial) return;
      const next = propose(
        book,
        actor,
        trial,
        reason,
        companyVersion,
        new Date().toISOString(),
      );
      change(next, "Đã gửi phiếu #" + next.requests[0].id + " · " + f.label);
      run(undefined);
      type("");
    } catch (e) {
      warn(
        e instanceof Error && e.name !== "ZodError"
          ? e.message
          : "Cần lý do từ 3 đến 140 ký tự.",
      );
    }
  }
  const validInput = valid(field, to) && current !== to && (field!=="bank"||to>0);
  return (
    <>
      <div className="sc-fields">
        <label>
          Đang dùng · {f.label}
          <output>{display(field, current)}</output>
        </label>
        <label>
          Đề xuất{" "}
          {field !== "team" &&
            field !== "bank" &&
            "(" + f.min + " – " + f.max + ")"}
          {field === "bank" || field === "team" ? (
            <select value={to} onChange={(e) => edit(e.target.value)}>
              {(field === "bank" ? [1, 2, 3] : [0, 1]).map((n) => (
                <option key={n} value={n}>
                  {display(field, n)}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="number"
              min={f.min}
              max={f.max}
              value={to}
              onChange={(e) => edit(e.target.value)}
            />
          )}
        </label>
        <button
          className="sc-primary"
          disabled={!validInput}
          onClick={() => run(simulate(book, field, to))}
        >
          Chạy thử
        </button>
      </div>
      {!validInput && <p>Chọn giá trị khác trong phạm vi cho phép.</p>}
      {trial && (
        <>
          <Comparison rows={trial.rows} />
          <p>
            {trial.rows.filter((r) => r.old !== r.value).length} tình huống thay
            đổi · {trial.rows.length} tình huống đã kiểm tra
          </p>
          {f.owner === actor ? (
            <div className="sc-actions">
              <input
                aria-label="Lý do đề nghị"
                maxLength={140}
                placeholder="Lý do đề nghị"
                value={reason}
                onChange={(e) => type(e.target.value)}
              />
              <button
                className="sc-primary"
                disabled={reason.trim().length < 3}
                onClick={submit}
              >
                <Send size={15} />
                Gửi duyệt
              </button>
            </div>
          ) : (
            <p>Chỉ {actors[f.owner]} được trình thay đổi này.</p>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
export function Queue(ctx: Context) {
  const { actor, book } = ctx;
  const visible = book.requests.filter(
    (t) => actor === "director" || actor === t.actor,
  );
  return (
    <article>
      <h2>Phiếu thay đổi · {visible.length}</h2>
      {!visible.length && <p>Chưa có phiếu trong phạm vi xem.</p>}
      {visible.map((t) => (
        <Decision key={t.id + t.status} {...ctx} ticketId={t.id} />
      ))}
    </article>
  );
}
function Decision({
  book,
  actor,
  go,
  change,
  companyVersion,
  ticketId,
}: Context & { ticketId: number }) {
  const [note, type] = useState(""),
    [error, warn] = useState("");
  const t = book.requests.find((r) => r.id === ticketId)!;
  const stale =
    book.version !== t.version ||
    (t.key === "bank" && companyVersion !== t.companyVersion);
  const open = t.status === "Chờ duyệt",
    canRestore =
      rules[t.key].owner === actor &&
    t.status === "Đã duyệt" && (t.key !== "bank" || t.from > 0) &&
      book.config[t.key] !== t.from;
  function review(yes: boolean) {
    try {
      const next = decide(
        book,
        t.id,
        actor,
        yes,
        note,
        companyVersion,
        new Date().toISOString(),
      );
      change(
        next,
        (yes ? "Đã duyệt" : "Từ chối") +
          " phiếu #" +
          t.id +
          " · " +
          rules[t.key].label,
        yes && t.key === "bank" ? t : undefined,
      );
    } catch (e) {
      warn(e instanceof Error ? e.message : "Không xử lý được.");
    }
  }
  return (
    <details open={open}>
      <summary>
        #{t.id} · {rules[t.key].label} · {t.status}
      </summary>
      <p>
        {actors[t.actor]} · v{t.version} ·{" "}
        {new Date(t.at).toLocaleString("vi-VN")} · {t.reason}
      </p>
      <strong>
        {display(t.key, t.from)} → {display(t.key, t.to)}
      </strong>
      {open && !stale && valid(t.key, t.to) && book.config[t.key] !== t.to && (
        <Comparison rows={simulate(book, t.key, t.to).rows} />
      )}
      {t.note && (
        <p>
          Giám đốc · {t.note} · {new Date(t.decided!).toLocaleString("vi-VN")}
        </p>
      )}
      {open && stale && (
        <p className="sc-warn">Dữ liệu đã thay đổi. Trả lại để chạy thử lại.</p>
      )}
      {open && actor === "director" && (
        <div className="sc-actions">
          <input
            aria-label="Lý do xử lý"
            placeholder="Lý do xử lý"
            maxLength={140}
            value={note}
            onChange={(e) => type(e.target.value)}
          />
          <button onClick={() => review(false)} disabled={!note.trim()}>
            Trả lại
          </button>
          <button
            className="sc-primary"
            onClick={() => review(true)}
            disabled={!note.trim() || stale}
          >
            Duyệt áp dụng
          </button>
        </div>
      )}
      {canRestore && (
        <button
          onClick={() =>
            go(
              ((
                { kerf: "catalog", bank: "company", team: "roles" } as Partial<
                  Record<Rule, string>
                >
              )[t.key] ?? "sales") +
                "/" +
                t.key +
                "/" +
                t.from,
            )
          }
        >
          Chạy thử khôi phục về {display(t.key, t.from)}
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
