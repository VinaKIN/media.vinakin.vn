import { z } from "zod";
import type { Book } from "../../logic/model";
import { at } from "../../logic/directory";
import { circleList } from "../../logic/groups";
import { withTeams } from "../../logic/roster";
import { hasSkill, roster } from "../../logic/workforce";
import type { Job } from "./plan";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const slotSchema = z
  .strictObject({
    start: time,
    end: time,
    team: z.string().max(96),
    skill: z.string().trim().max(160),
  })
  .refine((s) => s.start < s.end);
export type Slot = z.infer<typeof slotSchema>;

export function pool(book: Book, day: string) {
  const d = withTeams(book).directory!;
  const people = roster(
    book.staff.map((p) => at(p, d, day)),
    d,
  ).filter((p) => p.active);
  const teams = circleList(d);
  const skills = Array.from(
    new Set(people.flatMap((p) => p.info.courses.map((c) => c.name))),
  ).sort((a, b) => a.localeCompare(b, "vi"));
  return { people, teams, skills };
}

export function candidates(
  book: Book,
  jobs: Job[],
  day: string,
  slot: Slot,
  except = "",
) {
  const { people, teams } = pool(book, day);
  const team = teams.find((g) => g.id === slot.team);
  const members = new Set(team?.members);
  const conflicts = new Map(
    jobs
      .filter(
        (j) =>
          j.slot &&
          j.id !== except &&
          j.stage < 3 &&
          j.due === day &&
          j.slot.start < slot.end &&
          slot.start < j.slot.end,
      )
      .map((j) => [j.owner, j.id]),
  );
  return people
    .filter((p) => !slot.team || members.has(p.id))
    .map((p) => ({
      id: p.id,
      name: p.name,
      reason:
        slot.skill && !hasSkill(p, slot.skill, day)
          ? "Chưa đạt hoặc hết hạn"
          : conflicts.has(p.id)
            ? "Trùng lịch " + conflicts.get(p.id)
            : "",
    }))
    .sort(
      (a, b) =>
        Number(!!a.reason) - Number(!!b.reason) ||
        a.name.localeCompare(b.name, "vi"),
    );
}
export function checkAssignment(
  book: Book,
  jobs: Job[],
  day: string,
  slot: Slot,
  owner: string,
  except = "",
) {
  if (!slotSchema.safeParse(slot).success)
    throw Error("Kiểm tra giờ bắt đầu và kết thúc trong cùng ngày.");
  const match = candidates(book, jobs, day, slot, except).find(
    (p) => p.id === owner,
  );
  if (!match)
    throw Error("Người nhận chưa làm việc hoặc không thuộc nhóm đã chọn.");
  if (match.reason)
    throw Error(match.reason + ". Chọn người hoặc khung giờ khác.");
}
