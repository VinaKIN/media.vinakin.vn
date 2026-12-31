import { Checks } from "./Checks";
import { PersonImage } from "../../../shared/ui/PersonImage";
import { photoOf } from "../logic/personal";
import { useState } from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  MessageCircle,
  Send,
  ShieldCheck,
  Unplug,
  Clock,
  FileCheck2,
} from "lucide-react";
import { useDesk, Empty, initials, dt } from "./Desk";
import { type Row } from "../logic/directory";
import { targets, exitStages } from "../logic/people-data";
import { ExcelAction, DownloadFile, UploadBundle } from "./Documents";
import { topicTitles } from "../logic/operations";

export function SplitView({ list }: { list: Row[] }) {
  const { open, editor, go } = useDesk();
  const [picked, pick] = useState("");
  const p = list.find((x) => x.id === picked) ?? list[0];
  if (!p) return <Empty />;
  const requests = p.info.requests ?? [];
  const pending = requests.filter((r) => r.state !== "Đã xác minh");
  const track = pending.length ? pending.map((x) => x.item) : p.missing;
  return (
    <div className="px-split">
      <div className="pp-scroll">
        <table>
          <thead>
            <tr>
              <th>Nhân viên</th>
              <th>Hồ sơ</th>
            </tr>
          </thead>
          <tbody>
            {list.map((x) => (
              <tr
                key={x.id}
                className={p.id === x.id ? "px-picked" : ""}
                onClick={() => pick(x.id)}
              >
                <td>
                  <button
                    className="pp-user"
                    onClick={(e) => {
                      e.stopPropagation();
                      open(x.id);
                    }}
                  >
                    <span className={"pp-avatar " + x.org}>
                      <PersonImage token={photoOf(x, "avatar")?.file.key}>
                        {initials(x.name)}
                      </PersonImage>
                    </span>
                    <span>
                      {x.name}
                      <small>
                        {x.id} · {x.department}
                      </small>
                    </span>
                  </button>
                </td>
                <td>
                  <button
                    className={
                      "pp-badge " + (x.missing.length ? "warn" : "good")
                    }
                    aria-label={"Xem nhanh " + x.id}
                    aria-pressed={x.id === p.id}
                  >
                    {x.info.requests?.some((y) => y.state === "Chờ kiểm tra")
                      ? "Chờ kiểm tra"
                      : x.missing.length
                        ? "Thiếu " + x.missing.length
                        : "Đã khai đủ"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <article className="px-preview" key={p.id}>
        <div className="px-cover">
          <div className="px-caption">Hồ sơ nhân sự · {p.id}</div>
          <div className="pp-bar">
            <b className="px-seal">
              <PersonImage token={photoOf(p, "avatar")?.file.key}>
                {initials(p.name)}
              </PersonImage>
            </b>
            <div>
              <h2>{p.name}</h2>
              <p>
                {p.title} · {p.branch}
              </p>
            </div>
          </div>
          <div className="pp-bar">
            <button className="ts-btn" onClick={() => open(p.id)}>
              Mở hồ sơ <ArrowUpRight size={16} />
            </button>
            <button
              className="ts-btn"
              onClick={() => go({ tab: "messages", person: p.id })}
            >
              <MessageCircle size={16} /> Trao đổi
            </button>
          </div>
        </div>
        <div className="px-inset">
          <div className="pp-line">
            <b>Giấy tờ đã khai</b>
            <strong>{p.percent}%</strong>
          </div>
          <progress value={p.percent} max="100" />
          <small>
            {requests.filter((r) => r.state === "Đã xác minh").length} yêu cầu
            đã xác minh · {pending.length} đang xử lý
          </small>
          <h3>{track.length ? "Cần theo dõi" : "Thông tin công tác"}</h3>
          {track.length ? (
            track.map((item) => (
              <button
                key={item}
                className="pp-line"
                onClick={() => open(p.id, 4)}
              >
                {item}
                <ArrowUpRight size={15} />
              </button>
            ))
          ) : (
            <p>
              {p.department} · {p.status}
            </p>
          )}
          <div className="pp-line">
            <span>Ngày vào làm</span>
            <b>{dt(p.joined)}</b>
          </div>
          <div className="pp-line">
            <span>Hợp đồng</span>
            <b>{p.contract?.number || "Chưa có"}</b>
          </div>
          {editor && (
            <button
              className="pp-link"
              onClick={() => go({ tab: "sync", person: p.id })}
            >
              Đối chiếu liên ứng dụng →
            </button>
          )}
        </div>
      </article>
    </div>
  );
}
export const panelTopic = [
  "list",
  "contracts",
  "changes",
  "equipment",
  "papers",
  "assets",
  "courses",
];
export function ProfileActions({ p, tab }: { p: Row; tab: number }) {
  const { go } = useDesk();
  return (
    <div className="pp-bar px-actions">
      {tab === 9 && <ExcelAction topic="standard" />}
      {panelTopic[tab] && <ExcelAction topic={panelTopic[tab]} />}
      <button
        className="pp-link"
        onClick={() => go({ tab: "messages", person: p.id })}
      >
        <MessageCircle size={16} /> Trao đổi về hồ sơ
      </button>
    </div>
  );
}
export function Requests({ p }: { p: Row }) {
  const { editor, d, today, save, params } = useDesk();
  const requests = p.info.requests ?? [];
  const [idx, change] = useState(() => Number(params.get("thread")) || 0);
  const x = requests[idx];
  const [text, type] = useState("");
  const options = Array.from(
    new Set([...p.missing, ...d.docs, ...Object.values(topicTitles)]),
  ).filter(
    (item) =>
      !requests.some((r) => r.item === item && r.state !== "Đã xác minh"),
  );
  return (
    <section className="px-requests">
      {editor && !p.active && (
        <p className="pp-info">
          Nhân sự nhận hộ · Hồ sơ chưa có tài khoản đang hoạt động. Tạo yêu cầu
          rồi nộp bản mới tại đây hoặc đối chiếu bản giấy trong Giấy tờ & Phúc
          lợi.
        </p>
      )}
      {editor && options.length > 0 && (
        <form
          className="pp-bar"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (
              await save(p.id, {
                kind: "request",
                item: String(f.get("item")),
                due: String(f.get("due")),
              })
            ) {
              change(requests.length);
              type("");
            }
          }}
        >
          <label>
            Giấy tờ cần bổ sung
            <select name="item">
              {options.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            Hạn phản hồi
            <input
              name="due"
              type="date"
              required
              min={today}
              defaultValue={today}
            />
          </label>
          <button className="ts-btn ts-main">Tạo yêu cầu</button>
        </form>
      )}
      {requests.length > 0 && (
        <div className="pp-bar">
          {requests.map((r, i) => (
            <button
              className="pp-chip"
              key={i}
              aria-pressed={idx === i}
              onClick={() => {
                change(i);
                type("");
              }}
            >
              {r.item} · {r.state}
            </button>
          ))}
        </div>
      )}
      {!x ? (
        <Empty>
          Chưa chọn yêu cầu. Khi có yêu cầu, tài liệu và phản hồi sẽ được theo
          dõi cùng nhau.
        </Empty>
      ) : (
        <div className="px-thread" key={idx}>
          <div>
            <div className="pp-line">
              <b>{x.item}</b>
              <span className="pp-badge">{x.state}</span>
            </div>
            <div className="px-log">
              {x.messages.map((m, i) => (
                <article
                  key={i}
                  className={m.by === "Nhân sự" ? "px-staff" : ""}
                >
                  <small>
                    {m.by} ·{" "}
                    {new Date(m.at).toLocaleString("vi-VN", {
                      timeZone: "Asia/Ho_Chi_Minh",
                    })}
                  </small>
                  {m.text}
                </article>
              ))}
            </div>
            {x.state !== "Đã xác minh" && (
              <>
                <label>
                  Mẫu phản hồi
                  <select value="" onChange={(e) => type(e.target.value)}>
                    <option value="">Chọn mẫu</option>
                    {(editor
                      ? [
                          "Vui lòng kiểm tra lại thông tin.",
                          "Tệp chưa rõ, vui lòng nộp lại.",
                          "Đã nhận, đang đối chiếu.",
                        ]
                      : ["Tôi đã nhận yêu cầu.", "Tôi cần hỗ trợ bổ sung."]
                    ).map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <textarea
                  maxLength={100}
                  aria-label="Trao đổi nội bộ"
                  placeholder="Trao đổi về hồ sơ, không ghi thông tin nhạy cảm…"
                  value={text}
                  onChange={(e) => type(e.target.value)}
                />
                <div className="pp-bar">
                  <button
                    className="ts-btn"
                    disabled={!text.trim()}
                    onClick={async () => {
                      if (await save(p.id, { kind: "reply", index: idx, text }))
                        type("");
                    }}
                  >
                    <Send size={15} />
                    Gửi nội bộ
                  </button>
                  {editor && x.state === "Chờ kiểm tra" && (
                    <>
                      <button
                        className="ts-btn"
                        disabled={!text.trim()}
                        onClick={async () => {
                          if (
                            await save(p.id, {
                              kind: "returnFile",
                              index: idx,
                              text,
                            })
                          )
                            type("");
                        }}
                      >
                        Trả lại kèm lý do
                      </button>
                      <button
                        className="ts-btn ts-main"
                        onClick={() =>
                          void save(p.id, {
                            kind: "verify",
                            index: idx,
                            text: "Đã đối chiếu bản " + x.versions.length,
                          })
                        }
                      >
                        <ShieldCheck size={16} />
                        Xác minh bản {x.versions.length}
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
          <aside>
            <b>Việc liên quan</b>
            <p>Phụ trách · {x.state === "Chờ bổ sung" ? p.name : "Nhân sự"}</p>
            <p>
              Hạn · {dt(x.due)}{" "}
              {x.due && x.due < today && x.state !== "Đã xác minh"
                ? "· Quá hạn"
                : ""}
            </p>
            {x.versions.map((v, i) => (
              <DownloadFile
                key={v.file.key}
                file={v.file}
                id={p.id}
                index={idx}
                version={i}
              />
            ))}
            {x.state === "Chờ bổ sung" && (
              <UploadBundle id={p.id} item={x.item} />
            )}
            <small>
              Trao đổi không đóng yêu cầu. Chỉ xác minh sau khi kiểm tra đúng
              phiên bản.
            </small>
          </aside>
        </div>
      )}
    </section>
  );
}
export function Messages() {
  const { rows, params, go, open } = useDesk();
  const [q, type] = useState("");
  const list = rows
    .filter((r) =>
      (r.id + " " + r.name).toLowerCase().includes(q.toLowerCase()),
    )
    .sort(
      (a, b) => (b.info.requests?.length ?? 0) - (a.info.requests?.length ?? 0),
    );
  const p = list.find((r) => r.id === params.get("person")) ?? list[0];
  return (
    <div className="px-messages">
      <section className="pp-box">
        <input
          type="search"
          placeholder="Tìm người, mã nhân viên…"
          aria-label="Tìm cuộc trao đổi"
          value={q}
          onChange={(e) => type(e.target.value)}
        />
        <div className="px-people">
          {list.map((r) => (
            <button
              className="pp-line"
              key={r.id}
              aria-pressed={p?.id === r.id}
              onClick={() => go({ person: r.id })}
            >
              <span>
                {r.name}
                <small>
                  {r.id} ·{" "}
                  {r.info.requests?.filter((x) => x.state !== "Đã xác minh")
                    .length ?? 0}{" "}
                  đang mở
                </small>
              </span>
            </button>
          ))}
        </div>
      </section>
      <section className="pp-box">
        {p ? (
          <>
            <div className="pp-bar">
              <h2>{p.name}</h2>
              <button className="pp-link" onClick={() => open(p.id, 4)}>
                Mở hồ sơ ↗
              </button>
            </div>
            <small>Hội thoại cục bộ · Chưa gửi qua kênh thật</small>
            <Requests key={p.id} p={p} />
          </>
        ) : (
          <Empty />
        )}
      </section>
    </div>
  );
}
export function Connections() {
  const { d, rows, params, save, go } = useDesk();
  const [filter, set] = useState("");
  const id = params.get("person") ?? "";
  const packets = (d.packets ?? []).filter(
    (x) => (!id || x.id === id) && (!filter || x.status === filter),
  );
  return (
    <section className="pp-box">
      <h2>Đối chiếu liên ứng dụng</h2>
      <Checks filter={filter} select={set} />
      <p className="pp-info">
        Thử cục bộ bằng biên nhận giả định. Dữ liệu ở các ứng dụng khác được giữ
        nguyên.
      </p>
      <form
        className="pp-bar"
        onSubmit={(e) => {
          e.preventDefault();
          if (id)
            void save(id, {
              kind: "dispatch",
              target: String(
                new FormData(e.currentTarget).get("target"),
              ) as (typeof targets)[number],
            });
        }}
      >
        <select
          aria-label="Chọn nhân viên đối chiếu"
          value={id}
          onChange={(e) => go({ person: e.target.value })}
        >
          <option value="">Tất cả nhân viên</option>
          {rows.map((r) => (
            <option key={r.id} value={r.id}>
              {r.id} · {r.name}
            </option>
          ))}
        </select>
        <select name="target" aria-label="Ứng dụng đích">
          {targets.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <button className="ts-btn ts-main" disabled={!id}>
          Tạo yêu cầu đối chiếu
        </button>
        <select
          aria-label="Trạng thái gửi"
          value={filter}
          onChange={(e) => set(e.target.value)}
        >
          <option value="">Tất cả trạng thái</option>
          {["Chờ gửi", "Chờ đối chiếu", "Bị chặn", "Đã nhận"].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </form>
      {!packets.length && (
        <Empty>
          Chưa có lần chuyển phù hợp. Chọn nhân viên và ứng dụng để thử.
        </Empty>
      )}
      {packets.map((x) => {
        const send = (result: "accepted" | "lost" | "denied" | "resume") =>
          void save(x.id, { kind: "deliver", code: x.code, result });
        return (
          <div className="pp-line" key={x.code}>
            <span>
              <b>
                #{x.code} · {x.id} → {x.target}
              </b>
              <small>
                {x.reason} · {x.tries} lượt gửi ·{" "}
                {new Date(x.at).toLocaleString("vi-VN")}
              </small>
            </span>
            <span className="pp-badge">{x.status}</span>
            <div className="pp-bar">
              {x.status === "Chờ gửi" ? (
                <>
                  <button className="ts-btn" onClick={() => send("accepted")}>
                    Gửi thử
                  </button>
                  <button className="pp-link" onClick={() => send("lost")}>
                    <Unplug size={14} />
                    Thử mất kết nối
                  </button>
                  <button className="pp-link" onClick={() => send("denied")}>
                    Thử thiếu quyền
                  </button>
                </>
              ) : x.status === "Chờ đối chiếu" ? (
                <button className="ts-btn" onClick={() => send("accepted")}>
                  Kiểm tra trước khi gửi lại
                </button>
              ) : x.status === "Bị chặn" ? (
                <button className="ts-btn" onClick={() => send("resume")}>
                  Thử khôi phục quyền
                </button>
              ) : (
                <span>
                  <CheckCircle2 size={16} /> {x.receipt}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
}
export function Pending({ waiting }: { waiting?: number }) {
  const { rows: all, d, go, today, editor, alerts } = useDesk();
  const rows = all.filter(p => !d.rosterBin?.some(r => r.id === p.id));
  const open = rows.flatMap(
    (p) => p.info.requests?.filter((r) => r.state !== "Đã xác minh") ?? [],
  );
  const drafts = d.batches?.filter((b) => b.status === "Nháp") ?? [];
  const blocked =
    d.packets?.filter(
      (x) => x.status === "Chờ đối chiếu" || x.status === "Bị chặn",
    ).length ?? 0;
  return (
    <section className="pp-box pp-today">
      <div className="pp-bar">
        <h3 className="pp-grow">Việc cần xử lý</h3>
        <span>{dt(today)}</span>
      </div>
      <div className="pp-queues">
        <button onClick={() => go({ tab: "proposals", box: "4" })}>
          <FileCheck2 size={17} />
          <span>Chờ tôi duyệt</span>
          <b>{waiting ?? "—"}</b>
        </button>
        <button onClick={() => go({ tab: "alerts" })}>
          <Clock size={17} />
          <span>Cảnh báo</span>
          <b>{alerts.filter((a) => !a.done).length}</b>
        </button>
        <button onClick={() => go({ tab: "messages" })}>
          <MessageCircle size={17} />
          <span>
            Yêu cầu hồ sơ
            {open.some((r) => r.due && r.due < today) && (
              <small>
                {open.filter((r) => r.due && r.due < today).length} quá hạn
              </small>
            )}
          </span>
          <b>{open.length}</b>
        </button>
        {editor && (
          <button onClick={() => go({ tab: "exit" })}>
            <ArrowUpRight size={17} />
            <span>Chờ bàn giao</span>
            <b>
              {
                rows.filter(
                  (r) => r.quit && r.info.exit < exitStages.length - 1,
                ).length
              }
            </b>
          </button>
        )}
      </div>
      {editor && (!!blocked || drafts.length > 0) && (
        <div className="pp-bar px-pending">
          {!!blocked && (
            <button className="pp-chip" onClick={() => go({ tab: "sync" })}>
              <Unplug size={15} />
              {blocked} kết nối cần xử lý
            </button>
          )}
          {drafts.map((b) => (
            <button
              className="pp-chip"
              key={b.batch}
              onClick={() => go({ tab: "list", excel: b.topic })}
            >
              <FileCheck2 size={15} />
              Nháp {topicTitles[b.topic]} · {b.rows.length}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
