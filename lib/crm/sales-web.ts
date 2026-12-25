// Commands for web intake, sites, incoming lots and dealer ranks. Only
// sales-store calls this. The rules themselves live in lib/web and are shared
// with the server side.
import {
  list,
  rankScopes,
  stockRooms,
  type DB,
  type Kind,
  type Role,
  type Row,
} from "./sales-model";
import { ensure, inventory, plus } from "./sales-calc";
import { reps } from "./presentation";
import type { Command } from "./sales-store";
import {
  eventSchema,
  parseBody,
  sourceHosts,
  type Source,
  type WebEvent,
} from "../web/contract";
import {
  applyDossier,
  formActions,
  mapStage,
  stages,
  type Stage,
} from "../web/rules";
import { receiveLot } from "../web/inbound";
import {
  becameCustomer,
  becameCustomerText,
  canErase,
  erasingText,
  eraseBy,
  followDays,
  intakeOf,
  noContact,
  noContactText,
  openWork,
  samePerson,
  shareLead,
  siteTwins,
  withConsent,
  sourceNames,
} from "./web-view";
import { asLot, incoming, nextLotState, openLot } from "./lots";
import {
  closingRanks,
  dealerGroup,
  defaultTiers,
  isDealer,
  monthlyNotice,
  openPeriod,
  profileOf,
} from "./dealers";

export const webKinds: Kind[] = [
  "site",
  "dossier",
  "request",
  "event",
  "lot",
  "closing",
  "notice",
];
// Extra steps on records that already exist elsewhere.
export const webActions = [
  "link",
  "consent",
  "followup",
  "enroll",
  "keep",
  "erase",
  "forget",
];
export type WebContext = {
  db: DB;
  role: Exclude<Role, "dealer">;
  day: string;
  now: string;
  command: Command;
  created: boolean;
  row: Row;
  put: (row: Row) => void;
  own: (id: string | undefined, kind: Kind) => Row;
  next: (kind: Kind) => string;
  scrub: (ids: string[]) => void;
};
type Outcome = {
  result: NonNullable<Row["event"]>["result"];
  code?: string;
  target?: string;
};
const blank = (x: WebContext, kind: Kind, id: string, name: string): Row => ({
  kind,
  id,
  name,
  rep: "",
  status: "",
  date: x.day,
  active: true,
  creator: x.role,
});

// The follow-up a form asks for. Nothing is sent; it is work for a person.
export function followUp(r: Row): Partial<Row> | undefined {
  const w = r.web;
  if (!w) return undefined;
  if (w.form === "sample_box")
    return { name: formActions.sample_box, group: "Cuộc gọi" };
  if (w.form === "showroom" && w.visit)
    return {
      name: formActions.showroom,
      group: "Lịch hẹn",
      date: w.visit.date,
      time: w.visit.slot === "morning" ? "09:00" : "14:00",
      location: "Showroom",
      attendees: w.visit.people + " khách",
    };
  if (w.form === "drawing_consult")
    return {
      name: formActions.drawing_consult,
      group: "Nhiệm vụ",
      note: w.file
        ? "Bản vẽ " +
          w.file.ref +
          ", hết hạn " +
          w.file.expires.slice(0, 10).split("-").reverse().join("/")
        : undefined,
    };
  return undefined;
}
function addFollowUp(x: WebContext, lead: Row) {
  const work = followUp(lead);
  if (!work || noContact(lead)) return;
  x.put({
    ...blank(x, "activity", x.next("activity"), work.name!),
    ...work,
    date: work.date && work.date > x.day ? work.date : x.day,
    target: lead.id,
    rep: lead.rep,
    status: "Cần làm",
    priority: 1,
  });
}

