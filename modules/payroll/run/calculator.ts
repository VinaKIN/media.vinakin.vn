import { parseFormula, decimal, round, type Value } from "../logic/formula";
import { builtin, resolveFormula, type Item } from "../logic/catalog";
import {
  standardColumns,
  type Policy,
  type Employee,
  type Input,
  type Result,
  type Template,
  type Config,
} from "./model";

export function check(valid: unknown, message: string): asserts valid {
  if (!valid) throw Error(message);
}
export function amount(n: number) {
  check(
    Number.isSafeInteger(n) && Math.abs(n) <= 9999999999999,
    "Giá trị vượt giới hạn của bản thử.",
  );
  return n;
}
const pct = (base: number, bp: number) =>
  Number((BigInt(base) * BigInt(bp) + 5000n) / 10000n);
export const total = (lines: number[]) =>
  lines.reduce((x, y) => {
    const s = x + y;
    check(Number.isSafeInteger(s), "Tổng vượt giới hạn.");
    return s;
  }, 0);
export function progressive(n: number, p: Policy) {
  const bands = p.rates.map((rate, i) =>
    pct(
      Math.max(0, Math.min(n, p.limits[i] ?? n) - (p.limits[i - 1] ?? 0)),
      rate,
    ),
  );
  return { bands, tax: total(bands) };
}
export function grossFromNet(net: number, p: Policy) {
  check(
    Number.isSafeInteger(net) && net >= 0 && net <= 99999999999,
    "Nhập tiền NET hợp lệ.",
  );
  let lo = net,
    hi = net * 10000 + 1;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (mid - progressive(mid, p).tax < net) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
export function verifyTemplate(t: Template, items: Item[]) {
  const keys = t.columns.map((x) => x.code);
  check(
    new Set(keys).size === keys.length,
    "Mỗi thành phần chỉ được chọn một lần.",
  );
  check(
    standardColumns.every((r) => keys.includes(r.code)),
    "Thiếu dòng tổng bắt buộc.",
  );
  const done = new Set<string>();
  function visit(code: string, path: string[]) {
    if (done.has(code)) return;
    check(
      !path.includes(code),
      "Công thức vòng · " + [...path, code].join(" → "),
    );
    const r = items.find(
      (x) => x.code === code && x.status === "Đang theo dõi",
    );
    check(r, "Chưa có hoặc đã ngừng theo dõi mã " + code);
    const field = t.columns.find((f) => f.code === code);
    if (standardColumns.some((f) => f.code === code)) {
      check(
        !path.length && !field?.formula,
        "Không dùng dòng tổng làm đầu vào.",
      );
      return;
    }
    const fx = field?.formula || (builtin(r) ? "" : resolveFormula(r));
    for (const text of [fx, r.cap, r.exempt, r.taxable])
      if (text)
        for (const v of parseFormula(text).codes) visit(v, [...path, code]);
    if (r.mode === "Cộng tổng" && !field?.formula)
      visit(r.target, [...path, code]);
    done.add(code);
  }
  for (const k of keys) visit(k, []);
}
export function compute(
  e: Employee,
  x: Input,
  days: number,
  p: Policy,
  t: Template,
  items: Item[],
  style: Config["round"] = "Gần nhất",
  team: Input[] = [x],
): Result {
  const res: Result = {
    employee: e,
    input: x,
    standard: days,
    wage: 0,
    allowance: 0,
    extras: [],
    gross: 0,
    insurance: 0,
    insParts: [],
    company: 0,
    relief: 0,
    taxable: 0,
    tax: 0,
    bands: [],
    otherDed: 0,
    deduct: 0,
    net: 0,
    issue: "",
  };
  const mode =
    style === "Lên" ? "ROUNDUP" : style === "Xuống" ? "ROUNDDOWN" : "ROUND";
  const asMoney = (v: Value) => {
    check(typeof v === "object", "Cần kết quả bằng số.");
    return amount(Number(round(v, 0, mode).n));
  };
  try {
    check(
      days > 0 && x.days <= days,
      "Ngày công vượt công chuẩn. Kiểm tra công và làm thêm.",
    );
    check(!x.overtime || p.ot, "Chưa bật dữ liệu làm thêm.");
    const salary = [2, 3].includes(t.format)
      ? p.scale[(e.grade ?? 1) - 1]
      : e.salary;
    check(salary > 0, "Chưa cấu hình lương hoặc thang lương.");
    res.wage = asMoney({
      n: BigInt(salary) * BigInt(x.days * 4),
      d: BigInt(days * 4),
    });
    const match = (a: Policy["allowances"]) =>
      total(
        a
          .filter(
            (r) =>
              r.active &&
              (r.unit === "VinaKIN" || r.unit === e.unit) &&
              (r.job === "*" || r.job === e.job),
          )
          .map((r) => r.amount),
      );
    res.allowance = match(p.allowances);
    res.otherDed = x.deduction + match(p.deductions);
    const source = (a: Input): Record<string, number> => ({
      SO_CONG_CHUAN: days,
      TONG_CONG_DI_LAM_THUC_TE_THEO_NGAY: a.days,
      DOANH_SO_THUC_TE: a.sales,
      TONG_DOANH_SO: a.sales,
      LUONG_HIEU_SUAT: a.kpi,
      CONG_THU_NHAP_KHAC: a.other,
      GIAM_TRU_KHAC: a.deduction,
      TAM_UNG: a.advance,
      HOA_HONG_B2C: a.commission,
    });
    const values: Record<string, number> = {
      ...source(x),
      LUONG_CO_BAN: salary,
      LUONG_CHUC_DANH: res.wage,
      PHU_CAP: res.allowance,
      LUONG_DONG_BH: e.base,
      CHI_TIEU: e.target,
      DOANH_SO_MUC_TIEU: e.target,
    };
    const cache = new Map<string, Value>(),
      visiting = new Set<string>();
    const evaluate = (s: string): Value => parseFormula(s).run(resolve);
    function resolve(key: string): Value {
      if (cache.has(key)) return cache.get(key)!;
      if (Object.hasOwn(values, key)) return decimal(String(values[key]));
      check(!visiting.has(key), "Vòng công thức tại " + key);
      visiting.add(key);
      const part = items.find(
        (r) => r.code === key && r.status === "Đang theo dõi",
      );
      check(part, "Không có mã " + key);
      check(
        part.units.some((u) => u === "VinaKIN" || u === e.unit),
        "Ngoài phạm vi " + key,
      );
      const override = t.columns.find((c) => c.code === key)?.formula;
      const fx = override || (!builtin(part) && resolveFormula(part));
      let v: Value;
      if (part.mode === "Cộng tổng" && !override) {
        check(
          part.scope === "Trong cùng đơn vị công tác",
          "Chưa có sơ đồ quản lý để cộng " + key,
        );
        const list = team.map((a) => source(a)[part.target]);
        check(list.every(Number.isFinite), "Thiếu nguồn để cộng " + key);
        v = decimal(String(list.reduce((sum, val) => sum + val, 0)));
      } else {
        check(fx, "Thiếu đầu vào của " + key);
        v = evaluate(fx);
      }
      if (part.kind === "Tiền tệ") {
        let n = asMoney(v);
        if (part.cap && !part.exceed) {
          const limit = asMoney(evaluate(part.cap));
          check(limit >= 0, "Định mức âm");
          n = Math.min(n, limit);
        }
        v = decimal(String(n));
      }
      visiting.delete(key);
      cache.set(key, v);
      return v;
    }
    let income = 0,
      exempt = 0,
      reduce = 0,
      other = 0;
    const fixed = new Set([
      ...Object.keys(values),
      ...standardColumns.map((r) => r.code),
      "BHXH",
      "BHYT",
      "BHTN",
      "THUE_TNCN",
      "GIAM_TRU_DI_TRE_VE_SOM__NGUON_CONG_",
    ]);
    for (const col of t.columns) {
      if (standardColumns.some((c) => c.code === col.code)) continue;
      const part = items.find((i) => i.code === col.code);
      try {
        check(
          part && !fixed.has(col.code),
          "Khoản này đã có trong dữ liệu gốc hoặc không áp dụng.",
        );
        check(
          part.kind === "Tiền tệ" && part.nature !== "Khác",
          "Chọn khoản thu nhập hoặc khấu trừ bằng tiền.",
        );
        const n = asMoney(resolve(col.code));
        check(n >= 0, "Khoản âm cần đối soát riêng.");
        if (part.nature === "Thu nhập") {
          income += n;
          if (part.tax === "Miễn thuế toàn phần") exempt += n;
          if (part.tax === "Miễn thuế một phần") {
            const sub = asMoney(evaluate(part.exempt || part.taxable));
            check(sub >= 0 && sub <= n, "Phần thuế vượt giá trị");
            exempt += part.exempt ? sub : n - sub;
          }
        } else {
          other += n;
          if (part.reduction) reduce += n;
        }
        res.extras.push({
          code: col.code,
          name: col.label,
          amount: n,
          formula: col.formula || resolveFormula(part),
          show: col.show,
          kind: part.nature,
        });
      } catch (err) {
        throw Error(col.label + " · " + (err as Error).message);
      }
    }
    res.gross = amount(
      total([
        res.wage,
        res.allowance,
        x.kpi,
        x.product,
        x.other,
        x.overtime,
        x.commission,
        income,
      ]),
    );
    const base =
      e.insured && (p.insureLongLeave || days - x.days < 14) ? e.base : 0;
    res.insParts = p.insurance.map((rate, i) =>
      pct(Math.min(base, p.caps[i]), rate),
    );
    res.insurance = total(res.insParts);
    res.company = total(
      p.employer.map((rate, i) => pct(Math.min(base, p.caps[i]), rate)),
    );
    res.relief = p.self + p.dependent * e.dependents;
    res.taxable = Math.max(
      0,
      res.gross - exempt - res.insurance - res.relief - reduce,
    );
    const tax = progressive(res.taxable, p);
    res.bands = e.tax === "Lũy tiến" ? tax.bands : [];
    res.tax =
      e.tax === "Miễn thuế"
        ? 0
        : e.tax === "Cố định"
          ? pct(
              p.flatGross ? res.gross : Math.max(0, res.gross - exempt),
              p.fixedTax,
            )
          : tax.tax;
    res.deduct = amount(res.otherDed + res.insurance + res.tax + other);
    res.net = amount(res.gross - res.deduct - x.advance);
    check(res.net >= 0, "Thực nhận âm. Kiểm tra tạm ứng và các khoản trừ.");
  } catch (err) {
    res.issue = (err as Error).message;
  }
  return res;
}
