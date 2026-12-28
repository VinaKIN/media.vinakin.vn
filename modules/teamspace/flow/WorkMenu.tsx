import { useState, useEffect } from "react";
import {
  CircleHelp,
  ArrowRight,
  ChevronDown,
  CheckCheck,
  PanelTop,
  MousePointer2,
} from "lucide-react";
import type { View, Nav } from "../Workspace";
import { Drawer, type Context } from "../Forms";
import { move, steps } from "../logic/model";

const areas = [
  { title: "Bàn làm việc", pages: ["desk", "inbox", "hub", "ask"] },
  { title: "Công việc", pages: ["work", "board", "list"] },
  { title: "Đề xuất", pages: ["requests"] },
  {
    title: "Quy trình",
    pages: ["orders", "projects", "design", "runs", "automation"],
  },
  { title: "Mục tiêu", pages: ["goals", "scores"] },
];
type Entry = { id: string; title: string };
export function groupTabs<T extends Entry>(tabs: T[], id: string) {
  return areas.map((a) => ({
    ...tabs.find((t) => t.id === a.pages[0])!,
    title: a.title,
    active: a.pages.includes(id),
  }));
}
const labels: Record<string, string> = {
  desk: "Hôm nay",
  hub: "Điều hành",
  ask: "Trợ lý",
  work: "Bảng gọn",
  board: "Báo giá",
  list: "Danh sách báo giá",
  orders: "Đặt hàng",
  design: "Thiết kế",
  runs: "Phiếu vận hành",
  inbox: "Hộp việc",
  goals: "Mục tiêu và KPI",
};
export function WorkMenu({
  v,
  nav,
  tabs,
  roles,
}: {
  v: View;
  nav: Nav;
  tabs: Entry[];
  roles: Record<string, string>;
}) {
  const [guide, set] = useState(false);
  useEffect(() => {
    const selected = document.querySelector<HTMLElement>(
      ".w3-sub button[aria-current=page]",
    );
    if (selected?.parentElement)
      selected.parentElement.scrollLeft = Math.max(
        0,
        selected.offsetLeft - selected.parentElement.offsetLeft - 16,
      );
  }, [v.tab]);
  const area = areas.find((a) => a.pages.includes(v.tab))!;
  const go = (tab: string, role = v.role, unit = "") => {
    set(false);
    nav({ tab, unit, role, view: "", q: "", metric: "" });
  };
  return (
    <>
      <div className="w3-nav">
        <div aria-label="Chế độ xem" className="w3-sub">
          {area.pages.length === 1 ? (
            <strong>Workflow / Đề xuất</strong>
          ) : (
            area.pages.map((id) => {
              const entry = tabs.find((t) => t.id === id);
              return (
                entry && (
                  <button
                    key={id}
                    aria-current={id === v.tab ? "page" : undefined}
                    onClick={() => go(id)}
                  >
                    {labels[id] || entry.title}
                  </button>
                )
              );
            })
          )}
        </div>
        <div className="w3-right">
          <label className="w3-role">
            <span>Vai thử</span>
            <select
              aria-label="Xem với vai trò mẫu"
              value={v.role}
              onChange={(e) =>
                go(
                  ["design", "runs", "automation"].includes(v.tab)
                    ? "work"
                    : v.tab,
                  e.target.value,
                )
              }
            >
              {Object.entries(roles).map(([k, x]) => (
                <option key={k} value={k}>
                  {x}
                </option>
              ))}
            </select>
            <ChevronDown size={14} />
          </label>
          <button className="w3-guide" onClick={() => set(true)}>
            <CircleHelp size={17} />
            Hướng dẫn
          </button>
        </div>
      </div>
      {guide && (
        <Drawer
          title="Bắt đầu với Workflow"
          dirty={false}
          error=""
          close={() => set(false)}
        >
          <div className="wf w3-tour">
            <section>
              <PanelTop />
              <h3>1. Tìm việc đến lượt mình</h3>
              <p>
                Chọn Bảng gọn, sau đó chọn Đến lượt tôi. Việc quá hạn có nhãn
                đỏ. Chạm tên thẻ để xem hồ sơ và lịch sử.
              </p>
              <button
                className="ts-btn"
                onClick={() => go("work", v.role, "mine")}
              >
                Xem việc của tôi <ArrowRight size={16} />
              </button>
            </section>
            <section>
              <MousePointer2 />
              <h3>2. Chuyển đúng bước</h3>
              <p>
                Kéo vào cột có chữ “Thả tại đây” hoặc bấm nút trên thẻ. Nếu còn
                thiếu thông tin, điền vào ô được yêu cầu. Kéo trong cùng cột chỉ
                đổi thứ tự của bạn.
              </p>
              <button className="ts-btn" onClick={() => go("board")}>
                Thử với báo giá
              </button>
            </section>
            <section>
              <CheckCheck />
              <h3>3. Theo dõi kết quả</h3>
              <p>
                Trên Đề xuất, nhân viên có thể lưu nháp hoặc gửi duyệt. Đổi vai
                thử để xem phiếu đến lượt từng người. Duyệt xong sẽ có việc mới
                trên Bảng gọn.
              </p>
              <button className="ts-btn" onClick={() => go("requests")}>
                Mở đề xuất
              </button>
            </section>
            <small>
              Đây là bản thử. Dữ liệu chỉ dùng trên máy này. Không gửi thông
              báo, thanh toán hay xuất kho thật.
            </small>
          </div>
        </Drawer>
      )}
    </>
  );
}
export const quoteCTA = [
  "Bàn giao kinh doanh",
  "Chuyển gửi báo giá",
  "Xác nhận hoàn thành",
  "Xem kết quả",
];
export function QuickQuote({
  b,
  today,
  id,
  role,
  save,
  dirty,
  warn,
}: Context & { role: string; id: string; warn: (text: string) => void }) {
  const t = b.tasks.find((t) => t.id === id);
  if (
    !t ||
    t.cancel ||
    t.stage >= 3 ||
    !(role === "manager" || role === (t.stage === 0 ? t.tech : t.sales))
  )
    return (
      <p className="ts-body">Việc này không thể chuyển tiếp ở vai hiện tại.</p>
    );
  return (
    <form
      className="wf w3-form"
      onChange={() => {
        dirty();
        warn("");
      }}
      onSubmit={(e) => {
        e.preventDefault();
        const next = structuredClone(b);
        try {
          move(
            next,
            t.id,
            "next",
            today,
            role,
            "",
            Number(
              String(new FormData(e.currentTarget).get("area") || "").replace(
                ",",
                ".",
              ),
            ),
          );
          save(next, t.id + " · Đã chuyển sang " + steps[t.stage + 1]);
        } catch (error) {
          warn(
            error instanceof Error
              ? error.message
              : "Kiểm tra thông tin bàn giao.",
          );
        }
      }}
    >
      <small>
        {id} · {steps[t.stage]}
      </small>
      <h2>{t.name}</h2>
      <p>
        {t.stage === 2
          ? "Hoàn tất công việc và ghi điểm theo kỳ đủ điều kiện."
          : "Chuyển sang " +
            steps[t.stage + 1] +
            " · " +
            b.staff.find((p) => p.id === t.sales)?.name}
      </p>
      {!t.stage && (
        <label className="wf-field">
          Diện tích thực đo (m²)
          <input
            name="area"
            inputMode="decimal"
            required
            placeholder="Ví dụ 12,5"
            maxLength={14}
          />
        </label>
      )}
      <button className="ts-btn ts-main">
        {quoteCTA[t.stage]} <ArrowRight size={16} />
      </button>
    </form>
  );
}
