import { useState } from "react";
import {
  SlidersHorizontal,
  ArrowUpRight,
  FileCheck2,
  Target,
  Users,
  Wallet,
  Plus,
} from "lucide-react";
import { useStudio, Grip, Drop, Tabs, Heading } from "./kit";
import type { Layout, Right } from "./domain";
const desks = [
  "Trưởng phòng",
  "Content và SEO",
  "Thiết kế và Video",
  "Quảng cáo",
  "CSKH và Kinh doanh",
];
const labels = [
  "Chờ duyệt",
  "KPI tháng",
  "Lead từ nội dung",
  "Ngân sách",
  "Bài của tôi",
  "Từ khóa top 10",
  "Góp ý chờ sửa",
  "Video đang dựng",
  "Chi quảng cáo hôm nay",
  "Phản hồi đầu tiên",
  "Lượt nhận trong kế hoạch chờ kiểm tra",
  "Đề nghị chờ duyệt",
  "AI Agents",
  "Kho ý tưởng",
  "Brief mới",
  "Quảng cáo cần xem",
  "Hội thoại chờ trả lời",
  "Lead vừa nhận",
  "Tải công việc của nhóm",
  "Lead theo thương hiệu",
  "Từ khóa cần đẩy",
  "Chi phí mỗi lead",
  "Giờ độc giả hoạt động",
  "Lịch gọi trong ngày",
  "Kho hình mới nhất",
];
const defaults = [
  [0, 1, 2, 3, 11, 18, 19, 12, 22, 15, 16],
  [4, 5, 6, 2, 13, 20, 22, 12],
  [7, 6, 4, 0, 14, 24, 18],
  [8, 3, 2, 1, 15, 21, 19, 22],
  [9, 10, 2, 1, 16, 17, 23, 19],
];
const pages = [
  "board",
  "channels",
  "pipeline",
  "channels",
  "board",
  "channels",
  "board",
  "board",
  "channels",
  "conversations",
  "schedule",
  "board",
  "ai-write",
  "board",
  "board",
  "channels",
  "conversations",
  "pipeline",
  "planner",
  "pipeline",
  "channels",
  "channels",
  "planner",
  "pipeline",
  "library",
];
const needs: Right[] = [
  "write",
  "report",
  "lead",
  "report",
  "write",
  "report",
  "write",
  "write",
  "report",
  "inbox",
  "email",
  "write",
  "write",
  "write",
  "write",
  "report",
  "inbox",
  "lead",
  "plan",
  "lead",
  "report",
  "report",
  "plan",
  "lead",
  "design",
];
const widths = [3, 4, 5, 6, 7, 12] as const;
function Widget({ i }: { i: number }) {
  const { s, rows, user, go } = useStudio(),
    posts = s.posts,
    waiting = posts.filter((x) => x.stage === 3),
    chats = rows.filter(
      (x) =>
        ["Facebook", "Zalo OA", "Website"].includes(x.source) &&
        !s.responses[x.id]?.length,
    );
  const nums = [
    waiting.length,
    "82%",
    rows.length,
    "68%",
    posts.filter((p) => p.author === user).length,
    12,
    posts.filter((p) => p.note).length,
    posts.filter((p) => p.channel === "YouTube" && p.stage < 4).length,
    "2,4 tr",
    "4 phút",
    s.schedules
      .filter((x) => x.status === "Chờ kiểm tra")
      .reduce((n, x) => n + x.count, 0),
  ];
  const notes = [
    "Bảng sản xuất · Cần quyết định",
    "41 / 50 nội dung",
    "Trong phạm vi xem",
    "34 / 50 triệu",
    "Được phân công",
    "Tăng 3 hạng",
    "Bài cần xem lại",
    "Kênh YouTube",
    "Trong ngày",
    "Mục tiêu 5 phút",
    "Đang lập kế hoạch",
  ];
  const Icon = [FileCheck2, Target, Users, Wallet][i % 4];
  if (i < 11)
    return (
      <button
        onClick={() => go(pages[i], i === 0 ? "waiting" : "")}
        className="vnum"
      >
        <span>
          <Icon />
          {labels[i]}
          <ArrowUpRight />
        </span>
        <strong>{nums[i]}</strong>
        <span>
          {notes[i]}
          <svg viewBox="0 0 110 27" width="100" height="28" aria-hidden>
            <polyline
              points={
                [
                  "1,23 22,17 37,19 64,7 75,14 104,3",
                  "1,20 26,22 55,9 76,13 104,5",
                  "1,25 26,9 54,20 78,7 104,10",
                  "1,24 22,13 43,18 69,3 104,8",
                ][i % 4]
              }
              stroke="currentColor"
              fill="none"
              strokeWidth="2.5"
            />
          </svg>
        </span>
      </button>
    );
  const list =
    i === 11
      ? waiting.map((p) => p.title)
      : i === 12
        ? [
            "A1 · Nghiên cứu",
            "A2 · Lên kế hoạch",
            "A3 · Soạn thảo",
            "A4 · Hình ảnh",
          ]
        : i === 13 || i === 14
          ? posts
              .filter((x) => x.stage === (i === 13 ? 0 : 1))
              .map((p) => p.title)
          : i === 15
            ? ["GERTIO · Chi phí tăng", "CMECH · Xem tần suất"]
            : (i === 16 ? chats : rows)
                .slice(0, 4)
                .map((x) => x.name + " · " + x.brand);
  const counts = (items: string[]) =>
    [...new Set(items)].map((key) => ({
      key,
      v: items.filter((x) => x === key).length,
    }));
  const bars =
    i === 18
      ? counts(posts.filter((p) => p.stage < 5).map((p) => p.author))
      : i === 19
        ? counts(rows.map((p) => p.brand))
        : ["Cửa mở trượt", "Cửa nhôm", "Mặt dựng", "Phụ kiện"].map(
            (key, j) => ({
              key: i === 20 ? key : channels[j],
              v: [78, 56, 42, 35][j],
            }),
          );
  return (
    <>
      <button className="vwtitle" onClick={() => go(pages[i])}>
        {labels[i]}
        <ArrowUpRight size={17} />
      </button>
      {i < 18 ? (
        list.length ? (
          list.slice(0, 4).map((x, j) => (
            <button
              key={j}
              className="vline"
              onClick={() =>
                go(
                  pages[i],
                  i === 16 ? chats[j]?.id : i === 11 ? "waiting" : "",
                )
              }
            >
              <i />
              {x}
            </button>
          ))
        ) : (
          <small>Chưa có việc.</small>
        )
      ) : i <= 21 ? (
        bars.slice(0, 5).map((b) => (
          <div className="vmeter" key={b.key}>
            <small>{b.key}</small>
            <progress max={Math.max(1, ...bars.map((x) => x.v))} value={b.v} />
            <b>
              {b.v}
              {i === 21 ? "k" : ""}
            </b>
          </div>
        ))
      ) : i === 24 ? (
        <div className="vrow">
          {[1, 2, 3].map((x) => (
            <div key={x} className="vart" data-pattern={x} />
          ))}
        </div>
      ) : (
        <div className="vbars">
          {[18, 46, 74, 53, 40, 62, 89, 97, 64].map((a, j) => (
            <span key={j} style={{ height: (i === 22 ? a : 100 - a) + "%" }}>
              <small>{6 + j * 2}h</small>
            </span>
          ))}
        </div>
      )}
    </>
  );
}
const channels = ["Facebook", "Email", "Zalo OA", "Website"];
export function Desk() {
  const { s, user, access, save, marketing, go } = useStudio(),
    [desk, choose] = useState(0),
    [edit, toggle] = useState(false);
  const id = user + ":" + desk,
    base = "default:" + desk;
  const list: Layout = (
    s.layouts[id] ??
    s.layouts[base] ??
    defaults[desk].map((i, j) => ({
      key: String(i),
      width: j < 4 ? 3 : j < 7 ? 4 : 6,
    }))
  ).filter((x) => access(needs[+x.key]));
  function update(next: Layout) {
    void save("desk", "Sắp xếp bàn làm việc", (data) => {
      data.layouts[id] = next;
    });
  }
  function move(key: string, target?: string, remove = false) {
    if (target === key) return;
    const next = list.filter((x) => x.key !== key);
    if (!remove)
      next.splice(
        target ? next.findIndex((x) => x.key === target) : next.length,
        0,
        list.find((x) => x.key === key) ?? { key, width: 4 },
      );
    update(next);
  }
  return (
    <>
      {marketing && access("write") && (
        <button className="vpanel" onClick={() => go("publish")}>
          Đăng đa kênh · Chờ duyệt{" "}
          {marketing.posts.filter((x) => x.status === "Chờ duyệt").length} · Đã
          lên lịch{" "}
          {marketing.posts.filter((x) => x.status === "Đã lên lịch").length}
        </button>
      )}
      <div className="vhero">
        <Heading
          title="Bàn làm việc Marketing"
          sub="Số liệu minh họa · Chỉ số sản xuất theo bảng bài viết"
        >
          <button onClick={() => toggle(!edit)}>
            <SlidersHorizontal size={16} />
            {edit ? "Hoàn tất" : "Tùy chỉnh bàn làm việc"}
          </button>
        </Heading>
        <Tabs items={desks} value={desk} on={choose} />
      </div>
      <div className={edit ? "vsplit" : ""}>
        <Drop
          kind="widget"
          label="Cuối bàn làm việc"
          cls="vgrid"
          onDrop={(key) => move(key)}
        >
          {list.map(({ key, width }, j) => (
            <div
              className={"vwidget " + (+key < 11 ? "vkpi vt" + (j % 4) : "")}
              style={{ gridColumn: "span " + width }}
              key={key}
            >
              <Drop
                kind="widget"
                label={labels[+key]}
                onDrop={(k) => move(k, key)}
              >
                {edit && (
                  <div className="vrow">
                    <Grip id={"widget:" + key} label={labels[+key]} />
                    <select
                      aria-label="Độ rộng"
                      value={width}
                      onChange={(e) =>
                        update(
                          list.map((x) =>
                            x.key === key
                              ? {
                                  ...x,
                                  width:
                                    widths.find(
                                      (v) => v === Number(e.target.value),
                                    ) ?? 4,
                                }
                              : x,
                          ),
                        )
                      }
                    >
                      {widths.map((n) => (
                        <option key={n} value={n}>
                          {n} cột
                        </option>
                      ))}
                    </select>
                    <button
                      title="Gỡ khối"
                      onClick={() => move(key, undefined, true)}
                    >
                      ×
                    </button>
                  </div>
                )}
                <Widget i={+key} />
              </Drop>
            </div>
          ))}
          {!list.length && (
            <p className="vpanel">Thêm khối từ kho để bắt đầu.</p>
          )}
        </Drop>
        {edit && (
          <Drop
            kind="widget"
            label="Gỡ về kho"
            cls="vpanel vstack"
            onDrop={(k) => move(k, undefined, true)}
          >
            <h3>Kho khối</h3>
            <button
              onClick={() =>
                save("desk", "Khôi phục bố cục", (data) => {
                  delete data.layouts[id];
                })
              }
            >
              Khôi phục mặc định
            </button>
            {access("approve") && (
              <button
                onClick={() =>
                  save("approve", "Đặt mặc định " + desks[desk], (data) => {
                    data.layouts[base] = list;
                  })
                }
              >
                Đặt mặc định cho bàn này
              </button>
            )}
            {labels.map(
              (label, i) =>
                !list.some((x) => +x.key === i) &&
                access(needs[i]) && (
                  <div key={i} className="vrow">
                    <Grip id={"widget:" + i} label={label} />
                    <button onClick={() => move(String(i))}>
                      <Plus size={15} />
                      {label}
                    </button>
                  </div>
                ),
            )}
          </Drop>
        )}
      </div>
    </>
  );
}
