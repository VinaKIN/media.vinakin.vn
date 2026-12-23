"use client";
// Khách từ web khi chạy với phiên thật. Chỉ đọc /api/web, không dùng dữ liệu mẫu.
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { X } from "lucide-react";
import { z } from "zod";
import { Facts, Field, read, type Option } from "../SalesUI";
import { MiniTable, Status } from "../record/CustomerTabs";
import { clock } from "./LeadWeb";
import {
  codeNames,
  eventNames,
  formNames,
  noContactText,
  partyNames,
  purposeNames,
  sourceNames,
  stageLabel,
} from "../../../lib/crm/web-view";
import { cash, num, vi } from "../../../lib/crm/sales-calc";
import { purposes, sources, type Purpose } from "../../../lib/web/contract";
import { stages } from "../../../lib/web/rules";
import {
  channelsView,
  dealerRow,
  dossierRow,
  eventRow,
  leadRow,
  leadView,
  meView,
  page,
  requestRow,
  requestView,
  type WebCommand,
} from "../../../lib/web/live";

class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code = "",
  ) {
    super("api");
  }
}
async function call<T extends z.ZodType>(shape: T, query: string, body?: WebCommand): Promise<z.infer<T>> {
  const res = await fetch("/api/web" + (query && "?" + query), {
    cache: "no-store",
    ...(body && {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  });
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok)
    throw new ApiError(res.status, z.object({ error: z.string() }).safeParse(data).data?.error);
  return shape.parse(data);
}
const denied = (e: unknown) => e instanceof ApiError && [401, 403].includes(e.status);
const replies: Record<string, string> = {
  conflict: "Hồ sơ vừa được người khác sửa. Đã tải lại, hãy kiểm tra trước khi làm tiếp.",
  no_contact: noContactText,
  reason: "Nhập lý do trước khi lưu.",
  unassigned: "Chọn người phụ trách trước.",
  matches: "Có khách trùng điện thoại hoặc email. Chọn gắn vào khách đó hoặc tạo khách mới.",
  account_taken: "Tài khoản web này đã gắn với một đại lý.",
  not_found: "Không tìm thấy hồ sơ trong phạm vi của bạn.",
  denied: "Bạn không có quyền làm việc này.",
};
const explain = (e: unknown) =>
  e instanceof ApiError
    ? (replies[e.code] ??
      (denied(e) ? replies.denied : "Máy chủ chưa xử lý được yêu cầu. Hãy thử lại sau."))
    : "Chưa xác định kết quả. Hãy tải lại trước khi thử lại.";

type Me = z.infer<typeof meView>;
type Right = Me["rights"][number];
type Ctx = {
  can: (r: Right) => boolean;
  staff: Option[];
  person: (id: string | null) => string;
  /** Trả về true khi máy chủ đã ghi. */
  send: (c: WebCommand, done: string) => Promise<boolean>;
  busy: boolean;
  /** Tăng sau mỗi lần ghi để danh sách tải lại. */
  round: number;
  lost: () => void;
  notice: ReactNode;
  clear: () => void;
};

const leadNames = {
  new: "Mới",
  contacting: "Đang liên hệ",
  qualified: "Đủ điều kiện",
  converted: "Đã chuyển",
  rejected: "Không phù hợp",
} as const;
const requestNames = { open: "Chờ xét", accepted: "Đã duyệt", rejected: "Từ chối" } as const;
const outcomeNames = {
  applied: "Đã nhận",
  repeat: "Trùng",
  late: "Đến muộn",
  pending: "Chờ đối chiếu",
  failed: "Lỗi",
} as const;
const entries = (o: Record<string, string>): Option[] => Object.entries(o);
const site = (s: string) => sourceNames[s as keyof typeof sourceNames] ?? s;
const formName = (f: string) => formNames[f as keyof typeof formNames] ?? f;
const siteOptions: Option[] = sources.map((s) => [s, sourceNames[s]]);

const tabs: { name: string; right: Right; show: (c: Ctx) => ReactNode }[] = [
  { name: "Tiềm năng", right: "lead.read", show: (c) => <Leads c={c} /> },
  { name: "Hồ sơ web", right: "dossier.read", show: (c) => <Dossiers c={c} /> },
  { name: "Đại lý", right: "dealer.read", show: (c) => <DealerList c={c} /> },
  { name: "Chờ xét", right: "request.read", show: (c) => <Requests c={c} /> },
  { name: "Kết nối web", right: "event.read", show: (c) => <Events c={c} /> },
];

export function LiveWeb() {
  const [me, know] = useState<Me>(),
    [problem, fail] = useState<"denied" | "error">(),
    [tab, open] = useState(""),
    [busy, hold] = useState(false),
    [round, tick] = useState(0),
    [message, tell] = useState<{ ok: boolean; text: string }>();
  const load = useCallback(() => {
    call(meView, "view=me").then(
      (m) => {
        know(m);
        fail(undefined);
      },
      (e) => {
        know(undefined);
        fail(denied(e) ? "denied" : "error");
      },
    );
  }, []);
  useEffect(load, [load]);
  // Mất quyền giữa chừng thì bỏ hết dữ liệu đang hiện.
  const lost = useCallback(() => {
    know(undefined);
    fail("denied");
  }, []);
  if (!me)
    return (
      <section className="panel sx sx-stack" role="status" aria-busy={!problem}>
        <h2>
          {problem === "denied"
            ? "Không có quyền"
            : problem
              ? "Chưa tải được dữ liệu"
              : "Đang tải…"}
        </h2>
        {problem && (
          <>
            <p>
              {problem === "denied"
                ? "Chưa có phiên hợp lệ hoặc bạn chưa được cấp quyền xem khách từ web."
                : "Máy chủ chưa trả lời. Kiểm tra kết nối rồi thử lại."}
            </p>
            <button
              type="button"
              onClick={() => {
                fail(undefined);
                load();
              }}
            >
              Thử lại
            </button>
          </>
        )}
      </section>
    );
  const ctx: Ctx = {
    can: (r) => me.rights.includes(r),
    staff: me.staff.map((s, i) => [s.actor, s.label ?? "Nhân viên " + (i + 1)]),
    person: (id) => {
      if (!id) return "Chưa giao";
      const i = me.staff.findIndex((s) => s.actor === id);
      return i < 0 ? "Người khác" : (me.staff[i].label ?? "Nhân viên " + (i + 1));
    },
    async send(command, done) {
      hold(true);
      tell(undefined);
      try {
        const { outcome } = await call(z.object({ outcome: z.string().optional() }), "", command);
        const ok = outcome !== "failed";
        tell({ ok, text: ok ? done : "Xử lý lại vẫn lỗi. Sự kiện còn nguyên, báo người vận hành kiểm tra." });
        return ok;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) lost();
        tell({ ok: false, text: explain(e) });
        return false;
      } finally {
        hold(false);
        tick((n) => n + 1);
      }
    },
    busy,
    round,
    lost,
    notice: message && (
      <p className={message.ok ? "sx-good" : "sx-bad"} role={message.ok ? "status" : "alert"}>
        {message.text}
      </p>
    ),
    clear: () => tell(undefined),
  };
  const mine = tabs.filter((t) => ctx.can(t.right)),
    current = mine.find((t) => t.name === tab) ?? mine[0];
  return (
    <section className="sx sx-stack" aria-label="Khách từ web">
      <div className="sx-tabs">
        {mine.map((t) => (
          <button
            type="button"
            key={t.name}
            aria-pressed={t === current}
            onClick={() => {
              open(t.name);
              ctx.clear();
            }}
          >
            {t.name}
          </button>
        ))}
      </div>
      {ctx.notice}
      {current ? (
        <div key={current.name} className="sx-stack">
          {current.show(ctx)}
        </div>
      ) : (
        <p className="panel">Bạn chưa được cấp quyền xem danh sách nào.</p>
      )}
    </section>
  );
}

