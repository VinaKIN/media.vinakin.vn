import {
  AlarmClock,
  CalendarClock,
  ChevronRight,
  MapPin,
  MessageSquareText,
  UserRoundCheck,
  Send,
  type LucideIcon,
} from "lucide-react";
import { alarms, type Ticket } from "../operations";

const groups: [string, LucideIcon][] = [
  ["Quá hạn", AlarmClock],
  ["Thiếu địa bàn", MapPin],
  ["Chờ bàn giao", Send],
  ["Chờ Sale nhận", UserRoundCheck],
  ["Chưa ghi phản hồi", MessageSquareText],
  ["Hẹn gọi lại", CalendarClock],
  ["Cần bổ sung", MessageSquareText],
  ["Chờ đại lý", UserRoundCheck],
  ["Cần chuyển đại lý", AlarmClock],
];
export function Follow({
  items,
  now,
  choose,
  sales,
}: {
  items: Ticket[];
  now: number;
  choose: (value: string) => void;
  sales: boolean;
}) {
  const queue = sales ? items.filter((t) => t.stage >= 4) : items;
  const totals = new Map<string, number>();
  for (const item of queue)
    for (const reason of alarms(item, now))
      totals.set(reason, 1 + (totals.get(reason) ?? 0));
  return (
    <section
      className={sales ? "followStrip assigned" : "followStrip"}
      aria-label="Theo dõi bàn giao"
    >
      {groups
        .filter(
          ([name]) =>
            (!sales ||
              !["Thiếu địa bàn", "Chờ bàn giao", "Cần bổ sung"].includes(
                name,
              )) &&
            (!["Cần bổ sung", "Chờ đại lý", "Cần chuyển đại lý"].includes(
              name,
            ) ||
              totals.has(name)),
        )
        .map(([name, Icon]) => {
          const n = totals.get(name) ?? 0;
          return (
            <button
              type="button"
              key={name}
              data-risk={name === "Quá hạn" && n > 0}
              onClick={() => choose(name)}
              aria-label={name + " · " + n + " nhu cầu"}
            >
              <span>
                <Icon size={18} />
              </span>
              <span className="callCount">
                <small>{name}</small>
                <strong>{n}</strong>
              </span>
              <ChevronRight size={15} />
            </button>
          );
        })}
    </section>
  );
}
