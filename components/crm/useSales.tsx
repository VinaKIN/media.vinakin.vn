import {
  useState,
  useMemo,
  useSyncExternalStore,
  createContext,
  useContext,
  useRef,
  type ReactNode,
} from "react";
import { demoNow } from "../../lib/group/demo";
import { repFor, teamChanges, teamSale, withoutTeams, type TeamViewer } from "../../lib/crm/team-preview";
import {
  type CustomerInput,
  writeDirectory,
  saveEntries,
  customerKey,
  decodeDirectory,
} from "../../lib/crm/customer-demo";
import { seedAll } from "../../lib/crm/sales-seed-web";
import { incoming } from "../../lib/crm/lots";
import { bookOf, keepSuggestion } from "../../lib/crm/dealers";
import { matches, siteTwins } from "../../lib/crm/web-view";
import {
  type Row,
  type Changes,
  type DB,
  type Role,
  type Kind,
  salesKey,
  list,
  live,
} from "../../lib/crm/sales-model";
import {
  execute,
  startImportCheck,
  loadChanges,
  mergeDirectory,
  writeChanges,
  scope,
  visible,
  type Command,
  nextCode,
  refuseTwin,
  hasRoom,
} from "../../lib/crm/sales-store";
import { inventory, localDay } from "../../lib/crm/sales-calc";
import {
  dupesOf,
  extrasOf,
  inForce,
  offered,
  type ListKey,
} from "../../modules/settings/public";
import { findTwins, type Marks } from "../../shared/data/logic/twins";
import type { ModuleSlug } from "../../config/business-menu.config";
import type { PageSlug } from "../../config/group.config";
import {
  crmRelationsIndex,
  findCode,
  kindFor,
  matchesTags,
  splitTags,
} from "../../lib/crm/relations";
import { related, type Conversion } from "../../lib/crm/relations-model";
const today = localDay(demoNow);
function subscribe(f: () => void) {
  const events = [
    "storage",
    "popstate",
    "pageshow",
    "vk-sales",
    "vk-customers",
  ];
  events.forEach((k) => window.addEventListener(k, f));
  return () => events.forEach((k) => window.removeEventListener(k, f));
}
function get(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return undefined;
  }
}
type Query = Record<string, string>;
type Props = {
  role: Role;
  slug: ModuleSlug;
  portable: boolean;
  initial: Query;
  children: ReactNode;
};
const Context = createContext<ReturnType<typeof useModel> | null>(null);
export function useOptionalSales() {
  return useContext(Context);
}
export function useSales() {
  const value = useContext(Context);
  if (!value) throw Error("Ngoài CRM Kinh doanh");
  return value;
}
function useModel({ role, slug, portable, initial }: Props) {
  const preview = typeof window === "undefined" ? undefined :
    (window as Window & { vkV5?: { profile?: string; crmTeam?: TeamViewer; crmSale?: TeamViewer; current?: () => boolean; can?: (i: number, op: number) => boolean } }).vkV5;
  const viewer = role === "manager" ? preview?.crmTeam : role === "sale" ? preview?.crmSale : undefined;
  const scoped = role === "manager" || !!viewer;
  const seller = viewer?.sale ? teamSale(viewer, viewer.id) : undefined;
  const teamOptions = viewer?.sales?.map(s => [s.id, s.name + " · " + s.id] as const);
  const choose = (id: string) => {
    const s = viewer && teamSale(viewer, id);
    if (!s) throw Error("Chọn Sale đang hoạt động trong đội.");
    return repFor(s);
  };
  const [original] = useState(() => seedAll(demoNow));
  const raw = useSyncExternalStore(
    subscribe,
    () => get(salesKey),
    () => null,
  );
  const customers = useSyncExternalStore(
    subscribe,
    () => get(customerKey),
    () => null,
  );
  const query = useSyncExternalStore(
    subscribe,
    () => (portable ? location.hash.split("?")[1] || "" : location.search),
    () => new URLSearchParams(initial).toString(),
  );
  const params: Query = Object.fromEntries(new URLSearchParams(query));
  const [localSearch, searchLocally] = useState("");
  if (kindFor(slug) && localSearch) params.q = localSearch;
  // Saves made from inside an open form, so that form does not mistake them
  // for somebody else's change.
  const inner = useRef(new Map<number, number>());
  const [notice, say] = useState(""),
    [error, warn] = useState("");
  const { base, delta, db, stock, way, valid, all, every, ledger, bin, visibleRows } =
    useMemo(() => {
      const directory =
          customers === undefined ? undefined : decodeDirectory(customers),
        base = mergeDirectory(original, directory, today),
        delta = loadChanges(raw);
      const every: DB = { ...base, ...delta?.rows },
        visibleRows = scoped ? scope(every, role, viewer) :
          role === "sale" ? withoutTeams(every) : every,
        all: DB = { ...live(visibleRows) };
      all.settings = inForce(all.settings, today);
      const db = scoped ? all : scope(all, role),
        stock = inventory(all);
      return {
        base,
        delta,
        db,
        valid: !!directory && !!delta,
        stock,
        way: incoming(all, stock),
        all,
        // With the bin: codes in it are never given out again.
        every,
        // A dealer's sales count in full for whoever looks after it now.
        ledger: bookOf(all),
        visibleRows,
        bin: Object.values(visibleRows).filter(
          (r) =>
            r.deleted && !r.gone && !r.deleted.with && (scoped || visible(r, role, every)),
        ),
      };
    }, [raw, customers, role, original, viewer, scoped]);

  function checked(next: Changes, assignments?: ReadonlyMap<string, string>) {
    if (!scoped) return next;
    if (!viewer || preview?.current?.() === false)
      throw Error("Tài khoản hoặc đội vừa thay đổi. Mở lại CRM từ Thiết lập.");
    return teamChanges(every, visibleRows, next, viewer, assignments);
  }
  const relations = useMemo(() => crmRelationsIndex(db, today), [db]);
  const activeTags = splitTags(params.rel);
  const highlight = params.highlight
    ? findCode(db, params.highlight)
    : undefined;
  function rows(k: Kind) {
    const items = list(db, k);
    if (kindFor(slug) !== k || params.view) return items;
    const filtered = activeTags.length
      ? items.filter((r) =>
          matchesTags(relations.get(r.id)?.tags ?? [], activeTags),
        )
      : items;
    // The orders list is newest first and reverses this array.
    if (k === "order" && highlight?.kind === k && filtered.includes(highlight))
      return [...filtered.filter((r) => r !== highlight), highlight];
    return filtered;
  }
  function href(id: PageSlug, values: Query = {}) {
    const search = new URLSearchParams(
      Object.entries(values).filter(([, v]) => v),
    ).toString();
    return (
      (portable ? "#" + id : "/crm/" + id.slice(4)) +
      (search ? "?" + search : "")
    );
  }
  function set(values: Query, replace = false, reset = false) {
    const nextParams = { ...(reset ? {} : params), ...values };
    // Text can include names, emails and phone numbers. Only filter codes travel.
    if (kindFor(slug) && (reset || Object.hasOwn(values, "q")))
      searchLocally(values.q ?? "");
    if (kindFor(slug)) delete nextParams.q;
    const url = href(slug, nextParams);
    if (replace) history.replaceState(history.state, "", url);
    else history.pushState(history.state, "", url);
    warn("");
    window.dispatchEvent(new Event("vk-sales"));
  }
  function close() {
    set(
      {
        op: "",
        view: "",
        full: "",
        edit: "",
        section: "",
        journeyTrack: "",
        journeyDeal: "",
        part: "",
        span: "",
        from: "",
        sku: "",
        tag: "",
        copy: "",
      },
      true,
    );
  }
  function run(
    input: Command | Command[],
    message = "Đã lưu thay đổi.",
    after?: Query,
    // Saved from inside an open form, which must not take it for someone else's.
    inside = false,
  ) {
    try {
      if (!valid || !delta)
        throw Error("Không đọc được dữ liệu. Đã khóa ghi để bảo vệ dữ liệu.");
      if (get(customerKey) !== customers)
        throw Error("Hồ sơ khách vừa thay đổi. Vui lòng tải lại.");
      const assignments = new Map<string, string>();
      const commands = (Array.isArray(input) ? input : [input]).map((cmd) => {
        if (!viewer || viewer.sale || every[cmd.id]?.kind !== "customer") return cmd;
        const assign = cmd.action === "assign" || cmd.action === "handoff";
        const id = assign ? cmd.rep : cmd.action === "save" ? cmd.data?.assignedSaleId : undefined;
        if (id === undefined) return cmd;
        if (preview?.can?.(0, 3) === false) throw Error("Không có quyền phân công khách hàng.");
        assignments.set(cmd.id, id);
        const rep = choose(id);
        return assign ? { ...cmd, rep } : { ...cmd, data: { ...cmd.data, rep } };
      });
      const version = db.settings?.companyVersion ?? 1;
      const needsReview = (cmd: Command) => (cmd.action === "send" || cmd.action === "confirm") && version > 1 && db[cmd.id]?.companyVersion !== version;
      const company = db.settings?.company;
      if (commands.some(needsReview) && !window.confirm(["Xác nhận mẫu in công ty v" + version + " trước khi phát hành", company?.name,company?.address,company?.taxId,company?.phone,company?.email,company?.bank,company?.footer].filter(Boolean).join("\n"))) return false;
      const reviewed = commands.map((cmd) => needsReview(cmd) ? { ...cmd, reviewedVersion: version } : cmd);
      let next: Changes;
      if (Array.isArray(input) && input.at(-1)?.action === "import") {
        const batch = startImportCheck(base, delta, role, demoNow);
        for (const cmd of reviewed) batch.apply(cmd);
        next = batch.finish();
      } else {
        next = reviewed.reduce(
          (prev, cmd) => execute(base, prev, role, cmd, demoNow, viewer),
          delta,
        );
      }
      writeChanges(localStorage, raw, checked(next, assignments));
      if (portable && next.log.length && next.log[0] !== delta.log[0])
        window.dispatchEvent(new CustomEvent("vk-sales-recorded", {
          detail: { actor: role, profile: preview?.profile, action: commands.at(-1)?.action },
        }));
      if (inside) inner.current.set(next.revision, delta.revision);
      window.dispatchEvent(new Event("vk-sales"));
      warn("");
      say(message);
      if (after) set(after, true);
      return true;
    } catch (e) {
      warn(
        e instanceof Error && e.name !== "ZodError"
          ? e.message
          : "Kiểm tra các trường bắt buộc, ngày, số lượng và số tiền.",
      );
      return false;
    }
  }
  function reset() {
    try {
      if (role !== "director") throw Error("Chỉ Giám đốc được khôi phục.");
      writeChanges(localStorage, raw, null);
      set({}, true, true);
      say("Đã khôi phục dữ liệu mẫu. Danh bạ đã nhập vẫn được giữ.");
    } catch (e) {
      warn(e instanceof Error ? e.message : "Không thể khôi phục");
    }
  }
  // Everything this browser holds for the sales screens, in one text file.
  function backup() {
    if (role !== "director") throw Error("Chỉ Giám đốc được sao lưu toàn bộ dữ liệu.");
    return JSON.stringify({
      app: "vinakin-crm",
      v: 1,
      at: today,
      sales: raw,
      customers,
    });
  }
  // What a copy holds, read before anything on this browser is touched.
  function inspect(
    text: string,
  ):
    | { ok: true; at?: string; rows: Partial<Record<Kind, number>> }
    | { ok: false; error: string } {
    try {
      const file = JSON.parse(text) as Record<string, unknown>;
      if (file?.app !== "vinakin-crm" || file.v !== 1)
        return { ok: false, error: "Tệp này không phải bản sao của CRM." };
      const part = (v: unknown) => (typeof v === "string" ? v : null),
        books = loadChanges(part(file.sales)),
        people = decodeDirectory(part(file.customers));
      if (!books || !people)
        return {
          ok: false,
          error: "Bản sao bị hỏng hoặc khác phiên bản. Chưa thay đổi gì.",
        };
      const rows: Partial<Record<Kind, number>> = {};
      for (const r of Object.values({
        ...mergeDirectory(original, people, today),
        ...books.rows,
      }))
        if (!r.deleted) rows[r.kind] = (rows[r.kind] ?? 0) + 1;
      return { ok: true, at: part(file.at) ?? undefined, rows };
    } catch {
      return { ok: false, error: "Tệp không đọc được." };
    }
  }
  function restore(text: string) {
    try {
      if (role !== "director") throw Error("Chỉ Giám đốc được nạp bản sao.");
      const file = JSON.parse(text) as Record<string, unknown>;
      if (file?.app !== "vinakin-crm" || file.v !== 1)
        throw Error("Tệp này không phải bản sao của CRM.");
      const part = (v: unknown) => (typeof v === "string" ? v : null),
        sales = part(file.sales),
        people = part(file.customers),
        next = loadChanges(sales);
      if (!next || !decodeDirectory(people))
        throw Error("Bản sao bị hỏng hoặc khác phiên bản. Chưa thay đổi gì.");
      if (get(salesKey) !== raw || get(customerKey) !== customers)
        throw Error("Thẻ khác đã sửa dữ liệu. Tải lại trước khi nạp.");
      const put = (key: string, value: string | null | undefined) =>
        value == null
          ? localStorage.removeItem(key)
          : localStorage.setItem(key, value);
      try {
        put(customerKey, people);
        put(salesKey, sales);
      } catch {
        put(salesKey, null);
        put(customerKey, customers);
        put(salesKey, raw);
        throw Error("Không đủ dung lượng. Dữ liệu cũ vẫn được giữ.");
      }
      window.dispatchEvent(new Event("vk-sales"));
      warn("");
      say("Đã nạp bản sao.");
      return true;
    } catch (e) {
      warn(
        e instanceof SyntaxError
          ? "Tệp không đọc được."
          : e instanceof Error
            ? e.message
            : "Không nạp được.",
      );
      return false;
    }
  }
  function addCustomers(
    entries: CustomerInput[],
    extra: Partial<Row> = {},
    // segment: made from the deal screen. inside: made from an open form.
    // person: saved together as the customer's main contact.
    how: { segment?: string; inside?: boolean; person?: Partial<Row>; saleId?: string } = {},
  ) {
    try {
      const dir = decodeDirectory(customers ?? null);
      if (!dir || !valid || customers === undefined || !delta)
        throw Error("Đã khóa ghi.");
      const recipient = viewer && !viewer.sale && how.saleId ? choose(how.saleId) : "";
      const assignments = new Map<string, string>();
      const next = saveEntries(
        // Codes given to customers outside the directory are taken too.
        {
          ...dir,
          next: Math.max(
            dir.next,
            Number(nextCode(every, "customer").slice(3)),
          ),
        },
        entries.map((x) => ({
          ...x,
          rep: seller ? repFor(seller) : viewer ? recipient : role === "sale" ? "Hoàng Anh" : x.rep,
        })),
      );
      const joined = mergeDirectory(original, next, today);
      let change = delta;
      for (const item of next.rows.slice(0, entries.length)) {
        if (viewer && seller)
          joined[item.code] = { ...joined[item.code], team: viewer.team, assignedSaleId: seller.id };
        if (recipient && how.saleId) assignments.set(item.code, how.saleId);
        change = execute(
          joined,
          change,
          role,
          {
            id: item.code,
            action: "save",
            quickSegment: how.segment,
            data: { kind: "customer", ...extra },
          },
          demoNow,
          viewer,
        );
        refuseTwin({ ...joined, ...change.rows }, role, change.rows[item.code]);
        if (how.person)
          change = execute(
            joined,
            change,
            role,
            {
              id: nextCode({ ...joined, ...change.rows }, "contact"),
              action: "save",
              data: {
                ...how.person,
                kind: "contact",
                customer: item.code,
                main: true,
              },
            },
            demoNow,
            viewer,
          );
      }
      change = checked(change, assignments);
      writeDirectory(localStorage, customers, next);
      try {
        writeChanges(localStorage, raw, change);
      } catch (err) {
        if (localStorage.getItem(customerKey) === JSON.stringify(next)) {
          if (customers === null) localStorage.removeItem(customerKey);
          else localStorage.setItem(customerKey, customers);
        }
        throw err;
      }
      if (how.inside || how.segment)
        inner.current.set(change.revision, delta.revision);
      if (portable && change.log.length && change.log[0] !== delta.log[0])
        window.dispatchEvent(new CustomEvent("vk-sales-recorded", {
          detail: { actor: role, profile: preview?.profile, action: "customer" },
        }));
      window.dispatchEvent(new Event("vk-customers"));
      say("Đã thêm " + entries.length + " khách hàng" +
        (viewer && !viewer.sale && !recipient ? " vào hàng chờ phân công của đội." : "."));
      warn("");
      return next.rows[0].code;
    } catch (e) {
      warn(
        // Short English words are signals between functions, not messages.
        e instanceof Error && e.name === "Error" && /\s/.test(e.message)
          ? e.message
          : "Chưa lưu được. Kiểm tra dữ liệu, dung lượng hoặc tải lại nếu có thay đổi ở thẻ khác.",
      );
      return "";
    }
  }
  async function convert(id: string, conversion: Conversion) {
    const commit = () => {
      if (!valid || !delta || get(customerKey) !== customers)
        throw Error("Dữ liệu khách vừa thay đổi. Hãy mở lại.");
      const current = get(salesKey);
      if (current !== raw)
        throw Error("Dữ liệu vừa thay đổi. Hãy mở lại cơ hội để kiểm tra đơn.");
      const next = execute(
        base,
        delta,
        role,
        { id, action: "fromDeal", conversion },
        demoNow,
        viewer,
      );
      const order = Object.values(next.rows).find(
        (o) => related(o).conversionKey === conversion.key,
      );
      if (!order) throw Error("Không tìm thấy đơn vừa tạo.");
      writeChanges(localStorage, raw, checked(next));
      window.dispatchEvent(new Event("vk-sales"));
      warn("");
      return order.id;
    };
    try {
      return navigator.locks
        ? await navigator.locks.request(salesKey, commit)
        : commit();
    } catch (e) {
      warn(
        e instanceof Error && e.name !== "ZodError"
          ? e.message
          : "Kiểm tra số lượng, VAT và thông tin giao nhận.",
      );
    }
  }
  function historyFor(id: string) {
    return (
      delta?.log
        .filter((e) => e.id === id && db[id])
        .slice()
        .reverse() ?? []
    );
  }
  return {
    role,
    missingTeam: role === "manager" && !viewer?.team,
    teamOptions,
    sellerRep: seller && repFor(seller),
    portable,
    previewProfile: portable ? preview?.profile : undefined,
    db,
    slug,
    params,
    today,
    now: demoNow,
    stock,
    way,
    // Tells only what this role may know about the other site.
    twins: (r: Row) => siteTwins(all, r, role),
    // Customers with the same phone or email, and how many belong to someone else.
    sameContact: (r: Row) => {
      const found = matches(all, r),
        seen = found.filter((c) => db[c.id]);
      return { seen, hidden: found.length - seen.length };
    },
    ledger,
    keepGoods: (dealer: Row, product: Row, missing: number, brand: string) =>
      keepSuggestion(
        all,
        dealer,
        product,
        missing,
        stock(product.id).available,
        today,
        brand,
      ),
    href,
    set,
    close,
    run,
    notice,
    error,
    warn,
    say,
    reset,
    backup,
    inspect,
    restore,
    historyFor,
    addCustomers,
    rows,
    relations,
    activeTags,
    highlight,
    convert,
    next: (k: Kind) => nextCode(every, k),
    leader: role === "director" || role === "manager",
    revision: delta?.revision ?? -1,
    // False when anyone but this form has saved since it opened.
    untouched: (opened: number) => {
      let at = delta?.revision ?? -1;
      while (at !== opened && inner.current.has(at))
        at = inner.current.get(at)!;
      return at === opened;
    },
    choices: (key: ListKey) => offered(db.settings?.lists, key),
    // Records in the bin that this role may bring back.
    bin,
    // The same phone, tax code or email on file. Someone else's record is only
    // said to exist, never named.
    twinsFor: (kind: Kind, draft: Marks, self = "") =>
      findTwins(all, kind, draft, dupesOf(all.settings).fields, self).map(
        ({ row, field }) => ({ field, row: db[row.id] as Row | undefined }),
      ),
    extras: (kind: Kind) => extrasOf(all.settings, kind),
    room: (extra: number) => hasRoom(localStorage, extra),
    base: scoped ? scope(base, role, viewer) : role === "sale"
      ? Object.fromEntries(Object.entries(base).filter(([id]) => Object.hasOwn(visibleRows, id))) : base,
    delta: (scoped || role === "sale") && delta ? {
      ...delta,
      rows: Object.fromEntries(Object.keys(delta.rows).filter(id => Object.hasOwn(visibleRows, id)).map(id => [id, visibleRows[id]])),
      log: delta.log.filter(e => Object.hasOwn(visibleRows, e.id)),
    } : delta,
    invalid: !valid,
    linked: (r: Row) =>
      Object.values(db).some(
        (x) =>
          x.customer === r.id && ["order", "quote", "deal"].includes(x.kind),
      ),
  };
}
export type SalesScope = Omit<Props, "children">;
export function ListBehind({ children }: { children: ReactNode }) {
  const m = useSales();
  return (
    <Context.Provider
      value={{ ...m, params: { ...m.params, view: "", op: "", edit: "" } }}
    >
      {children}
    </Context.Provider>
  );
}
export function SalesProvider(props: Props) {
  return (
    <Context.Provider value={useModel(props)}>
      {props.children}
    </Context.Provider>
  );
}
export function SalesNotices() {
  const m = useSales();
  return (
    <>
      {m.missingTeam && <p role="status" className="panel gold">Chưa có nhóm kinh doanh được xác minh. Liên hệ quản trị để gán nhóm trước khi xem hồ sơ.</p>}
      {m.invalid && (
        <p className="panel red" role="alert">
          Không đọc được dữ liệu. Đã khóa ghi để bảo vệ bản lưu. Hãy kiểm tra bộ
          nhớ trình duyệt.
        </p>
      )}
      {m.notice && (
        <div className="sx-notice panel green" role="status">
          {m.notice}
          <button onClick={() => m.say("")}>Đóng</button>
        </div>
      )}
      {m.error && (
        <p className="panel red" role="alert">
          {m.error}
        </p>
      )}
    </>
  );
}
