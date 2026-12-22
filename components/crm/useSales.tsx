import {
  useState,
  useMemo,
  useSyncExternalStore,
  createContext,
  useContext,
  type ReactNode,
} from "react";
import { demoNow } from "../../lib/group/demo";
import { customerKey, decodeDirectory } from "../../lib/crm/customer-demo";
import { seed } from "../../lib/crm/sales-seed";
import {
  type Row,
  type DB,
  type Role,
  type Kind,
  salesKey,
  list,
} from "../../lib/crm/sales-model";
import {
  visible,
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
  const [original] = useState(() => seed(demoNow));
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
  const { base, delta, db, stock, valid, all } = useMemo(() => {
    const directory =
        customers === undefined ? undefined : decodeDirectory(customers),
      base = mergeDirectory(original, directory, today),
      delta = loadChanges(raw);
    const all: DB = { ...base, ...delta?.rows },
      db = scope(all, role);
    return {
      base,
      delta,
      db,
      valid: !!directory && !!delta,
      stock: inventory(all),
      all,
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
        edit: "",
        section: "",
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
  function historyFor(id: string) {
    return (
      delta?.log
        .filter((e) => e.id === id && all[id] && visible(all[id], role))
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
    stock,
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
    rows: (k: Kind) => list(db, k),
    next: (k: Kind) => nextCode(all, k),
    leader: role === "director" || role === "manager",
    invalid: !valid,
    linked: (r: Row) =>
      Object.values(db).some(
        (x) =>
          x.customer === r.id && ["order", "quote", "deal"].includes(x.kind),
      ),
  };
}
export function SalesProvider(props: Props) {
  const m = useModel(props);
  return (
    <Context.Provider value={m}>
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
      {props.children}
    </Context.Provider>
  );
}
