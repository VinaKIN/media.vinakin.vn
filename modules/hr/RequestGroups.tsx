import { useState } from "react";
import {
  CalendarDays,
  Heart,
  Clock3,
  Plane,
  ClipboardList,
  ChevronRight,
  History,
  Search,
  SunMedium,
  BriefcaseBusiness,
} from "lucide-react";
import { type Kind, kinds } from "./types";
import { fold } from "./logic/import";
import { available } from "./logic/calendar";
import { Drawer, num, useHr } from "./ui";

const sections: [string, (Kind | "HALF")[]][] = [
  [
    "Nghỉ phép",
    [
      "NGHI_PHEP",
      "NGHI_KHONG_LUONG",
      "HALF",
      "KET_HON",
      "CON_KET_HON",
      "TANG",
      "OM",
      "THAI_SAN",
      "RIENG",
      "BU",
    ],
  ],
  ["Giờ làm và chấm công", ["DI_TRE", "VE_SOM", "CAP_NHAT_CONG", "LAM_THEM", "DANG_KY", "DOI_CA"]],
  ["Nơi làm việc", ["CONG_TAC", "TU_XA"]],
];
const labels = { ...kinds, HALF: "Nghỉ nửa ngày" };
export function RequestGroups() {
  const { db, me, show } = useHr();
  const [q, find] = useState("");
  const mine = db.forms.filter((f) => f.employee === me.id);
  const held = mine
    .filter((f) => f.kind === "NGHI_PHEP" && f.status === "Chờ duyệt")
    .reduce((a, b) => a + b.days, 0);
  const left = available(db, me);
  const recent = Array.from(
    new Set([...mine].sort((a, b) => b.at.localeCompare(a.at)).map((f) => f.kind)),
  ).slice(0, 3);
  const matches = sections.map(([name, ids]) => ({
    name,
    ids: ids.filter((id) => fold(labels[id]).includes(fold(q))),
  }));
  return (
    <Drawer title="Nhóm đề xuất">
      <label className="vk-search">
        <Search size={17} />
        <input
          type="search"
          value={q}
          onChange={(e) => find(e.target.value)}
          placeholder="Tìm kiếm loại đề xuất"
          aria-label="Tìm loại đề xuất"
        />
      </label>
      <div className="vk-balance">
        <b>Phép năm · {me.name}</b>
        <div>
          <span>{num(me.balance)} tổng</span>
          <span>{num(me.balance - left - held)} đã dùng</span>
          <span>{num(held)} đang giữ</span>
        </div>
        <progress value={Math.max(0, left)} max={me.balance || 1} />
        <b>Còn {num(left)} ngày</b>
      </div>
      {!q && recent.length > 0 && (
        <>
          <h3>Gần đây</h3>
          <div className="h-wrap">
            {recent.map((kind) => (
              <button key={kind} type="button" onClick={() => show({ type: "form", kind })}>
                <History size={15} />
                {kinds[kind]}
              </button>
            ))}
          </div>
        </>
      )}
      {matches.every((m) => !m.ids.length) && <p>Không tìm thấy loại đơn. Hãy thử từ khóa khác.</p>}
      {matches.map(
        ({ name, ids }, i) =>
          ids.length > 0 && (
            <section key={name} className="vk-group">
              <h3>{name}</h3>
              {ids.map((k) => {
                const Icon =
                  k === "HALF"
                    ? SunMedium
                    : k === "KET_HON" || k === "CON_KET_HON"
                      ? Heart
                      : k === "CONG_TAC"
                        ? Plane
                        : k === "TU_XA"
                          ? BriefcaseBusiness
                          : k === "CAP_NHAT_CONG"
                            ? ClipboardList
                            : i === 1
                              ? Clock3
                              : CalendarDays;
                const hint =
                  k === "KET_HON"
                    ? "03 ngày · Hưởng nguyên lương"
                    : k === "CON_KET_HON"
                      ? "01 ngày"
                      : k === "NGHI_PHEP" || k === "NGHI_KHONG_LUONG"
                        ? "Báo trước 2 ngày làm việc"
                        : "";
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() =>
                      show(
                        k === "HALF"
                          ? { type: "form", kind: "NGHI_PHEP", half: "Sáng" }
                          : { type: "form", kind: k },
                      )
                    }
                  >
                    <Icon size={18} />
                    <span>
                      {labels[k]}
                      {hint && <small>{hint}</small>}
                    </span>
                    <ChevronRight size={15} />
                  </button>
                );
              })}
            </section>
          ),
      )}
    </Drawer>
  );
}