type Row = { id: string };
// Danh sách tải từng trang. Bộ lọc chỉ gồm mã trạng thái, không có dữ liệu cá nhân trên URL.
function List<T extends z.ZodType<Row>>({
  c,
  title,
  view,
  shape,
  head,
  cells,
  filters = [],
  empty,
  detail,
  before,
}: {
  c: Ctx;
  title: string;
  view: string;
  shape: T;
  head: string[];
  cells: (r: z.infer<T>) => ReactNode[];
  filters?: { name: string; label: string; options: Option[] }[];
  empty: string;
  detail?: (id: string, close: () => void) => ReactNode;
  before?: ReactNode;
}) {
  const [filter, choose] = useState<Record<string, string>>({}),
    [state, set] = useState<{ rows: z.infer<T>[]; next: number | null }>(),
    [failed, fail] = useState(""),
    [opened, open] = useState<string>(),
    turn = useRef(0),
    { round, lost } = c;
  const query = new URLSearchParams({
    view,
    ...Object.fromEntries(Object.entries(filter).filter(([, v]) => v)),
  }).toString();
  const shown = useRef(0);
  const fetchPage = useCallback(
    (from?: number) => {
      const mine = ++turn.current,
        // Sau khi ghi, tải lại đủ số dòng đang xem chứ không quay về trang đầu.
        size = from ? 25 : Math.min(100, Math.max(25, shown.current));
      call(page(shape), query + "&limit=" + size + (from ? "&before=" + from : "")).then(
        (p) => {
          if (mine !== turn.current) return;
          const rows = p.rows as z.infer<T>[];
          shown.current = (from ? shown.current : 0) + rows.length;
          set((old) => ({ rows: from && old ? [...old.rows, ...rows] : rows, next: p.next }));
          fail("");
        },
        (e) => {
          if (mine !== turn.current) return;
          if (denied(e)) return lost();
          set(undefined);
          fail("Chưa tải được danh sách.");
        },
      );
    },
    [query, shape, lost],
  );
  useEffect(() => fetchPage(), [fetchPage, round]);
  return (
    <>
      {before}
      <section className="panel sx-stack" aria-busy={!state && !failed}>
        <div className="section-title">
          <h2>{title}</h2>
          <div className="sx-line">
            {filters.map((f) => (
              <label key={f.name}>
                {f.label}{" "}
                <select
                  value={filter[f.name] ?? ""}
                  onChange={(e) => {
                    shown.current = 0;
                    choose({ ...filter, [f.name]: e.target.value });
                  }}
                >
                  <option value="">Tất cả</option>
                  {f.options.map((o) => {
                    const [v, l] = typeof o === "string" ? [o, o] : o;
                    return (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    );
                  })}
                </select>
              </label>
            ))}
          </div>
        </div>
        {failed ? (
          <p className="sx-bad" role="alert">
            {failed}{" "}
            <button type="button" onClick={() => fetchPage()}>
              Thử lại
            </button>
          </p>
        ) : !state ? (
          <p role="status">Đang tải…</p>
        ) : (
          <>
            <MiniTable
              title={title}
              head={head}
              rows={state.rows.map((r) => {
                const [first, ...rest] = cells(r);
                return {
                  key: r.id,
                  cells: [
                    detail ? (
                      <button key="open" type="button" className="record" onClick={() => {
                        c.clear();
                        open(r.id);
                      }}>
                        {first}
                      </button>
                    ) : (
                      first
                    ),
                    ...rest,
                  ],
                };
              })}
              empty={Object.values(filter).some(Boolean) ? "Không có hồ sơ khớp bộ lọc." : empty}
            />
            {state.next && (
              <button type="button" onClick={() => fetchPage(state.next!)}>
                Tải thêm
              </button>
            )}
          </>
        )}
      </section>
      {opened && detail?.(opened, () => open(undefined))}
    </>
  );
}

