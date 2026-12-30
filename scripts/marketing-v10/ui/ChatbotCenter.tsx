import { useEffect, useRef, useState, type ReactNode } from "react";
import { chatbotSignIn } from "../../suite-entry";
import {
  ArrowUpRight,
  BookOpenCheck,
  Bot,
  CheckCheck,
  ChevronRight,
  Clock3,
  Earth,
  Headset,
  Camera,
  MessagesSquare,
  MessageCircle,
  MessageCircleMore,
  Music2,
  Phone,
  Play,
  Radio,
  RefreshCw,
  ScrollText,
  Search,
  UserRoundCheck,
  Users,
} from "lucide-react";
import {
  archiveKey,
  checkTemplate,
  intent,
  botTabs,
  channelName,
  readArchive,
  type Archive,
  type ArchiveResult,
  type BotTab,
} from "../chatbot";
import { answer, emptyDesk } from "../desk";
import { localMoment } from "../operations";
import { norm } from "./logic";
import type { Ctx } from "./kit";
import { Knowledge } from "./WorkspaceTools";

declare const CHATBOT_EXAMPLES: Archive & {
  questions: { q: string; expect: string }[];
};
declare const MASCOT: string;
const samples: typeof CHATBOT_EXAMPLES =
  typeof CHATBOT_EXAMPLES === "undefined"
    ? {
        questions: [],
        threads: [],
        templates: [],
        leads: [],
        unanswered: [],
        channels: {},
        sales: [],
      }
    : CHATBOT_EXAMPLES;

const channels = [
  ["Web", "web", Earth, "Khung chat website"],
  ["Messenger", "messenger", MessageCircleMore, "Fanpage Facebook"],
  ["Zalo OA", "zalo", MessageCircle, "Tài khoản doanh nghiệp"],
  ["TikTok", "tiktok", Music2, "TikTok Business"],
  ["Instagram", "instagram", Camera, "Tin nhắn trực tiếp"],
  ["Zalo cá nhân", "personal", Phone, "Nhân viên tự liên hệ"],
] as const;
type Template = Archive["templates"][number];
type Conversation = {
  id: string;
  name: string;
  channel: string;
  source: string;
  handler: string;
  messages: { who: string; text: string; at: string }[];
};
const statuses: Record<ArchiveResult["state"], string> = {
  ready: "Đang xem bản lưu Marketing cũ trên trình duyệt này. Chỉ đọc.",
  locked: "Có bản lưu trên máy. Sau khi đăng nhập, V10 sẽ tự mở lại và đọc bản lưu.",
  invalid: "Không đọc được định dạng bản lưu cũ. Dữ liệu được giữ nguyên.",
  empty: "Chưa tìm thấy bản lưu cũ trên trình duyệt này.",
  unavailable: "Trình duyệt chưa cho phép đọc bản lưu cũ.",
  denied: "Vai trò này không có quyền xem Chatbot.",
};

function current(ctx: Pick<Ctx, "seat">): ArchiveResult {
  if (typeof window === "undefined") return { state: "empty" };
  try {
    return readArchive(ctx.seat, window.localStorage, window.sessionStorage);
  } catch {
    return { state: "unavailable" };
  }
}

function sourceRows(data: Archive, ctx: Ctx, source: string): Conversation[] {
  const labels: Record<string, string> = {
    b: "Chatbot",
    u: "Khách",
    s: "Nhân viên",
    n: "Ghi chú",
  };
  const rows = data.threads.map((c) => ({
    id: "old-" + c.id,
    name: c.name || "Khách chưa để lại tên",
    channel: channelName(c.channel),
    source,
    handler: c.human ? c.handler || "Nhân viên" : "Chatbot",
    messages: c.msgs.map((m) => ({
      who: labels[m.r] || "Khác",
      text: m.t,
      at: m.at.replace("T", " ").slice(0, 16),
    })),
  }));
  const v10 = ctx.m.threads.map((c) => ({
    id: "v10-" + c.id,
    name: c.name,
    channel: channelName(c.source),
    source: "V10",
    handler: c.owner || "Chưa nhận trực",
    messages: c.messages.map((m) => ({
      who: m.dir,
      text: m.body,
      at: localMoment(m.at),
    })),
  }));
  return [...v10, ...rows];
}

