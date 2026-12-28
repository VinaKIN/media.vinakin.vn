function reconcile(items, recorded = []) {
  const seen = new Map(recorded.map((row) => [row.ref, row.amount]));
  const count = new Map();
  for (const x of items)
    if (!seen.has(x.ref)) count.set(x.ref, (count.get(x.ref) || 0) + 1);
  return items.map((x, i) => {
    const amount = Number(x.amount),
      notes = [];
    if (!/^EX-[A-Z0-9-]{1,20}$/.test(x.ref))
      notes.push("Mã chứng từ bắt đầu bằng EX-");
    if (x.person !== "NV-M01" || x.month !== "12/2026")
      notes.push("Sai nhân viên hoặc kỳ mẫu");
    if (x.code !== "CONG_THU_NHAP_KHAC")
      notes.push("Chỉ nhận khoản cộng chi tiết");
    if (!/^[1-9]\d{0,8}$/.test(String(x.amount)))
      notes.push("Cần số đồng nguyên dương, tối đa 9 chữ số");
    if (count.get(x.ref) > 1)
      notes.push("Trùng trong tệp, kiểm tra cả hai dòng");
    if (seen.has(x.ref) && seen.get(x.ref) !== amount)
      notes.push("Chứng từ đã ghi với số tiền khác");
    const state = notes.length ? "error" : seen.has(x.ref) ? "duplicate" : "ok";
    return {
      ...x,
      line: i + 2,
      state,
      amount: state === "ok" ? amount : x.amount,
      message:
        notes.join(" · ") ||
        (state === "duplicate" ? "Đã ghi, bỏ qua" : "Hợp lệ"),
    };
  });
}
function readGrid(src) {
  const lines = src
    .trim()
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/);
  if (lines.length < 2 || lines.length > 101)
    throw Error("Cần tiêu đề và từ 1 đến 100 dòng mẫu.");
  const sep = ["\t", ";", ","].find((t) => lines[0].includes(t));
  if (!sep) throw Error("Chọn CSV hoặc dán bảng có cột tách bằng Tab.");
  const parse = (l) => {
    let val = "",
      quoted = false;
    const row = [];
    for (let i = 0; i < l.length; i++) {
      if (l[i] === '"') {
        if (quoted && l[i + 1] === '"') {
          i++;
          val += '"';
        } else quoted = !quoted;
      } else if (!quoted && l[i] === sep) {
        row.push(val.trim());
        val = "";
      } else val += l[i];
    }
    if (quoted || row.length > 20)
      throw Error("Dấu nháy chưa đóng hoặc quá 21 cột.");
    return [...row, val.trim()];
  };
  const headers = parse(lines.shift());
  const rows = lines.map(parse);
  if (
    !headers.every(Boolean) ||
    new Set(headers).size !== headers.length ||
    rows.some((r) => r.length !== headers.length)
  )
    throw Error("Kiểm tra cột trùng tên, thiếu cột hoặc dấu phân cách.");
  return { headers, rows };
}
function calculateExample(eligible, advance, other = 50000) {
  if (
    !Number.isSafeInteger(other) ||
    other < 0 ||
    other > 99999999900 ||
    ![0, 300000].includes(advance)
  )
    throw Error("Khoản mẫu ngoài giới hạn.");
  const gross =
    8000000 +
    600000 +
    400000 +
    180000 +
    130000 +
    240000 +
    (eligible ? 240000 : 0) +
    100000 +
    60000 +
    other;
  const beforeAdvance = gross - 500000 - 100000;
  return { gross, beforeAdvance, pay: beforeAdvance - advance };
}
function reconcilePoints(entries) {
  const byId = new Map(),
    trace = [];
  for (const x of entries) {
    const key = x.extra ? x.id : x.origin;
    const reason = !x.approved
      ? "Chờ duyệt"
      : byId.has(key)
        ? "Đã tính việc gốc"
        : x.extra
          ? "Phát sinh được duyệt"
          : "Đã tính";
    const added = x.approved && !byId.has(key);
    if (added) byId.set(key, x.points);
    trace.push({ ...x, reason, added });
  }
  return { points: [...byId.values()].reduce((a, b) => a + b, 0), trace };
}

export { reconcile, readGrid, calculateExample, reconcilePoints };