function Drawer({
  c,
  title,
  close,
  children,
}: {
  c: Ctx;
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = ref.current!,
      last = document.activeElement;
    node.showModal();
    return () => {
      node.close();
      if (last instanceof HTMLElement && last.isConnected) last.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="panel sx-dialog sx side"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="sx-frame">
        <header>
          <h2>{title}</h2>
          <button type="button" aria-label="Đóng" onClick={close}>
            <X size={18} />
          </button>
        </header>
        <div className="sx-body">
          {c.notice}
          {children}
        </div>
      </div>
    </dialog>
  );
}
function Form({
  c,
  title,
  save,
  onSave,
  children,
}: {
  c: Ctx;
  title: string;
  save: string;
  onSave: (f: FormData) => void;
  children: ReactNode;
}) {
  return (
    <form
      className="panel sx-stack"
      aria-label={title}
      onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        onSave(new FormData(e.currentTarget));
      }}
    >
      <h3>{title}</h3>
      <div className="sx-fields">{children}</div>
      <button type="submit" disabled={c.busy}>
        {save}
      </button>
    </form>
  );
}
// Chi tiết được đọc lại từ máy chủ sau mỗi lần ghi.
function useDetail<T extends z.ZodType>(c: Ctx, shape: T, query: string) {
  const [data, set] = useState<z.infer<T>>(),
    [failed, fail] = useState(false),
    { round, lost } = c;
  useEffect(() => {
    let active = true;
    call(shape, query).then(
      (d) => {
        if (!active) return;
        set(d as z.infer<T>);
        fail(false);
      },
      (e) => {
        if (!active) return;
        if (e instanceof ApiError && e.status === 401) return lost();
        set(undefined);
        fail(true);
      },
    );
    return () => {
      active = false;
    };
  }, [shape, query, round, lost]);
  return {
    data,
    wait: failed ? (
      <p className="sx-bad" role="alert">
        Không đọc được hồ sơ. Hồ sơ có thể đã chuyển sang người khác.
      </p>
    ) : (
      <p role="status">Đang tải…</p>
    ),
  };
}

