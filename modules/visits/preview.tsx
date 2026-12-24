import { useSyncExternalStore, useState, type ReactNode } from "react";
import { Route, Camera, MapPin } from "lucide-react";
import { z } from "zod";
import { useSales } from "../../components/crm/useSales";
import { saleValue } from "../../lib/crm/sales-calc";
import { routes } from "../../lib/crm/relations";
import { reps } from "../../lib/crm/presentation";
import { Board } from "./Board";
import { SamplePhoto } from "./VisitDialog";
import {
  command,
  hasOpen,
  monday,
  transition,
  trip,
  type Trip,
  type Fix,
  type Config,
  type Command,
} from "./logic/routes";
import { entries, type Link } from "./logic/summary";
import type { CaptureProps } from "./types";
const key = "vk.crm.demo.tours.v1",
  notice = "vk-tours";
const sample: Fix = { lat: 21, lng: 106, accuracy: 8 };
const config: Config = { radius: 200, accuracy: 60, minimum: 0, skew: 10 };
const data = z.strictObject({
  routes: z.array(trip),
  seen: z.array(z.string()),
  reads: z.array(z.strictObject({ by: z.string(), key: z.string(), at: z.string() })),
});
const sampleId = (i: number) => "00000000-0000-4000-8000-" + String(i).padStart(12, "0");
const sampleNow = (today: string) =>
  today + "T" + new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour12: false }) + "+07:00";