function Conversations({
  rows,
  openInbox,
  recent = false,
}: {
  rows: Conversation[];
  openInbox: () => void;
  recent?: boolean;
}) {
  const [term, set] = useState("");
  const shown = rows.filter(
    (r) =>
      !term ||
      norm(
        [r.name, r.channel, r.handler, ...r.messages.map((m) => m.text)].join(
          " ",
        ),
      ).includes(norm(term)),
  );
  return (
    <>
      {!recent && (
        <label className="botSearch">
          <Search size={16} aria-hidden />
          <input
            aria-label="Tìm hội thoại"
            placeholder="Tìm khách, nhân viên hoặc tin nhắn"
            value={term}
            onChange={(e) => set(e.target.value)}
          />
        </label>
      )}
      {!shown.length && (
        <p>
          {term
            ? "Không có hội thoại phù hợp."
            : "Chưa có hội thoại trên kênh này."}
        </p>
      )}
      {shown.slice(0, recent ? 5 : undefined).map((r) => (
        <details className="botConversation" key={r.id}>
          <summary>
            <span className="botAvatar">{r.channel.slice(0, 1)}</span>
            <span>
              <b>{r.name}</b>{" "}
              <small>
                · {r.channel} · {r.source}
              </small>
              <small>{r.messages.at(-1)?.text || "Chưa có tin nhắn"}</small>
            </span>
            <ChevronRight size={16} />
          </summary>
          <div className="botDialog">
            <small>Phụ trách · {r.handler}</small>
            {r.messages.map((m, i) => (
              <section key={i}>
                <small>
                  {m.who} · {m.at}
                </small>
                <p>{m.text}</p>
              </section>
            ))}
          </div>
        </details>
      ))}
      <button className="link" onClick={openInbox}>
        Mở Hộp thư V10 <ArrowUpRight size={14} />
      </button>
    </>
  );
}

