import { useState } from "react";
import {
  BadgeCheck,
  ChevronLeft,
  ChevronRight,
  CircleX,
  ClipboardList,
  ContactRound,
  Copy,
  Download,
  FileText,
  Hourglass,
  ImageOff,
  MapPin,
  MessageCircle,
  Phone,
  Ruler,
  type LucideIcon,
} from "lucide-react";
import {
  area,
  mapUrl,
  minutes,
  partLines,
  weight,
  windows,
  type FileRef,
  type Part,
  type PartOf,
} from "../../../lib/group/chat-parts";
import { dialUrl, showPhone, zaloUrl } from "../../../lib/group/chat-prefs";
import { memberName, type GuestPart } from "../../../lib/group/chat-rooms";
import type { ReactNode } from "react";
import { Modal } from "../Agenda";
import type { Current } from "./context";
import { useFile } from "./files";
import { day, when } from "./parts";

function Slip({
  icon: Icon,
  tone,
  label,
  children,
}: {
  icon: LucideIcon;
  tone: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <span className="cr-card cr-slip">
      <small>
        <i className="cr-tile" data-tone={tone}>
          <Icon size={15} />
        </i>
        {label}
      </small>
      {children}
    </span>
  );
}
function CopyButton({ text, label }: { text: string; label: string }) {
  const [said, tell] = useState("");
  return (
    <button
      type="button"
      onClick={() =>
        navigator.clipboard
          .writeText(text)
          .then(() => tell("Đã chép"))
          .catch(() => tell("Chưa chép được"))
      }
    >
      <Copy size={13} />
      <span role="status">{said || label}</span>
    </button>
  );
}
// What outside people may see too. Work and approvals need the whole room.
export function PartView({
  part: p,
  again,
}: {
  part: Part | GuestPart;
  // Opens a new slip filled in from this one.
  again?: () => void;
}) {
  switch (p.kind) {
    case "files":
      return <Files files={p.files} />;
    case "contact":
      return (
        <Slip icon={ContactRound} tone="nguoi" label="Danh thiếp">
          <strong>{p.name}</strong>
          {p.job && <span>{p.job}</span>}
          {p.phone && (
            <>
              <span>{showPhone(p.phone)}</span>
              <span className="cr-card-do">
                <a href={dialUrl(p.phone)}>
                  <Phone size={13} />
                  Gọi
                </a>
                <a
                  href={zaloUrl(p.phone)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageCircle size={13} />
                  Zalo
                </a>
                <CopyButton text={p.phone} label="Chép số" />
              </span>
            </>
          )}
        </Slip>
      );
    case "place":
      return (
        <Slip icon={MapPin} tone="gui" label="Vị trí công trình">
          <strong>{p.name}</strong>
          <span>{p.address}</span>
          <span className="cr-card-do">
            <a
              href={mapUrl(p.address)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MapPin size={13} />
              Mở bản đồ
            </a>
            <CopyButton text={p.address} label="Chép địa chỉ" />
          </span>
        </Slip>
      );
    case "measure":
      return (
        <Slip icon={Ruler} tone="viec" label="Phiếu đo ô cửa">
          <strong>{p.place}</strong>
          <table className="cr-rows">
            <thead>
              <tr>
                <th scope="col">Ô</th>
                <th scope="col">Rộng × cao (mm)</th>
                <th scope="col">Bộ</th>
              </tr>
            </thead>
            <tbody>
              {p.rows.map((r, n) => (
                <tr key={n}>
                  <td>{r.name}</td>
                  <td>
                    {r.w} × {r.h}
                  </td>
                  <td>{r.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <span>
            Tổng {windows(p.rows)} · {area(p.rows)}
          </span>
          {p.note && <span>{p.note}</span>}
          <span className="cr-card-do">
            <CopyButton text={partLines(p)} label="Chép phiếu" />
            {again && (
              <button type="button" onClick={again}>
                <Ruler size={13} />
                Đo lại
              </button>
            )}
          </span>
        </Slip>
      );
    default:
      return null;
  }
}

function Files({ files }: { files: FileRef[] }) {
  const photos = files.filter((f) => f.kind === "photo"),
    [open, see] = useState(-1);
  return (
    <>
      {!!photos.length && (
        <span className={"cr-photos" + (photos.length > 1 ? " cr-many" : "")}>
          {photos.map((f, n) => (
            <button
              type="button"
              key={f.id}
              aria-label={"Xem ảnh " + (n + 1)}
              style={
                photos.length > 1
                  ? undefined
                  : {
                      aspectRatio: f.w + " / " + f.h,
                      // Tall photos would push the talk off the screen.
                      width: `min(100%, 260px, ${Math.round((320 * f.w) / f.h)}px)`,
                    }
              }
              onClick={() => see(n)}
            >
              <Photo f={f} alt={"Ảnh " + (n + 1)} />
            </button>
          ))}
        </span>
      )}
      {files.map((f) =>
        f.kind === "voice" ? (
          <Voice key={f.id} f={f} />
        ) : f.kind === "file" ? (
          <Doc key={f.id} f={f} />
        ) : null,
      )}
      {photos[open] && (
        <Modal
          label={"Ảnh " + (open + 1) + " / " + photos.length}
          close={() => see(-1)}
        >
          <Viewer key={photos[open].id} f={photos[open]} />
          <div className="cw-actions cr-view-do">
            <button
              type="button"
              aria-label="Ảnh trước"
              disabled={!open}
              onClick={() => see(open - 1)}
            >
              <ChevronLeft size={18} />
            </button>
            <Save f={photos[open]} name={"anh-" + (open + 1) + ".jpg"} />
            <button
              type="button"
              aria-label="Ảnh sau"
              disabled={open === photos.length - 1}
              onClick={() => see(open + 1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
const Gone = () => (
  <span className="cr-shut">
    <ImageOff size={15} />
    Không có trên máy này
  </span>
);
function Photo({ f, alt }: { f: FileRef; alt: string }) {
  const url = useFile(f);
  return url === null ? (
    <Gone />
  ) : url ? (
    // eslint-disable-next-line @next/next/no-img-element -- bytes in memory
    <img src={url} alt={alt} />
  ) : null;
}
function Viewer({ f }: { f: FileRef }) {
  return (
    <div className="cr-view">
      <Photo f={f} alt="Ảnh phóng to" />
    </div>
  );
}
function Save({ f, name }: { f: FileRef; name: string }) {
  const url = useFile(f);
  return url ? (
    <a className="cr-save" href={url} download={name}>
      <Download size={16} />
      Lưu về máy
    </a>
  ) : null;
}
function Voice({ f }: { f: Extract<FileRef, { kind: "voice" }> }) {
  const url = useFile(f);
  return (
    <span className="cr-voice">
      {url === null ? (
        <Gone />
      ) : url ? (
        <audio
          controls
          preload="metadata"
          src={url}
          aria-label={"Ghi âm" + (f.seconds ? " " + minutes(f.seconds) : "")}
        />
      ) : null}
      {!!f.seconds && <small>{minutes(f.seconds)}</small>}
    </span>
  );
}
function Doc({ f }: { f: Extract<FileRef, { kind: "file" }> }) {
  const url = useFile(f),
    inside = (
      <>
        <FileText size={20} />
        <span>
          {f.name}
          <small>
            {url === null ? "Không có trên máy này" : weight(f.size)}
          </small>
        </span>
      </>
    );
  return url ? (
    <a className="cr-doc" href={url} download={f.name}>
      {inside}
      <Download size={16} aria-label="Tải về" />
    </a>
  ) : (
    <span className="cr-doc">{inside}</span>
  );
}

const vnDay = (iso: string) => day(iso + "T05:00:00.000Z");
export function TaskView({ c, p }: { c: Current; p: PartOf<"task"> }) {
  const todo = c.room.todos.find((t) => t.id === p.todo),
    today = new Date(Date.parse(c.now) + 7 * 3600000)
      .toISOString()
      .slice(0, 10),
    late = todo && !todo.done && p.due < today;
  return (
    <Slip icon={ClipboardList} tone="viec" label="Giao việc">
      <strong>{p.text}</strong>
      <span>
        {memberName(c.room, p.owner)} · hạn {vnDay(p.due)}
      </span>
      {!todo ? (
        <span>Việc đã được bỏ khỏi danh sách.</span>
      ) : (
        <>
          <span className={"cr-state" + (late ? " cr-late" : "")}>
            {todo.done ? "Đã xong" : late ? "Quá hạn" : "Đang làm"}
          </span>
          <span className="cr-card-do">
            <button
              type="button"
              onClick={() =>
                c.run({ op: "todoDone", room: c.room.id, item: todo.id })
              }
            >
              <BadgeCheck size={13} />
              {todo.done ? "Mở lại việc" : "Đánh dấu xong"}
            </button>
          </span>
        </>
      )}
    </Slip>
  );
}
export function AskView({
  c,
  p,
  message,
}: {
  c: Current;
  p: PartOf<"ask">;
  message: string;
}) {
  const [saying, say] = useState(false),
    [reason, write] = useState(""),
    who = memberName(c.room, p.to),
    decide = (ok: boolean) =>
      c.run({
        op: "decide",
        room: c.room.id,
        message,
        ok,
        ...(!ok && reason.trim() ? { reason } : {}),
      });
  return (
    <Slip icon={BadgeCheck} tone="do" label="Xin duyệt nhanh">
      <strong>{p.text}</strong>
      <span className={"cr-state" + (p.state === "no" ? " cr-late" : "")}>
        {p.state === "wait" ? (
          <>
            <Hourglass size={14} /> Chờ {p.to === c.me.id ? "bạn" : who} trả lời
          </>
        ) : p.state === "yes" ? (
          <>
            <BadgeCheck size={14} /> {who} đồng ý
          </>
        ) : (
          <>
            <CircleX size={14} /> {who} chưa đồng ý
          </>
        )}
      </span>
      {p.reason && <span>Lý do: {p.reason}</span>}
      {p.at && <small>{when(p.at)}</small>}
      {p.state === "wait" && p.to === c.me.id && !c.room.closed && (
        <span className="cr-decide">
          {saying ? (
            <>
              <input
                aria-label="Lý do chưa đồng ý"
                placeholder="Lý do"
                maxLength={200}
                value={reason}
                onChange={(e) => write(e.target.value)}
              />
              <button type="button" onClick={() => say(false)}>
                Thôi
              </button>
              <button
                type="button"
                disabled={!reason.trim()}
                onClick={() => decide(false)}
              >
                Gửi
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => say(true)}>
                Chưa đồng ý
              </button>
              <button
                type="button"
                className="cr-yes"
                onClick={() => decide(true)}
              >
                Đồng ý
              </button>
            </>
          )}
        </span>
      )}
      <small>Không thay bước duyệt giá, công nợ trong CRM.</small>
    </Slip>
  );
}