function submitLead(
  x: WebContext,
  e: Extract<WebEvent, { type: "lead.submitted" }>,
  source: Source,
): Outcome {
  const { db } = x,
    d = e.data;
  const known = list(db, "lead").find(
    (r) => r.web?.source === source && r.web.submission === d.submission_id,
  );
  if (known) return { result: "Trùng", target: known.id };
  const rep = shareLead(db, d.province);
  const lead: Row = {
    ...blank(x, "lead", x.next("lead"), d.name),
    status: "Mới",
    rep: rep ?? "",
    phone: d.phone,
    email: d.email,
    city: d.province,
    note: d.message,
    source: "Web " + sourceNames[source],
    external: d.submission_id,
    web: {
      source,
      submission: d.submission_id,
      form: d.form,
      received: x.now,
      party: d.party,
      topic: d.topic,
      building: d.building_type,
      door: d.door_interest,
      systems: d.systems,
      bestTime: d.best_time,
      visit: d.visit_date
        ? { date: d.visit_date, slot: d.visit_slot!, people: d.visitors! }
        : undefined,
      project: d.project_name,
      area: d.est_area_m2,
      file: d.file_ref && {
        ref: d.file_ref.ref,
        type: d.file_ref.type,
        expires: d.file_ref.expires_at,
      },
      page: d.page,
      campaign: d.utm_campaign,
    },
    consents: [
      {
        purpose: d.consent.purpose,
        granted: d.consent.granted,
        at: d.consent.at,
        notice: d.consent.notice_id,
      },
    ],
  };
  x.put(lead);
  addFollowUp(x, lead);
  // A partner form also waits in the dealer queue.
  if (d.form === "footer" && d.party === "dealer")
    x.put({
      ...blank(x, "request", x.next("request"), d.name),
      status: "Chờ xét",
      phone: d.phone,
      email: d.email,
      city: d.province,
      note: d.message,
      target: lead.id,
      inlet: { source, ref: d.submission_id, received: x.now },
      consents: lead.consents,
    });
  return { result: "Đã nhận", target: lead.id };
}
function requestDealer(
  x: WebContext,
  e: Extract<WebEvent, { type: "dealer.requested" }>,
  source: Source,
): Outcome {
  const d = e.data;
  const known = list(x.db, "request").find(
    // A form in the queue carries its own number, which may be the same one.
    (r) =>
      !r.target && r.inlet?.source === source && r.inlet.ref === d.request_id,
  );
  if (known) return { result: "Trùng", target: known.id };
  const row: Row = {
    ...blank(x, "request", x.next("request"), d.company_name),
    status: "Chờ xét",
    receiver: d.contact_name,
    phone: d.phone,
    email: d.email,
    note: d.note,
    inlet: {
      source,
      ref: d.request_id,
      received: x.now,
      sale: d.sale_email,
    },
    consents: [
      {
        purpose: d.consent.purpose,
        granted: d.consent.granted,
        at: d.consent.at,
        notice: d.consent.notice_id,
      },
    ],
  };
  x.put(row);
  return { result: "Đã nhận", target: row.id };
}
export const accountOf = (db: DB, source: string, ref: string) =>
  list(db, "customer").find((c) =>
    c.dealer?.accounts.some((a) => a.source === source && a.ref === ref),
  );
