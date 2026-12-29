import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Boxes,
  BookOpen,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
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
import { Picker } from "./Picker";
import { Draft, Editor, createDraft, duplicate } from "./Editor";
import { Sheet } from "./Sheet";
import { validateReferences } from "./run/session";
import { Sample } from "./Sample";

const storageKey = "vk.pay.m2.preview.v1";
function readLocal() {
  const s = localStorage.getItem(storageKey);
  return s ? stateSchema.parse(JSON.parse(s)) : initial();
}
async function request(body?: unknown, key?: string, signal?: AbortSignal) {
  // Chỉ đọc lại khi mất kết nối tạm thời. Không phát lại lệnh ghi hoặc xuất.
  const read = body === undefined;
  for (let attempt = 0; ; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, 450));
    signal?.throwIfAborted();
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(abort, read ? 12000 : 30000);
    try {
      const r = await fetch("/payroll/lab", {
        signal: controller.signal,
        cache: "no-store",
        ...(read
          ? {}
          : {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "Idempotency-Key": key ?? crypto.randomUUID(),
              },
              body: JSON.stringify(body),
            }),
      });
      if (read && !attempt && [502, 503, 504].includes(r.status)) {
        await r.body?.cancel();
        continue;
      }
      const data = await r.json().catch(() => null);
      if (!r.ok || !data?.ok)
        throw Error(
          data?.message ??
            (r.status === 403
              ? "Bạn không có quyền xem danh mục."
              : "Không truy cập được danh mục. Kiểm tra kết nối và tải lại."),
        );
      return data.data;
    } catch (e) {
      if (
        read &&
        !attempt &&
        !signal?.aborted &&
        (e instanceof TypeError || controller.signal.aborted)
      )
        continue;
      if (controller.signal.aborted || e instanceof TypeError)
        throw Error(
          read
            ? "Không kết nối được phòng thử. Kiểm tra máy chủ và tải lại."
            : "Chưa nhận được xác nhận. Kiểm tra kết nối trước khi thử lại.",
        );
      throw e;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
  }
}
const labels = {
  list: "Thành phần lương",
  trash: "Thùng rác",
  system: "Danh mục của hệ thống",
  pick: "Thêm từ thư viện",
};
const verbs = {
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
function readLayout(prefix: string, mode: boolean) {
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
  return layout(mode);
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
  const [advanced, mode] = useState(false),
    [view, arrange] = useState<Layout>(() => readLayout(prefix, false));
  const [criteria, showCriteria] = useState<{ only?: Column }>(),
    [overlay, show] = useState<"columns" | "sample" | "units" | "pick">(),
    [orgs, choose] = useState<string[]>([]);
  const [draft, edit] = useState<Draft>(),
    [formId, renew] = useState(0),
    [pending, ask] = useState<Exclude<Op, { action: "save" }>>(),
    [notice, say] = useState("");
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
    const fetchData = async () =>
      server
        ? stateSchema.parse(await request(undefined, undefined, signal))
        : readLocal();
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
    const timer = setTimeout(() => say(""), 3200);
    return () => clearTimeout(timer);
  }, [notice]);
  const { screen, rules } = filter,
    list = screen === "list",
    trash = screen === "trash";
  useEffect(() => {
    const url = new URL(location.href);
    if (url.searchParams.get("tab") !== "components") return;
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
  const page = all.slice(offset, offset + filter.size);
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
      localStorage.setItem(prefix + advanced, JSON.stringify(v));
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
        next = stateSchema.parse(
          await request({ task: "change", command }, retry.current.key),
        );
      } else {
        next = change(readLocal(), command);
        validateReferences(next);
        localStorage.setItem(storageKey, JSON.stringify(next));
      }
      update(next);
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
        ? await request({ task: "export", spec, version: catalog.revision })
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
    <div className="pc p-work">
      <div className="p-title">
        <div>
          <button
            className="p-back"
            onClick={list ? back : () => navigate("list")}
          >
            <ArrowLeft />
            {list ? "Bảng lương kỳ" : "Thành phần lương"}
          </button>
          <h1>{labels[screen]}</h1>
        </div>
        {catalog && (
          <div className="p-row p-tools">
            {list && (
              <>
                <button onClick={() => show("sample")}>
                  <ReceiptText />
                  Phiếu mẫu
                </button>
                <button onClick={() => navigate("system")}>
                  <BookOpen />
                  Thư viện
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
                  title="Thêm từ thư viện"
                  aria-label="Thêm từ thư viện"
                  onClick={picker}
                >
                  <ChevronDown />
                </button>
              </div>
            )}
            {admin && screen === "system" && (
              <button className="p-primary" onClick={picker}>
                <Plus />
                Thêm từ thư viện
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
        <p role="status">Đang mở danh mục…</p>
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
            <section className="p-box">
              <div className="p-toolbar">
                <label className="p-search">
                  <Search />
                  <input
                    type="search"
                    aria-label="Tìm thành phần"
                    placeholder="Tìm tên hoặc mã…"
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
                        : "Đơn vị"}
                      <ChevronDown />
                    </button>
                    <select
                      aria-label="Trạng thái"
                      value={filter.status}
                      onChange={(e) => patch({ status: e.target.value })}
                    >
                      <option value="">Mọi trạng thái</option>
                      <option>Đang theo dõi</option>
                      <option>Ngừng theo dõi</option>
                    </select>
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
                    <option value="">Tất cả loại thành phần</option>
                    {types.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                )}
                <button
                  onClick={() => showCriteria(criteria ? undefined : {})}
                  aria-pressed={!!criteria || !!rules.length}
                >
                  <Filter />
                  Lọc{rules.length ? " (" + rules.length + ")" : ""}
                </button>
                <div className="p-modes">
                  {[false, true].map((m) => (
                    <button
                      key={String(m)}
                      aria-pressed={m === advanced}
                      onClick={() => {
                        mode(m);
                        arrange(readLayout(prefix, m));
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
                    title="Xuất dòng đã chọn hoặc toàn bộ kết quả lọc"
                  >
                    <FileSpreadsheet />
                    Excel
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
              {!!selected.length && (
                <div className="p-row p-batch">
                  <button aria-label="Bỏ chọn" onClick={() => select([])}>
                    <X />
                    {selected.length} đã chọn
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
                      {active.some(
                        (r) =>
                          selected.includes(r.code) &&
                          r.status === "Đang theo dõi",
                      ) && (
                        <button onClick={() => queue("stop")}>
                          <PauseCircle />
                          Ngừng theo dõi
                        </button>
                      )}
                      {active.some(
                        (r) =>
                          selected.includes(r.code) &&
                          r.status === "Ngừng theo dõi",
                      ) && (
                        <button onClick={() => queue("resume")}>
                          <PlayCircle />
                          Theo dõi lại
                        </button>
                      )}
                      <button onClick={() => queue("remove")}>
                        <Trash2 />
                        Xóa
                      </button>
                    </>
                  )}
                </div>
              )}
              <div className="p-split-body">
                <div className="p-table-wrap">
                  {page.length ? (
                    <Sheet
                      {...{ page, filter, patch, selected, select }}
                      layout={view}
                      saveLayout={order}
                      columns={cols}
                      selectable={admin}
                      action={(a, r) =>
                        a === "clone" ? open(duplicate(r)) : queue(a, [r.code])
                      }
                      open={detail}
                      editable={admin && list}
                      criteria={(k) => showCriteria({ only: k })}
                    />
                  ) : (
                    <div className="p-empty">
                      <Boxes />
                      <h3>
                        {filtered
                          ? "Không có kết quả"
                          : trash
                            ? "Thùng rác trống"
                            : "Chưa có thành phần"}
                      </h3>
                      <button
                        onClick={() => navigate(filtered ? screen : "list")}
                      >
                        {filtered ? "Bỏ lọc" : "Về danh mục"}
                      </button>
                    </div>
                  )}
                  <div className="p-pages">
                    <b aria-live="polite">
                      {all.length ? offset + 1 : 0}–{offset + page.length} /{" "}
                      {all.length}
                    </b>
                    <select
                      aria-label="Số dòng mỗi trang"
                      value={filter.size}
                      onChange={(e) => patch({ size: Number(e.target.value) })}
                    >
                      {[25, 50, 100].map((n) => (
                        <option key={n} value={n}>
                          {n} dòng
                        </option>
                      ))}
                    </select>
                    <button
                      className="p-icon"
                      aria-label="Trang đầu"
                      disabled={!offset}
                      onClick={() => patch({ offset: 0 })}
                    >
                      <ChevronsLeft />
                    </button>
                    <button
                      className="p-icon"
                      aria-label="Trang trước"
                      disabled={!offset}
                      onClick={() => patch({ offset: offset - filter.size })}
                    >
                      <ChevronLeft />
                    </button>
                    <button
                      className="p-icon"
                      aria-label="Trang sau"
                      disabled={offset + page.length >= all.length}
                      onClick={() => patch({ offset: offset + filter.size })}
                    >
                      <ChevronRight />
                    </button>
                    <button
                      className="p-icon"
                      aria-label="Trang cuối"
                      disabled={offset + page.length >= all.length}
                      onClick={() =>
                        patch({
                          offset:
                            Math.floor((all.length - 1) / filter.size) *
                            filter.size,
                        })
                      }
                    >
                      <ChevronsRight />
                    </button>
                  </div>
                </div>
                {criteria && (
                  <Criteria
                    key={criteria.only ?? "all"}
                    only={criteria.only}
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
          {notice}
        </div>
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
            pending.codes.length +
            " thành phần đã chọn?" +
            (pending.action === "remove"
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
