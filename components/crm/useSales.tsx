import {
  useState,
  useMemo,
  useSyncExternalStore,
  createContext,
  useContext,
  type ReactNode,
} from "react";
import { demoNow } from "../../lib/group/demo";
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
  type DB,
  type Role,
  type Kind,
  salesKey,
  list,
} from "../../lib/crm/sales-model";
import {
  execute,
  loadChanges,
  mergeDirectory,
  writeChanges,
  scope,
  type Command,
  nextCode,
} from "../../lib/crm/sales-store";
import { inventory, localDay } from "../../lib/crm/sales-calc";
import type { ModuleSlug } from "../../config/business-menu.config";
import type { PageSlug } from "../../config/group.config";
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
export function useSales() {
  const value = useContext(Context);
  if (!value) throw Error("Ngoài CRM Kinh doanh");
  return value;
}
function useModel({ role, slug, portable, initial }: Props) {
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
  const [notice, say] = useState(""),
    [error, warn] = useState("");
  const { base, delta, db, stock, way, valid, all, ledger } = useMemo(() => {
    const directory =
        customers === undefined ? undefined : decodeDirectory(customers),
      base = mergeDirectory(original, directory, today),
      delta = loadChanges(raw);
    const all: DB = { ...base, ...delta?.rows },
      db = scope(all, role),
      stock = inventory(all);
    return {
      base,
      delta,
      db,
      valid: !!directory && !!delta,
      stock,
      way: incoming(all, stock),
      all,
      // A dealer's sales count in full for whoever looks after it now.
      ledger: bookOf(all),
    };
  }, [raw, customers, role, original]);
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
    const url = href(slug, { ...(reset ? {} : params), ...values });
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
  ) {
    try {
      if (!valid || !delta)
        throw Error("Không đọc được dữ liệu. Đã khóa ghi để bảo vệ dữ liệu.");
      if (get(customerKey) !== customers)
        throw Error("Hồ sơ khách vừa thay đổi. Vui lòng tải lại.");
      const next = (Array.isArray(input) ? input : [input]).reduce(
        (prev, cmd) => execute(base, prev, role, cmd, demoNow),
        delta,
      );
      writeChanges(localStorage, raw, next);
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
  function addCustomers(entries: CustomerInput[], extra: Partial<Row> = {}) {
    try {
      const dir = decodeDirectory(customers ?? null);
      if (!dir || !valid || customers === undefined || !delta)
        throw Error("Đã khóa ghi.");
      const next = saveEntries(
        dir,
        entries.map((x) => ({
          ...x,
          rep: role === "sale" ? "Hoàng Anh" : x.rep,
        })),
      );
      const joined = mergeDirectory(original, next, today);
      let change = delta;
      for (const item of next.rows.slice(0, entries.length)) {
        change = execute(
          joined,
          change,
          role,
          {
            id: item.code,
            action: "save",
            data: { kind: "customer", ...extra },
          },
          demoNow,
        );
      }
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
      window.dispatchEvent(new Event("vk-customers"));
      say("Đã thêm " + entries.length + " khách hàng.");
      warn("");
      return true;
    } catch {
      warn(
        "Chưa lưu được. Kiểm tra dữ liệu, dung lượng hoặc tải lại nếu có thay đổi ở thẻ khác.",
      );
      return false;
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
    historyFor,
    addCustomers,
    rows: (k: Kind) => list(db, k),
    next: (k: Kind) => nextCode(all, k),
    leader: role === "director" || role === "manager",
    revision: delta?.revision ?? -1,
    invalid: !valid,
    linked: (r: Row) =>
      Object.values(db).some(
        (x) =>
          x.customer === r.id && ["order", "quote", "deal"].includes(x.kind),
      ),
  };
}
export type SalesScope = Omit<Props, "children">;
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
