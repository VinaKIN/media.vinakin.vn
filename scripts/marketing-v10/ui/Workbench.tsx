import { useState } from "react";
import { ArrowRight, ListChecks, Plus, ScanSearch, X } from "lucide-react";
import { type Action, type Desk, emptyDesk } from "../desk";
import { Drawer } from "./Leads";
import { localMoment } from "../operations";
import { type Ctx, type Destination, options, val } from "./kit";
import { CampaignCare, Knowledge, Reconciliation } from "./WorkspaceTools";
import { Diagnostics } from "./Diagnostics";

export type Props = {
  ctx: Ctx;
  page: Destination;
  d: Desk;
  exec: (c: Action) => Promise<boolean>;
};
export const guides: Record<Destination, [string, Destination, Destination]> = {
  Dashboard: ["Rà soát việc bị trễ", "Lead Data", "Báo cáo"],
  "Báo cáo": ["Đối soát doanh số", "CRM Kinh doanh", "Chi phí"],
  "Chi phí": ["Kiểm tra phân bổ", "Chiến dịch", "Báo cáo"],
  "Bắt đầu sử dụng": ["Kiểm tra sẵn sàng", "Cài đặt", "Form"],
  "Studio nội dung": ["Phiên bản & duyệt bài", "Tri thức AI", "Lịch đăng"],
  "Lịch đăng": ["Rà soát lịch đăng", "Studio nội dung", "Chiến dịch"],
  "Landing page": ["Kiểm tra đường dẫn", "Form", "URL tracking"],
  Form: ["Kiểm tra tiếp nhận", "Lead Data", "Workflow"],
  Banner: ["Kiểm tra trang đích", "Landing page", "CTA"],
  CTA: ["So sánh nút kêu gọi", "URL tracking", "Landing page"],
  "Chiến dịch": ["Hồ sơ chiến dịch", "Chi phí", "Báo cáo"],
  Email: ["Kiểm tra trước khi gửi", "Nhóm liên hệ", "Workflow"],
  "Zalo ZNS": ["Kiểm tra mẫu & liên hệ", "Trung tâm kết nối", "Workflow"],
  "SMS Brandname": ["Kiểm tra số & nội dung", "Nhóm liên hệ", "Workflow"],
  Workflow: ["Chăm sóc đa kênh", "Email", "Liên hệ"],
  "URL tracking": ["Truy nguồn khách", "Chiến dịch", "Lead Data"],
  "Hộp thư": ["Gắn vào nhu cầu hiện có", "Lead Data", "Trung tâm Chatbot"],
  "Lead Data": ["Kiểm tra bàn giao", "Liên hệ", "CRM Kinh doanh"],
  "Liên hệ": ["Lịch sử chăm sóc", "Nhóm liên hệ", "Hộp thư"],
  "Nhóm liên hệ": ["Kiểm tra trùng nhóm", "Liên hệ", "Email"],
  "Điểm tiềm năng": ["Đối chiếu điểm & chuyển đổi", "Lead Data", "Workflow"],
  "CRM Kinh doanh": ["Đối soát doanh số", "Lead Data", "Báo cáo"],
  GERTIO: ["Đối chiếu đại lý GERTIO", "Trung tâm kết nối", "CRM Kinh doanh"],
  ROMADIO: ["Đối chiếu đại lý ROMADIO", "Trung tâm kết nối", "CRM Kinh doanh"],
  "Trung tâm kết nối": ["Kiểm tra kênh nhận", "Hộp thư", "Cài đặt"],
  "Tri thức AI": ["Duyệt kho trả lời", "Trung tâm Chatbot", "Studio nội dung"],
  "Trung tâm Chatbot": ["Thử tư vấn", "Tri thức AI", "Hộp thư"],
  "Cài đặt": ["Lịch sử cấu hình", "Trung tâm kết nối", "Bắt đầu sử dụng"],
};

