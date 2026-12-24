import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronRight, Copy, MapPin, Route, X } from "lucide-react";
import type { BoardProps } from "./types";
import { EventLine, type Target } from "./VisitDialog";
import { elapsed, flags, issues, state, totalCost } from "./logic/routes";
import { dateText, money, type Row } from "./logic/summary";
import { stopKey } from "./logic/tracking";
import { canReview, labelOf, type TodayData } from "./logic/today";

export type Selection = { owner: string; stop?: string; back?: boolean };
export type DayActions = { p: BoardProps; open: (target: Target) => void; go: (page: string, id: string) => void };
export function TodayPanel({
  p,
  open,
  go,
  data,
  clock,
  selected,
  select,
  message,
}: DayActions & {
  message: string;
  data: TodayData;
  clock: string;
  selected: Selection;
  select: (next?: Selection) => void;
}) {
  const dlg = useRef<HTMLDialogElement>(null);
  const [tab, pick] = useState(0);
  useEffect(() => {
    const el = dlg.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const owner = selected.owner;
  const team = [...data.previous.filter((x) => x.r.owner === owner), ...(data.byPerson.get(owner) ?? [])];
  const row = team.find((x) => stopKey(x) === selected.stop);
  const close = () => select();
  const choose = (item?: Row) => {
    pick(0);
    select({ owner, stop: item ? stopKey(item) : undefined, back: !!item });
    dlg.current?.scrollTo(0, 0);
    dlg.current?.focus();
  };
  const name = data.name(owner);
  const checks = data.alerts.filter((a) => a.rows[0].r.owner === owner && (!row || a.rows.includes(row)));
  return (
    <dialog
      className="td-panel"
      ref={dlg}
      aria-labelledby="td-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="td-panel-head vt-row">
        {selected.back && (
          <button aria-label="Về danh sách điểm" onClick={() => choose()}>
            <ArrowLeft size={17} />
          </button>
        )}
        <div>
          <small>{row ? name + " · " + dateText(row.s.day) + " · " + row.s.time : "Lịch trong ngày"}</small>
          <h2 id="td-title">{row?.s.site ?? name}</h2>
        </div>
        <button aria-label="Đóng chi tiết" onClick={close}>
          <X size={17} />
        </button>
      </div>
      {!team.length || (selected.stop && !row) ? (
        <p className="vt-note">Dữ liệu đã thay đổi. Hãy mở lại danh sách.</p>
      ) : (
        <>
          {row && (
            <nav className="td-sub" aria-label="Thông tin điểm ghé">
              {["Lượt ghé", "Khách & bán hàng", "Chi phí"].map((s, i) => (
                <button key={s} aria-pressed={tab === i} onClick={() => pick(i)}>
                  {s}
                </button>
              ))}
            </nav>
          )}
          <div className="td-body vt-stack" key={String(tab) + selected.stop}>
            {message && (
              <div className="vt-note" role="status">
                {message}
              </div>
            )}
            {tab === 0 && checks.length > 0 && (
              <div className="td-attention">
                {checks.map((x, i) => (
                  <p key={i}>
                    <b>{x.title}</b> · {x.detail}
                  </p>
                ))}
              </div>
            )}
            {!row ? (
              <>
                <small>{team.length} điểm · Chọn điểm để xem báo cáo và hồ sơ liên quan.</small>
                {team.map((x) => (
                  <button className="td-point" key={stopKey(x)} onClick={() => choose(x)}>
                    <span>
                      <b>
                        {x.s.time} · {x.s.site}
                      </b>
                      <small>
                        {data.city(x)} · {x.r.title}
                        {x.s.day !== data.day ? " · " + dateText(x.s.day) : ""}
                      </small>
                    </span>
                    <span>{labelOf(x, data.day, clock)}</span>
                    <ChevronRight size={15} />
                  </button>
                ))}
              </>
            ) : tab === 0 ? (
              <VisitInfo {...{ p, row, data, clock, open, go }} showCustomer={() => pick(1)} />
            ) : tab === 1 ? (
              <Sales {...{ p, row, open }} />
            ) : (
              <Costs {...{ p, row, open, go }} />
            )}
          </div>
        </>
      )}
    </dialog>
  );
}
type Detail = DayActions & { row: Row };
function VisitInfo({
  p,
  row,
  data,
  clock,
  open,
  go,
  showCustomer,
}: Detail & { data: TodayData; clock: string; showCustomer: () => void }) {
  const { s, r } = row,
    client = data.lookup.get(s.customer),
    status = state(s);
  const mine = p.actor.id === r.owner && r.status === "Đã duyệt";
  const current = data.open.find((x) => x.r.owner === r.owner);
  return (
    <>
      <div className="vt-row">
        <span className="vt-status" data-state={status}>
          {labelOf(row, data.day, clock)}
        </span>
        <button className="vt-txt" onClick={() => go("week", r.id)}>
          <Route size={15} />
          {r.title}
        </button>
      </div>
      <button className="td-point" onClick={showCustomer}>
        <span>
          <b>{client?.name ?? "Khách hàng"}</b>
          <small>{client?.city} · Hồ sơ và công nợ</small>
        </span>
        <ChevronRight size={15} />
      </button>
      {s.extra && <small>Điểm ngoài kế hoạch</small>}
      {mine &&
        status === "Chưa ghé" &&
        (current ? (
          <div className="vt-note">Cần Check-out tại {current.s.site} trước khi mở lượt mới.</div>
        ) : (
          <button className="vt-main" onClick={() => open({ mode: "in", r, s })}>
            <MapPin size={16} />
            Check-in
          </button>
        ))}
      {mine && status === "Đang gặp" && (
        <button className="vt-main" onClick={() => open({ mode: "out", r, s })}>
          Check-out và báo cáo
        </button>
      )}
      {s.events.length > 0 && (
        <section className="vt-box vt-stack">
          <h3>Mốc đến, rời và hình ảnh</h3>
          {s.events.map((e) => (
            <EventLine key={e.id} event={e} open={() => open({ mode: "proof", r, s, proof: e })} />
          ))}
          {s.events.length === 2 && <small>Thời gian gặp · {Math.round(elapsed(s))} phút</small>}
          {s.review && (
            <>
              <small>
                {issues(s)
                  .map((k) => flags[k])
                  .join(" · ")}
              </small>
              <p>
                {data.name(s.review.by)} · {s.review.reason}
              </p>
            </>
          )}
          {status === "Chờ xác minh" && canReview(r, p.actor) && (
            <button className="vt-main" onClick={() => open({ mode: "review", r, s })}>
              Xác minh lượt ghé
            </button>
          )}
        </section>
      )}
      {s.report && (
        <section className="vt-box vt-stack">
          <h3>Báo cáo ghé thăm</h3>
          {[
            ["Kết quả", s.report.result],
            ["Người gặp", s.report.person],
            ["Nhu cầu", s.report.needs],
            ["Tồn đại lý", s.report.stock],
            ["Thương hiệu", s.report.brand],
            ["Phản hồi", s.report.feedback],
            ["Hẹn lại", s.report.next && dateText(s.report.next)],
          ].map(([label, value]) =>
            value ? (
              <p key={label}>
                <b>{label}</b> · {value}
              </p>
            ) : null,
          )}
        </section>
      )}
    </>
  );
}
function Sales({ p, row: { s, r }, open }: Omit<Detail, "go">) {
  const [notice, say] = useState("");
  const profile = p.profile?.(s.customer),
    client = p.clients.find((x) => x.id === s.customer);
  const customer = client && p.clientHref?.(s.customer, s.id);
  const links = p.links.filter((x) => x.customer === s.customer),
    mine = r.owner === p.actor.id;
  const address = profile?.address;
  const linked = links.filter((x) => s.links.includes(x.id));
  const other = links.filter((x) => !s.links.includes(x.id));
  const titles = { deal: "Cơ hội", quote: "Báo giá", order: "Đơn hàng" };
  const entries = (items: typeof links) =>
    items.map((l) => {
      const content = titles[l.kind] + " · " + l.id;
      const href = p.recordHref?.(l, s.id) ?? l.href;
      return href ? (
        <a key={l.id} href={href}>
          {content}
          <ChevronRight size={14} />
        </a>
      ) : (
        <span key={l.id}>{content}</span>
      );
    });
  return (
    <>
      <section className="vt-box vt-stack">
        <h3>{client?.name ?? "Khách hàng ngoài phạm vi"}</h3>
        <p>{address || client?.city || "Chưa có địa chỉ"}</p>
        {profile?.phone && <span>{profile.phone}</span>}
        <div className="vt-actions">
          {customer && (
            <a href={customer}>
              Mở hồ sơ khách
              <ChevronRight size={16} />
            </a>
          )}
          {address && (
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(address);
                  say("Đã sao chép. Dán địa chỉ vào ứng dụng bản đồ để chỉ đường.");
                } catch {
                  say("Chọn địa chỉ phía trên để sao chép và mở trong ứng dụng bản đồ.");
                }
              }}
            >
              <Copy size={15} />
              Sao chép địa chỉ
            </button>
          )}
        </div>
        {notice && <small role="status">{notice}</small>}
        {profile ? (
          <>
            <div className="vt-row">
              <span>Đơn đã mua</span>
              <b>{profile.count}</b>
            </div>
            {profile.last && (
              <div className="vt-row">
                <span>Mua gần nhất</span>
                <b>{dateText(profile.last)}</b>
              </div>
            )}
            <div className="vt-row">
              <span>Doanh số khách</span>
              <b>{money(profile.sales)}</b>
            </div>
            <div className="vt-row">
              <span>Còn phải thu</span>
              <b>{money(profile.debt)}</b>
            </div>
            <div className="vt-row">
              <span>Đã quá hạn</span>
              <b>{money(profile.late)}</b>
            </div>
          </>
        ) : (
          <small>Chưa có dữ liệu công nợ trong phạm vi được xem.</small>
        )}
      </section>
      <section className="vt-box vt-stack">
        <h3>Hồ sơ gắn với lượt ghé</h3>
        {linked.length ? entries(linked) : <small>Chưa có hồ sơ liên kết trong phạm vi của bạn.</small>}
        {mine && s.report && s.events.length === 2 && (
          <button onClick={() => open({ mode: "link", r, s })}>Gắn hồ sơ</button>
        )}
        {mine && !s.report && <small>Có thể gắn hồ sơ sau khi Check-out và ghi báo cáo.</small>}
        {mine && p.create && client && (
          <div className="vt-actions">
            {(["deal", "quote", "order", "again"] as const).map((k, i) => {
              const href = p.create?.(k, s);
              return href ? (
                <a href={href} key={k}>
                  {["Tạo cơ hội", "Lập báo giá", "Sinh đơn từ cơ hội", "Hẹn gặp lại"][i]}
                </a>
              ) : null;
            })}
          </div>
        )}
      </section>
      {!!other.length && (
        <details className="vt-box">
          <summary>Hồ sơ khác của khách · {other.length}</summary>
          <div className="vt-stack">{entries(other)}</div>
        </details>
      )}
    </>
  );
}
function Costs({ p, row: { r }, open, go }: Detail) {
  return (
    <>
      <section className="vt-box vt-stack">
        <h3>{r.title}</h3>
        <small>Chi phí tính chung cho cả tuyến, mỗi khoản chỉ ghi một lần.</small>
        <div className="vt-row">
          <span>Tổng chi</span>
          <b>{money(totalCost(r))}</b>
        </div>
        {r.costs.map((c) => (
          <div className="vt-row" key={c.id}>
            <div>
              {c.category} · {money(c.amount)}
              <small>{c.note}</small>
            </div>
            {c.receipt ? (
              <button onClick={() => open({ mode: "proof", r, proof: c })}>Chứng từ</button>
            ) : (
              <small>Thiếu chứng từ</small>
            )}
          </div>
        ))}
        {!r.costs.length && <small>Chưa có khoản chi.</small>}
      </section>
      {p.actor.id === r.owner && r.status === "Đã duyệt" && (
        <button className="vt-main" onClick={() => open({ mode: "expense", r })}>
          Thêm chi phí
        </button>
      )}
      <button onClick={() => go("cost", r.id)}>Mở công tác phí của tuyến</button>
    </>
  );
}
