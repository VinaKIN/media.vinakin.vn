// Assumed web leads, dealer dossiers, sites and lots. Deterministic, and none of
// them moves a phase 1 figure: no order, activity, movement or amount is added,
// and existing deals only gain a link.
import {
  entity,
  idFor,
  list,
  warehouses,
  type DB,
  type Row,
} from "./sales-model";
import { localDay, plus } from "./sales-calc";
import { seed } from "./sales-seed";
import { reps } from "./presentation";
import { closingRanks, dealersOf, profileOf } from "./dealers";
import { defaultIntake, siteKinds, siteSteps, sourceNames } from "./web-view";
import type { Source, forms } from "../web/contract";
import { responseDeadline, stages } from "../web/rules";

type Add = (x: Partial<Row> & Pick<Row, "id" | "kind" | "name">) => Row;
const uuid = (n: number) =>
  "0b7c1f5e-6c1d-4a53-9d0e-" + n.toString(16).padStart(12, "0");
const hour = 3_600_000;
const formsOf: Record<Source, (typeof forms)[number][]> = {
  gertio: [
    "contact",
    "sample_box",
    "showroom",
    "documents",
    "drawing_consult",
    "footer",
  ],
  romadio: ["advice", "contact", "footer"],
};
const parties = [
  "homeowner",
  "architect",
  "contractor",
  "interior_designer",
  "engineer",
  "homeowner",
  "dealer",
];

