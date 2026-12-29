import { useCallback, useEffect, useRef, useState } from "react";
import { payrollRequest } from "./transport";
import {
  ArrowLeft,
  ChartNoAxesCombined,
  History,
  SlidersHorizontal,
  Star,
  CheckCircle2,
  Bookmark,
  Boxes,
  Check,
  Building2,
  ChevronDown,
  Columns3,
  FileSpreadsheet,
  Filter,
  Layers3,
  PauseCircle,
  PlayCircle,
  Plus,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Search,
  SquarePen,
  Trash2,
  X,
} from "lucide-react";
import { download } from "../teamspace/Forms";
import {
  type Catalog,
  type Item,
  type Op,
  change,
  initial,
  library,
  live,
  stateSchema,
  setTrialLibrary,
  type Command,
  types,
} from "./logic/catalog";
import {
  type Query,
  type Column,
  emptyQuery,
  query,
  exportRows,
  filterRows,
  headings,
  keys,
} from "./logic/filter";
import {
  Columns,
  Confirm,
  Criteria,
  layout,
  Panel,
  UnitTree,
  type Layout,
} from "./Panels";
import { Pagination } from "./Pagination";
import { Picker } from "./Picker";
import { Draft, Editor, createDraft, duplicate } from "./Editor";
import { Sheet } from "./Sheet";
import { validateReferences } from "./run/session";
import { Impact, isTab, type StudioTab } from "./Impact";
import {
  Personal,
  readPrefs,
  type Preferences,
  Revisions,
  Bulk,
} from "./StudioTools";
import { Sample } from "./Sample";

const storageKey = "vk.pay.m2.preview.v1";
function readLocal() {
  const s = localStorage.getItem(storageKey);
  return s ? stateSchema.parse(JSON.parse(s)) : initial();
}
const api = "/api/salary-components";
async function request(
  path: string,
  method = "GET",
  body?: unknown,
  key?: string,
  signal?: AbortSignal,
) {
  const { response, data } = await payrollRequest(
    path,
    {
      method,
      ...(body
        ? {
            headers: {
              "Content-Type": "application/json",
              "Idempotency-Key": key ?? crypto.randomUUID(),
            },
            body: JSON.stringify(body),
          }
        : {}),
    },
    signal,
  );
  if (!response.ok || !data?.ok)
    throw Error(
      data?.message ??
        (response.status === 403
          ? "Bạn không có quyền xem danh mục."
          : "Không truy cập được danh mục. Kiểm tra kết nối và tải lại."),
    );
  return data.data;
}
async function loadTrial(signal: AbortSignal) {
  const result = await request(
    api + "?snapshot=1",
    "GET",
    undefined,
    undefined,
    signal,
  );
  signal.throwIfAborted();
  setTrialLibrary(result.library);
  return stateSchema.parse(result.catalog);
}
function send({ op, version }: Command, key: string) {
  if (op.action === "save")
    return request(
      api + (op.previous ? "/" + encodeURIComponent(op.previous) : ""),
      op.previous ? "PUT" : "POST",
      { version, item: op.item },
      key,
    );
  if (op.action === "remove" && op.codes.length === 1)
    return request(
      api + "/" + encodeURIComponent(op.codes[0]),
      "DELETE",
      { version },
      key,
    );
  if (op.action === "batch")
    return request(
      api + "/bulk-settings",
      "POST",
      { version, ids: op.codes, units: op.units, visible: op.visible },
      key,
    );
  const path = {
    remove: "bulk-delete",
    restore: "restore",
    add: "from-system",
    stop: "bulk-status",
    resume: "bulk-status",
  }[op.action];
  return request(
    api + "/" + path,
    "POST",
    {
      version,
      ids: op.codes,
      ...(path === "bulk-status" ? { active: op.action === "resume" } : {}),
    },
    key,
  );
}
const labels = {
  list: "Thành phần lương",
  trash: "Thùng rác",
  system: "Danh mục của hệ thống",
  pick: "Thêm từ danh mục của hệ thống",
};
const verbs = {
  batch: "Cập nhật",
  add: "Thêm",
  remove: "Xóa",
  restore: "Khôi phục",
  stop: "Ngừng theo dõi",
  resume: "Theo dõi lại",
};
const message = (e: unknown) =>
  e instanceof Error && e.name === "Error"
    ? e.message
    : "Không thể lưu hoặc đọc dữ liệu. Kiểm tra kết nối, quyền lưu trên máy và tải lại.";