function upsertDossier(
  x: WebContext,
  e: Extract<WebEvent, { type: "dossier.upserted" }>,
  source: Source,
): Outcome {
  const { db } = x,
    d = e.data,
    known = list(db, "dossier").find(
      (r) => r.dossier!.source === source && r.dossier!.code === d.dossier_code,
    ),
    old = known?.dossier;
  if (applyDossier(old, d) === "late")
    // The same revision again is how a waiting dossier is processed once more.
    if (!(known?.status === "Chờ đối chiếu" && old?.revision === d.revision))
      return { result: "Đến muộn", target: known!.id };
  const stage =
      mapStage(
        d.stage,
        (intakeOf(db).stages[source] ?? {}) as Record<string, Stage>,
      ) ?? "",
    dealer = accountOf(db, source, d.dealer_ref);
  const row: Row = {
    ...(known ?? blank(x, "dossier", x.next("dossier"), d.dossier_code)),
    name: d.project_name ?? known?.name ?? d.dossier_code,
    city: d.province ?? known?.city,
    brand: d.brand ?? known?.brand,
    // Another account on the web is another dealer until a person says otherwise.
    customer:
      dealer?.id ??
      (old?.dealer === d.dealer_ref ? known?.customer : undefined),
    rep: dealer?.rep ?? (old?.dealer === d.dealer_ref ? known!.rep : ""),
    status: dealer && stage ? "Đã gắn" : "Chờ đối chiếu",
    dossier: {
      source,
      code: d.dossier_code,
      dealer: d.dealer_ref,
      stage,
      raw: d.stage,
      revision: d.revision,
      since: old && old.raw === d.stage ? old.since : d.updated_at,
      updated: d.updated_at,
      url: d.dossier_url,
      value: d.est_value_vnd,
      groups: d.product_groups ?? old?.groups ?? [],
      deliverables: d.deliverables ?? old?.deliverables ?? [],
      approach: d.approach ?? old?.approach,
      pending: d.pending_approvals ?? 0,
    },
  };
  x.put(row);
  if (row.status === "Đã gắn") clearWaiting(x, [row.id]);
  return row.status === "Đã gắn"
    ? { result: "Đã nhận", target: row.id }
    : {
        result: "Chờ đối chiếu",
        code: dealer ? "unknown_stage" : "unknown_dealer",
        target: row.id,
      };
}
function changeConsent(
  x: WebContext,
  e: Extract<WebEvent, { type: "consent.changed" }>,
  source: Source,
): Outcome {
  const { db } = x,
    d = e.data;
  const row = d.submission_id
    ? list(db, "lead").find(
        (r) => r.web?.source === source && r.web.submission === d.submission_id,
      )
    : accountOf(db, source, d.dealer_ref!);
  if (!row) return { result: "Lỗi", code: "unknown_subject" };
  // A refusal holds wherever this person is on file; a yes only where it was given.
  for (const p of [row, ...(d.granted ? [] : samePerson(db, row))])
    x.put(
      withConsent(p, {
        purpose: d.purpose,
        granted: d.granted,
        at: e.occurred_at,
        notice: "Web " + sourceNames[source],
      }),
    );
  return { result: "Đã nhận", target: row.id };
}
function handle(x: WebContext, e: WebEvent, source: Source): Outcome {
  if (e.type === "lead.submitted") return submitLead(x, e, source);
  if (e.type === "dealer.requested") return requestDealer(x, e, source);
  if (e.type === "dossier.upserted") return upsertDossier(x, e, source);
  return changeConsent(x, e, source);
}
function receiveEvent(x: WebContext) {
  const r = x.row,
    given = x.command.data?.event;
  ensure(given, "Thiếu sự kiện.");
  const source = given.source;
  let body: unknown;
  try {
    body = parseBody(given.body);
  } catch {}
  const parsed = eventSchema.safeParse(body),
    e = parsed.success ? parsed.data : undefined;
  const bad =
    !e ||
    (e.type === "dossier.upserted" &&
      !sourceHosts[source].includes(new URL(e.data.dossier_url).hostname));
  r.name = e ? e.type : "Không đọc được";
  r.event = {
    source,
    uuid: bad ? "" : e.event_id,
    type: bad ? "" : e.type,
    occurred: bad ? x.now : e.occurred_at,
    received: x.now,
    result: "Lỗi",
    code: "invalid_event",
    // Rejected content may hold personal data, so it is not kept.
    body: bad ? "" : given.body,
  };
  if (bad) return;
  const same = list(x.db, "event").find(
    (o) =>
      o.id !== r.id &&
      o.event?.source === source &&
      o.event.uuid === e.event_id &&
      o.event.code !== "conflict",
  );
  if (same) {
    const equal = same.event!.body === given.body;
    r.event = {
      ...r.event,
      result: equal ? "Trùng" : "Lỗi",
      code: equal ? "" : "conflict",
      body: "",
    };
    r.target = same.target;
    return;
  }
  settle(r, handle(x, e, source));
}
function settle(r: Row, o: Outcome) {
  r.event = { ...r.event!, result: o.result, code: o.code ?? "" };
  r.target = o.target ?? r.target;
}
// Waiting events of these dossiers are done once the dossiers are.
function clearWaiting(x: WebContext, dossiers: string[]) {
  for (const w of list(x.db, "event"))
    if (
      w.event!.result === "Chờ đối chiếu" &&
      dossiers.includes(w.target ?? "")
    )
      x.put({ ...w, event: { ...w.event!, result: "Đã nhận", code: "" } });
}
function giveAccount(x: WebContext, client: Row, source: Source, ref: string) {
  const { db } = x,
    holder = accountOf(db, source, ref);
  ensure(
    !holder || holder.id === client.id,
    "Tài khoản web này đã gắn với khách khác.",
  );
  if (!holder) {
    const profile = profileOf(client);
    x.put({
      ...client,
      dealer: { ...profile, accounts: [...profile.accounts, { source, ref }] },
    });
  }
  const waiting = list(db, "dossier").filter(
    (d) => d.dossier!.source === source && d.dossier!.dealer === ref,
  );
  for (const d of waiting) {
    const found = {
      customer: client.id,
      rep: client.rep,
      status: d.dossier!.stage ? "Đã gắn" : "Chờ đối chiếu",
    };
    // The record in hand is saved once, by the caller.
    if (d.id === x.row.id) Object.assign(x.row, found);
    else x.put({ ...d, ...found });
  }
  clearWaiting(
    x,
    waiting.filter((d) => d.dossier!.stage).map((d) => d.id),
  );
}

