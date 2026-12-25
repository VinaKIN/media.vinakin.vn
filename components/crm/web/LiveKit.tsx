"use client";
import { csrfHeader } from "../../../lib/crm/csrf";
// Khung dùng chung của các màn live: gọi /api/web, danh sách từng trang, ngăn chi tiết và biểu mẫu.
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
import type { Option } from "../SalesUI";
import { MiniTable } from "../record/CustomerTabs";
import {
  formNames,
  noContactText,
  sourceNames,
} from "../../../lib/crm/web-view";
import { num, vi } from "../../../lib/crm/sales-calc";
import { sources } from "../../../lib/web/contract";
import { page, type meView, type WebCommand } from "../../../lib/web/live";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code = "",
  ) {
    super("api");
  }
}
export async function call<T extends z.ZodType>(
  shape: T,
  query: string,
  body?: WebCommand,
): Promise<z.infer<T>> {
  const res = await fetch("/api/web" + (query && "?" + query), {
    cache: "no-store",
    ...(body && {
      method: "POST",
      headers: { "Content-Type": "application/json", ...csrfHeader() },
      body: JSON.stringify(body),
    }),
  });
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok)
    throw new ApiError(
      res.status,
      z.object({ error: z.string() }).safeParse(data).data?.error,
    );
  return shape.parse(data);
}
export const denied = (e: unknown) =>
  e instanceof ApiError && [401, 403].includes(e.status);
const replies: Record<string, string> = {
  conflict:
    "Hồ sơ vừa được người khác sửa. Đã tải lại, hãy kiểm tra trước khi làm tiếp.",
  no_contact: noContactText,
  reason: "Nhập lý do trước khi lưu.",
  unassigned: "Chọn người phụ trách trước.",
  matches:
    "Có khách trùng điện thoại hoặc email. Chọn gắn vào khách đó hoặc tạo khách mới.",
  account_taken: "Tài khoản web này đã gắn với một đại lý.",
  not_found: "Không tìm thấy hồ sơ trong phạm vi của bạn.",
  denied: "Bạn không có quyền làm việc này.",
  asked: "Người này đã có yêu cầu xóa đang chờ duyệt.",
  converted: "Phiếu này đã thành khách hàng. Mở hồ sơ khách để làm tiếp.",
  erasing:
    "Người này đang chờ duyệt xóa dữ liệu. Chờ kết quả duyệt rồi làm tiếp.",
  erased:
    "Dữ liệu của khách này đã được xóa. Chọn khách khác hoặc tạo khách mới.",
  documents: "Xác nhận đã xem đơn hàng và công nợ của khách trước khi xóa.",
  phone: "Phiếu từ web cần có số điện thoại.",
  invalid_command:
    "Thông tin chưa đúng định dạng. Kiểm tra lại điện thoại, email.",
};
export const explain = (e: unknown) =>
  e instanceof ApiError
    ? (replies[e.code] ??
      (denied(e)
        ? replies.denied
        : e.status === 409
          ? replies.conflict
          : "Máy chủ chưa xử lý được yêu cầu. Hãy thử lại sau."))
    : "Chưa xác định kết quả. Hãy tải lại trước khi thử lại.";

export type Me = z.infer<typeof meView>;
export type Right = Me["rights"][number];
export type Ctx = {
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

export const entries = (o: Record<string, string>): Option[] =>
  Object.entries(o);
export const site = (s: string) =>
  sourceNames[s as keyof typeof sourceNames] ?? s;
export const formName = (f: string) =>
  formNames[f as keyof typeof formNames] ?? f;
export const siteOptions: Option[] = sources.map((s) => [s, sourceNames[s]]);

type Row = { id: string };
// Danh sách tải từng trang. Bộ lọc chỉ gồm mã trạng thái, không có dữ liệu cá nhân trên URL.
export function List<T extends z.ZodType<Row>>({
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
  detail?: (id: string, close: () => void, row: z.infer<T>) => ReactNode;
  before?: ReactNode;
}) {
  const [filter, choose] = useState<Record<string, string>>({}),
    [state, set] = useState<{ rows: z.infer<T>[]; next: number | null }>(),
    [failed, fail] = useState(""),
    [opened, open] = useState<z.infer<T>>(),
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
      call(
        page(shape),
        query + "&limit=" + size + (from ? "&before=" + from : ""),
      ).then(
        (p) => {
          if (mine !== turn.current) return;
          const rows = p.rows as z.infer<T>[];
          shown.current = (from ? shown.current : 0) + rows.length;
          set((old) => ({
            rows: from && old ? [...old.rows, ...rows] : rows,
            next: p.next,
          }));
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
                      <button
                        key="open"
                        type="button"
                        className="record"
                        onClick={() => {
                          c.clear();
                          open(r);
                        }}
                      >
                        {first}
                      </button>
                    ) : (
                      first
                    ),
                    ...rest,
                  ],
                };
              })}
              empty={
                Object.values(filter).some(Boolean)
                  ? "Không có hồ sơ khớp bộ lọc."
                  : empty
              }
            />
            {state.next && (
              <button type="button" onClick={() => fetchPage(state.next!)}>
                Tải thêm
              </button>
            )}
          </>
        )}
      </section>
      {opened &&
        detail?.(
          opened.id,
          () => open(undefined),
          state?.rows.find((r) => r.id === opened.id) ?? opened,
        )}
    </>
  );
}

export function Drawer({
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
export function Form({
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
export function useDetail<T extends z.ZodType>(
  c: Ctx,
  shape: T,
  query: string,
) {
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

const times: Record<string, string> = {
  any: "Bất kỳ",
  morning: "Buổi sáng",
  afternoon: "Buổi chiều",
  evening: "Buổi tối",
};
// Các trường còn lại của biểu mẫu, đã qua hợp đồng dữ liệu ở đầu nhận.
const extras = z
  .object({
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
    file_ref: z.object({
      ref: z.string(),
      type: z.string(),
      expires_at: z.string(),
    }),
    page: z.string(),
    utm_campaign: z.string(),
  })
  .partial();
export function formFacts(detail: unknown): [string, ReactNode][] {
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
        [
          vi(d.visit_date),
          d.visit_slot && times[d.visit_slot],
          d.visitors && d.visitors + " người",
        ]
          .filter(Boolean)
          .join(" · "),
    ],
    ["Công trình", d.project_name],
    ["Diện tích dự kiến", d.est_area_m2 && num(d.est_area_m2) + " m²"],
    [
      "Bản vẽ",
      d.file_ref &&
        d.file_ref.ref +
          " · " +
          d.file_ref.type +
          " · hết hạn " +
          vi(d.file_ref.expires_at),
    ],
    ["Trang gửi", d.page],
    ["Chiến dịch", d.utm_campaign],
  ];
  return items.filter(([, v]) => v);
}
