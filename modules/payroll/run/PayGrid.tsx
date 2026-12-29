import { useState, type ReactNode } from "react";
import {
  type Cycle,
  type Employee,
  type Input,
  type Result,
  sources,
} from "./model";
import { columns, money } from "./ledger";
import { total } from "./calculator";

type RecordLine = { e: Employee; x: Input; r?: Result };
type Col = {
  label: string;
  value: (line: RecordLine) => number;
  days?: boolean;
  net?: boolean;
  negative?: boolean;
};
const src = (key: keyof typeof sources): Col => ({
  label: sources[key],
  value: (line) => line.x[key],
  days: key === "days",
  negative: key === "advance" || key === "deduction",
});
const amount = (
  key: "wage" | "gross" | "deduct" | "net" | "insurance" | "tax" | "allowance",
  label: string,
): Col => ({
  label,
  value: (l) => l.r?.[key] ?? 0,
  net: key === "net",
  negative: ["deduct", "insurance", "tax"].includes(key),
});
const days = src("days"),
  gross = amount("gross", "Thu nhập"),
  net = amount("net", "Thực lĩnh"),
  deduct = amount("deduct", "Tổng trừ"),
  advance = src("advance"),
  wage = amount("wage", "Lương theo công");
const other: Col = {
  label: "Cộng khác¹",
  value: ({ x }) => total([x.product, x.overtime, x.commission, x.other]),
};
const groups: Record<string, Col[]> = {
  "Tóm tắt": [days, src("sales"), src("kpi"), other, src("deduction"), advance],
  "Thu nhập": [
    days,
    src("kpi"),
    src("product"),
    src("overtime"),
    src("commission"),
    src("other"),
  ],
  "Khoản trừ": [days, src("deduction"), advance],
  "Tất cả": columns.map(src),
};
const byCode: Record<string, Col> = {
  TONG_THU_NHAP: gross,
  TONG_KHAU_TRU: deduct,
  LUONG_KY_NAY: {
    label: "Lương kỳ này",
    value: ({ r }) => (r ? r.gross - r.deduct : 0),
  },
  THUC_LINH: net,
};
const resultGroups: Record<string, Col[]> = {
  "Tóm tắt": [days, gross, deduct, advance, net],
  "Chi tiết": [
    days,
    wage,
    amount("allowance", "Phụ cấp"),
    gross,
    amount("insurance", "BH nhân viên"),
    amount("tax", "Thuế TNCN"),
    deduct,
    advance,
    net,
  ],
};

export function PayGrid({
  c,
  hr,
  standard,
  data,
  show,
  list,
  page,
  sort,
  onSort,
  onOpen,
}: {
  c: Cycle;
  hr: boolean;
  standard: number;
  data: boolean;
  show: boolean;
  list: Employee[];
  page: number;
  sort: number;
  onSort: () => void;
  onOpen?: (person: string, x: Input) => void;
}) {
  const [group, choose] = useState("Tóm tắt");
  const options = data ? groups : { ...resultGroups };
  if (!data && !hr) {
    const saved = c.layout?.columns
      .filter(({ code }) => Object.hasOwn(byCode, code))
      .map(({ code, label }) => ({ ...byCode[code], label }));
    if (saved?.length) options["Theo mẫu"] = [wage, ...saved];
  }
  const cols: Col[] = hr
    ? [
        days,
        { label: "Công chuẩn", days: true, value: () => standard },
        {
          label: "Còn thiếu",
          days: true,
          value: ({ x }) => Math.max(0, standard - x.days),
        },
      ]
    : (options[group] ?? options["Tóm tắt"]);
  const all = list.map((e) => ({
    e,
    x: c.inputs.find((x) => x.id === e.id)!,
    r: c.rows.find((r) => r.employee.id === e.id),
  }));
  const ok = data || all.every((l) => l.r && !l.r.issue);
  const cell = (col: Col, n: number): ReactNode =>
    !col.days && !show ? (
      "••••"
    ) : n === 0 && !col.days ? (
      <span className="px-zero" aria-label="0 đồng">
        —
      </span>
    ) : (
      money(n)
    );
  const style = (col: Col) =>
    col.net ? "px-net" : col.negative ? "px-minus" : "";
  const caption = hr
    ? "Ngày công"
    : data
      ? "Dữ liệu đầu vào"
      : "Kết quả tính lương";
  return (
    <>
      {!hr && (
        <div className="px-modes">
          <div role="group" aria-label="Nhóm cột">
            {Object.keys(options).map((name) => (
              <button
                key={name}
                aria-pressed={name === group}
                onClick={() => choose(name)}
              >
                {name}
              </button>
            ))}
          </div>
          <span>Đơn vị · đồng</span>
        </div>
      )}
      <div
        className="rk-table px-grid"
        key={group}
        tabIndex={0}
        role="region"
        aria-label={caption}
      >
        <table aria-label={caption}>
          <thead>
            <tr>
              <th
                scope="col"
                aria-sort={
                  sort === 1 ? "ascending" : sort === -1 ? "descending" : "none"
                }
              >
                <button onClick={onSort}>
                  Nhân viên {sort === 1 ? "↑" : "↓"}
                </button>
              </th>
              {cols.map((col, i) => (
                <th key={i + col.label} scope="col" className={style(col)}>
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {all.slice(page * 20, page * 20 + 20).map((line) => {
              const { e, x, r } = line,
                name = (
                  <>
                    <strong>{e.name}</strong>
                    <small>
                      {e.id} · {e.job}
                    </small>
                  </>
                );
              return (
                <tr key={e.id}>
                  <td>
                    {onOpen ? (
                      <button onClick={() => onOpen(e.id, x)}>{name}</button>
                    ) : (
                      name
                    )}
                  </td>
                  {!data && r?.issue ? (
                    <td className="rk-error" colSpan={cols.length}>
                      {r.issue}
                    </td>
                  ) : (
                    cols.map((col, i) => (
                      <td
                        key={i + col.label}
                        data-label={col.label}
                        className={style(col)}
                      >
                        {cell(col, col.value(line))}
                      </td>
                    ))
                  )}
                </tr>
              );
            })}
          </tbody>
          {!!all.length && ok && (
            <tfoot>
              <tr>
                <td>Tổng · {all.length} người</td>
                {cols.map((col, i) => (
                  <td
                    key={i + col.label}
                    data-label={col.label}
                    className={style(col)}
                  >
                    {cell(
                      col,
                      col.days
                        ? all.reduce((n, l) => n + col.value(l), 0)
                        : total(all.map((l) => col.value(l))),
                    )}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
        {!all.length && (
          <p className="px-empty">
            Không có nhân viên phù hợp. Thử bỏ lọc để xem toàn kỳ.
          </p>
        )}
      </div>
      {data && !hr && group === "Tóm tắt" && (
        <small className="px-note">
          ¹ Gồm lương sản phẩm, làm thêm, hoa hồng và thu nhập khác. Chọn Thu
          nhập để xem từng khoản.
        </small>
      )}
      {!data && !hr && group === "Theo mẫu" && (
        <small className="px-note">
          Các cột tổng theo mẫu của kỳ. Thực lĩnh bằng thu nhập trừ tổng khấu
          trừ và tạm ứng.
        </small>
      )}
    </>
  );
}
