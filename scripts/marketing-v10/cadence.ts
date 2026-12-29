import type { Marketing, Task } from "./suite";

type Batch = Marketing["batches"][number];
type BatchInput = Extract<Task, { kind: "batch" }>;
type Control = Extract<Task, { kind: "schedule" }>;

// Giữ vị trí trong danh sách ban đầu ngay cả khi một người hủy nhận giữa hai kỳ.
export function schedule(
  input: BatchInput,
  target: string[],
  start: number,
  id: string,
): Batch[] {
  const count = input.repeat?.times ?? 1;
  return Array.from({ length: count }, (_, index) => ({
    ...input,
    id: index === 0 ? id : id + "-" + (index + 1),
    ...(input.repeat ? { series: id, occurrence: index + 1 } : {}),
    due: start + (input.wait + index * (input.repeat?.minutes ?? 0)) * 60000,
    target,
    status: "Chờ gửi",
    sent: [],
    blocked: 0,
  }));
}

export function changeSchedule(batches: Batch[], input: Control, now: number) {
  const rows = batches.filter(
    (b) =>
      b.series === input.id &&
      (b.status === "Chờ gửi" || b.status === "Tạm dừng"),
  );
  if (
    !rows.length ||
    (input.action === "pause" && rows.some((b) => b.status !== "Chờ gửi")) ||
    (input.action === "resume" && rows.some((b) => b.status !== "Tạm dừng"))
  )
    throw Error("STALE");
  for (const b of rows) {
    b.status =
      input.action === "stop"
        ? "Đã dừng"
        : input.action === "pause"
          ? "Tạm dừng"
          : b.due <= now
            ? "Đã bỏ qua"
            : "Chờ gửi";
  }
}

export function responses(
  batch: Batch,
  lead: string,
  action: "open" | "click",
) {
  if (
    batch.channel !== "Email" ||
    batch.status !== "Đã chạy thử" ||
    !batch.sent.includes(lead)
  )
    throw Error("STALE");
  const opened = (batch.opened ??= []);
  if (!opened.includes(lead)) opened.push(lead);
  if (action === "click") {
    const clicked = (batch.clicked ??= []);
    if (!clicked.includes(lead)) clicked.push(lead);
  }
}

export function breakdown(batch: Batch) {
  const sent = new Set(batch.sent),
    opened = new Set(batch.opened),
    clicked = new Set(batch.clicked);
  const groups = [
    batch.title,
    ...(batch.alternate ? [batch.alternate] : []),
  ].map((title, i) => ({
    variant: i ? "B" : "A",
    title,
    planned: 0,
    sent: 0,
    open: 0,
    clicked: 0,
    unopened: "",
    unclicked: "",
  }));
  batch.target.forEach((id, i) => {
    const row = groups[i % groups.length];
    row.planned++;
    if (!sent.has(id)) return;
    row.sent++;
    if (opened.has(id)) row.open++;
    else if (!row.unopened) row.unopened = id;
    if (clicked.has(id)) row.clicked++;
    else if (!row.unclicked) row.unclicked = id;
  });
  return groups;
}
export const deliveryTime = (stamp: number) => {
  const iso = new Date(stamp + 7 * 3600000).toISOString();
  return (
    iso.slice(8, 10) +
    "/" +
    iso.slice(5, 7) +
    "/" +
    iso.slice(0, 4) +
    " · " +
    iso.slice(11, 16)
  );
};
export const rate = (count: number, base: number) =>
  base
    ? ((count * 100) / base).toLocaleString("vi-VN", {
        maximumFractionDigits: 1,
      }) + "%"
    : "—";