function Tasks({ ctx, d, page, exec }: Props) {
  const [adding, edit] = useState(false);
  const [all, show] = useState(false);
  const rows = d.work
    .filter(
      (w) =>
        (page === "Dashboard" || w.page === page) &&
        (all || w.state !== "Hoàn tất"),
    )
    .sort((a, b) => a.due - b.due);
  return (
    <>
      <div className="opLine">
        <button className="btn primary" onClick={() => edit(!adding)}>
          {adding ? <X /> : <Plus />}
          {adding ? "Đóng" : "Giao việc"}
        </button>
        <label className="opsCheck">
          <input
            type="checkbox"
            checked={all}
            onChange={(e) => show(e.target.checked)}
          />
          Cả việc đã xong
        </label>
      </div>
      {adding && (
        <form
          className="opBox"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (
              await exec({
                kind: "work",
                title: val(f, "title"),
                owner:
                  val(f, "owner") === "Marketing" ? "Marketing" : "Giám đốc",
                page,
                lead: val(f, "lead") || undefined,
                campaign: val(f, "campaign"),
                due: Date.parse(val(f, "due") + "+07:00"),
              })
            )
              edit(false);
          }}
        >
          <label>
            Việc cần làm
            <input
              name="title"
              maxLength={240}
              defaultValue={guides[page][0]}
              required
            />
          </label>
          <label>
            Giao cho
            <select name="owner">{options(["Marketing", "Giám đốc"])}</select>
          </label>
          <label>
            Hạn xử lý · giờ Việt Nam
            <input
              name="due"
              type="datetime-local"
              defaultValue={new Date(ctx.now + 8 * 3600000)
                .toISOString()
                .slice(0, 16)}
              required
            />
          </label>
          <label>
            Chiến dịch
            <select name="campaign" defaultValue={ctx.cid}>
              {ctx.m.campaigns.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Nhu cầu liên quan
            <select name="lead">
              <option value="">Không gắn khách</option>
              {ctx.tickets.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.id} · {t.name} · {t.interest}
                </option>
              ))}
            </select>
          </label>
          <button className="btn primary">Lưu việc</button>
        </form>
      )}
      {!rows.length && !adding && (
        <p>
          Chưa có việc trong danh sách này. Giao việc kèm người nhận và hạn xử
          lý để theo dõi trên Dashboard.
        </p>
      )}
      {rows.map((w) => {
        const t = ctx.tickets.find((t) => t.id === w.lead);
        return (
          <section className="opBox" key={w.id}>
            <small>
              {w.page} · {w.owner} · {w.state}
            </small>
            <b>{w.title}</b>
            <span
              className={
                w.state !== "Hoàn tất" && ctx.now > w.due ? "opWarn" : ""
              }
            >
              {w.state !== "Hoàn tất" && ctx.now > w.due
                ? "Quá hạn · "
                : "Hạn "}
              {localMoment(w.due)}
            </span>
            {t && (
              <button className="link" onClick={() => ctx.pick(t)}>
                {t.id} · {t.name}
              </button>
            )}
            {w.owner === ctx.seat &&
              w.state !== "Hoàn tất" &&
              (w.state === "Đang làm" ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const data = new FormData(e.currentTarget);
                    void exec({
                      kind: "move",
                      id: w.id,
                      action: data.has("back") ? "Trả lại" : "Hoàn tất",
                      note: val(data, "note"),
                    });
                  }}
                >
                  <input
                    name="note"
                    placeholder="Kết quả hoặc lý do trả"
                    required
                    maxLength={240}
                  />
                  <label className="opsCheck">
                    <input name="back" type="checkbox" />
                    Trả lại người giao
                  </label>
                  <button className="btn">Ghi kết quả</button>
                </form>
              ) : (
                <button
                  className="btn"
                  onClick={() =>
                    exec({ kind: "move", id: w.id, action: "Nhận việc" })
                  }
                >
                  Nhận việc
                </button>
              ))}
            <details>
              <summary>Nhật ký · {w.log.length}</summary>
              {w.log.map((l, i) => (
                <p key={i}>{l}</p>
              ))}
            </details>
          </section>
        );
      })}
    </>
  );
}

export function Workbench({ ctx, page, exec }: Omit<Props, "d">) {
  const d = ctx.m.desk ?? emptyDesk();
  const [mode, open] = useState("");
  const [title, next, other] = guides[page];
  const work = d.work.filter(
    (w) => (page === "Dashboard" || w.page === page) && w.state !== "Hoàn tất",
  );
  const late = work.filter((w) => w.due < ctx.now).length;
  const props = {
    ctx: {
      ...ctx,
      pick: (t) => {
        open("");
        ctx.pick(t);
      },
      go: (p) => {
        open("");
        ctx.go(p);
      },
    },
    page,
    exec,
    d,
  } satisfies Props;
  return (
    <div className="workBench">
      <button className="link" onClick={() => open(title)}>
        <ScanSearch size={17} />
        {title}
      </button>
      <button className="link" onClick={() => open("Việc cần làm")}>
        <ListChecks size={17} />
        Việc cần làm · {work.length} · {page==="Dashboard"?"Tất cả mục":"Trong mục này"}
        {!!late && <b className="opWarn">{late} trễ</b>}
      </button>
      {mode && (
        <Drawer
          title={mode}
          close={() => open("")}
          wide={
            mode === title &&
            ["Báo cáo", "CRM Kinh doanh", "Workflow"].includes(page)
          }
        >
          <div className="opTools">
            <div className="opLine">
              {[title, "Việc cần làm"].map((x) => (
                <button
                  className={"chip " + (x === mode ? "on" : "")}
                  key={x}
                  onClick={() => open(x)}
                >
                  {x}
                </button>
              ))}
            </div>
            {mode !== title ? (
              <Tasks {...props} />
            ) : page === "Workflow" ? (
              <CampaignCare {...props} />
            ) : page === "Báo cáo" || page === "CRM Kinh doanh" ? (
              <Reconciliation {...props} />
            ) : page === "Tri thức AI" || page === "Trung tâm Chatbot" ? (
              <Knowledge {...props} />
            ) : (
              <Diagnostics {...props} />
            )}
            <div className="opLine">
              {[next, other].map((p) => (
                <button
                  className="link"
                  key={p}
                  onClick={() => props.ctx.go(p)}
                >
                  {p}
                  <ArrowRight size={16} />
                </button>
              ))}
            </div>
          </div>
        </Drawer>
      )}
    </div>
  );
}
