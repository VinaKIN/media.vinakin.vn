import { useEffect, useMemo, useState, type ReactNode } from "react";
import { person } from "../../../lib/group/chat-people";
import type { Card } from "../../../lib/group/chat-rooms";
import type { CardInfo } from "../../../lib/group/chat-cards";
import { cardLabel, pieces } from "../../../lib/group/chat-view";
import { customerKey } from "../../../lib/crm/customer-demo";
import { salesKey, type DB } from "../../../lib/crm/sales-model";
import {
  CircleCheck,
  ExternalLink,
  Hammer,
  Handshake,
  HeartHandshake,
  Hourglass,
  LockKeyhole,
  Ruler,
  Siren,
  Truck,
  type LucideIcon,
} from "lucide-react";
import {
  stickerOf,
  stickers,
  stickerText,
  type StickerId,
} from "../../../lib/group/chat-extra";
import { useDesk, type Desk } from "./context";

const zone = "Asia/Ho_Chi_Minh";
const dayFormat = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: zone,
});
const timeFormat = new Intl.DateTimeFormat("vi-VN", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: zone,
});
export const clock = (iso: string) => timeFormat.format(new Date(iso));
export const day = (iso: string) => dayFormat.format(new Date(iso));
export const when = (iso: string) => clock(iso) + " " + day(iso);
// The hour today, the date on other days.
export const brief = (iso: string, now: string) =>
  day(iso) === day(now) ? clock(iso) : day(iso).slice(0, 5);

const initials = (value: string) => {
  const words = value
    .replace(/^(Anh|Chị|Đại lý) /, "")
    .trim()
    .split(/\s+/);
  return (
    words.length > 1 ? words[0][0] + words.at(-1)![0] : words[0][0]
  ).toUpperCase();
};
export function Avatar({ label, title }: { label: string; title?: string }) {
  const tone = Array.from(label).reduce((n, ch) => n + ch.charCodeAt(0), 0) % 5;
  return (
    <span aria-hidden title={title} className={"vc-avatar tone-" + tone}>
      {initials(label)}
    </span>
  );
}
export function Rich({ text, names }: { text: string; names: string[] }) {
  return pieces(text, names).map((p, i) =>
    p.kind === "bold" ? (
      <strong key={i}>{p.text}</strong>
    ) : p.kind === "name" ? (
      <b key={i}>{p.text}</b>
    ) : p.kind === "link" ? (
      <a key={i} href={p.text} target="_blank" rel="noopener noreferrer">
        {p.text}
      </a>
    ) : (
      <span key={i}>{p.text}</span>
    ),
  );
}
const marks: Record<StickerId, LucideIcon> = {
  "da-nhan": CircleCheck,
  "dong-y": Handshake,
  "dang-do": Ruler,
  "dang-lam": Hammer,
  "da-giao": Truck,
  "can-gap": Siren,
  "cho-chut": Hourglass,
  "cam-on": HeartHandshake,
};
export function Sticker({ text }: { text: string }) {
  const s = stickerOf(text);
  if (!s) return null;
  if (!("tone" in s)) {
    // Next serves public/ at the root. The static exports share that directory.
    const path = typeof location === "undefined" ? "" : location.pathname;
    const base = path.includes("/v5/")
      ? "../public/"
      : path.endsWith(".html") || path === "/"
        ? "public/"
        : "/";
    return (
      <picture className="vm-motion">
        <img
          width={96}
          height={96}
          src={base + "chat/" + s.id + ".gif"}
          alt={s.label}
        />
        <span>{s.label}</span>
      </picture>
    );
  }
  const Icon = marks[s.id];
  return (
    <span className="cr-sticker" data-tone={s.tone}>
      <Icon size={30} aria-hidden />
      <strong>{s.label}</strong>
    </span>
  );
}
export function PickSticker({ pick }: { pick: (text: string) => void }) {
  return (
    <div className="cr-sticks" role="group" aria-label="Nhãn dán">
      {stickers.map((s) => (
        <button
          type="button"
          key={s.id}
          aria-label={"Gửi nhãn dán " + s.label}
          onClick={() => pick(stickerText(s.id))}
        >
          <Sticker text={stickerText(s.id)} />
        </button>
      ))}
    </div>
  );
}
export function PersonRow({
  id,
  name,
  me,
  info,
  outside,
  children,
}: {
  id?: string;
  name: string;
  me?: boolean;
  info?: string;
  outside?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="cr-person">
      <Avatar label={name} />
      <span>
        <strong>
          {name}
          {me && " (Bạn)"}
        </strong>
        <small>
          {outside && <em className="cr-out">Người ngoài</em>}
          {info ?? (id && person(id)?.team)}
        </small>
      </span>
      {children}
    </div>
  );
}