type Match = { customer: string | null; label: string | null; code: string | null };
const matchName = (m: Match) => [m.code, m.label].filter(Boolean).join(" · ") || "Khách chưa có tên";
function Matches({
  c,
  matches,
  choose,
}: {
  c: Ctx;
  matches: Match[];
  choose: (customer: string) => void;
}) {
  const seen = matches.filter((m) => m.customer);
  if (!matches.length) return null;
  return (
    <section className="panel sx-stack" aria-label="Khách trùng">
      <h3>Trùng điện thoại hoặc email</h3>
      {seen.map((m) => (
        <div key={m.customer} className="sx-line">
          <span>{matchName(m)}</span>
          <button type="button" disabled={c.busy} onClick={() => choose(m.customer!)}>
            Gắn vào khách này
          </button>
        </div>
      ))}
      {seen.length < matches.length && (
        <p>Trùng với khách do người khác phụ trách. Báo QLKD để quyết định.</p>
      )}
      <small>Không tự gộp khách.</small>
    </section>
  );
}

function Leads({ c }: { c: Ctx }) {
  return (
    <List
      c={c}
      title="Khách tiềm năng từ web"
      view="leads"
      shape={leadRow}
      head={["Khách", "Nguồn", "Biểu mẫu", "Tỉnh", "Nhận lúc", "Phản hồi trước", "Phụ trách", "Trạng thái"]}
      empty="Chưa có khách nào gửi từ web."
      filters={[
        { name: "status", label: "Trạng thái", options: entries(leadNames) },
        { name: "source", label: "Nguồn", options: siteOptions },
        // Sale chỉ thấy khách của mình nên không cần lọc theo người.
        ...(c.can("lead.transfer")
          ? [{ name: "holder", label: "Phụ trách", options: [["none", "Chưa giao"], ...c.staff] as Option[] }]
          : []),
        { name: "overdue", label: "Phản hồi", options: [["1", "Quá hạn"]] },
      ]}
      cells={(l) => [
        l.name,
        site(l.source),
        formName(l.form),
        l.province ?? "—",
        clock(l.received_at),
        l.contact === false ? (
          <Status key="s" value="Từ chối liên hệ" />
        ) : l.status !== "new" ? (
          "—"
        ) : l.overdue ? (
          <Status key="s" value={"Quá hạn từ " + clock(l.respond_by)} />
        ) : (
          clock(l.respond_by)
        ),
        c.person(l.assignee),
        <Status key="t" value={leadNames[l.status]} />,
      ]}
      detail={(id, close) => <LeadDetail c={c} id={id} close={close} />}
    />
  );
}
function LeadDetail({ c, id, close }: { c: Ctx; id: string; close: () => void }) {
  const { data, wait } = useDetail(c, leadView, "view=lead&id=" + id);
  if (!data)
    return (
      <Drawer c={c} title="Khách tiềm năng" close={close}>
        {wait}
      </Drawer>
    );
  const l = data.lead,
    base = { id, version: l.version },
    done = l.status === "converted",
    update = c.can("lead.update");
  const convert = (more: { customer?: string; create?: true }) =>
    c.send({ op: "lead.convert", ...base, ...more }, "Đã tạo cơ hội.");
  return (
    <Drawer c={c} title={l.name} close={close}>
      {l.contact === false && (
        <p className="sx-bad" role="status">
          {noContactText}
        </p>
      )}
      {l.overdue && (
        <p className="sx-bad" role="status">
          Quá hạn phản hồi từ {clock(l.respond_by)}.
        </p>
      )}
      <Facts
        items={[
          ["Trạng thái", <Status key="s" value={leadNames[l.status]} />],
          ["Phụ trách", c.person(l.assignee)],
          ["Điện thoại", l.phone_raw],
          ["Email", l.email],
          ["Tỉnh", l.province],
          ["Đối tượng", l.party && (partyNames[l.party] ?? l.party)],
          ["Nguồn", site(l.source) + " · " + formName(l.form)],
          ["Nhận lúc", clock(l.received_at)],
          ["Phản hồi lần đầu", l.replied_at && clock(l.replied_at)],
          ["Nội dung", l.message],
          ...formFacts(l.detail),
          ...(l.reason ? [["Lý do", l.reason] as [string, ReactNode]] : []),
        ]}
      />
      {update && !done && (
        <>
          <Matches c={c} matches={data.matches} choose={(customer) => void convert({ customer })} />
          <div className="sx-line">
            {(["contacting", "qualified"] as const)
              .filter((s) => s !== l.status && l.contact !== false)
              .map((status) => (
                <button
                  key={status}
                  type="button"
                  disabled={c.busy}
                  onClick={() =>
                    void c.send({ op: "lead.status", ...base, status }, "Đã ghi: " + leadNames[status] + ".")
                  }
                >
                  {leadNames[status]}
                </button>
              ))}
            {l.assignee && (
              <button
                type="button"
                className="customer-button primary"
                disabled={c.busy}
                onClick={() => void convert({ create: true })}
              >
                {data.matches.length ? "Tạo khách mới và cơ hội" : "Chuyển thành cơ hội"}
              </button>
            )}
          </div>
          {!l.assignee && <p>Giao người phụ trách trước khi chuyển thành cơ hội.</p>}
        </>
      )}
      {done && <p className="sx-good">Đã có khách hàng và cơ hội từ phiếu này.</p>}
      {c.can("lead.transfer") && !done && (
        <Form
          key={"assign" + l.version}
          c={c}
          title="Giao người phụ trách"
          save="Giao"
          onSave={(f) =>
            void c.send({ op: "lead.assign", ...base, assignee: read(f, "assignee") }, "Đã giao người phụ trách.")
          }
        >
          <Field name="assignee" label="Người phụ trách" value={l.assignee ?? ""} options={c.staff} required />
        </Form>
      )}
      {update && !done && l.status !== "rejected" && (
        <Form
          key={"reject" + l.version}
          c={c}
          title="Không phù hợp"
          save="Ghi không phù hợp"
          onSave={(f) =>
            void c.send(
              { op: "lead.status", ...base, status: "rejected", reason: read(f, "reason") },
              "Đã ghi: Không phù hợp.",
            )
          }
        >
          <Field name="reason" label="Lý do" required />
        </Form>
      )}
      <section className="sx-stack">
        <h3>Sự đồng ý</h3>
        <MiniTable
          title="Lịch sử đồng ý"
          head={["Mục đích", "Kết quả", "Thời điểm", "Nguồn"]}
          empty="Khách chưa trả lời mục nào."
          rows={data.consents.map((x, i) => ({
            key: String(i),
            cells: [
              purposeNames[x.purpose],
              <Status key="s" value={x.granted ? "Đồng ý" : "Từ chối"} />,
              clock(x.at),
              x.by_staff ? "Nhân viên ghi" + (x.note ? ": " + x.note : "") : "Web",
            ],
          }))}
        />
      </section>
      {update && (
        <Form
          key={"consent" + data.consents.length}
          c={c}
          title="Ghi nhận khách đổi ý"
          save="Ghi nhận"
          onSave={(f) =>
            void c.send(
              {
                op: "lead.consent",
                id,
                purpose: read(f, "purpose") as Purpose,
                granted: read(f, "granted") === "yes",
                reason: read(f, "reason"),
              },
              "Đã ghi sự đồng ý.",
            )
          }
        >
          <Field name="purpose" label="Mục đích" options={purposes.map((p) => [p, purposeNames[p]])} required />
          <Field
            name="granted"
            label="Kết quả"
            options={[
              ["yes", "Đồng ý"],
              ["no", "Rút đồng ý"],
            ]}
            required
          />
          <Field name="reason" label="Căn cứ" hint="Ví dụ: khách nói qua điện thoại." required />
        </Form>
      )}
    </Drawer>
  );
}
const times: Record<string, string> = {
  any: "Bất kỳ",
  morning: "Buổi sáng",
  afternoon: "Buổi chiều",
  evening: "Buổi tối",
};
// Các trường còn lại của biểu mẫu, đã qua hợp đồng dữ liệu ở đầu nhận.
const extras = z.object({
  topic: z.string(),
  building_type: z.string(),
  door_interest: z.string(),
  systems: z.array(z.string()),
  best_time: z.string(),
  visit_date: z.string(),
  visit_slot: z.string(),
  visitors: z.number(),
  project_name: z.string(),
  est_area_m2: z.number(),
  file_ref: z.object({ ref: z.string(), type: z.string(), expires_at: z.string() }),
  page: z.string(),
  utm_campaign: z.string(),
}).partial();
function formFacts(detail: unknown): [string, ReactNode][] {
  const d = extras.safeParse(detail).data ?? {};
  const items: [string, ReactNode][] = [
    ["Chủ đề", d.topic],
    ["Loại công trình", d.building_type],
    ["Cửa quan tâm", d.door_interest],
    ["Hệ quan tâm", d.systems?.join(", ")],
    ["Giờ gọi thuận tiện", d.best_time && times[d.best_time]],
    [
      "Hẹn showroom",
      d.visit_date &&
        [vi(d.visit_date), d.visit_slot && times[d.visit_slot], d.visitors && d.visitors + " người"]
          .filter(Boolean)
          .join(" · "),
    ],
    ["Công trình", d.project_name],
    ["Diện tích dự kiến", d.est_area_m2 && num(d.est_area_m2) + " m²"],
    [
      "Bản vẽ",
      d.file_ref && d.file_ref.ref + " · " + d.file_ref.type + " · hết hạn " + vi(d.file_ref.expires_at),
    ],
    ["Trang gửi", d.page],
    ["Chiến dịch", d.utm_campaign],
  ];
  return items.filter(([, v]) => v);
}

