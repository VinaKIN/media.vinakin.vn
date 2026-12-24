import {
  brands,
  kinds,
  rights,
  snapshot,
  scope,
  type Action,
  type Command,
  type Position,
  type Snapshot,
  type View,
} from "./model";
export const demoKey = "vk.group.demo.v1";
export const roleKey = "vk.group.position";
const key = (i: number) =>
  "00000000-0000-4000-9000-" + String(i).padStart(12, "0");
export const demoNow = "2026-12-18T08:30:00.000Z";
export function initialDemo(): Snapshot {
  const media = brands.flatMap((brand, i) =>
    kinds.map((kind, j) => ({
      id: key(100 + i * 10 + j),
      brand,
      kind,
      at: "2026-12-01T03:00:00.000Z",
      version: 1,
    })),
  );
  const projects = brands.map((brand, i) => ({
    id: key(i + 1),
    name: [
      "Villa Hồ Tây",
      "Penthouse An Phú",
      "Maison Đà Nẵng",
      "Showroom Tây Hồ",
    ][i],
    address: [
      "Tây Hồ, Hà Nội",
      "Thủ Đức, TP.HCM",
      "Sơn Trà, Đà Nẵng",
      "Xuân La, Hà Nội",
    ][i],
    partner: (["Kiến trúc sư", "Chủ nhà", "Thầu nhôm kính", "Đại lý"] as const)[
      i
    ],
    brand,
    at: "2026-12-01T03:00:00.000Z",
    until: "2026-12-31T03:00:00.000Z",
  }));
  const result: Snapshot = { media, projects, events: [] };
  for (const [i, p] of projects.entries()) {
    const drawing = key(104 + i * 10);
    const push = (position: Position, action: Action) => {
      result.events.push({
        position,
        action,
        project: p.id,
        id: key(300 + result.events.length),
        at: new Date(
          Date.parse("2026-12-18T01:15:00.000Z") +
            result.events.length * 600000,
        ).toISOString(),
      });
    };
    push("dealer", { op: "request", drawing });
    push("dealer", {
      op: "message",
      text:
        i === 0
          ? "Chủ nhà muốn giữ ánh sáng ấm ở phòng khách. Nhờ đội thiết kế so sánh hai màu khung."
          : "Nhờ VinaKIN kiểm tra lại kích thước theo bản vẽ mới.",
      internal: false,
    });
    if (i === 3) continue;
    push("sale", {
      op: "sample",
      finish: i === 0 ? "Champagne" : "Graphite",
      light: "3000K",
      drawing,
    });
    if (i === 1) continue;
    push("manager", { op: "review", accept: true, reason: "" });
    if (i === 0)
      push("manager", {
        op: "message",
        text: "@GiamDoc Mẫu Champagne đã khớp với vật liệu nội thất. Nhờ anh duyệt phương án.",
        internal: true,
      });
    if (i === 2) {
      push("director", { op: "review", accept: true, reason: "" });
      push("director", { op: "quote", amount: 486000000 });
      push("dealer", { op: "order" });
      push("sale", { op: "advance" });
    }
  }
  return result;
}
export function demoView(s: Snapshot, position: Position): View {
  return {
    ...s,
    now: demoNow,
    position,
    rights: rights.filter((r) => scope[r].includes(position)),
    events: s.events.filter(
      (e) =>
        position !== "dealer" ||
        e.action.op !== "message" ||
        !e.action.internal,
    ),
  };
}
export function applyDemo(
  s: Snapshot,
  position: Position,
  c: Command,
  uid: string,
): Snapshot {
  const next = snapshot.parse(s);
  if (c.op === "register") {
    next.projects.unshift({
      id: uid,
      name: c.name,
      address: c.address,
      brand: c.brand,
      partner: c.partner,
      at: demoNow,
      until: new Date(Date.parse(demoNow) + 30 * 86400000).toISOString(),
    });
  } else if (c.op === "publish") {
    next.media.unshift({
      id: c.objectId,
      brand: c.brand,
      kind: c.kind,
      version: c.previous + 1,
      at: demoNow,
    });
  } else {
    next.events.push({
      id: uid,
      project: c.project,
      position,
      action: c.action,
      at: demoNow,
    });
  }
  return snapshot.parse(next);
}