export function web(x: WebContext) {
  const { db, role, day, now, command: c, row: r, put, own } = x;
  const a = c.action,
    data = c.data ?? {},
    reason = c.reason?.trim() ?? "",
    kind = r.kind,
    leader = role !== "sale";
  const requireReason = () => ensure(reason, "Cần nhập lý do.");
  const lead = () => ensure(leader, "Chỉ quản lý được xử lý.");
  const boss = () => ensure(role === "director", "Chỉ Giám đốc được duyệt.");
  const wrong = (): never => {
    throw Error("Thao tác không hợp lệ.");
  };

  // Links between records. Each one is a person's choice, never automatic.
  if (a === "link") {
    if (kind === "lead") {
      ensure(r.status !== "Đã chuyển", "Tiềm năng đã chuyển đổi.");
      if (data.customer) {
        const client = own(data.customer, "customer");
        ensure(client.active, "Khách hàng đã ngừng theo dõi.");
        // The person already has someone looking after them.
        if (client.rep !== r.rep) {
          r.rep = client.rep;
          for (const work of openWork(db, r)) put({ ...work, rep: r.rep });
        }
      }
      r.customer = data.customer || undefined;
      r.reason = reason;
      return;
    }
    ensure(["dossier", "deal", "order"].includes(kind), "Không gắn được.");
    if (Object.hasOwn(data, "site"))
      r.site = data.site ? own(data.site, "site").id : undefined;
    if (kind === "dossier" && Object.hasOwn(data, "deal"))
      r.deal = data.deal ? own(data.deal, "deal").id : undefined;
    return;
  }
  if (a === "consent") {
    const added = data.consents?.[0];
    ensure(
      ["lead", "customer"].includes(kind) && added,
      "Chọn mục đích đồng ý.",
    );
    requireReason();
    // History only grows, and an entry by hand comes just after the last one.
    const entry = (p: Row) => {
      const before = (p.consents ?? [])
        .filter((c) => c.purpose === added.purpose)
        .map((c) => Date.parse(c.at) + 1);
      return withConsent(p, {
        ...added,
        at: new Date(Math.max(Date.parse(now), ...before)).toISOString(),
        notice: reason,
      });
    };
    r.consents = entry(r).consents;
    // A refusal holds wherever this person is on file.
    for (const p of added.granted ? [] : samePerson(db, r)) put(entry(p));
    return;
  }
  if (a === "followup") {
    ensure(kind === "lead" && followUp(r), "Biểu mẫu này không có việc mẫu.");
    ensure(!noContact(r), noContactText);
    ensure(r.rep, "Phân công người phụ trách trước.");
    ensure(
      !list(db, "activity").some(
        (w) => w.target === r.id && w.name === followUp(r)!.name,
      ),
      "Đã tạo việc này.",
    );
    addFollowUp(x, r);
    return;
  }
  if (a === "enroll") {
    lead();
    ensure(isDealer(r) && data.dealer, "Chỉ dành cho khách nhóm Đại lý.");
    r.dealer = { ...data.dealer, accounts: profileOf(r).accounts };
    return;
  }
  if (a === "keep") {
    ensure(
      kind === "product" && r.nature === "Hàng hóa",
      "Chỉ chọn mã hàng hóa.",
    );
    r.keep = !r.keep;
    return;
  }
  if (a === "erase") {
    ensure(kind === "lead" && r.active, "Chỉ dành cho khách tiềm năng.");
    ensure(!becameCustomer(db, r), becameCustomerText);
    requireReason();
    r.erase = { asked: day, due: eraseBy(db, day) };
    r.reason = reason;
    return;
  }
  if (a === "forget") {
    ensure(kind === "lead" && r.active, "Chỉ dành cho khách tiềm năng.");
    lead();
    ensure(canErase(db, r), "Khách đã có đơn, phải giữ chứng từ.");
    ensure(!becameCustomer(db, r), becameCustomerText);
    // Papers keep their code; everything that names the person goes.
    const cleared: Row = {
      ...r,
      name: "Khách đã xóa dữ liệu",
      phone: "",
      zalo: "",
      email: "",
      org: "",
      job: "",
      note: "",
      external: "",
      reason: "",
      salute: undefined,
      position: undefined,
      taxId: undefined,
      party: undefined,
      campaign: undefined,
      building: undefined,
      system: undefined,
      size: undefined,
      budget: undefined,
      timing: undefined,
      extra: undefined,
      active: false,
      erase: undefined,
      web: r.web && {
        source: r.web.source,
        submission: "da-xoa-" + r.id,
        form: r.web.form,
        received: r.web.received,
        responded: r.web.responded,
      },
    };
    for (const key of Object.keys(r)) Reflect.deleteProperty(r, key);
    Object.assign(r, cleared);
    const linked = [
      ...list(db, "event").filter((w) => w.target === r.id),
      ...list(db, "request").filter((w) => w.target === r.id),
      ...list(db, "activity").filter((w) => w.target === r.id),
      ...list(db, "note").filter((w) => w.target === r.id),
    ];
    for (const w of linked)
      put({
        ...w,
        ...(w.kind === "event"
          ? { event: { ...w.event!, body: "" } }
          : w.kind === "note"
            ? { note: "Đã xóa dữ liệu" }
            : w.kind === "request"
              ? {
                  name: "Khách đã xóa dữ liệu",
                  phone: "",
                  email: "",
                  receiver: "",
                  note: "",
                }
              : { note: "", result: w.result && "Đã xóa dữ liệu" }),
      });
    x.scrub([r.id, ...linked.map((w) => w.id)]);
    return;
  }

  if (kind === "event") {
    lead();
    if (a === "save") {
      ensure(x.created, "Không sửa sự kiện đã nhận.");
      return receiveEvent(x);
    }
    ensure(a === "replay", "Thao tác không hợp lệ.");
    ensure(
      ["Lỗi", "Chờ đối chiếu"].includes(r.event!.result) && r.event!.body,
      "Sự kiện này không xử lý lại được. Web cần gửi lại.",
    );
    settle(
      r,
      handle(x, eventSchema.parse(parseBody(r.event!.body)), r.event!.source),
    );
    return;
  }

  if (kind === "request") {
    lead();
    ensure(r.status === "Chờ xét", "Yêu cầu đã xử lý.");
    // The form behind it is answered by this decision, whichever it is.
    const answer = (more: Partial<Row>) => {
      const form = db[r.target ?? ""];
      if (form?.kind !== "lead" || !form.active) return;
      const open = form.status === "Đã chuyển" ? {} : more;
      put({
        ...form,
        ...open,
        web: form.web && { ...form.web, responded: form.web.responded ?? now },
      });
    };
    if (a === "reject") {
      requireReason();
      answer({});
      r.status = "Từ chối";
      r.reason = reason;
      r.handled = day;
      return;
    }
    ensure(a === "approve", "Thao tác không hợp lệ.");
    ensure(!db[r.target ?? ""]?.erase, erasingText);
    let client: Row;
    if (data.customer) {
      const old = own(data.customer, "customer");
      client = { ...old, group: dealerGroup };
    } else {
      ensure(data.rep && reps.includes(data.rep), "Chọn người phụ trách.");
      client = {
        ...blank(x, "customer", x.next("customer"), r.name),
        rep: data.rep,
        group: dealerGroup,
        city: data.city || r.city,
        phone: r.phone,
        email: r.email,
        source: "Web " + sourceNames[r.inlet!.source],
        contact: r.receiver,
      };
    }
    client.dealer = profileOf(client);
    client.consents = [...(client.consents ?? []), ...(r.consents ?? [])];
    put(client);
    if (data.external)
      giveAccount(x, db[client.id], r.inlet!.source, data.external);
    answer({
      status: "Đã chuyển",
      customer: client.id,
      rep: client.rep,
      handled: day,
    });
    r.customer = client.id;
    r.status = "Đã nhận làm đại lý";
    r.handled = day;
    return;
  }

  if (kind === "dossier") {
    lead();
    if (a === "approve") {
      const client = own(data.customer, "customer");
      ensure(isDealer(client), "Chọn khách nhóm Đại lý.");
      giveAccount(x, client, r.dossier!.source, r.dossier!.dealer);
      return;
    }
    ensure(a === "advance" && !r.dossier!.stage, "Thao tác không hợp lệ.");
    const stage = data.status ?? "",
      { source, raw } = r.dossier!;
    ensure(
      stages.some((s) => s.id === stage),
      "Chọn giai đoạn chuẩn.",
    );
    // Remember the answer, so the same value is understood next time.
    const rules = intakeOf(db);
    put({
      ...db.settings,
      intake: {
        ...rules,
        stages: {
          ...rules.stages,
          [source]: { ...rules.stages[source], [raw]: stage },
        },
      },
    });
    const alike = list(db, "dossier").filter(
      (d) =>
        d.dossier!.source === source &&
        d.dossier!.raw === raw &&
        !d.dossier!.stage,
    );
    for (const d of alike) {
      const found = {
        status: d.customer ? "Đã gắn" : "Chờ đối chiếu",
        dossier: { ...d.dossier!, stage },
      };
      if (d.id === r.id) Object.assign(r, found);
      else put({ ...d, ...found });
    }
    clearWaiting(
      x,
      alike.filter((d) => d.customer).map((d) => d.id),
    );
    return;
  }

  if (kind === "site") {
    if (a === "save") {
      for (const key of "name group city address customer brand points eta note rep".split(
        " ",
      ))
        if (Object.hasOwn(data, key))
          Object.assign(r, { [key]: Reflect.get(data, key) });
      ensure(r.city, "Chọn tỉnh, thành.");
      if (r.customer) own(r.customer, "customer");
      if (role === "sale") r.rep = reps[0];
      ensure(reps.includes(r.rep), "Chọn nhân viên phụ trách.");
      const old = r.project;
      const term = old ?? { from: day, until: plus(day, followDays) };
      r.project = {
        investor: "",
        ownerPhone: "",
        architect: "",
        contractor: "",
        dealer: "",
        ...old,
        ...data.project,
        // Neither the term nor the manager's answer is changed by editing.
        from: term.from,
        until: term.until,
        verdict: old?.verdict,
      };
      if (r.project.dealer)
        ensure(
          isDealer(own(r.project.dealer, "customer")),
          "Chọn khách nhóm Đại lý.",
        );
      r.status ||= "Đang theo dõi";
      return;
    }
    if (a === "extend") {
      ensure(r.status === "Đang theo dõi", "Công trình không còn theo dõi.");
      ensure(
        c.date && c.date > day && c.date <= plus(day, 365),
        "Chọn hạn mới trong vòng 1 năm.",
      );
      requireReason();
      r.project = { ...r.project!, until: c.date };
      return;
    }
    if (a === "settle") {
      lead();
      requireReason();
      const other = own(data.target, "site");
      ensure(
        siteTwins(db, r, role).some((t) => t.id === other.id),
        "Hai công trình này không có dấu hiệu trùng.",
      );
      r.project = { ...r.project!, verdict: { keep: true, reason, date: day } };
      r.status = "Đang theo dõi";
      put({
        ...other,
        status: "Dừng theo dõi",
        project: {
          ...other.project!,
          verdict: { keep: false, reason, date: day },
        },
      });
      return;
    }
    if (a === "toggle") {
      requireReason();
      ensure(
        !r.project!.verdict || r.project!.verdict.keep || leader,
        "QLKD đã quyết định. Liên hệ quản lý để xem lại.",
      );
      r.status =
        r.status === "Đang theo dõi" ? "Dừng theo dõi" : "Đang theo dõi";
      r.reason = reason;
      return;
    }
    return wrong();
  }

  if (kind === "lot") {
    lead();
    if (a === "save") {
      ensure(
        x.created ||
          (r.status === "Đã đặt" && !r.cargo?.some((l) => l.received)),
        "Lô đã chuyển đi. Chỉ đổi ngày về hoặc nhập kho.",
      );
      for (const key of "name org warehouse date eta note cargo".split(" "))
        if (Object.hasOwn(data, key))
          Object.assign(r, { [key]: Reflect.get(data, key) });
      if (x.created && data.target) {
        const need = own(data.target, "purchase");
        ensure(
          need.status === "Đã duyệt" && !need.target,
          "Yêu cầu mua chưa duyệt hoặc đã có lô.",
        );
        r.target = need.id;
        r.cargo ??= need.parts!.map((p) => ({ ...p, received: 0 }));
        put({ ...need, status: "Đã đặt", target: r.id });
      }
      // The request is closed by this one lot, so the lot has to cover it.
      for (const p of db[r.target ?? ""]?.parts ?? [])
        ensure(
          (r.cargo?.find((l) => l.sku === p.sku)?.qty ?? 0) >= p.qty,
          "Lô theo " +
            r.target +
            " cần đủ " +
            p.sku +
            ", ít nhất " +
            p.qty +
            ".",
        );
      ensure(r.org, "Nhập nhà cung cấp.");
      ensure(stockRooms.includes(r.warehouse ?? ""), "Chọn kho nhận.");
      ensure(r.eta && r.eta >= r.date, "Ngày về phải từ ngày đặt.");
      ensure(
        r.cargo?.length &&
          r.cargo.every((l) => db[l.sku]?.nature === "Hàng hóa") &&
          new Set(r.cargo.map((l) => l.sku)).size === r.cargo.length,
        "Chọn các mã hàng hóa khác nhau.",
      );
      r.status = "Đã đặt";
      return;
    }
    ensure(openLot(r), "Lô đã đóng.");
    if (a === "advance") {
      const next = nextLotState(r);
      ensure(next && data.status === next, "Không chuyển được trạng thái.");
      r.status = next;
      return;
    }
    if (a === "receive") {
      const line = r.cargo?.[c.index ?? -1];
      ensure(line && c.qty && c.qty > 0, "Nhập số lượng đã về.");
      ensure(
        c.qty <= line.qty - line.received || reason,
        "Số nhập vượt số còn lại của lô. Cần nhập lý do.",
      );
      const stock = inventory(db)(line.sku, r.warehouse);
      const done = receiveLot(
        asLot(r),
        line.sku,
        c.qty,
        { physical: stock.actual, reserved: stock.held },
        incoming(db).holds,
        reason,
      );
      // The stock ledger carries the goods; holds follow from it.
      put({
        ...blank(x, "movement", x.next("movement"), "Nhập lô " + r.id),
        sku: line.sku,
        warehouse: r.warehouse,
        qty: c.qty,
        note: "Nhập từ lô " + r.id + (reason ? ". " + reason : ""),
      });
      r.cargo = done.lot.lines;
      r.status = done.lot.status;
      const need = db[r.target ?? ""];
      if (r.status === "Đã nhập đủ" && need?.status === "Đã đặt")
        put({ ...need, status: "Đã nhận" });
      return;
    }
    if (a === "reschedule") {
      requireReason();
      ensure(c.date && c.date !== r.eta, "Chọn ngày về khác ngày cũ.");
      ensure(c.date >= day, "Ngày về mới phải từ hôm nay.");
      const orders = incoming(db).affected(r.id);
      r.etas = [
        ...(r.etas ?? []),
        { at: day, from: r.eta!, to: c.date, reason },
      ];
      r.eta = c.date;
      for (const id of orders) {
        const o = db[id],
          name = "Báo khách ngày hàng về mới · " + id;
        // Moved again before the customer was told: one call, with the last date.
        const waiting = list(db, "activity").find(
          (w) =>
            w.order === id &&
            w.name === name &&
            w.status !== "Hoàn thành" &&
            w.note?.startsWith("Lô " + r.id + " "),
        );
        put({
          ...(waiting ?? blank(x, "activity", x.next("activity"), name)),
          group: "Cuộc gọi",
          status: "Cần làm",
          priority: 1,
          customer: o.customer,
          order: id,
          rep: o.rep,
          note:
            "Lô " +
            r.id +
            " dự kiến về " +
            c.date.split("-").reverse().join("/"),
        });
      }
      return;
    }
    if (a === "cancel") {
      requireReason();
      ensure(!r.cargo!.some((l) => l.received), "Lô đã nhập một phần.");
      r.status = "Hủy";
      r.reason = reason;
      const need = db[r.target ?? ""];
      if (need) put({ ...need, status: "Đã duyệt", target: undefined });
      return;
    }
    return wrong();
  }

  if (kind === "closing") {
    boss();
    ensure(a === "save" && x.created, "Kỳ đã chốt không sửa được.");
    const until = openPeriod(db, day);
    ensure(
      until && c.id === "KC-" + until.slice(0, 7),
      "Kỳ này đã chốt hoặc chưa kết thúc.",
    );
    const plan = closingRanks(db, until, day);
    Object.assign(r, {
      name: "Chốt hạng " + until.slice(5, 7) + "/" + until.slice(0, 4),
      status: "Đã chốt",
      until,
      levels: plan.levels,
      ranks: plan.ranks,
      approver: role,
    });
    return;
  }

  // Monthly notices: drafted, approved and exported here, never sent.
  lead();
  const client = own(r.customer ?? data.customer, "customer"),
    allowed = monthlyNotice(db, client, day);
  if (a === "save") {
    ensure(r.status !== "Đã xuất", "Thông báo đã xuất.");
    ensure(allowed.eligible, allowed.eligible ? "" : allowed.reason);
    r.customer = client.id;
    r.rep = client.rep;
    r.name = "Thông báo hạng " + day.slice(5, 7) + "/" + day.slice(0, 4);
    r.series = day.slice(0, 7);
    r.note = data.note || (x.created ? allowed.text : r.note);
    r.status = "Nháp";
    r.approver = undefined;
    return;
  }
  if (a === "approve" || a === "issue") {
    ensure(
      r.status === (a === "approve" ? "Nháp" : "Đã duyệt"),
      "Trạng thái thông báo không cho thao tác này.",
    );
    // Consent may have been withdrawn since the draft.
    ensure(allowed.eligible, allowed.eligible ? "" : allowed.reason);
    r.status = a === "approve" ? "Đã duyệt" : "Đã xuất";
    if (a === "approve") r.approver = role;
    else r.handled = day;
    return;
  }
  wrong();
}