function Dossiers({ c }: { c: Ctx }) {
  return (
    <List
      c={c}
      title="Hồ sơ đại lý trên web"
      view="dossiers"
      shape={dossierRow}
      head={["Hồ sơ", "Nguồn", "Đại lý", "Giai đoạn", "#Giá trị dự kiến", "Cập nhật", "Trạng thái"]}
      empty="Chưa có hồ sơ nào từ web."
      filters={[
        {
          name: "state",
          label: "Trạng thái",
          options: [
            ["pending", "Chờ đối chiếu"],
            ["linked", "Đã đối chiếu"],
          ],
        },
        { name: "source", label: "Nguồn", options: siteOptions },
      ]}
      cells={(d) => [
        d.dossier_code + (d.project_name ? " · " + d.project_name : ""),
        site(d.source),
        d.dealer ? (d.dealer_name ?? "Đại lý chưa có tên") : "Chưa gắn " + d.dealer_ref,
        d.stage ? stageLabel(d.stage) : "Chưa xếp: " + d.stage_raw,
        d.est_value_vnd === null ? "—" : num(d.est_value_vnd),
        clock(d.updated_at),
        <Status key="s" value={d.dealer && d.stage ? "Đã đối chiếu" : "Chờ đối chiếu"} />,
      ]}
      detail={(id, close) => <DossierDetail c={c} id={id} close={close} />}
    />
  );
}
function DossierDetail({ c, id, close }: { c: Ctx; id: string; close: () => void }) {
  const { data: d, wait } = useDetail(c, dossierRow, "view=dossier&id=" + id);
  if (!d)
    return (
      <Drawer c={c} title="Hồ sơ web" close={close}>
        {wait}
      </Drawer>
    );
  const base = { id, version: d.version },
    link = !d.dealer && c.can("dealer.approve") && c.can("dealer.read");
  return (
    <Drawer c={c} title={"Hồ sơ " + d.dossier_code} close={close}>
      <Facts
        items={[
          ["Công trình", d.project_name],
          ["Nguồn", site(d.source)],
          ["Đại lý", d.dealer ? (d.dealer_name ?? "Đại lý chưa có tên") : "Chưa gắn · mã web " + d.dealer_ref],
          ["Giai đoạn", d.stage ? stageLabel(d.stage) : "Chưa xếp: " + d.stage_raw],
          ["Ở giai đoạn này từ", clock(d.stage_since)],
          ["Giá trị dự kiến", d.est_value_vnd === null ? "" : cash(d.est_value_vnd)],
          ["Tỉnh", d.province],
          ["Thương hiệu", d.brand],
          ["Bản duyệt đang chờ", d.pending_approvals],
          ["Bản số", d.revision],
          ["Cập nhật", clock(d.updated_at)],
        ]}
      />
      <small>Giá trị dự kiến không cộng vào doanh số.</small>
      <a className="sx-link" href={d.dossier_url} target="_blank" rel="noopener noreferrer">
        Mở hồ sơ trên {site(d.source)}
      </a>
      {link && (
        <Form
          key={"link" + d.version}
          c={c}
          title="Gắn tài khoản web với đại lý"
          save="Gắn"
          onSave={(f) =>
            void c.send(
              { op: "dossier.link", ...base, dealer: read(f, "dealer") },
              "Đã gắn. Mọi hồ sơ của tài khoản này đã theo đại lý.",
            )
          }
        >
          <DealerField c={c} />
        </Form>
      )}
      {!d.stage && c.can("dossier.approve") && (
        <Form
          key={"stage" + d.version}
          c={c}
          title="Xếp giai đoạn"
          save="Xếp"
          onSave={(f) =>
            void c.send(
              { op: "dossier.stage", ...base, stage: read(f, "stage") as (typeof stages)[number]["id"] },
              "Đã xếp giai đoạn.",
            )
          }
        >
          <Field name="stage" label="Giai đoạn" options={stages.map((s) => [s.id, stageLabel(s.id)])} required />
        </Form>
      )}
    </Drawer>
  );
}

