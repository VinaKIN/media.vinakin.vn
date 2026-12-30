import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlarmClock,
  AtSign,
  BadgeCheck,
  Camera,
  ChartNoAxesColumn,
  ClipboardList,
  ContactRound,
  FilePlus2,
  FileText,
  IdCard,
  MapPin,
  MessageSquareQuote,
  Mic,
  Paperclip,
  QrCode,
  Pin,
  Ruler,
  Sticker,
  Undo2,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import {
  promiseIn,
  assistantCommand,
  unfinishedCommand,
  reviewRisks,
} from "../../../modules/hub/logic/guided";
import { ChatGuide } from "../../../modules/hub/RoomGuide";
import {
  commands as agents,
  type Agent,
} from "../../../modules/hub/logic/attention";
import { stickerOf, suggest } from "../../../lib/group/chat-extra";
import { partText } from "../../../lib/group/chat-parts";
import { arrange, flipIn, row } from "../../../lib/group/chat-prefs";
import { allName, emojis, memberName } from "../../../lib/group/chat-rooms";
import { textOf } from "../../../lib/group/chat-view";
import { fold } from "../../../lib/group/chat-work";
import { can, mediaHead, timeline } from "../../../lib/group/model";
import { Modal } from "../Agenda";
import { useHub } from "../HubContext";
import { QuickCommands } from "../HubTools";
import { useBack } from "../useBack";
import { usePhone } from "../usePhoneKeyboard";
import { useAttach } from "./Attach";
import { useCurrent } from "./context";
import type { Pending } from "./files";
import { placesFor } from "./PartForms";
import { MessageBar } from "./MessageBar";
import { PickSticker } from "./parts";
import { saveDevice, uid, useDevice } from "./store";

// Rooms where this person already confirmed who reads the shared side.
const agreed = new Set<string>();
// How long a message can be taken back with one tap.
const backFor = 6000;
const typed = /(^|\s)@([\p{L}\p{N} ]{0,24})$/u;

