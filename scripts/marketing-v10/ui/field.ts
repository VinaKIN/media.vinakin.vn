import { canSelectSeat, localReview } from "../browser";
import type { Seat, Snapshot } from "../operations";
import { previewB } from "../flag";
import { capture, type Capture } from "../life";
import { z } from "zod";
export const trial =
  previewB && typeof document !== "undefined"
    ? document.querySelector<HTMLMetaElement>('meta[name="vk-trial"]')?.content
    : "";
export type Screen = Snapshot & {
  trialAdmin?: boolean;
  health?: { worker: boolean; redis: boolean; last: number };
};
let enterSale =
  previewB && typeof location !== "undefined" &&
  (location.pathname === "/sale-b" ||
    (location.search === "?entry=sale" && location.hash === "#capture"));
export async function review(
  route: string,
  input?: unknown,
  actor?: Seat,
): Promise<Screen> {
  if (!trial) {
    if (enterSale && route === "/view") {
      enterSale = false;
      // Chỉ người điều khiển bản thử được chuyển vai. Sale dùng đúng hồ sơ đã cấp.
      if (canSelectSeat("Sale")) return localReview("/seat", { seat: "Sale" });
    }
    return localReview(route, input);
  }
  const response = await fetch(route, {
    method: "POST",
    headers: { "content-type": "application/json", "x-vk-trial": "1" },
    body: JSON.stringify(
      route === "/run" ? { actor, payload: input } : (input ?? {}),
    ),
    signal: AbortSignal.timeout(12000),
  });
  const body = await response.json();
  if (!response.ok) throw Error(body.error);
  if (enterSale && route === "/view") {
    enterSale = false;
    if (body.trialAdmin && body.seat !== "Sale")
      return review("/seat", { seat: "Sale" });
  }
  return body;
}
export const roomKey = "vk.field." + (trial || "file") + ".";
const packet = z.object({ key: z.uuid(), cmd: capture });
type Packet = z.infer<typeof packet>;
export function pendingFor(seat: Seat) {
  return Object.keys(localStorage)
    .filter((k) => k.startsWith(roomKey + seat + ".pending."))
    .map((k) => packet.parse(JSON.parse(localStorage.getItem(k) ?? "null")));
}
export function queuePacket(seat: Seat, item: Packet) {
  localStorage.setItem(
    roomKey + seat + ".pending." + item.key,
    JSON.stringify(item),
  );
}
export function saveDraft(seat: Seat, value?: Capture) {
  if (value)
    localStorage.setItem(roomKey + seat + ".draft", JSON.stringify(value));
  else localStorage.removeItem(roomKey + seat + ".draft");
}
export function readDraft(seat: Seat) {
  const data = localStorage.getItem(roomKey + seat + ".draft");
  return data ? JSON.parse(data) : null;
}
export async function flush(seat: Seat) {
  let done = 0;
  for (const { cmd, key } of pendingFor(seat)) {
    const snap = await review("/view");
    if (snap.seat !== seat) throw Error("FORBIDDEN");
    const receipt = await review(
      "/run",
      { cmd, key, version: snap.version },
      seat,
    );
    if (receipt.seat !== seat) throw Error("FORBIDDEN");
    localStorage.removeItem(roomKey + seat + ".pending." + key);
    done++;
  }
  return done;
}