const dealerPage = page(dealerRow);
function DealerField({ c }: { c: Ctx }) {
  const { data } = useDetail(c, dealerPage, "view=dealers&limit=100");
  return (
    <Field
      name="dealer"
      label="Đại lý"
      options={(data?.rows ?? []).map((x) => [
        x.id,
        [x.code, x.name].filter(Boolean).join(" · ") || "Đại lý chưa có tên",
      ])}
      hint="Chưa có đại lý trong danh sách thì duyệt yêu cầu ở mục Chờ xét trước."
      required
    />
  );
}
function DealerList({ c }: { c: Ctx }) {
  return (
    <List
      c={c}
      title="Đại lý"
      view="dealers"
      shape={dealerRow}
      head={["Đại lý", "Mã cũ", "Tỉnh", "Tham gia", "Tài khoản web", "Trạng thái"]}
      empty="Chưa có đại lý nào."
      cells={(d) => [
        d.name ?? "Đại lý chưa có tên",
        d.code ?? "—",
        d.province ?? "—",
        d.joined.split("-").reverse().join("/"),
        d.accounts.map((a) => site(a.source) + ": " + a.ref).join(", ") || "Chưa gắn",
        <Status key="s" value={d.status === "active" ? "Đã mở" : "Tạm dừng"} />,
      ]}
    />
  );
}

