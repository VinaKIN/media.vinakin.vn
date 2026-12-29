import { ClientHistory } from "./Guided";
import { labels as personal } from "../../lib/group/chat-prefs";
import { useState } from "react";
import {
  Sparkles,
  LockKeyhole,
  X,
  ChevronRight,
  ArrowUpRight,
} from "lucide-react";
import {
  assistants,
  advise,
  commands as agents,
  customerOf,
  type Agent,
} from "./logic/attention";
import { link, href } from "./logic/overview";
import { norm } from "../../lib/crm/relations";
import { memberName, isOutside } from "../../lib/group/chat-rooms";
import type { Thread } from "./logic/inbox";
import { useHub, type Hub } from "./state";

type RoomProps = { h: Hub; t: Thread; close: () => void };
export function RoomCRM({ h, t, close }: RoomProps) {
  const c = customerOf(h.db, t);
  return (
    <div className="vh-content vq-guide">
      <div className="vq-line">
        <h3>Hồ sơ liên kết</h3>
        <button onClick={close} aria-label="Đóng hồ sơ">
          <X />
        </button>
      </div>
      <label>
        Nhãn cá nhân
        <select
          value={t.personal ?? ""}
          onChange={(e) => {
            const chosen = personal.find((l) => l.id === e.target.value);
            h.save((p) => {
              const labels = { ...p.labels };
              if (chosen) labels[t.room.id] = chosen.id;
              else delete labels[t.room.id];
              return { ...p, labels };
            });
          }}
        >
          <option value="">Chưa gắn nhãn</option>
          {personal.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      </label>
      {c ? (
        <>
          <a className="vh-line" href={link(c, h.portable)}>
            <span>
              <b>
                {c.name} · {c.id}
              </b>
              <small>{c.rep || "Chưa phân công"}</small>
            </span>
            <ArrowUpRight />
          </a>

          <h4>Cần theo dõi</h4>
          {h.x.alerts
            .filter((a) => a.row.customer === c.id)
            .map((a) => (
              <a
                className="vh-line vq-warm"
                key={a.row.id}
                href={link(a.row, h.portable)}
              >
                {a.title} · {a.row.id} ↗
              </a>
            ))}
          {![...h.x.alerts].some((a) => a.row.customer === c.id) && (
            <p>Chưa có cảnh báo cho khách này.</p>
          )}
          <ClientHistory h={h} client={c.id} />
        </>
      ) : t.project ? (
        <>
          <b>
            {t.project.name} · {t.project.brand}
          </b>
          <p>Đối chiếu mẫu, bản vẽ và tiến độ tại phòng công trình.</p>
          <a
            className="vh-line"
            onClick={(e) => {
              if (!h.syncPerson()) e.preventDefault();
            }}
            href={h.chatLink(t.room.id) + "&panel=details"}
          >
            Xem chi tiết công trình ↗
          </a>
        </>
      ) : (
        <p>
          Chưa gắn khách hàng. Chọn Hồ sơ, mở khách rồi bấm “Trao đổi” để tạo
          nhóm có liên kết.
        </p>
      )}
      <div className="vq-chips">
        {[
          ["customers", "Tạo khách hàng"],
          ["deals", "Tạo cơ hội"],
          ["quotes", "Lập báo giá"],
        ].map(([path, label]) => (
          <a
            className="vh-line"
            key={path}
            href={
              href(h.portable, path) +
              "?view=new" +
              (c && path !== "customers"
                ? "&from=" + encodeURIComponent(c.id)
                : "")
            }
          >
            {label} ↗
          </a>
        ))}
      </div>
    </div>
  );
}
export function RoomGuide({
  h,
  t,
  close,
  initial,
  query,
  people,
  insert,
  mention,
  pick,
  assign,
}: RoomProps & {
  pick?: (a: Agent) => void;
  initial?: Agent;
  query: string;
  people: boolean;
  insert: (text: string) => void;
  mention: (text: string) => void;
  assign: (text: string) => void;
}) {
  const [agent, choose] = useState(initial),
    [text, write] = useState(initial ? query : ""),
    [asked, ask] = useState(initial ? query : "");
  const answer = agent ? advise(agent, asked, t, h.db, h.x) : "";
  const canDraft = agent === "CSKH" && answer.startsWith("Chào ");
  const matches = (s: string) => norm(s).includes(norm(initial ? "" : query));
  const names = people
    ? t.room.members.filter(
        (m) =>
          m.id !== h.me.id &&
          !isOutside(t.room, m.id) &&
          matches(memberName(t.room, m.id)),
      )
    : [];
  const options = agents.filter((a) => matches(a + " " + assistants[a]));
  return (
    <section
      className="vh-content vq-guide"
      aria-label="Trợ lý trong hội thoại"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          close();
        }
      }}
    >
      <div className="vq-line">
        <h3>
          <Sparkles /> {agent ? "@" + agent : "Hỏi trợ lý AI"}
        </h3>
        <button aria-label="Đóng trợ lý" onClick={close}>
          <X />
        </button>
      </div>
      <small>
        <LockKeyhole /> Chỉ bạn thấy · Gợi ý theo quy tắc trên máy
      </small>
      {agent ? (
        <>
          <p>
            <b>{assistants[agent]}</b> · {t.name}
          </p>
          <form
            className="vq-line"
            onSubmit={(e) => {
              e.preventDefault();
              ask(text.trim());
            }}
          >
            <input
              autoFocus
              aria-label="Hỏi riêng trợ lý"
              maxLength={500}
              placeholder="Nhập câu hỏi riêng…"
              value={text}
              onChange={(e) => write(e.target.value)}
            />
            <button className="vh-primary">Hỏi</button>
          </form>
          <div className="vq-answer" role="status">
            {canDraft && <b>Nháp của AI</b>}
            {answer}
          </div>
          <small>
            Nguồn ·{" "}
            {canDraft
              ? "Mẫu chăm sóc"
              : agent === "GiamDoc"
                ? "CRM trong quyền xem"
                : (customerOf(h.db, t)?.id ?? t.name)}
          </small>
          <div className="vq-chips">
            {canDraft && (
              <button onClick={() => insert(answer)}>
                Chèn nháp · Chưa gửi
              </button>
            )}
            {agent === "CongViec" && (
              <button onClick={() => assign("Theo dõi phản hồi · " + t.name)}>
                Soạn nhiệm vụ
              </button>
            )}
            <button
              onClick={() => {
                choose(undefined);
                write("");
                ask("");
              }}
            >
              Đổi trợ lý
            </button>
            <button onClick={close}>Về trò chuyện</button>
          </div>
        </>
      ) : (
        <>
          {names.length > 0 && (
            <>
              <h4>Nhắc người trong nhóm</h4>
              <div className="vq-chips">
                {names.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => mention(memberName(t.room, m.id))}
                  >
                    @{memberName(t.room, m.id)}
                  </button>
                ))}
              </div>
            </>
          )}
          <h4>Trợ lý theo chuyên môn</h4>
          {options.map((a) => (
            <button
              className="vh-line"
              key={a}
              onClick={() => (pick ? pick(a) : choose(a))}
            >
              <Sparkles />
              <span>
                <b>@{a}</b>
                <small>{assistants[a]}</small>
              </span>
              <ChevronRight />
            </button>
          ))}
          {!options.length && !names.length && (
            <p>Không tìm thấy. Thử @AI hoặc @CSKH.</p>
          )}
        </>
      )}
    </section>
  );
}

// Only bind CRM data when the full chat and quick chat identify the same person.
export function ChatGuide({
  portable,
  person,
  room,
  initial,
  query,
  close,
  insert,
  assign,
}: {
  portable: boolean;
  person: string;
  room: string;
  initial: Agent;
  query: string;
  close: () => void;
  insert: (text: string) => void;
  assign: (text: string) => void;
}) {
  const h = useHub(portable);
  const t = h?.threads.find((x) => x.room.id === room);
  if (!h || h.me.id !== person || !t)
    return (
      <p role="alert">
        Chưa có quyền dùng trợ lý CRM cho người và phòng đang chọn. Kiểm tra vai
        trò trên Bàn Làm Việc.
      </p>
    );
  return (
    <div className="vh vq-full">
      <RoomGuide
        h={h}
        t={t}
        people={false}
        initial={initial}
        query={query}
        close={close}
        mention={close}
        insert={insert}
        assign={assign}
      />
    </div>
  );
}
