import { useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  Building2,
  CalendarDays,
  ChartNoAxesCombined,
  Check,
  ChevronRight,
  Circle,
  CircleAlert,
  Clock3,
  FileText,
  FolderOpen,
  History,
  LockKeyhole,
  MapPin,
  Maximize2,
  Palette,
  Pin,
  Plus,
  Printer,
  ShieldCheck,
  Sparkles,
  SquareCheckBig,
  Star,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  checks,
  changes,
  demoNames,
  finance,
  health,
  money,
  summary,
  suggestions,
  tabs,
  type Tab,
} from "../../lib/group/chat-hub";
import {
  localTime,
  dateLabel,
  dueLabel,
  late,
  handles,
} from "../../lib/group/chat-work";
import {
  eventLabel,
  mediaHead,
  positions,
  states,
  titles,
} from "../../lib/group/model";
import { Concepts, Design } from "./HubDesign";
import { type Hub } from "./HubContext";
import {
  BoardCard,
  LogCard,
  MediaCard,
  MembersCard,
  QuickRow,
} from "./rooms/Panel";

const icons: Record<Tab, LucideIcon> = {
  "Tổng quan": ChartNoAxesCombined,
  "Trợ lý AI": Sparkles,
  "Công việc": SquareCheckBig,
  "Thiết kế": Palette,
  "Tài chính": Wallet,
  "Tài liệu": FolderOpen,
  "Thành viên": Users,
  "Lịch sử": History,
};
function Profile({ h }: { h: Hub }) {
  return (
    <div className="ph-profile">
      <i>
        <Building2 size={21} />
      </i>
      <div>
        <strong>{h.p.name}</strong>
        <small>
          {h.p.brand} · {h.thread.label}
        </small>
      </div>
      <button
        className="vc-icon"
        aria-label="Đánh dấu phòng yêu thích"
        aria-pressed={h.book.favorite}
        onClick={() => h.save({ ...h.book, favorite: !h.book.favorite })}
      >
        <Star size={18} fill={h.book.favorite ? "currentColor" : "none"} />
      </button>
    </div>
  );
}
function Health({ h }: { h: Hub }) {
  const { p, v, thread: t } = h;
  const { score, days, issues } = health(v, p, t, h.work, h.book);
  return (
    <details
      className="ph-card ph-health"
      open={h.popup === "report" ? true : undefined}
    >
      <summary>
        <span
          className="ph-ring"
          style={{
            background:
              "conic-gradient(" +
              (score >= 90 ? "#39c59f" : score >= 70 ? "#e4ae50" : "#df6276") +
              " " +
              score +
              "%, var(--cw-line) 0)",
          }}
        >
          <b>{score}</b>
        </span>
        <span>
          <strong>Sức khỏe công trình</strong>
          <small>
            {score >= 90 ? "Ổn định" : score >= 70 ? "Cần chú ý" : "Cần xử lý"}{" "}
            · {days > 0 ? "Còn " + days + " ngày bảo vệ" : "Đã hết hạn"}
          </small>
        </span>
        <ChevronRight size={16} />
      </summary>
      <small>Thang 100 điểm minh họa theo dữ liệu bạn được xem.</small>
      {issues.map((i) => (
        <button className="ph-row" key={i.label} onClick={() => h.go(i.tab)}>
          <span>{i.label}</span>−{i.loss}
        </button>
      ))}
      <p>
        <MapPin size={14} />
        {p.address}
      </p>
      <small>
        {p.partner} · {demoNames.dealer} · {demoNames.sale}
      </small>
      <small>Bảo vệ tới {dateLabel(localTime(p.until))}</small>
      <progress value={t.phase + 1} max={states.length} />
      <small>
        Bước {t.phase + 1}/{states.length} · {t.label}
      </small>
    </details>
  );
}
function Overview({ h }: { h: Hub }) {
  const { p, v, thread: t, work, book } = h;
  const state = health(v, p, t, work, book);
  const candidate = suggestions(t, book);
  const review = checks(v, p, t).allowed;
  const compare = t.events.some(
    (e) =>
      e.position === "dealer" &&
      e.action.op === "message" &&
      /so sánh/i.test(e.action.text),
  );
  return (
    <>
      <Health h={h} />
      <div className="ph-card ph-intel">
        <h3>
          <Sparkles size={17} />
          VinaKIN AI <small>Mô phỏng</small>
        </h3>
        <p>
          {compare
            ? "Khách muốn so sánh hai màu. Hiện có " +
              (t.sample ? "một mẫu đã trình." : "yêu cầu báo giá, chưa có mẫu.")
            : t.reason
              ? "Mẫu đã trả lại. " + t.reason
              : (state.issues[0]?.label ??
                "Hồ sơ ở bước " + t.label.toLowerCase() + ".")}
        </p>
        <button className="ph-link" onClick={() => h.go("Trợ lý AI")}>
          Xem tóm tắt{" "}
          {candidate.length > 0 && "· " + candidate.length + " gợi ý"}
          <ArrowUpRight size={15} />
        </button>
      </div>
      {t.sample && (
        <div className="ph-card">
          <h3>
            <Palette size={17} />
            {review ? "Đối chiếu trước khi duyệt" : "Mẫu thiết kế"}
            <small>Bản vẽ v{t.file?.version}</small>
          </h3>
          <Concepts h={h} />
          <button className="ph-link" onClick={() => h.go("Thiết kế")}>
            Xem hồ sơ thiết kế
            <ChevronRight size={15} />
          </button>
        </div>
      )}
      <div className="ph-card">
        {(
          [
            "Công việc",
            "Tài chính",
            "Tài liệu",
            "Thành viên",
            "Lịch sử",
          ] as const
        ).map((k) => {
          const Icon = icons[k];
          return (
            <button key={k} className="ph-row" onClick={() => h.go(k)}>
              <Icon size={16} />
              <span>{k}</span>
              <small>
                {k === "Công việc"
                  ? state.open.length + " đang mở"
                  : k === "Tài chính"
                    ? t.amount
                      ? money(t.amount)
                      : "Chưa báo giá"
                    : k === "Lịch sử"
                      ? t.events.length + " sự kiện"
                      : ""}
              </small>
              <ChevronRight size={14} />
            </button>
          );
        })}
        <button className="ph-row" onClick={() => h.open("pins")}>
          <Pin size={16} />
          <span>Tin đã lưu</span>
          <ChevronRight size={14} />
        </button>
      </div>
    </>
  );
}
function AI({ h }: { h: Hub }) {
  const { v, p, thread: t, work, book } = h;
  const [text, write] = useState("");
  const state = health(v, p, t, work, book);
  const recent = changes(t, book);
  function add(value: string, source?: string) {
    if (!value.trim()) return;
    if (
      h.save({
        ...book,
        needs: [
          ...book.needs,
          {
            id: crypto.randomUUID(),
            text: value.slice(0, 180),
            source,
            done: false,
          },
        ],
      })
    )
      write("");
  }
  return (
    <>
      <div className="ph-card ph-intel">
        <h3>
          <Sparkles size={17} />
          Tóm tắt theo phòng <small>Mô phỏng</small>
        </h3>
        {summary(v, p, t, book, work).map((s, i) => (
          <button
            key={i}
            className="ph-row"
            onClick={() => (s.event ? h.jump(s.event) : h.go("Công việc"))}
          >
            <span>{s.text}</span>
            <ArrowUpRight size={14} />
          </button>
        ))}
        {state.issues.map((i) => (
          <p key={i.label}>
            <CircleAlert size={14} />
            {i.label}
          </p>
        ))}
        <button
          className="ph-link"
          onClick={() => h.task("Rà soát hồ sơ " + p.name)}
        >
          <Plus size={15} />
          Giao việc
        </button>
      </div>
      <div className="ph-card">
        <h3>Thay đổi từ lần xem trước</h3>
        <small>
          {book.seen ? "Từ mốc đã xác nhận" : "Lần đầu · toàn bộ phòng"} ·{" "}
          {recent.length} sự kiện
        </small>
        {recent
          .slice(-4)
          .reverse()
          .map((e) => (
            <button key={e.id} className="ph-row" onClick={() => h.jump(e)}>
              <span>
                {titles[e.position]} · {eventLabel(e.action)}
              </span>
              <ChevronRight size={14} />
            </button>
          ))}
        {!!recent.length && (
          <button
            className="ph-link"
            onClick={() => h.save({ ...book, seen: t.events.at(-1)?.id })}
          >
            <Check size={15} />
            Đánh dấu đã xem
          </button>
        )}
      </div>
      <div className="ph-card">
        <h3>Yêu cầu khách hàng</h3>
        <small>Danh sách riêng của vai trò hiện tại.</small>
        {suggestions(t, book).map((s) => (
          <div className="ph-idea" key={s.source}>
            <p>{s.text}</p>
            <button className="ph-link" onClick={() => add(s.text, s.source)}>
              <Plus size={14} />
              Theo dõi yêu cầu
            </button>
          </div>
        ))}
        {book.needs.map((n) => (
          <div key={n.id} className="ph-row">
            <button
              aria-pressed={n.done}
              onClick={() =>
                h.save({
                  ...book,
                  needs: book.needs.map((x) =>
                    x.id === n.id ? { ...x, done: !x.done } : x,
                  ),
                })
              }
            >
              {n.done ? <Check size={17} /> : <Circle size={17} />}
              <span>
                {n.text}
                <small>{n.done ? "Đã hoàn thành" : "Đang theo dõi"}</small>
              </span>
            </button>
            <button title="Giao việc" onClick={() => h.task(n.text)}>
              <SquareCheckBig size={16} />
            </button>
          </div>
        ))}
        <form
          className="ph-note"
          onSubmit={(e) => {
            e.preventDefault();
            add(text);
          }}
        >
          <input
            placeholder="Thêm yêu cầu…"
            aria-label="Yêu cầu mới"
            maxLength={180}
            value={text}
            onChange={(e) => write(e.target.value)}
          />
          <button disabled={!text.trim()} aria-label="Lưu yêu cầu">
            <Plus size={16} />
          </button>
        </form>
      </div>
    </>
  );
}
function Tasks({ h }: { h: Hub }) {
  return (
    <div className="ph-card">
      <h3>Công việc và cuộc họp</h3>
      <div className="cw-actions">
        <button onClick={() => h.task()}>
          <Plus size={14} />
          Tạo việc
        </button>
        <button onClick={() => h.task("", "meeting")}>
          <CalendarDays size={14} />
          Hẹn họp
        </button>
      </div>
      {h.work.map((w) => (
        <div className="ph-row" key={w.id}>
          <button
            aria-label={(w.done ? "Mở lại " : "Hoàn thành ") + w.text}
            onClick={() => h.schedule.save({ ...w, done: !w.done })}
          >
            {w.done ? <Check size={19} /> : <Circle size={19} />}
          </button>
          <button
            className="ph-grow"
            onClick={() => {
              h.open(null);
              h.edit?.({ kind: w.kind, previous: w });
            }}
          >
            <span>
              {w.text}
              <small>
                {w.done
                  ? "Đã xong"
                  : late(h.v, w)
                    ? "Quá hạn"
                    : w.kind === "meeting"
                      ? "Họp"
                      : "Đang mở"}{" "}
                · {titles[w.owner]}
              </small>
              <small>{dueLabel(w)}</small>
            </span>
          </button>
        </div>
      ))}
      {!h.work.length && <small>Chưa có công việc trong phòng này.</small>}
    </div>
  );
}
function Finance({ h }: { h: Hub }) {
  const info = finance(h.v, h.thread);
  if (!info)
    return (
      <div className="ph-card">
        <h3>
          <Wallet size={16} />
          Chưa có báo giá phát hành
        </h3>
        <p>Giai đoạn hiện tại · {h.thread.label}</p>
        <small>Chưa ghi nhận khoản phải thu cho công trình này.</small>
      </div>
    );
  const pay = info.payment;
  return (
    <div className="ph-card">
      <h3>
        <Wallet size={16} />
        Báo giá đã phát hành
      </h3>
      <strong className="ph-amount">{money(info.quote)}</strong>
      {pay ? (
        <>
          <p>
            <b>Thanh toán giả định</b>
          </p>
          <progress value={pay.received} max={info.quote} />
          <small>
            Đã thu {money(pay.received)} · Còn {money(pay.remaining)}
          </small>
          {pay.rows.map((r) => (
            <div className="ph-row" key={r.title}>
              {r.paid ? <Check size={16} /> : <Clock3 size={15} />}
              <span>{r.title}</span>
              <strong>{money(r.amount)}</strong>
            </div>
          ))}
          <small>
            Kịch bản 40% · 40% · 20% theo giai đoạn đơn hàng. Không phải số liệu
            kế toán.
          </small>
        </>
      ) : (
        <small>Chưa có lịch thanh toán trong phạm vi của bạn.</small>
      )}
    </div>
  );
}
function Files({ h }: { h: Hub }) {
  const [q, set] = useState("");
  const files = h.v.media.filter(
    (m) =>
      m.brand === h.p.brand &&
      (h.internal ||
        h.thread.file?.id === m.id ||
        h.thread.events.some(
          (e) => e.action.op === "message" && e.action.asset === m.id,
        )),
  );
  return (
    <div className="ph-card">
      <h3>
        <FolderOpen size={17} />
        Tài liệu · {h.p.brand}
      </h3>
      <small>Danh mục phiên bản demo. Chỉ bản vẽ có sơ đồ minh họa.</small>
      <div className="ph-note">
        <input
          type="search"
          value={q}
          onChange={(e) => set(e.target.value)}
          placeholder="Tìm loại tệp, phiên bản…"
          aria-label="Lọc tài liệu"
        />
      </div>
      {files
        .filter((f) =>
          (f.kind + " v" + f.version)
            .toLowerCase()
            .includes(q.trim().toLowerCase()),
        )
        .map((f) => {
          const replaced = mediaHead(h.v.media, f)?.id !== f.id;
          const links = h.thread.events.filter(
            (e) => e.action.op === "message" && e.action.asset === f.id,
          );
          return (
            <details key={f.id}>
              <summary className="ph-row">
                <FileText size={16} />
                <span>
                  {f.kind} · v{f.version}
                  <small>
                    {replaced ? "Đã khóa" : dateLabel(localTime(f.at))}
                  </small>
                </span>
                {replaced ? (
                  <LockKeyhole size={15} />
                ) : (
                  <ChevronRight size={15} />
                )}
              </summary>
              {f.kind === "Bản vẽ" && (
                <button
                  className="ph-link"
                  onClick={() => {
                    h.chooseVersion(f.id);
                    h.open("compare");
                  }}
                >
                  Xem sơ đồ <Maximize2 size={14} />
                </button>
              )}
              {links.length ? (
                links.map((e) => (
                  <button
                    key={e.id}
                    className="ph-row"
                    onClick={() => h.jump(e)}
                  >
                    Từ {titles[e.position]} ·{" "}
                    {localTime(e.at).replace("T", " ")}
                  </button>
                ))
              ) : (
                <small>Chưa được gửi qua tin nhắn.</small>
              )}
            </details>
          );
        })}
      {!files.length && <p>Chưa có tệp trong phạm vi chia sẻ.</p>}
    </div>
  );
}
function Members({ h }: { h: Hub }) {
  const active = positions.filter(
    (r) => h.v.position === r || h.thread.events.some((e) => e.position === r),
  );
  return (
    <div className="ph-card">
      <h3>
        <Users size={16} />
        Vai trò đã tham gia · {active.length}
      </h3>
      {active.map((r) => (
        <details key={r}>
          <summary className="ph-row">
            <i>{titles[r][0]}</i>
            <span>
              {demoNames[r]}
              {r === h.v.position ? " (Bạn)" : ""}
              <small>
                {titles[r]} · {handles[r]} ·{" "}
                {r === "dealer" ? "Đối tác" : "Nội bộ"}
              </small>
            </span>
            <ChevronRight size={14} />
          </summary>
          <small>
            {r === "director"
              ? "Duyệt cuối"
              : r === "manager"
                ? "Đối chiếu và duyệt cấp quản lý"
                : r === "sale"
                  ? "Trình mẫu, cập nhật đơn"
                  : "Tham gia luồng được chia sẻ"}
          </small>
          {h.thread.events
            .filter((e) => e.position === r)
            .slice(-3)
            .map((e) => (
              <button key={e.id} className="ph-row" onClick={() => h.jump(e)}>
                {eventLabel(e.action)}
              </button>
            ))}
        </details>
      ))}
      <h3>Sơ đồ phối hợp mẫu</h3>
      <div className="ph-tree">
        {[
          "Giám đốc",
          "Quản lý kinh doanh",
          "Sale phụ trách",
          demoNames.dealer,
          h.p.partner === "Đại lý" ? "Chủ đầu tư" : h.p.partner,
        ].map((s) => (
          <span key={s}>{s}</span>
        ))}
      </div>
      <small>Tên nhân sự và đại lý minh họa.</small>
    </div>
  );
}
function Log({ h }: { h: Hub }) {
  const [filter, set] = useState("Tất cả");
  const list = h.thread.events
    .filter(
      (e) =>
        filter === "Tất cả" ||
        (filter === "Đã lưu"
          ? h.book.records.includes(e.id)
          : e.action.op === "review" ||
            (e.action.op === "message" &&
              e.action.text.startsWith("[Quyết định"))),
    )
    .reverse();
  return (
    <div className="ph-card">
      <div className="cw-tabs">
        {["Tất cả", "Quyết định", "Đã lưu"].map((s) => (
          <button aria-pressed={s === filter} key={s} onClick={() => set(s)}>
            {s}
          </button>
        ))}
      </div>
      {list.map((e) => (
        <button key={e.id} className="ph-row" onClick={() => h.jump(e)}>
          <History size={14} />
          <span>
            {eventLabel(e.action)}
            <small>
              {titles[e.position]} · {localTime(e.at).replace("T", " ")}
            </small>
          </span>
        </button>
      ))}
      {!list.length && <small>Chưa có hoạt động phù hợp.</small>}
    </div>
  );
}
const pages = {
  "Tổng quan": Overview,
  "Trợ lý AI": AI,
  "Công việc": Tasks,
  "Thiết kế": Design,
  "Tài chính": Finance,
  "Tài liệu": Files,
  "Thành viên": Members,
  "Lịch sử": Log,
};
export function Report({ h }: { h: Hub }) {
  return (
    <div className="ph-report">
      <div className="cw-heading">
        <h2>
          {h.p.name} · {h.p.brand}
        </h2>
        <button className="cw-secondary" onClick={() => window.print()}>
          <Printer size={16} />
          In / PDF
        </button>
      </div>
      <div className="ph-columns">
        <div>
          <Health h={h} />
          <Finance h={h} />
          <div className="ph-card">
            <h3>Tiến độ · {h.thread.label}</h3>
            {states.map((s, i) => (
              <p key={s}>
                {i === h.thread.phase ? "●" : i < h.thread.phase ? "✓" : "○"}{" "}
                {s}
              </p>
            ))}
          </div>
        </div>
        <div>
          <Design h={h} />
          <div className="ph-card">
            <h3>
              <Sparkles size={16} />
              Tóm tắt mô phỏng
            </h3>
            {summary(h.v, h.p, h.thread, h.book, h.work).map((s, i) => (
              <p key={i}>{s.text}</p>
            ))}
          </div>
        </div>
        <div>
          <Tasks h={h} />
          <Members h={h} />
        </div>
      </div>
    </div>
  );
}
export function HubPanel({
  h,
  close,
  tools,
}: {
  h: Hub;
  close: () => void;
  tools: ReactNode;
}) {
  const extra = h.tab,
    Page = pages[h.tab],
    review = checks(h.v, h.p, h.thread).allowed;
  const adjust = (width: number) =>
    h.resize(Math.max(290, Math.min(525, Math.round(width))));
  return (
    <section
      className="vc-details ph-panel"
      id="vc-details"
      aria-label="Thông tin hội thoại"
    >
      <div
        className="ph-handle"
        tabIndex={0}
        role="separator"
        aria-label="Độ rộng thông tin"
        aria-orientation="vertical"
        aria-valuemin={290}
        aria-valuemax={525}
        aria-valuenow={h.width}
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            adjust(
              e.currentTarget.parentElement!.getBoundingClientRect().right -
                e.clientX,
            );
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            adjust(h.width + (e.key === "ArrowLeft" ? 12 : -12));
          }
        }}
      />
      <div className="ph-header">
        <h2>Thông tin hội thoại</h2>
        <button
          className="vc-icon"
          aria-label="Mở báo cáo toàn màn hình"
          title="Mở rộng"
          onClick={() => h.open("report")}
        >
          <Maximize2 size={17} />
        </button>
        <button className="vc-icon" aria-label="Đóng thông tin" onClick={close}>
          <X size={18} />
        </button>
      </div>
      <div className="ph-phone-tools">{tools}</div>
      <Profile h={h} />
      <div className="ph-tabs" role="group" aria-label="Hồ sơ phòng">
        {tabs.map((tab) => {
          const Icon = icons[tab];
          return (
            <button
              key={tab}
              title={tab}
              aria-label={tab}
              aria-pressed={h.tab === tab}
              onClick={() => h.go(tab)}
            >
              <Icon size={18} />
            </button>
          );
        })}
      </div>
      <div className="ph-scroll" key={h.tab}>
        <div className="ph-title">
          {h.tab}
          <button onClick={() => h.task()}>
            <Plus size={14} />
            Tạo việc
          </button>
        </div>
        {extra === "Thành viên" ? (
          <MembersCard />
        ) : extra === "Công việc" ? (
          <BoardCard />
        ) : extra === "Tài liệu" ? (
          <MediaCard />
        ) : extra === "Lịch sử" ? (
          <LogCard />
        ) : (
          extra === "Tổng quan" && <QuickRow />
        )}
        <Page h={h} />
      </div>
      {review && (
        <div className="ph-footer">
          <span>
            <ShieldCheck size={16} />
            Chờ bạn duyệt · v{h.thread.file?.version}
          </span>
          <button className="cw-primary" onClick={() => h.open("review")}>
            Xem và duyệt
          </button>
        </div>
      )}
    </section>
  );
}