function subscribe(fn: () => void) {
  window.addEventListener(notice, fn);
  window.addEventListener("storage", fn);
  return () => {
    window.removeEventListener(notice, fn);
    window.removeEventListener("storage", fn);
  };
}
function read() {
  try {
    return localStorage.getItem(key);
  } catch {
    return "!";
  }
}
function usePreview() {
  const m = useSales(),
    raw = useSyncExternalStore(subscribe, read, () => null);
  const actor = {
    id: m.role === "director" ? "Giám đốc" : m.role === "manager" ? "QLKD" : reps[0],
    leader: m.leader,
  };
  const clients = m
    .rows("customer")
    .filter((c) => c.active && !c.mergedInto)
    .map((x) => ({ id: x.id, name: x.name, owner: x.rep, city: x.city || "" }));
  const all = [reps[0], "QLKD", "Giám đốc"];
  const seeds = all.flatMap((owner, i): Trip[] => {
    const points = clients.filter((x) => x.owner === reps[i]).slice(0, 3);
    if (!points.length) return [];
    return [
      {
        id: sampleId(i + 1),
        title: ["Thăm đại lý", "Đối chiếu trưng bày", "Khảo sát điểm bán"][i],
        owner,
        creator: owner,
        week: monday(m.today),
        version: 1,
        status: "Đã duyệt",
        summary: "",
        costs: [],
        history: [
          { actor: owner === "QLKD" ? "Giám đốc" : "QLKD", action: "decide", at: m.now, reason: "Tuyến mẫu" },
        ],
        stops: points.map((x, j) => ({
          id: sampleId(i * 10 + j + 10),
          customer: x.id,
          day: m.today,
          time: ["09:00", "11:30", "15:00"][j],
          site: x.name,
          links: [],
          events: [],
          extra: false,
        })),
      },
    ];
  });
  function parse() {
    try {
      return data.parse(raw === null ? { routes: seeds, reads: [], seen: [] } : JSON.parse(raw));
    } catch {
      return null;
    }
  }
  const book = parse();
  const visible = (book?.routes ?? []).filter(
    (r) => m.leader || (r.owner === actor.id && r.stops.every((s) => !!m.db[s.customer])),
  );
  const links = (["deal", "quote", "order"] as const).flatMap((kind) =>
    m
      .rows(kind)
      .filter((o) => o.customer && o.active && o.status !== "Đã hủy")
      .map((o) => ({
        kind,
        id: o.id,
        customer: o.customer!,
        revenue: kind === "order" ? saleValue(o) : 0,
        href: m.href(routes[kind], { view: o.id }),
      })),
  );
  function write() {
    if (!book || read() !== raw) throw Error("Dữ liệu thay đổi. Hãy mở lại tuyến.");
    try {
      localStorage.setItem(key, JSON.stringify(data.parse(book)));
    } catch {
      throw Error("Không thể lưu tuyến trong trình duyệt này.");
    }
    window.dispatchEvent(new Event(notice));
  }
  async function send(input: Command) {
    const perform = () => {
      const c = command.parse(input),
        op = c.op;
      const old = visible.find((x) => x.id === c.route);
      if (!book || (!old && book.routes.some((x) => x.id === c.route))) throw Error("Không có quyền.");
      if (old && book.seen.includes(c.key)) return old;
      const check = (id: string) => {
        if (!clients.some((x) => x.id === id)) throw Error("Khách ngoài phạm vi.");
      };
      if (op.action === "plan") op.points.forEach((x) => check(x.customer));
      if (op.action === "extra") check(op.point.customer);
      if (
        op.action === "link" &&
        (!links.some(
          (l) => l.id === op.record && l.customer === old?.stops.find((x) => x.id === op.stop)?.customer,
        ) ||
          book.routes.some((r) => r.stops.some((s) => s.links.includes(op.record))))
      )
        throw Error("Hồ sơ đã gắn hoặc không cùng khách.");
      const now = sampleNow(m.today);
      const next = transition(
        old,
        c,
        actor,
        now,
        visible.some((r) => r.owner === actor.id && hasOpen(r)),
        { config, ref: sample, duplicate: "photo" in op && op.photo === "duplicate" },
      );
      book.routes = [next, ...book.routes.filter((x) => x.id !== next.id)];
      book.seen.push(c.key);
      write();
      return next;
    };
    return navigator.locks ? navigator.locks.request(key, perform) : perform();
  }
  async function reveal(route: string, event: string, reason: string) {
    const r = visible.find((x) => x.id === route);
    const e = r?.stops.flatMap((x) => x.events).find((x) => x.id === event),
      receipt = r?.costs.find((x) => x.id === event && x.receipt);
    if (!book || !reason || (!e && !receipt)) throw Error("Thiếu bằng chứng");
    book.reads.push({ by: actor.id, key: event, at: m.now });
    write();
    return {
      deviceAt: e?.at ?? m.now,
      offline: !!e?.offline,
      photo: e?.photo || receipt ? "sample" : undefined,
      position:
        e && e.distance !== null
          ? { ...sample, lat: sample.lat + e.distance / 111195, accuracy: e.accuracy ?? 8 }
          : undefined,
    };
  }
  return { m, book, visible, actor, clients, send, links, reveal };
}
function Simulate({ mode, value, onChange }: CaptureProps) {
  const m = useSales(),
    [choice, set] = useState("ok");
  const record = (option: string) => {
    onChange({
      deviceAt: sampleNow(m.today),
      offline: option === "offline",
      photo: option === "refused" ? undefined : option === "duplicate" ? "duplicate" : "sample",
      position:
        mode === "expense" || option === "refused"
          ? undefined
          : {
              ...sample,
              lat: sample.lat + (option === "far" ? 0.01 : 0.00025),
              accuracy: option === "weak" ? 135 : 8,
            },
    });
  };
  return (
    <section className="vt-box vt-stack">
      {mode !== "expense" && (
        <label>
          Tình huống mô phỏng
          <select
            value={choice}
            onChange={(e) => {
              set(e.target.value);
              if (value) record(e.target.value);
            }}
          >
            {Object.entries({
              ok: "Tại điểm hẹn",
              far: "Ngoài phạm vi",
              weak: "GPS yếu",
              refused: "Không cấp quyền",
              offline: "Mất mạng, gửi lại",
              duplicate: "Ảnh trùng",
            }).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      )}
      {value?.photo && <SamplePhoto />}
      {value?.position && (
        <span>
          <MapPin size={15} /> GPS mẫu · Cách {choice === "far" ? "1.112" : "28"} m · Sai số ±
          {value.position.accuracy} m
        </span>
      )}
      {value && !value.photo && <p>Thiếu quyền. Bổ sung lý do để quản lý xem xét.</p>}
      <button type="button" onClick={() => record(choice)}>
        <Camera size={16} />
        {choice === "refused"
          ? "Gửi giải trình"
          : value
            ? "Chụp lại ảnh mẫu"
            : mode === "expense"
              ? "Thêm chứng từ mẫu"
              : "Chụp ảnh & lấy GPS mẫu"}
      </button>
    </section>
  );
}
export function VisitShortcuts({ id }: { id: string }) {
  const { visible, m } = usePreview();
  const rows = entries(visible).filter(({ s }) => s.customer === id || s.links.includes(id));
  if (!rows.length) return null;
  return (
    <details>
      <summary>Đi tuyến · {rows.length}</summary>
      <div className="rel-chips">
        {rows.map(({ r, s }) => (
          <a className="rel-tag" key={s.id} href={m.href("crm-activities", { tour: r.id, vt: "week" })}>
            {r.title} · {s.day.split("-").reverse().join("/")}
          </a>
        ))}
      </div>
    </details>
  );
}
export function VisitPreview() {
  const { m, book, visible, actor, clients, links, send, reveal } = usePreview(),
    p = m.params;
  if (!book) return <p role="alert">Dữ liệu đi tuyến không đọc được. Đã khóa ghi để bảo vệ bản lưu.</p>;
  const old = m.db[p.view];
  const legacy = old?.kind === "activity" && old.group === "Đi tuyến" ? old : undefined;
  const create = (kind: Link["kind"] | "again", s: Trip["stops"][number]) => {
    const deal = m.rows("deal").find((x) => s.links.includes(x.id) && x.status === "Đang mở");
    if (kind === "order")
      return deal
        ? m.href("crm-deals", { view: deal.id, visit: s.id })
        : m.href("crm-deals", { view: "new", from: s.customer, visit: s.id });
    return m.href(kind === "again" ? "crm-activities" : routes[kind], {
      view: "new",
      from: kind === "quote" ? (deal?.id ?? s.customer) : s.customer,
      type: kind === "again" ? "Lịch hẹn" : "",
      visit: s.id,
    });
  };
  return (
    <Board
      demo
      config={config}
      today={m.today}
      routes={visible}
      actor={actor}
      clients={clients}
      links={links}
      send={send}
      reveal={reveal}
      CapturePanel={Simulate}
      initial={p.tour}
      legacy={legacy?.points}
      preselect={legacy?.customer || p.from}
      defaultPage={p.view === "new" ? "new" : p.vt}
      onNavigate={(tour, vt) => m.set({ tour: tour || "all", vt, view: "", type: "", from: "" }, true)}
      clientHref={(id) => m.href("crm-customers", { view: id })}
      create={create}
    />
  );
}
export function VisitArea({ children }: { children: ReactNode }) {
  const m = useSales(),
    p = m.params;
  if (m.slug !== "crm-activities")
    return (
      <>
        {p.visit && <ReturnLink stop={p.visit} />}
        {children}
      </>
    );
  const old = m.db[p.view];
  if (
    p.tour ||
    (p.view === "new" && p.type === "Đi tuyến") ||
    (old?.kind === "activity" &&
      old.group === "Đi tuyến" &&
      old.points &&
      !["Hoàn thành", "Đã hủy"].includes(old.status))
  )
    return (
      <>
        <VisitEntry back />
        <VisitPreview key={m.role} />
      </>
    );
  return (
    <>
      {p.visit && <ReturnLink stop={p.visit} />}
      <VisitEntry />
      {children}
    </>
  );
}
function ReturnLink({ stop }: { stop: string }) {
  const { m, visible } = usePreview(),
    row = entries(visible).find((x) => x.s.id === stop);
  return row ? (
    <div className="vt vt-actions">
      <a className="vt-jump" href={m.href("crm-activities", { tour: row.r.id, vt: "history" })}>
        Về lượt ghé · {row.s.site}
      </a>
    </div>
  ) : null;
}
export function VisitEntry({ back = false }: { back?: boolean }) {
  const m = useSales();
  return (
    <div className="vt vt-actions">
      <a className="vt-jump" href={m.href("crm-activities", back ? {} : { tour: "all" })}>
        <Route size={18} />
        {back ? "Về Hoạt động" : "Đi tuyến & Công tác"}
      </a>
    </div>
  );
}
