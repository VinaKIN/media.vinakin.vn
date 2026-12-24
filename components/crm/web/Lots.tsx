import { useState } from "react";
import { useSales } from "../useSales";
import {
  Dialog,
  Facts,
  Field,
  Grid,
  Missing,
  NewButton,
  read,
  Tabs,
  Timeline,
  type Column,
  type KPI,
} from "../SalesUI";
import { MiniTable, Status } from "../record/CustomerTabs";
import { RecordDialog } from "../record/RecordDialog";
import { stockRooms, type Row } from "../../../lib/crm/sales-model";
import { days, num, plus, sum, vi } from "../../../lib/crm/sales-calc";
import {
  lateLot,
  lotLeft,
  lotTab,
  nextLotState,
  openLot,
} from "../../../lib/crm/lots";

export function Lots({ tabs }: { tabs: string[] }) {
  const m = useSales(),
    p = m.params,
    rows = m.rows("lot").reverse(),
    r = m.db[p.view];
  const late = (x: Row) => lateLot(x, m.today),
    held = (x: Row) => sum(m.way.onLot(x.id), (h) => h.qty),
    soon = (x: Row) => openLot(x) && !late(x) && x.eta! <= plus(m.today, 14);
  const store: Column = ["Kho nhận", (x) => x.warehouse!],
    state: Column = ["Trạng thái", (x) => x.status],
    supplier: Column = ["Nhà cung cấp", (x) => x.org || "—"],
    alert: Column = [
      "Cảnh báo",
      (x) => (late(x) ? "Trễ " + days(x.eta!, m.today) + " ngày" : "—"),
    ];
  const count = (label: string, test: (x: Row) => boolean): KPI => [
    label,
    rows.filter(test).length,
    test,
  ];
  return (
    <>
      <Grid
        title={lotTab}
        rows={rows}
        cols={[
          ["Mã lô", (x) => x.id],
          supplier,
          [
            "Hàng",
            (x) =>
              x
                .cargo!.map((l) => m.db[l.sku]?.name + " (" + l.sku + ")")
                .join(", "),
          ],
          store,
          ["Dự kiến về", (x) => x.eta!, (x) => vi(x.eta)],
          alert,
          state,
          ["Còn về", lotLeft],
          ["Đang giữ", held],
          ["Ngày đặt", (x) => x.date, (x) => vi(x.date)],
          ["Yêu cầu mua", (x) => x.target || "—"],
        ]}
        filters={[store, state, supplier]}
        metrics={[
          count("Lô đang về", openLot),
          count("Trễ ngày về", late),
          count("Nhập một phần", (x) => x.status === "Nhập một phần"),
          count("Về trong 14 ngày", soon),
        ]}
        before={<Tabs names={tabs} fresh={[lotTab]} />}
        tools={m.leader && <NewButton label="Thêm lô nhập" />}
      />
      {m.leader && (p.view === "new" || (p.edit && r?.kind === "lot")) ? (
        <LotForm row={p.edit ? r : undefined} />
      ) : r?.kind === "lot" ? (
        <LotDetail key={r.id} row={r} />
      ) : p.view ? (
        <Missing />
      ) : null}
    </>
  );
}