function Requests({ c }: { c: Ctx }) {
  return (
    <List
      c={c}
      title="Yêu cầu mở tài khoản đại lý"
      view="requests"
      shape={requestRow}
      head={["Đơn vị", "Người liên hệ", "Nguồn", "Nhận lúc", "Trạng thái"]}
      empty="Chưa có yêu cầu nào."
      filters={[{ name: "status", label: "Trạng thái", options: entries(requestNames) }]}
      cells={(q) => [
        q.company,
        q.contact,
        site(q.source),
        clock(q.received_at),
        <Status key="s" value={requestNames[q.status]} />,
      ]}
      detail={(id, close) => <RequestDetail c={c} id={id} close={close} />}
    />
  );
}
function RequestDetail({ c, id, close }: { c: Ctx; id: string; close: () => void }) {
  const { data, wait } = useDetail(c, requestView, "view=request&id=" + id);
  if (!data)
    return (
      <Drawer c={c} title="Yêu cầu đại lý" close={close}>
        {wait}
      </Drawer>
    );
  const q = data.request,
    base = { id, version: q.version };
  const accept = (more: { customer?: string; assignee?: string }) =>
    void c.send({ op: "request.accept", ...base, ...more }, "Đã mở đại lý.");
  return (
    <Drawer c={c} title={q.company} close={close}>
      <Facts
        items={[
          ["Trạng thái", <Status key="s" value={requestNames[q.status]} />],
          ["Người liên hệ", q.contact],
          ["Điện thoại", q.phone_raw],
          ["Email", q.email],
          ["Tỉnh", q.province],
          ["Nguồn", site(q.source)],
          ["Nhận lúc", clock(q.received_at)],
          ["Người giới thiệu", q.sale_email],
          ["Ghi chú", q.note],
          ...(q.reason ? [["Lý do", q.reason] as [string, ReactNode]] : []),
        ]}
      />
      {q.status === "open" && c.can("request.approve") && (
        <>
          <Matches c={c} matches={data.matches} choose={(customer) => accept({ customer })} />
          <Form
            key={"accept" + q.version}
            c={c}
            title="Tạo khách mới và mở đại lý"
            save="Mở đại lý"
            onSave={(f) => accept({ assignee: read(f, "assignee") })}
          >
            <Field name="assignee" label="Người phụ trách" options={c.staff} required />
          </Form>
          <Form
            key={"reject" + q.version}
            c={c}
            title="Từ chối"
            save="Từ chối yêu cầu"
            onSave={(f) =>
              void c.send({ op: "request.reject", ...base, reason: read(f, "reason") }, "Đã từ chối yêu cầu.")
            }
          >
            <Field name="reason" label="Lý do" required />
          </Form>
        </>
      )}
    </Drawer>
  );
}

