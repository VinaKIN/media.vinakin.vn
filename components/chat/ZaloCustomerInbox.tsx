import { useState } from "react";
import { MessageCircle } from "lucide-react";
import {
  addDraft,
  filterCare,
  orderStep,
  replyStep,
  samples,
  sampleProjects,
  suggestOrder,
  type CareRole,
  type CareState,
  type CareThread,
} from "../../lib/group/zalo-care-preview";
const labels = {
  waiting: "Chờ phản hồi",
  working: "Đang chăm sóc",
  closed: "Đã hoàn tất",
};
const templates = [
  "Cảm ơn anh/chị. VinaKIN đã tiếp nhận yêu cầu.",
  "Em sẽ kiểm tra thông tin và gửi lại báo giá.",
  "Anh/chị vui lòng xác nhận số lượng và kích thước cần tư vấn.",
];
export function ZaloCustomerInbox() {
  const [threads, write] = useState(samples),
    [selected, choose] = useState("KH-MAU-01"),
    [role, setRole] = useState<CareRole>("employee"),
    [query, search] = useState(""),
    [filter, setFilter] = useState<"all" | CareState | "group">("all"),
    [draft, setDraft] = useState(""),
    [notice, setNotice] = useState("");
  const visible = filterCare(threads, query, filter),
    t = visible.find((x) => x.id === selected);
  function update(next: CareThread | null, message: string) {
    if (!next) {
      setNotice("Chưa đủ điều kiện thực hiện thao tác mẫu.");
      return false;
    }
    write((old) => old.map((x) => (x.id === next.id ? next : x)));
    setNotice(message);
    return true;
  }
  return (
    <div className="vc-zalo-inbox">
      <div className="vc-zalo-preview-bar">
        <strong>Hộp thư chăm sóc khách hàng</strong>
        <span className="vc-zalo-state">Dữ liệu mẫu · Không gửi Zalo thật</span>
        <label>
          Vai trò thử{" "}
          <select
            value={role}
            onChange={(e) =>
              setRole(e.target.value === "manager" ? "manager" : "employee")
            }
          >
            <option value="employee">Nhân viên</option>
            <option value="manager">Quản lý</option>
          </select>
        </label>
      </div>
      <div className="vc-zalo-metrics">
        <span>
          <strong>{threads.length}</strong> Hội thoại
        </span>
        <span>
          <strong>{threads.filter((x) => x.state === "waiting").length}</strong>{" "}
          Chờ phản hồi
        </span>
        <span>
          <strong>{threads.filter((x) => x.kind === "group").length}</strong>{" "}
          Nhóm công trình
        </span>
      </div>
      <div className="vc-zalo-grid">
        <section className="vc-zalo-section">
          <label>
            Tìm hội thoại{" "}
            <input
              type="search"
              value={query}
              onChange={(e) => search(e.target.value)}
              placeholder="Khách hàng, công trình"
            />
          </label>
          <label>
            Trạng thái{" "}
            <select
              value={filter}
              onChange={(e) => {
                const v = e.target.value;
                setFilter(
                  v === "waiting" ||
                    v === "working" ||
                    v === "closed" ||
                    v === "group"
                    ? v
                    : "all",
                );
              }}
            >
              <option value="all">Tất cả</option>
              <option value="waiting">Chờ phản hồi</option>
              <option value="working">Đang chăm sóc</option>
              <option value="closed">Đã hoàn tất</option>
              <option value="group">Nhóm công trình</option>
            </select>
          </label>
          {visible.map((x) => (
            <button
              className="vc-zalo-thread"
              aria-pressed={x.id === selected}
              key={x.id}
              onClick={() => {
                choose(x.id);
                setDraft("");
                setNotice("");
              }}
            >
              <MessageCircle size={17} />
              <span>
                <strong>{x.name}</strong>
                <small>
                  {x.kind === "group" ? "Nhóm" : "Cá nhân"} · {labels[x.state]}
                </small>
              </span>
            </button>
          ))}
          {!visible.length && <p>Không có hội thoại phù hợp.</p>}
        </section>
        <section className="vc-zalo-section">
          <h3>{t?.name ?? "Chọn hội thoại"}</h3>
          {t && (
            <>
              <p>Bot VinaKIN · {labels[t.state]}</p>
              <div className="vc-zalo-messages">
                {t.incoming.map((m, i) => (
                  <div className="vc-zalo-bubble" key={i}>
                    <small>Khách hàng mẫu</small>
                    <p>{m}</p>
                  </div>
                ))}
                {t.replies.map((r) => (
                  <div className="vc-zalo-bubble outgoing" key={r.id}>
                    <small>
                      {r.state === "draft"
                        ? "Nháp chờ duyệt"
                        : r.state === "approved"
                          ? "Đã duyệt mẫu"
                          : "Gửi mô phỏng — chưa gửi Zalo"}
                    </small>
                    <p>{r.text}</p>
                    {role === "manager" && r.state === "draft" && (
                      <button
                        onClick={() =>
                          update(
                            replyStep(t, role, r.id, "approve"),
                            "Đã duyệt nội dung mẫu.",
                          )
                        }
                      >
                        Duyệt nháp
                      </button>
                    )}
                    {role === "employee" && r.state === "approved" && (
                      <button
                        onClick={() =>
                          update(
                            replyStep(t, role, r.id, "simulate"),
                            "Đã mô phỏng gửi. Không gọi Zalo.",
                          )
                        }
                      >
                        Gửi mô phỏng
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {role === "employee" && (
                <>
                  <label>
                    Mẫu phản hồi
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) setDraft(e.target.value);
                      }}
                    >
                      <option value="">Chọn mẫu</option>
                      {templates.map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Soạn phản hồi thử
                    <textarea
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      maxLength={2000}
                      rows={3}
                      placeholder="Chỉ nhập nội dung mẫu"
                    />
                  </label>
                  <button
                    className="vc-zalo-primary"
                    disabled={!draft.trim()}
                    onClick={() => {
                      if (
                        update(
                          addDraft(
                            t,
                            role,
                            `reply-${t.replies.length + 1}`,
                            draft,
                          ),
                          "Đã tạo nháp mẫu, chờ quản lý duyệt.",
                        )
                      )
                        setDraft("");
                    }}
                  >
                    Lập nháp
                  </button>
                </>
              )}
            </>
          )}
        </section>
        <section className="vc-zalo-section">
          <h3>CRM & đơn hàng</h3>
          {t && (
            <>
              <label>
                Người phụ trách
                <select
                  disabled={role !== "manager"}
                  value={t.owner}
                  onChange={(e) =>
                    update({ ...t, owner: e.target.value }, "Đã phân công mẫu.")
                  }
                >
                  <option>NV-MAU-01</option>
                  <option>NV-MAU-02</option>
                </select>
              </label>
              <label>
                Trạng thái
                <select
                  value={t.state}
                  onChange={(e) => {
                    const s = e.target.value;
                    if (s === "waiting" || s === "working" || s === "closed")
                      update({ ...t, state: s }, "Đã cập nhật mẫu.");
                  }}
                >
                  {Object.entries(labels).map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <strong>Liên kết công trình mẫu</strong>
              {sampleProjects.map((p) => (
                <label className="vc-zalo-check" key={p}>
                  <input
                    type="checkbox"
                    checked={t.projects.includes(p)}
                    onChange={(e) =>
                      update(
                        {
                          ...t,
                          projects: e.target.checked
                            ? [...t.projects, p]
                            : t.projects.filter((x) => x !== p),
                        },
                        "Đã cập nhật liên kết mẫu.",
                      )
                    }
                  />
                  {p}
                </label>
              ))}
              <h3>Đơn hàng đề xuất</h3>
              <p>Nhận dạng mã hàng và số lượng theo quy tắc, chưa dùng AI.</p>
              {!t.order ? (
                <button
                  disabled={role !== "employee"}
                  onClick={() =>
                    update(suggestOrder(t, role), "Đã tạo đề xuất mẫu.")
                  }
                >
                  Bóc tách mã hàng mẫu
                </button>
              ) : (
                <>
                  <p>
                    {t.order.sku} × {t.order.qty}
                  </p>
                  <span className="vc-zalo-state">
                    {t.order.state === "suggested"
                      ? "Chờ xác nhận"
                      : t.order.state === "confirmed"
                        ? "Chờ quản lý duyệt"
                        : "Đã duyệt mẫu — chưa tạo đơn thật"}
                  </span>
                  {((t.order.state === "suggested" && role === "employee") ||
                    (t.order.state === "confirmed" && role === "manager")) && (
                    <button
                      onClick={() =>
                        update(orderStep(t, role), "Đã xử lý đơn nháp mẫu.")
                      }
                    >
                      {role === "employee" ? "Xác nhận" : "Duyệt đơn nháp"}
                    </button>
                  )}
                </>
              )}
            </>
          )}
        </section>
      </div>
      <p role="status" aria-live="polite">
        {notice}
      </p>
    </div>
  );
}
