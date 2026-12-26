import type { Column, Sheet } from "../attendance-options";

const labels = {
  detail: {
    person: "Nhân viên",
    date: "Ngày · Ca",
    arrive: "Vào",
    depart: "Ra",
    delay: "Muộn / Sớm",
    credit: "Công",
    status: "Trạng thái",
    minutes: "Phút làm",
    late: "Phút muộn",
    early: "Phút sớm",
    worked: "Công làm",
    paid: "Nghỉ hưởng công",
    trip: "Công tác",
    remote: "Từ xa",
  },
  summary: {
    person: "Nhân viên",
    scheduled: "Theo lịch",
    standard: "Công chuẩn",
    credit: "Công",
    leave: "Nghỉ",
    late: "Muộn/sớm",
    absent: "Thiếu",
    ot0: "OT thường",
    ot1: "OT nghỉ",
    ot2: "OT lễ",
    status: "Xác nhận",
    minutes: "Phút làm",
    worked: "Công làm",
    paid: "Nghỉ hưởng công",
    unpaid: "Không lương",
  },
};
const textFields = new Set(["person", "date", "arrive", "depart", "delay", "status"]);
export function columnsFor(sheet: Sheet): Column[] {
  return Object.entries(labels[sheet]).map(([id, label], i) => ({
    id,
    label,
    visible: i < (sheet === "detail" ? 7 : 11),
  }));
}
export const numeric = (c: Column) => !textFields.has(c.id);

// A small arithmetic grammar. Identifiers resolve only through the supplied column map.
function arithmetic(input: string, lookup: (key: string) => number) {
  if (input.length > 180) throw Error("Công thức quá dài.");
  const tokens =
    input
      .replaceAll("×", "*")
      .replaceAll("÷", "/")
      .replaceAll("−", "-")
      .match(/[A-Za-z][A-Za-z0-9_]*|\d+(?:\.\d+)?|\S/g) ?? [];
  let at = 0;
  function atom(): number {
    const t = tokens[at++];
    if (t === "+") return atom();
    if (t === "-") return -atom();
    if (t === "(") {
      const n = sum();
      if (tokens[at++] !== ")") throw Error("Thiếu dấu đóng ngoặc.");
      return n;
    }
    if (t && /^\d/.test(t)) return Number(t);
    if (t && /^[A-Za-z]/.test(t)) return lookup(t);
    throw Error("Thiếu số hoặc mã cột hợp lệ.");
  }
  function product() {
    let result = atom();
    while (tokens[at] === "*" || tokens[at] === "/") {
      const op = tokens[at++],
        n = atom();
      if (op === "/" && n === 0) throw Error("Không thể chia cho 0.");
      result = op === "*" ? result * n : result / n;
    }
    return result;
  }
  function sum() {
    let result = product();
    while (tokens[at] === "+" || tokens[at] === "-") result += tokens[at++] === "+" ? product() : -product();
    return result;
  }
  const value = sum();
  if (at !== tokens.length || !Number.isFinite(value)) throw Error("Công thức không hợp lệ.");
  return value;
}

export function computeCells(cols: Column[], values: Record<string, number>) {
  const memo = new Map<string, number>(),
    stack = new Set<string>();
  const get = (id: string): number => {
    if (memo.has(id)) return memo.get(id)!;
    const field = cols.find((c) => c.id === id && numeric(c));
    if (!field) throw Error("Không có cột số " + id + ".");
    if (stack.has(id)) throw Error("Tham chiếu vòng tại " + id + ".");
    stack.add(id);
    const result =
      field.formula !== undefined
        ? arithmetic(field.formula, get)
        : Object.hasOwn(values, id)
          ? values[id]
          : 0;
    stack.delete(id);
    memo.set(id, result);
    return result;
  };
  for (const c of cols) if (numeric(c)) get(c.id);
  return Object.fromEntries(memo) as Record<string, number>;
}
export function validateLayout(sheet: Sheet, cols: Column[]) {
  const base = columnsFor(sheet);
  if (
    new Set(cols.map((c) => c.id)).size !== cols.length ||
    base.some((c) => !cols.find((x) => x.id === c.id)) ||
    !cols.some((c) => c.visible)
  )
    throw Error("Cần đủ cột gốc, mã duy nhất và ít nhất một cột hiển thị.");
  for (const c of cols) {
    const custom = !base.some((x) => x.id === c.id);
    if (custom ? !/^X\d+$/.test(c.id) || !c.formula?.trim() : c.formula !== undefined)
      throw Error("Kiểm tra mã và công thức cột " + c.id + ".");
  }
  return computeCells(cols, Object.fromEntries(base.map((c, i) => [c.id, i + 1])));
}