type Line = { sku: string; qty: string };
function LotForm({ row }: { row?: Row }) {
  const m = useSales(),
    linesOf = (id: string): Line[] =>
      (m.db[id]?.parts ?? []).map((x) => ({ sku: x.sku, qty: String(x.qty) })),
    ready = m
      .rows("purchase")
      .filter((x) => x.status === "Đã duyệt" && !x.target),
    asked = ready.some((x) => x.id === m.params.from) ? m.params.from : "";
  const [need, choose] = useState(asked),
    [lines, edit] = useState<Line[]>(
      row
        ? row.cargo!.map((l) => ({ sku: l.sku, qty: String(l.qty) }))
        : asked
          ? linesOf(asked)
          : [{ sku: "", qty: "1" }],
    );
  const change = (i: number, part: Partial<Line>) =>
    edit(lines.map((l, n) => (n === i ? { ...l, ...part } : l)));
  return (
    <Dialog
      wide
      title={row ? "Sửa " + row.id : "Thêm lô nhập"}
      onClose={row ? () => m.set({ edit: "" }, true) : undefined}
      onSave={(f) => {
        const id = row?.id ?? m.next("lot"),
          org = read(f, "org");
        if (
          m.run(
            {
              id,
              action: "save",
              data: {
                kind: "lot",
                name: "Lô nhập " + org,
                org,
                warehouse: read(f, "warehouse"),
                date: read(f, "date"),
                eta: read(f, "eta"),
                note: read(f, "note"),
                ...(need ? { target: need } : {}),
                cargo: lines
                  .filter((l) => l.sku && Number(l.qty) > 0)
                  .map((l) => ({
                    sku: l.sku,
                    qty: Number(l.qty),
                    received: 0,
                  })),
              },
            },
            "Đã lưu " + id + ".",
          )
        )
          m.set({ view: id, edit: "", op: "", from: "" }, true);
      }}
    >
      {!row && (
        <label className="sx-label">
          Từ yêu cầu mua đã duyệt
          <select
            value={need}
            onChange={(e) => {
              choose(e.target.value);
              if (e.target.value) edit(linesOf(e.target.value));
            }}
          >
            <option value="">Không gắn yêu cầu mua</option>
            {ready.map((x) => (
              <option key={x.id} value={x.id}>
                {x.id} · {x.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="sx-fields">
        <Field name="org" label="Nhà cung cấp" required value={row?.org} />
        <Field
          name="warehouse"
          label="Kho nhận"
          options={stockRooms}
          required
          value={
            stockRooms.includes(row?.warehouse ?? "")
              ? row?.warehouse
              : stockRooms[0]
          }
        />
        <Field
          name="date"
          type="date"
          label="Ngày đặt"
          required
          value={row?.date ?? m.today}
        />
        <Field
          name="eta"
          type="date"
          label="Dự kiến về"
          required
          value={row?.eta ?? plus(m.today, 30)}
        />
      </div>
      <h3>Hàng trong lô</h3>
      {lines.map((line, i) => (
        <div key={i} className="sx-fields">
          <label>
            Mã hàng
            <select
              value={line.sku}
              onChange={(e) => change(i, { sku: e.target.value })}
            >
              <option value="">Chọn mã hàng</option>
              {m
                .rows("product")
                .filter((x) => x.active && x.nature === "Hàng hóa")
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.id} · {x.name} {x.color}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Số lượng {m.db[line.sku]?.unit}
            <input
              type="number"
              min={0}
              step="any"
              value={line.qty}
              onChange={(e) => change(i, { qty: e.target.value })}
            />
          </label>
          <button
            type="button"
            onClick={() => edit(lines.filter((_, n) => n !== i))}
          >
            Bỏ dòng
          </button>
        </div>
      ))}
      <div className="sx-line">
        <button
          type="button"
          onClick={() => edit([...lines, { sku: "", qty: "1" }])}
        >
          Thêm mã hàng
        </button>
      </div>
      <Field name="note" type="textarea" label="Ghi chú" value={row?.note} />
    </Dialog>
  );
}

function LotDetail({ row: r }: { row: Row }) {
  const m = useSales(),
    [asking, ask] = useState<"reschedule" | "cancel">(),
    [line, receive] = useState<number>(),
    section = m.params.section || "Lô hàng",
    next = nextLotState(r),
    holds = m.way.onLot(r.id),
    mine = holds.filter((h) => m.db[h.order]),
    others = new Set(holds.filter((h) => !m.db[h.order]).map((h) => h.order))
      .size,
    affected = m.way.affected(r.id),
    untouched = !r.cargo!.some((l) => l.received),
    need = m.db[r.target ?? ""];
  const part = line === undefined ? undefined : r.cargo![line],
    left = part ? Math.max(0, part.qty - part.received) : 0;
  return (
    <RecordDialog
      row={r}
      title={"Lô " + r.id}
      bar={
        m.leader &&
        openLot(r) && (
          <>
            {next && (
              <button
                type="button"
                className="customer-button primary"
                onClick={() =>
                  m.run(
                    { id: r.id, action: "advance", data: { status: next } },
                    r.id + " · " + next,
                  )
                }
              >
                Chuyển sang {next}
              </button>
            )}
            <button type="button" onClick={() => ask("reschedule")}>
              Đổi ngày về
            </button>
            {r.status === "Đã đặt" && untouched && (
              <button type="button" onClick={() => m.set({ edit: "1" })}>
                Sửa
              </button>
            )}
            {untouched && (
              <button type="button" onClick={() => ask("cancel")}>
                Hủy lô
              </button>
            )}
          </>
        )
      }
    >
      <Tabs names={["Lô hàng", "Lịch sử"]} param="section" />
      {section === "Lịch sử" ? (
        <Timeline id={r.id} />
      ) : (
        <>
          {lateLot(r, m.today) && (
            <p className="red" role="alert">
              Trễ {days(r.eta!, m.today)} ngày so với ngày dự kiến. Đổi ngày về
              để báo các đơn đang chờ.
            </p>
          )}
          <Facts
            items={[
              ["Trạng thái", <Status key="s" value={r.status} />],
              ["Nhà cung cấp", r.org],
              ["Kho nhận", r.warehouse],
              ["Ngày đặt", vi(r.date)],
              ["Dự kiến về", vi(r.eta)],
              [
                "Yêu cầu mua",
                need && (
                  <a
                    key="n"
                    href={m.href("crm-orders", {
                      tab: "Yêu cầu kho & mua",
                      view: need.id,
                    })}
                  >
                    {need.id} · {need.status}
                  </a>
                ),
              ],
              ["Lý do hủy", r.reason],
              ["Ghi chú", r.note],
            ]}
          />
          <h3>Hàng trong lô</h3>
          <MiniTable
            title="Hàng trong lô"
            head={[
              "Hàng hóa",
              "#Đặt",
              "#Đã nhập",
              "#Còn về",
              "#Đang giữ",
              "#Còn trống",
              ...(m.leader && openLot(r) ? ["Nhập kho"] : []),
            ]}
            rows={r.cargo!.map((l, i) => ({
              key: l.sku,
              cells: [
                <a key="a" href={m.href("crm-products", { view: l.sku })}>
                  {l.sku} · {m.db[l.sku]?.name}
                </a>,
                num(l.qty),
                num(l.received),
                num(Math.max(0, l.qty - l.received)),
                num(
                  sum(
                    holds.filter((h) => h.sku === l.sku),
                    (h) => h.qty,
                  ),
                ),
                num(m.way.free(r.id, l.sku)),
                ...(m.leader && openLot(r)
                  ? [
                      <button
                        key="b"
                        type="button"
                        aria-label={"Nhập kho " + l.sku}
                        onClick={() => receive(i)}
                      >
                        Nhập kho
                      </button>,
                    ]
                  : []),
              ],
            }))}
            empty=""
          />
          <h3>Đơn đang giữ hàng trên lô</h3>
          <MiniTable
            title="Đơn đang giữ hàng"
            head={["Đơn hàng", "Mã hàng", "#Số giữ"]}
            rows={mine.map((h) => ({
              key: h.order + h.sku,
              cells: [
                <a key="a" href={m.href("crm-orders", { view: h.order })}>
                  {h.order} · {m.db[h.order].name}
                </a>,
                h.sku,
                num(h.qty),
              ],
            }))}
            empty={
              others
                ? "Đơn của bạn chưa giữ hàng trên lô này."
                : "Chưa có đơn nào giữ hàng. Đơn xác nhận trước được giữ trước."
            }
          />
          {others > 0 && <small>{others} đơn khác cũng đang giữ hàng.</small>}
          {!!r.etas?.length && (
            <>
              <h3>Các lần đổi ngày về</h3>
              {r.etas.map((e, i) => (
                <div key={i} className="sx-event">
                  <b>
                    {vi(e.from)} → {vi(e.to)}
                  </b>
                  <small>
                    {vi(e.at)} · {e.reason}
                  </small>
                </div>
              ))}
            </>
          )}
        </>
      )}
      {part && (
        <Dialog
          title={"Nhập kho " + part.sku + " · " + r.id}
          save="Nhập kho"
          onClose={() => receive(undefined)}
          onSave={(f) => {
            if (
              m.run(
                {
                  id: r.id,
                  action: "receive",
                  index: line,
                  qty: Number(read(f, "qty")),
                  reason: read(f, "reason"),
                },
                "Đã nhập kho " + part.sku + ".",
              )
            )
              receive(undefined);
          }}
        >
          <p>
            Còn về {num(left)} {m.db[part.sku]?.unit}. Hàng nhập vào kho{" "}
            {r.warehouse}; phần đơn đang giữ chuyển theo đúng thứ tự.
          </p>
          <Field
            name="qty"
            type="number"
            label="Số lượng về"
            min={0.01}
            value={left}
            required
          />
          <Field
            name="reason"
            type="textarea"
            label="Lý do"
            hint="Bắt buộc khi nhập quá số còn về."
          />
        </Dialog>
      )}
      {asking && (
        <Dialog
          title={(asking === "cancel" ? "Hủy lô " : "Đổi ngày về · ") + r.id}
          save="Xác nhận"
          onClose={() => ask(undefined)}
          onSave={(f) => {
            if (
              m.run(
                {
                  id: r.id,
                  action: asking,
                  date: read(f, "date") || undefined,
                  reason: read(f, "reason"),
                },
                asking === "cancel"
                  ? "Đã hủy lô."
                  : "Đã đổi ngày về và tạo " +
                      affected.length +
                      " việc báo khách.",
              )
            )
              ask(undefined);
          }}
        >
          {asking === "reschedule" && (
            <Field
              name="date"
              type="date"
              label="Ngày về mới"
              required
              value={r.eta! > m.today ? r.eta : m.today}
            />
          )}
          <Field name="reason" type="textarea" label="Lý do" required />
          <p>
            {affected.length
              ? "Đơn bị ảnh hưởng: " +
                affected.join(", ") +
                (asking === "reschedule"
                  ? ". Mỗi đơn tạo một việc cho người phụ trách."
                  : ". Phần giữ trên lô được trả lại.")
              : "Không có đơn nào đang giữ hàng trên lô này."}
          </p>
        </Dialog>
      )}
    </RecordDialog>
  );
}