function readLayout(prefix: string, mode: boolean, system = false) {
  try {
    const saved: Layout = JSON.parse(
      localStorage.getItem(prefix + mode) ?? "null",
    );
    if (
      saved?.shown.length &&
      saved.order.length === keys.length &&
      new Set(saved.order).size === keys.length &&
      saved.order.every((k) => keys.includes(k)) &&
      saved.pins.length <= 2 &&
      saved.shown.every((k) => keys.includes(k)) &&
      Object.values(saved.width).every(
        (v) => typeof v === "number" && v >= 100 && v <= 600,
      )
    )
      return saved;
  } catch {}
  return layout(mode, system);
}
function readFilter(): Query {
  const params = new URLSearchParams(location.search);
  const screen = params.get("catalog");
  const base = {
    ...emptyQuery,
    screen: screen === "system" || screen === "trash" ? screen : "list",
  } as Query;
  try {
    const saved = JSON.parse(params.get("payFilter") ?? "{}");
    return query.parse({ ...base, ...saved, screen: base.screen });
  } catch {
    return base;
  }
}
export function Components({
  role,
  server,
  back,
}: {
  role: string;
  server: boolean;
  back: () => void;
}) {
  const admin = role === "finance",
    prefix = storageKey + ".columns." + role + ".";
  const [catalog, update] = useState<Catalog | null>(null),
    [loading, load] = useState(true),
    [error, report] = useState(""),
    [busy, lock] = useState(false);
  const [filter, set] = useState<Query>(readFilter),
    [selected, select] = useState<string[]>([]);
  const system = filter.screen === "system";
  const [advanced, mode] = useState(true),
    [view, arrange] = useState<Layout>(() =>
      readLayout(prefix + (system ? "system." : ""), true, system),
    );
  const [criteria, showCriteria] = useState<{
      only?: Column;
      anchor?: HTMLButtonElement;
    }>(),
    [overlay, show] = useState<"columns" | "sample" | "units" | "pick">(),
    [orgs, choose] = useState<string[]>([]);
  const [popup, pop] = useState<"add" | "status">();
  const statusRef = useRef<HTMLButtonElement>(null),
    addRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!popup) return;
    const anchor = popup === "add" ? addRef.current : statusRef.current;
    const dismiss = (e: PointerEvent) => {
      if (!anchor?.parentElement?.contains(e.target as Node)) pop(undefined);
    };
    const cancel = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        pop(undefined);
        anchor?.focus();
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", cancel);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", cancel);
    };
  }, [popup]);
  const [draft, edit] = useState<Draft>(),
    [formId, renew] = useState(0),
    [pending, ask] = useState<Exclude<Op, { action: "save" }>>(),
    [notice, say] = useState("");
  const preferenceKey = storageKey + ".studio." + role;
  const [prefs, personalize] = useState(() => readPrefs(preferenceKey)),
    [tool, setTool] = useState<"bulk" | "personal" | "history" | undefined>(
      () =>
        new URLSearchParams(location.search).get("custom") === "1"
          ? "personal"
          : undefined,
    ),
    [studio, setStudio] = useState<StudioTab | undefined>(() => {
      const value = new URLSearchParams(location.search).get("studio");
      return isTab(value) ? value : undefined;
    }),
    [highlight, mark] = useState("");
  const apply = (p: Preferences) => {
    personalize(p);
    try {
      localStorage.setItem(preferenceKey, JSON.stringify(p));
    } catch {
      say("Tùy chọn chỉ hiệu lực trong lần mở này.");
    }
  };
  function closeStudio() {
    setStudio(undefined);
    const url = new URL(location.href);
    url.searchParams.delete("studio");
    window.history.replaceState(window.history.state, "", url);
  }
  const retry = useRef({ body: "", key: "" });
  const [reload, setReload] = useState(0);
  const refresh = useCallback(() => {
    report("");
    load(true);
    update(null);
    select([]);
    setReload((v) => v + 1);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const fetchData = async () => (server ? loadTrial(signal) : readLocal());
    fetchData()
      .then((data) => {
        if (!signal.aborted) update(data);
      })
      .catch((e) => {
        if (!signal.aborted) report(message(e));
      })
      .finally(() => {
        if (!signal.aborted) load(false);
      });
    return () => controller.abort();
  }, [server, reload]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => {
      say("");
      mark("");
    }, 3200);
    return () => clearTimeout(timer);
  }, [notice]);
  const { screen, rules } = filter,
    list = screen === "list",
    trash = screen === "trash";
  useEffect(() => {
    const url = new URL(location.href);
    if (url.searchParams.get("tab") !== "components") return;
    url.searchParams.delete("custom");
    if (list) url.searchParams.delete("catalog");
    else url.searchParams.set("catalog", screen);
    const saved = Object.fromEntries(
      Object.entries(filter).filter(
        ([key, v]) =>
          key !== "screen" &&
          JSON.stringify(emptyQuery[key as keyof Query]) !== JSON.stringify(v),
      ),
    );
    if (Object.keys(saved).length)
      url.searchParams.set("payFilter", JSON.stringify(saved));
    else url.searchParams.delete("payFilter");
    window.history.replaceState(window.history.state, "", url);
  }, [filter, list, screen]);
  const items = catalog?.items ?? [],
    active = items.filter(live),
    all = filterRows(items, filter);
  const offset = Math.min(
    filter.offset,
    Math.max(0, Math.floor((all.length - 1) / filter.size) * filter.size),
  );
  // Giữ toàn bộ tham chiếu cho trình soạn công thức. Danh sách dùng trang từ máy chủ theo đúng phiên bản.
  const [result, acceptPage] = useState<{
    catalog: Catalog;
    filter: Query;
    rows: Item[];
    total: number;
  }>();
  useEffect(() => {
    if (!server || !catalog) return;
    const controller = new AbortController(),
      signal = controller.signal;
    const params = new URLSearchParams({
      screen: filter.screen,
      search: filter.q,
      status: filter.status,
      filters: JSON.stringify(filter.rules),
      page: String(1 + Math.floor(offset / filter.size)),
      pageSize: String(filter.size),
    });
    if (filter.sort)
      params.set("sort", filter.sort + ":" + (filter.desc ? "desc" : "asc"));
    for (const org of filter.orgs) params.append("unitIds", org);
    const handle = setTimeout(
      () => {
        request(api + "?" + params, "GET", undefined, undefined, signal)
          .then((data) => {
            if (signal.aborted) return;
            if (data.version !== catalog.revision) {
              report("Danh mục vừa thay đổi ở phiên khác. Hãy tải lại.");
              return;
            }
            acceptPage({
              catalog,
              filter,
              rows: data.items,
              total: data.total,
            });
          })
          .catch((e) => {
            if (!signal.aborted) report(message(e));
          });
      },
      filter.q ? 180 : 0,
    );
    return () => {
      clearTimeout(handle);
      controller.abort();
    };
  }, [server, catalog, filter, offset]);
  const current =
    result && result.catalog === catalog && result.filter === filter
      ? result
      : undefined;
  const page = current?.rows ?? all.slice(offset, offset + filter.size);
  const cols = view.order
    .filter((k) => view.shown.includes(k))
    .sort(
      (a, b) => Number(view.pins.includes(b)) - Number(view.pins.includes(a)),
    );
  const patch = (p: Partial<Query>) => {
    if (p.offset === undefined) select([]);
    set({ ...filter, offset: 0, ...p });
  };
  const navigate = (s: Query["screen"]) => {
    showCriteria(undefined);
    if ((s === "system") !== system)
      arrange(
        readLayout(
          prefix + (s === "system" ? "system." : ""),
          advanced,
          s === "system",
        ),
      );
    patch({ ...emptyQuery, size: filter.size, screen: s });
    select([]);
    report("");
  };
  const open = (d?: Draft) => {
    report("");
    edit(d);
    renew((i) => i + 1);
  };
  const detail = (r: Item, modify = false) =>
    open({ current: r, original: r, readOnly: !(admin && list && modify) });
  const order = (v: Layout) => {
    arrange(v);
    try {
      localStorage.setItem(
        prefix + (system ? "system." : "") + advanced,
        JSON.stringify(v),
      );
    } catch {
      say("Chỉ giữ bố cục trong lần mở này.");
    }
  };
  const queue = (action: keyof typeof verbs, codes = selected) => {
    report("");
    ask({ action, codes });
  };
  const picker = () => {
    report("");
    show("pick");
  };
  async function save(op: Op, more = false) {
    if (!catalog || busy || !admin) return;
    lock(true);
    report("");
    try {
      const command = { version: catalog.revision, op };
      let next: Catalog;
      if (server) {
        const body = JSON.stringify(command);
        if (body !== retry.current.body)
          retry.current = { body, key: crypto.randomUUID() };
        next = stateSchema.parse(await send(command, retry.current.key));
      } else {
        next = change(readLocal(), command, new Date().toISOString());
        validateReferences(next, undefined, catalog);
        localStorage.setItem(storageKey, JSON.stringify(next));
      }
      update(next);
      mark(op.action === "save" ? op.item.code : op.codes[0]);
      ask(undefined);
      select([]);
      show(undefined);
      if (draft?.readOnly) edit(undefined);
      if (op.action === "save" || op.action === "add") {
        navigate("list");
        open(more ? createDraft() : undefined);
      }
      say(
        op.action === "save"
          ? "Đã lưu " + op.item.name
          : verbs[op.action] + " thành công · " + op.codes.length + " mục",
      );
    } catch (e) {
      report(message(e));
    } finally {
      lock(false);
    }
  }
  async function excel() {
    if (!catalog || !admin || busy) return;
    const spec = { filter, codes: selected, columns: cols };
    lock(true);
    report("");
    try {
      if (!server && readLocal().revision !== catalog.revision)
        throw Error(
          "Danh mục vừa thay đổi ở cửa sổ khác. Tải lại trước khi xuất Excel.",
        );
      const rows = server
        ? await request(api + "/export", "POST", {
            spec,
            version: catalog.revision,
          })
        : exportRows(catalog.items, spec);
      download("thanh-phan-luong", rows);
      say("Đã tạo tệp Excel · " + (rows.length - 1) + " dòng");
    } catch (e) {
      report(message(e));
    } finally {
      lock(false);
    }
  }
  const stats = [
    { label: "Tất cả", Icon: Boxes, value: active.length },
    {
      label: "Mặc định",
      Icon: Layers3,
      value: active.filter((r) => r.origin === "Mặc định").length,
    },
    {
      label: "Tự thêm",
      Icon: SquarePen,
      value: active.filter((r) => r.origin === "Tự thêm").length,
    },
    {
      label: "Ngừng theo dõi",
      Icon: PauseCircle,
      value: active.filter((r) => r.status === "Ngừng theo dõi").length,
    },
  ];
  const origin = rules.find(
    (r) => r.key === "origin" && r.op === "Bằng",
  )?.value;
  const filtered = !!(
    rules.length ||
    filter.status ||
    filter.q ||
    filter.orgs.length
  );
  return (
    <div
      className="pc p-work"
      data-motion={prefs.motion}
      data-dense={prefs.dense}
    >
      {!!selected.length && (
        <div className="p-row p-batch">
          <b>Đã chọn {selected.length}</b>
          <button aria-label="Bỏ chọn" onClick={() => select([])}>
            <X />
            Bỏ chọn
          </button>
          {screen === "system" ? (
            <button onClick={excel} disabled={busy}>
              <FileSpreadsheet />
              Xuất dòng đã chọn
            </button>
          ) : trash ? (
            <button onClick={() => queue("restore")}>
              <RotateCcw />
              Khôi phục
            </button>
          ) : (
            <>
              {admin && (
                <button onClick={() => setTool("bulk")}>
                  <SlidersHorizontal />
                  Sửa hàng loạt
                </button>
              )}
              {active.some(
                (r) =>
                  selected.includes(r.code) && r.status === "Đang theo dõi",
              ) && (
                <button className="p-warn" onClick={() => queue("stop")}>
                  <PauseCircle />
                  Ngừng theo dõi
                </button>
              )}
              {active.some(
                (r) =>
                  selected.includes(r.code) && r.status === "Ngừng theo dõi",
              ) && (
                <button onClick={() => queue("resume")}>
                  <PlayCircle />
                  Theo dõi lại
                </button>
              )}
              <button disabled={busy} onClick={excel}>
                <FileSpreadsheet />
                Xuất khẩu
              </button>
              <button className="p-remove" onClick={() => queue("remove")}>
                <Trash2 />
                Xóa
              </button>
            </>
          )}
        </div>
      )}

      <div className="p-title" hidden={!!selected.length}>
        <div>
          {!list && (
            <button
              className="p-back p-return"
              onClick={() => navigate("list")}
            >
              <ArrowLeft />
              Thành phần lương
            </button>
          )}
          <h1>{labels[screen]}</h1>
        </div>
        {catalog && (
          <div className="p-row p-tools">
            {list && (
              <>
                <button
                  className="pa-launch"
                  onClick={() => setStudio("Tác động")}
                >
                  <ChartNoAxesCombined />
                  Mô phỏng
                </button>
                <button
                  className="p-icon"
                  title="Lịch sử phiên bản"
                  aria-label="Lịch sử phiên bản"
                  onClick={() => setTool("history")}
                >
                  <History />
                </button>
                <button
                  className="p-icon"
                  title="Cá nhân hóa"
                  aria-label="Cá nhân hóa"
                  onClick={() => setTool("personal")}
                >
                  <SlidersHorizontal />
                </button>
                <button
                  onClick={back}
                  title="Bảng lương kỳ"
                  aria-label="Bảng lương kỳ"
                  className="p-icon"
                >
                  <Layers3 />
                </button>
                <button
                  className="p-icon"
                  title="Phiếu mẫu"
                  aria-label="Phiếu mẫu"
                  onClick={() => show("sample")}
                >
                  <ReceiptText />
                </button>
                <button onClick={() => navigate("system")}>
                  <SquarePen />
                  Danh mục của hệ thống
                </button>
                <button
                  title="Thùng rác"
                  aria-label="Thùng rác"
                  onClick={() => navigate("trash")}
                >
                  <Trash2 />
                  {items.length - active.length || ""}
                </button>
              </>
            )}
            {admin && list && (
              <div className="p-split">
                <button
                  className="p-primary"
                  onClick={() => open(createDraft())}
                >
                  <Plus />
                  Thêm
                </button>
                <button
                  className="p-primary"
                  ref={addRef}
                  title="Cách thêm"
                  aria-label="Cách thêm"
                  aria-expanded={popup === "add"}
                  onClick={() => pop(popup === "add" ? undefined : "add")}
                >
                  <ChevronDown />
                </button>
                {popup === "add" && (
                  <div className="p-fly">
                    <button
                      onClick={() => {
                        pop(undefined);
                        picker();
                      }}
                    >
                      Chọn từ danh mục của hệ thống
                    </button>
                  </div>
                )}
              </div>
            )}
            {admin && screen === "system" && (
              <button className="p-primary" onClick={picker}>
                <Plus />
                Thêm từ danh mục của hệ thống
              </button>
            )}
          </div>
        )}
      </div>
      {error && !draft && !pending && !overlay && (
        <p role="alert">
          {error} <button onClick={refresh}>Tải lại</button>
        </p>
      )}
      {loading ? (
        <p className="pa-loading" role="status">
          Đang mở danh mục…
        </p>
      ) : (
        catalog && (
          <>
            {list ? (
              <div className="p-stats">
                {stats.map(({ label, Icon, value }, i) => (
                  <button
                    key={label}
                    aria-pressed={
                      i === 0
                        ? !filtered
                        : i === 3
                          ? filter.status === label
                          : origin === label
                    }
                    onClick={() => {
                      navigate("list");
                      if (i)
                        set({
                          ...emptyQuery,
                          size: filter.size,
                          ...(i === 3
                            ? { status: label }
                            : {
                                rules: [
                                  { key: "origin", op: "Bằng", value: label },
                                ],
                              }),
                        });
                    }}
                  >
                    <span>
                      <Icon />
                    </span>
                    <span>
                      {label}
                      <strong>{value}</strong>
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p>
                {trash
                  ? "Khôi phục để dùng lại thành phần đã xóa."
                  : "Các thành phần chuẩn của hệ thống. Bấm vào tên để xem công thức gốc."}
              </p>
            )}
            {!admin && <p className="p-tag">Giám đốc · Chỉ xem</p>}
            {list &&
              (prefs.filters.length > 0 ||
                prefs.stars.some((k) => active.some((r) => r.code === k))) && (
                <div className="pa-shortcuts" aria-label="Đã lưu">
                  {prefs.filters.map((f) => (
                    <button
                      key={"f" + f.title}
                      onClick={() => {
                        select([]);
                        patch({ ...f.filter, screen: "list", offset: 0 });
                      }}
                    >
                      <Bookmark />
                      {f.title}
                    </button>
                  ))}
                  {prefs.stars.map((k) => {
                    const item = active.find((r) => r.code === k);
                    return (
                      item && (
                        <button key={"s" + k} onClick={() => detail(item)}>
                          <Star />
                          {item.name}
                        </button>
                      )
                    );
                  })}
                </div>
              )}
            <section className="p-box">
              <div className="p-toolbar">
                <label className="p-search">
                  <Search />
                  <input
                    type="search"
                    aria-label="Tìm thành phần"
                    placeholder="Tìm kiếm"
                    maxLength={160}
                    value={filter.q}
                    onChange={(e) => patch({ q: e.target.value })}
                  />
                </label>
                {list && (
                  <>
                    <button
                      aria-pressed={!!filter.orgs.length}
                      onClick={() => {
                        choose(filter.orgs);
                        show("units");
                      }}
                    >
                      <Building2 />
                      {filter.orgs.length
                        ? "Đơn vị (" + filter.orgs.length + ")"
                        : "Tất cả đơn vị"}
                      <ChevronDown />
                    </button>
                    <div className="p-select">
                      <button
                        ref={statusRef}
                        aria-label="Trạng thái"
                        aria-expanded={popup === "status"}
                        onClick={() =>
                          pop(popup === "status" ? undefined : "status")
                        }
                      >
                        Trạng thái: <b>{filter.status || "Tất cả"}</b>
                        <ChevronDown />
                      </button>
                      {popup === "status" && (
                        <div className="p-fly">
                          {["", "Đang theo dõi", "Ngừng theo dõi"].map((x) => (
                            <button
                              key={x}
                              aria-pressed={filter.status === x}
                              onClick={() => {
                                pop(undefined);
                                patch({ status: x });
                                statusRef.current?.focus();
                              }}
                            >
                              {x || "Tất cả"}
                              {filter.status === x && <Check />}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}
                {screen === "system" && (
                  <select
                    aria-label="Loại thành phần"
                    value={
                      rules.find((r) => r.key === "type" && r.op === "Bằng")
                        ?.value ?? ""
                    }
                    onChange={(e) => {
                      const next = rules.filter((r) => r.key !== "type");
                      if (e.target.value)
                        next.push({
                          key: "type",
                          op: "Bằng",
                          value: e.target.value,
                        });
                      patch({ rules: next });
                    }}
                  >
                    <option value="">Loại thành phần: Tất cả</option>
                    {types.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                )}
                <button
                  className="p-icon"
                  title="Bộ lọc"
                  aria-label="Bộ lọc"
                  onClick={() => showCriteria(criteria ? undefined : {})}
                  aria-pressed={!!criteria || !!rules.length}
                >
                  <Filter />
                  {rules.length || ""}
                </button>
                <div className="p-modes">
                  {[false, true].map((m) => (
                    <button
                      key={String(m)}
                      aria-pressed={m === advanced}
                      onClick={() => {
                        mode(m);
                        arrange(
                          readLayout(
                            prefix + (system ? "system." : ""),
                            m,
                            system,
                          ),
                        );
                      }}
                    >
                      {m ? "Nâng cao" : "Cơ bản"}
                    </button>
                  ))}
                </div>
                <button
                  className="p-icon"
                  title="Tải lại"
                  aria-label="Tải lại"
                  onClick={refresh}
                  disabled={busy}
                >
                  <RefreshCw />
                </button>
                <button
                  className="p-icon"
                  title="Tùy chỉnh cột"
                  aria-label="Tùy chỉnh cột"
                  onClick={() => show("columns")}
                >
                  <Columns3 />
                </button>
                {admin && (
                  <button
                    disabled={!all.length || busy}
                    onClick={excel}
                    className="p-icon"
                    title="Xuất khẩu"
                    aria-label="Xuất khẩu"
                  >
                    <FileSpreadsheet />
                  </button>
                )}
              </div>
              {filtered && (
                <div className="p-row p-tags">
                  {rules.map((r, i) => (
                    <button
                      key={r.key}
                      onClick={() =>
                        patch({ rules: rules.filter((_, j) => i !== j) })
                      }
                    >
                      {headings[r.key]} · {r.op} {r.value}
                      <X />
                    </button>
                  ))}
                  <button className="p-back" onClick={() => navigate(screen)}>
                    Bỏ lọc
                  </button>
                </div>
              )}
              <div className="p-split-body">
                <div className="p-table-wrap">
                  {page.length ? (
                    <Sheet
                      {...{ page, filter, patch, selected, select, highlight }}
                      layout={view}
                      saveLayout={order}
                      columns={cols}
                      selectable={admin}
                      action={(a, r) =>
                        a === "clone" ? open(duplicate(r)) : queue(a, [r.code])
                      }
                      open={detail}
                      editable={admin && list}
                      criteria={(k, anchor) =>
                        showCriteria({ only: k, anchor })
                      }
                    />
                  ) : (
                    <div className="p-empty">
                      <Boxes />
                      <h3>
                        {filtered
                          ? "Không có kết quả"
                          : trash
                            ? "Thùng rác trống"
                            : "Chưa có thành phần lương"}
                      </h3>
                      {list && !filtered && (
                        <p>Thêm mới dữ liệu thành phần lương</p>
                      )}
                      <button
                        onClick={() =>
                          list && !filtered && admin
                            ? open(createDraft())
                            : navigate(filtered ? screen : "list")
                        }
                      >
                        {filtered
                          ? "Bỏ lọc"
                          : list && admin
                            ? "+ Thêm mới"
                            : "Về danh mục"}
                      </button>
                    </div>
                  )}
                  <Pagination
                    total={current?.total ?? all.length}
                    offset={offset}
                    size={filter.size}
                    change={(offset, size) => patch({ offset, size })}
                  />
                </div>
                {criteria && (
                  <Criteria
                    key={criteria.only ?? "all"}
                    only={criteria.only}
                    anchor={criteria.anchor}
                    items={screen === "system" ? library : items}
                    initial={rules}
                    onApply={(rules) => patch({ rules })}
                    close={() => showCriteria(undefined)}
                  />
                )}
              </div>
            </section>
            <p className="p-note">
              {server
                ? "Phòng thử PostgreSQL · Chỉ danh mục được chia sẻ giữa hai vai trò"
                : "Lưu thử trên trình duyệt này"}{" "}
              · Chưa áp dụng vào kỳ lương.
            </p>
          </>
        )
      )}
      {notice && (
        <div className="p-toast" role="status">
          <CheckCircle2 />
          {notice}
        </div>
      )}
      {catalog && studio && (
        <Impact
          start={studio}
          catalog={catalog}
          admin={admin}
          close={closeStudio}
        />
      )}
      {list && admin && tool === "bulk" && (
        <Bulk
          selected={selected}
          close={() => setTool(undefined)}
          submit={(op) => {
            setTool(undefined);
            ask(op);
          }}
        />
      )}
      {list && tool === "personal" && (
        <Personal
          prefs={prefs}
          apply={apply}
          filter={filter}
          run={(f) => {
            select([]);
            patch({ ...f, screen: "list", offset: 0 });
          }}
          items={active}
          close={() => setTool(undefined)}
        />
      )}
      {catalog && tool === "history" && (
        <Revisions
          catalog={catalog}
          admin={admin}
          close={() => setTool(undefined)}
          reopen={(current, prior) => {
            setTool(undefined);
            open({ original: current, current: prior });
          }}
        />
      )}
      {overlay === "pick" && (
        <Picker
          items={items}
          close={() => {
            show(undefined);
            report("");
          }}
          add={(codes) => save({ action: "add", codes })}
          busy={busy}
          error={error}
        />
      )}
      {overlay === "sample" && <Sample close={() => show(undefined)} />}
      {overlay === "columns" && (
        <Columns
          value={view}
          apply={order}
          close={() => show(undefined)}
          advanced={advanced}
          system={system}
        />
      )}
      {overlay === "units" && (
        <Panel
          compact
          title="Đơn vị áp dụng"
          close={() => show(undefined)}
          footer={
            <>
              <button onClick={() => choose([])}>Bỏ chọn</button>
              <button
                className="p-primary"
                onClick={() => {
                  patch({ orgs });
                  show(undefined);
                }}
              >
                Áp dụng
              </button>
            </>
          }
        >
          <UnitTree value={orgs} change={choose} />
        </Panel>
      )}
      {draft && (
        <Editor
          key={formId}
          draft={draft}
          items={items}
          editable={admin && list}
          busy={busy}
          error={pending ? "" : error}
          save={save}
          switchTo={open}
          close={() => open()}
          remove={() => queue("remove", [draft.current.code])}
        />
      )}
      {pending && (
        <Confirm
          action={verbs[pending.action]}
          message={
            verbs[pending.action] +
            " " +
            (pending.codes.length === 1
              ? (items.find((x) => x.code === pending.codes[0])?.name ??
                pending.codes[0])
              : pending.codes.length + " thành phần đã chọn") +
            "?" +
            (pending.action === "batch"
              ? [
                  pending.units && " Đơn vị mới · " + pending.units.join(", "),
                  pending.visible && " Trên phiếu · " + pending.visible,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : pending.action === "remove"
                ? " Có thể khôi phục trong Thùng rác."
                : "")
          }
          busy={busy}
          danger={pending.action === "remove"}
          error={error}
          close={() => {
            ask(undefined);
            report("");
          }}
          run={() => save(pending)}
        />
      )}
    </div>
  );
}
