import { type Job, fold, display, late, active } from "./board";
export const sortNames = [
  "Thứ tự trên bảng",
  "Cập nhật gần nhất",
  "Ngày tạo",
  "Thời hạn giai đoạn",
  "Ngày hoàn thành nhiệm vụ",
];
export const filters = [
  "withArchive",
  "who",
  "made",
  "assigned",
  "stateJob",
  "ids",
  "column",
  "createdA",
  "createdB",
  "dueA",
  "dueB",
  "endA",
  "endB",
  "transA",
  "transB",
  "fromStep",
  "toStep",
];
export function matches(
  t: Job,
  q: URLSearchParams,
  now: number,
  pane: string,
  user: number,
) {
  const get = (k: string) => q.get(k) || "";
  if (
    pane === "archive"
      ? !t.archived
      : pane === "draft"
        ? !t.draft || t.archived
        : (t.archived &&
            !(
              ["list", "reports"].includes(pane) && get("withArchive") === "1"
            )) ||
          t.draft
  )
    return false;
  if (
    (pane === "my" && t.owner !== user) ||
    (pane === "todo" && !t.todo.some((c) => c.by === user))
  )
    return false;
  const on = (v: number, k: string) =>
    !(get(k + "A") || get(k + "B")) ||
    (!!v &&
      (!get(k + "A") || v >= Date.parse(get(k + "A") + "T00:00:00+07:00")) &&
      (!get(k + "B") ||
        v < Date.parse(get(k + "B") + "T00:00:00+07:00") + 86400000));
  const eq = (k: string, v: string | number) => !get(k) || get(k) === String(v);
  if (
    !eq("column", t.stage) ||
    !eq("assigned", t.owner) ||
    !eq("made", t.by) ||
    !on(t.created, "created") ||
    !on(t.due, "due") ||
    !on(t.stage === "done" ? t.entered : 0, "end")
  )
    return false;
  if (
    get("ids") &&
    !get("ids")
      .toLowerCase()
      .split(/[,\s]+/)
      .includes(t.id.toLowerCase())
  )
    return false;
  if (
    (get("who") === "self" && t.owner !== user) ||
    (get("who") === "by" && t.by !== user) ||
    (get("who") === "watch" && !t.watch.includes(user))
  )
    return false;
  if (
    get("stateJob") &&
    !(
      {
        open: active(t),
        late: late(t, now),
        failed: t.stage === "failed",
        done: t.stage === "done",
      } as Record<string, boolean>
    )[get("stateJob")]
  )
    return false;
  if (
    (get("fromStep") || get("toStep") || get("transA") || get("transB")) &&
    !t.log.some(
      (l) =>
        l.from &&
        l.to &&
        eq("fromStep", l.from) &&
        eq("toStep", l.to) &&
        on(l.at, "trans"),
    )
  )
    return false;
  return fold(
    [t.id, t.title, display(t.owner), t.tag, ...Object.values(t.data)].join(
      " ",
    ),
  ).includes(fold(get("term")));
}
export function order(q: URLSearchParams, t: Job) {
  return (
    [
      0,
      -t.modified,
      -t.created,
      t.due || Infinity,
      t.stage === "done" ? -t.entered : 0,
    ][Number(q.get("order"))] || 0
  );
}