function Branches({ inputs }: { inputs: boolean }) {
  const xs = inputs ? [16.67, 50, 83.33] : [8.33, 25, 41.67, 58.33, 75, 91.67];
  return (
    <svg
      className="botPaths"
      viewBox="0 0 100 32"
      preserveAspectRatio="none"
      aria-hidden
    >
      {xs.map((x) => {
        const a = inputs ? x : 50 + (x - 50) * 0.16,
          b = inputs ? 50 + (x - 50) * 0.16 : x;
        return (
          <path
            key={x}
            d={`M${a},0 C${a},20 ${b},12 ${b},32`}
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
    </svg>
  );
}

function Library({
  data,
  copy,
  source,
}: {
  data: Archive;
  copy: (t: Template) => void;
  source: string;
}) {
  const [term, search] = useState("");
  const rows = data.templates.filter((t) =>
    norm(t.title + " " + t.text).includes(norm(term)),
  );
  return (
    <section className="card">
      <div className="vbar">
        <h3 className="push">
          Kịch bản và kho trả lời · {source} ({data.templates.length})
        </h3>
        <input
          aria-label="Tìm kịch bản"
          value={term}
          placeholder="Tìm kịch bản…"
          onChange={(e) => search(e.target.value)}
        />
      </div>
      {!rows.length && <p>Không tìm thấy kịch bản.</p>}
      {rows.map((t) => (
        <details key={t.key} className="botScript">
          <summary>
            {t.title}{" "}
            <small>
              · v{t.ver} · {t.status === "duyet" ? "Đã duyệt" : "Chờ duyệt"}
            </small>
          </summary>
          <p>{t.text}</p>
          {t.hist.map((v, i) => (
            <p key={i}>
              <small>
                v{v.ver} · {v.at}
              </small>{" "}
              {v.text}
            </p>
          ))}
          <button className="btn" onClick={() => copy(t)}>
            Dùng làm mẫu V10
          </button>
        </details>
      ))}
    </section>
  );
}

function Rehearsal({ data }: { data: Archive }) {
  const [question, ask] = useState("");
  const kind = intent(question);
  const matches = data.templates.find(
    (t) => t.key === (kind === "human" ? "chuyen_nguoi" : kind),
  );
  const issues = data.templates.filter((t) => checkTemplate(t.text));
  const results = samples.questions.map((t) => ({
    ...t,
    ok: intent(t.q) === t.expect,
  }));
  return (
    <>
      <label className="vstack">
        Thử nhận diện nhu cầu
        <input
          placeholder="Ví dụ, cho tôi gặp tư vấn viên"
          maxLength={240}
          value={question}
          onChange={(e) => ask(e.target.value)}
        />
      </label>
      {question.trim() && (
        <p aria-live="polite">
          {matches?.title ?? "Ngoài kịch bản"} ·{" "}
          {kind === "hoi_gia" ||
          kind === "human" ||
          matches?.status !== "duyet" ||
          checkTemplate(matches.text)
            ? "Chuyển nhân viên hỗ trợ"
            : matches.text}
        </p>
      )}
      <details>
        <summary>
          Nhận diện nhu cầu · {results.filter((r) => r.ok).length}/
          {results.length} tình huống khớp
        </summary>
        {results.map((t) => (
          <div key={t.q}>
            <button className="link" onClick={() => ask(t.q)}>
              {t.q}
            </button>{" "}
            · {t.ok ? "Khớp" : "Cần kiểm tra"}
          </div>
        ))}
      </details>
      <details>
        <summary>
          Kiểm tra nội dung · {issues.length}/{data.templates.length} mẫu cần rà
          soát
        </summary>
        {issues.length === 0 && (
          <p>
            Chưa phát hiện nội dung trống, dấu chờ xác nhận, giá hoặc số điện
            thoại theo bộ lọc mẫu.
          </p>
        )}
        {issues.map((t) => (
          <p key={t.key}>
            {t.title} · {checkTemplate(t.text)}
          </p>
        ))}
      </details>
    </>
  );
}

export function ChatbotCenter({
  ctx,
  editor,
}: {
  ctx: Ctx;
  editor: (draft?: Template) => ReactNode;
}) {
  const [record, update] = useState(() => current(ctx));
  const [tab, select] = useState<BotTab>("Tổng quan");
  const [draft, edit] = useState<Template>();
  const [all, expand] = useState(false);
  const phone = useRef<HTMLElement>(null);
  const editPanel = useRef<HTMLDivElement>(null);
  const tablist = useRef<HTMLDivElement>(null);
  const seat = ctx.seat;
  useEffect(() => {
    const refresh = () => {
      const next = current({ seat });
      update(next);
      if (next.state !== "ready") edit(undefined);
    };
    const changed = (e: StorageEvent) => {
      if (!e.key || e.key === archiveKey || e.key === "vk_static_login")
        refresh();
    };
    window.addEventListener("storage", changed);
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      window.removeEventListener("storage", changed);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [seat]);
  if (seat !== "Marketing" && seat !== "Giám đốc") return null;
  const restored = record.state === "ready";
  const data = restored ? record.data : samples;
  const source = restored ? "Bản lưu cũ" : "Mẫu gốc";
  const desk = ctx.m.desk ?? emptyDesk();
  const available = desk.library.filter(
    (t) => answer(desk, t.brand, t.question, ctx.now)?.id === t.id,
  );
  const approved = data.templates.filter((t) => t.status === "duyet").length;
  const replies = ctx.m.settings.filter((s) => s.name === "Trả lời");
  const rows = sourceRows(data, ctx, source);
  const oldBot = data.threads.filter(
    (c) =>
      !c.human && c.msgs.some((m) => m.r === "u") && c.msgs.at(-1)?.r === "b",
  ).length;
  const routed = data.leads.filter(
    (l) => !!l.sale || l.status === "nhan",
  ).length;
  const stats = [
    [MessagesSquare, "Hội thoại", rows.length],
    [Users, "Khách để lại thông tin", data.leads.length],
    [UserRoundCheck, "Đã chuyển cho Sale", routed],
    [
      Bot,
      "Bot tự xử lý",
      data.threads.length
        ? Math.round((100 * oldBot) / data.threads.length) + "%"
        : "—",
    ],
    [Clock3, "Chuyển Sale trung bình", "—"],
  ] as const;
  const go = (t: BotTab) => {
    select(t);
    expand(false);
  };
  const test = () => {
    go("Tổng quan");
    requestAnimationFrame(() => {
      phone.current?.scrollIntoView({ block: "center" });
      phone.current?.querySelector("input")?.focus({ preventScroll: true });
    });
  };
  const compose = (t?: Template) => {
    edit(t);
    go("Kịch bản");
    requestAnimationFrame(() => {
      editPanel.current?.scrollIntoView({ block: "center" });
      editPanel.current?.querySelector("input")?.focus({ preventScroll: true });
    });
  };
  const openInbox = () => ctx.go("Hộp thư");
  return (
    <div className="botCenter vstack">
      <section className="card botSummary">
        <div className="botActions">
          <span>
            Kịch bản{" "}
            <b>
              {approved}/{data.templates.length}
            </b>{" "}
            đã duyệt
          </span>
          <button onClick={() => go("Khách")}>
            Bảng Sale <b>{data.sales.length || "—"}</b>
          </button>
          <button onClick={() => go("Đào tạo")}>
            Câu chưa trả lời <b>{data.unanswered.length}</b>
          </button>
          <button className="btn" onClick={() => compose()}>
            <ScrollText size={15} /> Soạn mẫu trả lời
          </button>
          <button className="btn primary" onClick={test}>
            <Play size={15} /> Thử kịch bản
          </button>
        </div>
        <div className="botArchive">
          <span role="status">
            <b>{source} · </b>
            {statuses[record.state]}
          </span>
          {record.state !== "invalid" &&
            record.state !== "unavailable" &&
            typeof location !== "undefined" &&
            location.protocol !== "file:" && (
              <a href={record.state === "locked" ? chatbotSignIn : "index.html#legacy-adv"}>
                {record.state === "locked" ? "Đăng nhập bản cũ" : "Mở bản gốc"}{" "}
                ↗
              </a>
            )}
          <button
            title="Đọc lại dữ liệu trên trình duyệt"
            aria-label="Đọc lại bản lưu"
            onClick={() => update(current(ctx))}
          >
            <RefreshCw size={14} />
          </button>
        </div>
      </section>
      <div className="botStats">
        {stats.map(([Icon, label, value], i) => (
          <button
            key={label}
            className="card"
            onClick={() => {
              if (i === 1 || i === 2 || i === 4) go("Khách");
              else {
                go("Tổng quan");
                expand(true);
                requestAnimationFrame(() =>
                  document
                    .getElementById("botRecent")
                    ?.scrollIntoView({ block: "start" }),
                );
              }
            }}
          >
            <span>
              <Icon size={17} />
              {label}
            </span>
            <b>{value}</b>
            {i === 0 && (
              <small>
                {data.threads.length} {source.toLowerCase()} ·{" "}
                {ctx.m.threads.length} V10
              </small>
            )}
            {i === 3 && <small>{source} · Tin cuối của bot</small>}
          </button>
        ))}
      </div>
      <div
        ref={tablist}
        className="botTabs"
        role="tablist"
        aria-label="Trung tâm Chatbot"
        onKeyDown={(e) => {
          const i = botTabs.indexOf(tab);
          const n = botTabs.length;
          const next = {
            ArrowRight: (i + 1) % n,
            ArrowLeft: (i + n - 1) % n,
            Home: 0,
            End: n - 1,
          }[e.key];
          if (next === undefined) return;
          e.preventDefault();
          go(botTabs[next]);
          tablist.current?.querySelectorAll("button")[next]?.focus();
        }}
      >
        {botTabs.map((t, i) => (
          <button
            key={t}
            role="tab"
            id={"botTab" + i}
            aria-controls="botContent"
            aria-selected={tab === t}
            tabIndex={tab === t ? 0 : -1}
            onClick={() => go(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <div
        id="botContent"
        className="vstack"
        role="tabpanel"
        aria-labelledby={"botTab" + botTabs.indexOf(tab)}
      >
        {tab === "Tổng quan" && (
          <>
            <section className="card botFlow">
              <div className="vbar">
                <h3 className="push">Luồng chatbot</h3>
                <small>Chọn một thẻ để xem chi tiết</small>
              </div>
              <div className="botNodes">
                <button onClick={() => go("Kịch bản")}>
                  <ScrollText />
                  <span>
                    Kịch bản và kho trả lời
                    <small>
                      {data.templates.length} mẫu · {replies.length} câu trả lời
                      V10
                    </small>
                  </span>
                </button>
                <button onClick={() => ctx.go("Tri thức AI")}>
                  <BookOpenCheck />
                  <span>
                    Tri thức mức Công khai
                    <small>{available.length} câu trả lời V10 đã duyệt</small>
                  </span>
                </button>
                <button onClick={() => go("Khách")}>
                  <Headset />
                  <span>
                    Bảng Sale<small>Tiếp nhận theo khu vực</small>
                  </span>
                </button>
              </div>
              <Branches inputs />
              <button className="botBrain" onClick={test}>
                {typeof MASCOT !== "undefined" && (
                  <span
                    aria-hidden
                    className="botPortrait"
                    style={{ backgroundImage: "url(" + MASCOT + ")" }}
                  />
                )}
                <span>
                  Bộ não chatbot
                  <small>Thử câu trả lời đã duyệt hoặc chuyển nhân viên</small>
                </span>
                <ChevronRight size={20} />
              </button>
              <Branches inputs={false} />
              <div className="botNodes botChannels">
                {channels.map(([name, key, Icon]) => {
                  const dest = channelName(key);
                  const count = rows.filter((r) => r.channel === dest).length;
                  return (
                    <button
                      key={key}
                      onClick={() => {
                        const target = botTabs.find((t) => t === dest);
                        go(target ?? "Cài đặt kênh");
                      }}
                    >
                      <Icon />
                      <span>
                        {name}
                        <small>
                          {key === "personal"
                            ? "Thủ công"
                            : count
                              ? count + " hội thoại"
                              : "Chưa kết nối"}
                        </small>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
            <div className="vsplit">
              <section className="card" id="botRecent">
                <div className="vbar">
                  <h3 className="push">
                    {all ? "Tất cả hội thoại" : "Hộp thư gần đây"}
                  </h3>
                  <button className="link" onClick={() => expand(!all)}>
                    {all ? "Thu gọn" : "Xem tất cả"}
                  </button>
                </div>
                <Conversations
                  rows={rows}
                  openInbox={openInbox}
                  recent={!all}
                />
              </section>
              <section className="card vstack botPhone" ref={phone}>
                <h3>
                  <Bot size={19} /> Thử kịch bản
                </h3>
                <Knowledge ctx={ctx} d={desk} page="Trung tâm Chatbot" />
              </section>
            </div>
            <section className="card vbar">
              <h3>Cố vấn nội bộ</h3>
              <small className="push">
                Xem số liệu và việc cần làm trong Marketing.
              </small>
              <button className="btn" onClick={() => ctx.go("Dashboard")}>
                Mở Dashboard
              </button>
            </section>
          </>
        )}
        {["Web", "Zalo", "Messenger", "TikTok"].includes(tab) && (
          <section key={tab} className="card vstack">
            <div className="vbar">
              <h3 className="push">Hội thoại · {tab}</h3>
              <button className="btn" onClick={() => go("Cài đặt kênh")}>
                Cài đặt kênh
              </button>
            </div>
            <Conversations
              rows={rows.filter((r) => r.channel === tab)}
              openInbox={openInbox}
            />
          </section>
        )}
        {tab === "Kịch bản" && (
          <>
            <div ref={editPanel} className="vstack">
              {draft && (
                <div className="vbar">
                  <strong className="push">
                    Bản sao {draft.title} · v{draft.ver}
                  </strong>
                  <button className="btn" onClick={() => edit(undefined)}>
                    Bỏ bản sao
                  </button>
                </div>
              )}
              {editor(draft)}
            </div>
            <Library data={data} source={source} copy={compose} />
          </>
        )}
        {tab === "Đào tạo" && (
          <>
            <section className="card vstack">
              <div className="vbar">
                <h3 className="push">Bộ kiểm tra</h3>
                <button className="btn" onClick={() => ctx.go("Tri thức AI")}>
                  Quản lý tri thức
                </button>
                <button className="btn primary" onClick={test}>
                  Thử trả lời
                </button>
              </div>
              <p>
                {available.length} câu có thể dùng trong {desk.library.length}{" "}
                tài liệu V10. Chỉ dùng nội dung công khai, đã duyệt và còn hạn.
              </p>
              <Rehearsal data={data} />
              {desk.library.map((t) => (
                <details key={t.id}>
                  <summary>
                    {t.brand} · {t.question}
                  </summary>
                  {available.includes(t) ? (
                    <p>{t.answer}</p>
                  ) : (
                    <p>
                      Chưa đủ điều kiện trả lời hoặc đã có phiên bản thay thế.
                    </p>
                  )}
                </details>
              ))}
            </section>
            <section className="card vstack">
              <h3>Câu bot chưa trả lời được · {data.unanswered.length}</h3>
              {!data.unanswered.length && (
                <p>Chưa có câu hỏi tồn trong {source.toLowerCase()}.</p>
              )}
              {data.unanswered.map((u, i) => (
                <div className="vbar" key={i}>
                  <b className="push">{u.q}</b>
                  <small>
                    {channelName(u.ch)} · {u.at}
                  </small>
                  <button
                    className="btn"
                    onClick={() =>
                      compose({
                        key: "q" + i,
                        title: u.q.slice(0, 150),
                        text: "",
                        hist: [],
                        ver: 1,
                        status: "cho_duyet",
                      })
                    }
                  >
                    Soạn trả lời
                  </button>
                </div>
              ))}
            </section>
          </>
        )}
        {tab === "Khách" && (
          <>
            <section className="card vstack">
              <div className="vbar">
                <h3 className="push">
                  Khách để lại thông tin · {data.leads.length}
                </h3>
                <button className="btn" onClick={() => ctx.go("Lead Data")}>
                  Mở Lead Data
                </button>
              </div>
              <small>
                Chỉ xem danh sách {source.toLowerCase()}. Chưa có đủ thời điểm
                nhận và bàn giao để tính thời gian chuyển Sale.
              </small>
              {data.leads.map((l, i) => (
                <div className="botLead" key={i}>
                  <span>
                    <b>{l.name || "Khách chưa để lại tên"}</b>
                    <small>
                      {channelName(l.channel)} · {l.at.replace("T", " ")}
                    </small>
                  </span>
                  <span>
                    {l.need || "Chưa rõ nhu cầu"}
                    <small>{l.region || "Chưa có khu vực"}</small>
                  </span>
                  <span>
                    {l.sale || "Chưa phân công"}
                    <small>
                      {l.status === "nhan"
                        ? "Đã nhận"
                        : l.status === "moi"
                          ? "Mới"
                          : "Cần đối chiếu"}
                    </small>
                  </span>
                </div>
              ))}
            </section>
            <section className="card vstack">
              <h3>Bảng Sale</h3>
              {data.sales.map((person, i) => (
                <p key={i}>
                  {person.nm} · {person.kv}
                </p>
              ))}
              {!data.sales.length && (
                <p>Chưa có bảng phân công trong {source.toLowerCase()}.</p>
              )}
              <div>
                <button
                  className="btn"
                  onClick={() => ctx.go("CRM Kinh doanh")}
                >
                  Theo dõi bàn giao
                </button>
              </div>
            </section>
          </>
        )}
        {tab === "Bình luận" && (
          <section className="card vstack">
            <h3>Bình luận có từ khóa</h3>
            <p>
              Chưa có nguồn bình luận Facebook trong bản lưu. Nhân viên trả lời
              trên Fanpage, bot không tự phản hồi.
            </p>
            <div className="vbar">
              <button
                className="btn"
                onClick={() => ctx.go("Trung tâm kết nối")}
              >
                Kiểm tra kết nối
              </button>
              <button className="btn" onClick={() => go("Messenger")}>
                Xem tin nhắn Messenger
              </button>
            </div>
          </section>
        )}
        {tab === "Cài đặt kênh" && (
          <section className="card vstack">
            <div className="vbar">
              <h3 className="push">
                <Radio size={18} /> Kênh nhận khách
              </h3>
              <button
                className="btn"
                onClick={() => ctx.go("Trung tâm kết nối")}
              >
                Trung tâm kết nối
              </button>
            </div>
            <small>
              Trạng thái dưới đây chỉ phản ánh cấu hình lưu trên máy. Không gửi
              tin hoặc bật kênh thật.
            </small>
            {channels.map(([name, key, Icon, desc]) => {
              const target = botTabs.find((t) => t === channelName(key));
              return (
                <div className="botLead" key={key}>
                  <span>
                    <Icon size={17} /> <b>{name}</b>
                    <small>{desc}</small>
                  </span>
                  <span>
                    {key === "personal"
                      ? "Thủ công"
                      : data.channels[key]?.bot
                        ? "Bật trong bản lưu"
                        : "Chưa bật"}
                  </span>
                  {target && (
                    <button className="btn" onClick={() => go(target)}>
                      Xem hội thoại
                    </button>
                  )}
                </div>
              );
            })}
            <p>
              <CheckCheck size={15} /> Khung chat web cần cấu hình và kiểm tra
              tên miền trước khi nhúng.
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
