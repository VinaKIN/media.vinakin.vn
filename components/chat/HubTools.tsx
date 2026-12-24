import {
  useState,
  useEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  AlarmClock,
  ArrowUpRight,
  Bookmark,
  CalendarPlus,
  Camera,
  ClipboardList,
  Download,
  Ellipsis,
  FileCheck2,
  Forward,
  Languages,
  Mic,
  Phone,
  Pin,
  Reply,
  Search,
  Smile,
  Sparkles,
  Star,
  ThumbsUp,
  Video,
  X,
} from "lucide-react";
import { Modal } from "./Agenda";
import { HubPanel, Report } from "./HubPanel";
import { Comparison, Review } from "./HubDesign";
import { type Hub, type Popup, useHub } from "./HubContext";
import {
  commands,
  flip,
  messageExcerpt,
  type Flag,
} from "../../lib/group/chat-hub";
import { eventLabel, titles, type GroupEvent } from "../../lib/group/model";
import { fold, localTime } from "../../lib/group/chat-work";

export function HubFrame({ children }: { children: ReactNode }) {
  const h = useHub();
  const grid: CSSProperties & { "--ph-width"?: string } = h
    ? { "--ph-width": h.width + "px" }
    : {};
  return (
    <div className="vc-body" style={grid}>
      {children}
      {h && <HubDialogs h={h} />}
    </div>
  );
}
export function RoomInfo({
  children,
  close,
}: {
  children: ReactNode;
  close: () => void;
}) {
  const h = useHub();
  return h ? <HubPanel h={h} close={close} tools={<RoomTools />} /> : children;
}
export function RoomTools() {
  const h = useHub();
  if (!h) return null;
  return (
    <div className="ph-tools">
      {(
        [
          ["search", "Tìm trong phòng", Search],
          ["call", "Gọi thoại mô phỏng", Phone],
          ["meeting", "Họp video mô phỏng", Video],
          ["pins", "Tin đã lưu", Pin],
        ] as const
      ).map(([k, label, Icon]) => (
        <button
          key={k}
          className="vc-icon"
          aria-label={label}
          title={label}
          onClick={() => h.open(k)}
        >
          <Icon size={17} />
        </button>
      ))}
      <button
        title="Tóm tắt phòng"
        aria-label="Tóm tắt phòng"
        className="vc-icon"
        onClick={() => h.go("Trợ lý AI")}
      >
        <Sparkles size={18} />
      </button>
    </div>
  );
}
export function MessageTools({ event: e }: { event: GroupEvent }) {
  const h = useHub();
  if (!h) return null;
  return (
    <>
      <button
        className="cw-from"
        title="Thao tác tin nhắn"
        aria-label="Thao tác tin nhắn"
        onClick={() => h.act(e)}
      >
        <Ellipsis size={17} />
      </button>
      {h.book.likes.includes(e.id) && <ThumbsUp size={12} />}
      {h.book.pins.includes(e.id) && <Pin size={12} />}
      {h.book.stars.includes(e.id) && <Star size={12} />}
    </>
  );
}
export function QuickCommands({
  text,
  change,
}: {
  text: string;
  change: (text: string) => void;
}) {
  const h = useHub();
  if (!h || !text.startsWith("/")) return null;
  const list = commands.filter((c) =>
    c[0].startsWith(fold(text.split(" ")[0])),
  );
  return (
    <div className="vc-pop ph-commands">
      {list.map(([key, label]) => (
        <button
          key={key}
          type="button"
          onClick={() => {
            h.run(key + " " + text.split(" ").slice(1).join(" "));
            change("");
          }}
        >
          <b>{key}</b> {label}
        </button>
      ))}
      {!list.length && <small>Lệnh chưa có. Gõ / để xem danh sách.</small>}
    </div>
  );
}
export function ComposerTools({ insert }: { insert: (s: string) => void }) {
  const h = useHub();
  const [emoji, toggle] = useState(false);
  if (!h) return null;
  return (
    <>
      <button
        className="vc-icon"
        type="button"
        title="Lệnh nhanh"
        aria-label="Lệnh nhanh"
        onClick={() => {
          toggle(false);
          h.open("record");
        }}
      >
        <ClipboardList size={17} />
      </button>
      <button
        type="button"
        title="Ảnh hiện trường"
        aria-label="Ảnh hiện trường"
        className="vc-icon"
        onClick={() => {
          toggle(false);
          h.open("capture");
        }}
      >
        <Camera size={17} />
      </button>
      <button
        type="button"
        title="Ghi âm riêng"
        aria-label="Ghi âm riêng"
        className="vc-icon"
        onClick={() => {
          toggle(false);
          h.open("voice");
        }}
      >
        <Mic size={17} />
      </button>
      <button
        type="button"
        title="Biểu cảm"
        aria-label="Biểu cảm"
        className="vc-icon"
        onClick={() => toggle(!emoji)}
      >
        <Smile size={17} />
      </button>
      {emoji && (
        <div className="vc-pop ph-emoji">
          {["👍", "❤️", "👏", "✅", "🙏", "😊"].map((k) => (
            <button
              type="button"
              key={k}
              onClick={() => {
                insert(k);
                toggle(false);
              }}
            >
              {k}
            </button>
          ))}
          <button
            type="button"
            aria-label="Đóng biểu cảm"
            onClick={() => toggle(false)}
          >
            <X size={14} />
          </button>
        </div>
      )}
    </>
  );
}
function Stored({ h, search }: { h: Hub; search: boolean }) {
  const [q, set] = useState("");
  const [flag, select] = useState<Flag>("pins");
  const list = h.thread.events.filter(
    (e) =>
      (search || h.book[flag].includes(e.id)) &&
      fold(messageExcerpt(e) + " " + eventLabel(e.action)).includes(fold(q)),
  );
  return (
    <>
      {!search && (
        <div className="cw-tabs">
          {(
            [
              ["pins", "Đã ghim"],
              ["stars", "Yêu thích"],
              ["records", "Hồ sơ"],
              ["likes", "Đã thích"],
            ] as const
          ).map(([k, label]) => (
            <button key={k} aria-pressed={k === flag} onClick={() => select(k)}>
              {label}
            </button>
          ))}
        </div>
      )}
      <label className="vc-search">
        <Search size={16} />
        <input
          type="search"
          aria-label="Tìm trong hội thoại"
          placeholder="Tìm theo người gửi, nội dung…"
          value={q}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      {list.map((e) => (
        <button className="ph-row" key={e.id} onClick={() => h.jump(e)}>
          <span>
            {eventLabel(e.action)}
            <small>
              {titles[e.position]} · {localTime(e.at).replace("T", " ")}
            </small>
          </span>
          <ArrowUpRight size={15} />
        </button>
      ))}
      {!list.length && <p className="vc-empty">Chưa có nội dung phù hợp.</p>}
    </>
  );
}
function Actions({ h, e }: { h: Hub; e: GroupEvent }) {
  const text = eventLabel(e.action);
  const buttons = [
    ["likes", "Thích", ThumbsUp],
    ["pins", "Ghim", Pin],
    ["stars", "Yêu thích", Star],
    ["records", "Lưu hồ sơ", Bookmark],
  ] as const;
  return (
    <>
      <p className="cw-preview">{messageExcerpt(e)}</p>
      <div className="ph-menu">
        <button
          onClick={() => {
            h.respond(e);
            h.open(null);
            requestAnimationFrame(() =>
              document
                .querySelector<HTMLTextAreaElement>(".vc-compose textarea")
                ?.focus(),
            );
          }}
        >
          <Reply />
          Trả lời
        </button>
        {buttons.map(([flag, label, Icon]) => (
          <button
            key={flag}
            aria-pressed={h.book[flag].includes(e.id)}
            onClick={() => h.save(flip(h.book, flag, e.id))}
          >
            <Icon />
            {h.book[flag].includes(e.id) ? "Bỏ " + label.toLowerCase() : label}
          </button>
        ))}
        <button onClick={() => h.task(text)}>
          <ClipboardList />
          Tạo việc
        </button>
        <button onClick={() => h.task("Nhắc lại · " + text)}>
          <AlarmClock />
          Nhắc lại
        </button>
        {h.internal && (
          <button onClick={() => h.open("forward")}>
            <Forward />
            Chuyển nội bộ
          </button>
        )}
        <button onClick={() => h.open("ai")}>
          <Sparkles />
          Hỏi AI
        </button>
        {h.internal && (
          <button onClick={() => h.open("decision")}>
            <FileCheck2 />
            Ghi quyết định
          </button>
        )}
        <button onClick={() => h.open("translate")}>
          <Languages />
          Dịch mẫu
        </button>
      </div>
      <small>
        Ghim, thích và đánh dấu chỉ lưu cho vai trò này trên trình duyệt.
      </small>
    </>
  );
}
const glossary = new Map([
  [
    "Chủ nhà muốn giữ ánh sáng ấm ở phòng khách. Nhờ đội thiết kế so sánh hai màu khung.",
    "The homeowner would like warm lighting in the living room. Please compare two frame colours.",
  ],
  [
    "Nhờ VinaKIN kiểm tra lại kích thước theo bản vẽ mới.",
    "Please have VinaKIN check the measurements against the latest drawing.",
  ],
  [
    "@GiamDoc Mẫu Champagne đã khớp với vật liệu nội thất. Nhờ anh duyệt phương án.",
    "@GiamDoc The Champagne finish matches the interior materials. Please review and approve the proposal.",
  ],
]);
function Discuss({ h, e }: { h: Hub; e: GroupEvent }) {
  const [target, set] = useState("");
  const [note, write] = useState("");
  const [err, error] = useState("");
  const text = eventLabel(e.action);
  const forward = h.popup === "forward";
  const destination = h.v.projects.find(
    (p) => p.id === target && p.id !== h.p.id,
  );
  const suggested = /so sánh/i.test(text)
    ? "So sánh hai phương án khung và xác nhận ánh sáng với khách hàng."
    : /duyệt/i.test(text)
      ? "Đối chiếu bản vẽ và yêu cầu của khách trước khi duyệt."
      : "Kiểm tra yêu cầu và hẹn thời gian phản hồi.";
  return (
    <>
      <p className="cw-preview">{messageExcerpt(e)}</p>
      {h.popup === "translate" ? (
        <p>
          {glossary.get(text) ??
            "Chưa có bản dịch cho tin này. Demo chỉ hỗ trợ các câu mẫu có sẵn."}
        </p>
      ) : h.popup === "ai" ? (
        <>
          <p>Gợi ý mô phỏng · {suggested}</p>
          <div className="cw-actions">
            <button onClick={() => h.task(suggested)}>Tạo việc</button>
            <button onClick={() => h.go("Trợ lý AI")}>Phân tích phòng</button>
          </div>
        </>
      ) : (
        h.internal && (
          <form
            className="cw-form"
            onSubmit={async (ev) => {
              ev.preventDefault();
              const ok = forward
                ? destination &&
                  (await h.forward?.(
                    destination.id,
                    "[Chuyển nội bộ từ " + h.p.name + "] " + messageExcerpt(e),
                  ))
                : note.trim() &&
                  (await h.submit({
                    op: "message",
                    internal: true,
                    text:
                      "[Quyết định nội bộ] " +
                      note.trim() +
                      " · Nguồn " +
                      messageExcerpt(e),
                  }));
              if (ok) h.open(null);
              else error("Chưa lưu được. Vui lòng kiểm tra lại phòng.");
            }}
          >
            {forward ? (
              <label>
                Phòng nhận bản trích dẫn
                <select
                  required
                  value={target}
                  onChange={(ev) => set(ev.target.value)}
                >
                  <option value="">Chọn phòng</option>
                  {h.v.projects
                    .filter((p) => p.id !== h.p.id)
                    .map((p) => (
                      <option value={p.id} key={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              </label>
            ) : (
              <label>
                Ghi nhận trong lịch sử nội bộ
                <textarea
                  rows={3}
                  required
                  maxLength={320}
                  value={note}
                  onChange={(ev) => write(ev.target.value)}
                />
              </label>
            )}
            <small>
              {forward
                ? "Chỉ chuyển phần chữ hiện ở trên cho nhóm nội bộ. Không gửi tệp."
                : "Ghi chú không thay thế bước phê duyệt chính thức."}
            </small>
            {err && <p role="alert">{err}</p>}
            <button
              className="cw-primary"
              disabled={h.busy || (forward ? !destination : !note.trim())}
            >
              {forward ? "Xác nhận chuyển" : "Ghi nhận"}
            </button>
          </form>
        )
      )}
    </>
  );
}
function MediaNote({ audio }: { audio: boolean }) {
  const [url, setUrl] = useState("");
  const [recording, start] = useState(false);
  const [error, notify] = useState("");
  const active = useRef<MediaRecorder | null>(null);
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      active.current?.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  async function record() {
    if (active.current?.state === "recording") {
      active.current.stop();
      return;
    }
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const recorder = new MediaRecorder(stream);
      active.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (alive.current && ev.data.size) setUrl(URL.createObjectURL(ev.data));
      };
      recorder.onstop = () => {
        recorder.stream.getTracks().forEach((t) => t.stop());
        if (alive.current) start(false);
      };
      recorder.start();
      start(true);
      notify("");
      setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, 60000);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      notify("Không thể dùng micro. Kiểm tra quyền hoặc trình duyệt.");
    }
  }
  return (
    <div className="cw-form">
      <small>
        Chỉ xem thử trên thiết bị. Không tải lên hay gửi vào phòng. Đóng cửa sổ
        sẽ bỏ bản xem thử.
      </small>
      {audio ? (
        <>
          <button className="cw-primary" onClick={record}>
            {recording ? "Dừng ghi" : "Cho phép micro và ghi tối đa 1 phút"}
          </button>
          {url && (
            <>
              <audio controls src={url} />
              <a href={url} download="ghi-am">
                <Download size={16} /> Lưu về máy
              </a>
            </>
          )}
        </>
      ) : (
        <>
          <input
            aria-label="Chọn ảnh hiện trường"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (
                file &&
                ["image/jpeg", "image/png", "image/webp"].includes(file.type) &&
                file.size <= 8 * 1024 * 1024
              ) {
                setUrl(URL.createObjectURL(file));
                notify("");
              } else notify("Chọn ảnh JPG, PNG, WebP tối đa 8 MB.");
            }}
          />
          {url && (
            <div
              role="img"
              aria-label="Ảnh trên thiết bị"
              className="ph-local"
              style={{ backgroundImage: "url(" + url + ")" }}
            />
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
function Call({ h }: { h: Hub }) {
  const [running, begin] = useState(false);
  const [seconds, tick] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [running]);
  return (
    <div className="cw-form">
      <h3>
        {h.p.name} · {seconds}s
      </h3>
      <small>
        Phòng họp mô phỏng. Không kết nối người tham gia, camera hay micro.
      </small>
      <button className="cw-primary" onClick={() => begin(!running)}>
        {running ? "Kết thúc mô phỏng" : "Bắt đầu mô phỏng"}
      </button>
      <button
        className="cw-secondary"
        onClick={() => h.task("Họp nhóm " + h.p.name, "meeting")}
      >
        <CalendarPlus size={15} />
        Đặt lịch họp
      </button>
    </div>
  );
}
const labels: Record<Popup, string> = {
  compare: "So sánh thiết kế",
  report: "Báo cáo công trình · Demo",
  review: "Kiểm tra trước khi duyệt",
  pins: "Tin đã lưu",
  search: "Tìm trong phòng",
  actions: "Thao tác tin nhắn",
  record: "Lệnh nhanh",
  translate: "Bản dịch mẫu · Tiếng Anh",
  decision: "Ghi quyết định",
  forward: "Chuyển nội bộ",
  ai: "Phân tích tin nhắn",
  call: "Gọi thoại · Demo",
  meeting: "Họp video · Demo",
  voice: "Ghi âm riêng",
  capture: "Ảnh hiện trường",
};
function HubDialogs({ h }: { h: Hub }) {
  const k = h.popup;
  if (!k) return null;
  return (
    <Modal key={k} close={() => h.open(null)} label={labels[k]}>
      {k === "review" ? (
        <Review key={h.thread.revision + "-" + h.thread.head?.id} h={h} />
      ) : k === "report" ? (
        <Report h={h} />
      ) : k === "compare" ? (
        <Comparison h={h} />
      ) : k === "search" || k === "pins" ? (
        <Stored h={h} search={k === "search"} />
      ) : k === "meeting" || k === "call" ? (
        <Call h={h} />
      ) : k === "capture" || k === "voice" ? (
        <MediaNote audio={k === "voice"} />
      ) : k === "record" ? (
        <div className="ph-menu">
          {commands.map(([key, label]) => (
            <button key={key} onClick={() => h.run(key)}>
              <strong>{key}</strong> {label}
            </button>
          ))}
        </div>
      ) : (
        h.message &&
        (k === "actions" ? (
          <Actions h={h} e={h.message} />
        ) : (
          <Discuss h={h} e={h.message} />
        ))
      )}
      {h.issue && <p role="alert">{h.issue}</p>}
    </Modal>
  );
}