export function Compose() {
  const c = useCurrent()!,
    hub = useHub(),
    { room, me } = c,
    project = room.kind === "project",
    // Unsent text stays on the side it was written for.
    slot =
      me.id + "." + room.id + (c.split && c.side === "out" ? ".ngoai" : ""),
    staff = !me.outside,
    limit = project ? 1200 : 2000,
    phone = usePhone(),
    input = useRef<HTMLTextAreaElement>(null),
    device = useDevice(),
    kept = device.drafts[slot],
    // Nothing typed since the room opened: show the unsent text kept earlier.
    [fresh, put] = useState<string>(),
    text = fresh ?? kept ?? "",
    // What waits for a yes before it goes to people outside.
    [asking, ask] = useState<{ text: string } | null>(null),
    [sent, keep] = useState<{
      id: string;
      text: string;
      files: Pending[];
    } | null>(null),
    box = useAttach(),
    [passed, pass] = useState(""),
    [pinning, pinUp] = useState(false),
    // Fixed while the grid is open, so no button moves under the finger.
    [order, sort] = useState<string[]>([]),
    [attach, share] = useState(""),
    [tool, open] = useState<"mention" | "file" | "smile" | "quick" | null>(
      null,
    ),
    [more, setMore] = useState(false),
    [busy, hold] = useState(false);
  const shut = room.closed || (room.onlyLead && !c.helper);
  const internal = c.side === "in";
  useBack(more && phone, () => setMore(false));
  useEffect(() => {
    if (c.reply) input.current?.focus();
  }, [c.reply]);
  useEffect(() => {
    if (!sent) return;
    const timer = setTimeout(() => keep(null), backFor);
    return () => clearTimeout(timer);
  }, [sent]);
  function setText(next: string) {
    tell("");
    put(next);
    saveDevice((d) => {
      const drafts = { ...d.drafts, [slot]: next };
      if (!next) delete drafts[slot];
      return { ...d, drafts };
    });
  }
  const add = (s: string) => {
    setText((text + s).slice(0, limit));
    input.current?.focus();
  };
  const files = project
    ? c.v.media.filter(
        (m) =>
          m.brand === c.v.projects.find((p) => p.id === room.id)?.brand &&
          mediaHead(c.v.media, m)?.id === m.id,
      )
    : [];
  const [hint, tell] = useState("");
  const [verified, verify] = useState("");
  const plan = c.v.projects.find(
    (p) => p.id === room.id || p.id === room.link?.id,
  );
  const drawing = plan ? timeline(c.v, plan) : undefined;
  function warnings(what: string) {
    return reviewRisks(
      what,
      box.list.map((item) =>
        "name" in item.file ? item.file.name : item.file.kind,
      ),
      [room.link?.id ?? ""],
      drawing?.head?.version,
      drawing?.obsolete,
    );
  }
  const stamp = JSON.stringify([
    asking?.text,
    c.outside,
    box.list.map((item) => item.file.id),
    drawing?.head?.id,
    attach,
  ]);
  const [assistant, pickAgent] = useState<{ agent: Agent; query: string }>();
  const word = typed.exec(text)?.[2],
    options =
      staff && (word !== undefined || tool === "mention")
        ? agents.filter((a) => fold(a).startsWith(fold(word ?? "")))
        : [],
    named =
      word === undefined && tool !== "mention"
        ? []
        : [
            ...(staff ? [allName.slice(1)] : []),
            ...room.members
              .filter((m) => m.id !== me.id && (!internal || !m.outside))
              .map((m) => memberName(room, m.id)),
          ].filter((n) => fold(n).startsWith(fold(word ?? "")));
  async function post(e: FormEvent) {
    e.preventDefault();
    if ((!text.trim() && !box.list.length) || busy || box.loading) return;
    const cmd = staff && assistantCommand(text);
    if (cmd) {
      pickAgent({ agent: cmd.agent, query: cmd.question });
      setText(cmd.draft);
      open(null);
      return;
    }
    if (staff && unfinishedCommand(text)) {
      tell("Chọn trợ lý hoặc xóa lệnh @ đang gõ trước khi gửi.");
      return;
    }
    if (hub && text.startsWith("/") && !box.list.length) {
      if (hub.run(text)) setText("");
      return;
    }
    await offer(text.trim());
  }
  // A typed label with files is still a normal message and needs file review.
  const standalone = (what: string) =>
    !!stickerOf(what) && what !== text.trim();
  async function offer(what: string) {
    verify("");
    if (
      c.split &&
      !internal &&
      (what !== text.trim() ||
        attach ||
        box.list.length ||
        !agreed.has(slot) ||
        warnings(what).length)
    )
      return ask({ text: what });
    await deliver(what);
  }
  async function deliver(what: string) {
    // A sticker goes alone: the unsent text, quote and file stay as they are.
    const alone = standalone(what),
      pending = alone ? [] : box.list,
      id = uid();
    if (c.split && !internal) agreed.add(slot);
    ask(null);
    hold(true);
    const files = pending.length ? await box.save(pending) : [];
    if (!files) return hold(false);
    const ok = await c.say(room.id, {
      id,
      text: what,
      internal,
      ...(c.reply && !alone ? { reply: c.reply.id } : {}),
      ...(attach && !alone ? { asset: attach } : {}),
      ...(files.length ? { part: { kind: "files", files } } : {}),
    });
    hold(false);
    if (!ok) return;
    keep({ id, text: what, files: pending });
    open(null);
    setMore(false);
    if (alone) return;
    setText("");
    c.respond(undefined);
    share("");
    box.clear();
    input.current?.focus();
  }
  function takeBack() {
    if (!sent) return;
    if (
      c.run({ op: "recall", room: room.id, message: sent.id }) &&
      !text.trim() &&
      !box.list.length &&
      !stickerOf(sent.text)
    ) {
      setText(sent.text);
      // The old copies are deleted with the message, so these are new files.
      box.restore(
        sent.files.map((p) => ({ ...p, file: { ...p.file, id: uid() } })),
      );
      input.current?.focus();
    }
    keep(null);
  }
  if (shut)
    return (
      <p className="cr-shut-note">
        {room.closed
          ? "Nhóm đã đóng. Lịch sử vẫn xem được."
          : "Nhóm đang để chỉ trưởng nhóm được gửi."}
      </p>
    );
  const pop = (kind: typeof tool) => () => {
    open(tool === kind ? null : kind);
    if (kind === "mention" && tool !== kind) input.current?.focus();
  };
  type Do = {
    id: string;
    // Blue sends, green is work, orange is about people, violet is quick help.
    // Red waits for an answer.
    tone: "gui" | "viec" | "nguoi" | "nhanh" | "do";
    icon: LucideIcon;
    name: string;
    run: () => void;
    on?: boolean;
  };
  const actions: Do[] = [
    {
      id: "anh",
      tone: "gui",
      icon: Camera,
      name: "Ảnh",
      run: box.pickPhoto,
    },
    {
      id: "tep-may",
      tone: "gui",
      icon: FilePlus2,
      name: "Tệp từ máy",
      run: box.pickFile,
    },
    {
      id: "ghi-am",
      tone: "gui",
      icon: Mic,
      name: "Ghi âm",
      run: box.record,
    },
    {
      id: "phieu-do",
      tone: "viec",
      icon: Ruler,
      name: "Phiếu đo",
      run: () => c.show({ kind: "measure" }),
    },
    {
      id: "nhac-ten",
      tone: "nguoi",
      icon: AtSign,
      name: "Nhắc tên",
      run: pop("mention"),
      on: tool === "mention",
    },
    {
      id: "nhan-dan",
      tone: "nhanh",
      icon: Sticker,
      name: "Nhãn dán",
      run: pop("smile"),
      on: tool === "smile",
    },
    ...(project && can(c.v, "share")
      ? [
          {
            id: "tep",
            tone: "gui" as const,
            icon: Paperclip,
            name: "Tệp công trình",
            run: pop("file"),
            on: tool === "file",
          },
        ]
      : []),
    {
      id: "danh-thiep",
      tone: "nguoi",
      icon: ContactRound,
      name: "Danh thiếp",
      run: () => c.show({ kind: "contact" }),
    },
    ...(placesFor(c).length
      ? [
          {
            id: "vi-tri",
            tone: "gui" as const,
            icon: MapPin,
            name: "Vị trí",
            run: () => c.show({ kind: "place" }),
          },
        ]
      : []),
    ...(staff
      ? [
          {
            id: "mau-cau",
            tone: "nhanh" as const,
            icon: MessageSquareQuote,
            name: "Mẫu câu",
            run: pop("quick"),
            on: tool === "quick",
          },
          // Records of the CRM never leave the company side.
          ...(internal
            ? [
                {
                  id: "the",
                  tone: "gui" as const,
                  icon: IdCard,
                  name: "Thẻ hồ sơ",
                  run: () => c.show({ kind: "card" }),
                },
              ]
            : []),
          {
            id: "giao-viec",
            tone: "viec" as const,
            icon: ClipboardList,
            name: "Giao việc",
            run: () => c.show({ kind: "task" }),
          },
          {
            id: "xin-duyet",
            tone: "do" as const,
            icon: BadgeCheck,
            name: "Xin duyệt",
            run: () => c.show({ kind: "ask" }),
          },
          {
            id: "nhac-hen",
            tone: "viec" as const,
            icon: AlarmClock,
            name: "Nhắc hẹn",
            run: () => c.show({ kind: "remind" }),
          },
          {
            id: "binh-chon",
            tone: "viec" as const,
            icon: ChartNoAxesColumn,
            name: "Bình chọn",
            run: () => c.show({ kind: "poll" }),
          },
          ...(room.kind === "direct"
            ? []
            : [
                {
                  id: "moi",
                  tone: "nguoi" as const,
                  icon: QrCode,
                  name: project ? "Mời đại lý" : "Mời người ngoài",
                  run: () => c.show({ kind: "invite" }),
                },
              ]),
        ]
      : []),
    ...(hub
      ? [
          {
            id: "lenh",
            tone: "nhanh" as const,
            icon: Zap,
            name: "Lệnh nhanh",
            run: () => hub.open("record"),
          },
        ]
      : []),
  ];
  const now = () => arrange(actions, device).map((a) => a.id),
    // On a computer the strip only follows the pins.
    grid = phone
      ? [...actions].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
      : arrange(actions, { used: {}, pinned: device.pinned }),
    full = (id: string) =>
      device.pinned.length >= row && !device.pinned.includes(id),
    pin = (id: string) =>
      !full(id) &&
      saveDevice((d) => ({ ...d, pinned: flipIn(d.pinned, id).slice(0, row) }));
  const last = c.shown.findLast((i) => !i.step),
    hints =
      staff &&
      device.hints &&
      last &&
      !last.mine &&
      last.id !== passed &&
      !last.message?.recalled &&
      !last.message?.part &&
      !box.list.length &&
      !text &&
      !attach &&
      !more &&
      !tool
        ? suggest(textOf(last), c.side)
        : [];
  const active = !!(text || attach || box.list.length || box.loading);
  const composer = (
    <form
      className={
        "vc-compose vm-full" +
        (more ? " vc-open" : "") +
        " cr-plain" +
        (c.split && !internal ? " cr-to-out" : "")
      }
      onSubmit={post}
      onPaste={(e) => {
        const files = [...e.clipboardData.files];
        if (!files.length) return;
        e.preventDefault();
        void box.add(files);
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        void box.add([...e.dataTransfer.files]);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          open(null);
          c.respond(undefined);
        }
      }}
    >
      {hint && <p role="alert">{hint}</p>}
      {asking && (
        <Modal
          label={project ? "Gửi cho đại lý" : "Gửi cho người ngoài"}
          close={() => ask(null)}
        >
          <p>{c.outside.join(", ")} sẽ đọc được nội dung này.</p>
          {warnings(asking.text).length > 0 && (
            <section>
              {warnings(asking.text).map((w) => (
                <p key={w}>{w}</p>
              ))}
              <label>
                <input
                  type="checkbox"
                  checked={verified === stamp}
                  onChange={(e) => verify(e.target.checked ? stamp : "")}
                />{" "}
                Tôi đã kiểm tra người nhận và nội dung
              </label>
            </section>
          )}
          {asking.text && <p className="cw-preview">{asking.text}</p>}
          {!!box.list.length && !standalone(asking.text) && (
            <p>
              Kèm{" "}
              {partText({
                kind: "files",
                files: box.list.map((p) => p.file),
              })}
            </p>
          )}
          {attach && !standalone(asking.text) && (
            <p>
              Tệp đính kèm ·{" "}
              {files.find((f) => f.id === attach)?.kind ?? "Đã khóa"}
            </p>
          )}
          <small>
            Chỉ hỏi ở tin đầu tiên của phòng này, và mỗi khi có tệp đính kèm.
          </small>
          <div className="cw-actions">
            <button type="button" onClick={() => ask(null)}>
              Xem lại
            </button>
            <button
              type="button"
              className="vc-send"
              onClick={() => deliver(asking.text)}
              disabled={
                busy ||
                (warnings(asking.text).length > 0 && verified !== stamp) ||
                (!!attach &&
                  !standalone(asking.text) &&
                  !files.some((f) => f.id === attach))
              }
            >
              Gửi
            </button>
          </div>
        </Modal>
      )}
      {sent && (
        <div className="cr-undo" role="status">
          <span>Đã gửi</span>
          {staff && promiseIn(sent.text) && (
            <button
              type="button"
              className="cr-link"
              onClick={() =>
                c.show({ kind: "remind", text: sent.text.slice(0, 180) })
              }
            >
              Nhắc lời hẹn
            </button>
          )}
          <button type="button" className="cr-link" onClick={takeBack}>
            <Undo2 size={15} />
            Hoàn tác
          </button>
        </div>
      )}
      {!sent && !!hints.length && (
        <div className="cr-hints" role="group" aria-label="Gợi ý trả lời">
          {hints.map((h) => (
            <button
              type="button"
              key={h}
              onClick={() => {
                setText(h);
                input.current?.focus();
              }}
            >
              {h}
            </button>
          ))}
          <button
            type="button"
            className="cr-hints-no"
            aria-label="Ẩn gợi ý này"
            onClick={() => pass(last!.id)}
          >
            <X size={15} />
          </button>
        </div>
      )}
      {hub && <QuickCommands text={text} change={setText} />}
      {c.reply && (
        <div className="ph-quote">
          <span>
            Trả lời <strong>{c.reply.who}</strong>: {textOf(c.reply)}
          </span>
          <button
            type="button"
            aria-label="Bỏ trích dẫn"
            onClick={() => c.respond(undefined)}
          >
            <X size={14} />
          </button>
        </div>
      )}
      {(!!options.length || !!named.length || (tool && tool !== "mention")) && (
        <div className={"vc-pop" + (tool === "smile" ? " cr-stick-pop" : "")}>
          {tool === "file" ? (
            files.map((f) => (
              <button
                type="button"
                key={f.id}
                onClick={() => {
                  share(f.id);
                  open(null);
                  input.current?.focus();
                }}
              >
                <FileText size={14} />
                {f.kind} · v{f.version}
              </button>
            ))
          ) : tool === "smile" ? (
            <>
              <PickSticker pick={(s) => !busy && void offer(s)} />
              <div className="cr-faces">
                {emojis.map((k) => (
                  <button
                    type="button"
                    key={k}
                    onClick={() => {
                      add(k);
                      open(null);
                    }}
                  >
                    {k}
                  </button>
                ))}
              </div>
              <small>
                Chạm nhãn dán là gửi ngay. Nhãn dán chỉ là tin nhắn, không đổi
                trạng thái đơn.
              </small>
            </>
          ) : tool === "quick" ? (
            <>
              {c.prefs.replies.map((r) => (
                <button
                  type="button"
                  key={r}
                  onClick={() => {
                    add(r);
                    open(null);
                  }}
                >
                  {r}
                </button>
              ))}
              <button
                type="button"
                className="cr-link"
                onClick={() => {
                  open(null);
                  c.show({ kind: "replies" });
                }}
              >
                Sửa mẫu câu…
              </button>
            </>
          ) : (
            <>
              {options.map((agent) => (
                <button
                  type="button"
                  key={agent}
                  onClick={() => {
                    setText(text.replace(typed, "$1"));
                    open(null);
                    pickAgent({ agent, query: "" });
                  }}
                >
                  ✦ @{agent} · AI riêng
                </button>
              ))}
              {named.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    const base =
                      word === undefined
                        ? text + (text && !/\s$/.test(text) ? " " : "")
                        : text.replace(typed, "$1");
                    setText((base + "@" + n + " ").slice(0, limit));
                    open(null);
                    input.current?.focus();
                  }}
                >
                  <AtSign size={14} />
                  {n}
                </button>
              ))}
            </>
          )}
          {tool === "file" && !files.length && (
            <small>Không có tệp khả dụng.</small>
          )}
        </div>
      )}
      {box.tray}
      {attach && (
        <button type="button" className="vc-chip" onClick={() => share("")}>
          <FileText size={14} />
          {files.find((f) => f.id === attach)?.kind ?? "Tệp đã khóa"}
          <X size={14} />
        </button>
      )}
      <MessageBar
        full
        input={input}
        active={active}
        disabled={
          busy || box.loading || (active && !text.trim() && !box.list.length)
        }
        expanded={more}
        toggle={() => {
          if (!more) sort(now());
          pinUp(false);
          setMore(!more);
          open(null);
          input.current?.blur();
        }}
        record={box.record}
        photo={box.pickPhoto}
        change={setText}
        sendLabel="Gửi"
        send={(preset) =>
          preset ? void offer(preset) : input.current?.form?.requestSubmit()
        }
      >
        <textarea
          ref={input}
          aria-label="Tin nhắn"
          rows={1}
          maxLength={limit}
          value={text}
          readOnly={busy}
          placeholder={
            c.split
              ? internal
                ? "Nhắn nội bộ"
                : project
                  ? "Nhắn cho đại lý"
                  : "Nhắn cho người ngoài"
              : "Tin nhắn"
          }
          title={
            "Nhắn tới " +
            c.title +
            " · @ nhắc tên" +
            (hub ? " · / lệnh nhanh" : "")
          }
          onFocus={() => setMore(false)}
          onChange={(e) => {
            setText(e.target.value);
            open(null);
          }}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
        />
      </MessageBar>
      <div className="vc-tools">
        <div className="vc-extra" role="group" aria-label="Chức năng">
          {phone && (
            <div className="cr-grid-head">
              <small>
                {pinning
                  ? "Chạm để ghim, tối đa " + row + " nút"
                  : "Nút hay dùng tự lên đầu"}
              </small>
              <button
                type="button"
                className="cr-link"
                aria-pressed={pinning}
                onClick={() => {
                  if (pinning) sort(now());
                  pinUp(!pinning);
                }}
              >
                <Pin size={14} />
                {pinning ? "Xong" : "Ghim nút"}
              </button>
            </div>
          )}
          {grid.map(({ id, tone, icon: Icon, name, run, on }) => {
            const pinned = device.pinned.includes(id);
            return (
              <button
                key={id}
                type="button"
                className="vc-icon"
                data-tone={tone}
                title={phone ? name : name + " (bấm chuột phải để ghim)"}
                aria-expanded={on}
                aria-pressed={pinning ? pinned : undefined}
                disabled={pinning && full(id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  if (phone) pinUp(true);
                  pin(id);
                }}
                onClick={() => {
                  if (pinning) return pin(id);
                  saveDevice((d) => ({
                    ...d,
                    used: { ...d.used, [id]: (d.used[id] ?? 0) + 1 },
                  }));
                  setMore(false);
                  run();
                }}
              >
                <Icon size={18} aria-hidden />
                <span>{name}</span>
                {pinned && <Pin className="cr-pinmark" size={12} aria-hidden />}
              </button>
            );
          })}
        </div>
      </div>
    </form>
  );
  return (
    <>
      {assistant && (
        <Modal label="Trợ lý riêng" close={() => pickAgent(undefined)}>
          <ChatGuide
            portable={c.portable}
            room={room.id}
            person={me.id}
            initial={assistant.agent}
            query={assistant.query}
            close={() => pickAgent(undefined)}
            insert={(reply) => {
              setText(
                [text.trim(), reply].filter(Boolean).join(" ").slice(0, limit),
              );
              pickAgent(undefined);
            }}
            assign={(value) => {
              pickAgent(undefined);
              c.show({ kind: "task", text: value });
            }}
          />
        </Modal>
      )}
      {composer}
    </>
  );
}