// Levels of a closed period stay as they were; new ones start later.
export function checkTiers(db: DB, before: Row, next: Row) {
  const old = (before.tiers ?? defaultTiers).history,
    last = list(db, "closing")
      .map((c) => c.until!)
      .sort()
      .at(-1);
  ensure(
    next.tiers!.scope === rankScopes[1],
    "Hạng đại lý xét tách theo từng thương hiệu.",
  );
  const now = next.tiers!.history;
  ensure(
    new Set(now.map((p) => p.from)).size === now.length,
    "Mỗi ngày hiệu lực chỉ có một mức.",
  );
  ensure(
    old.every((p) =>
      now.some(
        (q) => q.from === p.from && String(q.levels) === String(p.levels),
      ),
    ),
    "Mức đã lưu không sửa được. Hãy thêm mức mới có ngày hiệu lực.",
  );
  ensure(
    now.every(
      (q) =>
        q.levels[0] > 0 &&
        q.levels[0] < q.levels[1] &&
        q.levels[1] < q.levels[2],
    ),
    "Mức Bạc, Vàng, Bạch kim phải tăng dần.",
  );
  ensure(
    now.every(
      (q) => !last || q.from > last || old.some((p) => p.from === q.from),
    ),
    "Ngày hiệu lực phải sau kỳ đã chốt gần nhất.",
  );
}
