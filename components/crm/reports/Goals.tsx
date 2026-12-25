import { useState } from "react";
import { useSales } from "../useSales";
import { Dialog, Facts, Grid, type Column } from "../SalesUI";
import type { Row } from "../../../lib/crm/sales-model";
import {
  cash,
  datedGoal,
  ensure,
  goalsFor,
  monthKey,
  num,
  ratio,
  saleValue,
  short,
  splitGoal,
  sum,
} from "../../../lib/crm/sales-calc";
import { reps } from "../../../lib/crm/presentation";

const spans = { Tháng: 1, Quý: 3, Năm: 12 };
type Span = keyof typeof spans;
const company = "Toàn công ty",
  M = 1e6;

// Targets and results of each person by month, quarter or year.
export function Goals({ orders, names }: { orders: Row[]; names: string[] }) {
  const m = useSales(),
    p = m.params,
    config = m.db.settings;
  const [detail, choose] = useState<string>();
  const span: Span = p.span in spans ? (p.span as Span) : "Quý",
    size = spans[span];
  const periods = Array.from({ length: 12 / size }, (_, i) => ({
    label: size === 12 ? "Năm 2026" : span + " " + (i + 1),
    from: monthKey(i * size) + "-01",
    to: monthKey(i * size + size - 1) + "-31",
  }));
  const figures = (name: string, from: string, to: string) => ({
    goal: datedGoal(
      goalsFor(config, name === company ? undefined : name),
      from,
      to,
    ),
    sales: sum(
      orders.filter((o) => name === company || o.rep === name),
      (o) => saleValue(o, from, to),
    ),
  });
  const rows = [...names, ...(names.length > 1 ? [company] : [])].map(
    (name) => ({ ...config, id: name, name }),
  );
  const cols: Column[] = [
    ["Nhân viên", (r) => r.name],
    ...periods.map((x): Column => [
      x.label,
      (r) => figures(r.id, x.from, x.to).goal,
      (r) => {
        const { goal, sales } = figures(r.id, x.from, x.to);
        // A period that has not started has a target but no result yet.
        return x.from > m.today
          ? short(goal)
          : short(sales) + " / " + short(goal) + " · " + ratio(sales, goal);
      },
    ]),
  ];
  return (
    <>
      <Grid
        title="Mục tiêu"
        rows={rows}
        cols={cols}
        tools={
          <>
            <select
              aria-label="Xem mục tiêu theo"
              value={span}
              onChange={(e) => m.set({ span: e.target.value, page: "" })}
            >
              {Object.keys(spans).map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            {m.role === "director" && (
              <button type="button" onClick={() => m.set({ op: "goals" })}>
                Sửa mục tiêu
              </button>
            )}
          </>
        }
        before={
          <p className="sx">
            Mỗi ô: doanh số thực tế gồm VAT / mục tiêu · % thực hiện.
          </p>
        }
        open={(r) => choose(r.id)}
      />
      {detail && (
        <Dialog
          title={"Mục tiêu 2026 · " + detail}
          onClose={() => choose(undefined)}
        >
          <Facts
            items={Array.from({ length: 12 }, (_, i) => {
              const from = monthKey(i) + "-01",
                { goal, sales } = figures(detail, from, monthKey(i) + "-31");
              return [
                "Tháng " + (i + 1),
                from > m.today
                  ? "Mục tiêu " + cash(goal)
                  : cash(sales) +
                    " / " +
                    cash(goal) +
                    " · " +
                    ratio(sales, goal) +
                    (sales < goal
                      ? " · còn thiếu " + cash(goal - sales)
                      : " · đạt"),
              ];
            })}
          />
        </Dialog>
      )}
      {p.op === "goals" && m.role === "director" && <GoalsForm />}
    </>
  );
}

const parse = (v: string) => Math.round(Number(v) * M);
export function GoalsForm({ close }: { close?: () => void }) {
  const m = useSales(),
    config = m.db.settings,
    text = (list: number[]) => list.map((n) => String(n / M));
  const [total, setTotal] = useState(() => text(goalsFor(config))),
    [staff, setStaff] = useState(() =>
      reps.map((r) => text(goalsFor(config, r))),
    );
  const gap = (i: number) =>
    sum(staff, (list) => parse(list[i])) - parse(total[i]);
  const wrong = total.filter((_, i) => gap(i)).length;
  const put = (list: string[], i: number, v: string) =>
    list.map((x, k) => (k === i ? v : x));
  const cell = (
    label: string,
    value: string,
    change: (value: string) => void,
  ) => (
    <input
      type="number"
      min={0}
      step="any"
      required
      aria-label={label}
      value={value}
      onChange={(e) => change(e.target.value)}
    />
  );
  return (
    <Dialog
      wide
      title="Sửa mục tiêu năm 2026"
      onClose={close}
      onSave={() => {
        ensure(
          !wrong,
          "Tổng mục tiêu nhân viên chưa khớp công ty ở " + wrong + " tháng.",
        );
        if (
          m.run(
            {
              id: "settings",
              action: "save",
              data: {
                goals: total.map(parse),
                repGoals: Object.fromEntries(
                  reps.map((r, i) => [r, staff[i].map(parse)]),
                ),
              },
            },
            "Đã lưu mục tiêu.",
          )
        )
          (close ?? m.close)();
      }}
    >
      <div className="sx-line">
        <span>Đơn vị: triệu đồng, gồm VAT.</span>
        <button
          type="button"
          onClick={() => {
            const parts = total.map((v) => splitGoal(parse(v) || 0));
            setStaff(reps.map((_, r) => parts.map((x) => String(x[r] / M))));
            // The refusal from an earlier save no longer applies.
            m.warn("");
          }}
        >
          Chia theo tỷ lệ
        </button>
      </div>
      <p className={wrong ? "red" : "green"} role="status">
        {wrong
          ? "Tổng nhân viên khác mục tiêu công ty ở " +
            wrong +
            " tháng. Chưa lưu được."
          : "Tổng nhân viên khớp mục tiêu công ty ở cả 12 tháng."}
      </p>
      <div className="scroll">
        <table className="sx-goals">
          <thead>
            <tr>
              <th>Tháng</th>
              <th>Công ty</th>
              {reps.map((r) => (
                <th key={r}>{r}</th>
              ))}
              <th>Chênh lệch</th>
            </tr>
          </thead>
          <tbody>
            {total.map((value, i) => (
              <tr key={i}>
                <th scope="row">{i + 1}</th>
                <td>
                  {cell("Công ty tháng " + (i + 1), value, (v) =>
                    setTotal(put(total, i, v)),
                  )}
                </td>
                {reps.map((r, k) => (
                  <td key={r}>
                    {cell(r + " tháng " + (i + 1), staff[k][i], (v) =>
                      setStaff(
                        staff.map((list, n) =>
                          n === k ? put(list, i, v) : list,
                        ),
                      ),
                    )}
                  </td>
                ))}
                <td className={gap(i) ? "red" : ""}>
                  {gap(i)
                    ? (gap(i) > 0 ? "Thừa " : "Thiếu ") +
                      num(Math.abs(gap(i)) / M)
                    : "Khớp"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Dialog>
  );
}
