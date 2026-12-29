// Diễn giải trên phân số nguyên, chỉ làm tròn khi người dùng yêu cầu hoặc chốt từng dòng.
export type NumberValue = { n: bigint; d: bigint };
export type Value = NumberValue | string | boolean;
const zero = { n: 0n, d: 1n };
const one = { n: 1n, d: 1n };
const abs = (n: bigint) => (n < 0n ? -n : n);
function fail(s: string): never {
  throw new Error(s);
}
function ratio(n: bigint, d: bigint): NumberValue {
  if (!d) fail("Không thể chia cho 0.");
  if (n.toString().length > 400 || d.toString().length > 400)
    fail("Giá trị vượt giới hạn tính thử.");
  let a = abs(n),
    b = abs(d);
  while (b) {
    const r = a % b;
    a = b;
    b = r;
  }
  return { n: (n / a) * (d < 0n ? -1n : 1n), d: abs(d) / a };
}
export function decimal(s: string): NumberValue {
  const x = s.trim().replace(",", ".");
  if (!/^[+-]?\d{1,24}(\.\d{1,12})?$/.test(x))
    fail("Nhập số hợp lệ, tối đa 12 chữ số thập phân.");
  return ratio(
    BigInt(x.replace(".", "")),
    10n ** BigInt(x.split(".")[1]?.length ?? 0),
  );
}
function numeric(v: Value) {
  return typeof v === "object"
    ? v
    : typeof v === "boolean"
      ? v
        ? one
        : zero
      : fail("Phép tính cần giá trị số.");
}
const truth = (v: Value) => (typeof v === "object" ? v.n !== 0n : !!v);
export function calc(op: string, left: Value, right: Value): Value {
  if (["=", "<>", "!=", "<", ">", "<=", ">="].includes(op)) {
    let c: number;
    if (typeof left === "string" || typeof right === "string") {
      if (typeof left !== typeof right) fail("Hai vế so sánh khác kiểu.");
      c = String(left).localeCompare(String(right), "vi");
    } else {
      const a = numeric(left),
        b = numeric(right);
      c = Number(a.n * b.d - b.n * a.d);
    }
    return op === "="
      ? c === 0
      : op === "<"
        ? c < 0
        : op === ">"
          ? c > 0
          : op === "<="
            ? c <= 0
            : op === ">="
              ? c >= 0
              : c !== 0;
  }
  const a = numeric(left),
    b = numeric(right);
  if (op === "*") return ratio(a.n * b.n, a.d * b.d);
  if (op === "/") return ratio(a.n * b.d, a.d * b.n);
  return ratio(a.n * b.d + (op === "+" ? 1n : -1n) * b.n * a.d, a.d * b.d);
}
export function round(v: Value, digits = 0, mode = "ROUND") {
  const a = numeric(v);
  if (!Number.isInteger(digits) || Math.abs(digits) > 12)
    fail("Số chữ số làm tròn phải nguyên từ −12 đến 12.");
  const scale = 10n ** BigInt(Math.abs(digits));
  const n = abs(a.n) * (digits < 0 ? 1n : scale),
    d = a.d * (digits < 0 ? scale : 1n);
  const up =
    mode === "ROUNDUP"
      ? n % d !== 0n
      : mode === "ROUNDDOWN"
        ? false
        : (n % d) * 2n >= d;
  return ratio(
    (n / d + (up ? 1n : 0n)) *
      (a.n < 0n ? -1n : 1n) *
      (digits < 0 ? scale : 1n),
    digits < 0 ? 1n : scale,
  );
}
export function display(v: Value, kind = "Số") {
  if (typeof v === "boolean") return v ? "Đúng" : "Sai";
  if (typeof v === "string") return v;
  const currency = kind === "Tiền tệ",
    pct = kind === "Phần trăm";
  const unit = currency ? 1n : 1000000n;
  const r = round(ratio(v.n * unit * (pct ? 100n : 1n), v.d)).n;
  const tail = (abs(r) % unit).toString().padStart(6, "0").replace(/0+$/, "");
  return (
    (r < 0n ? "−" : "") +
    (abs(r) / unit).toLocaleString("vi-VN") +
    (tail ? "," + tail : "") +
    (currency ? " đ" : pct ? "%" : "")
  );
}
export const functions = [
  "IF",
  "AND",
  "OR",
  "MIN",
  "MAX",
  "ROUND",
  "ROUNDUP",
  "ROUNDDOWN",
  "SUM",
  "ABS",
];
const precedence = new Map([
  ["=", 1],
  ["<>", 1],
  ["!=", 1],
  ["<=", 1],
  [">=", 1],
  ["<", 1],
  [">", 1],
  ["+", 2],
  ["-", 2],
  ["*", 3],
  ["/", 3],
] as const);
type SymbolOp = Parameters<typeof precedence.get>[0];
type Expr = (lookup: (code: string) => Value) => Value;
function fn(name: string, args: Expr[]): Expr {
  const n = args.length;
  if (!functions.includes(name)) fail("Không có hàm " + name);
  if (
    !n ||
    (name === "IF" && n !== 3) ||
    (name === "ABS" && n !== 1) ||
    (name.startsWith("ROUND") && n > 2)
  )
    fail("Sai số đối số của " + name);
  return (get) => {
    if (name === "IF") return args[truth(args[0](get)) ? 1 : 2](get);
    if (name === "AND") return args.every((a) => truth(a(get)));
    if (name === "OR") return args.some((a) => truth(a(get)));
    const a = args.map((f) => numeric(f(get)));
    if (name === "ABS") return ratio(abs(a[0].n), a[0].d);
    if (name.startsWith("ROUND")) {
      if (a[1] && a[1].d !== 1n) fail("Số chữ số cần làm tròn phải nguyên.");
      return round(a[0], a[1] ? Number(a[1].n) : 0, name);
    }
    if (name === "SUM")
      return a.reduce((x, y) => numeric(calc("+", x, y)), zero);
    return a.reduce((x, y) => (calc(name === "MIN" ? "<" : ">", x, y) ? x : y));
  };
}
export function parseFormula(formula: string) {
  const s = formula.trim();
  if (!s.startsWith("=")) fail("Công thức phải bắt đầu bằng dấu =.");
  if (s.length > 600) fail("Công thức quá dài.");
  const re =
    /\s+|\d+(?:\.\d+)?|[A-ZĐ_][A-ZĐ_0-9]*|"(?:[^"]|"")*"|<>|!=|>=|<=|[+\-*/%(),;=<>]/iy;
  const codes = new Set<string>(),
    tokens: string[] = [];
  for (let i = 1; i < s.length;) {
    re.lastIndex = i;
    const match = re.exec(s);
    if (!match) fail("Ký tự không hợp lệ tại vị trí " + (i + 1));
    i = re.lastIndex;
    const t = match[0];
    if (t.trim()) tokens.push(t.startsWith('"') ? t : t.toUpperCase());
  }
  let pos = 0;
  const peek = () => tokens[pos] ?? "",
    take = () => tokens[pos++] ?? "";
  function close() {
    if (take() !== ")") fail("Thiếu dấu ) hoặc dấu phân tách.");
  }
  function atom(depth: number): Expr {
    const t = take();
    if (t === "+" || t === "-") {
      const x = expr(4, depth + 1);
      return (get) => calc(t, zero, x(get));
    }
    if (t === "(") {
      const x = expr(1, depth + 1);
      close();
      return x;
    }
    if (t.startsWith('"')) return () => t.slice(1, -1).replaceAll('""', '"');
    if (/^\d/.test(t)) {
      const v = decimal(t);
      return () => v;
    }
    if (!/^[A-ZĐ_]/.test(t))
      fail("Thiếu giá trị hoặc sai toán tử gần " + (t || "cuối công thức"));
    if (peek() === "(") {
      take();
      const args: Expr[] = [];
      if (peek() !== ")") {
        args.push(expr(1, depth + 1));
        while ([",", ";"].includes(peek())) {
          take();
          args.push(expr(1, depth + 1));
        }
      }
      close();
      return fn(t, args);
    }
    if (["TRUE", "FALSE"].includes(t)) return () => t === "TRUE";
    codes.add(t);
    return (get) => get(t);
  }
  function expr(min: number, depth: number): Expr {
    if (depth > 40) fail("Công thức lồng quá sâu.");
    let left = atom(depth);
    if (peek() === "%") {
      take();
      const x = left;
      left = (get) => calc("/", x(get), decimal("100"));
    }
    while (true) {
      const rank = precedence.get(peek() as SymbolOp) ?? 0;
      if (rank < min) break;
      const op = take(),
        l = left,
        r = expr(rank + 1, depth + 1);
      left = (get) => calc(op, l(get), r(get));
    }
    return left;
  }
  const run = expr(1, 1);
  if (peek()) fail("Kiểm tra lại ký hiệu " + peek());
  return { codes: [...codes], run };
}