function Events({ c }: { c: Ctx }) {
  const { data, wait } = useDetail(c, channelsView, "view=channels");
  return (
    <List
      c={c}
      title="Sự kiện từ web"
      view="events"
      shape={eventRow}
      head={["Mã phiếu", "Nguồn", "Loại", "Nhận lúc", "Kết quả lúc nhận", "Ghi chú", "Xử lý"]}
      empty="Chưa nhận sự kiện nào."
      filters={[
        { name: "state", label: "Kết quả lúc nhận", options: entries(outcomeNames) },
        { name: "source", label: "Nguồn", options: siteOptions },
      ]}
      before={
        <section className="panel sx-stack">
          <h2>Kênh nhận dữ liệu</h2>
          {data ? (
            <MiniTable
              title="Kênh nhận dữ liệu"
              head={["Nguồn", "Trạng thái", "#Đã nhận", "#Trùng", "#Đến muộn", "#Khác nội dung", "#Chờ đối chiếu", "#Lỗi", "Gần nhất"]}
              empty="Chưa cấu hình kênh nào."
              rows={data.channels.map((x) => ({
                key: x.source,
                cells: [
                  site(x.source),
                  <Status key="s" value={x.enabled ? "Đã mở" : "Đang tắt"} />,
                  num(x.received),
                  num(x.duplicates),
                  num(x.late),
                  num(x.conflicts),
                  num(x.waiting),
                  num(x.failed),
                  x.last ? clock(x.last) : "—",
                ],
              }))}
            />
          ) : (
            wait
          )}
        </section>
      }
      cells={(e) => [
        e.ref,
        site(e.source),
        eventNames[e.type] ?? e.type,
        clock(e.received_at),
        <Status key="s" value={e.outcome === "failed" && !e.open ? "Đã xử lý lại" : outcomeNames[e.outcome]} />,
        e.outcome === "failed" ? "Mã lỗi " + e.code : e.code ? (codeNames[e.code] ?? e.code) : "—",
        e.open && c.can("event.replay") ? (
          <button
            key="r"
            type="button"
            disabled={c.busy}
            onClick={() => void c.send({ op: "event.retry", id: e.id }, "Đã xử lý lại sự kiện.")}
          >
            Xử lý lại
          </button>
        ) : (
          "—"
        ),
      ]}
    />
  );
}
