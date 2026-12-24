import { salesBrands } from "./sales-model";
import {
  customers,
  products,
  orders,
  deals,
  agenda,
  previous,
  reps,
} from "./presentation";
import {
  entity,
  warehouses,
  idFor,
  list,
  buyers,
  reasons,
  tasks,
  type DB,
  type Row,
} from "./sales-model";
import { seedAfter } from "./sales-seed-after";
import { profile } from "./sales-seed-profile";
import {
  inventory,
  makeLine,
  plus,
  localDay,
  quoteDays,
  total,
} from "./sales-calc";
export const monthly = [
  3200, 2100, 3900, 4150, 4480, 4260, 3980, 4320, 4750, 5240, 5900, 4860,
];
export const counts = [10, 7, 12, 13, 14, 13, 12, 13, 14, 16, 18, 8];
export const goals = [
  3500, 2500, 4000, 4300, 4500, 4500, 4200, 4500, 4800, 5300, 5800, 6000,
];
const M = 1000000;
const stamp = (month: number, d: number) =>
  "2026-" + String(month).padStart(2, "0") + "-" + String(d).padStart(2, "0");
const sku = (i: number) => idFor("SP-", i, 2);
const variants = [
  [
    "Cửa trượt Panorama",
    1,
    "bộ",
    ["Tiêu chuẩn", "Champagne", "Graphite"],
    [1, 7, 8],
    [24, 25, 24.8],
  ],
  [
    "Vách kính Horizon",
    2,
    "m²",
    ["Tiêu chuẩn", "Kính hộp", "Kính cản nhiệt"],
    [2, 9, 10],
    [2.5, 3.2, 3.6],
  ],
  [
    "Cửa mở quay S65",
    3,
    "bộ",
    ["Tiêu chuẩn", "Graphite", "Đồng nâu"],
    [3, 11, 12],
    [15, 15.6, 16.2],
  ],
  [
    "Bộ khóa Atlas",
    4,
    "bộ",
    ["Tiêu chuẩn", "Đen", "Champagne"],
    [4, 13, 14],
    [2, 2.1, 2.2],
  ],
  [
    "Tay nắm Nova",
    4,
    "bộ",
    ["Tiêu chuẩn", "Đen", "Champagne", "Bạc xước"],
    [5, 15, 16, 17],
    [1, 1.05, 1.1, 1.05],
  ],
  [
    "Cửa trượt Slim",
    1,
    "bộ",
    ["Tiêu chuẩn", "Graphite", "Champagne"],
    [6, 18, 19],
    [20, 20.8, 21],
  ],
  [
    "Cửa xếp trượt Fold",
    1,
    "m²",
    ["Graphite", "Champagne"],
    [20, 21],
    [4.8, 5],
  ],
  ["Mặt dựng Skyline", 2, "m²", ["Kính đơn", "Kính hộp"], [22, 23], [3.9, 4.3]],
  [
    "Cửa sổ hất Vento",
    3,
    "m²",
    ["Graphite", "Đồng nâu"],
    [24, 25],
    [3.1, 3.25],
  ],
  ["Bản lề Orion", 4, "bộ", ["Bạc xước", "Đen"], [26, 27], [0.35, 0.38]],
  [
    "Ray trượt Glide",
    4,
    "mét",
    ["Loại đơn", "Loại đôi"],
    [28, 29],
    [0.42, 0.48],
  ],
  ["Lưới chống côn trùng Breeze", 4, "m²", ["Xám", "Đen"], [30, 31], [0.95, 1]],
  ["Gioăng EPDM", 4, "cuộn", ["50 mét"], [32], [0.9]],
  ["Khảo sát", 5, "lần", ["Hiện trường"], [33], [1]],
  ["Lắp đặt", 5, "m²", ["Theo diện tích"], [34], [0.45]],
  ["Vận chuyển", 5, "chuyến", ["Nội thành"], [35], [1.5]],
  ["Combo Slim đồng bộ", 6, "bộ", ["Đồng bộ"], [36], [23.2]],
] as const;
export function seed(now: string): DB {
  const today = localDay(now),
    db: DB = {};
  let state = 461;
  const random = (n: number) => {
    state = (state * 48271) % 2147483647;
    return state % n;
  };
  function add(x: Partial<Row> & Pick<Row, "id" | "kind" | "name">) {
    const item = entity.parse({ date: "2026-01-01", ...x });
    db[item.id] = item;
    return item;
  }
  add({
    id: "settings",
    kind: "config",
    name: "Kinh doanh",
    limits: { manager: null, director: null },
    // Sample thresholds; the real ones are never kept in the source.
    creditTier: { over: 10, late: 30 },
    odds: [5, 10, 20, 30, 40, 50, 60, 80, 100, 100],
    deadlines: [1, 2, 3, 1, 2, 5, 7, 3, 1, 14],
    goals: goals.map((x) => x * M),
  });
  [
    "Hệ cửa & vách",
    "Hệ cửa trượt",
    "Vách mặt dựng",
    "Hệ cửa mở quay",
    "Phụ kiện",
    "Dịch vụ",
    "Combo",
    "Vật tư",
  ].forEach((name, i) =>
    add({
      id: "LH" + i,
      kind: "category",
      name,
      parent: i === 4 ? "LH7" : i > 0 && i < 4 ? "LH0" : undefined,
    }),
  );
  for (const [name, group, unit, colors, ids, prices] of variants)
    ids.forEach((n, i) => {
      const price = Math.round(prices[i] * M),
        rate = (p: number) => Math.round((price * p) / 1000) * 1000;
      add({
        id: sku(n),
        kind: "product",
        name,
        parent: "LH" + group,
        unit,
        // Assumed brands: the five codes on recent orders get one each.
        brand:
          salesBrands[
            [1, 6, 3, 2, 4].includes(n) ? [1, 6, 3, 2, 4].indexOf(n) : n % 5
          ],
        nature: group === 5 ? "Dịch vụ" : group === 6 ? "Combo" : "Hàng hóa",
        origin: "Việt Nam",
        color: colors[i],
        spec: group === 4 ? "Tiêu chuẩn" : "Theo thiết kế",
        length: 500 + n * 20,
        width: 800,
        height: 2100,
        weight: 2 + n,
        mode: unit === "m²" ? "Diện tích" : "Số lượng",
        minimum: n >= 20 && n <= 25 ? 100 : 0,
        warehouse: warehouses[0],
        minStock: 12,
        warranty: 12 * (1 + (n % 5)),
        tax: n === 32 ? 10 : 8,
        keywords: name + " " + colors[i],
        description: name + " · " + colors[i] + " · " + db["LH" + group].name,
        terms: "Theo phiếu bàn giao và lỗi kỹ thuật của nhà sản xuất.",
        convert: n === 32 ? "mét" : undefined,
        ratio: n === 32 ? 50 : 1,
        prices: [
          {
            from: "2026-01-01",
            price,
            ...(n > 6
              ? { dealer: rate(0.94), builder: rate(0.96), project: rate(0.97) }
              : {}),
          },
        ],
        parts:
          n === 36
            ? [
                { sku: sku(6), qty: 1 },
                { sku: sku(4), qty: 1 },
                { sku: sku(5), qty: 2 },
              ]
            : [],
      });
    });
  add({
    id: "CS-001",
    kind: "policy",
    name: "Đồng hành đại lý",
    group: "Đại lý",
    parent: "LH1",
    discount: 5,
    threshold: 500 * M,
    from: stamp(12, 1),
    until: stamp(12, 31),
    priority: 2,
  });
  add({
    id: "CS-002",
    kind: "policy",
    name: "Dự án cuối năm",
    group: "Nhà thầu",
    parent: "LH2",
    discount: 3,
    threshold: 1000 * M,
    from: stamp(12, 15),
    until: stamp(12, 31),
    priority: 1,
  });
  add({
    id: "CS-003",
    kind: "policy",
    name: "Phụ kiện đồng bộ",
    group: "Chủ đầu tư",
    sku: sku(4),
    discount: 2,
    minQty: 100,
    from: stamp(12, 1),
    until: stamp(12, 31),
    priority: 3,
  });
  const names = [
    "An Phú",
    "Thiên Minh",
    "Vân Hải",
    "Hòa Phát Xanh",
    "Kiến Trúc Lâm",
    "Sơn Khê",
    "Vạn An",
    "Phú Hưng",
    "Nam Phong",
    "Thanh Xuân",
    "Đông Hà",
    "Linh Chi",
    "Tây Đô",
    "Hải Châu",
    "Minh Quân",
    "Ngọc Hà",
    "Bạch Dương",
    "Thiên Nam",
    "Kiến An",
    "Thuận Phát",
    "An Bình",
    "Phúc Tâm",
    "Tân Thành",
    "Ngọc Bích",
    "Ánh Mai",
    "An Hòa",
    "Hải Lâm",
    "Tú Anh",
  ];
  const clients = Array.from({ length: 40 }, (_, i) => {
    const c = customers[i];
    const place = c?.city ?? customers[random(12)].city;
    return add({
      kind: "customer",
      id: c?.code ?? idFor("KHM-", i - 11, 2),
      name: c?.name ?? names[i - 12],
      rep: reps[i % 4],
      group: c?.type ?? buyers[i % 4],
      source: c?.source ?? ["Zalo", "Website", "Giới thiệu"][i % 3],
      city: place,
      credit: 500 * M,
      days: 30,
      date: stamp(1, 1),
      ...profile(i, c?.type ?? buyers[i % 4], c?.name ?? names[i - 12], place),
      contact: c?.contact,
    });
  });
  for (let i = 0; i < 60; i++) {
    const c = clients[i % 40];
    add({
      id: idFor("LH-", i + 1),
      kind: "contact",
      name:
        customers[i]?.contact ??
        ["Hà", "Lê", "Nguyễn", "Trần"][i % 4] + " " + names[(i + 2) % 28],
      customer: c.id,
      rep: c.rep,
      job:
        customers[i]?.role ??
        ["Kỹ thuật", "Kế toán", "Mua hàng", "Người quyết định"][i % 4],
      main: i < 40,
      phone: "0900 000 " + (300 + i),
      email: "lienhe" + (i + 1) + "@example.test",
      channel: "Điện thoại",
      birthday: String(1 + (i % 28)).padStart(2, "0") + "/06",
    });
  }
  function paper(d: Row, series: string, status: string, version = 1) {
    const r = add({
      ...d,
      id: series + (version === 1 ? "" : "~" + version),
      kind: "quote",
      series,
      version,
      deal: d.id,
      status,
      creator: "sale",
      until: plus(d.date, quoteDays),
      sent: version === 1 ? d.date : undefined,
      response: ["Đồng ý", "Từ chối"].includes(status)
        ? plus(d.date, 1)
        : undefined,
    });
    if (version === 2)
      Object.assign(r, {
        sender: "sale",
        approval: series === "BG-124" ? ["manager"] : ["manager", "director"],
        approved: series === "BG-124" ? [] : ["manager"],
        limits: { manager: 5, director: 15 },
      });
    return r;
  }
  let serial = 0;
  for (let m = 1; m <= 11; m++) {
    const n = counts[m - 1];
    let left = monthly[m - 1];
    for (let j = 0; j < n; j++) {
      serial++;
      const c = clients[(serial * 7) % 40],
        date = stamp(
          m,
          m === 11 && j < 12
            ? 3 * (1 + Math.floor(j / 2))
            : m === 11
              ? 19 + j - 12
              : 1 + Math.floor((26 * j) / n),
        );
      const segment = Math.floor(j / 2);
      const value =
        m === 11 && j < 12
          ? (previous[segment] - (previous[segment - 1] ?? 0)) / 2
          : Math.floor(left / (n - j));
      left -= value;
      const unpaid = j === 0 && m >= 8 ? [90, 150, 240, 180][m - 8] : 0;
      const amount = value * M,
        unit = Math.floor((amount * 0.9) / 1.08);
      const line = {
        ...makeLine(db[sku(1 + random(31))], 1, date),
        price: unit,
        base: unit,
        list: unit,
        delivered: 1,
        why: "Giá hợp đồng",
      };
      const remainder = amount - unit - Math.round(unit * 0.08);
      const lines = [
        line,
        {
          ...makeLine(db["SP-34"], 1, date),
          price: remainder,
          base: remainder,
          list: remainder,
          vat: 0,
          delivered: 1,
          why: "Dịch vụ thi công mẫu",
        },
      ];
      const base = {
        date,
        name: c.name,
        rep: c.rep,
        customer: c.id,
        lines,
        warehouse: warehouses[0],
      };
      const deal = serial <= 30 ? idFor("CH-H", serial) : undefined,
        quote = deal ? idFor("BG-H", serial) : undefined;
      if (deal && quote)
        paper(
          add({
            ...base,
            kind: "deal",
            id: deal,
            step: 10,
            status: "Thắng",
            entered: date,
          }),
          quote,
          "Đồng ý",
        );
      add({
        ...base,
        kind: "order",
        id: idFor("ĐH-H", serial),
        status: "Đã giao",
        deal,
        quote,
        recognition: "Đã ghi",
        recorded: date,
        due: unpaid ? plus(today, -[103, 76, 44, 19][m - 8]) : date,
        payments: [{ date, amount: amount - unpaid * M }],
      });
    }
  }
  for (let i = 31; i <= 48; i++) {
    const c = clients[i % 40],
      date = stamp(1 + (i % 11), 10);
    paper(
      add({
        kind: "deal",
        id: idFor("CH-H", i),
        name: c.name,
        customer: c.id,
        rep: c.rep,
        status: "Thua",
        reason: reasons[i % 6],
        date,
        step: 7,
        entered: date,
        lines: [makeLine(db[sku((i % 6) + 1)], 5, date)],
      }),
      idFor("BG-H", i),
      "Từ chối",
    );
  }
  orders.forEach((o, i) => {
    const date = stamp(12, o.date),
      p = db[o.product.code];
    add({
      kind: "order",
      id: o.id,
      name: o.name,
      customer: o.code,
      rep: o.rep,
      date,
      recorded: date,
      recognition: "Đã ghi",
      status: i < 5 ? "Đã giao" : i === 7 ? "Đã xác nhận" : "Đang giao",
      warehouse: warehouses[0],
      receiver: o.contact,
      address: o.city,
      due: stamp(12, o.due),
      lines: [
        { ...makeLine(p, o.qty, date), vat: 0, delivered: i < 5 ? o.qty : 0 },
      ],
      payments: [{ date, amount: o.paid * M }],
    });
  });
  for (let i = 0; i < 2; i++)
    add({
      id: "ĐH-" + (1209 + i),
      kind: "order",
      name: clients[10 + i].name,
      customer: clients[10 + i].id,
      rep: clients[10 + i].rep,
      status: "Nháp",
      creator: "sale",
      date: stamp(12, 13 + i),
      lines: [makeLine(db[sku(i + 1)], 2, today)],
    });
  deals.forEach((d, i) => {
    const date = stamp(12, 2 + i),
      money = d.amount * M;
    const r = add({
      id: d.id,
      kind: "deal",
      name: d.name,
      rep: d.rep,
      customer: d.code,
      date,
      next: stamp(12, d.next),
      step: [2, 3, 6, 7][d.stage],
      status: "Đang mở",
      entered: date,
      note: d.product.name,
      lines: [
        {
          ...makeLine(db[d.product.code], 1, date),
          price: money,
          list: money,
          base: money,
          vat: 0,
          why: "Gói sản phẩm mẫu",
        },
      ],
    });
    if (d.quote) {
      paper(r, d.quote, "Đã gửi");
      if (i === 3 || i === 4) paper(r, d.quote, "Chờ duyệt", 2);
    }
  });
  for (let i = 0; i < 120; i++) {
    const a = agenda[i],
      c = clients[a?.[3] ?? random(40)],
      done = i >= 40;
    const task = add({
      kind: "activity",
      id: idFor("HD-", i + 1),
      name:
        a?.[2] ??
        [
          "Rà soát bản vẽ",
          "Gọi xác nhận lịch giao",
          "Tư vấn vật liệu",
          "Đối chiếu hạng mục",
        ][i % 4] +
          " · " +
          c.name,
      group: a?.[1] ?? tasks[i % 4],
      customer: c.id,
      rep: c.rep,
      date: a
        ? today
        : i < 15
          ? plus(today, 4 - i)
          : done
            ? plus(today, -random(330))
            : plus(today, i - 14),
      time: a?.[0] ?? "09:00",
      priority: 1 + (i % 3),
      status: done ? "Hoàn thành" : "Cần làm",
      result: done ? "Đã thống nhất bước tiếp theo" : undefined,
    });
    // Preserve the random sequence, dates and statuses. Only link existing
    // documents of this customer that existed by the date of the activity.
    const related = (kind: "deal" | "order") =>
      list(db, kind)
        .filter((x) => x.customer === c.id && x.date <= task.date)
        .sort((a, b) => b.date.localeCompare(a.date));
    const order = related("order").find((o) => o.status !== "Nháp");
    const deal = related("deal").find((x) => x.status === "Đang mở" || done);
    if (order && (/giao|thu tiền|đối chiếu/i.test(task.name) || !deal))
      task.order = order.id;
    else if (deal) task.deal = deal.id;
  }
  // Opening balances include historical shipments. Current balances always come from the ledger.
  const opening = inventory(db);
  for (const p of list(db, "product").filter((p) => p.nature === "Hàng hóa")) {
    const n = Number(p.id.slice(3)),
      target = products[n - 1]
        ? Number(products[n - 1].stock)
        : n < 9
          ? 0
          : n < 12
            ? 6
            : 50 + random(140);
    const other = Math.floor(target * 0.1);
    warehouses.forEach((w, i) =>
      add({
        kind: "movement",
        id: "OPEN-" + p.id + "-" + i,
        name: "Tồn đầu",
        sku: p.id,
        warehouse: w,
        qty:
          (i ? other : target - 2 * other) -
          opening(p.id, w).available +
          (opening(p.id, w).shortage ?? 0),
        note: "Số dư đầu kỳ",
      }),
    );
  }
  seedAfter(add, db, today);
  for (const o of list(db, "order"))
    if (!total(o)) throw Error("Đơn không có giá trị " + o.id);
  return db;
}
