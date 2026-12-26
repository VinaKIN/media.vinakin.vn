import { type Book, type Command } from "../types";
import { accessFor, grants, usable } from "./access";
import { period, roleOf, vietnam, range, endMonth } from "./calendar";
export function answerPeriod(db: Book, actor: string, today: string) {
  return (
    usable(db, actor, today) &&
    roleOf(actor) === "hr" &&
    accessFor(db, actor).scope === "company" &&
    grants(db, actor, "Bảng công", "Khóa")
  );
}
export function unresolvedQuestions(db: Book, m: string) {
  const entries = db.periodMessages ?? [];
  return entries.filter(
    (x) => x.month === m && !x.reply && !x.after && !entries.some((y) => y.reply === x.id),
  );
}
export function postQuestion(
  db: Book,
  c: Extract<Command, { action: "inquiry" }>,
  actor: string,
  at: string,
) {
  const today = vietnam(at).slice(0, 10),
    p = db.periods[c.month],
    text = c.text.trim();
  if (
    !usable(db, actor, today) ||
    !grants(db, actor, "Bảng công", "Xem") ||
    !text ||
    text.length > 500 ||
    period(c.day) !== c.month ||
    !range(c.day, c.day).length
  )
    throw Error("Kiểm tra quyền, ngày và nội dung (tối đa 500 ký tự).");
  const messages = (db.periodMessages ??= []);
  const source = messages.find((x) => x.id === c.reply && !x.reply);
  if (c.reply) {
    if (
      !answerPeriod(db, actor, today) ||
      !source ||
      source.day !== c.day ||
      source.month !== c.month ||
      messages.some((x) => x.reply === source.id)
    )
      throw Error("Không thể trả lời mục này.");
  } else if (!p?.rows.some((x) => x.id === actor)) throw Error("Chỉ gửi thắc mắc với phiếu của mình.");
  const after = source?.after ?? !!p?.locked;
  if (after) {
    if (
      !p?.locked ||
      !c.target ||
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(c.target) ||
      db.periods[c.target] ||
      c.target !== period(today) ||
      c.target <= c.month ||
      endMonth(c.target) < today
    )
      throw Error("Chọn kỳ hiện tại đang mở để theo dõi phát sinh.");
  } else if (p?.locked) throw Error("Kỳ đã chốt.");
  if (!c.reply && p && !after) {
    p.confirmed = p.confirmed.filter((id) => id !== actor);
    p.status = "sent";
  }
  messages.push({
    version: 1,
    id: "PT-" + (db.rev + 1),
    month: c.month,
    day: c.day,
    employee: source?.employee ?? actor,
    by: actor,
    at,
    text,
    reply: c.reply,
    after,
    target: after ? c.target : undefined,
  });
}
