export const hours = [6, 8, 10, 12, 14, 18, 20, 22];
export const days = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
export const clock = (minutes: number) =>
  String(Math.floor(minutes / 60) % 24).padStart(2, "0") +
  ":" +
  String(minutes % 60).padStart(2, "0");
export type Allocation = { slot: number; count: number };
type Booking = {
  day: number;
  hour: number;
  start: number;
  end: number;
  count: number;
  speed: number;
  status: string;
  slots?: Allocation[];
};

// Số giờ tuyệt đối tính từ thứ Hai. Kế hoạch đã lưu giữ nguyên vị trí khi dừng kế hoạch khác.
export function allocate(
  b: Omit<Booking, "status">,
  occupied: ReadonlyMap<number, number>,
) {
  const slots: Allocation[] = [];
  if (
    ![b.start, b.end, b.hour, b.day, b.count, b.speed].every(
      Number.isSafeInteger,
    ) ||
    b.start < 0 ||
    b.end > 24 ||
    b.start >= b.end ||
    b.hour < b.start ||
    b.hour >= b.end ||
    b.speed <= 0 ||
    b.count < 1 ||
    b.count > 12000
  )
    throw Error("Kiểm tra khung giờ và số người nhận.");
  let left = b.count,
    slot = b.day * 24 + b.hour;
  while (left > 0) {
    if (slot % 24 >= b.end || slot % 24 < b.start)
      slot += 24 - (slot % 24) + b.start;
    const count = Math.min(left, b.speed - (occupied.get(slot) ?? 0));
    if (count > 0) {
      slots.push({ slot, count });
      left -= count;
    }
    slot++;
    if (slot % 24 === 0) slot += b.start;
  }
  return slots;
}
export function reservations(list: Booking[]) {
  const used = new Map<number, number>();
  for (const x of list) {
    if (x.status === "Đã dừng") continue;
    for (const slot of x.slots ?? allocate(x, used))
      used.set(slot.slot, (used.get(slot.slot) ?? 0) + slot.count);
  }
  return used;
}
export function plan(
  count: number,
  rate: number,
  hour: number,
  start: number,
  end: number,
  reserved = 0,
) {
  const speed = rate - reserved;
  if (
    ![count, rate, hour, start, end, reserved].every(Number.isSafeInteger) ||
    count < 0 ||
    count > 1000000 ||
    reserved < 0 ||
    speed <= 0 ||
    start < 0 ||
    end > 24 ||
    start >= end
  )
    throw Error("Kiểm tra số người, hạn mức còn lại và khung giờ.");
  if (hour < start || hour >= end)
    throw Error(
      "Ngoài khung " +
        clock(start * 60) +
        " – " +
        clock(end * 60) +
        ". Chọn ô khác.",
    );
  const minutes = Math.ceil((count * 60) / speed),
    defer = Math.max(0, count - (end - hour) * speed);
  const extraDays = Math.ceil(defer / ((end - start) * speed));
  const finish = defer
    ? start * 60 +
      Math.ceil(
        ((defer - (extraDays - 1) * (end - start) * speed) * 60) / speed,
      )
    : hour * 60 + minutes;
  return {
    minutes,
    raw: clock(hour * 60 + minutes),
    defer,
    extraDays,
    done: clock(finish),
    speed,
    rawDays: Math.floor((hour * 60 + minutes) / 1440),
    bars: Array.from(
      { length: Math.min(72, Math.ceil(count / speed)) },
      (_, i) => ({
        count: Math.min(speed, count - i * speed),
        later: hour + i >= end,
        hour:
          hour + i < end
            ? hour + i
            : start + ((i + hour - end) % (end - start)),
      }),
    ),
  };
}
export type Receipt = {
  campaign: string;
  contact: string;
  step: string;
  at: number;
};
type Task = Omit<Receipt, "at"> & {
  consent: boolean;
  blocked: boolean;
  stop: boolean;
  start: number;
  end: number;
  cap: number;
};
export function attempt(t: Task, receipts: Receipt[], now: number) {
  if (!t.consent || t.blocked || t.stop) return "blocked";
  const prior = receipts.filter((x) => x.contact === t.contact);
  if (prior.some((x) => x.campaign === t.campaign && x.step === t.step))
    return "duplicate";
  const h = new Date(now + 7 * 3600000).getUTCHours();
  if (
    !Number.isFinite(h) ||
    h < t.start ||
    h >= t.end ||
    prior.filter((x) => now - x.at < 86400000).length >= Math.min(3, t.cap)
  )
    return "wait";
  receipts.push({
    campaign: t.campaign,
    contact: t.contact,
    step: t.step,
    at: now,
  });
  return "accepted";
}
export function variant(campaign: string, contact: string) {
  let value = 0;
  for (const c of campaign + "|" + contact)
    value = (Math.imul(value, 31) + c.charCodeAt(0)) >>> 0;
  return value % 10 === 0 ? "A" : value % 10 === 1 ? "B" : "winner";
}
export function estimate(
  day: number,
  hour: number,
  history?: { sent: number; opens: number },
) {
  return history && history.sent >= 500
    ? Math.round((history.opens * 100) / history.sent)
    : Math.round(
        [12, 23, 19, 17, 14, 25, 32, 11][hours.indexOf(hour)] *
          [0.88, 0.97, 1.05, 1, 0.95, 0.76, 0.65][day],
      );
}
export function health(total: number, bounced: number, spam: number) {
  return total >= 200 && (bounced / total > 0.05 || spam / total > 0.001);
}
