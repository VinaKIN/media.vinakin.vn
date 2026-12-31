import { useState } from "react";
import { ArrowRight, Clock3, MapPin, Plus, UserCheck } from "lucide-react";
import {
  alarms,
  empty,
  roleOf,
  routeLead,
  seats,
  seller,
  time,
  localMoment,
  dealerLate,
  dayMs,
  wards,
  type Seat,
  type Ticket,
  type Place,
  type Command,
} from "../operations";
import { products, regions, type Lead } from "./logic";
import { Item } from "./Leads";

export function isTicket(r: Lead): r is Ticket {
  return "contactId" in r;
}
export function PlaceFields({
  place: p,
  onChange,
  existing = "",
}: {
  place: Place;
  onChange: (p: Place) => void;
  existing?: string;
}) {
  const match = routeLead(p, existing);
  return (
    <section className="routing">
      <h3>
        <MapPin size={17} /> Địa bàn bàn giao
      </h3>
      <div className="coord">
        <label className="field">
          Loại địa chỉ
          <select
            value={p.kind}
            onChange={(e) =>
              onChange({
                ...p,
                kind:
                  e.target.value === "Công trình"
                    ? "Công trình"
                    : "Điểm kinh doanh",
              })
            }
          >
            <option>Công trình</option>
            <option>Điểm kinh doanh</option>
          </select>
        </label>
        <label className="field">
          Tên / địa chỉ
          <input
            value={p.project}
            maxLength={200}
            onChange={(e) => onChange({ ...p, project: e.target.value })}
            placeholder="VD. Villa Tây Hồ"
          />
        </label>
        <label className="field">
          Tỉnh / thành
          <select
            value={p.region}
            onChange={(e) =>
              onChange({ ...p, region: e.target.value, ward: "" })
            }
          >
            <option value="">Chưa xác định</option>
            {p.region && !regions.includes(p.region) && <option>{p.region}</option>}
            {regions.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Phường / xã
          <input
            list="territory"
            value={p.ward}
            disabled={!p.region}
            maxLength={120}
            placeholder="Chọn hoặc nhập"
            onChange={(e) => onChange({ ...p, ward: e.target.value })}
          />
          <datalist id="territory">
            {Object.keys(wards[p.region] ?? {}).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </datalist>
        </label>
      </div>
      <div className="routingResult">
        <UserCheck size={18} />
        <div>
          <b>{match.owner || "Hàng chờ phân công"}</b>
          <small>
            {match.basis}
            {match.nearby &&
              " · Gợi ý phối hợp " + match.nearby + " (chưa chia sẻ)"}
          </small>
        </div>
      </div>
    </section>
  );
}
type Run = (cmd: Command) => void;
export function WorkCard({
  row,
  seat,
  now,
  send,
  switchTo,
  tickets,
  pick,
}: {
  row: Ticket;
  seat: Seat;
  now: number;
  send: Run;
  switchTo: (r: Seat, id: string) => void;
  tickets: Ticket[];
  pick: (r: Lead) => void;
}) {
  const [place, setPlace] = useState(row.place),
    [adding, toggle] = useState(false),
    [brand, choose] = useState(row.brand),
    [interest, edit] = useState(""),
    [note, write] = useState("");
  const [when, schedule] = useState("");
  const nextAt = when ? Date.parse(when + "+07:00") : undefined;
  const invalid =
    nextAt !== undefined &&
    (!Number.isFinite(nextAt) || nextAt <= now || nextAt === row.callAt);
  function later(minutes: number) {
    schedule(
      new Date(now + (minutes + 420) * 60000).toISOString().slice(0, 16),
    );
  }
  const role = roleOf(seat),
    manager = role === "Marketing" || role === "Giám đốc",
    owner = seats.find((s) => seller(s) === row.owner);
  const linked = tickets.filter((r) => r.contactId === row.contactId);
  const keep = linked.find((r) => r.stage >= 4 || r.rework)?.owner;
  const [reason, reasonFor] = useState("");
  const [proof, confirm] = useState("");
  const status = alarms(row, now);
  return (
    <section className="workCard">
      <h3>{status.length === 0 ? "Đã ghi phản hồi" : status.join(" · ")}</h3>
      <small>
        {row.place.kind} ·{" "}
        {[row.place.project, row.place.ward, row.region]
          .filter(Boolean)
          .join(", ")}
      </small>
      {row.callAt !== undefined && (
        <p className="notice">
          <Clock3 size={15} /> Hẹn {localMoment(row.callAt)} · Giờ thử{" "}
          {localMoment(now)}
        </p>
      )}
      {row.stage < 6 && (
        <p className="notice">
          <Clock3 size={15} /> Hạn phản hồi {time(row.due)} · Giờ thử{" "}
          {time(now)}
        </p>
      )}
      {row.stage >= 4 && (
        <p>
          {row.basis}
          {row.nearby && " · Gợi ý phối hợp " + row.nearby + " (chưa chia sẻ)"}
        </p>
      )}
      {manager && !adding && row.stage < 4 && (
        <>
          {row.rework && (
            <>
              <p className="notice">
                {row.rework.from} yêu cầu bổ sung · {row.rework.note}
              </p>
              <label className="field">
                Thông tin bổ sung
                <textarea
                  value={reason}
                  onChange={(e) => reasonFor(e.target.value)}
                  maxLength={240}
                />
              </label>
            </>
          )}
          <PlaceFields place={place} existing={keep} onChange={setPlace} />
          <button
            className="btn primary"
            disabled={
              !routeLead(place, keep).owner || (!!row.rework && !reason.trim())
            }
            onClick={() =>
              send({
                op: "assign",
                id: row.id,
                place,
                supplement: reason.trim() || undefined,
              })
            }
          >
            Bàn giao cho Sale <ArrowRight />
          </button>
        </>
      )}
      {row.stage >= 4 &&
        (row.stage < 6 || row.callAt !== undefined || !!row.shareProof) &&
        role !== "Sale" &&
        owner && (
          <button
            className="btn primary"
            onClick={() => switchTo(owner, row.id)}
          >
            Chuyển vai Sale · {row.owner} <ArrowRight />
          </button>
        )}
      {role === "Sale" && row.stage === 4 && (
        <button
          className="btn primary"
          onClick={() => send({ op: "take", id: row.id })}
        >
          Nhận bàn giao
        </button>
      )}
      {role === "Sale" && (row.stage === 5 || row.callAt !== undefined) && (
        <>
          <label className="field">
            Kết quả liên hệ
            <textarea
              rows={3}
              value={note}
              onChange={(e) => write(e.target.value)}
              maxLength={240}
              placeholder="Khách cần gì, bước tiếp theo…"
            />
          </label>
          {
            <div className="callPlan">
              <label className="field">
                Hẹn gọi lại (giờ Việt Nam)
                <input
                  type="datetime-local"
                  min={new Date(now + 421 * 60000).toISOString().slice(0, 16)}
                  max="9999-12-31T23:59"
                  value={when}
                  aria-invalid={invalid}
                  onChange={(e) => schedule(e.target.value)}
                />
              </label>
              <div className="callQuick">
                <button
                  type="button"
                  className="chip"
                  onClick={() => later(30)}
                >
                  Sau 30 phút
                </button>
                <button
                  type="button"
                  className="chip"
                  onClick={() => later(60)}
                >
                  Sau 1 giờ
                </button>
                <button
                  type="button"
                  className="chip"
                  onClick={() => later(1440)}
                >
                  Ngày mai
                </button>
                {when && (
                  <button className="link" onClick={() => schedule("")}>
                    Bỏ chọn
                  </button>
                )}
              </div>
              {invalid ? (
                <p role="alert">Chọn giờ khác sau {localMoment(now)}.</p>
              ) : (
                <small>
                  {row.callAt
                    ? "Để trống khi đã gọi xong. Chọn giờ mới nếu cần hẹn lại."
                    : "Để trống nếu không cần hẹn. Giờ thử " + localMoment(now)}
                </small>
              )}
            </div>
          }
          <button
            className="btn primary"
            disabled={!note.trim() || invalid}
            onClick={() =>
              send(
                row.callAt === undefined
                  ? { op: "reply", id: row.id, note, nextAt }
                  : {
                      op: "follow",
                      id: row.id,
                      expected: row.callAt,
                      note,
                      nextAt,
                    },
              )
            }
          >
            {row.callAt
              ? nextAt
                ? "Đổi lịch gọi"
                : "Hoàn tất cuộc hẹn"
              : nextAt
                ? "Ghi phản hồi và hẹn gọi"
                : "Ghi phản hồi"}
          </button>
        </>
      )}
      {role === "Sale" && [4, 5].includes(row.stage) && !row.referral && (
        <details className="opsDetail">
          <summary>Trả về Marketing</summary>
          <label className="field">
            Cần bổ sung gì?
            <textarea
              value={reason}
              maxLength={240}
              onChange={(e) => reasonFor(e.target.value)}
            />
          </label>
          <button
            className="btn"
            disabled={!reason.trim()}
            onClick={() => send({ op: "return", id: row.id, note: reason })}
          >
            Trả đúng nhu cầu
          </button>
        </details>
      )}
      {row.place.kind === "Công trình" && (
        <details className="opsDetail" open={!!row.shareProof}>
          <summary>
            Chia sẻ cho đại lý {row.referral && " · " + row.referral.dealer}
          </summary>
          <p>
            {row.shareProof ??
              "Chưa có đồng ý riêng trên biểu mẫu. Chưa thể chia sẻ."}
          </p>
          {row.phoneProof && <p>Xác nhận khi gọi · {row.phoneProof}</p>}
          {row.referral && (
            <p>
              {row.referral.accepted
                ? "Đã phản hồi · " + localMoment(row.referral.accepted)
                : "Hạn phản hồi · " + localMoment(row.referral.sentAt + dayMs)}
            </p>
          )}
          {role === "Sale" && row.stage >= 5 && row.shareProof && (
            <>
              {!row.phoneProof ? (
                <>
                  <label className="field">
                    Xác nhận lại khi gọi
                    <input
                      maxLength={240}
                      value={proof}
                      onChange={(e) => confirm(e.target.value)}
                    />
                  </label>
                  <button
                    className="btn"
                    disabled={!proof.trim()}
                    onClick={() =>
                      send({ op: "confirmCall", id: row.id, note: proof })
                    }
                  >
                    Ghi xác nhận
                  </button>
                </>
              ) : !row.referral ? (
                <button
                  className="btn primary"
                  onClick={() => send({ op: "refer", id: row.id })}
                >
                  Chuyển thử cho đại lý tại {row.region}
                </button>
              ) : (
                !row.referral.accepted &&
                (dealerLate(row, now) ? (
                  <button
                    className="btn"
                    onClick={() => send({ op: "redirect", id: row.id })}
                  >
                    Chuyển sang đại lý kế tiếp
                  </button>
                ) : (
                  <button
                    className="btn"
                    onClick={() => send({ op: "ackDealer", id: row.id })}
                  >
                    Ghi nhận đại lý đã phản hồi
                  </button>
                ))
              )}
              <button
                className="btn"
                onClick={() => send({ op: "revoke", id: row.id })}
              >
                Thu hồi chia sẻ
              </button>
            </>
          )}
        </details>
      )}
      <h3>Lịch sử xử lý</h3>
      <ol className="eventLine">
        {row.history.map((v, i) => (
          <li key={i}>{v}</li>
        ))}
      </ol>
      <h3>Cùng liên hệ · {linked.length} nhu cầu</h3>
      {linked
        .filter((t) => t.id !== row.id)
        .map((t) => (
          <button className="task" key={t.id} onClick={() => pick(t)}>
            {t.id} · {t.interest} · {t.region}
            <ArrowRight className="push" />
          </button>
        ))}
      {manager && (
        <button
          className="link"
          onClick={() => {
            toggle(!adding);
            setPlace(adding ? row.place : empty);
          }}
        >
          <Plus size={15} />
          {adding ? "Hủy thêm" : "Thêm nhu cầu"}
        </button>
      )}
      {manager && adding && (
        <>
          <label className="field">
            Thương hiệu
            <select value={brand} onChange={(e) => choose(e.target.value)}>
              {[...new Set([...products, row.brand])].map((b) => (
                <option key={b}>{b}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Nhu cầu mới
            <input
              maxLength={200}
              value={interest}
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          <PlaceFields place={place} onChange={setPlace} existing={keep} />
          <button
            className="btn primary"
            disabled={!interest.trim()}
            onClick={() =>
              send({ op: "need", id: row.id, interest, brand, place })
            }
          >
            Lưu nhu cầu mới
          </button>
        </>
      )}
    </section>
  );
}
export function Alerts({
  items,
  now,
  seat,
  pick,
  label,
  set,
  salesQueue,
  send,
}: {
  items: Ticket[];
  now: number;
  seat: Seat;
  pick: (t: Lead) => void;
  label: string;
  set: (l: string) => void;
  salesQueue: boolean;
  send: Run;
}) {
  const filtered = items
    .filter((t) => !label || alarms(t, now).includes(label))
    .sort((a, b) => (a.callAt ?? a.due) - (b.callAt ?? b.due));
  return (
    <>
      <div className="blocktitle">
        <h3>
          {salesQueue ? "Đã giao Sale" : "Cần theo dõi"} · {items.length}
        </h3>
        {seat === "Giám đốc" && (
          <div className="opLine">
            <button className="btn" onClick={() => send({ op: "clock" })}>
              Thử +31 phút
            </button>
            <button
              className="btn"
              onClick={() => send({ op: "clock", day: true })}
            >
              Thử +24 giờ
            </button>
          </div>
        )}
      </div>
      <p>
        Giờ thử {time(now)} · Mỗi Lead chỉ tính một lần. Hồ sơ quá hạn được xếp
        trước.
      </p>
      <div className="modes">
        {[
          "",
          ...(salesQueue ? [] : ["Thiếu địa bàn", "Chờ bàn giao"]),
          "Chờ Sale nhận",
          "Chưa ghi phản hồi",
          "Quá hạn",
          "Hẹn gọi lại",
          "Chờ đại lý",
          "Cần chuyển đại lý",
          ...(salesQueue ? [] : ["Cần bổ sung"]),
        ].map((l) => (
          <button
            key={l}
            aria-pressed={l === label}
            className={"chip " + (l === label ? "on" : "")}
            onClick={() => set(l)}
          >
            {l || "Tất cả"} ·{" "}
            {l
              ? items.filter((t) => alarms(t, now).includes(l)).length
              : items.length}
          </button>
        ))}
      </div>
      {filtered.map((t) => (
        <Item key={t.id} r={t} select={() => pick(t)} />
      ))}
      {!filtered.length && <p>Không còn Lead trong nhóm này.</p>}
    </>
  );
}