// Phase 1 and 1B records first, exactly as they were, then the web records.
export function seedAll(now: string): DB {
  const db = seed(now);
  seedWeb(
    (x) => (db[x.id] = entity.parse({ date: "2026-01-01", ...x })),
    db,
    localDay(now),
    now,
  );
  return db;
}
function seedWeb(add: Add, db: DB, today: string, now: string) {
  const instant = Date.parse(now),
    iso = (ms: number) => new Date(ms).toISOString();
  // A clock time in Vietnam, some days before today.
  const at = (daysAgo: number, h: number, minute = 0) =>
    iso(Date.parse(plus(today, -daysAgo)) + (h - 7) * hour + minute * 60_000);
  let events = 0;
  const event = (
    source: Source,
    type: string,
    when: string,
    target: string | undefined,
    x: Partial<NonNullable<Row["event"]>> = {},
  ) => {
    events++;
    add({
      kind: "event",
      id: idFor("SK-", events),
      name: type,
      date: when.slice(0, 10),
      target,
      event: {
        source,
        uuid: uuid(events),
        type,
        occurred: when,
        received: when,
        result: "Đã nhận",
        code: "",
        body: "",
        ...x,
      },
    });
  };

  const open = list(db, "deal").filter((d) => d.status === "Đang mở"),
    dealers = dealersOf(db),
    cities = [
      "Hà Nội",
      "Hải Phòng",
      "Đà Nẵng",
      "TP.HCM",
      "Bắc Ninh",
      "Quảng Ninh",
      "Huế",
      "Cần Thơ",
    ];
  // Five people whose phone already belongs to a customer.
  const twins: Record<number, string> = {
    60: "KH-102",
    63: "KH-105",
    71: "KH-107",
    74: "KHM-01",
    77: "KHM-13",
  };
  let contacted = 0,
    plain = 0;
  for (let i = 0; i < 80; i++) {
    const source: Source = i % 5 < 3 ? "gertio" : "romadio",
      kinds = formsOf[source],
      form = kinds[Math.floor(i / 2) % kinds.length],
      deal = i >= 40 && i < 52 ? open[i - 40] : undefined;
    const received =
      i >= 76
        ? iso(instant - [22, 15, 9, 4][i - 76] * 60_000)
        : i >= 70
          ? at([3, 2, 2, 1, 1, 0][i - 70], [10, 9, 15, 11, 16, 9][i - 70], i)
          : at(Math.floor(((79 - i) * 89) / 79), 8 + ((i * 5) % 12), i % 60);
    let status = "Mới";
    if (deal) status = "Đã chuyển";
    else if (i < 70) {
      const j = plain++;
      status =
        j % 6 === 5 || j === 57
          ? "Không phù hợp"
          : contacted++ < 44 && contacted % 2 === 0
            ? "Đủ điều kiện"
            : "Đang liên hệ";
    }
    const city = i === 76 || i === 78 ? undefined : cities[(i * 3) % 8],
      area = reps.filter((r) => defaultIntake.areas[r].includes(city ?? "")),
      rep = deal ? deal.rep : (area[i % Math.max(1, area.length)] ?? ""),
      id = idFor("TN-", 25 + i),
      submission =
        (source === "gertio" ? "GT" : "RM") +
        "-MAU-" +
        String(i + 1).padStart(4, "0"),
      project =
        form === "drawing_consult" ? "Nhà mẫu số " + (i + 1) : undefined,
      day = received.slice(0, 10);
    add({
      kind: "lead",
      id,
      name: "Khách web " + String(i + 1).padStart(2, "0"),
      status,
      rep,
      date: day,
      creator: "manager",
      phone: twins[i] ? db[twins[i]].phone : "0900 000 " + (400 + i),
      email: "khachweb" + (i + 1) + "@example.test",
      city,
      source: "Web " + sourceNames[source],
      external: submission,
      note: [
        "Cần tư vấn cửa trượt cho phòng khách",
        "Xin mẫu màu và độ dày nhôm",
        "Hỏi thời gian giao và lắp đặt",
        "Muốn xem vách kính tại showroom",
      ][i % 4],
      customer: deal?.customer,
      deal: deal?.id,
      handled: deal?.date,
      reason: status === "Không phù hợp" ? "Ngoài khu vực phục vụ" : undefined,
      web: {
        source,
        submission,
        form,
        received,
        responded:
          status === "Mới"
            ? undefined
            : responseDeadline(
                new Date(received),
                5 + ((i * 7) % 45),
              ).toISOString(),
        party: parties[i % parties.length],
        systems:
          source === "romadio"
            ? [["R", "M", "L", "F", "B", "D"][i % 6]]
            : undefined,
        bestTime:
          source === "romadio"
            ? ["any", "morning", "afternoon", "evening"][i % 4]
            : undefined,
        visit:
          form === "showroom"
            ? {
                date: plus(day, 3),
                slot: i % 2 ? "morning" : "afternoon",
                people: 1 + (i % 4),
              }
            : undefined,
        project,
        area: project ? 80 + i * 3 : undefined,
        file: project
          ? {
              ref: "TEP-" + submission,
              type: "pdf",
              expires: iso(Date.parse(received) + 30 * 24 * hour),
            }
          : undefined,
        campaign: ["thu-2026", "cua-truot", undefined][i % 3],
      },
      consents: [
        {
          purpose: form === "drawing_consult" ? "drawing" : "contact",
          granted: true,
          at: received,
          notice: "mau-1",
        },
        ...(i % 8 === 3
          ? [
              {
                purpose: "marketing" as const,
                granted: true,
                at: received,
                notice: "mau-qc-1",
              },
            ]
          : []),
      ],
    });
    event(source, "lead.submitted", received, id);
  }

  // Dealer accounts: three dealers use both websites.
  dealers.forEach((c, i) => {
    const accounts = [
      ...(i < 7
        ? [{ source: "romadio" as const, ref: "rm-dl-" + (101 + i) }]
        : []),
      ...(i < 3 || i > 6
        ? [{ source: "gertio" as const, ref: "gt-dl-" + (201 + i) }]
        : []),
    ];
    const asked = at(80 - i, 9);
    db[c.id] = {
      ...c,
      dealer: { ...profileOf(c), joined: plus("2024-03-01", i * 47), accounts },
      consents: [
        { purpose: "contact", granted: true, at: asked, notice: "mau-dl-1" },
        ...(i % 3 !== 2
          ? [
              {
                purpose: "dealer_notice" as const,
                granted: true,
                at: asked,
                notice: "mau-dl-1",
              },
            ]
          : []),
        // One dealer took the consent back.
        ...(i === 4
          ? [
              {
                purpose: "dealer_notice" as const,
                granted: false,
                at: at(12, 10),
                notice: "Đại lý yêu cầu dừng nhận tin",
              },
            ]
          : []),
      ],
    };
  });
  for (let i = 0; i < 6; i++) {
    const source: Source = i % 2 ? "gertio" : "romadio",
      received = at(i * 4 + 1, 10, i * 7),
      done = i === 4 ? dealers[3] : undefined,
      id = idFor("DK-", i + 1);
    add({
      kind: "request",
      id,
      name: i === 1 ? dealers[7].name : "Đại lý xin mở " + (i + 1),
      status: done ? "Đã nhận làm đại lý" : i === 5 ? "Từ chối" : "Chờ xét",
      date: received.slice(0, 10),
      receiver: "Người đại diện " + (i + 1),
      phone: i === 1 ? dealers[7].phone : "0900 000 " + (490 + i),
      email: "xinmo" + (i + 1) + "@example.test",
      city: cities[i],
      note: "Muốn phân phối cửa trượt trong khu vực.",
      reason: i === 5 ? "Đã có đại lý phụ trách khu vực" : undefined,
      handled: i > 3 ? plus(received.slice(0, 10), 2) : undefined,
      customer: done?.id,
      inlet: {
        source,
        ref: "YC-MAU-" + (i + 1),
        received,
        sale: i % 2 ? undefined : "sale" + (i + 1) + "@example.test",
      },
      consents: [
        { purpose: "contact", granted: true, at: received, notice: "mau-dl-1" },
      ],
    });
    event(source, "dealer.requested", received, id);
  }

  const codes: Record<Source, number> = { gertio: 0, romadio: 0 };
  const linked: Record<number, string> = {
    1: "CH-248",
    4: "CH-242",
    7: "CH-245",
    10: "CH-243",
  };
  for (let i = 0; i < 36; i++) {
    const deal = db[linked[i] ?? ""],
      holder = deal
        ? db[deal.customer!]
        : i === 34
          ? undefined
          : db[dealers[i % dealers.length].id],
      account =
        holder?.dealer?.accounts[
          Math.floor(i / 11) % (holder.dealer.accounts.length || 1)
        ],
      source: Source = account?.source ?? "romadio",
      // Both websites number from 1, so some codes are the same on purpose.
      code = "HS-2026-" + String(++codes[source]).padStart(3, "0"),
      strange = i === 35,
      stage = strange ? "" : stages[i % 13].id,
      raw = strange ? "khao_sat_hien_truong" : stage,
      since = at(deal ? 15 + i : 2 + ((i * 7) % 60), 9, i),
      updated = at(Math.min(2 + ((i * 7) % 60), 1 + (i % 9)), 14, i),
      revision = 1 + (i % 5),
      url =
        source === "romadio"
          ? "https://romadio.com/khu-vuc-dai-ly/ho-so/" + code
          : "https://gertio.com/ho-so/" + code,
      value = i % 6 === 5 ? null : (60 + ((i * 37) % 400)) * 1_000_000,
      ref = account?.ref ?? "rm-dl-999",
      id = idFor("HSW-", i + 1),
      waiting = !holder || strange;
    add({
      kind: "dossier",
      id,
      name: "Hồ sơ mẫu " + String(i + 1).padStart(2, "0"),
      city: holder?.city ?? "Hà Nội",
      brand: source === "romadio" ? "ROMADIO" : "GERTIO",
      customer: holder?.id,
      rep: holder?.rep ?? "",
      deal: deal?.id,
      status: waiting ? "Chờ đối chiếu" : "Đã gắn",
      date: since.slice(0, 10),
      dossier: {
        source,
        code,
        dealer: ref,
        stage,
        raw,
        revision,
        since,
        updated,
        url,
        value,
        groups: [["cua_truot", "vach_kinh", "cua_di"][i % 3]],
        deliverables: i % 2 ? ["drawing", "quote"] : ["quote"],
        approach: i % 3 ? "propose" : "as_submitted",
        pending: i % 7 === 3 ? 1 + (i % 2) : 0,
      },
    });
    event(
      source,
      "dossier.upserted",
      updated,
      id,
      waiting
        ? {
            result: "Chờ đối chiếu",
            code: strange ? "unknown_stage" : "unknown_dealer",
            body: JSON.stringify({
              schema: "1",
              event_id: uuid(events + 1),
              type: "dossier.upserted",
              occurred_at: updated,
              data: {
                dossier_code: code,
                dealer_ref: ref,
                stage: raw,
                est_value_vnd: value,
                updated_at: updated,
                revision,
                dossier_url: url,
                project_name: "Hồ sơ mẫu " + (i + 1),
              },
            }),
          }
        : {},
    );
  }
  for (const [i, target] of ["HSW-005", "HSW-012"].entries())
    event("romadio", "dossier.upserted", at(3 + i, 11), target, {
      source: db[target].dossier!.source,
      result: "Đến muộn",
    });
  for (let i = 0; i < 3; i++)
    event("gertio", "lead.submitted", at(5 + i, 8), idFor("TN-", 85 + i), {
      source: db[idFor("TN-", 85 + i)].web!.source,
      result: "Trùng",
    });
  const lost = at(1, 13);
  event("gertio", "consent.changed", lost, undefined, {
    result: "Lỗi",
    code: "unknown_subject",
    body: JSON.stringify({
      schema: "1",
      event_id: uuid(events + 1),
      type: "consent.changed",
      occurred_at: lost,
      data: {
        submission_id: "GT-MAU-9001",
        purpose: "marketing",
        granted: false,
      },
    }),
  });

  const names = [
    "An Nhiên",
    "An Nhiên Garden",
    "Gió Biển",
    "Gió Biển mới",
    "Sen Hồng",
    "Trúc Lâm Viên",
    "Bình Minh Xanh",
    "Mây Trắng",
    "Đồi Thông",
    "Hoa Nắng",
    "Phố Cổ",
    "Sông Trăng",
    "Hương Quê",
    "Thạch Bích",
    "Ngân Hà",
    "Vườn Tre",
    "Lá Phong",
    "Cát Tường",
    "Suối Mơ",
    "Nắng Mai",
  ];
  names.forEach((name, i) => {
    const pair = Math.floor(i / 2),
      twin = i < 6,
      deal = i < 2 ? undefined : open[i - 2],
      dealer = i % 4 === 1 ? dealers[i % dealers.length] : undefined,
      rep = deal?.rep ?? reps[i % 4],
      from = plus(today, -(10 + ((i * 11) % 100)));
    const id = idFor("CT-", i + 1);
    add({
      kind: "site",
      id,
      // The second pair differs by one word only, in the same province.
      name:
        i === 2
          ? "Biệt thự nghỉ dưỡng Gió Biển"
          : i === 3
            ? "Biệt thự nghỉ dưỡng Gió Biển 2"
            : siteKinds[i % 6] + " " + name,
      rep,
      status: "Đang theo dõi",
      date: from,
      group: i === 3 ? siteKinds[2] : siteKinds[i % 6],
      city: twin ? cities[pair] : cities[(i * 5) % 8],
      address:
        i === 0
          ? "Lô 12, đường Mẫu 3, khu A"
          : i === 1
            ? "lô 12 - Đường mẫu 3 - Khu A"
            : "Số " + (i + 20) + ", đường Mẫu " + (i + 1),
      customer: deal?.customer,
      brand: ["CMECH", "ROMADIO", "GERTIO", "CIVRO", "WINBOSS"][i % 5],
      points: siteSteps[i % 4],
      eta: plus(today, 20 + i * 6),
      note: "Công trình giả định.",
      project: {
        investor: "Chủ đầu tư mẫu " + (i + 1),
        ownerPhone:
          i === 4 || i === 5 ? "0900 000 580" : "0900 000 " + (560 + i),
        architect: i % 3 ? "Kiến trúc sư mẫu " + (1 + (i % 5)) : "",
        contractor: i % 2 ? "Nhà thầu mẫu " + (1 + (i % 4)) : "",
        dealer: dealer?.id ?? "",
        from,
        until: plus(from, 90),
      },
    });
    if (deal) db[deal.id] = { ...db[deal.id], site: id };
  });
  for (const [n, d] of list(db, "dossier").entries())
    if (d.status === "Đã gắn" && n < 24 && n % 3 === 0)
      db[d.id] = {
        ...d,
        // A deal and its dossier belong to the same site.
        site: db[d.deal ?? ""]?.site ?? idFor("CT-", 7 + (n % 14)),
      };

  const lots: [string, number, number, [number, number, number][]][] = [
    ["Đã đặt", -4, 30, []],
    [
      "Đang vận chuyển",
      -40,
      -6,
      [
        [7, 60, 0],
        [11, 40, 0],
      ],
    ],
    ["Về cảng", -30, 6, [[8, 80, 0]]],
    [
      "Thông quan",
      -34,
      3,
      [
        [9, 50, 0],
        [10, 50, 0],
      ],
    ],
    ["Nhập một phần", -45, 2, [[12, 90, 40]]],
    ["Đã nhập đủ", -60, -12, [[13, 70, 70]]],
  ];
  lots.forEach(([status, ordered, eta, cargo], i) => {
    const purchase = i ? undefined : db["YM-004"];
    const id = idFor("LO-", i + 1);
    add({
      kind: "lot",
      id,
      name: "Lô nhập mẫu " + (i + 1),
      org: "Nhà cung cấp mẫu " + (1 + (i % 3)),
      warehouse: warehouses[i % 3 === 2 ? 2 : 0],
      status,
      date: plus(today, ordered),
      eta: plus(today, eta),
      target: purchase?.id,
      cargo:
        purchase?.parts!.map((p) => ({ ...p, received: 0 })) ??
        cargo.map(([n, qty, received]) => ({
          sku: idFor("SP-", n, 2),
          qty,
          received,
        })),
      etas:
        i === 1
          ? [
              {
                at: plus(today, -20),
                from: plus(today, -14),
                to: plus(today, -6),
                reason: "Tàu rời cảng chậm",
              },
            ]
          : undefined,
      note: i > 3 ? "Phần đã nhập nằm trong tồn đầu kỳ." : undefined,
    });
    if (purchase) db[purchase.id] = { ...purchase, target: id };
  });

  // October is closed; November waits for the director.
  const until = "2026-10-31",
    plan = closingRanks(db, until, today);
  add({
    kind: "closing",
    id: "KC-2026-10",
    name: "Chốt hạng 10/2026",
    status: "Đã chốt",
    date: "2026-11-02",
    until,
    levels: plan.levels,
    ranks: plan.ranks,
    creator: "director",
    approver: "director",
  });
}