type Cards = typeof import("../../../lib/group/chat-cards");
let loading: Promise<Cards> | undefined;
// The CRM sample book is fetched the first time a card is needed.
export function useBook() {
  const [cards, set] = useState<Cards>();
  const [stamp, touch] = useState(0);
  useEffect(() => {
    let on = true;
    loading ??= import("../../../lib/group/chat-cards");
    void loading.then((m) => on && set(m));
    const update = (e: Event) => {
      const key = (e as StorageEvent).key;
      if (!key || key === salesKey || key === customerKey) touch((n) => n + 1);
    };
    window.addEventListener("storage", update);
    return () => {
      on = false;
      window.removeEventListener("storage", update);
    };
  }, []);
  return useMemo(() => {
    void stamp;
    if (!cards) return undefined;
    let db: DB = {};
    try {
      db = cards.openBook((k) => localStorage.getItem(k));
    } catch {}
    return { cards, db };
  }, [cards, stamp]);
}
export const crmHref = (portable: boolean, page: string, query: string) =>
  (portable ? "business.html#" + page : "/crm/" + page.slice(4)) + "?" + query;

export function CardView({ card }: { card: Card }) {
  const desk = useDesk(),
    book = useBook();
  if (!desk) return null;
  const c: CardInfo | undefined =
      book && book.cards.cardInfo(book.db, desk.me.id, card),
    linked = desk.state.rooms.find(
      (r) => r.link?.kind === card.kind && r.link.id === card.id,
    );
  return (
    <span className="cr-card">
      <small>Thẻ {cardLabel(card.kind)}</small>
      {!c ? (
        <span>Đang mở…</span>
      ) : c.state !== "ok" ? (
        <span className="cr-shut">
          <LockKeyhole size={14} />
          {c.state === "hidden"
            ? "Bạn không có quyền xem hồ sơ này."
            : "Hồ sơ không còn trong dữ liệu."}
        </span>
      ) : (
        <>
          <strong>{c.name}</strong>
          <span>
            {card.id} · {c.info}
          </span>
          <span className="cr-card-do">
            <a
              href={crmHref(desk.portable, c.page, c.query)}
              target="_blank"
              rel="noopener"
            >
              <ExternalLink size={13} />
              {c.approve ? "Mở để duyệt" : "Mở hồ sơ"}
            </a>
            {(card.kind === "customer" || card.kind === "order") &&
              (linked ? (
                desk.entries.some((e) => e.room.id === linked.id) && (
                  <button type="button" onClick={() => desk.open(linked.id)}>
                    Mở phòng
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    desk.show({
                      kind: "new",
                      name: c.name.slice(0, 80),
                      link: {
                        kind: card.kind as "customer" | "order",
                        id: card.id,
                      },
                    })
                  }
                >
                  Tạo phòng
                </button>
              ))}
          </span>
        </>
      )}
    </span>
  );
}

export const today = () =>
  new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
// The last row of a form in a dialog.
export function Bottom({ d, ok, no }: { d: Desk; ok: string; no?: boolean }) {
  return (
    <>
      {d.error && <p role="alert">{d.error}</p>}
      <div className="cw-actions cr-bottom">
        <button type="button" onClick={() => d.show(null)}>
          Hủy
        </button>
        <button className="vc-send" disabled={no}>
          {ok}
        </button>
      </div>
    </>
  );
}

// Hands a text to another app through the phone's own share list. Browsers
// without one, Zalo's included, get it copied. Returns what to tell the person.
export async function sendOut(text: string, url = "") {
  if (typeof navigator.share === "function")
    try {
      await navigator.share({ text, ...(url ? { url } : {}) });
      return "";
    } catch (e) {
      // Closed without choosing an app: nothing to say.
      if (e instanceof DOMException && e.name === "AbortError") return "";
    }
  try {
    await navigator.clipboard.writeText(text + (url ? "\n" + url : ""));
    return "Đã chép. Mở Zalo, chọn người nhận rồi dán.";
  } catch {
    return "Chưa chép được. Bạn giữ tay lên chữ để chép.";
  }
}
