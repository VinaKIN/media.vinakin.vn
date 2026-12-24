// Assumed after-sales records. Deterministic, and none of them moves a phase 1 figure:
// returns are still waiting for approval and no activity is added.
import { idFor, list, type DB, type Row, type Kind } from "./sales-model";
import {
  confirmed,
  plus,
  quantity,
  returnValue,
  warrantyEnd,
} from "./sales-calc";
import { careTypes, receiving, serviceDays } from "./sales-after";
import { released } from "./sales-links";
import { reps } from "./presentation";

export function seedAfter(
  add: (x: Partial<Row> & Pick<Row, "id" | "kind" | "name">) => Row,
  db: DB,
  today: string,
) {
  const orders = list(db, "order").filter(confirmed),
    clients = list(db, "customer"),
    delivered = orders.filter((o) => (o.lines?.[0].delivered ?? 0) >= 1),
    recent = [...delivered].sort(
      (a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id),
    ),
    open = orders.filter((o) =>
      o.lines?.some((l) => l.delivered < quantity(l)),
    );
  const doc = (
    kind: Kind,
    id: string,
    name: string,
    x: Partial<Row>,
    order?: Row,
  ) =>
    add({
      kind,
      id,
      name,
      date: today,
      creator: "sale",
      team: receiving[kind],
      ...(order
        ? { order: order.id, customer: order.customer, rep: order.rep }
        : {}),
      ...x,
    });

  delivered.slice(-2).forEach((o, i) =>
    doc(
      "return",
      idFor("TH-", i + 1),
      "Trả hàng " + o.id,
      {
        status: "Chờ duyệt",
        sender: "sale",
        reason: ["Sai kích thước", "Trầy xước khi giao"][i],
        items: [
          {
            index: 0,
            qty: 1,
            value: returnValue(o, [], 0, 1),
            condition: i ? "Hàng lỗi" : "Còn bán được",
          },
        ],
        amount: returnValue(o, [], 0, 1),
      },
      o,
    ),
  );
  recent.slice(2, 12).forEach((o, i) => {
    const status = ["Nháp", "Chờ xử lý", "Đã tiếp nhận", "Đã ghi số hóa đơn"][
      i % 4
    ];
    doc(
      "invoice",
      idFor("HDN-", i + 1),
      "Đề nghị hóa đơn " + o.id,
      {
        status,
        shipment: "PG-" + o.id + "-0",
        items: [{ index: 0, qty: 1, value: 0, condition: "Còn bán được" }],
        org: db[o.customer!].name,
        taxId: db[o.customer!].taxId ?? "0000000" + String(100 + i),
        address: db[o.customer!].address,
        email: "ketoan" + (i + 1) + "@example.test",
        ...(status === "Đã ghi số hóa đơn"
          ? { invoiceNo: "HĐ-GIẢ-" + (i + 1), invoiceDate: today }
          : {}),
      },
      o,
    );
  });
  recent.slice(12, 24).forEach((o, i) => {
    const line = o.lines![0];
    doc(
      "warranty",
      idFor("BH-", i + 1),
      "Bảo hành " + line.sku + " · " + o.id,
      {
        status: ["Mới", "Đang xử lý", "Chờ khách", "Hoàn thành"][i % 4],
        shipment: "PG-" + o.id + "-0",
        items: [{ index: 0, qty: 1, value: 0, condition: "Còn bán được" }],
        note: ["Kẹt ray trượt", "Hở gioăng", "Lỏng tay nắm"][i % 3],
        from: o.date,
        until: warrantyEnd(o.date, db[line.sku].warranty ?? 0),
        eta: plus(today, (i % 5) - 1),
        receiver: reps[i % 4],
        result: i % 4 === 3 ? "Đã chỉnh và bàn giao lại" : undefined,
      },
      o,
    );
  });
  for (let i = 0; i < 15; i++) {
    const c = clients[(i * 3) % clients.length],
      born = plus(today, -i);
    doc("care", idFor("CSKH-", i + 1), careTypes[i % 3] + " · " + c.name, {
      customer: c.id,
      rep: c.rep,
      date: born,
      group: careTypes[i % 3],
      priority: 1 + (i % 3),
      note: "Nội dung mẫu cần phản hồi",
      status: i % 5 === 4 ? "Hoàn thành" : i % 2 ? "Đang xử lý" : "Mới",
      respond: plus(born, serviceDays.respond),
      due: plus(born, serviceDays.resolve),
      ...(i % 5 === 4 ? { result: "Khách đã xác nhận", score: 4 } : {}),
    });
  }
  open.slice(-3).forEach((o, i) => {
    // The warehouse gets a request only after accounting lets the goods out (Q60).
    if (!released(o))
      add({
        ...o,
        release: { state: "Đã duyệt xuất", by: "director", date: o.date },
      });
    const index = o.lines!.findIndex((l) => l.delivered < quantity(l));
    doc(
      "stockout",
      idFor("XK-", i + 1),
      "Yêu cầu xuất kho " + o.id,
      {
        status: i === 2 ? "Đã chuẩn bị" : "Chờ xử lý",
        items: [{ index, qty: 1, value: 0, condition: "Còn bán được" }],
      },
      o,
    );
  });
  list(db, "product")
    .filter((p) => p.nature === "Hàng hóa")
    .slice(6, 10)
    .forEach((p, i) =>
      doc("purchase", idFor("YM-", i + 1), "Yêu cầu mua " + p.id, {
        status: ["Chờ duyệt", "Chờ duyệt", "Đã duyệt", "Đã đặt"][i],
        parts: [{ sku: p.id, qty: 10 + i * 5 }],
        note: "Bổ sung tồn dưới mức",
      }),
    );
  for (let i = 0; i < 24; i++)
    doc("lead", idFor("TN-", i + 1), "Khách tiềm năng " + (i + 1), {
      status: ["Mới", "Đang liên hệ", "Đủ điều kiện", "Không phù hợp"][i % 4],
      rep: reps[i % 4],
      phone: "0900 000 " + String(100 + i),
      email: "tiemnang" + (i + 1) + "@example.test",
      org: "Đơn vị mẫu " + (i + 1),
      job: ["Chủ nhà", "Kỹ sư", "Mua hàng"][i % 3],
      source: ["Zalo", "Website", "Giới thiệu"][i % 3],
      city: clients[i % clients.length].city,
      note: ["Cửa trượt", "Vách mặt dựng", "Cửa mở quay"][i % 3],
    });
  for (let i = 0; i < 30; i++) {
    const c = clients[i % clients.length];
    doc("note", idFor("GC-", i + 1), "Ghi chú " + c.id, {
      target: c.id,
      rep: c.rep,
      date: plus(today, -i),
      note: [
        "Khách muốn hẹn khảo sát buổi sáng.",
        "Cần gửi thêm mẫu màu.",
        "Ưu tiên giao trong tuần.",
      ][i % 3],
      pinned: i % 10 === 0,
    });
  }
}
