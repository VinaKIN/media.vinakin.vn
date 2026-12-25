import { useState } from "react";
import {
  AlarmClock,
  BadgeCheck,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  ListTodo,
  UserRoundPlus,
  type LucideIcon,
} from "lucide-react";
import { dueToday, type Due } from "../../../lib/group/chat-extra";
import { dateLabel } from "../../../lib/group/chat-work";
import { useAgenda } from "../Agenda";
import { useDesk, type Entry } from "./context";
import { saveDevice, useDevice } from "./store";

const looks: Record<Due["kind"], [LucideIcon, string]> = {
  review: [ClipboardCheck, "do"],
  ask: [BadgeCheck, "do"],
  guest: [UserRoundPlus, "nguoi"],
  remind: [AlarmClock, "viec"],
  todo: [ListTodo, "viec"],
  task: [ClipboardList, "gui"],
};
const few = 3;
// What waits for this person today, on top of the inbox.
export function Today({ review }: { review: (e: Entry) => boolean }) {
  const d = useDesk()!,
    { items } = useAgenda(d.v),
    { folded } = useDevice(),
    [all, open] = useState(false);
  const list = dueToday(
    d.entries.map((e) => ({ room: e.room, title: e.title, review: review(e) })),
    items,
    d.me.id,
    d.v,
    d.now,
  );
  if (!list.length) return null;
  const shown = folded ? [] : all ? list : list.slice(0, few);
  return (
    <section className="cr-today" aria-label="Việc của tôi hôm nay">
      <button
        type="button"
        className="cr-today-head"
        aria-expanded={!folded}
        onClick={() => saveDevice((x) => ({ ...x, folded: !x.folded }))}
      >
        <strong>Việc của tôi hôm nay</strong>
        <b>{list.length}</b>
        <ChevronDown size={16} />
      </button>
      {shown.map((x) => {
        const [Icon, tone] = looks[x.kind];
        return (
          <button
            type="button"
            key={x.key}
            className="cr-today-row"
            onClick={() => {
              d.open(x.room, x.kind === "ask" ? x.key : "");
              if (x.kind === "guest") d.show({ kind: "invite" });
            }}
          >
            <i className="cr-tile" data-tone={tone}>
              <Icon size={16} />
            </i>
            <span>
              {x.text}
              <small>
                {x.where}
                {x.time &&
                  " · " +
                    (x.time.length > 10 ? x.time.slice(11) + " " : "") +
                    dateLabel(x.time).slice(0, 5)}
                {x.late && <em>Đến hạn</em>}
              </small>
            </span>
          </button>
        );
      })}
      {!folded && list.length > few && (
        <button type="button" className="cr-link" onClick={() => open(!all)}>
          {all ? "Thu gọn" : "Xem thêm " + (list.length - few) + " việc"}
        </button>
      )}
    </section>
  );
}
